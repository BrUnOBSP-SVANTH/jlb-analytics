/**
 * NOTÍCIAS DOS MERCADOS — a seção da home que mostra o que o Cérebro coleta.
 *
 * O QUE ACONTECIA (30/11/2026). O servidor coletou ~80 mil notícias em dois
 * meses e nenhuma aparecia como notícia: elas alimentavam a análise da IA e
 * surgiam só como etiquetas pequenas, em inglês, dentro da página de cada
 * mercado. O fundador voltou de viagem achando que o site tinha parado.
 *
 * Por que não "as últimas que chegaram": a maior parte do acervo não tem
 * mercado nenhum (promoção de videogame, crítica de filme). Aqui entra só a
 * notícia que a MESMA régua da análise (`fetchCerebroContext`) liga a um
 * mercado do catálogo — sem a busca semântica: ela gasta a cota diária de
 * embeddings, que é do site inteiro, e não devolve o endereço da notícia.
 *
 * Montada em segundo plano, de 2 em 2 horas, e guardada no banco: o visitante
 * lê pronto. Montar no pedido seria repetir o arranque frio de 10,5 s que o
 * catálogo já teve (Auditoria 21/09, DES-02).
 */
import { fetchCerebroContext } from "./cerebro.ts";
import { traduzirLote } from "./translate.ts";
import { lerCatalogo, salvarCatalogo } from "./catalogoPersistido.ts";
import { comOrcamento } from "./marketCatalog.ts";
import { log } from "./log.ts";
import { linkExternoPermitido } from "../../shared/plataforma.ts";
import type { NoticiaDeMercado, NoticiasDosMercados } from "../../shared/tiposNoticias.ts";

export const JANELA_DA_NOTICIA_HORAS = 48;
export const QUANTAS_NOTICIAS = 8;
/** No máximo duas por mercado: a seção não pode virar o noticiário de um assunto só. */
const POR_MERCADO = 2;
/**
 * Os primeiros do catálogo. Cada um é uma cascata de consultas ao banco (~1 s);
 * com 30, a régua da entidade deixou só 4 notícias de 2 mercados (01/12/2026).
 */
const MERCADOS_CONSULTADOS = 60;

/**
 * Fórum não é redação, e casa de aposta não entra.
 *
 * O coletor lê subreddits (r/sportsbook, r/Predictem…) e o blog do Kalshi para
 * alimentar a análise. Mostrar e linkar isso na vitrine é outra coisa: desde a
 * MP 1.394 (25/09/2026), conteúdo que "facilite o acesso" a aposta é proibido.
 */
const FONTES_FORA_DA_VITRINE = new Set(["kalshi blog", "polymarket blog"]);
export function fonteDaVitrine(fonte: string | undefined): boolean {
  const f = (fonte ?? "").trim();
  if (!f || f.startsWith("r/")) return false;
  return !FONTES_FORA_DA_VITRINE.has(f.toLowerCase());
}

/**
 * Quando a notícia é de. A coleta tem hora exata; a publicação às vezes só tem
 * o dia. Notícia velha coletada agora (feed que republica) não pode passar por
 * nova: as DUAS datas precisam caber na janela — a do dia com um dia de folga.
 */
export function cabeNaJanela(n: { date?: string; coletadaEm?: string }, agora: number): boolean {
  const limite = agora - JANELA_DA_NOTICIA_HORAS * 3_600_000;
  const coletada = n.coletadaEm ? new Date(n.coletadaEm).getTime() : NaN;
  if (!Number.isFinite(coletada) || coletada < limite) return false;
  if (!n.date) return true;
  const publicada = new Date(n.date).getTime();
  if (!Number.isFinite(publicada)) return true;
  return publicada >= limite - 24 * 3_600_000;
}

