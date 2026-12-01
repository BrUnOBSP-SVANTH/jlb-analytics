// ── Cerebro: base de conhecimento proprietária (Supabase REST) ───────────────
// Cruza o mercado com artigos curados + sínteses IA. Também lê snapshots para
// calcular o momentum do mercado. Extraído de routes/ai.ts.
import { SUPABASE_URL, SUPABASE_KEY } from "./supabaseRest.ts";
import { translateToPt } from "./translate.ts";
import { getCache, setCache } from "./cache.ts";
import { callClaude } from "./anthropic.ts";
import { extractJson } from "./extractJson.ts";
import { embedText, embeddingsEnabled } from "./embeddings.ts";
import { enriquecerComPortugues, paraPortugues } from "../../shared/vocabulario.ts";

interface CerebroHit {
  title: string; summary: string; source: string; category?: string; kind: "síntese" | "artigo"; date?: string;
  /** Só no artigo achado pela busca full-text: a seção de notícias da home linka a fonte. */
  url?: string; coletadaEm?: string;
  _semantic?: boolean; _sim?: number; _preciso?: boolean;
}

const STOPWORDS = new Set([
  // PT
  "que","com","por","uma","dos","das","será","vai","ser","está","sobre","como","após","entre","mais",
  "para","pelo","pela","seus","suas","esse","essa","este","esta","isso","antes","depois","ainda","até",
  // EN (títulos de mercado chegam em inglês)
  "will","the","and","what","when","this","that","with","from","have","does","over","under","than",
  "into","more","before","after","become","announce","between","released","during","their","there","about",
  // Palavras que ABREM pergunta. Viraram necessárias quando a primeira palavra
  // do título deixou de ser descartada por posição (ver topKeywords): "How",
  // "Who", "Can" passavam pela regra das siglas de 3 letras maiúsculas (a que
  // salva "Fed") e tomavam a PRIMEIRA vaga da busca.
  //
  // ⚠️ "many", "much", "above", "below" NÃO estão aqui, e de propósito. Medido em
  // 14/09: com elas fora, "How many 7.0 or above earthquakes in 2026?" virava a
  // busca "earthquakes 2026" — fina demais — e voltava com 4 artigos, TODOS
  // lixo: o time San Jose Earthquakes, Merz, Hezbollah e baratas-ciborgue. A
  // régua de relevância afrouxa quando a busca tem poucos termos (overlapsQuery:
  // "não exige mais do que existe"). Enquanto isso não for tratado lá, tirar
  // palavra da busca pode trocar "sem contexto" por contexto falso, que é pior.
  "how","which","who","where","why","are","was","were","can","could","would","should",
  "quem","qual","quais","quanto","quantos","quantas","haverá",
]);

/**
 * Extrai termos significativos para busca full-text, priorizando substantivos
 * próprios (capitalizados fora do início da frase) — são as entidades do
 * mercado (Irã, Fed, Trump) e o sinal mais forte de relevância.
 * Exportada para teste.
 */
/**
 * A que área do acervo um mercado pertence. Serve para a regra do confronto:
 * "Spirit" só vale sozinho dentro de e-sports; fora dali é companhia aérea.
 *
 * Os nomes das categorias divergem dos dois lados por história — o mercado vem
 * das plataformas em inglês ("esports", "sports"), o artigo vem do coletor em
 * português ("esports", "esportes"). O mapa reconcilia os dois sem renomear
 * nada, que quebraria dados já gravados.
 */
const DOMINIOS: Record<string, string[]> = {
  esports: ["esports", "games"],
  sports:  ["esportes"],
  tennis:  ["esportes"],
  soccer:  ["esportes"],
  football:["esportes"],
  crypto:  ["cripto", "crypto"],
  bitcoin: ["cripto", "crypto"],
  ethereum:["cripto", "crypto"],
  solana:  ["cripto", "crypto"],
  xrp:     ["cripto", "crypto"],
  culture: ["cultura"],
  movies:  ["cultura"],
  finance: ["macro", "mercados", "economia", "mercados-globais"],
  economics:["macro", "mercados", "economia", "mercados-globais"],
  politics:["política", "politica"],
};

/** As categorias de artigo que contam como "mesma área" deste mercado. */
export function dominioDoMercado(categoria?: string): Set<string> | null {
  const chave = (categoria ?? "").toLowerCase().trim();
  const lista = DOMINIOS[chave];
  return lista ? new Set(lista) : null;
}

/**
 * Mercado de confronto ("Counter-Strike: Spirit vs Team Falcons") tem uma
 * estrutura que o extrator genérico desperdiça: o que importa é quem está de um
 * lado e do outro do "vs" — o resto é rótulo do jogo, do torneio ou do formato.
 *
 * MEDIDO em 05/09: o título completo devolvia ZERO artigos, e o MESMO título sem
 * o prefixo "Counter-Strike:" devolvia dois — o acervo tinha "Spirit soar into
 * semi-finals over FURIA" e "MOUZ secure semi-final berth over Falcons" o tempo
 * todo. A palavra "Strike" entrava como quarto termo, ocupava a vaga de uma
 * entidade e afundava a busca. O usuário via "não temos notícias sobre este
 * confronto" com a notícia guardada no nosso próprio banco.
 *
 * Devolve os nomes dos dois lados, ou `null` quando o título não é confronto.
 */
