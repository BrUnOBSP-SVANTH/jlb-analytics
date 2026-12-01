/**
 * Quando cada tarefa agendada rodou pela última vez — no BANCO, não na memória.
 *
 * POR QUE EXISTE (Auditoria 21/09, INF-03). Os crons são `setTimeout` a partir
 * do BOOT, e o boot acontece muito mais do que parece: cada deploy, e cada vez
 * que o plano grátis do Render deixa o serviço dormir e acordar. Resultado
 * medido: a coleta do Cérebro disparava 30 s depois de CADA subida (levando 429
 * do Reddit), o seed da IA rodava a cada partida e a previsão esportiva também.
 *
 * Um contador em memória não resolveria: ele nasce vazio junto com o processo,
 * que é precisamente o problema. É a mesma lição de `lib/orcamentoIA.ts`, onde
 * o gasto do dia teve que ir para o banco pelo mesmo motivo.
 *
 * ⚠️ FALHA ABERTA, de propósito. Se o banco não responder, `deveRodar` devolve
 * `true` e a tarefa roda. O contrário — não conseguir ler e por isso não rodar
 * — deixaria o site sem coleta, sem síntese e sem previsão por causa de uma
 * consulta que falhou, e ninguém perceberia: o sintoma seria a ausência de
 * dado novo, que é justamente o que o alarme de frescor demora a mostrar. Pular
 * por engano custa uma rodada; parar de rodar custa o produto.
 */
import { SUPABASE_URL, SUPABASE_KEY, supaWriteHeaders } from "./supabaseRest.ts";
import { log } from "./log.ts";

export interface ExecucaoDeTarefa {
  nome: string;
  ultimaExecucao: string | null;
  resultado: string | null;
  detalhe: string | null;
}

/**
 * 🔴 FOLGA DE 10% — SEM ELA, TODA TAREFA RODAVA NA METADE DA FREQUÊNCIA.
 *
 * Achado em 30/11/2026, depois de dois meses sem ninguém olhar. A execução é
 * gravada quando a tarefa TERMINA, e o `setInterval` que a chama de novo conta
 * a partir de quando ela COMEÇOU. Na volta seguinte o tempo decorrido é sempre
 * o intervalo MENOS a duração da tarefa (a coleta de preços leva ~2 min): "ainda
 * não deu 24 h", pula — e só roda na volta depois. Diário virou a cada 2 dias,
 * 2 h virou 4 h. Medido no banco: os registros de preço caíram de 56 mil para
 * ~27 mil por quinzena exatamente quando esta trava entrou (24/09), e o rodapé
 * chegou a dizer "histórico de preços gravado há 41h".
 *
 * Com a folga, a volta seguinte do relógio sempre conta. O que a trava existe
 * para impedir continua impedido: um deploy no meio do intervalo (bem antes dos
 * 95%) não redispara nada.
 *
 * (01/12/2026) Desceu de 10% para 5%. Com a execução gravada pelo COMEÇO e as
 * tarefas conferidas a cada 15 minutos (server/index.ts, `agendarTarefa`), a
 * folga só precisa cobrir o atraso da leitura no banco. Com 10%, a previsão da
 * IA de 6 em 6 horas passaria a rodar a cada ~5h30 e gastaria cota a mais.
 */
export const FOLGA_DO_INTERVALO = 0.05;

/**
 * Já passou tempo suficiente desde a última vez?
 *
 * Função pura, para a regra ficar testável sem banco: é ela que decide se um
 * deploy no meio do intervalo dispara a tarefa de novo ou não.
 */
export function passouODoIntervalo(
  ultimaExecucao: string | null | undefined,
  intervaloMs: number,
  agora = Date.now(),
): boolean {
  if (!ultimaExecucao) return true;                    // nunca rodou
  const quando = new Date(ultimaExecucao).getTime();
  if (!Number.isFinite(quando)) return true;           // data ilegível: melhor rodar
  return agora - quando >= intervaloMs * (1 - FOLGA_DO_INTERVALO);
}

async function lerUltima(nome: string): Promise<string | null | undefined> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return undefined;
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/tarefas_execucao?nome=eq.${encodeURIComponent(nome)}&select=ultima_execucao&limit=1`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, signal: AbortSignal.timeout(8_000) },
    );
    if (!r.ok) return undefined;
    const linhas = await r.json() as Array<{ ultima_execucao: string }>;
    return linhas[0]?.ultima_execucao ?? null;
  } catch { return undefined; }
}

/**
 * Registra a execução. Falha aqui nunca derruba a tarefa.
 *
 * `quando` é a hora em que a tarefa COMEÇOU (ver `rodarSeVencida`): é dela que
 * o relógio do `setInterval` conta, e é com ela que a próxima volta compara.
 */
export async function registrarExecucao(nome: string, resultado: "ok" | "erro", detalhe?: string, quando = new Date()): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/tarefas_execucao?on_conflict=nome`, {
      method: "POST",
      headers: supaWriteHeaders(),
      body: JSON.stringify([{ nome, ultima_execucao: quando.toISOString(), resultado, detalhe: detalhe?.slice(0, 300) ?? null }]),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (e) {
    log.warn("tarefas", `não consegui registrar a execução de ${nome}: ${String(e)}`);
  }
}

