import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * O relógio de verdade: `rodarSeVencida` chamado como o `setInterval` chama,
 * com o banco simulado. É aqui que o defeito de 30/11/2026 aparece — a função
 * pura `passouODoIntervalo` estava certa, o que estava errado era QUAL hora o
 * invólucro gravava.
 */
const T0 = new Date("2026-12-01T02:49:00Z").getTime();
const DUAS_HORAS = 2 * 3600_000;
const DEZENOVE_MIN = 19 * 60_000;

let gravado: string | null = null;

async function carregar() {
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", "https://teste.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_KEY", "chave-de-teste");
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    if (init?.method === "POST") {
      gravado = (JSON.parse(init.body ?? "[]") as Array<{ ultima_execucao: string }>)[0]?.ultima_execucao ?? null;
      return new Response(null, { status: 201 });
    }
    void url;
    return new Response(JSON.stringify(gravado ? [{ ultima_execucao: gravado }] : []), { status: 200 });
  }));
  return import("./tarefas.ts");
}

beforeEach(() => { gravado = null; vi.useFakeTimers({ now: T0, toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("rodarSeVencida — a volta seguinte do relógio sempre roda", () => {
  it("🔴 coleta de 19 min num intervalo de 2 h: grava o COMEÇO e roda de novo 2 h depois", async () => {
    const { rodarSeVencida } = await carregar();
    const coleta = async () => { vi.setSystemTime(T0 + DEZENOVE_MIN); };

    expect(await rodarSeVencida("cerebro-coleta", DUAS_HORAS, coleta)).toBe(true);
    expect(gravado).toBe(new Date(T0).toISOString());          // o começo, não o fim

    vi.setSystemTime(T0 + DUAS_HORAS);                          // a próxima volta do setInterval
    expect(await rodarSeVencida("cerebro-coleta", DUAS_HORAS, coleta)).toBe(true);
  });

  it("um deploy no meio do intervalo continua sem redisparar", async () => {
    const { rodarSeVencida } = await carregar();
    await rodarSeVencida("snapshots", 24 * 3600_000, async () => {});
    vi.setSystemTime(T0 + 3 * 3600_000);                        // reinício 3 h depois
    expect(await rodarSeVencida("snapshots", 24 * 3600_000, async () => {})).toBe(false);
  });

  it("duas voltas ao mesmo tempo no mesmo processo: a segunda espera a primeira acabar", async () => {
    const { rodarSeVencida } = await carregar();
    let terminar!: () => void;
    let comecou = false;
    const longa = () => new Promise<void>((ok) => { comecou = true; terminar = ok; });
    const primeira = rodarSeVencida("embeddings-backfill", DUAS_HORAS, longa);
    // Só o Date é falso: um setTimeout de verdade deixa a primeira chegar à tarefa.
    while (!comecou) await new Promise((ok) => setTimeout(ok, 0));
    expect(await rodarSeVencida("embeddings-backfill", DUAS_HORAS, async () => {})).toBe(false);
    terminar();
    expect(await primeira).toBe(true);
  });

  it("uma tarefa travada para sempre não segura as próximas: a trava vence em um intervalo", async () => {
    const { rodarSeVencida } = await carregar();
    let comecou = false;
    void rodarSeVencida("cerebro-coleta", DUAS_HORAS, () => new Promise<void>(() => { comecou = true; }));
    while (!comecou) await new Promise((ok) => setTimeout(ok, 0));
    vi.setSystemTime(T0 + DUAS_HORAS + 60_000);                // passou um intervalo inteiro
    expect(await rodarSeVencida("cerebro-coleta", DUAS_HORAS, async () => {})).toBe(true);
  });
});
