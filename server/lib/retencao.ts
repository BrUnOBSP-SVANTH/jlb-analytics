/**
 * Retenção — apaga o que a Política de Privacidade promete apagar.
 *
 * O QUE ACONTECIA (30/11/2026). A Política, desde a versão 1.1 (24/09/2026),
 * dizia "Avaliações do chat (👍/👎): até 12 meses" e "Analytics: até 24 meses".
 * Nenhuma rotina do servidor apagava coisa alguma: as duas tabelas só cresciam.
 * Prazo escrito e não executado é a pior forma de letra miúda — a pessoa confia
 * num limite que não existe.
 *
 * Os prazos moram AQUI, e a página de privacidade os lê daqui (`PRAZOS`): texto e
 * rotina não podem divergir de novo sem um teste reprovar.
 *
 * Fora daqui, de propósito:
 *  · conta, previsões, banca e progresso — somem na exclusão da conta, em
 *    cascata (routes/conta.ts), e não têm prazo enquanto a conta existe;
 *  · inscrições de alerta — saem quando o navegador revoga (lib/push.ts, 404/410);
 *  · lista de espera — sai a pedido, e o uso dela é um só (avisar o preço).
 */
import { SUPABASE_URL, SUPABASE_KEY, supaWriteHeaders } from "./supabaseRest.ts";
import { log } from "./log.ts";

export interface PrazoDeRetencao {
  tabela: string;
  /** Coluna de data que decide a idade da linha. */
  coluna: string;
  meses: number;
  /** Como a Política descreve o dado — é o que a página mostra. */
  descricao: string;
}

export const PRAZOS: readonly PrazoDeRetencao[] = [
  { tabela: "chat_feedback",    coluna: "created_at", meses: 12, descricao: "Avaliações 👍/👎 do chat, com a pergunta e a resposta avaliadas" },
  { tabela: "analytics_events", coluna: "created_at", meses: 24, descricao: "Medição de uso (eventos com identificador aleatório)" },
];

/** A data antes da qual a linha já passou do prazo. Pura, para o teste. */
export function limiteDoPrazo(meses: number, agora = new Date()): Date {
  const d = new Date(agora.getTime());
  d.setUTCMonth(d.getUTCMonth() - meses);
  return d;
}

/**
 * Apaga, tabela por tabela, o que passou do prazo. Falha numa tabela não impede
 * a outra: cada prazo é uma promessa separada.
 */
export async function aplicarRetencao(agora = new Date()): Promise<Record<string, number | null>> {
  const resultado: Record<string, number | null> = {};
  if (!SUPABASE_URL || !SUPABASE_KEY) return resultado;

  for (const p of PRAZOS) {
    const limite = limiteDoPrazo(p.meses, agora).toISOString();
    try {
      const r = await fetch(
        `${SUPABASE_URL}/rest/v1/${p.tabela}?${p.coluna}=lt.${encodeURIComponent(limite)}`,
        {
          method: "DELETE",
          headers: { ...supaWriteHeaders(), Prefer: "return=minimal,count=exact" },
          signal: AbortSignal.timeout(20_000),
        },
      );
      if (!r.ok) {
        log.warn("retencao", `${p.tabela}: HTTP ${r.status} ao apagar o que passou de ${p.meses} meses`);
        resultado[p.tabela] = null;
        continue;
      }
      // "0-0/7" → 7 linhas apagadas. Sem cabeçalho, sabemos só que deu certo.
      const total = Number((r.headers.get("content-range") ?? "").split("/")[1]);
      resultado[p.tabela] = Number.isFinite(total) ? total : 0;
      if (resultado[p.tabela]) log.info("retencao", `${p.tabela}: ${resultado[p.tabela]} linhas passaram de ${p.meses} meses e foram apagadas`);
    } catch (e) {
      log.warn("retencao", `${p.tabela}: ${String(e)}`);
      resultado[p.tabela] = null;
    }
  }
  return resultado;
}