const normalizar = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * 🔴 A MANCHETE PRECISA NOMEAR O MESMO ALGUÉM (medido em 01/12/2026).
 *
 * A régua da análise foi feita para dar CONTEXTO à IA, que lê e descarta o que
 * não serve. Na vitrine não há quem descarte: na primeira montagem real, 5 das
 * 8 ligações estavam erradas — "Bitcoin se recupera para US$ 61 mil" ligada a
 * "Jensen Huang deixa a NVIDIA?", a eleição do São Paulo FC ligada à
 * presidencial americana de 2028, contratação do Cruzeiro-AL ligada ao
 * campeão do futebol americano. Casaram por palavra genérica (mês, "eleição",
 * "futebol").
 *
 * Aqui a ligação só vale se o TÍTULO da notícia citar uma entidade do título
 * do mercado — gente, país, empresa, sigla —, nunca palavra de pergunta.
 * Mercado sem entidade nenhuma ("Presidential Election Winner 2028") não liga
 * a notícia nenhuma: genérico demais para dizer que uma manchete é dele.
 */
const GENERICAS = new Set([
  "will", "next", "who", "what", "which", "when", "how", "the", "and", "for", "with", "from", "into", "out",
  "new", "again", "before", "after", "end", "top", "best", "yes", "not", "any", "more", "than", "most",
  "election", "elections", "presidential", "president", "winner", "winners", "champion", "championship",
  "price", "above", "below", "reach", "hit", "government", "prime", "minister", "decision", "rate", "rates",
  "market", "company", "model", "year", "pro", "football", "league", "cup", "world", "series", "game",
  "match", "team", "party", "house", "senate", "governor", "mayor", "ceo", "bank", "announce", "announces",
  "launch", "token", "solved", "problem", "prize", "formed", "nominee", "nomination", "win", "wins",
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
  "november", "december", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
]);

/** Entidades do título do mercado: palavra que começa em maiúscula, com 3+ letras, que não é genérica. */
export function entidadesDoTitulo(titulo: string): string[] {
  const palavras = titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[A-Za-z][A-Za-z0-9]*/g) ?? [];
  return Array.from(new Set(palavras
    .filter((p) => /^[A-Z]/.test(p) && p.length >= 3)
    .map((p) => p.toLowerCase())
    .filter((p) => !GENERICAS.has(p))));
}

/**
 * A manchete cita alguma das entidades? Palavra INTEIRA — casar por pedaço já
 * mordeu este projeto 4 vezes (ver CLAUDE.md). A única folga é de sufixo, e só
 * em palavra de 5+ letras: "Israel" × "Israeli", "Nvidia" × "Nvidias".
 */
export function citaEntidade(manchete: string, entidades: ReadonlyArray<string>): boolean {
  if (entidades.length === 0) return false;
  const palavras = normalizar(manchete).split(" ").filter(Boolean);
  return entidades.some((e) => palavras.some((p) =>
    p === e || (Math.min(p.length, e.length) >= 5 && (p.startsWith(e) || e.startsWith(p)))));
}

export interface LigacaoNoticiaMercado {
  noticia: { title: string; source: string; url?: string; date?: string; coletadaEm?: string };
  mercado: { id: string; titulo: string };
}

/** Pura: de todas as ligações achadas, as que vão para a tela — mais novas primeiro. */
export function escolherNoticias(
  ligacoes: ReadonlyArray<LigacaoNoticiaMercado>,
  agora: number,
  max = QUANTAS_NOTICIAS,
): LigacaoNoticiaMercado[] {
  const quando = (l: LigacaoNoticiaMercado) => new Date(l.noticia.coletadaEm ?? 0).getTime();
  const candidatas = ligacoes
    .filter((l) => l.noticia.url && linkExternoPermitido(l.noticia.url) && fonteDaVitrine(l.noticia.source))
    .filter((l) => cabeNaJanela(l.noticia, agora))
    .sort((a, b) => quando(b) - quando(a));
  const vistas = new Set<string>();
  const porMercado = new Map<string, number>();
  const escolhidas: LigacaoNoticiaMercado[] = [];
  for (const l of candidatas) {
    // A mesma notícia chega ligada a vários mercados, e redações diferentes
    // repetem a manchete da agência: uma vez só, pelo endereço OU pelo título.
    const titulo = normalizar(l.noticia.title);
    if (vistas.has(l.noticia.url!) || vistas.has(titulo)) continue;
    const n = porMercado.get(l.mercado.id) ?? 0;
    if (n >= POR_MERCADO) continue;
    vistas.add(l.noticia.url!);
    vistas.add(titulo);
    porMercado.set(l.mercado.id, n + 1);
    escolhidas.push(l);
    if (escolhidas.length >= max) break;
  }
  return escolhidas;
}

