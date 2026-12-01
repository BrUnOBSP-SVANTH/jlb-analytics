import { describe, it, expect } from "vitest";
import { escolherNoticias, fonteDaVitrine, cabeNaJanela, entidadesDoTitulo, citaEntidade, type LigacaoNoticiaMercado } from "./noticiasDosMercados.ts";

describe("a manchete precisa nomear alguém do mercado (medido em 01/12/2026)", () => {
  // Na primeira montagem real, 5 de 8 ligações estavam erradas.
  it("🔴 os erros da primeira montagem não passam", () => {
    expect(citaEntidade("Bitcoin price rebounds to $61K after worst monthly loss", entidadesDoTitulo("Jensen Huang out as NVIDIA CEO again by June 30?"))).toBe(false);
    expect(citaEntidade("Bitcoin ETFs post worst month on record", entidadesDoTitulo("Elon Musk # tweets November 24 - December 1, 2026?"))).toBe(false);
    expect(citaEntidade("Entenda como fica a eleição no São Paulo com apenas um candidato", entidadesDoTitulo("Presidential Election Winner 2028"))).toBe(false);
    expect(citaEntidade("Cruzeiro-AL contrata atacante com passagens por ASA, CRB e CSA", entidadesDoTitulo("Pro Football Champion 2027"))).toBe(false);
  });

  it("os acertos continuam passando", () => {
    expect(citaEntidade("Israel's Eisenkot reaches coalition deal with Bennett and Lapid", entidadesDoTitulo("Next Israeli government formed by...?"))).toBe(true);
    expect(citaEntidade("The Memo: Jensen Huang testimony gives GOP a chance", entidadesDoTitulo("Jensen Huang out as NVIDIA CEO again by June 30?"))).toBe(true);
    expect(citaEntidade("Fed holds rates steady", entidadesDoTitulo("Fed Decision in December?"))).toBe(true);
  });

  it("mercado genérico não tem entidade — e não liga notícia nenhuma", () => {
    expect(entidadesDoTitulo("Presidential Election Winner 2028")).toEqual([]);
    expect(entidadesDoTitulo("Next Prime Minister of Serbia?")).toEqual(["serbia"]);
  });

  it("palavra inteira: entidade curta não casa dentro de outra palavra", () => {
    // "Fed" dentro de "federal" seria o erro de substring que já mordeu 4 vezes.
    expect(citaEntidade("Federal judge blocks the order", ["fed"])).toBe(false);
  });
});

const AGORA = new Date("2026-12-01T12:00:00Z").getTime();
const horasAtras = (h: number) => new Date(AGORA - h * 3_600_000).toISOString();

const ligacao = (
  url: string,
  coletadaHa: number,
  over: Partial<LigacaoNoticiaMercado["noticia"]> = {},
  mercado = "m1",
): LigacaoNoticiaMercado => ({
  noticia: { title: `Manchete ${url}`, source: "CoinTelegraph", url: `https://exemplo.com/${url}`, coletadaEm: horasAtras(coletadaHa), ...over },
  mercado: { id: mercado, titulo: `Mercado ${mercado}` },
});

describe("escolherNoticias — o que vai para a seção da home", () => {
  it("🔴 mais nova primeiro, dentro da janela de 48h", () => {
    const r = escolherNoticias([ligacao("a", 10), ligacao("b", 1, {}, "m2"), ligacao("velha", 60, {}, "m3")], AGORA);
    expect(r.map((l) => l.noticia.url)).toEqual(["https://exemplo.com/b", "https://exemplo.com/a"]);
  });

  it("a mesma notícia ligada a dois mercados aparece uma vez", () => {
    const r = escolherNoticias([ligacao("a", 1, {}, "m1"), ligacao("a", 1, {}, "m2")], AGORA);
    expect(r).toHaveLength(1);
  });

  it("manchete repetida por outra redação também conta como a mesma", () => {
    const r = escolherNoticias([
      ligacao("a", 1, { title: "Bitcoin cai 5%" }, "m1"),
      ligacao("b", 2, { title: "BITCOIN CAI 5%", source: "Decrypt" }, "m2"),
    ], AGORA);
    expect(r).toHaveLength(1);
  });

  it("no máximo duas por mercado — a seção não vira o noticiário de um assunto só", () => {
    const r = escolherNoticias([ligacao("a", 1), ligacao("b", 2), ligacao("c", 3), ligacao("d", 4, {}, "m2")], AGORA);
    expect(r.map((l) => l.mercado.id)).toEqual(["m1", "m1", "m2"]);
  });

  it("⚠️ fórum e casa de aposta não entram (MP 1.394/2026)", () => {
    const r = escolherNoticias([
      ligacao("forum", 1, { source: "r/sportsbook" }, "m1"),
      ligacao("blog", 1, { source: "Kalshi Blog" }, "m2"),
      ligacao("ok", 1, { source: "Valor Econômico" }, "m3"),
    ], AGORA);
    expect(r.map((l) => l.noticia.source)).toEqual(["Valor Econômico"]);
  });

  it("⚠️ link para plataforma bloqueada não entra, venha de que fonte vier", () => {
    const r = escolherNoticias([ligacao("x", 1, { url: "https://news.kalshi.com/p/algo" })], AGORA);
    expect(r).toHaveLength(0);
  });

  it("sem endereço não há o que linkar", () => {
    expect(escolherNoticias([ligacao("x", 1, { url: undefined })], AGORA)).toHaveLength(0);
  });

  it("corta no máximo pedido", () => {
    const muitas = Array.from({ length: 20 }, (_, i) => ligacao(`n${i}`, i * 0.5, {}, `m${i}`));
    expect(escolherNoticias(muitas, AGORA, 8)).toHaveLength(8);
  });
});

describe("cabeNaJanela — notícia velha coletada agora não passa por nova", () => {
  it("coletada há 2h e publicada hoje: entra", () => {
    expect(cabeNaJanela({ coletadaEm: horasAtras(2), date: "2026-12-01" }, AGORA)).toBe(true);
  });

  it("coletada agora mas publicada há uma semana (feed que republica): fica de fora", () => {
    expect(cabeNaJanela({ coletadaEm: horasAtras(1), date: "2026-11-24" }, AGORA)).toBe(false);
  });

  it("sem hora de coleta não dá para dizer 'há X': fica de fora", () => {
    expect(cabeNaJanela({ date: "2026-12-01" }, AGORA)).toBe(false);
  });
});

describe("fonteDaVitrine", () => {
  it("redação entra; subreddit e blog de plataforma, não", () => {
    expect(fonteDaVitrine("Globo Esporte")).toBe(true);
    expect(fonteDaVitrine("r/worldnews")).toBe(false);
    expect(fonteDaVitrine("Polymarket Blog")).toBe(false);
    expect(fonteDaVitrine("")).toBe(false);
  });
});
