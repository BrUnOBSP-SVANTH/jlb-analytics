/**
 * JLB Analytics — Server entry point
 * Registers CORS, routes, WebSocket and starts the HTTP server.
 */

import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { spawn } from "child_process";

import { cache, getCache, setCache } from "./lib/cache.ts";
import { registerSnapshotJob } from "./lib/triggers.ts";
import { gravarSnapshotsDoCatalogo } from "./lib/snapshotsDoCatalogo.ts";
import { destinoDoApelido, rotaExiste } from "../shared/rotas.ts";
import { urlPublica, hostPublico, ehProducao, enderecoNoDominio } from "./lib/urlPublica.ts";
import { tarefasAgendadasLigadas } from "./lib/orcamentoIA.ts";
import { rodarSeVencida, execucoesDasTarefas, estaAtrasada } from "./lib/tarefas.ts";
import { mercadoQueLiquida } from "../shared/liquidacao.ts";
import { traduzirCatalogo } from "./lib/traducaoCatalogo.ts";
import { atualizarNoticiasDosMercados } from "./lib/noticiasDosMercados.ts";
import { mercadoMereceAlerta } from "./lib/alertasMercado.ts";
import { emailEnabled } from "./lib/email.ts";

import marketRouter   from "./routes/market.ts";
import polymarketRouter from "./routes/polymarket.ts";
import kalshiRouter   from "./routes/kalshi.ts";
import redditRouter   from "./routes/reddit.ts";
import newsRouter     from "./routes/news.ts";
import aiRouter, { sendWeeklyDigests } from "./routes/ai.ts";
import { scoreAiForecasts, seedAiForecasts } from "./lib/aiForecasts.ts";
import { resolveUserPredictions } from "./lib/userPredictions.ts";
import { resolvePaperBets } from "./lib/paperBets.ts";
import { runDailyEmbedBackfill } from "./lib/cerebroEmbeddings.ts";
import { limparArtigosAntigos } from "./lib/cerebroLimpeza.ts";
import { aplicarRetencao } from "./lib/retencao.ts";
import stripeRouter   from "./routes/stripe.ts";
import manifoldRouter from "./routes/manifold.ts";
import snapshotsRouter from "./routes/snapshots.ts";
import duelsRouter, { resolveActiveDuels } from "./routes/duels.ts";
import levelsRouter   from "./routes/levels.ts";
import analyticsRouter from "./routes/analytics.ts";
import listaDeEsperaRouter from "./routes/listaDeEspera.ts";
import contaRouter from "./routes/conta.ts";
import destaquesRouter from "./routes/destaques.ts";
import pushRouter from "./routes/push.ts";
import settlementsRouter from "./routes/settlements.ts";
import feedRouter from "./routes/feed.ts";
import engineRouter from "./routes/engine.ts";
import { sendAlertPushes, pushEnabled, vapidPublicKey } from "./lib/push.ts";
import { recordSecurityEvent, isBanned } from "./lib/security.ts";
import { log } from "./lib/log.ts";
import { callClaude } from "./lib/anthropic.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── Cerebro + Snapshots scheduler ─────────────────────────────────────────────

const PYTHON_DIR = path.resolve(__dirname, "..", "python");
const CEREBRO_INTERVAL_MS = 2 * 60 * 60 * 1000;  // 2 horas
const SNAPSHOT_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 horas

/**
 * Roda um script Python. Por padrão, falha vira só um aviso no log.
 *
 * `falhaLanca` (01/12/2026): para a COLETA de notícias, a saída com erro tem que
 * chegar a `rodarSeVencida` — senão a tarefa é gravada como "ok" e o rodapé do
 * site anuncia "notícias coletadas há X" sobre uma rodada em que nenhuma fonte
 * respondeu. Os outros scripts seguem como eram.
 */
function runPythonScript(script: string, args: string[] = [], { falhaLanca = false } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const py = spawn("python", [path.join(PYTHON_DIR, script), ...args], {
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    py.stdout.on("data", (d: Buffer) => process.stdout.write(`[cerebro:${script}] ${d}`));
    py.stderr.on("data", (d: Buffer) => process.stderr.write(`[cerebro:${script}] ${d}`));
    py.on("close", (code) => {
      if (code !== 0) {
        log.warn(`[cerebro] ${script} saiu com código ${code}`);
        if (falhaLanca) return reject(new Error(`${script} saiu com código ${code}`));
      }
      resolve();
    });
    py.on("error", (err) => {
      log.warn(`[cerebro] Não foi possível iniciar ${script}: ${err.message}`);
      if (falhaLanca) return reject(err);
      resolve();
    });
  });
}

async function runCerebroCollection() {
  if (!process.env.SUPABASE_SERVICE_KEY) {
    log.warn("[cerebro] SUPABASE_SERVICE_KEY não configurada — coleta automática desativada.");
    return;
  }
  log.info("[cerebro] Iniciando coleta RSS...");
  // A síntese roda MESMO se a coleta falhar (ela trabalha sobre o acervo que já
  // existe); a falha da coleta só é devolvida no fim, para a tarefa ser gravada
  // como erro — que é o que ela foi.
  let falhaDaColeta: unknown = null;
  try {
    await runPythonScript("rss_collector.py", ["--limit", "30"], { falhaLanca: true });
  } catch (e) {
    falhaDaColeta = e;
  }
  log.info("[cerebro] Coleta concluída. Iniciando síntese IA...");
  await runPythonScript("cerebro_synthesizer.py");
  log.info("[cerebro] Síntese concluída.");
  if (falhaDaColeta) throw falhaDaColeta;
}

/**
 * Track record PROSPECTIVO dos modelos esportivos: resolve as previsões dos jogos
 * que já aconteceram (contra o placar oficial) e grava a previsão dos próximos
 * ANTES da bola rolar. É o que sustenta o pivô de apostas com prova, não retórica.
 * Roda o mesmo script do `pnpm sports:forecast` — uma só implementação.
 */
const SCRIPTS_DIR = path.resolve(__dirname, "..", "scripts");

function runSportsForecast(): Promise<void> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(SCRIPTS_DIR, "sports-forecast.mjs")], {
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (d: Buffer) => process.stdout.write(`[sports] ${d}`));
    child.stderr.on("data", (d: Buffer) => process.stderr.write(`[sports] ${d}`));
    child.on("close", (code) => {
      if (code !== 0) log.warn(`[sports] forecast saiu com código ${code}`);
      resolve();
    });
    child.on("error", (err) => {
      log.warn(`[sports] não foi possível iniciar o forecast: ${err.message}`);
      resolve();
    });
  });
}

