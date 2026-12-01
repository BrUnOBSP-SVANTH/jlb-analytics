/**
 * Consentimento de armazenamento — e ele MEXE de verdade no que o site faz.
 *
 * A REGRA QUE ORIENTOU ISTO. Um aviso de cookies que não muda comportamento é
 * teatro, e teatro é pior que nada: dá ao usuário a impressão de escolha e ao
 * site a impressão de conformidade, sem nenhuma das duas. Aqui recusar DESLIGA a
 * telemetria e APAGA o identificador que já existia — ver `track()` em
 * lib/analytics.ts, que consulta este módulo antes de enviar qualquer coisa.
 *
 * O QUE MUDOU EM 30/11/2026. Até aqui, para mudar de ideia era preciso limpar os
 * dados do site no navegador — e o Guia de Cookies da ANPD pede que revogar seja
 * tão fácil quanto consentir. A Defensoria de SP levou à ANPD, em julho de 2026,
 * justamente um caso de "desativação apenas pelo navegador". Agora a escolha é
 * reaberta de qualquer página (rodapé → "Preferências de cookies"), e a data da
 * escolha fica guardada junto com ela.
 *
 * O que o site guarda, item por item, está em lib/armazenamentoDeclarado.ts — é
 * a mesma lista que a Política mostra. O que NÃO existe aqui, e vale dizer:
 * nenhum cookie de publicidade, nenhum rastreador de terceiro, nenhum pixel de
 * rede social, nenhuma revenda de dado.
 */

const CHAVE = "jlb_consentimento_v1";

/** Quando a escolha foi feita. Ausente em quem escolheu antes de 30/11/2026. */
const CHAVE_DATA = "jlb_consentimento_em";

export type Consentimento = "completo" | "essencial";

/** O identificador de medição, apagado quando a pessoa recusa. */
const CHAVE_ANON = "jlb_anon_id";

/**
 * O que a pessoa viu ao escolher. Vai junto no registro do aceite (evento
 * `consentimento`): guardar "aceitou" sem guardar O QUÊ não prova nada depois
 * que o texto muda — a mesma regra do aceite dos Termos.
 */
export const VERSAO_DO_AVISO = "2026-11-30";

/** Pedido para abrir a central de preferências, de qualquer lugar do site. */
export const EVENTO_PREFERENCIAS = "jlb:preferencias-cookies";

/** A escolha já foi feita? Enquanto não, o aviso aparece. */
export function jaEscolheu(): boolean {
  try { return localStorage.getItem(CHAVE) !== null; } catch { return true; }
}

/**
 * A escolha atual. O padrão de quem ainda não escolheu é `essencial`: até haver
 * consentimento, não medimos. O contrário — medir e parar depois — já teria
 * coletado o dado que a pessoa vai recusar em seguida.
 */
export function consentimento(): Consentimento {
  try {
    return localStorage.getItem(CHAVE) === "completo" ? "completo" : "essencial";
  } catch {
    return "essencial";
  }
}

/** A medição está autorizada agora? É o que `track()` pergunta. */
export function podeMedir(): boolean {
  return consentimento() === "completo";
}

/** Quando a escolha atual foi feita — `null` se foi antes de guardarmos a data. */
export function dataDaEscolha(): Date | null {
  try {
    const iso = localStorage.getItem(CHAVE_DATA);
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Registra a escolha. Ao recusar, APAGA o identificador que já tinha sido criado
 * — recusar tem que desfazer, não só impedir daqui para a frente.
 */
export function definirConsentimento(escolha: Consentimento): void {
  try {
    localStorage.setItem(CHAVE, escolha);
    localStorage.setItem(CHAVE_DATA, new Date().toISOString());
    if (escolha === "essencial") localStorage.removeItem(CHAVE_ANON);
  } catch { /* navegador sem storage: nada a guardar, nada a apagar */ }
  // Avisa quem estiver na tela agora (o aviso some, a medição religa/desliga)
  // sem exigir recarregar a página.
  try { window.dispatchEvent(new CustomEvent("jlb:consentimento", { detail: escolha })); } catch { /* SSR */ }
}

/** Abre a central de preferências (o rodapé, a política e o aviso chamam isto). */
export function abrirPreferenciasDeCookies(): void {
  try { window.dispatchEvent(new CustomEvent(EVENTO_PREFERENCIAS)); } catch { /* SSR */ }
}
