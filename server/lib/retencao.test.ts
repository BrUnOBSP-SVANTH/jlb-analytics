import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PRAZOS, limiteDoPrazo } from "./retencao.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ler = (...p: string[]) => readFileSync(join(RAIZ, ...p), "utf-8");

describe("retenção — o prazo escrito é o prazo executado", () => {
  it("o limite de 12 meses cai no mesmo dia do ano anterior", () => {
    expect(limiteDoPrazo(12, new Date("2026-11-30T12:00:00Z")).toISOString()).toBe("2025-11-30T12:00:00.000Z");
    expect(limiteDoPrazo(24, new Date("2026-11-30T12:00:00Z")).toISOString()).toBe("2024-11-30T12:00:00.000Z");
  });

  it("toda tabela com prazo existe numa migração", () => {
    const migracoes = [ler("supabase", "migrations", "011_chat_feedback.sql"), ler("supabase", "migrations", "012_analytics_events.sql")].join("\n");
    for (const p of PRAZOS) expect(migracoes, p.tabela).toContain(`public.${p.tabela}`);
  });

  it("a rotina está agendada no servidor, e só roda com as tarefas ligadas", () => {
    const servidor = ler("server", "index.ts");
    expect(servidor).toMatch(/"retencao-dados":\s+24 \* 60 \* 60_000/);
    expect(servidor).toMatch(/agendarTarefa\("retencao-dados", [^,]+, \(\) => aplicarRetencao\(\)\)/);
  });

  it("a Política mostra os mesmos meses que a rotina apaga", () => {
    // O cliente não importa código do servidor, então a página escreve os
    // números por extenso — e é aqui que eles são conferidos contra a rotina.
    const politica = ler("client", "src", "pages", "Privacidade.tsx");
    for (const p of PRAZOS) expect(politica, `${p.tabela}: ${p.meses} meses`).toContain(`${p.meses} meses`);
  });
});