async function runMarketSnapshots() {
  if (!process.env.SUPABASE_SERVICE_KEY) {
    log.warn("[snapshots] SUPABASE_SERVICE_KEY ausente — snapshots desativados.");
    return;
  }
  log.info("[snapshots] Coletando snapshots diários de mercados...");
  await runPythonScript("market_snapshots.py", ["--limit", "100"]);
  // O Python cobre os 100 eventos de maior volume; a tela mostra muito mais. O
  // catálogo servido é gravado também — ver lib/snapshotsDoCatalogo.ts (item 7
  // da auditoria de 14/09).
  await gravarSnapshotsDoCatalogo(`http://localhost:${process.env.PORT ?? 3001}`);
  log.info("[snapshots] Snapshots concluídos.");
}
registerSnapshotJob(runMarketSnapshots); // POST /api/snapshots/trigger dispara este job

/**
 * De quanto em quanto tempo cada tarefa DEVE rodar (Auditoria 21/09, INF-03).
 *
 * Os agendamentos abaixo são `setTimeout`/`setInterval` a partir do BOOT — e o
 * boot acontece a cada deploy e a cada vez que o plano grátis do Render deixa
 * o serviço dormir e acordar. Sem esta régua, a coleta do Cérebro disparava 30s
 * depois de CADA subida (levando 429 do Reddit) e o seed da IA rodava a cada
 * partida, gastando a cota.
 *
 * O intervalo mora aqui, num lugar só, porque ele é a resposta para duas
 * perguntas diferentes: "já posso rodar?" e "isto está atrasado?" — e as duas
 * precisam concordar.
 */
export const INTERVALO_DA_TAREFA: Record<string, number> = {
  "cerebro-coleta":      CEREBRO_INTERVAL_MS,
  "cerebro-limpeza":     24 * 60 * 60_000,
  "snapshots":           SNAPSHOT_INTERVAL_MS,
  "ia-placar-e-duelos":   6 * 60 * 60_000,
  "previsoes-usuario":    6 * 60 * 60_000,
  "banca-liquidacao":     6 * 60 * 60_000,
  "ia-seed":              6 * 60 * 60_000,
  "resumo-semanal":      24 * 60 * 60_000,
  "embeddings-backfill": 24 * 60 * 60_000,
  "esportes":            12 * 60 * 60_000,
  "traducao-catalogo":    6 * 60 * 60_000,
  "retencao-dados":      24 * 60 * 60_000,
  "noticias-dos-mercados": 2 * 60 * 60_000,
};

/** Roda a tarefa só se ela não rodou dentro do próprio intervalo. */
function agendar(nome: string, tarefa: () => unknown): Promise<boolean> {
  return rodarSeVencida(nome, INTERVALO_DA_TAREFA[nome] ?? 6 * 60 * 60_000, async () => { await tarefa(); });
}

/**
 * 🔴 TODA TAREFA É CONFERIDA A CADA 15 MINUTOS (01/12/2026), e roda quando está
 * vencida — em vez de um `setInterval` do tamanho do próprio intervalo.
 *
 * Com o relógio do tamanho do intervalo, cada tarefa dependia da hora em que o
 * servidor subiu: depois de um deploy, a diária só voltava a ser conferida 24 h
 * depois do boot, e se o boot caísse logo antes do vencimento, ela ficava quase
 * DOIS dias sem rodar. Somado ao registro pela hora do fim (ver lib/tarefas.ts),
 * as tarefas rodaram na metade da frequência de 24/09 a 30/11/2026 sem ninguém
 * ver. Conferir de 15 em 15 minutos custa uma leitura leve no banco por tarefa;
 * o atraso máximo vira 15 minutos, qualquer que seja a hora do boot.
 *
 * O atraso inicial continua diferente por tarefa: espalha as primeiras
 * conferências depois de cada boot, para não rodar tudo de uma vez.
 */
export const VERIFICACAO_DAS_TAREFAS_MS = 15 * 60_000;

function agendarTarefa(nome: string, atrasoInicialMs: number, tarefa: () => unknown): void {
  setTimeout(() => {
    void agendar(nome, tarefa);
    setInterval(() => { void agendar(nome, tarefa); }, VERIFICACAO_DAS_TAREFAS_MS);
  }, atrasoInicialMs);
}