/**
 * Roda a tarefa se ela não rodou dentro do intervalo. Devolve se rodou.
 *
 * É este invólucro que faz um deploy no meio do intervalo NÃO disparar tudo de
 * novo — e é ele que grava a última execução, para o `/api/health/data` poder
 * dizer se alguma parou.
 */
/**
 * Tarefas rodando AGORA neste processo, com a hora em que começaram. Gravar o
 * início (abaixo) faz a volta seguinte sempre rodar — e, se uma tarefa demorar
 * mais que o normal, sem esta trava duas cópias dela correriam juntas.
 *
 * ⚠️ A trava VENCE depois de um intervalo inteiro. Uma tarefa que trava para
 * sempre (um fetch sem prazo, por exemplo) não pode segurar todas as próximas
 * até o servidor reiniciar — seria a mesma parada silenciosa que este arquivo
 * existe para impedir, só que mais difícil de ver.
 */
const emAndamento = new Map<string, number>();

export async function rodarSeVencida(
  nome: string,
  intervaloMs: number,
  tarefa: () => Promise<unknown>,
): Promise<boolean> {
  const desde = emAndamento.get(nome);
  if (desde !== undefined) {
    if (Date.now() - desde < intervaloMs) {
      log.info(`[tarefa] ${nome}: pulou — a execução anterior ainda não terminou`);
      return false;
    }
    log.warn("tarefas", `${nome}: a execução anterior passou de um intervalo inteiro sem terminar — rodando de novo`);
  }
  const ultima = await lerUltima(nome);
  if (ultima !== undefined && !passouODoIntervalo(ultima, intervaloMs)) {
    log.info(`[tarefa] ${nome}: pulou — rodou em ${ultima}`);
    return false;
  }
  // 🔴 A hora gravada é a do COMEÇO (30/11/2026). Gravando o fim, a coleta do
  // Cérebro — que leva ~19 min — deixava a volta seguinte do relógio com "1h40
  // de 2h" e pulava, mesmo com a folga de 10% (12 min). Começo contra começo,
  // a diferença é só o tempo de ler o banco, e a folga cobre qualquer duração.
  const comeco = new Date();
  emAndamento.set(nome, comeco.getTime());
  try {
    await tarefa();
    await registrarExecucao(nome, "ok", undefined, comeco);
    return true;
  } catch (e) {
    // A execução é registrada mesmo no erro: sem isso, uma tarefa que falha
    // seria tentada a cada boot, que é o laço que este achado veio cortar.
    await registrarExecucao(nome, "erro", String(e instanceof Error ? e.message : e), comeco);
    log.error(`[tarefa] ${nome} falhou:`, e);
    return true;
  } finally {
    // Só solta a trava se ainda for desta execução: se uma travada venceu e outra
    // começou por cima, a que terminar primeiro não pode liberar a da outra.
    if (emAndamento.get(nome) === comeco.getTime()) emAndamento.delete(nome);
  }
}

/** O que o `/api/health/data` mostra: a última execução de cada tarefa. */
export async function execucoesDasTarefas(): Promise<ExecucaoDeTarefa[]> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return [];
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/tarefas_execucao?select=*&order=nome`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) return [];
    const linhas = await r.json() as Array<{ nome: string; ultima_execucao: string; resultado: string | null; detalhe: string | null }>;
    return linhas.map((l) => ({
      nome: l.nome, ultimaExecucao: l.ultima_execucao, resultado: l.resultado, detalhe: l.detalhe,
    }));
  } catch { return []; }
}

/**
 * Está atrasada? Régua com folga de 50% sobre o intervalo.
 *
 * Uma tarefa de 6 em 6 horas que rodou há 6h01 não está com problema — o plano
 * grátis dorme, o relógio escorrega. Só vira alarme depois de 9h. Alarme que
 * dispara à toa ensina a ignorar alarme.
 */
export function estaAtrasada(ultimaExecucao: string | null, intervaloMs: number, agora = Date.now()): boolean {
  if (!ultimaExecucao) return false;      // nunca rodou não é atraso: é tarefa nova
  const quando = new Date(ultimaExecucao).getTime();
  if (!Number.isFinite(quando)) return false;
  return agora - quando > intervaloMs * 1.5;
}