export function entidadesDoConfronto(text: string): string | null {
  // Tira o prefixo do jogo/liga antes dos dois-pontos ("CS2:", "LoL:", "NBA:").
  const semPrefixo = text.replace(/^[^:]{1,28}:\s*/, "");
  // Separa o confronto (antes do travessão) do torneio (depois). O formato entre
  // parênteses — (BO5), (MD3) — sai do confronto por não identificar ninguém.
  const partesTravessao = semPrefixo.split(/\s+[-–—]\s+/);
  const miolo = partesTravessao[0].replace(/\([^)]*\)/g, " ");
  const cauda = partesTravessao.slice(1).join(" ");

  const partes = miolo.split(/\s+(?:vs\.?|versus|x)\s+/i);
  if (partes.length !== 2) return null;

  // "Team Spirit" e "Spirit" são o mesmo time; a palavra genérica "Team" sozinha
  // casa qualquer coisa, então sai. O mesmo vale para "Esports"/"Club"/"FC".
  const GENERICOS = /^(team|esports?|club|fc|sc|gaming|the)$/i;
  const nomes = partes
    .flatMap((lado) => lado.trim().split(/\s+/))
    .filter((w) => w.length >= 2 && !GENERICOS.test(w))
    .map((w) => w.replace(/[^a-zA-ZÀ-ú0-9.]/g, ""))
    .filter(Boolean);

  // Menos de dois nomes não é confronto identificável — melhor deixar o extrator
  // genérico tentar do que forçar uma busca com um termo só.
  if (nomes.length < 2) return null;

  // A liga entra JUNTO com os times, não no lugar deles. Ela vive na cauda,
  // depois do travessão ("… - LCK Finals"), e é um termo dos mais distintivos
  // que existem: artigo do torneio é assunto do confronto mesmo sem citar os
  // dois times. Só sigla em caixa alta — "Finals" sozinho casaria NBA Finals.
  const siglas = cauda
    .split(/[^A-Za-z0-9]+/)
    .filter((t) => /^[A-Z]{2,5}$/.test(t) && !/^(BO|MD)$/.test(t));

  return Array.from(new Set([...nomes, ...siglas])).slice(0, 4).join(" ");
}

