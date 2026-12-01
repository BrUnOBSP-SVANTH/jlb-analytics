/**
 * Componentes de display dos cards de mercado (Apostas).
 * Extraídos de Apostas.tsx para reduzir o tamanho do arquivo — puramente
 * presentacionais (badges, pills, sparkline, barra de hype, multi-outcome).
 */
import { linhaSvg } from "@/lib/caminhoSvg";
import { useState, useEffect, useRef, useId } from "react";
import { Link } from "wouter";
import { Languages } from "lucide-react";
import type { DynamicBadge, Source } from "@/lib/trending";
import { historicoDoToken, type PontoPreco } from "@/lib/historicoPreco";
import { num, tempoRestante } from "@shared/formato";
import { corDoMovimento, COR_DA_PROBABILIDADE, BARRA_DA_PROBABILIDADE } from "@/lib/corDeProbabilidade";

// ─── Sparkline ───────────────────────────────────────────────────────────────

export function ProbSparkline({ tokenIds, marketId, source }: {
  tokenIds?: string;
  marketId?: string;
  source?: string;
}) {
  const [pts, setPts] = useState<{ t: number; p: number }[]>([]);
  // Cada gráfico precisa do SEU degradê: id repetido faz todos os cards herdarem
  // a cor do primeiro que o navegador encontrar — um card em queda ficaria verde.
  const gradId = useId();

  useEffect(() => {
    let cancelled = false;

    const trySupabase = () => {
      if (marketId && source) {
        const rawId = marketId.replace(/^(poly-|kalshi-|manifold-)/, "");
        fetch(`/api/snapshots/history/${source}/${encodeURIComponent(rawId)}?days=90`)
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (cancelled || !data?.rows) return;
            const snappedPts = data.rows
              .map((r: { yes_prob: number | null; snapped_at: string }) => ({
                t: Math.floor(new Date(r.snapped_at).getTime() / 1000),
                // Snapshots guardam yes_prob em 0-100; o CLOB do Polymarket vem 0-1.
                // Normaliza para 0-1 aqui, senão o deltaPp (× 100) infla 100× a variação
                // (ex.: +5pp virava "+500pp"). Nulo → descartado no filtro.
                p: r.yes_prob == null ? NaN : r.yes_prob / 100,
              }))
              .filter((h: { t: number; p: number }) => !isNaN(h.t) && !isNaN(h.p));
            if (snappedPts.length >= 4) setPts(snappedPts);
          })
          .catch(() => {});
      }
    };

    if (source === "kalshi") {
      trySupabase();
      return () => { cancelled = true; };
    }

    if (tokenIds) {
      try {
        const arr = JSON.parse(tokenIds) as string[];
        const tokenId = arr[0];
        if (!tokenId) { trySupabase(); return () => { cancelled = true; }; }
        const sevenDaysAgo = Math.floor(Date.now() / 1000) - 7 * 86400;
        // `historicoDoToken` agrupa os pedidos de todos os minigráficos visíveis
        // numa requisição só (lib/historicoPreco.ts). Antes eram 11 chamadas de
        // até 3,5 s por carregamento, uma por card.
        void historicoDoToken(tokenId).then((history: PontoPreco[]) => {
          if (cancelled) return;
          const recent = history.filter((h) => h.t >= sevenDaysAgo);
          if (recent.length >= 4) setPts(recent);
          else trySupabase();
        });
      } catch { trySupabase(); }
    } else {
      trySupabase();
    }

    return () => { cancelled = true; };
  }, [tokenIds, marketId, source]);

  if (pts.length < 4) return null;

  // 96×34 em vez de 72×24: o gráfico antigo era pequeno demais para mostrar
  // qualquer coisa além de "subiu" ou "desceu".
  const W = 96, H = 34, PAD = 3;
  const probs = pts.map((h) => h.p);
  const minP = Math.min(...probs), maxP = Math.max(...probs);
  const range = maxP - minP || 0.02;
  const emX = (i: number) => (i / (pts.length - 1)) * W;
  const emY = (p: number) => H - PAD - ((p - minP) / range) * (H - PAD * 2);

  const coords = pts.map((h, i) => ({ x: emX(i), y: emY(h.p) }));
  // `linhaSvg`, e não `num()`: o formatador pt-BR escreve "7,8" e, no atributo
  // `d`, vírgula separa números — cada ponto virava dois (ver lib/caminhoSvg.ts).
  const linha = linhaSvg(coords);
  // Área = a linha fechada até a base. É o que transforma um risco solto em
  // gráfico: dá volume e deixa claro de que lado está o preenchimento.
  const area = `${linha} L${W},${H} L0,${H} Z`;

  // ⚠️ SEM SUAVIZAÇÃO DE CURVA, de propósito. Passar uma bezier pelos pontos
  // fica mais bonito e INVENTA valores: a curva estoura acima do máximo e abaixo
  // do mínimo reais entre um ponto e outro. Num site que promete fidelidade ao
  // dado, um gráfico que mostra um preço que nunca existiu é caro demais pelo
  // ganho estético. A beleza aqui vem do preenchimento, da base e do ponto final.
  const deltaPp = Math.round((probs[probs.length - 1] - probs[0]) * 100);
  const trend = probs[probs.length - 1] >= probs[0];
  // Tokens (adaptam claro/escuro) em vez de hex fixo; neutro quando não há tendência real.
  const color = deltaPp === 0 ? "var(--color-muted-foreground)" : trend ? "var(--color-positive)" : "var(--color-negative)";
  const spanDays = pts.length >= 2
    ? Math.round((pts[pts.length - 1].t - pts[0].t) / 86400)
    : 7;
  const displayDays = spanDays > 8 ? spanDays : 7;
  const yBase = emY(probs[0]);
  const fim = coords[coords.length - 1];

  return (
    <div className="flex items-center gap-1.5 mt-1.5" title={`Variação ${displayDays} dias`}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        className="overflow-visible shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id={`g-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.32} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>

        {/* Base no valor de PARTIDA. É o "+2pp" virando imagem: dá para ver de
            relance quanto do traçado ficou acima e quanto ficou abaixo de onde
            o preço começou. Sem ela, a linha sobe e desce sem referência. */}
        <line x1={0} y1={yBase} x2={W} y2={yBase}
          stroke="var(--color-muted-foreground)" strokeOpacity={0.28}
          strokeWidth={1} strokeDasharray="2 3" />

        <path d={area} fill={`url(#g-${gradId})`} />
        <path
          d={linha} fill="none" stroke={color} strokeWidth={1.8}
          strokeLinejoin="round" strokeLinecap="round"
          // pathLength normaliza o traçado para 1 unidade: assim o mesmo
          // dasharray serve para qualquer mercado e todos desenham na mesma
          // velocidade, independentemente do tamanho real do caminho.
          pathLength={1}
          className="spark-traco"
        />

        {/* O agora: halo + ponto. Marca onde o preço está neste instante, que é
            a única parte do gráfico sobre a qual ainda dá para apostar. */}
        <circle cx={fim.x} cy={fim.y} r={4} fill={color} fillOpacity={0.18} />
        <circle cx={fim.x} cy={fim.y} r={2} fill={color} />
      </svg>
      <span className={`text-[11px] font-mono ${deltaPp === 0 ? "text-muted-foreground" : trend ? "text-positive" : "text-negative"}`}>
        {deltaPp > 0 ? "+" : ""}{deltaPp}pp {displayDays}d
      </span>
    </div>
  );
}

