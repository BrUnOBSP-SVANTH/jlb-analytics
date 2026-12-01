/**
 * Home — JLB Analytics
 * Front page: live markets hero, how it works, level progression, social proof.
 */

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { dolar, reaisExatos, num, haQuantoTempo, magnitude, pp } from "@shared/formato";
import { FONTES_AO_VIVO, QUANTAS_FONTES } from "@shared/plataforma";
import { buscarJson } from "@/lib/api";
import { traduzir, pareceEmPortugues } from "@/lib/traducao";
import { useSEO } from "@/hooks/useSEO";
import type { Destaques } from "@shared/tiposDestaques";
import CalibrationTest from "@/components/CalibrationTest";
import MarginOfError from "@/components/MarginOfError";
import VideoDaPagina from "@/components/VideoDaPagina";
import NoticiasDosMercados from "@/components/NoticiasDosMercados";
import { MODEL_COUNT } from "@/lib/brand";
import { track } from "@/lib/analytics";
import { Link } from "wouter";
import GraficoDeFundo from "@/components/GraficoDeFundo";
import MarcaProbabilidade from "@/components/MarcaProbabilidade";
import {
  TrendingUp, Brain, BarChart3, GitMerge, GraduationCap,
  ArrowRight, Zap, Target, CheckCircle, AlertTriangle, X,
  Newspaper, ChevronDown, ChevronUp,
} from "lucide-react";
import { NIVEIS } from "@shared/niveis";

// ── Types ──────────────────────────────────────────────────────────────────

interface MacroRates { selic?: number; ipca?: number; usdBrl?: number }
interface PlatformStats { articles: number; markets: number; predictions: number }

interface DailyBriefing {
  headline: string;
  summary: string;
  topTheme: string;
  macroNote: string;
  marketHighlights: { market: string; prob: number | null; insight: string }[];
  watchToday: string;
  calibrationTip: string;
  riskAlert: string | null;
  generatedAt?: string;
  cached?: boolean;
}

interface LiveMarket {
  id: string;       // id cru do Polymarket → rota /apostas/poly-<id>
  question: string;
  subtitulo?: string;
  /** De quem é a probabilidade, quando não é Sim/Não (DAD-02). */
  desfecho?: string;
  yesProb: number;  // 0–1
  volume: number;
  /** Quanto `yesProb` andou em 24h (0–1). Só na fileira do movimento. */
  variacao24h?: number;
  source: "Polymarket";
}

// ── Helpers ────────────────────────────────────────────────────────────────

// ── Skeleton ───────────────────────────────────────────────────────────────

function MarketCardSkeleton() {
  return (
    <div className="animate-pulse flex-shrink-0 w-[200px] p-4 rounded-xl border border-border/20 bg-secondary/10 space-y-3">
      <div className="h-2.5 bg-secondary/40 rounded w-3/4" />
      <div className="h-2 bg-secondary/30 rounded w-full" />
      <div className="h-2 bg-secondary/30 rounded w-5/6" />
      <div className="h-7 bg-secondary/40 rounded w-1/3 mt-2" />
      <div className="h-1 bg-secondary/30 rounded-full w-full" />
    </div>
  );
}

// ── Live Market Card ───────────────────────────────────────────────────────

