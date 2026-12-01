import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { linkExternoPermitido } from "./plataforma.ts";

/**
 * Plataforma de aposta não vira link (MP 1.394/2026, art. 16, § 1º: "todo
 * conteúdo que ... facilite o acesso"). A fonte continua dita em texto.
 */
describe("linkExternoPermitido", () => {
  it("Polymarket e Kalshi, em qualquer subdomínio, não viram link", () => {
    for (const url of [
      "https://polymarket.com/event/fed-decision-in-december",
      "https://www.polymarket.com/",
      "https://kalshi.com/markets/kxfed",
      "https://KALSHI.com/x",
    ]) expect(linkExternoPermitido(url), url).toBeUndefined();
  });

  it("Manifold, Reddit e fontes públicas continuam com link", () => {
    for (const url of [
      "https://manifold.markets/x/y",
      "https://reddit.com/r/x/comments/1",
      "https://www.bcb.gov.br/",
    ]) expect(linkExternoPermitido(url)).toBe(url);
  });

  it("não casa por substring: um host que só CONTÉM o nome não é bloqueado", () => {
    // Substring já mordeu este projeto quatro vezes (CLAUDE.md).
    expect(linkExternoPermitido("https://notpolymarket.com.br/analise")).toBe("https://notpolymarket.com.br/analise");
    expect(linkExternoPermitido("https://example.com/?ref=polymarket.com")).toBe("https://example.com/?ref=polymarket.com");
  });

  it("endereço vazio ou inválido não vira link", () => {
    expect(linkExternoPermitido(undefined)).toBeUndefined();
    expect(linkExternoPermitido("")).toBeUndefined();
    expect(linkExternoPermitido("não é url")).toBeUndefined();
  });
});

describe("nenhuma tela desenha link de mercado sem passar pela regra", () => {
  const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "client", "src");
  const arquivos = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });

  it("href com externalUrl, urlExterna ou endereço montado de Polymarket/Kalshi só via linkExternoPermitido", () => {
    const culpados: string[] = [];
    for (const arq of arquivos(SRC)) {
      const texto = readFileSync(arq, "utf-8");
      for (const m of texto.matchAll(/href=\{([^}]*)\}/g)) {
        const expr = m[1];
        if (/externalUrl|urlExterna|HOME_POLYMARKET|HOME_KALSHI|urlDoEvento(Poly|Kalshi)/.test(expr) && !/linkExternoPermitido\(/.test(expr)) {
          culpados.push(`${arq.slice(SRC.length + 1)}: href={${expr}}`);
        }
      }
    }
    expect(culpados).toEqual([]);
  });
});