// ─── Badges / pills ──────────────────────────────────────────────────────────

export const BADGE_CONFIG: Record<DynamicBadge, { label: string; cls: string }> = {
  viral:      { label: "🔥 Viral",      cls: "border-orange-500/40 bg-orange-500/10 text-orange-400" },
  nova:       { label: "✨ Nova",        cls: "border-dado/40 bg-dado/10 text-dado"   },
  "em-alta":  { label: "📈 Em Alta",    cls: "border-positive/40 bg-positive/10 text-positive"      },
  encerrando: { label: "⏳ Encerrando", cls: "border-yellow-500/40 bg-yellow-500/10 text-yellow-400" },
};

export function MarketBadge({ badge, endDate }: { badge: DynamicBadge; endDate?: string }) {
  const { cls } = BADGE_CONFIG[badge];
  let label = BADGE_CONFIG[badge].label;

  if (badge === "encerrando" && endDate) {
    const diff = new Date(endDate).getTime() - Date.now();
    if (diff > 0) {
      // ⚠️ "⏳ 0h" (Auditoria 21/09, TXT-02): faltando 40 minutos, a divisão
      // inteira dava zero e o selo anunciava zero hora — que se lê como "já
      // acabou" justamente no mercado mais urgente da tela. `tempoRestante`
      // (shared/formato.ts) já resolve isso, com o piso de 1 minuto.
      label = `⏳ ${tempoRestante(diff)}`;
    }
  }

  return (
    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cls}`}>
      {label}
    </span>
  );
}

export function VolumeTrend({ volume, volume24h }: { volume?: number; volume24h?: number }) {
  if (!volume || !volume24h || volume <= 0) return null;
  const ratio = volume24h / volume;
  if (ratio < 0.05) return null;
  const isStrong = ratio > 0.2;
  return (
    <span className={`text-[11px] font-mono ${isStrong ? "text-positive" : "text-muted-foreground"}`}
      title={`${num((ratio * 100), 0)}% do volume total nas últimas 24h`}>
      {isStrong ? "↑↑" : "↑"}
    </span>
  );
}

/**
 * Leitura de sentimento do TEXTO do mercado — não é a categoria dele.
 *
 * MKT-03: sem o prefixo, "POSITIVO" em caixa alta ao lado de "Política" e
 * "Cripto" lê-se como mais uma categoria. O rótulo agora diz de que campo ele é,
 * e a caixa alta sai (era ela que dava o peso de etiqueta de sistema).
 */
export function SentimentBadge({ label }: { label: string }) {
  return (
    <span
      title="Leitura automática do tom do texto do mercado"
      className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
        label === "Positivo" ? "border-positive/30 bg-positive/10 text-positive" :
        label === "Negativo" ? "border-negative/30 bg-negative/10 text-negative" :
        "border-border/30 bg-secondary/30 text-muted-foreground"
      }`}>tom {label.toLowerCase()}</span>
  );
}

