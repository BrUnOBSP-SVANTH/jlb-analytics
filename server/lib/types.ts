// Shared API response types used across multiple route modules

export interface NewsArticle {
  source: { name: string };
  author: string | null;
  title: string;
  description: string | null;
  url: string;
  urlToImage: string | null;
  publishedAt: string;
}

export interface NewsApiResponse {
  status: string;
  totalResults: number;
  articles: NewsArticle[];
}

// ── Polymarket ────────────────────────────────────────────────────────────────

export interface PolyMarketInner {
  id: string; question: string; slug: string; groupItemTitle?: string;
  volume?: number | string; liquidity?: number | string;
  active?: boolean; closed?: boolean; acceptingOrders?: boolean;
  endDate?: string; outcomePrices?: string; outcomes?: string; clobTokenIds?: string;
  volume24hr?: number; oneDayPriceChange?: number; oneWeekPriceChange?: number; bestBid?: number; bestAsk?: number;
  /** Posição da opção no evento, como a plataforma a mostra ("0", "1"…). A lista
   *  de mercados do evento chega embaralhada; é isto que põe a escada em ordem. */
  groupItemThreshold?: string | number;
}
export interface PolyEventTag { label?: string; slug?: string }
export interface PolyEvent {
  id: string; title?: string; slug: string;
  volume?: number | string; liquidity?: number | string; volume24hr?: number;
  active?: boolean; closed?: boolean; featured?: boolean; negRisk?: boolean;
  category?: string; tags?: PolyEventTag[];
  markets?: PolyMarketInner[];
}
export interface PolyMarket {
  id: string; question: string; slug: string; eventSlug: string;
  eventTitle?: string;
  volume?: number; volume24hr?: number; liquidity?: number;
  weekPriceChange?: number;
  /** Variação do preço em 24h, na escala 0–1 (0,05 = 5 pp). É o que escolhe o
   *  "o que mais se mexeu" da home. No card de escada fica vazio, como o semanal. */
  dayPriceChange?: number;
  featured?: boolean; category?: string;
  closed?: boolean; active?: boolean;
  endDate?: string; outcomePrices?: string; outcomes?: string; clobTokenIds?: string;
  externalUrl?: string; // URL canônica /event/{eventSlug} computada no servidor
  /** Só no card de evento (`ev-…`): ver `TipoDeGrupo` em lib/eventoAgregado.ts. */
  tipoDeGrupo?: "exclusivos" | "independentes";
  opcoesOcultas?: number;
}

// ── Kalshi ────────────────────────────────────────────────────────────────────

export interface KalshiNestedMarket {
  ticker: string; event_ticker: string; title?: string; yes_sub_title?: string;
  yes_bid_dollars?: string; yes_ask_dollars?: string; last_price_dollars?: string;
  previous_price_dollars?: string;
  volume_fp?: string; volume_24h_fp?: string; open_interest_fp?: string;
  liquidity_dollars?: string; close_time?: string; status?: string;
  /** Patamar da faixa ("$76,600 or above" → 76600): a ordem da escada de limiar. */
  floor_strike?: number; strike_type?: string;
}
export interface KalshiEvent {
  event_ticker: string; series_ticker?: string; title?: string; category?: string;
  mutually_exclusive?: boolean;
  markets?: KalshiNestedMarket[];
}
// `cursor` = paginação do Kalshi. Sem ele a varredura pararia na 1ª página em
// silêncio, e voltaríamos a mostrar os primeiros eventos em vez dos mais negociados.
export interface KalshiEventsResponse { events: KalshiEvent[]; cursor?: string }
export interface KalshiMarket {
  ticker: string; eventTicker: string; seriesTicker: string; title: string;
  yesProb: number; prevYesProb?: number;
  volume: number; volume24h?: number; openInterest?: number; liquidity?: number;
  closeTime?: string; category?: string; status?: string;
  externalUrl?: string; // URL canônica /markets/{series}/{event} computada no servidor
  /** Card de evento de várias opções. `id` = ticker do mercado da opção (o que liquida). */
  outcomes?: { id?: string; label: string; prob: number }[];
  /** "exclusivos" (mutually_exclusive) ou "independentes" (escada de datas/faixas) —
   *  ver `TipoDeGrupo` em lib/eventoAgregado.ts. */
  tipoDeGrupo?: "exclusivos" | "independentes";
  /** Opções abertas que a lista não traz. A tela diz quantas são. */
  opcoesOcultas?: number;
  /** Rótulo do desfecho ("Greed", "Fear", "10 or more"), vindo de `yes_sub_title`.
   *  Viaja até a lista final para desambiguar dois cards de mesmo título — ver
   *  `desambiguarTitulosIguais`. Interno: a tela não o exibe sozinho. */
  rotuloDesfecho?: string;
}

// ── Normalised quote (market data) ────────────────────────────────────────────

export interface NormalisedQuote {
  ticker: string; name: string; price: number; change: number; changePercent: number;
  dividendYield: number; pe: number | null; pvp: number | null; currency: string;
  source: "brapi" | "yahoo" | "fallback";
}