function LiveMarketCard({ market }: { market: LiveMarket }) {
  const pct = Math.round(market.yesProb * 100);

  // A home mostrava os destaques em inglês ("Fed Decision in December?", "25 bps
  // increase") — a primeira coisa que um brasileiro vê do catálogo. Mesma
  // tradução das outras telas (lib/traducao.ts junta os pedidos dos cards).
  const [titulo, setTitulo] = useState<string | null>(null);
  const [desfecho, setDesfecho] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    if (!pareceEmPortugues(market.question)) void traduzir(market.question).then((t) => { if (vivo) setTitulo(t); });
    if (market.desfecho && !pareceEmPortugues(market.desfecho)) void traduzir(market.desfecho).then((t) => { if (vivo) setDesfecho(t); });
    return () => { vivo = false; };
  }, [market.question, market.desfecho]);

  /**
   * A probabilidade era colorida por faixa — verde acima de 70, dourado no
   * meio, vermelho abaixo de 40 — e a barra junto. Cinco cards na fileira
   * viravam cinco cores diferentes.
   *
   * Duas razões para o neutro. A cor gastava no dado que a BARRA já conta, e o
   * site usa verde e vermelho para dizer "subiu" e "caiu": pintar 19% de
   * vermelho sugere queda quando é só uma chance baixa. E a lista de
   * /mercados passou a falar essa língua — número neutro, largura como
   * medida —, então a home precisa falar a mesma.
   */
  const inner = (
    <div className="w-[200px] h-full p-4 rounded-xl border border-border/30 group-hover:border-primary/40 transition-colors space-y-2">
      <p className="text-[0.8125rem] text-muted-foreground">Polymarket</p>
      {market.subtitulo && (
        <p className="text-[11px] text-muted-foreground leading-snug line-clamp-1">{market.subtitulo}</p>
      )}
      <p className="text-sm text-foreground leading-snug line-clamp-3 group-hover:text-primary transition-colors" title={market.question}>
        {titulo ?? market.question}
      </p>
      {/* De quem é a probabilidade — sem isto, "61%" não diz nada (DAD-02). */}
      {market.desfecho && (
        <p className="text-xs font-medium text-foreground/90 leading-snug line-clamp-1">{desfecho ?? market.desfecho}</p>
      )}
      <div className="flex items-end justify-between pt-1">
        <span className="text-2xl font-mono font-semibold tabular-nums text-foreground">
          {pct}<span className="text-xs align-top text-muted-foreground">%</span>
        </span>
        {/* Na fileira do movimento, o lado direito diz o quanto o número
            andou — é por isso que o card está ali. Verde e vermelho aqui são
            MOVIMENTO, o único lugar onde a cor tem lado; o sinal repete a
            direção para quem não distingue as duas. Fora dela, o volume. */}
        {market.variacao24h !== undefined ? (
          <span className="text-right leading-tight" title="Quanto a probabilidade andou nas últimas 24 horas">
            <span className={`block text-sm font-mono font-semibold tabular-nums ${market.variacao24h > 0 ? "text-positive" : "text-negative"}`}>
              {pp(market.variacao24h * 100, 0)}
            </span>
            <span className="block text-[11px] text-muted-foreground">em 24 h</span>
          </span>
        ) : market.volume > 0 && (
          /* Dividia por mil UMA vez e parava: US$ 1,27 bilhão saía como
             "$1273912k" nos cards em destaque (HOME-01). */
          <span className="text-xs text-muted-foreground" title="Volume negociado no mercado">
            {dolar(market.volume)}
          </span>
        )}
      </div>
      <div className="w-full h-1 bg-secondary/40 rounded-full overflow-hidden">
        <div className="h-full rounded-full bg-[var(--extensao)]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );

  // Com id → abre a tela dedicada /apostas/poly-<id>, igual às abas Apostas e Notícias.
  return market.id ? (
    <Link href={`/mercados/poly-${market.id}`} className="flex-shrink-0 group rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      {inner}
    </Link>
  ) : (
    <div className="flex-shrink-0">{inner}</div>
  );
}

// ── Constants ──────────────────────────────────────────────────────────────

/**
 * Os cinco níveis.
 *
 * Eram CINCO CORES diferentes — verde, dourado, amarelo, roxo e azul — uma para
 * cada card da mesma grade. Cinco cores não distinguem cinco níveis: elas só
 * pintam a fileira, e gastam num enfeite a paleta que o site usa para dizer
 * coisas (verde sobe, vermelho desce, dourado é a marca).
 *
 * A única coisa que o leitor precisa saber olhando essa fileira é o que já está
 * aberto e o que ainda não está. É isso que o desenho passa a dizer, e a borda
 * tracejada diz sozinha, sem gastar cor.
 */
// Título de shared/niveis.ts (TXT-02): a home dizia "Vieses" e "Integrado" para
// o que a página chama de "Vieses e Psicologia" e "Análise Integrada".
const ICONES_DO_NIVEL = [GraduationCap, BarChart3, TrendingUp, Brain, GitMerge];
/**
 * 🔴 OS CINCO ESTÃO ABERTOS (Auditoria 21/09, APR-01).
 *
 * A home dizia "conclua 3 níveis" no Nível 4 e "conclua 4 níveis" no Nível 5,
 * com borda tracejada e ícone apagado — e o link ABRIA o nível assim mesmo.
 * Era o pior dos três mundos: parecia trancado, dizia trancado e não estava.
 *
 * Trava não existe desde a auditoria de 14/09 (item 4), e as outras telas já
 * contam a verdade: /educacao diz "os cinco níveis são gratuitos e estão
 * abertos desde o começo". Quem chega pela home via o oposto, na primeira tela
 * — e "dois quintos do conteúdo estão fechados" é exatamente o tipo de coisa
 * que faz alguém não começar.
 *
 * No lugar do aviso falso, o que a pessoa realmente precisa para escolher por
 * onde entrar: o assunto de cada nível, de `shared/niveis.ts`.
 */
const LEVELS = NIVEIS.map((nv, i) => ({
  n: nv.n, title: nv.titulo, href: nv.href, icon: ICONES_DO_NIVEL[i],
  nota: nv.resumo,
}));