export function SourceBadge({ source, subreddit }: { source: Source; subreddit?: string }) {
  if (source === "reddit")
    return <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-orange-500/30 bg-orange-500/10 text-orange-400">r/{subreddit}</span>;
  if (source === "kalshi")
    return <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-green-500/30 bg-green-500/10 text-green-400">Kalshi</span>;
  if (source === "manifold")
    // "fictício" no rótulo, não só na dica: a Manifold opera com dinheiro de
    // brincadeira (mana). O preço dela ao lado de Polymarket e Kalshi parece a
    // mesma evidência e NÃO é — lá existe risco financeiro real por trás de cada
    // centavo, aqui não. Quem lê de relance precisa ver a diferença.
    return (
      <span
        className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-dado/30 bg-dado/10 text-dado"
        title="A Manifold usa dinheiro fictício (mana). O preço reflete opinião, não dinheiro em risco — diferente de Polymarket e Kalshi."
      >
        Manifold · fictício
      </span>
    );
  return <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-dado/30 bg-dado/10 text-dado">Polymarket</span>;
}


/** Probabilidade protagonista — o número-herói do card (mercados binários).
 *  Grande e confiante: num site de mercados preditivos, a probabilidade É o produto. */
/**
 * Conta o número subindo até o valor real, uma vez, ao aparecer.
 *
 * Não é enfeite: a probabilidade É o conteúdo do card, e vê-la se formar prende
 * o olho no dado em vez de na moldura. Dura 600ms — o suficiente para registrar,
 * curto o bastante para não atrasar quem só quer o número.
 *
 * Quem pediu menos movimento recebe o valor final direto, sem contagem.
 */
