/**
 * TrendingCard — card de mercado/post da lista de Apostas. Extraído de
 * pages/Apostas.tsx. Comportamento idêntico. Memoizado para não re-renderizar a
 * lista inteira quando só um card muda (preço ao vivo).
 */
import { useState, useEffect, useRef, memo } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import AnimatedSection from "@/components/AnimatedSection";
import {
  Languages, Clock, TrendingUp, MessageSquare, BarChart2, Flame, Sparkles,
  ArrowRight, ChevronUp, ChevronDown, ExternalLink, Scale, BookmarkCheck, Bookmark,
} from "lucide-react";
import { addToWatchlist, removeFromWatchlist, isWatched } from "@/lib/watchlist";
import { useLivePrice } from "@/lib/livePrices";
import { traduzir, pareceEmPortugues } from "@/lib/traducao";
import { type TrendingItem, CATEGORY_LABELS } from "@/lib/trending";
import { linkExternoPermitido, nomeDaPlataforma, verNaPlataforma, volumeNaMoeda } from "@shared/plataforma";
import {
  ProbSparkline, MarketBadge, SentimentBadge, SourceBadge, ProbHero, ProbBar, MultiOutcomePills, TituloDeMercado,
} from "@/components/mercados/cards";
import { NewsAnalysisPanel } from "@/components/mercados/panels";
import { useEdge } from "@/components/mercados/edgeStore";
import { BARRA_DA_PROBABILIDADE } from "@/lib/corDeProbabilidade";

function formatAge(hours: number) {
  if (hours < 1) return `${Math.round(hours * 60)}min atrás`;
  if (hours < 24) return `${Math.round(hours)}h atrás`;
  return `${Math.round(hours / 24)}d atrás`;
}