export function topKeywords(text: string, n = 4): string {
  // Confronto tem regra própria: os dois lados valem mais que qualquer outro
  // token do título.
  const confronto = entidadesDoConfronto(text);
  if (confronto) return confronto;

  const tokens = text.replace(/[^a-zA-ZÀ-ú0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const proper: string[] = [];
  const common: string[] = [];
  tokens.forEach((w) => {
    const lower = w.toLowerCase();
    // ⚠️ O corte por tamanho (<=3) descartava justamente os termos MAIS
    // distintivos de várias categorias: em e-sports os times são T1, G2, FPX e
    // as ligas LCK, LEC (e formatos BO3/BO5); em cripto os tickers são BTC, ETH.
    // Flagrado em 31/08: "LoL: T1 vs Gen.G (BO5) - LCK Finals" sobrava com UM
    // termo — "Finals" — e casava com "NBA Finals". Um mercado de e-sport
    // recebia destaque de basquete como "contexto".
    // Agora tokens curtos sobrevivem quando são claramente entidades: sigla em
    // maiúsculas (LCK, BTC) ou mistura de letra e número (T1, G2, BO5).
    // Sigla em caixa alta (LCK, BTC), letra+número (T1, BO5) — e também o nome
    // próprio de 3 letras. "Fed Decision in September?" perdia justamente "Fed",
    // sobrava "Decision September" e casava a final da Série D por causa de
    // "decisão". O termo que identificava o mercado era o que caía.
    const curtoMasDistintivo =
      w.length >= 2 && (/^[A-Z0-9]+$/.test(w) || /^[A-Za-z]+\d+$/.test(w)
        || (w.length === 3 && /^[A-ZÀ-Ú]/.test(w)));
    if ((w.length <= 3 && !curtoMasDistintivo) || STOPWORDS.has(lower) || seen.has(lower)) return;
    seen.add(lower);
    // ⚠️ Havia `i > 0 &&` aqui: em frase comum a primeira palavra é maiúscula por
    // gramática, então não provaria nada. Mas os títulos do Kalshi vêm em Title
    // Case, e neles a primeira palavra costuma ser a ENTIDADE — que caía para o
    // fim da fila e sumia no corte em `n`. Medido no `pnpm cobertura` de 14/09:
    // "Chicago Pro Football Team: Relocation" buscava "Pro Football Team
    // Relocation", "Russia Elections: Yabloko…" perdia "Russia", "MLB: Highest
    // ABS…" perdia "MLB". O que a regra protegia (a palavra de frase que abre a
    // pergunta: Will, How, What) agora é trabalho das STOPWORDS, onde deveria
    // estar desde o começo — e `i` não é mais usado.
    if (/^[A-ZÀ-Ú]/.test(w)) proper.push(w);
    else common.push(w);
  });
  return [...proper, ...common].slice(0, n).join(" ");
}

/** Heurística barata: o texto parece inglês? (o índice FTS do Cerebro é português) — exportada para teste */
export function looksEnglish(text: string): boolean {
  const hints = ["will","the","and","with","from","before","after","this","that","who","wins","win","announce","between","over","under","than","into","released","become","confirm"];
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length < 3) return false;
  const hintSet = new Set(hints);
  const hitCount = words.filter((w) => hintSet.has(w)).length;
  return hitCount >= 2 || hitCount / words.length > 0.2;
}

const normText = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Termos que valem como prova de sobreposição. Regra igual à do `topKeywords`:
 * ≥4 letras, OU sigla/alfanumérico curto (LCK, BTC, T1, BO5) — que costuma ser o
 * termo MAIS distintivo, não o menos. Precisa olhar o token cru (antes de
 * `normText`), porque é a caixa alta que denuncia a sigla.
 */
function usefulTerms(terms: string[]): string[] {
  const kept = terms.filter(
    (t) => t.length >= 4 || /^[A-Z0-9]{2,}$/.test(t) || /^[A-Za-z]+\d+$/.test(t),
  );
  return Array.from(new Set(kept.map(normText).filter(Boolean)));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Quantos termos o texto contém — como PALAVRA INTEIRA, não como pedaço de outra.
 *
 * Era `text.includes(termo)`, e substring pegava coincidência absurda: o mercado
 * "Dota 2: 4ikibamboni vs Inner Circle (BO3) - EPL Masters" casou um artigo sobre
 * depósitos de USDC porque "epl" está dentro de "d(epl)oyer" e "circle" era a
 * empresa de cripto. Dois acidentes ortográficos bastaram para furar a régua de
 * "2+ termos" — quanto mais curto o termo, mais fácil ele se esconder dentro de
 * outra palavra, e o conserto das siglas (LCK, T1, BO3) tornou isso mais provável,
 * não menos. Os dois andam juntos de propósito.
 */
function matchCount(text: string, nterms: string[]): number {
  return nterms.reduce(
    (acc, t) => acc + (new RegExp(`(?<![a-z0-9])${escapeRe(t)}(?![a-z0-9])`).test(text) ? 1 : 0),
    0,
  );
}

/** Frescor: notícia de hoje vale ~0.9; decai linearmente até 0 em 21 dias.
 *  Teto < 1 de propósito — desempata hits de mesma relevância, mas NUNCA
 *  atropela um hit com um termo a mais (que vale 1.0). Relevância > recência. */
function recencyBoost(date?: string): number {
  if (!date) return 0;
  const ageDays = (Date.now() - new Date(date).getTime()) / 86_400_000;
  if (!Number.isFinite(ageDays) || ageDays < 0) return 0;
  return 0.9 * Math.max(0, 1 - ageDays / 21);
}

/**
 * Idade máxima da notícia que pode INFLUENCIAR PREÇO.
 *
 * 🔴 Medido em 03/09/2026, e o resultado inverteu a intuição do arquivo. Quando o
 * Cérebro entregava contexto, o desvio da IA em relação ao preço previa o erro do
 * mercado com correlação **−0,35** (IC 95% [−0,51, −0,18], não cruza zero): ou
 * seja, a notícia empurrava a estimativa para o lado ERRADO, de forma sistemática.
 * Sem notícia, o desvio era ruído puro (−0,00). Notícia estava PIORANDO o preço.
 *
 * A causa: a notícia entregue tinha idade mediana de **7 dias**, com casos de 21 e
 * 54. Para um mercado que resolve em dias, isso é informação que o mercado já
 * precificou há uma semana — a IA lia e se ajustava na direção do passado.
 *
 * O ranking priorizava "relevância > recência" de propósito (o bônus de recência é
 * limitado a 0,9 justamente para não atropelar um termo a mais). Essa escolha é
 * boa para EXPLICAR um mercado e ruim para PRECIFICAR: um artigo muito relevante
 * de 54 dias ganha de um razoável de hoje. Por isso o corte é duro, não um peso —
 * peso o ranking já tinha, e não bastou.
 */
const MAX_IDADE_PRECIFICACAO_DIAS = 3;

/** Teto absoluto, mesmo para o mercado mais distante. Além disso não é "contexto
 *  recente", é história — e história o mercado já precificou faz tempo. */
const MAX_IDADE_TETO_DIAS = 14;

/**
 * Quantos dias de notícia este mercado aguenta, dado QUANDO ele resolve.
 *
 * A régua fixa de 3 dias foi calibrada sobre o que medimos, e o que medimos é
 * quase só prazo curto: 56 dos 59 mercados com notícia resolvem em ≤3 dias
 * (mediana de 1 dia). Sobre mercado longo não temos evidência NENHUMA — nem a
 * favor nem contra.
 *
 * Então a janela acompanha o relógio do mercado, que é o critério defensável: um
 * jogo de amanhã tem relógio em horas e notícia de 3 dias já é passado; uma
 * eleição de 2028 anda em semanas, e notícia de 10 dias ainda é o estado atual do
 * assunto. Aproximadamente um quarto do prazo restante, entre 3 e 14 dias.
 *
 * ⚠️ A parte curta é MEDIDA; a extensão para mercado longo é fundamentada, não
 * comprovada. `had_news_context` continua gravado, então a próxima leva de
 * resoluções vai dizer se a janela maior ajudou ou repetiu o erro.
 */
export function janelaDeNoticia(fechaEmMs?: number): number {
  if (!fechaEmMs || !Number.isFinite(fechaEmMs)) return MAX_IDADE_PRECIFICACAO_DIAS;
  const diasAteFechar = (fechaEmMs - Date.now()) / 86_400_000;
  if (!(diasAteFechar > 0)) return MAX_IDADE_PRECIFICACAO_DIAS;
  return Math.min(MAX_IDADE_TETO_DIAS, Math.max(MAX_IDADE_PRECIFICACAO_DIAS, diasAteFechar / 4));
}

/**
 * Até quando uma SÍNTESE ainda é contexto, fora da precificação.
 *
 * Síntese é conhecimento de domínio — envelhece mais devagar que notícia, por
 * isso a régua é bem mais larga que os 3 dias da precificação. Mas ela não é
 * eterna: em 17/09/2026 descobrimos que o sintetizador estava parado desde
 * 14/07 (65 dias) e o site seguia servindo aquelas sínteses como contexto de
 * análise do dia, sem nada dizer a idade. Passado este limite não é contexto, é
 * história — e a ausência de síntese nova é, ela própria, o sinal de que a
 * geração parou.
 */
export const MAX_IDADE_SINTESE_DIAS = 45;

/** A síntese ainda serve de contexto? Sem data, entra (o valor dela não é a data). */
export function sinteseUtil(date: string | undefined, agora = Date.now(), maxDias = MAX_IDADE_SINTESE_DIAS): boolean {
  if (!date) return true;
  const idade = (agora - new Date(date).getTime()) / 86_400_000;
  if (!Number.isFinite(idade)) return true;
  return idade <= maxDias;
}

/** O artigo é fresco o bastante para mexer em preço? Sem data, não arriscamos. */
export function noticiaFresca(date: string | undefined, maxDias = MAX_IDADE_PRECIFICACAO_DIAS): boolean {
  if (!date) return false;
  const idade = (Date.now() - new Date(date).getTime()) / 86_400_000;
  return Number.isFinite(idade) && idade >= 0 && idade <= maxDias;
}

/** Re-rank barato sem LLM: ordena por nº de termos da consulta presentes no
 *  título+resumo (sínteses ganham meio ponto) + bônus de frescor. É o que
 *  salva a relevância do fallback OR e faz a notícia recente subir. Exportada p/ teste. */
export function rankHits<T extends { title: string; summary: string; kind?: string; date?: string }>(hits: T[], terms: string[]): T[] {
  const nterms = usefulTerms(terms);
  if (nterms.length === 0) return hits;
  const score = (h: T) => {
    const overlap = matchCount(normText(`${h.title} ${h.summary}`), nterms);
    return overlap + (h.kind === "síntese" ? 0.5 : 0) + recencyBoost(h.date);
  };
  return hits.map((h) => ({ h, s: score(h) })).sort((a, b) => b.s - a.s).map(({ h }) => h);
}

/**
 * O item toca ALGUM termo distintivo da pergunta? Mesmo critério de sobreposição
 * do rankHits, mas como filtro em vez de ordenação — usado para impedir que uma
 * síntese entre no contexto só por ser síntese. Uma síntese de cripto liderando
 * uma pergunta sobre o Lula é ruído bem formatado, e ruído bem formatado é o mais
 * perigoso: parece fonte. Exportada p/ teste.
 */
/**
 * Relevância contando CONCEITO, não palavra.
 *
 * A armadilha que isto evita: ao enriquecer a busca com o português, "election"
 * vira ["election", "eleicao", "eleitoral"]. Um artigo que fale de eleição casa
 * três termos — mas é UM assunto só. A régua de "2+ termos distintivos" existe
 * para exigir dois ASSUNTOS; contar variantes do mesmo conceito a fura por
 * dentro, e o filtro que protege contra ruído deixaria de proteger.
 *
 * Aqui cada grupo é um conceito e vale no máximo 1, casando por qualquer variante.
 */
export function overlapsGrupos(
  h: { title: string; summary: string },
  grupos: string[][],
  minMatches = 2,
): boolean {
  const texto = normText(`${h.title} ${h.summary}`);
  const uteis = grupos.map((g) => usefulTerms(g)).filter((g) => g.length > 0);
  if (uteis.length === 0) return true;
  const casados = uteis.filter((g) => matchCount(texto, g) >= 1).length;
  return casados >= Math.min(minMatches, uteis.length);
}

/**
 * Monta a expressão de `to_tsquery` a partir dos grupos: E entre conceitos, OU
 * dentro de cada um. Termos com espaço ficam de fora — `to_tsquery` exige
 * palavra única, e uma expressão inválida derruba a consulta com HTTP 400.
 */
export function tsqueryDeGrupos(grupos: string[][], maxExigidos = 2): string {
  const limpos = grupos
    .map((g) => Array.from(new Set(
      g.map((t) => t.trim().replace(/[^a-zA-ZÀ-ú0-9]/g, "")).filter((t) => t.length >= 2),
    )))
    .filter((g) => g.length > 0)
    // ANO NÃO É CONCEITO. "Presidential Election Winner 2028" exigia que o artigo
    // dissesse 2028 — e reportagem sobre a eleição de 2028 quase nunca repete o
    // ano no texto. O ano era o termo que sozinho zerava a consulta.
    .filter((g) => !g.every((t) => /^(19|20)\d\d$/.test(t)));

  // NO MÁXIMO DOIS CONCEITOS EXIGIDOS. Medido em 05/09: exigindo TODOS, só 14%
  // dos 120 mercados de maior volume achavam algo — "Iran invade 2027" pedia
  // Irã E invadir E 2027 ao mesmo tempo. Dois conceitos já é a régua de precisão
  // que usamos no filtro de relevância; exigir mais não protege mais, só cega.
  // Os demais termos seguem valendo no ranqueamento, onde ajudam sem excluir.
  const ordenados = [...limpos].sort((a, b) => b[0].length - a[0].length);
  const exigidos = ordenados.slice(0, Math.max(1, maxExigidos));

  return exigidos
    .map((g) => (g.length === 1 ? g[0] : `(${g.join(" | ")})`))
    .join(" & ");
}

/** Cada termo vira um grupo com ele e seus equivalentes em português. */
export function gruposDeTermos(termos: string[]): string[][] {
  return termos.filter(Boolean).map((t) => [t, ...paraPortugues(t)]);
}

export function overlapsQuery(
  h: { title: string; summary: string },
  terms: string[],
  minMatches = 2,
): boolean {
  const nterms = usefulTerms(terms);
  if (nterms.length === 0) return true;                 // sem termos distintivos, não dá para filtrar
  const need = Math.min(minMatches, nterms.length);      // não exige mais do que existe
  return matchCount(normText(`${h.title} ${h.summary}`), nterms) >= need;
}

/** Remove duplicatas por título normalizado (mesmo artigo sindicalizado em fontes diferentes). Exportada p/ teste. */
export function dedupeByTitle<T extends { title: string }>(hits: T[]): T[] {
  const seen = new Set<string>();
  return hits.filter((h) => {
    const key = normText(h.title).slice(0, 80);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Busca full-text PT: sínteses (maior valor, mais recentes) primeiro, depois artigos recentes.
 *  op: plfts = AND de todos os termos (precisão) · wfts = websearch, aceita "or" (recall) */
async function queryCerebro(kw: string, op: "plfts" | "wfts" | "fts" = "plfts"): Promise<CerebroHit[]> {
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
  const enc = encodeURIComponent(kw);

  const [synthRes, artRes] = await Promise.allSettled([
    fetch(`${SUPABASE_URL}/rest/v1/cerebro_analyses?fts=${op}(portuguese).${enc}&status=eq.active&select=title,content,wiki_date&order=wiki_date.desc&limit=3`, { headers, signal: AbortSignal.timeout(6_000) }),
    fetch(`${SUPABASE_URL}/rest/v1/cerebro_articles?fts=${op}(portuguese).${enc}&status=eq.active&select=title,summary,source,category,published_at,url,ingested_at&order=published_at.desc&limit=6`, { headers, signal: AbortSignal.timeout(6_000) }),
  ]);

  const hits: CerebroHit[] = [];
  if (synthRes.status === "fulfilled" && synthRes.value.ok) {
    const rows = await synthRes.value.json() as Array<{ title: string; content: string; wiki_date: string | null }>;
    for (const r of rows) hits.push({ title: r.title, summary: (r.content ?? "").slice(0, 400), source: "Cerebro IA", kind: "síntese", date: r.wiki_date ?? undefined });
  }
  if (artRes.status === "fulfilled" && artRes.value.ok) {
    const rows = await artRes.value.json() as Array<{ title: string; summary: string | null; source: string; category: string | null; published_at: string | null; url?: string | null; ingested_at?: string | null }>;
    for (const r of rows) hits.push({
      title: r.title, summary: (r.summary ?? "").slice(0, 250), source: r.source, category: r.category ?? undefined, kind: "artigo",
      date: r.published_at ?? undefined, url: r.url ?? undefined, coletadaEm: r.ingested_at ?? undefined,
    });
  }
  return hits;
}

/** Último recurso do RAG: Haiku expande a consulta em termos PT correlatos
 *  (entidades, sinônimos). Só roda em miss total; cache 24h por consulta. */
async function expandQueryTerms(text: string): Promise<string[]> {
  const key = `rag-expand:${text.toLowerCase().replace(/\s+/g, " ").slice(0, 80)}`;
  const cached = getCache<string[]>(key);
  if (cached !== null) return cached;
  if (!process.env.ANTHROPIC_API_KEY) return [];
  try {
    const raw = await callClaude({
      model: "claude-haiku-4-5-20251001",
      maxTokens: 120,
      timeoutMs: 8_000,
      messages: [{
        role: "user",
        content: `Tema: "${text.slice(0, 200)}"\nListe 4 termos de busca em português (entidades envolvidas, sinônimos, temas correlatos) para achar notícias sobre isso num índice full-text.\nJSON apenas: {"termos":["termo1","termo2","termo3","termo4"]}`,
      }],
    });
    const parsed = extractJson(raw) as { termos?: string[] };
    const termos = (parsed.termos ?? []).filter((t) => typeof t === "string" && t.length >= 4).slice(0, 4);
    setCache(key, termos, 86_400);
    return termos;
  } catch { return []; }
}

/** Intercala dois arrays, dando vez alternada a cada fonte (FTS × semântico). */
function interleave<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/** Busca semântica (embeddings + pgvector): acha artigos relevantes SEM match de
 *  palavra-chave. Retorna [] se embeddings/RPC não estiverem disponíveis (migração
 *  016 ainda não aplicada, ou sem GEMINI_API_KEY) → o FTS assume sozinho. */
/** Abaixo disto nem vale buscar: é o chão de semelhança entre dois textos quaisquer. */
const PISO_SEMANTICO = 0.60;
/** A partir daqui o vetor decide sozinho, sem precisar de confirmação lexical. */
const ALTA_CONFIANCA = 0.65;

async function semanticCerebro(searchText: string): Promise<CerebroHit[]> {
  if (!embeddingsEnabled() || !SUPABASE_URL || !SUPABASE_KEY) return [];
  // Cacheia o VETOR da query (1h): a mesma busca não re-embeda — economiza a cota do
  // Gemini (1000/dia, compartilhada com o backfill) e corta o round-trip de latência.
  const embKey = `rag-embed:${searchText.toLowerCase().replace(/\s+/g, " ").slice(0, 120)}`;
  let vec = getCache<number[]>(embKey);
  if (!vec) {
    vec = await embedText(searchText, "RETRIEVAL_QUERY", 8_000);
    if (vec) setCache(embKey, vec, 3600);
  }
  if (!vec) return [];
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/match_cerebro_articles`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
      // ⚠️ PISO 0.60 + DUAS FAIXAS, calibrado por MEDIÇÃO (2026-08-31), não por
      // chute. Histórico: 0.40 não filtrava nada (beisebol trazia r/MMA); subiu
      // para 0.65 e passou a matar sinal legítimo. Medido nos dois regimes:
      //    ruído  (MMA p/ beisebol, futebol p/ Valorant) → 0.564–0.573
      //    ruído  ("Fila Amaldiçoada" p/ Valorant)       → 0.587
      //    ruído  (LCS p/ pergunta de LCK)               → 0.593
      //    SINAL  ("Alcaraz anuncia volta" p/ Alcaraz)   → 0.624  ← 0.65 matava
      //    sinal  (Lula p/ pergunta do Lula)             → 0.731–0.741
      //    sinal  (preço do BTC p/ pergunta do BTC)      → 0.744–0.764
      // Ou seja: NÃO existe um piso único que separe os dois grupos. Perguntas
      // de ENTIDADE ("Alcaraz vs Sinner") comprimem a similaridade — o artigo
      // certo fala de OUTRA partida do mesmo torneio, então o vetor fica no meio
      // do caminho. Por isso a decisão virou de duas faixas (ver ALTA_CONFIANCA):
      // acima de 0.65 o vetor decide sozinho; entre 0.60 e 0.65 ele só entra se
      // o texto confirmar uma entidade da pergunta. Abaixo de 0.60 nem busca.
      body: JSON.stringify({ query_embedding: `[${vec.join(",")}]`, match_count: 6, min_similarity: PISO_SEMANTICO }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return []; // RPC ausente (migração não aplicada) → fallback FTS
    const rows = await res.json() as Array<{ title: string; summary: string | null; source: string; published_at: string | null; similarity?: number }>;
    return rows.map((r) => ({
      title: r.title, summary: (r.summary ?? "").slice(0, 250),
      source: r.source, kind: "artigo" as const, date: r.published_at ?? undefined, _semantic: true,
      _sim: typeof r.similarity === "number" ? r.similarity : undefined,
    }));
  } catch { return []; }
}

export async function fetchCerebroContext(
  title: string,
  description?: string,
  /** `true` = o contexto vai INFLUENCIAR PREÇO → só notícia fresca entra.
   *  Padrão `false` porque as telas de análise e o chat EXPLICAM o mercado, e ali
   *  um artigo de duas semanas ainda ajuda a entender. Ver MAX_IDADE_PRECIFICACAO_DIAS. */
  paraPrecificar = false,
  /** Quando o mercado fecha (epoch ms). Só é usado na precificação, para a janela
   *  de notícia acompanhar o relógio do mercado — ver `janelaDeNoticia`. */
  fechaEmMs?: number,
  /** Categoria do mercado (esports, sports, crypto...). Destrava a regra do
   *  confronto: sem ela, não há como saber se um artigo é da mesma área. */
  categoriaMercado?: string,
  /**
   * Quem chama em LOTE desliga o que gasta cota do site inteiro: a busca
   * semântica (1 embedding por consulta, teto de 1000/dia no Gemini grátis,
   * dividido com o backfill) e a expansão por IA. A régua de relevância é a
   * mesma — só o alcance fica no full-text.
   */
  opcoes: { semantica?: boolean; expansaoPorIA?: boolean } = {},
): Promise<{ context: string; hits: CerebroHit[] }> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return { context: "", hits: [] };
  const original = `${title} ${description ?? ""}`.trim();
  if (!original) return { context: "", hits: [] };

  try {
    // Títulos de mercado chegam em inglês, mas o índice FTS é português —
    // traduzir antes de extrair keywords multiplica o recall ("Iran"→"Irã",
    // "withdrawal"→"retirada"). Cache 24h; falha cai no texto original.
    let searchText = original;
    if (looksEnglish(original)) {
      const translated = await translateToPt(original);
      if (translated) searchText = translated;
    }

    const kw = topKeywords(searchText);
    if (!kw) return { context: "", hits: [] };
    // Guardado aqui porque a régua de relevância lá embaixo depende disto.
    const confronto = entidadesDoConfronto(searchText);

    // Busca semântica em PARALELO com a cascata FTS (fallback gracioso: [] sem embeddings).
    const semanticP = opcoes.semantica === false ? Promise.resolve([] as CerebroHit[]) : semanticCerebro(searchText);

    // Cascata precisão→recall: AND de todos os termos; sem hit, OR só dos
    // termos distintivos (websearch); por fim, o termo mais forte (o maior).
    let hits = await queryCerebro(kw);
    let usedFallback = false;
    const words = kw.split(" ");

    // E ENTRE CONCEITOS, OU DENTRO DO CONCEITO. É a consulta que faltava.
    //
    // O caminho antigo tinha só dois extremos: um E de todos os termos crus (que
    // erra o idioma e volta vazio) e um OU frouxo de tudo (que traz lixo — para
    // "Brazil Presidential Election" vinha "Cartola 2026: dicas", casando só
    // "brasil"). O filtro de relevância então descartava tudo, com razão, e a
    // tela ficava seca. Medido em 05/09: 28,5% de cobertura nos 200 mercados de
    // maior volume.
    //
    // Aqui cada conceito vira um grupo com suas variantes em português, e a
    // consulta exige TODOS os conceitos, aceitando qualquer variante de cada um:
    //   (eleição | eleições | eleitoral) & (presidente | presidencial) & brasil
    // Precisão de E com o alcance de OU — sem depender de tradutor externo.
    if (hits.length === 0) {
      const tsq = tsqueryDeGrupos(gruposDeTermos(words));
      if (tsq) {
        // `_preciso`: estes hits casaram TODOS os conceitos na consulta. A marca
        // importa na hora de filtrar — ver a nota em `relevant`.
        hits = (await queryCerebro(tsq, "fts")).map((h) => ({ ...h, _preciso: true }));
        usedFallback = true;
      }
    }

    // TRADUÇÃO SEM REDE, antes de gastar os fallbacks. O título vem em inglês e o
    // acervo é gravado em português (o coletor traduz na entrada) — então a
    // consulta crua erra o idioma e volta vazia. Medido em 05/09: só 28,5% dos
    // 200 mercados de maior volume achavam contexto, e entre os secos estavam os
    // MAIORES ("Brazil Presidential Election", "Fed Decision in September?").
    //
    // Vem antes da tradução por API de propósito: os três tradutores gratuitos
    // respondem 429 com frequência, e a busca não pode depender de serviço
    // instável. O dicionário cobre o vocabulário recorrente de mercado sem rede.
    if (hits.length === 0) {
      const emPortugues = enriquecerComPortugues(words);
      if (emPortugues.length > words.length) {
        hits = await queryCerebro(emPortugues.join(" or "), "wfts");
        usedFallback = true;
      }
    }

    if (hits.length === 0 && words.length > 1) {
      const distinctive = words.filter((w) => w.length >= 5).slice(0, 3);
      const orTerms = distinctive.length > 0 ? distinctive : words;
      hits = await queryCerebro(orTerms.join(" or "), "wfts");
      usedFallback = true;
    }
    if (hits.length === 0 && words.length > 1) {
      const strongest = [...words].sort((a, b) => b.length - a.length)[0];
      hits = await queryCerebro(strongest);
      usedFallback = true;
    }
    // Miss total mesmo após tradução e OR: expande a consulta com a IA
    if (hits.length === 0 && opcoes.expansaoPorIA !== false) {
      const expanded = await expandQueryTerms(searchText);
      if (expanded.length > 0) {
        hits = await queryCerebro(expanded.join(" or "), "wfts");
        usedFallback = true;
      }
    }

    // Junta os hits semânticos (embeddings) aos do FTS. Sem embeddings disponíveis,
    // semanticHits é [] e o resultado é IDÊNTICO ao FTS de antes (fallback gracioso).
    const semanticHits = await semanticP;
    if (hits.length === 0 && semanticHits.length === 0) return { context: "", hits: [] };

    // Dedupe + re-rank DENTRO de cada grupo: sínteses (âncora de qualidade) na
    // frente; nos artigos, intercala os do FTS (por sobreposição de termos) com os
    // semânticos (por similaridade) — o semântico NÃO é rebaixado por não ter match
    // de palavra-chave, que é exatamente o ponto dele.
    // ⛔ NADA RELEVANTE > RUÍDO — mas o corte tem que ser fino, não cego.
    // Havia aqui um `if (usedFallback && semanticHits.length === 0) return vazio`.
    // A intenção era certa (contexto irrelevante convida o modelo a inventar),
    // mas ele desistia ANTES do filtro de sobreposição lá embaixo — e levava
    // junto acerto legítimo. Flagrado em 31/08: "Tennis: Alcaraz vs Sinner - US
    // Open" devolvia ZERO enquanto o Cérebro tinha "Alcaraz anuncia volta para
    // defender título" — casava o nome próprio, e mesmo assim ia para o lixo.
    // O corte fino (`relevant`, 2+ termos distintivos) já faz esse trabalho sem
    // efeito colateral, e o `hits.length === 0` no fim garante o mesmo vazio.
    void usedFallback; // mantido: alimenta o log de diagnóstico da cascata

    const deduped = dedupeByTitle([...hits, ...semanticHits]);
    // Sínteses NÃO entram mais incondicionalmente na frente: elas são âncora de
    // qualidade, mas uma síntese de cripto liderando uma pergunta sobre o Lula é
    // ruído bem formatado. Agora concorrem por relevância como o resto.
    // Quem entra no contexto, por origem:
    //  · semântico ACIMA de 0.65 → entra sozinho (faixa provada precisa);
    //  · semântico entre 0.60 e 0.65 → só com confirmação lexical, porque essa
    //    faixa mistura o artigo certo do torneio certo (0.624) com discussão
    //    diária genérica do mesmo subreddit (0.636 — MAIS alto que o sinal!).
    //    O vetor sozinho não separa os dois; o nome próprio separa.
    //  · FTS → sempre precisa de 2+ termos distintivos, porque uma palavra comum
    //    cola qualquer coisa (a pergunta sobre o Lula trazia síntese de cripto,
    //    "El Niño navio" e "Discord Justiça Federal", cada um tocando UM termo).
    // EXCEÇÃO DO CONFRONTO. A régua de "2+ termos distintivos" existe porque
    // palavra comum cola qualquer coisa. Só que num confronto os termos SÃO os
    // dois times — e o artigo mais valioso costuma falar de UM deles: "Spirit
    // soar into semi-finals over FURIA" é notícia de primeira sobre o Spirit e
    // não menciona o Falcons. Exigir os dois joga fora justamente a cobertura.
    //
    // Afrouxar sozinho seria pior: "Spirit" casa "Spirit Airlines" (temos um
    // artigo assim, da Decrypt), e um mercado de CS2 receberia notícia de
    // companhia aérea como contexto. Por isso o afrouxamento vem com trava de
    // DOMÍNIO: um nome só basta, desde que o artigo seja da mesma área do
    // mercado. A área do artigo é a categoria com que ele foi coletado.
    const dominio = dominioDoMercado(categoriaMercado);
    const umNomeBasta = confronto !== null && dominio !== null;
    // Os grupos carregam as variantes em português dos mesmos conceitos — sem
    // isso, um hit encontrado PELA tradução seria descartado aqui por não casar
    // o termo em inglês, e a expansão não serviria para nada.
    const grupos = gruposDeTermos(words);
    const relevant = (h: CerebroHit) => {
      // CONFIA NA CONSULTA PRECISA. O banco casou todos os conceitos no texto
      // INTEIRO do artigo; o filtro aqui só enxerga o título e 250 caracteres de
      // resumo. Reconferir num pedaço menor do que o banco leu era rejeitar
      // acerto legítimo por falta de espaço.
      //
      // Medido em 05/09, e foi a descoberta que virou o jogo: para 120 mercados
      // de maior volume, o banco devolvia algo em 100% deles e só 30% passavam
      // no filtro — 84 mercados perdidos DEPOIS de encontrados, não por falta de
      // acervo. É a diferença entre "não temos notícia" e "temos e jogamos fora".
      if (h._preciso) return true;
      if (h._semantic && (h._sim ?? 0) >= ALTA_CONFIANCA) return true;
      if (overlapsGrupos(h, grupos)) return true;
      if (!umNomeBasta || h.kind !== "artigo") return false;
      const cat = (h.category ?? "").toLowerCase();
      return dominio.has(cat) && overlapsGrupos(h, grupos, 1);
    };
    const termosRank = enriquecerComPortugues(words);
    // Síntese velha demais sai aqui. Na precificação o corte é bem mais duro
    // (janelaDeNoticia, logo abaixo); este é o teto do caminho de explicação.
    const synth = rankHits(deduped.filter((h) => h.kind === "síntese" && sinteseUtil(h.date)), termosRank).filter(relevant);
    const ftsArts = rankHits(deduped.filter((h) => h.kind === "artigo" && !h._semantic), termosRank).filter(relevant);
    // .filter(relevant) TAMBÉM aqui: antes o grupo semântico entrava inteiro sem
    // passar pela régua — era por onde a faixa 0.60–0.65 vazaria sem confirmação.
    const semArts = deduped.filter((h) => h.kind === "artigo" && h._semantic).filter(relevant);
    hits = [...synth, ...interleave(semArts, ftsArts)].slice(0, 6);
    // Corte de frescor SÓ na precificação — medido: notícia velha empurrava a
    // estimativa na direção errada (corr −0,35). Melhor não ter contexto do que
    // ter contexto vencido, porque contexto vencido não é neutro: ele convence.
    if (paraPrecificar) {
      const janela = janelaDeNoticia(fechaEmMs);
      hits = hits
        .filter((h) => noticiaFresca(h.date, janela))
        // DENTRO da janela, o mais novo primeiro. O ranking geral pesa relevância
        // acima de recência (certo para explicar), mas aqui todos já passaram no
        // corte de relevância — entre eles, o que o mercado teve MENOS tempo de
        // absorver é o mais valioso.
        .sort((a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime());
    }
    if (hits.length === 0) return { context: "", hits: [] };

    const note = "";
    // A DATA entra na linha. Sem ela, o modelo lia "síntese · Cerebro IA" e
    // tratava conteúdo de dois meses atrás como se fosse de hoje — e quem lia a
    // análise não tinha como saber. Data é metade da informação de um contexto.
    const context = note + hits.map((h, i) => {
      const quando = h.date ? ` · ${new Date(h.date).toLocaleDateString("pt-BR")}` : "";
      return `[C${i + 1}] (${h.kind} · ${h.source}${quando}) "${h.title}"\n${h.summary}`;
    }).join("\n\n");
    return { context, hits };
  } catch { return { context: "", hits: [] }; }
}

/** Busca o histórico de preço do mercado (snapshots) e calcula momentum. */
export async function fetchMarketMomentum(marketId: string | undefined, source: string): Promise<string> {
  if (!marketId || !SUPABASE_URL || !SUPABASE_KEY) return "";
  const rawId = marketId.replace(/^(poly-|kalshi-|manifold-)/, "");
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  try {
    const url = `${SUPABASE_URL}/rest/v1/market_snapshots?market_id=eq.${encodeURIComponent(rawId)}&source=eq.${encodeURIComponent(source)}&snapped_at=gte.${since}&select=yes_prob,snapped_at&order=snapped_at.asc`;
    const res = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, signal: AbortSignal.timeout(6_000) });
    if (!res.ok) return "";
    const rows = await res.json() as Array<{ yes_prob: number; snapped_at: string }>;
    if (rows.length < 3) return "";
    const first = rows[0].yes_prob;
    const last = rows[rows.length - 1].yes_prob;
    const max = Math.max(...rows.map((r) => r.yes_prob));
    const min = Math.min(...rows.map((r) => r.yes_prob));
    const change = last - first;
    const days = Math.round((new Date(rows[rows.length - 1].snapped_at).getTime() - new Date(rows[0].snapped_at).getTime()) / 86_400_000);
    const trend = Math.abs(change) < 3 ? "estável" : change > 0 ? `subindo (+${change.toFixed(0)}pp)` : `caindo (${change.toFixed(0)}pp)`;
    return `TRAJETÓRIA DO MERCADO (${days}d, ${rows.length} snapshots): de ${first.toFixed(0)}% → ${last.toFixed(0)}% — tendência ${trend}. Faixa: ${min.toFixed(0)}%–${max.toFixed(0)}%.`;
  } catch { return ""; }
}

// ── AI Forecast Log (track record + divergências) ───────────────────────────
// Registra cada fair value que a IA gera, para depois medir a calibração real
// da própria IA (Brier) e surfaçar onde ela mais discorda do mercado.