function useContagem(alvo: number, ativo = true): number {
  const [valor, setValor] = useState(alvo);
  const jaContou = useRef(false);

  useEffect(() => {
    const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    // Só na PRIMEIRA vez: recontar a cada atualização de preço ao vivo faria o
    // número dançar sozinho na tela, que é o oposto de legível.
    if (!ativo || semMovimento || jaContou.current) { setValor(alvo); return; }
    jaContou.current = true;

    const inicio = performance.now();
    const DURACAO = 600;
    let id = 0;
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / DURACAO);
      // Desacelera no fim (ease-out cúbico): chega no número, não bate nele.
      setValor(alvo * (1 - Math.pow(1 - t, 3)));
      if (t < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, ativo]);

  return valor;
}

export function ProbHero({ prob, flash }: { prob: number; flash?: "up" | "down" | null }) {
  const alvoPct = Math.round(prob * 100);
  const pct = Math.round(useContagem(alvoPct));
  // A cor do nível NÃO julga o nível — ver lib/corDeProbabilidade.ts. O flash
  // é a exceção, e é a única: ali verde e vermelho descrevem um movimento que
  // acabou de acontecer, não um número ser alto ou baixo.
  const color = corDoMovimento(flash);
  return (
    <div className={`text-right shrink-0 transition-transform duration-300 ${flash ? "scale-105" : "scale-100"}`}>
      <p className={`font-mono font-bold leading-none tabular-nums ${color} transition-colors duration-300`} style={{ fontSize: "2.75rem" }}>
        {pct}<span className="text-xl align-top leading-none">%</span>
      </p>
      <p className="text-[11px] text-muted-foreground uppercase tracking-widest mt-1.5 flex items-center justify-end gap-1">
        {flash === "up" && <span className="text-positive leading-none">▲</span>}
        {flash === "down" && <span className="text-negative leading-none">▼</span>}
        chance SIM
      </p>
    </div>
  );
}

/** Barra de probabilidade SIM/NÃO — substitui a antiga "barra de hype" (que era
 *  ~100% em todo card, logo inútil). Esta varia por mercado e É o sinal real. */
export function ProbBar({ prob }: { prob: number }) {
  const pct = Math.round(prob * 100);
  const largura = useContagem(pct);
  const color = BARRA_DA_PROBABILIDADE;
  return (
    <div>
      <div className="h-2 rounded-full bg-secondary/40 overflow-hidden">
        {/* ancorado à esquerda (rounded-l + min-w) — em prob. baixa não vira pílula solta */}
        <div className={`h-full rounded-l-full rounded-r-[2px] min-w-[6px] ${color} transition-all duration-500`} style={{ width: `${largura}%` }} />
      </div>
      {/* Só o complemento NÃO é dado novo — o número SIM já é o herói acima. */}
      <div className="flex justify-between text-[11px] mt-1">
        <span className="text-muted-foreground">SIM</span>
        <span className="text-muted-foreground">NÃO <span className="text-foreground/80 font-mono font-medium">{100 - pct}%</span></span>
      </div>
    </div>
  );
}

/**
 * As opções de um mercado de vários desfechos.
 *
 * `independentes` (03/10/2026): escada de datas ou de faixas. Ali não há líder —
 * a 1ª linha é só o prazo mais curto — então nenhuma linha vira número-herói, a
 * ordem é a da plataforma, e o "+N" não soma chances (somar chances de mercados
 * separados não significa nada). `ocultas` são as opções que o servidor não
 * mandou: elas entram na contagem, porque sumir calado era o defeito.
 */