async function startServer() {
  // ── Env validation ─────────────────────────────────────────────────────────
  const REQUIRED_ENV: Array<{ key: string; feature: string }> = [
    { key: "ANTHROPIC_API_KEY", feature: "AI endpoints (/api/ai/*, /api/market/analyze)" },
    { key: "NEWS_API_KEY",      feature: "news context in market analysis" },
  ];
  for (const { key, feature } of REQUIRED_ENV) {
    if (!process.env[key]) log.warn(`⚠️  [env] ${key} not set — ${feature} will be degraded`);
  }

  const app = express();

  // Atrás de proxy/CDN em produção — sem isso req.ip vira o IP do proxy e
  // todo o rate limiting por IP colapsa num balde só.
  app.set("trust proxy", 1);

  // ── Auto-ban (RESPOSTA) — gate mais externo ────────────────────────────────
  // IP que a detecção bloqueou (abuso claro) é rejeitado AQUI, antes de qualquer
  // processamento — resposta automática a força-bruta/scraping/DoS, sem intervenção.
  app.use((req, res, next) => {
    if (isBanned(req.ip)) {
      res.setHeader("Retry-After", "900");
      return res.status(429).json({ error: "temporarily_blocked", message: "Acesso temporariamente bloqueado por atividade suspeita." });
    }
    next();
  });

  // ── Endereço antigo → domínio ──────────────────────────────────────────────
  // Quem chega por jlb-analytics.onrender.com vai para a mesma página em
  // jlbanalytics.com. Era por ali que o login com Google "saía" do domínio
  // (o porquê está em lib/urlPublica.ts, enderecoNoDominio).
  app.use((req, res, next) => {
    const destino = enderecoNoDominio(req.hostname, req.method, req.originalUrl);
    if (destino) return res.redirect(302, destino);
    next();
  });

  // ── Security headers ───────────────────────────────────────────────────────
  // Sem inline scripts (tema é /theme-init.js) e fontes self-hosted, a CSP
  // pode ser restrita. 'unsafe-inline' só em style-src: React/Recharts usam
  // style attributes. img-src https: porque thumbnails de notícias vêm de
  // hosts arbitrários (NewsAPI/Reddit). O wss explícito cobre navegadores
  // antigos onde 'self' não casa com WebSocket same-origin.
  const supabaseHost = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "")
    .replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  // Endereço público e "isto é produção?" saem de lib/urlPublica.ts — em 17/09
  // o APP_URL do Render estava como http://localhost:3000 e vazava para a CSP,
  // para o CORS e para o Stripe. A regra agora ignora endereço local quando há
  // um público disponível.
  const APP_URL = urlPublica();
  const appHost = hostPublico();
  const EM_PRODUCAO = ehProducao();
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'self'"],
        "style-src": ["'self'", "'unsafe-inline'"],
        "img-src": ["'self'", "data:", "https:"],
        "font-src": ["'self'", "data:"],
        "connect-src": [
          "'self'",
          ...(supabaseHost ? [`https://${supabaseHost}`, `wss://${supabaseHost}`] : []),
          ...(appHost ? [`wss://${appHost}`] : []),
          ...(EM_PRODUCAO ? [] : ["ws://localhost:*", "http://localhost:*"]),
        ],
        "worker-src": ["'self'"],
        "manifest-src": ["'self'"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));

  // Permissions-Policy: nega recursos de browser que o site NÃO usa (câmera, mic,
  // geolocalização, USB, sensores) — reduz o estrago de um XSS hipotético e some
  // com o browser sniffing esses acessos. helmet não seta este header por padrão.
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), payment=(self)");
    next();
  });

  // ── Compressão ─────────────────────────────────────────────────────────────
  // Gzip para JSON grande (mercados) e estáticos. SSE NUNCA pode ser
  // comprimido — o buffer do gzip segura os eventos e o streaming congela.
  app.use(compression({
    filter: (req, res) => {
      if (req.path.endsWith("/stream")) return false;
      if (String(res.getHeader("Content-Type") ?? "").includes("text/event-stream")) return false;
      return compression.filter(req, res);
    },
  }));

  // ── CORS ───────────────────────────────────────────────────────────────────
  // Restrict API access to known origins only.
  const allowedOrigins =
    EM_PRODUCAO
      ? (APP_URL ? [APP_URL] : [])
      : [
          "http://localhost:3000",
          "http://localhost:3001",
          "http://localhost:3002",
          "http://localhost:5173",
        ];

  // Nota: scripts `crossorigin` do Vite enviam header Origin MESMO same-origin —
  // por isso o próprio host da requisição é sempre aceito (senão o site
  // bloquearia os próprios assets quando APP_URL divergir do domínio servido).
  app.use((req, res, next) =>
    cors({
      origin: (origin, callback) => {
        const self = `${req.protocol}://${req.headers.host ?? ""}`;
        if (!origin || origin === self || allowedOrigins.includes(origin)) return callback(null, true);
        recordSecurityEvent("cors_block", req.ip);
        callback(new Error(`CORS: origin ${origin} not allowed`));
      },
      credentials: true,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "x-user-level"],
    })(req, res, next),
  );

  // ── Body parsing ───────────────────────────────────────────────────────────
  // Stripe webhook needs raw body for HMAC signature verification — skip json() for that path.
  app.use((req, res, next) => {
    if (req.path === "/api/stripe/webhook") return next();
    // Limite explícito de payload — corta DoS por corpo gigante (nenhuma API legítima
    // manda >100kb de JSON; o maior é o contexto do motor, ~4kb). Body gigante é sinal
    // de sonda/ataque → registra pra detecção.
    express.json({ limit: "100kb" })(req, res, (err?: unknown) => {
      if (err) {
        recordSecurityEvent("payload_too_large", req.ip);
        return res.status(413).json({ error: "payload_too_large", message: "Corpo da requisição excede o limite." });
      }
      next();
    });
  });

  // ── Rate limit GLOBAL por IP (anti-abuso/DoS/scraping) ─────────────────────
  // Defesa em profundidade: os endpoints de IA já têm limites finos; este é o teto
  // grosso que protege TODOS os /api (inclusive os públicos: feed, mercados, notícias)
  // de um cliente abusivo. 300/min por IP é folgado pra uso real (SPA dispara dezenas
  // no load) e barra scraper/DoS. Em memória (por processo) + limpeza periódica.
  const RL_WINDOW = 60_000, RL_MAX = 300;
  const rlHits = new Map<string, number[]>();
  setInterval(() => {
    const now = Date.now();
    rlHits.forEach((arr, ip) => {
      const keep = arr.filter((t) => now - t < RL_WINDOW);
      if (keep.length) rlHits.set(ip, keep); else rlHits.delete(ip);
    });
  }, 5 * 60_000).unref();
  app.use("/api", (req, res, next) => {
    const ip = req.ip ?? "unknown";
    const now = Date.now();
    const arr = (rlHits.get(ip) ?? []).filter((t) => now - t < RL_WINDOW);
    if (arr.length >= RL_MAX) {
      recordSecurityEvent("rate_limit", ip);
      res.setHeader("Retry-After", "60");
      return res.status(429).json({ error: "rate_limited", message: "Muitas requisições. Aguarde um instante." });
    }
    arr.push(now);
    rlHits.set(ip, arr);
    next();
  });

  /**
   * CACHE DE BORDA PARA O QUE É PÚBLICO (Auditoria 21/09, DES-01).
   *
   * Nenhum GET do site mandava `Cache-Control` — medido em 24/09 em
   * /api/polymarket/markets, /api/kalshi/markets, /api/ai/divergences e
   * /api/health/data. Sem o cabeçalho, cada visita e cada F5 atravessa até o
   * Node, e o catálogo sozinho são 237 KB de JSON. No plano do Render, com 0,1
   * CPU, isso é tempo de CPU gasto para devolver exatamente a mesma resposta.
   *
   * `stale-while-revalidate` é o ponto: 30s de frescor e mais 120s em que o
   * dado velho é entregue NA HORA enquanto a atualização corre atrás. Preço de
   * mercado que anda alguns segundos atrasado continua sendo o preço; tela que
   * demora 8 segundos para aparecer não é tela.
   *
   * ⚠️ LISTA EXPLÍCITA, e é a parte que importa. `public` autoriza QUALQUER
   * cache no caminho — navegador, CDN, proxy — a guardar e reentregar a
   * resposta a outra pessoa. Numa rota que varia por usuário isso é vazamento
   * de dado entre contas. Por isso aqui não entra nada que dependa de quem
   * pergunta: sem cota de IA, sem conta, sem duelos, sem liquidação, sem
   * qualquer rota que leia o `Authorization`. Só dado que é igual para o mundo.
   */
  const GET_PUBLICO = [
    /^\/api\/(polymarket|kalshi|manifold)\/markets\b/,
    /^\/api\/(polymarket|kalshi)\/(market|regra)\//,
    /^\/api\/polymarket\/clob-history\b/,
    /^\/api\/snapshots\/history\//,
    /^\/api\/mercados\/destaques\b/,
    /^\/api\/ai\/divergences\b/,
    /^\/api\/health\/data\b/,
    /^\/api\/feed\/editorial\b/,
  ];
  app.use((req, res, next) => {
    if (req.method === "GET" && GET_PUBLICO.some((r) => r.test(req.path))) {
      res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    }
    next();
  });

  // ── Routes ─────────────────────────────────────────────────────────────────
  app.use("/api",             marketRouter);
  app.use("/api/polymarket",  polymarketRouter);
  app.use("/api/kalshi",      kalshiRouter);
  app.use("/api/reddit",      redditRouter);
  app.use("/api",             newsRouter);       // /api/translate, /api/news, /api/articles
  app.use("/api/ai",          aiRouter);         // /api/ai/chat, analyze, model-predict, reddit-context, daily-briefing
  app.use("/api/stripe",      stripeRouter);
  app.use("/api",             levelsRouter);     // /api/level1–5/* — TypeScript nativo (dev e prod)
  app.use("/api",             analyticsRouter);  // /api/track — telemetria first-party
  app.use("/api/lista-de-espera", listaDeEsperaRouter); // quem quer ser avisado quando o Premium abrir
  app.use("/api/conta",          contaRouter);      // /api/conta/dominio-temporario — aviso no cadastro
  app.use("/api/mercados",    destaquesRouter);   // /api/mercados/destaques — a lista curta da home
  app.use("/api/push",        pushRouter);       // Web Push: subscribe/unsubscribe
  app.use("/api/manifold",    manifoldRouter);
  app.use("/api/snapshots",   snapshotsRouter);  // /api/snapshots/history/:marketId
  app.use("/api/duels",       duelsRouter);      // Duelos de Previsão Fase 1 (pontos) — DUELOS.md
  app.use("/api/settlements", settlementsRouter); // resolução oficial em lote das apostas do usuário
  app.use("/api/feed",        feedRouter);        // feed editorial de probabilidades (ativo B2B mídia)
  app.use("/api/engine",      engineRouter);      // motor de previsão como serviço (B2B, chave de parceiro)

  // ── Health check ───────────────────────────────────────────────────────────
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // ── Config pública (capacidades do servidor) ───────────────────────────────
  // O cliente usa para esconder features cuja infra não está configurada —
  // ex.: toggles de email sem RESEND_API_KEY prometeriam algo que nunca chega.
  app.get("/api/config", (_req, res) => {
    res.json({
      emailEnabled: emailEnabled(),
      vapidPublicKey: pushEnabled() ? vapidPublicKey() : null,
    });
  });

  // ── Frescor dos dados ──────────────────────────────────────────────────────
  // Sinal de confiança no rodapé + alarme visual de cron parado. Cache 5min.
  app.get("/api/health/data", async (_req, res) => {
    const cached = getCache<object>("health-data");
    if (cached) return res.json(cached);

    const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "";
    const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY ?? "";
    if (!SUPABASE_URL || !SUPABASE_KEY) return res.json({ available: false });

    const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
    const latest = async (table: string, col: string): Promise<string | null> => {
      try {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=${col}&order=${col}.desc&limit=1`,
          { headers, signal: AbortSignal.timeout(6_000) });
        if (!r.ok) return null;
        const rows = await r.json() as Array<Record<string, string>>;
        return rows[0]?.[col] ?? null;
      } catch { return null; }
    };

    // 🔴 A NOTÍCIA MAIS RECENTE SAI DA ÚLTIMA COLETA, não de uma consulta no
    // acervo (30/11/2026). Com ~90 mil artigos, "o mais novo por ingested_at"
    // passou a levar 7,8 s — e este pedido desiste em 6. O resultado era `null`,
    // e o rodapé deixou de dizer "Cérebro atualizado há…" em todas as páginas,
    // enquanto a coleta seguia entrando de hora em hora. O fundador voltou de
    // viagem achando que o site tinha parado. A execução da coleta já vem na
    // consulta das tarefas, que é instantânea.
    const [lastSnapshotAt, execucoes] = await Promise.all([
      latest("market_snapshots", "snapped_at"),
      execucoesDasTarefas(),
    ]);
    const coleta = execucoes.find((e) => e.nome === "cerebro-coleta" && e.resultado === "ok");
    const lastArticleAt = coleta?.ultimaExecucao ?? null;
    // Quais tarefas rodaram, e quais estão atrasadas (INF-03).
    //
    // O frescor do DADO não conta a história toda: uma tarefa pode estar
    // falhando há dias enquanto a tabela dela ainda tem linha recente de antes.
    // Aqui aparece a última execução de CADA uma, com o resultado, e o atraso é
    // medido contra o intervalo que a própria tarefa declara.
    const tarefas = execucoes.map((e) => ({
      nome: e.nome,
      ultimaExecucao: e.ultimaExecucao,
      resultado: e.resultado,
      atrasada: estaAtrasada(e.ultimaExecucao, INTERVALO_DA_TAREFA[e.nome] ?? 6 * 60 * 60_000),
    }));
    const result = {
      available: true, lastArticleAt, lastSnapshotAt, tarefas,
      tarefasAtrasadas: tarefas.filter((t) => t.atrasada).map((t) => t.nome),
    };
    setCache("health-data", result, 300);
    res.json(result);
  });

  // ── Cache stats (debug) ────────────────────────────────────────────────────
  // Contém chaves com conteúdo de usuário (ex.: perguntas do chat em
  // chat-cerebro:*) — em produção exige DEBUG_STATS_KEY; chaves truncadas.
  // ⚠️ A trava era `NODE_ENV === "production"`, e o serviço publicado está sem
  // essa variável: em 17/09 esta rota respondia 200 para qualquer um na
  // internet. Por isso o gate agora é EM_PRODUCAO (rodar no Render já conta).
  app.get("/api/cache/stats", (req, res) => {
    const debugKey = process.env.DEBUG_STATS_KEY ?? "";
    if (EM_PRODUCAO && (!debugKey || req.headers["x-debug-key"] !== debugKey)) {
      return res.status(404).json({ error: "not_found" });
    }
    const now = Date.now();
    const entries = Array.from(cache.entries()).map(([key, entry]) => ({
      key: key.length > 40 ? `${key.slice(0, 40)}…` : key,
      expiresIn: Math.max(0, Math.round(((entry as { expiresAt: number }).expiresAt - now) / 1000)),
      expired: (entry as { expiresAt: number }).expiresAt < now,
    }));
    res.json({
      total: cache.size,
      live: entries.filter((e) => !e.expired).length,
      expired: entries.filter((e) => e.expired).length,
      entries: entries.sort((a, b) => b.expiresIn - a.expiresIn),
    });
  });

  // ── security.txt (divulgação responsável — RFC 9116) ───────────────────────
  // Dá a pesquisadores um canal pra REPORTAR falhas em vez de vazar/vender/explorar.
  // Sinal de maturidade e defesa via colaboração (muitos white-hats checam isto 1º).
  app.get("/.well-known/security.txt", (_req, res) => {
    // ⚠️ `Contact:` TEM que ser um canal de contato — a RFC 9116 pede mailto:,
    // tel: ou uma página de reporte. Isto apontava para /sobre, que não tem
    // contato de segurança nenhum (Auditoria 21/09, PRV-01): quem achasse uma
    // falha chegava numa página institucional e desistia — ou publicava.
    const contact = process.env.SECURITY_CONTACT || "mailto:contato.jlbanalytics@gmail.com";
    const expires = new Date(Date.now() + 365 * 86_400_000).toISOString();
    const politica = urlPublica() ? `\nPolicy: ${urlPublica()}/privacidade` : "";
    res.type("text/plain").send(`Contact: ${contact}\nExpires: ${expires}${politica}\nPreferred-Languages: pt, en\n`);
  });

  // ── Static files + SPA fallback ────────────────────────────────────────────
  // Onde está a SPA buildada. A pergunta certa é "de onde este arquivo está
  // rodando" (dist/index.js empacotado vs. server/index.ts direto), não
  // NODE_ENV — que no serviço publicado não vale e mandaria procurar no lugar
  // errado se um dia os dois caminhos deixassem de coincidir.
  const staticPath = __dirname.endsWith("dist")
    ? path.resolve(__dirname, "public")
    : path.resolve(__dirname, "..", "dist", "public");

  // Assets com hash no nome são imutáveis (cache 1 ano); index.html e sw.js
  // sempre revalidam (senão deploy novo não chega); resto fica 1h.
  app.use(express.static(staticPath, {
    setHeaders: (res, filePath) => {
      const f = filePath.replace(/\\/g, "/");
      // Vídeo e capa de ajuda pedidos COM versão (`?v=` = hash do arquivo, ver
      // scripts/indiceDoTutorial.mjs): o endereço muda quando o arquivo muda,
      // então podem ficar guardados um ano, como os /assets. Com 1 h, a capa de
      // 78 KB da home era baixada de novo a cada visita (Lighthouse, 30/11/2026).
      const versionado = f.includes("/tutorial/") && typeof (res as unknown as { req?: { query?: Record<string, unknown> } }).req?.query?.v === "string";
      if (f.includes("/assets/") || versionado) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      } else if (f.endsWith("index.html") || f.endsWith("sw.js")) {
        res.setHeader("Cache-Control", "no-cache");
      } else {
        res.setHeader("Cache-Control", "public, max-age=3600");
      }
    },
  }));

  // Endpoint de API inexistente responde 404 JSON — não o index.html do SPA.
  app.use("/api", (_req, res) => res.status(404).json({ error: "not_found" }));

  // ── Dynamic rendering p/ SEO ───────────────────────────────────────────────
  // Crawlers sem JS recebem o snapshot HTML completo (gerado por
  // `pnpm prerender`); usuários reais seguem no SPA — sem flash de conteúdo.
  const PRERENDER_DIR = path.resolve(__dirname, "..", "prerendered");
  let prerenderedFiles = new Set<string>();
  try {
    prerenderedFiles = new Set(fs.readdirSync(PRERENDER_DIR).filter((f) => f.endsWith(".html")));
    if (prerenderedFiles.size > 0) log.info(`[seo] ${prerenderedFiles.size} snapshots pré-renderizados disponíveis para bots`);
  } catch { /* sem snapshots — SPA para todo mundo */ }
  const BOT_UA = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|twitterbot|whatsapp|telegrambot|linkedin|discord|pinterest|ia_archiver|semrush|ahrefs/i;

  app.get("*", (req, res) => {
    res.setHeader("Cache-Control", "no-cache");

    // Soft-404 (auditoria de 14/09, item 11): tudo que não era /api devolvia 200
    // com o index.html — /favicon.ico, /arquivo.png, /service-worker.js — e cada
    // link quebrado da internet virava página indexável. A tabela de rotas é a de
    // shared/rotas.ts, a mesma do roteador.
    const destino = destinoDoApelido(req.path);
    if (destino) {
      const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
      return res.redirect(301, destino + query);
    }
    // Pedido de ARQUIVO que o express.static não achou: 404 de verdade, não HTML.
    if (req.path.startsWith("/assets/") || /\.[a-z0-9]{1,8}$/i.test(req.path)) {
      return res.status(404).type("text/plain").send("Não encontrado");
    }

    const existe = rotaExiste(req.path);
    if (existe && BOT_UA.test(String(req.headers["user-agent"] ?? ""))) {
      const f = (req.path === "/" ? "index" : req.path.replace(/^\/|\/$/g, "").replace(/\//g, "-")) + ".html";
      if (prerenderedFiles.has(f)) return res.sendFile(path.join(PRERENDER_DIR, f));
    }
    // Rota desconhecida ainda recebe o app (é ele que desenha a página de 404),
    // mas com o status certo.
    res.status(existe ? 200 : 404).sendFile(path.join(staticPath, "index.html"));
  });

  // ── HTTP server + WebSocket ────────────────────────────────────────────────
  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: "/ws/quotes" });
  const wsClients = new Set<WebSocket>();

  // Probabilidades anteriores dos mercados — para detectar variações ≥ threshold
  const prevMarketProbs = new Map<string, number>();

  // Heartbeat: cliente que não responde ping em 30s é terminado — sem isso,
  // sockets mortos (rede caiu sem FIN) ficam no Set para sempre e todo
  // broadcast tenta escrever neles.
  const wsAlive = new WeakMap<WebSocket, boolean>();

  wss.on("connection", (ws) => {
    wsClients.add(ws);
    wsAlive.set(ws, true);
    ws.on("pong", () => wsAlive.set(ws, true));
    // Aqui havia `void broadcastQuotes()` — uma ida a BRAPI e Yahoo a cada nova
    // conexão, para uma mensagem que nenhum cliente lê (DES-04).
    ws.on("close", () => wsClients.delete(ws));
    ws.on("error", () => wsClients.delete(ws));
  });

  setInterval(() => {
    wss.clients.forEach((ws) => {
      if (wsAlive.get(ws) === false) return ws.terminate();
      wsAlive.set(ws, false);
      ws.ping();
    });
  }, 30_000);

  function broadcast(payload: unknown) {
    const msg = JSON.stringify(payload);
    wsClients.forEach((ws) => { if (ws.readyState === WebSocket.OPEN) ws.send(msg); });
  }

  // Detecta variações ≥ ALERT_THRESHOLD_PP nos mercados Polymarket+Kalshi
  // e envia alerta via WS para todos os clientes conectados.
  // O cliente filtra pelos itens da watchlist local.
  const ALERT_THRESHOLD_PP = 3;

  const alertContextCache = new Map<string, { ts: number; context: string }>();

  /**
   * A frase que explica o movimento — e que NÃO chegava a ninguém.
   *
   * O QUE ACONTECIA (Auditoria 21/09, UXP-04). Esta função era chamada sem
   * `await`: o `broadcast` logo abaixo é síncrono e saía antes de a promessa
   * resolver, então a frase era escrita num objeto JÁ SERIALIZADO E ENVIADO.
   * O único caminho para ela aparecer era um segundo alerta do MESMO mercado na
   * MESMA probabilidade arredondada dentro de 5 minutos — com ciclo de 90s e
   * gatilho de 3pp, praticamente nunca.
   *
   * Ou seja: pagávamos uma chamada de IA por ciclo com alerta e jogávamos a
   * resposta fora. Num projeto em que o teto diário de IA é a restrição mais
   * apertada que existe, isso é o pior tipo de desperdício — o que não aparece.
   *
   * Agora a chamada é esperada, com prazo curto, e o alerta sai com a frase ou
   * sem ela. E passa pela cadeia (Anthropic → Gemini → Groq) em vez de ir
   * direto na Anthropic: a chave da Anthropic está sem crédito, então o
   * caminho antigo falhava silenciosamente em toda tentativa.
   */
  async function generateAlertContext(alert: { title: string; prob: number; prevProb: number; delta: number }): Promise<string> {
    try {
      const texto = await callClaude({
        model: "claude-haiku-4-5-20251001",
        maxTokens: 80,
        timeoutMs: 8_000,
        messages: [{
          role: "user",
          content: `Mercado: "${alert.title.slice(0, 80)}", era ${Math.round(alert.prevProb * 100)}%, agora ${Math.round(alert.prob * 100)}%. Em 1 frase curta (pt-BR), qual a hipótese mais provável para este movimento?`,
        }],
      });
      return texto.trim();
    } catch { return ""; }
  }

  async function broadcastMarketAlerts() {
    if (wsClients.size === 0) return;
    try {
      const [polyRaw, kalshiRaw] = await Promise.allSettled([
        fetch("http://localhost:" + (process.env.PORT ?? 3001) + "/api/polymarket/markets?limit=50")
          .then((r) => r.ok ? r.json() as Promise<{ markets: Array<{ id: string; question: string; outcomePrices?: string | string[]; volume?: number; outcomeMarketIds?: string }> }> : { markets: [] }),
        fetch("http://localhost:" + (process.env.PORT ?? 3001) + "/api/kalshi/markets?limit=40")
          .then((r) => r.ok ? r.json() as Promise<{ markets: Array<{ ticker: string; title: string; yesProb: number; volume?: number }> }> : { markets: [] }),
      ]);

      // `key` = id prefixado ("poly-…"/"kalshi-…") — MESMO formato dos ids da
      // watchlist do cliente; é a chave de join do filtro de toast e do push.
      const alerts: Array<{ id: string; key: string; title: string; source: string; prob: number; prevProb: number; delta: number; context?: string }> = [];
      // Mapa completo de preços ao vivo (chaveado como os cards: poly-/kalshi-)
      const livePrices: Record<string, number> = {};

      if (polyRaw.status === "fulfilled") {
        for (const m of (polyRaw.value.markets ?? [])) {
          const prices = m.outcomePrices;
          let prob: number | null = null;
          if (prices) {
            try {
              const arr = typeof prices === "string" ? JSON.parse(prices) as string[] : prices as string[];
              prob = Math.round(parseFloat(String(arr[0])) * 100);
            } catch { /* skip */ }
          }
          if (prob === null || !isFinite(prob)) continue;
          livePrices[`poly-${m.id}`] = prob;
          // ⚠️ O QUE COMPARAR COM O QUE. O id do card ficou estável (DAD-03), e
          // isso criou um risco que não existia enquanto ele trocava sozinho: num
          // evento agregado o preço do card é o do desfecho que está NA FRENTE,
          // e quando a frente muda, comparar "card hoje" com "card ontem" compara
          // dois candidatos diferentes — e dispara "subiu 23pp" sem ninguém ter
          // subido. Então a comparação é chaveada pelo MERCADO do líder: se o
          // líder mudou, a chave muda, não há anterior, e nenhum alerta sai. O
          // alerta em si continua carregando o id do CARD, que é o que a
          // watchlist guarda.
          const doLider = mercadoQueLiquida(m) ?? m.id;
          if (doLider !== m.id) livePrices[`poly-${doLider}`] = prob;
          const key = `poly:${doLider}`;
          const prev = prevMarketProbs.get(key);
          // O preço ao vivo vale para TODO mercado (os cards piscam com ele);
          // o alerta, não: mercado sem gente dentro oscila por qualquer negócio
          // e monopolizava o sino (lib/alertasMercado.ts).
          if (prev !== undefined && Math.abs(prob - prev) >= ALERT_THRESHOLD_PP && mercadoMereceAlerta("polymarket", m.volume)) {
            alerts.push({ id: m.id, key: `poly-${m.id}`, title: m.question, source: "polymarket", prob, prevProb: prev, delta: prob - prev });
          }
          prevMarketProbs.set(key, prob);
        }
      }

      if (kalshiRaw.status === "fulfilled") {
        for (const m of (kalshiRaw.value.markets ?? [])) {
          const prob = m.yesProb;
          if (isFinite(prob)) livePrices[`kalshi-${m.ticker}`] = prob;
          const key = `kalshi:${m.ticker}`;
          const prev = prevMarketProbs.get(key);
          if (prev !== undefined && Math.abs(prob - prev) >= ALERT_THRESHOLD_PP && mercadoMereceAlerta("kalshi", m.volume)) {
            alerts.push({ id: m.ticker, key: `kalshi-${m.ticker}`, title: m.title, source: "kalshi", prob, prevProb: prev, delta: prob - prev });
          }
          prevMarketProbs.set(key, prob);
        }
      }

      // Transmite o mapa de preços a cada ciclo (cards atualizam ao vivo + flash)
      if (Object.keys(livePrices).length > 0) {
        broadcast({ type: "market_prices", updatedAt: new Date().toISOString(), prices: livePrices });
      }

      if (alerts.length > 0) {
        const biggestMover = alerts.reduce((prev, curr) =>
          Math.abs(curr.delta) > Math.abs(prev.delta) ? curr : prev, alerts[0]);

        const contextCacheKey = `${biggestMover.id}:${Math.round(biggestMover.prob * 100)}`;
        const cachedCtx = alertContextCache.get(contextCacheKey);

        if (cachedCtx && Date.now() - cachedCtx.ts < 5 * 60 * 1000) {
          biggestMover.context = cachedCtx.context;
        } else {
          // ⚠️ COM `await` (UXP-04). Sem ele, a frase era escrita depois do
          // envio e nunca saía daqui. O ciclo é de 90s; esperar até 8s por
          // ela não atrasa nada que alguém perceba.
          const ctx = await generateAlertContext(biggestMover).catch(() => "");
          if (ctx) {
            alertContextCache.set(contextCacheKey, { ts: Date.now(), context: ctx });
            biggestMover.context = ctx;
          }
        }

        broadcast({ type: "market_alerts", updatedAt: new Date().toISOString(), alerts });
        log.info(`[WS] Market alerts: ${alerts.length} movimentos ≥${ALERT_THRESHOLD_PP}pp`);

        // Web Push para quem tem esses mercados na watchlist (site fechado incluso)
        void sendAlertPushes(alerts.map((a) => ({ key: a.key, title: a.title, prob: a.prob, delta: a.delta })));
      }
    } catch (err) {
      log.error("[WS] Market alerts error:", err);
    }
  }

  /**
   * 🔴 O TIMER DE 30s SAIU (Auditoria 21/09, DES-04).
   *
   * `broadcastQuotes` consultava BRAPI e Yahoo a cada 30 segundos — e também a
   * cada nova conexão — para transmitir uma mensagem `type: "quotes"` que
   * NENHUM cliente consome (conferido: zero referências no cliente inteiro).
   *
   * Ou seja: enquanto alguém tivesse o site aberto, o servidor queimava cota de
   * duas APIs externas duas vezes por minuto, gastava CPU num plano de 0,1 e
   * arriscava o IP no Yahoo, tudo para jogar o resultado fora. É o pior tipo de
   * desperdício — o que não aparece em nenhuma tela para alguém notar.
   */
  setInterval(() => { void broadcastMarketAlerts(); }, 90_000); // 90s: preços ao vivo + alertas

  // ── Start ──────────────────────────────────────────────────────────────────
  const port = process.env.PORT ?? 3001;
  httpServer.listen(port, () => {
    log.info(`✅ Server running on http://localhost:${port}/`);
    log.info("   Routes: market | polymarket | kalshi | reddit | news | ai | stripe");
    log.info("   WebSocket: ws://localhost:3001/ws/quotes");

    // Aquece o catálogo logo após subir. A varredura do Kalshi ficou em ~4s a frio
    // (paginar 2.000 eventos para ranquear por volume) e a do Polymarket em ~1s —
    // custo que o PRIMEIRO visitante pagaria inteiro. Depois disso o SWR sempre tem
    // algo para servir na hora e revalida em segundo plano. Falha em silêncio de
    // propósito: é otimização, e as rotas funcionam sem ela.
    setTimeout(() => {
      const porta = process.env.PORT ?? 3001;
      for (const rota of ["polymarket", "kalshi"]) {
        fetch(`http://127.0.0.1:${porta}/api/${rota}/markets`)
          .then(() => log.info(`   Catálogo ${rota} aquecido ✅`))
          .catch(() => { /* sem aquecimento: a 1ª visita paga o custo, como antes */ });
      }
    }, 3_000);

    // Reddit NÃO tem aquecimento próprio de propósito: quem fala com o Reddit é só
    // o coletor do Cérebro (de 2 em 2h). Buscar em paralelo era o que gerava 429 e
    // derrubava as DUAS coisas. Ver o cabeçalho de routes/reddit.ts.
  });

  // ── Cerebro auto-collection ────────────────────────────────────────────────
  // ⚠️ Só em produção (ou com JLB_TAREFAS=1). Todo servidor que subia com o
  // `.env` rodava estas tarefas na partida — inclusive os de desenvolvimento e
  // de teste, que usam as MESMAS chaves e o MESMO banco. Era isso que esgotava a
  // cota de IA do site e enchia o track record em horários impossíveis. Ver
  // lib/orcamentoIA.ts.
  if (process.env.SUPABASE_SERVICE_KEY && !tarefasAgendadasLigadas()) {
    log.info("   Tarefas agendadas DESLIGADAS fora da produção (JLB_TAREFAS=1 para ligar) — a cota de IA e o banco são os de produção.");
  }
  if (process.env.SUPABASE_SERVICE_KEY && tarefasAgendadasLigadas()) {
    agendarTarefa("cerebro-coleta", 30_000, () => runCerebroCollection());
    log.info("   Cerebro: coleta automática a cada 2h ✅");

    // Limpeza do Cérebro: descarta notícia velha demais para servir a alguém.
    // Sem isto o acervo crescia para sempre (~660 artigos/dia) e o plano gratuito
    // de 500MB do Supabase enchia em menos de dois meses. Roda 1x/dia; a régua e o
    // porquê estão em lib/cerebroLimpeza.ts.
    agendarTarefa("cerebro-limpeza", 5 * 60_000, () => limparArtigosAntigos({ aplicar: true }));
    log.info("   Cerebro: descarte de notícia antiga, 1×/dia ✅");

    // Os prazos de retenção que a Política de Privacidade promete (lib/retencao.ts).
    agendarTarefa("retencao-dados", 7 * 60_000, () => aplicarRetencao());
    log.info("   Retenção: apaga o que passou do prazo da Política, 1×/dia ✅");

    // Snapshots de mercado: primeira coleta 2min após o boot, depois 1× por dia
    agendarTarefa("snapshots", 2 * 60_000, () => runMarketSnapshots());
    log.info("   Snapshots: coleta diária de mercados ✅");

    // Scoring das previsões da IA + resolução de duelos: mesmos preços extremos
    agendarTarefa("ia-placar-e-duelos", 3 * 60_000, () => Promise.all([scoreAiForecasts(), resolveActiveDuels()]));
    log.info("   AI track record + duelos: scoring automático a cada 6h ✅");

    // Previsões DO USUÁRIO: antes só resolviam quando ele abria o Dashboard —
    // quem sumia nunca via o resultado nem tinha motivo pra voltar (laço morto).
    // Agora o servidor resolve pelo settlement oficial e avisa por push.
    agendarTarefa("previsoes-usuario", 5 * 60_000, () => resolveUserPredictions());
    log.info("   Previsões do usuário: resolução oficial + push de retorno, a cada 6h ✅");

    // Banca simulada: paga (ou zera) as apostas fictícias cujo mercado resolveu.
    // Pelo MESMO settlement oficial — sem desfecho da plataforma, a aposta fica
    // aberta. Sem este job a banca nunca fecharia conta, e é justamente a conta
    // fechando que ensina.
    agendarTarefa("banca-liquidacao", 6 * 60_000, () => resolvePaperBets());
    log.info("   Banca simulada: liquidação oficial das apostas, a cada 6h ✅");

    // Seed de previsões da IA: 4min após o boot, depois a cada 6h. Frequência
    // subiu de 24h→6h porque o seed agora é news-aware (lê o Cerebro): rodar
    // mais vezes mantém as previsões coladas às notícias recentes, em vez de
    // congeladas por um dia. Cota folgada: 18 mercados × 4/dia = 72 chamadas.
    agendarTarefa("ia-seed", 4 * 60_000, () => seedAiForecasts());
    log.info("   AI seed: previsões news-aware nos top mercados, a cada 6h ✅");

    // Resumo semanal por email: checa 1×/dia, RPC entrega só a quem está há 6+ dias sem receber
    agendarTarefa("resumo-semanal", 9 * 60_000, () => sendWeeklyDigests());
    log.info("   Resumo semanal: email aos inscritos (precisa RESEND_API_KEY) ✅");

    // Backfill de embeddings do Cerebro: 1×/dia, ~800 (deixa folga p/ as buscas
    // semânticas ao vivo no teto free de 1000/dia do Gemini). Auto-limita e para
    // sozinho quando todos os artigos têm vetor. Inerte sem GEMINI_API_KEY.
    agendarTarefa("embeddings-backfill", 6 * 60_000, () => runDailyEmbedBackfill());
    log.info("   Embeddings Cerebro: backfill diário (~800/dia, respeita a cota free) ✅");

    // Pré-tradução do catálogo: 10min após o boot, depois a cada 6h. A cadeia
    // de IA traduz muito melhor que o tradutor automático e leva ~10s por lote
    // de 20 — espera que o visitante não pode pagar com 0,1 CPU. Aqui ninguém
    // está esperando, e cada título é traduzido UMA vez na vida (DAD-05).
    agendarTarefa("traducao-catalogo", 10 * 60_000, () => traduzirCatalogo(`http://localhost:${process.env.PORT ?? 3001}`));
    log.info("   Tradução: catálogo pré-traduzido pela IA, a cada 6h ✅");

    // Notícias dos mercados (home): cruza o que o Cérebro coletou com o
    // catálogo e guarda a lista pronta. 12 min após o boot — depois do catálogo
    // aquecido —, depois a cada 2h, no ritmo da coleta.
    agendarTarefa("noticias-dos-mercados", 12 * 60_000, () => atualizarNoticiasDosMercados());
    log.info("   Notícias dos mercados: lista da home, a cada 2h ✅");

    // Modelos esportivos: 8min após o boot, depois 2×/dia. Prever cedo importa —
    // a previsão só vale se estiver gravada ANTES do jogo; e resolver 2×/dia
    // fecha as rodadas do fim de semana sem esperar um dia inteiro.
    agendarTarefa("esportes", 8 * 60_000, () => runSportsForecast());
    log.info("   Esportes: previsão dos próximos jogos + resolução, 2×/dia ✅");
  } else if (!process.env.SUPABASE_SERVICE_KEY) {
    log.warn("   Cerebro/Snapshots: SUPABASE_SERVICE_KEY ausente — coleta manual apenas.");
  }

  // Graceful shutdown so node --watch can restart without EADDRINUSE
  const shutdown = () => {
    wss.close();
    httpServer.close(() => process.exit(0));
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

startServer().catch((err) => log.error("[boot] Falha ao iniciar o servidor:", err));

// Keep the process alive through unhandled errors instead of crashing.
process.on("uncaughtException", (err) => {
  log.error("[process] uncaughtException — servidor continua:", err);
});
process.on("unhandledRejection", (reason) => {
  log.error("[process] unhandledRejection — servidor continua:", reason);
});