interface MercadoDoCatalogo {
  id?: string; question?: string; category?: string; closed?: boolean; active?: boolean; endDate?: string;
}

/** A tarefa de fundo. Devolve a lista montada (a tarefa ignora; quem testa lê). */
export async function atualizarNoticiasDosMercados(base = `http://localhost:${process.env.PORT ?? 3001}`): Promise<NoticiaDeMercado[]> {
  const r = await fetch(`${base}/api/polymarket/markets?limit=300`, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`catálogo respondeu HTTP ${r.status}`);
  const { markets = [] } = (await r.json()) as { markets?: MercadoDoCatalogo[] };
  const agora = Date.now();
  const vivos = markets
    .filter((m) => m.id && m.question && m.closed !== true && m.active !== false)
    .filter((m) => !m.endDate || new Date(m.endDate).getTime() > agora)
    .slice(0, MERCADOS_CONSULTADOS);

  const ligacoes: LigacaoNoticiaMercado[] = [];
  // Dois por vez: cada mercado é uma cascata de consultas ao banco, e o plano
  // grátis tem 0,1 CPU. Ninguém está esperando — a pressa aqui não compra nada.
  for (let i = 0; i < vivos.length; i += 2) {
    const lote = vivos.slice(i, i + 2);
    const achados = await Promise.all(lote.map((m) => comOrcamento(
      fetchCerebroContext(m.question!, undefined, false, undefined, m.category, { semantica: false, expansaoPorIA: false })
        .catch(() => null),
      20_000,
    )));
    achados.forEach((achado, j) => {
      const entidades = entidadesDoTitulo(lote[j].question!);
      for (const h of achado?.hits ?? []) {
        if (h.kind !== "artigo" || !h.url || !citaEntidade(h.title, entidades)) continue;
        ligacoes.push({ noticia: h, mercado: { id: String(lote[j].id), titulo: lote[j].question! } });
      }
    });
  }

  const escolhidas = escolherNoticias(ligacoes, agora);
  // A mesma tradução guardada do catálogo: cada título custa IA uma vez na vida.
  // Prazo longo porque aqui é tarefa de fundo; o que não ficar pronto sai no
  // original e já estará traduzido na próxima volta.
  const { traducoes } = await traduzirLote(
    [...escolhidas.map((l) => l.noticia.title), ...escolhidas.map((l) => l.mercado.titulo)],
    60_000,
  );
  const itens: NoticiaDeMercado[] = escolhidas.map((l) => ({
    titulo: l.noticia.title,
    tituloPt: traducoes[l.noticia.title],
    fonte: l.noticia.source,
    url: l.noticia.url!,
    publicadaEm: l.noticia.date,
    coletadaEm: l.noticia.coletadaEm,
    mercado: { id: l.mercado.id, titulo: l.mercado.titulo, tituloPt: traducoes[l.mercado.titulo] },
  }));
  if (itens.length > 0) await salvarCatalogo("noticias", itens);
  const resumo = `${itens.length} notícias de ${new Set(itens.map((i) => i.mercado.id)).size} mercados (${ligacoes.length} ligações em ${vivos.length} mercados)`;
  log.info(`[noticias-dos-mercados] ${resumo}`);
  return itens;
}

/** O que a rota serve: a última lista guardada, com a data dela. */
export async function lerNoticiasDosMercados(): Promise<NoticiasDosMercados> {
  const copia = await lerCatalogo<NoticiaDeMercado>("noticias");
  return { itens: copia?.itens ?? [], atualizadoEm: copia?.atualizadoEm ?? null };
}