export function MultiOutcomePills({ outcomes, independentes = false, ocultas = 0 }: {
  outcomes: { label: string; prob: number }[];
  independentes?: boolean;
  ocultas?: number;
}) {
  if (outcomes.length === 0) return null;
  if (independentes) {
    const visiveis = outcomes.slice(0, 6);
    const fora = outcomes.length - visiveis.length + ocultas;
    return (
      <div className="w-full space-y-1.5">
        {visiveis.map(({ label, prob }) => {
          const pct = Math.round(prob * 100);
          return (
            <div key={label} className="flex items-center gap-2">
              <span className="text-xs text-foreground/80 min-w-0 flex-1 truncate leading-none" title={label}>{label}</span>
              <div className="w-16 h-1.5 bg-secondary/40 rounded-full overflow-hidden shrink-0">
                <div className="h-full rounded-l-full rounded-r-[2px] bg-primary/50" style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
              <span className="text-xs font-mono font-bold w-9 text-right shrink-0 tabular-nums text-foreground">{pct}%</span>
            </div>
          );
        })}
        {fora > 0 && <p className="text-[11px] text-muted-foreground">e mais {fora}</p>}
      </div>
    );
  }
  const [leader, ...restAll] = outcomes;
  const rest = restAll.slice(0, 5);
  const others = restAll.slice(5);
  const otherProb = others.reduce((s, o) => s + o.prob, 0);
  const leaderPct = Math.round(leader.prob * 100);
  return (
    <div className="w-full space-y-2">
      {/* MKT-14: a ordem de leitura era INVERTIDA dentro do mesmo card — no
          topo o número vinha antes do nome ("19% Alexandria Ocasio-Cortez") e
          nas linhas de baixo o nome vinha antes do número ("Jon Ossoff … 16%").
          O olho tem que refazer o caminho no meio do card.
          Uma direção só: nome à esquerda, número à direita, inclusive no líder —
          que continua protagonista pelo TAMANHO, não pela posição. */}
      <div className="flex items-center gap-3">
        <span className="text-sm text-foreground leading-snug min-w-0 flex-1 truncate" title={leader.label}>{leader.label}</span>
        <span className={`font-mono font-bold leading-none tabular-nums shrink-0 ${COR_DA_PROBABILIDADE}`} style={{ fontSize: "2.25rem" }}>
          {leaderPct}<span className="text-sm align-top leading-none">%</span>
        </span>
      </div>
      {/* Demais desfechos — compactos, legíveis (foreground/70, não muted) */}
      <div className="space-y-1">
        {rest.map(({ label, prob }) => {
          const pct = Math.round(prob * 100);
          return (
            <div key={label} className="flex items-center gap-2">
              <span className="text-[11px] text-muted-foreground truncate shrink-0 w-24 leading-none" title={label}>{label}</span>
              <div className="flex-1 h-1.5 bg-secondary/40 rounded-full overflow-hidden">
                <div className={`h-full rounded-l-full rounded-r-[2px] ${pct >= 25 ? "bg-primary/60" : "bg-primary/35"}`} style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
              <span className="text-[11px] font-mono font-bold w-8 text-right shrink-0 text-foreground/80">{pct}%</span>
            </div>
          );
        })}
        {otherProb > 0.01 ? (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground shrink-0 w-24">+{others.length + ocultas} outros</span>
            <div className="flex-1 h-1.5 bg-secondary/30 rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-secondary/60" style={{ width: `${Math.round(otherProb * 100)}%` }} />
            </div>
            <span className="text-[11px] font-mono text-muted-foreground w-8 text-right">{Math.round(otherProb * 100)}%</span>
          </div>
        ) : others.length + ocultas > 0 ? (
          <p className="text-[11px] text-muted-foreground">e mais {others.length + ocultas}, todos abaixo de 1%</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * TituloDeMercado — o título e a sua tradução, escritos uma vez só.
 *
 * TRV-06: a auditoria encontrou um mesmo mercado do Polymarket com três
 * desenhos diferentes — na home, em /mercados (duas variantes) e em /noticias —
 * "com campos e hierarquias distintas". Os PRIMITIVOS já eram compartilhados
 * (`ProbHero`, `ProbBar`, `ProbSparkline`, `SourceBadge`); o que divergia era a
 * composição, e o bloco mais visível dela é este: o título e a linha da
 * tradução.
 *
 * Divergiam em três coisas que o leitor percebe: quantas linhas o título ocupa
 * antes de cortar, se a tradução aparece em itálico ou não, e em qual tom de
 * dourado — e um dos tons media 1,71:1 no tema claro (TRV-07).
 *
 * A regra que fica junto com o componente, e que é o achado crítico MKT-01:
 * a segunda linha só existe quando há tradução DE VERDADE. Passar o original
 * como "tradução" fazia todo card do site mostrar o título duas vezes.
 */
export function TituloDeMercado({ titulo, subtitulo, traducao, href, traduzindo = false, linhas = 3 }: {
  titulo: string;
  /**
   * O evento que agrupa o mercado, quando acrescenta contexto (DAD-01):
   * "Counter-Strike: Liquid vs Paper Rex" acima de "Map 2 Total Rounds:
   * Over/Under 21.5". Antes ele SUBSTITUÍA a pergunta, e a pergunta é o que
   * diz de que mercado se trata.
   */
  subtitulo?: string;
  /** `null` quando não há tradução útil — e aí a segunda linha não existe. */
  traducao?: string | null;
  /** Sem `href`, o título não é clicável (post de discussão, por exemplo). */
  href?: string;
  traduzindo?: boolean;
  linhas?: 2 | 3;
}) {
  const classe = `text-sm font-medium text-foreground leading-snug ${
    linhas === 2 ? "line-clamp-2" : "line-clamp-3"
  }`;

  return (
    /**
     * `data-fonte="externa"`: o título e o subtítulo são da PLATAFORMA, com a
     * grafia dela — "(HIGH) $110", "Over/Under 21.5". O detector de número fora
     * do padrão (pnpm varredura) pula o que está marcado assim, porque a regra
     * do pt-BR vale para os NOSSOS números: reformatar a citação seria
     * adulterá-la. A TRADUÇÃO abaixo é nossa e continua sujeita à regra — e é
     * por isso que a marca fica só no bloco do original.
     */
    <div className="min-w-0">
      {subtitulo && (
        <p className="text-[11px] text-muted-foreground leading-snug line-clamp-1 mb-0.5" title={subtitulo} data-fonte="externa">
          {subtitulo}
        </p>
      )}
      {/* O PORTUGUÊS É O TÍTULO quando há tradução (30/11/2026) — antes era a
          linha miúda em itálico, e quem não lê inglês tinha de procurá-la. O
          original segue embaixo, marcado como externo: é ele que vale na
          liquidação, e a regra de número em pt-BR não se aplica a ele. */}
      {(() => {
        const traduzido = Boolean(traducao && traducao !== titulo);
        const principal = traduzido ? traducao! : titulo;
        const marca = traduzido ? {} : { "data-fonte": "externa" };
        return (
          <>
            {href
              ? <Link href={href}><p className={`${classe} hover:text-gold transition-colors cursor-pointer`} {...marca}>{principal}</p></Link>
              : <p className={classe} {...marca}>{principal}</p>}
            {traduzido && (
              <p className="text-xs text-muted-foreground mt-1 leading-snug line-clamp-2" lang="en" data-fonte="externa">{titulo}</p>
            )}
          </>
        );
      })()}
      {traduzindo && !traducao && (
        <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
          <Languages className="w-3 h-3" aria-hidden="true" /> Traduzindo…
        </p>
      )}
    </div>
  );
}