const HOW_IT_WORKS = [
  {
    icon: Target,
    color: "text-dado",
    bg: "bg-dado/10",
    step: "01",
    title: "Veja o Mercado",
    desc: "Acompanhe ao vivo os mercados mais movimentados do mundo no Polymarket e Kalshi — probabilidades atualizadas em tempo real, sem precisar criar conta.",
  },
  {
    icon: Brain,
    color: "text-gold",
    bg: "bg-gold/10",
    step: "02",
    title: "Calcule o Valor",
    desc: "Ferramentas simples mostram se uma posição vale a pena antes de você entrar. Em segundos você vê se as probabilidades estão a seu favor.",
  },
  {
    icon: CheckCircle,
    color: "text-positive",
    bg: "bg-positive/10",
    step: "03",
    title: "Melhore Prevendo",
    desc: "Registre suas previsões e descubra se você acerta mais do que o mercado. Com o tempo, você aprende a identificar onde estão as melhores oportunidades.",
  },
];

/**
 * Os números que a home usa para dizer por que a plataforma existe.
 *
 * ⚠️ Escritos como o Brasil escreve (Auditoria 21/09, TXT-01): "0,04%", não
 * "0.04%". Número é texto: se ele aparece na língua errada numa página em
 * português, a primeira coisa que o leitor aprende é que a plataforma copia sem
 * conferir.
 *
 * Eram três. O terceiro — "R$ 19,5 bi movimentados por mês em apostas no
 * Brasil" — saiu em 01/12/2026: desde a MP 1.394 (25/09/2026) a aposta de quota
 * fixa é proibida, e o número no presente descrevia um mercado que deixou de
 * existir. Volume de aposta na vitrine também lê como propaganda do setor, que
 * a mesma MP proíbe.
 */
const SOCIAL_PROOF = [
  {
    value: "70%",
    label: "dos endereços no Polymarket têm perdas históricas",
    source: "Análise de DeFi Oasis sobre 1,7 mi de endereços",
    url: "https://cryptonews.com/news/70-of-polymarket-traders-lost-money-as-top-0-04-captured-most-profits-research/",
  },
  {
    value: "0,04%",
    label: "das contas capturaram mais de 70% de todo o lucro",
    source: "Análise de DeFi Oasis sobre 1,7 mi de endereços",
    url: "https://cryptonews.com/news/70-of-polymarket-traders-lost-money-as-top-0-04-captured-most-profits-research/",
  },
];

// ── Main ───────────────────────────────────────────────────────────────────

/**
 * A faixa de boas-vindas da home — NÃO é o tour do site.
 *
 * Chamava-se `jlb_onboarding_v1` e o tour chama-se `jlb_onboarding_v3`: dois
 * recursos diferentes com nomes que parecem versões um do outro. Foi assim que
 * a auditoria encontrou `v2` e `v3` convivendo (TRV-04) e foi assim que a
 * limpeza de chaves antigas quase apagou uma chave VIVA. O nome agora diz o que
 * a chave guarda.
 */
const CHAVE_FAIXA_BOAS_VINDAS = "jlb_faixa_boas_vindas";

