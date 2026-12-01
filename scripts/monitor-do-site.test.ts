import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { avaliarSaude } from "./monitor-do-site.mjs";

const AGORA = new Date("2026-12-01T12:00:00Z").getTime();
const horasAtras = (h: number) => new Date(AGORA - h * 3_600_000).toISOString();
const saudavel = (over: Record<string, unknown> = {}) => ({
  available: true,
  lastArticleAt: horasAtras(1),
  lastSnapshotAt: horasAtras(20),
  tarefas: [{ nome: "cerebro-coleta", resultado: "ok", atrasada: false }],
  tarefasAtrasadas: [],
  ...over,
});

describe("avaliarSaude — quando o monitor falha (e o GitHub manda e-mail)", () => {
  it("tudo em dia: nenhum problema", () => {
    expect(avaliarSaude(saudavel(), AGORA).problemas).toEqual([]);
  });

  it("tarefa atrasada é problema", () => {
    const { problemas } = avaliarSaude(saudavel({ tarefasAtrasadas: ["snapshots"] }), AGORA);
    expect(problemas).toHaveLength(1);
    expect(problemas[0]).toContain("snapshots");
  });

  it("🔴 coleta que FALHA a cada volta: nunca fica 'atrasada', mas a notícia envelhece", () => {
    // A tarefa grava a hora da tentativa mesmo quando dá erro, então o atraso
    // não acusa nada. O que acusa é a idade da última coleta que deu certo.
    const { problemas } = avaliarSaude(saudavel({
      lastArticleAt: horasAtras(9),
      tarefas: [{ nome: "cerebro-coleta", resultado: "erro", atrasada: false }],
    }), AGORA);
    expect(problemas.join(" ")).toContain("9 horas");
  });

  it("histórico de preços parado há mais de um dia e meio é problema", () => {
    expect(avaliarSaude(saudavel({ lastSnapshotAt: horasAtras(41) }), AGORA).problemas).toHaveLength(1);
    expect(avaliarSaude(saudavel({ lastSnapshotAt: horasAtras(30) }), AGORA).problemas).toHaveLength(0);
  });

  it("servidor sem banco é problema, e sem data nenhuma também", () => {
    expect(avaliarSaude({ available: false }, AGORA).problemas).toHaveLength(1);
    expect(avaliarSaude(saudavel({ lastArticleAt: null, lastSnapshotAt: null }), AGORA).problemas).toHaveLength(2);
  });

  it("erro numa execução isolada é só aviso — não manda e-mail sozinho", () => {
    const r = avaliarSaude(saudavel({ tarefas: [{ nome: "ia-seed", resultado: "erro", atrasada: false }] }), AGORA);
    expect(r.problemas).toEqual([]);
    expect(r.avisos).toHaveLength(1);
  });
});

describe("o workflow do monitor", () => {
  const yml = readFileSync(new URL("../.github/workflows/monitor.yml", import.meta.url), "utf-8");

  it("roda sozinho de tempos em tempos e chama este script", () => {
    expect(yml).toMatch(/schedule:\s*\n\s*- cron:/);
    expect(yml).toContain("node scripts/monitor-do-site.mjs");
  });

  it("mede o site publicado, não um endereço local", () => {
    expect(yml).toContain("JLB_URL: https://jlbanalytics.com");
  });
});
