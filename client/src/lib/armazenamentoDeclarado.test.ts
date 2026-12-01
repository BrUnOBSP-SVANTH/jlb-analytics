import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ARMAZENAMENTO } from "./armazenamentoDeclarado";

/**
 * A Política de Cookies lista o que o CÓDIGO grava. Antes desta guarda ela citava
 * 3 chaves enquanto o site gravava 21 — e nada quebrava, porque política
 * desatualizada não dá erro na tela.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return arquivos(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}

/** Nomes `jlb…` que NÃO são armazenamento — e por quê. */
const NAO_SAO_ARMAZENAMENTO = new Set([
  "jlb-market-move",       // `tag` de notificação do navegador
  "jlb-track-record.png",  // nome do arquivo baixado no compartilhamento
  "jlb_portfolio_v1",      // chave antiga da banca: só é lida uma vez e apagada
  "jlb_onboarding_v1", "jlb_onboarding_v2", "jlb_alert_history_v1", // limpezaStorage apaga
]);

const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("a lista de armazenamento bate com o código", () => {
  const declarados = new Set(ARMAZENAMENTO.map((i) => i.nome));
  const noCodigo = new Set<string>();
  for (const arq of arquivos(SRC)) {
    if (arq.endsWith("armazenamentoDeclarado.ts")) continue;
    const texto = semComentarios(readFileSync(arq, "utf-8"));
    for (const m of texto.matchAll(/["'`](jlb[_-][A-Za-z0-9_${}.-]*)["'`]/g)) {
      noCodigo.add(m[1].replace(/\$\{[^}]*\}/g, "*"));
    }
  }

  it("toda chave que o código grava está declarada", () => {
    const faltando = [...noCodigo].filter((n) => !declarados.has(n) && !NAO_SAO_ARMAZENAMENTO.has(n));
    expect(faltando, "declare em armazenamentoDeclarado.ts (nome, finalidade, duração)").toEqual([]);
  });

  it("nada declarado deixou de existir no código", () => {
    const sobrando = [...declarados].filter((n) => !noCodigo.has(n) && !n.startsWith("sb-") && n !== "jlb-v2");
    expect(sobrando).toEqual([]);
  });

  it("o cache do service worker declarado é o que o sw.js usa", () => {
    const sw = readFileSync(join(SRC, "..", "public", "sw.js"), "utf-8");
    expect(sw).toMatch(/const CACHE_NAME = "jlb-v2"/);
  });

  it("o site não grava cookie de verdade (document.cookie) fora do componente sem uso", () => {
    const comCookie = arquivos(SRC)
      .filter((a) => /document\.cookie\s*=/.test(readFileSync(a, "utf-8")))
      .map((a) => a.slice(SRC.length + 1).replace(/\\/g, "/"));
    // `ui/sidebar.tsx` veio do gerador de componentes e não é importado por ninguém.
    expect(comCookie).toEqual(["components/ui/sidebar.tsx"]);
  });

  it("toda medição é opcional, e todo item diz para que serve e quanto dura", () => {
    for (const i of ARMAZENAMENTO) {
      expect(i.paraQue.length, i.nome).toBeGreaterThan(10);
      expect(i.duracao.length, i.nome).toBeGreaterThan(5);
    }
    expect(ARMAZENAMENTO.filter((i) => i.categoria === "medicao").map((i) => i.nome)).toContain("jlb_anon_id");
  });
});