export default function Home() {
  useSEO("Preveja melhor, decida com método", "Educação quantitativa para mercados preditivos: aprenda a pensar em probabilidades e meça sua própria calibração. Polymarket e Kalshi ao vivo, método Superforecaster, e um histórico auditável — inclusive quando erramos.");
  const [markets, setMarkets] = useState<LiveMarket[]>([]);
  const [criterio, setCriterio] = useState<Destaques["criterio"]>("volume");
  const [marketsLoading, setMarketsLoading] = useState(true);
  const [showBanner, setShowBanner] = useState(() => {
    try { return !localStorage.getItem(CHAVE_FAIXA_BOAS_VINDAS); } catch { return false; }
  });
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [briefingExpanded, setBriefingExpanded] = useState(false);
  const [macro, setMacro] = useState<MacroRates>({});
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const statsRef = useRef(false);

  function dismissBanner() {
    try { localStorage.setItem(CHAVE_FAIXA_BOAS_VINDAS, "1"); } catch { /* ignore */ }
    setShowBanner(false);
  }

  useEffect(() => {
    if (statsRef.current) return;
    statsRef.current = true;
    async function loadStats() {
      try {
        const [artRes, mkts, trackRes] = await Promise.allSettled([
          // `estimated` (30/11/2026): a contagem exata de ~90 mil linhas estourava
          // o limite de 3 s do Supabase para visitante (500 em 4,3 s, pego pela
          // varredura). O número aparece como aproximado — ver `tiles` abaixo.
          supabase.from("cerebro_articles").select("id", { count: "estimated", head: true }).eq("status", "active"),
          // A CONTA vem junto com os destaques, numa resposta de 3 KB. Antes era
          // `getAllMarkets()`: o catálogo inteiro (115 KB) baixado na home para
          // somar dois comprimentos e desenhar oito cards. Ver routes/destaques.ts.
          buscarJson<Destaques>("/api/mercados/destaques"),
          // predictions tem RLS por usuário (count anônimo = 0) — o track record da IA é público via API
          // Mesmo endpoint que o selo de margem de erro pede na mesma tela —
          // `buscarJson` deduplica a requisição em voo (TRV-01).
          buscarJson<{ totalCount?: number }>("/api/ai/track-record"),
        ]);
        const articles = artRes.status === "fulfilled" ? (artRes.value.count ?? 0) : 0;
        const totais = mkts.status === "fulfilled" ? mkts.value?.totais : undefined;
        const marketCount = (totais?.polymarket ?? 0) + (totais?.kalshi ?? 0);
        const predictions = trackRes.status === "fulfilled" ? (trackRes.value?.totalCount ?? 0) : 0;
        setStats({ articles, markets: marketCount, predictions });
      } catch { /* non-critical */ }
    }
    void loadStats();
  }, []);

  useEffect(() => {
    fetch("/api/rates")
      .then((r) => r.ok ? r.json() as Promise<{ selic?: number; ipca?: number; usdBrl?: number }> : null)
      .then((d) => { if (d) setMacro({ selic: d.selic ?? undefined, ipca: d.ipca ?? undefined, usdBrl: d.usdBrl ?? undefined }); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/ai/daily-briefing")
      .then((r) => r.ok ? r.json() as Promise<DailyBriefing> : null)
      .then((data) => { if (data?.headline) setBriefing(data); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        // A regra de título e o corte em 8 moram no servidor agora
        // (routes/destaques.ts) — a home recebe pronto o que mostra.
        const dados = await buscarJson<Destaques>("/api/mercados/destaques");
        if (cancelled) return;
        const items: LiveMarket[] = (dados?.destaques ?? []).map((m) => ({
          id: m.id,
          question: m.titulo,
          subtitulo: m.subtitulo,
          desfecho: m.desfecho,
          yesProb: m.prob,
          volume: m.volume,
          variacao24h: m.variacao24h,
          source: "Polymarket",
        }));
        setMarkets(items);
        setCriterio(dados?.criterio === "movimento" ? "movimento" : "volume");
      } catch {
        // silently fallback — empty state shown
      } finally {
        if (!cancelled) setMarketsLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  return (
    <div>
      {/* ── Hero ── */}
      {/* Respiro menor no celular (30/11/2026): 80px vazios entre a barra do topo
          e o selo empurravam os botões para fora da primeira tela de 360px. */}
      <section className="relative overflow-hidden pt-10 pb-12 md:py-28 px-4">
        {/* O fundo é o nosso assunto desenhado, não decoração emprestada: são
            trajetórias de preço saindo da dúvida (50%) e terminando resolvidas em
            0% ou 100% — a forma que só mercado de previsão tem. O gradiente
            genérico e o círculo borrado que estavam aqui podiam estar em qualquer
            site. Ver components/GraficoDeFundo.tsx. */}
        <GraficoDeFundo />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background pointer-events-none" aria-hidden="true" />

        <div className="max-w-5xl mx-auto relative">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-dado/10 border border-dado/20 text-xs text-dado font-medium mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-dado animate-pulse" aria-hidden="true" />
              {FONTES_AO_VIVO.join(" · ")} — ao vivo
            </div>
            <h1 // EXCEÇÃO AO DOURADO DOS TÍTULOS, e proposital. Este título tem DOIS tons de
            // propósito: a primeira frase neutra e a segunda dourada, para a ênfase cair
            // em "Decida com método". Quando o dourado passou a valer para todo h1, os
            // dois lados ficaram da mesma cor e a ênfase morreu — medi as duas cores e
            // elas estavam a 0,04 de distância. Aqui o dourado mora no span.
            className="text-4xl md:text-6xl font-display font-bold text-foreground leading-tight mb-5">
              Preveja melhor.{" "}
              <span className="text-primary">Decida com método.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">
              Veja ao vivo o que o mundo está prevendo no Polymarket e Kalshi, e aprenda a calcular as chances reais —
              sem chute, sem achismo. E a gente mostra o histórico <strong className="text-foreground/80">completo</strong>, inclusive quando erra.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link href="/mercados" onClick={() => track("cta_click", { id: "home_hero_mercados" })}>
                <span className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity">
                  Explorar Mercados ao Vivo <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </Link>
              <Link href="/nivel/1" onClick={() => track("cta_click", { id: "home_hero_nivel1" })}>
                <span className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-border/50 text-foreground hover:bg-secondary/30 transition-colors font-medium">
                  Começar grátis — Nível 1
                </span>
              </Link>
            </div>
            {/* Prova de valor: link de confiança para o track record verificado */}
            <Link href="/track-record" onClick={() => track("cta_click", { id: "home_hero_trackrecord" })}>
              <span className="inline-flex items-center gap-1.5 mt-4 text-xs text-muted-foreground hover:text-positive transition-colors cursor-pointer">
                <CheckCircle className="w-3.5 h-3.5 text-positive/70" aria-hidden="true" />
                {/* A explicação depois do travessão some no celular. Em 390px a
                    linha quebrava em TRÊS, partindo o texto sublinhado no meio —
                    um link cortado ao meio parece defeito, e o que importa aqui
                    (a promessa de track record verificado) sobrevive sozinho. */}
                Veja nosso <span className="text-foreground/80 underline underline-offset-2 decoration-positive/30">track record verificado</span>
                <span className="hidden sm:inline"> — IA vs. mercado, sem cherry-picking</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </span>
            </Link>
          </div>

          {/* Stat strip — macro ao vivo + plataforma */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {macro.selic != null && (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase">Selic</span>
                  <strong className="text-foreground font-mono">{num(macro.selic, 2)}%</strong>
                </span>
                <span className="hidden sm:inline text-border/60">·</span>
              </>
            )}
            {macro.ipca != null && (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase">IPCA</span>
                  <strong className="text-foreground font-mono">{num(macro.ipca, 2)}%</strong>
                </span>
                <span className="hidden sm:inline text-border/60">·</span>
              </>
            )}
            {/* HOME-05: saía como "R$5.10" — ponto decimal e sem espaço, num
                indicador em reais. O briefing do mesmo dia escrevia "R$ 5,09": a
                diferença de centavo é o horário da leitura (as duas telas leem
                /api/rates em momentos diferentes), mas a de PONTUAÇÃO era erro.
                Com o horário ao lado, a diferença deixa de parecer contradição. */}
            {macro.usdBrl != null && (
              <>
                <span className="flex items-center gap-1.5" title={`Leitura de ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`}>
                  <span className="text-[11px] font-bold text-muted-foreground uppercase">USD/BRL</span>
                  <strong className="text-foreground font-mono">{reaisExatos(macro.usdBrl)}</strong>
                </span>
                <span className="hidden sm:inline text-border/60">·</span>
              </>
            )}
            {/* No celular a faixa fica só com os três indicadores: com os cinco,
                ela quebrava em duas linhas desencontradas, e a última metade
                ficava atrás do botão do chat. As duas frases já estão no selo e
                no botão logo acima. */}
            <span className="hidden sm:inline"><strong className="text-foreground">{QUANTAS_FONTES} fontes</strong> monitoradas ao vivo</span>
            <span className="hidden sm:inline text-border/60">·</span>
            <span className="hidden sm:inline"><strong className="text-foreground">Grátis</strong> para começar</span>
          </div>
        </div>
      </section>

      {/* Margem de erro — honestidade em destaque logo após o hero */}
      <section className="px-4 py-4 border-b border-border/20 bg-secondary/5" aria-label="Margem de erro da IA">
        <div className="max-w-3xl mx-auto">
          <MarginOfError />
        </div>
      </section>

      {/* ── Teste de calibração — o "primeiro valor em 30s", sem login ── */}
      <section className="py-12 px-4 border-y border-border/20 bg-secondary/5" aria-label="Teste de calibração">
        <CalibrationTest />
      </section>

      {/* HOME-07: aqui ficava uma faixa "Nunca calculou uma chance na mão?"
          com o botão "Começar pelo Nível 1" — o MESMO destino do CTA secundário
          do hero, três telas acima, e a terceira chamada para lá na mesma
          dobra. Três convites competindo não convidam três vezes mais: eles se
          anulam, e ainda interrompiam a passagem do quiz para os mercados. */}

      {/* ── Live Markets Strip ── */}
      {/* O título diz POR QUE estes cards (01/12/2026). A fileira era sempre
          a dos maiores volumes — gigantes que duram meses — e o site parecia
          parado de uma semana para outra. Agora ela mostra o que mais andou no
          dia; num dia parado o servidor volta ao volume, e o título acompanha. */}
      <section className="py-8 px-4 border-y border-border/20 bg-secondary/5" aria-label={criterio === "movimento" ? "O que mais se mexeu em 24 horas" : "Mercados em destaque"}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-positive animate-pulse" aria-hidden="true" />
              <span className="text-sm text-muted-foreground">
                {criterio === "movimento" ? "O que mais se mexeu em 24 horas" : "Mercados em destaque"}
              </span>
            </div>
            <Link href="/mercados">
              <span className="text-xs text-primary hover:underline flex items-center gap-1">
                Ver todos <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </span>
            </Link>
          </div>
          {/* Região rolável precisa ser alcançável por teclado (axe: scrollable-region-focusable) */}
          <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none" tabIndex={0} role="region" aria-label="Mercados em destaque — rolagem horizontal">
            {marketsLoading
              ? Array.from({ length: 5 }).map((_, i) => <MarketCardSkeleton key={i} />)
              : markets.length > 0
                ? markets.map((m, i) => <LiveMarketCard key={i} market={m} />)
                : (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-6">
                    <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                    Mercados ao vivo indisponíveis no momento
                  </div>
                )
            }
          </div>
        </div>
      </section>

      <NoticiasDosMercados />

      {/* ── Daily Briefing ── */}
      {briefing && (
        <section className="px-4 py-5 border-b border-border/20" aria-label="Briefing diário">
          <div className="max-w-5xl mx-auto">
            <button
              onClick={() => setBriefingExpanded((v) => !v)}
              className="w-full flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-gold/10 border border-gold/20 flex items-center justify-center shrink-0">
                  <Newspaper className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                </div>
                <div className="min-w-0 text-left">
                  {/* ⚠️ Aqui se lia "— gerado agora" sempre que `cached` era
                      falso, e `cached` só diz que a resposta NÃO veio do cache
                      desta requisição — o briefing podia ter sido gerado de
                      madrugada (Auditoria 21/09, TXT-02). O horário de
                      `generatedAt` é o que responde "de quando é isto", e é o
                      que importa para quem lê uma análise de mercado. */}
                  <p className="text-[0.8125rem]  text-gold mb-0.5">
                    Briefing do Dia{briefing.generatedAt ? ` · ${haQuantoTempo(briefing.generatedAt)}` : ""}
                  </p>
                  <p className="text-sm font-medium text-foreground truncate">{briefing.headline}</p>
                </div>
              </div>
              <div className="shrink-0 text-muted-foreground group-hover:text-muted-foreground transition-colors">
                {briefingExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {briefingExpanded && (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-muted-foreground leading-relaxed max-w-prose">{briefing.summary}</p>

                {briefing.macroNote && (
                  <div className="px-3 py-2 rounded-lg bg-secondary/20 border border-border/20">
                    <p className="text-[0.8125rem] text-muted-foreground  mb-1">Macro</p>
                    <p className="text-xs text-foreground">{briefing.macroNote}</p>
                  </div>
                )}

                {briefing.marketHighlights?.length > 0 && (
                  <div>
                    <p className="text-[0.8125rem] text-muted-foreground  mb-2">Destaques</p>
                    <div className="space-y-2">
                      {briefing.marketHighlights.map((h, i) => (
                        <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-secondary/10 border border-border/15">
                          {typeof h.prob === "number" && Number.isFinite(h.prob) && (
                            <span className="text-xs font-bold font-mono text-primary shrink-0 mt-0.5">{h.prob}%</span>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">{h.market}</p>
                            <p className="text-[11px] text-muted-foreground">{h.insight}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {briefing.watchToday && (
                    <div className="p-3 rounded-lg bg-dado/5 border border-dado/15">
                      <p className="text-[0.8125rem] text-dado  mb-1">Fique de olho</p>
                      <p className="text-xs text-foreground">{briefing.watchToday}</p>
                    </div>
                  )}
                  {briefing.calibrationTip && (
                    <div className="p-3 rounded-lg bg-positive/5 border border-positive/15">
                      <p className="text-[0.8125rem] text-positive  mb-1">Dica de calibração</p>
                      <p className="text-xs text-foreground">{briefing.calibrationTip}</p>
                    </div>
                  )}
                </div>

                {briefing.riskAlert && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-negative/5 border border-negative/15">
                    <AlertTriangle className="w-3.5 h-3.5 text-negative shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="text-xs text-foreground">{briefing.riskAlert}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── How it works ── */}
      <section className="py-12 md:py-16 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-8 md:mb-12">
            <h2 className="text-2xl md:text-3xl font-bold text-[var(--titulo)] mb-3">Como funciona</h2>
            <p className="text-muted-foreground text-sm max-w-lg mx-auto">
              Três passos simples para prever com método — mesmo sem experiência prévia.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-6">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              // O número FICA: "veja → calcule → melhore" é uma sequência de
              // verdade, e aí numerar informa. O que sai é o tratamento de marca
              // d'água solta no canto — ele agora estrutura a linha do título,
              // em vez de flutuar sobre a borda do card.
              return (
                <div key={item.step} className="p-5 md:p-6 rounded-2xl border border-border/30">
                  <div className="flex items-center gap-2.5 mb-3">
                    <span className="font-mono text-sm tabular-nums text-muted-foreground" aria-hidden="true">
                      {item.step.replace("#", "")}
                    </span>
                    <Icon className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground mb-2">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-prose">{item.desc}</p>
                </div>
              );
            })}
          </div>
          {/* Os três passos, e logo abaixo eles acontecendo: o vídeo usa cada
              ferramenta de verdade e confere o resultado na tela. */}
          <div className="mt-10">
            <VideoDaPagina rota="/" />
          </div>
        </div>
      </section>

      {/* ── Level Progression ── */}
      <section className="py-12 md:py-16 px-4 bg-secondary/5 border-t border-border/20">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-8 md:mb-10">
            <h2 className="text-2xl md:text-3xl font-bold text-[var(--titulo)] mb-3">5 Níveis de Conhecimento</h2>
            <p className="text-sm text-muted-foreground max-w-lg mx-auto">
              Do básico ao avançado, no seu ritmo — e os cinco são gratuitos. A ordem é uma
              sugestão: os Níveis 4 e 5 rendem mais depois dos três primeiros.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {LEVELS.map((level) => {
              const Icon = level.icon;
              return (
                <Link key={level.n} href={level.href} onClick={() => track("cta_click", { id: "home_nivel_card", nivel: level.n })}>
                  <div className="h-full p-4 rounded-xl border border-border/40 hover:border-primary/40 transition-colors cursor-pointer">
                    <div className="flex items-center gap-2.5 mb-2.5">
                      <span className="font-mono text-[0.8125rem] tabular-nums text-muted-foreground">{level.n}</span>
                      <Icon className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
                    </div>
                    <p className="text-sm text-foreground leading-snug">{level.title}</p>
                    <p className="text-[0.8125rem] text-muted-foreground mt-1.5">{level.nota}</p>
                  </div>
                </Link>
              );
            })}
          </div>
          <div className="text-center mt-8">
            <Link href="/nivel/1" onClick={() => track("cta_click", { id: "home_trilha_nivel1" })}>
              {/* Era verde. No site, verde quer dizer "subiu" (cor_sem_semantica):
                  num botão, ele pintava um convite com a cor de um resultado. */}
              <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-primary/40 text-primary text-sm font-medium hover:bg-primary/10 transition-colors">
                Começar pelo Nível 1 <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ── AI Prediction Feature ── */}
      <section className="py-12 md:py-16 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="relative overflow-hidden rounded-2xl border border-dado/30 bg-gradient-to-br from-dado/5 via-primary/5 to-transparent p-6 md:p-10">
            <div className="absolute top-0 right-0 w-64 h-64 bg-dado/5 rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" aria-hidden="true" />
            <div className="relative flex flex-col md:flex-row items-start md:items-center gap-6">
              <div className="w-14 h-14 rounded-2xl bg-dado/10 border border-dado/20 flex items-center justify-center shrink-0">
                <Zap className="w-7 h-7 text-dado" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm text-dado">Método dos Superforecasters</span>
                </div>
                <h2 className="text-xl md:text-2xl font-bold text-[var(--titulo)] mb-2">Previsão Guiada por IA</h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
                  A mesma metodologia dos Superforecasters do Good Judgment Project: base rate histórico,
                  decomposição de Fermi, ajuste de visão interna e calibração. A IA escolhe o modelo certo,
                  cruza notícias reais e mostra todo o raciocínio passo a passo.
                </p>
                {/* Aqui havia sete chips em mono — "Base Rate", "Fermi",
                    "Taylor", "GARCH", "Elo", "Bayes", "+11" — sem contexto
                    nenhum, para um leitor que veio aprender o que é
                    probabilidade. Nome de modelo não prova competência para
                    quem não conhece o modelo; ele só avisa que o assunto não é
                    para ele. O que prova é o número, e ele está a um clique. */}
                {/* ⚠️ Aqui se lia "…e a IA escolhe qual cabe em cada pergunta —
                    com o acerto de cada um publicado". A segunda metade era
                    FALSA (Auditoria 21/09, IAC-01): o track record publica o
                    acerto por PROVEDOR e por TEMA, nunca por modelo. Prometer um
                    número que a página de destino não tem é o tipo de coisa que
                    este produto existe para não fazer. */}
                <p className="text-sm text-muted-foreground mt-3">
                  A IA escolhe uma família de modelo para organizar o raciocínio de cada pergunta, e{" "}
                  <Link href="/track-record" className="text-gold hover:underline">
                    o acerto dela fica publicado
                  </Link>{" "}
                  — por tema, com acertos e erros na mesma conta.
                </p>
              </div>
              <Link href="/previsao" className="shrink-0">
                <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-dado/10 border border-dado/30 text-dado text-sm font-medium hover:bg-dado/20 transition-colors whitespace-nowrap">
                  Experimentar <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Social Proof ── */}
      <section className="py-12 px-4 border-t border-border/20 bg-secondary/5">
        <div className="max-w-5xl mx-auto">
          {/* Era um eyebrow em caixa alta. Virou o título que ele já queria ser. */}
          <h2 className="text-center text-xl font-display font-semibold text-[var(--titulo)] mb-2">
            Decidir no achismo custa caro
          </h2>
          <p className="text-center text-sm text-muted-foreground mb-8">
            Dois números de fonte pública, com a fonte ao lado de cada um.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl mx-auto">
            {SOCIAL_PROOF.map((stat) => (
              <div key={stat.value} className="p-6 rounded-xl border border-border/20 text-center">
                {/* Era `text-negative`. O vermelho aqui é o mesmo da queda de
                    preço nos gráficos e no movimento dos cards — gastá-lo em
                    estatística de contexto tira dele o significado onde ele
                    significa alguma coisa. O número já é grande. */}
                <div className="text-3xl font-mono font-semibold text-foreground mb-2">{stat.value}</div>
                <p className="text-xs text-muted-foreground leading-snug">{stat.label}</p>
                {/* A fonte vira LINK: número de terceiro sem caminho para
                    conferir é exatamente o que este site ensina a desconfiar. */}
                <a href={stat.url} target="_blank" rel="noopener noreferrer"
                   className="text-[11px] text-muted-foreground mt-1 inline-block hover:text-foreground hover:underline transition-colors">
                  {stat.source}
                </a>
              </div>
            ))}
          </div>
          <div className="mt-8 p-5 rounded-xl border border-border/20 bg-secondary/5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
              A JLB Analytics <strong className="text-foreground">não recomenda posições, apostas ou investimentos</strong>.
              Somos uma plataforma de educação quantitativa — o objetivo é que você faça os cálculos certos antes de qualquer decisão.
            </p>
          </div>
        </div>
      </section>

      {/* ── Plataforma ao vivo ── */}
      {stats && (stats.articles > 0 || stats.markets > 0) && (
        <section className="py-10 px-4 border-t border-border/20">
          <div className="max-w-5xl mx-auto">
            <p className="text-center text-sm text-muted-foreground mb-6 flex items-center justify-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-positive animate-pulse" />
              Plataforma em tempo real
            </p>
            {/* Grade editorial: divisórias hairline (gap-px sobre bg-border), números-herói
                em serif, cor contida a um marcador por métrica. */}
            {(() => {
              const tiles = [
                stats.articles > 0 && {
                  // Estimativa do banco, não contagem: "≈" e magnitude, em vez de
                  // cinco dígitos que fingiriam uma precisão que o número não tem.
                  value: <>≈ {magnitude(stats.articles)}</>,
                  dot: "bg-gold", label: "artigos no Cérebro", sub: "atualizado diariamente",
                },
                stats.markets > 0 && {
                  // ⚠️ SEM O "+" (Auditoria 21/09, DES-02). O número era a soma
                  // dos comprimentos das duas listas — ou seja, dos LIMITES
                  // PEDIDOS (300 e 300) —, e o "+" prometia "pelo menos 600"
                  // quando 600 era exatamente o teto. Agora `totais` traz o
                  // catálogo real, que é um número certo: não precisa de "+".
                  value: <>{stats.markets.toLocaleString("pt-BR")}</>,
                  dot: "bg-dado", label: "mercados monitorados", sub: "Polymarket + Kalshi",
                },
                stats.predictions > 0 && {
                  value: <>{stats.predictions.toLocaleString("pt-BR")}</>,
                  dot: "bg-positive", label: "previsões da IA acompanhadas", sub: "track record público",
                },
              ].filter((t): t is Exclude<typeof t, false> => Boolean(t));
              const cols = tiles.length === 3 ? "grid-cols-3" : tiles.length === 2 ? "grid-cols-2" : "grid-cols-1";
              return (
                <div className={`grid ${cols} gap-px rounded-2xl overflow-hidden border border-border/50 bg-border/50`}>
                  {tiles.map((t) => (
                    <div key={t.label} className="bg-card p-4 sm:p-6 text-center">
                      {/* 36px em três colunas de 66px cortava o número no meio:
                          "30.345" saía "30.34" (auditoria de 14/09, item 15).
                          O número-herói só cresce quando há largura para ele. */}
                      <p className="numeric-hero text-2xl sm:text-4xl md:text-5xl text-foreground leading-none">{t.value}</p>
                      {/* O marcador só na tela larga: em três colunas de ~110px o
                          rótulo quebra em duas linhas e o ponto ficava solto à
                          esquerda, parecendo um caractere perdido. */}
                      <p className="text-xs text-muted-foreground mt-3 flex items-center justify-center gap-1.5 text-balance">
                        <span className={`hidden sm:inline-block w-1 h-1 rounded-full shrink-0 ${t.dot}`} aria-hidden="true" />{t.label}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{t.sub}</p>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </section>
      )}

      {/* ── Final CTA ── */}
      <section className="py-14 md:py-20 px-4">
        <div className="max-w-xl mx-auto text-center">
          <h2 className="text-2xl md:text-3xl font-bold text-[var(--titulo)] mb-4">
            Faça sua primeira previsão hoje
          </h2>
          <p className="text-muted-foreground text-sm mb-8 leading-relaxed max-w-prose">
            O Nível 1 é gratuito e leva menos de 10 minutos.
            Você começa a aprender se está acertando ou errando com a primeira previsão registrada.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/nivel/1" onClick={() => track("cta_click", { id: "home_final_nivel1" })}>
              <span className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity">
                Ir para o Nível 1 <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </Link>
            <Link href="/dashboard" onClick={() => track("cta_click", { id: "home_final_dashboard" })}>
              <span className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-border/40 text-foreground hover:bg-secondary/30 transition-colors font-medium text-sm">
                Ver Dashboard
              </span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