function TrendingCardBase({ item, onCompare, inCompare, indice = 0 }: {
  item: TrendingItem;
  /** Posição na lista — escalona a entrada dos cards. Ver o uso no AnimatedSection. */
  indice?: number;
  onCompare?: (item: TrendingItem) => void;
  inCompare?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false); // botão único "Analisar" abre as ferramentas
  const [translation, setTranslation] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [watched, setWatched] = useState(() => isWatched(item.id));
  const [probFlash, setProbFlash] = useState<"up" | "down" | null>(null);
  const prevProbRef = useRef<number | undefined>(item.yesProb);
  const jlbEdge = useEdge(item.id);
  // Preço ao vivo via WebSocket (fallback = valor do fetch da lista)
  const { pct: livePct, flash: liveFlash } = useLivePrice(item.id, (item.yesProb ?? 0.5) * 100);

  const isMarket = item.source === "polymarket" || item.source === "kalshi";

  // Detecta mudança de probabilidade e dispara animação de flash
  useEffect(() => {
    const prev = prevProbRef.current;
    if (prev === undefined || item.yesProb === undefined) { prevProbRef.current = item.yesProb; return; }
    const diff = item.yesProb - prev;
    if (Math.abs(diff) >= 0.005) {
      setProbFlash(diff > 0 ? "up" : "down");
      const t = setTimeout(() => setProbFlash(null), 900);
      prevProbRef.current = item.yesProb;
      return () => clearTimeout(t);
    }
  }, [item.yesProb]);

  useEffect(() => {
    if (!isMarket || pareceEmPortugues(item.title)) return;
    let cancelado = false;
    setTranslating(true);
    // `traduzir` agrupa os pedidos de todos os cards visíveis numa requisição
    // só (lib/traducao.ts). Antes eram 20 chamadas por carregamento de página.
    void traduzir(item.title).then((t) => {
      if (cancelado) return;
      // `null` = não há tradução útil (falhou, ou saiu igual ao original). Nesse
      // caso a segunda linha simplesmente não existe — era ela que fazia TODO
      // card mostrar o título duas vezes.
      setTranslation(t);
      setTranslating(false);
    });
    return () => { cancelado = true; };
  }, [item.id, isMarket, item.title]);

  function handleBookmark() {
    if (watched) {
      removeFromWatchlist(item.id);
      setWatched(false);
      toast("Removido da watchlist");
    } else {
      addToWatchlist({
        id: item.id,
        title: item.title,
        source: item.source as "polymarket" | "kalshi" | "reddit",
        yesProb: item.yesProb,
        externalUrl: item.externalUrl,
        category: item.normalizedCategory,
      });
      setWatched(true);
      toast("Adicionado à watchlist", { description: "Visível no Dashboard." });
    }
  }

  async function handleTranslate() {
    if (translation) { setTranslation(null); return; }
    setTranslating(true);
    setTranslation(await traduzir(item.title));
    setTranslating(false);
  }

  return (
    // Entrada escalonada: os cards aparecem em cascata em vez de tudo de uma vez.
    // Teto de 0,24s (8 cards) — além disso o último da tela demoraria a existir, e
    // esperar por enfeite é o tipo de coisa que faz o site parecer lento.
    <AnimatedSection className="h-full flex flex-col" delay={Math.min(indice, 8) * 0.03}>
      {/* A PROBABILIDADE DESENHA O PRÓPRIO CARD.
          A borda superior é preenchida na largura da chance de SIM: 80% de chance,
          80% de barra. É dado virando visual, não enfeite colado por cima — quem
          bate o olho numa lista já lê a distribuição antes de ler qualquer número.
          Fica embaixo do conteúdo (z-0) e some no `prefers-reduced-motion`? Não:
          é estática, não é movimento — quem pediu menos animação continua vendo. */}
      <div className="glass-card card-lift rounded-xl p-5 flex-1 flex flex-col relative overflow-hidden">
        {item.yesProb !== undefined && (
          <span
            aria-hidden="true"
            className={`absolute top-0 left-0 h-[2px] transition-[width] duration-700 ease-out ${BARRA_DA_PROBABILIDADE}/70`}
            style={{ width: `${Math.max(4, Math.min(100, livePct))}%` }}
          />
        )}
        {/* ── Cabeçalho: pergunta + probabilidade protagonista ── */}
        <div className="flex items-start justify-between gap-3 mb-2.5">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {/* O pontinho de "quão em alta". Eram três FAMÍLIAS de cor para um
                ponto de 8px — verde, dourado e um dourado mais fraco —, e a
                troca de verde para dourado no meio da escada não dizia nada:
                quem olha não sabe que 69 vira dourado e 70 vira verde. Uma
                intensidade só, em três degraus, lê como intensidade. E devolve
                mais um verde para o que verde significa aqui: subiu. */}
            <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
              item.score >= 70 ? "bg-gold animate-pulse" : item.score >= 40 ? "bg-gold/60" : "bg-gold/25"
            }`} />
            {/* TRV-06: o mesmo bloco de título e tradução das outras duas
                telas — antes cada uma tinha o seu, com número de linhas e tom
                de dourado diferentes. */}
            <TituloDeMercado
              titulo={item.title}
              subtitulo={item.subtitulo}
              traducao={translation}
              traduzindo={translating && isMarket}
              href={isMarket ? `/mercados/${item.id}` : undefined}
            />
          </div>
          {/* Número-herói (mercados binários) */}
          {item.yesProb !== undefined && !item.parsedOutcomes && (
            <ProbHero prob={livePct / 100} flash={liveFlash ?? probFlash} />
          )}
        </div>

        {/* ── Badges ── */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <SourceBadge source={item.source} subreddit={item.subreddit} />
          {item.badge && <MarketBadge badge={item.badge} endDate={item.endDate} />}
          {jlbEdge && Math.abs(jlbEdge.edge) >= 4 && (
            <span
              title={`Fair value JLB: ${jlbEdge.aiFairValue}% vs mercado — clique em Analisar`}
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                jlbEdge.edge > 0
                  ? "border-positive/40 bg-positive/10 text-positive"
                  : "border-negative/40 bg-negative/10 text-negative"
              }`}
            >
              JLB {jlbEdge.edge > 0 ? "+" : ""}{jlbEdge.edge}pp
            </span>
          )}
          {/* MKT-03: a etiqueta de CATEGORIA sempre existe, mesmo que seja
              "Outros". Antes ela sumia quando a categoria era desconhecida, e o
              selo de sentimento ao lado passava a ocupar o lugar dela — a
              auditoria fotografou "POSITIVO" onde os vizinhos mostravam
              Política, Esportes e Cripto. Slot vazio é slot que outro campo
              ocupa. */}
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-primary/20 bg-primary/5 text-primary">
            {CATEGORY_LABELS[item.normalizedCategory] ?? "Outros"}
          </span>
          {/* E o sentimento vira o que ele é: uma leitura do TEXTO, não uma
              categoria. O prefixo diz isso em uma palavra. */}
          {item.sentiment.label !== "Neutro" && <SentimentBadge label={item.sentiment.label} />}
          {item.ageHours > 0 && (
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              {/* No Manifold o relógio é a última atividade, não a criação
                  (buildManifoldItem) — e o rótulo diz isso. */}
              <Clock className="w-3 h-3" aria-hidden="true" />
              {item.source === "manifold" ? "ativo " : ""}{formatAge(item.ageHours)}
            </span>
          )}
          {/* Tradução como chip discreto no fim da linha (não gasta uma linha própria) */}
          {isMarket && translation && (
            <button onClick={() => setTranslation(null)}
              className="alvo-minimo text-[11px] text-muted-foreground hover:text-gold transition-colors gap-0.5">
              <Languages className="w-3 h-3" aria-hidden="true" />ocultar
            </button>
          )}
          {!isMarket && (
            <button onClick={handleTranslate} disabled={translating}
              className="alvo-minimo text-[11px] text-muted-foreground hover:text-gold transition-colors gap-0.5 disabled:opacity-50">
              <Languages className="w-3 h-3" aria-hidden="true" />
              {translating ? "traduzindo..." : translation ? "ocultar" : "traduzir"}
            </button>
          )}
        </div>

        {/* ── Probabilidade: barra SIM/NÃO (binário) ou breakdown (multi-outcome) ── */}
        {item.parsedOutcomes ? (
          <div className="mb-3">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1.5">Probabilidades</p>
            <MultiOutcomePills outcomes={item.parsedOutcomes} independentes={item.grupo === "independentes"} ocultas={item.opcoesOcultas} />
          </div>
        ) : item.yesProb !== undefined ? (
          <div className="mb-3"><ProbBar prob={livePct / 100} /></div>
        ) : null}

        {/* ── Mini-tendência 7d (mercados) ── */}
        {item.source === "polymarket" && item.clobTokenIds && !item.parsedOutcomes && (
          <ProbSparkline tokenIds={item.clobTokenIds} marketId={item.id} source="polymarket" />
        )}
        {item.source === "kalshi" && !item.parsedOutcomes && (
          <ProbSparkline marketId={item.id} source="kalshi" />
        )}

        {/* ── Stats + insight (compacto) ── */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2 mb-2">
          {item.upvotes !== undefined && (
            <span className="flex items-center gap-1"><TrendingUp className="w-3 h-3" />{item.upvotes.toLocaleString()} votos</span>
          )}
          {item.comments !== undefined && (
            <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" />{item.comments.toLocaleString()} coment.</span>
          )}
          {item.volume !== undefined && (
            <span className="flex items-center gap-1"><BarChart2 className="w-3 h-3" />{volumeNaMoeda(item.volume, item.source)} volume</span>
          )}
        </div>
        {/* MKT-08: quando não há nada específico a dizer sobre este mercado
            hoje, a linha some. A versão anterior repetia a mesma frase em 12 dos
            20 cards — e frase repetida ensina a pular a leitura. */}
        {item.whyTrending && (
          <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-1 mb-3 max-w-prose">
            <Flame className="w-3 h-3 text-primary/50 inline mr-1 align-[-2px]" aria-hidden="true" />{item.whyTrending}
          </p>
        )}

        {/* ── Ações (Analisar + rodapé) ──
            mt-auto ancora este bloco na BASE do card: com o card em flex-col + h-full,
            todos os cards da linha ficam simétricos (mesma altura, ação alinhada embaixo,
            independente de título/badges/prob variarem). Mercados abrem a tela dedicada;
            Reddit/Manifold mantêm a análise inline. */}
        <div className="mt-auto">
        {isMarket ? (
          <Link href={`/mercados/${item.id}`}>
            <span className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-border/30 bg-secondary/20 text-xs font-medium text-foreground/80 hover:text-foreground hover:border-primary/40 hover:bg-secondary/30 transition-colors cursor-pointer">
              <Sparkles className="w-3.5 h-3.5 text-primary/70" aria-hidden="true" />
              Analisar mercado
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </Link>
        ) : (
          <>
            <button
              onClick={() => setAnalysisOpen((v) => !v)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-border/30 bg-secondary/20 text-xs font-medium text-foreground/80 hover:text-foreground hover:border-primary/30 transition-colors"
              aria-expanded={analysisOpen}
            >
              <Sparkles className="w-3.5 h-3.5 text-primary/70" aria-hidden="true" />
              {analysisOpen ? "Ocultar análise" : "Analisar"}
              {analysisOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {analysisOpen && (
              <div className="mt-3 space-y-1">
                {/* Análise de aposta (Reddit) */}
                <button
                  className="w-full text-left text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center justify-between gap-1 py-1"
                  onClick={() => setExpanded((v) => !v)}
                >
                  <span className="flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />{expanded ? "Ocultar análise do mercado" : "Análise do mercado"}
                  </span>
                  {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                {expanded && item.bestBetNote && (
                  <div className="mt-1 p-3 rounded-lg bg-obsidian/50 border border-border/20">
                    <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">{item.bestBetNote}</p>
                  </div>
                )}

                {/* IA + notícias */}
                <NewsAnalysisPanel item={item} />
              </div>
            )}
          </>
        )}

        {/* ── Rodapé ── */}
        <div className="mt-3 pt-3 border-t border-border/20 flex items-center justify-between gap-2">
          {/* Plataforma de aposta não vira link (MP 1.394/2026) — shared/plataforma.ts. */}
          {linkExternoPermitido(item.externalUrl) ? (
            <a href={linkExternoPermitido(item.externalUrl)} target="_blank" rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-1.5 text-xs text-primary/70 hover:text-primary transition-colors">
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
              {verNaPlataforma(item.source)}
            </a>
          ) : (
            <span className="text-xs text-muted-foreground">Fonte: {nomeDaPlataforma(item.source) ?? "plataforma externa"}</span>
          )}
          <div className="flex items-center gap-1">
            {onCompare && (
              <button
                onClick={() => onCompare(item)}
                title={inCompare ? "Remover da comparação" : "Adicionar à comparação"}
                className={`flex items-center gap-1 text-[11px] transition-colors px-2 py-1 rounded-md border ${
                  inCompare
                    ? "border-dado/40 bg-dado/10 text-dado"
                    : "border-border/30 text-muted-foreground hover:text-dado hover:border-dado/30"
                }`}
              >
                <Scale className="w-3 h-3" />
                {inCompare ? "Comparando" : "Comparar"}
              </button>
            )}
            <button
              onClick={handleBookmark}
              title={watched ? "Remover da watchlist" : "Salvar na watchlist"}
              className={`flex items-center gap-1 text-[11px] transition-colors px-2 py-1 rounded-md border ${
                watched
                  ? "border-gold/40 bg-gold/10 text-gold hover:bg-gold/20"
                  : "border-border/30 text-muted-foreground hover:text-gold hover:border-gold/30"
              }`}
            >
              {watched
                ? <><BookmarkCheck className="w-3 h-3" />Salvo</>
                : <><Bookmark className="w-3 h-3" />Salvar</>
              }
            </button>
          </div>
        </div>
        </div>
      </div>
    </AnimatedSection>
  );
}

export const TrendingCard = memo(TrendingCardBase);
