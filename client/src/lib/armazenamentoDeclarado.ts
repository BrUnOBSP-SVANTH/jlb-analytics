/**
 * Tudo o que o site guarda no aparelho de quem visita — a lista que a Política
 * de Cookies mostra.
 *
 * POR QUE ESTA LISTA EXISTE (30/11/2026). A Política citava três chaves; o
 * código gravava vinte e uma. Ninguém escondeu nada — cada recurso novo (filtro,
 * tour, alerta, histórico do chat) criou a sua chave e a política ficou para
 * trás. O Guia de Cookies da ANPD pede, para cada item, o nome, a finalidade, a
 * duração e quem o define; sem a lista, a escolha que o aviso oferece é sobre
 * algo que a pessoa não consegue ver.
 *
 * `armazenamentoDeclarado.test.ts` varre o código e reprova chave gravada que
 * não esteja aqui — é o que impede a lista de envelhecer de novo.
 *
 * Nenhum item é cookie no sentido técnico: o site não grava `document.cookie`.
 * Tudo fica no armazenamento local do navegador, e a regra é a mesma.
 */

export type Categoria = "essencial" | "preferencia" | "medicao";

export interface ItemArmazenado {
  /** Nome exato no navegador; `*` marca a parte que varia. */
  nome: string;
  onde: "localStorage" | "sessionStorage" | "Cache do navegador";
  categoria: Categoria;
  paraQue: string;
  duracao: string;
}

export const ROTULO_DA_CATEGORIA: Record<Categoria, string> = {
  essencial: "Essencial",
  preferencia: "Preferência sua",
  medicao: "Medição (opcional)",
};

export const ARMAZENAMENTO: readonly ItemArmazenado[] = [
  // ── Essencial: sem isto o site não funciona, ou deixa de cumprir uma escolha sua.
  { nome: "sb-*-auth-token", onde: "localStorage", categoria: "essencial",
    paraQue: "Mantém você conectado à sua conta (gravado pelo Supabase, nosso serviço de login).",
    duracao: "Até você sair da conta." },
  { nome: "jlb_consentimento_v1", onde: "localStorage", categoria: "essencial",
    paraQue: "Lembra a sua escolha sobre a medição de uso — é o que impede o aviso de voltar a cada página.",
    duracao: "Até você mudar a escolha ou limpar os dados do site." },
  { nome: "jlb_consentimento_em", onde: "localStorage", categoria: "essencial",
    paraQue: "A data da sua escolha sobre a medição.",
    duracao: "Junto com a escolha." },
  { nome: "jlb_aceite_pendente", onde: "localStorage", categoria: "essencial",
    paraQue: "Guarda o aceite dos Termos entre o cadastro e a confirmação do e-mail.",
    duracao: "Apagado assim que o aceite é gravado na sua conta." },
  { nome: "jlb_destino_pos_login", onde: "sessionStorage", categoria: "essencial",
    paraQue: "Leva você de volta à página em que estava depois de entrar.",
    duracao: "Até fechar a aba." },
  { nome: "jlb_recarga_versao", onde: "sessionStorage", categoria: "essencial",
    paraQue: "Evita recarregar a página mais de uma vez quando sai uma versão nova do site.",
    duracao: "Até fechar a aba." },
  { nome: "jlb-v2", onde: "Cache do navegador", categoria: "essencial",
    paraQue: "Cópia dos arquivos do site, para ele abrir rápido e funcionar com internet ruim.",
    duracao: "Trocada a cada nova versão do site." },

  // ── Preferências e o que você criou: só existem porque você usou o recurso, e
  //    ficam no aparelho (as previsões e o progresso também vão para a sua conta,
  //    se você estiver conectado).
  { nome: "jlb-theme", onde: "localStorage", categoria: "preferencia",
    paraQue: "Tema claro ou escuro.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_mercados_*", onde: "localStorage", categoria: "preferencia",
    paraQue: "Filtros, ordem e modo de visualização da página de mercados.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_watchlist_v1", onde: "localStorage", categoria: "preferencia",
    paraQue: "Os mercados que você escolheu seguir.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_predictions_v1", onde: "localStorage", categoria: "preferencia",
    paraQue: "As previsões que você registrou.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_calibration_history_v1", onde: "localStorage", categoria: "preferencia",
    paraQue: "A sua série de calibração, para o gráfico aparecer mesmo sem conta.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_progress_v1", onde: "localStorage", categoria: "preferencia",
    paraQue: "Seu progresso na trilha e seus pontos.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_chat_history_v1", onde: "localStorage", categoria: "preferencia",
    paraQue: "A conversa com o Analista, para não sumir ao trocar de página. Não vai para o nosso servidor.",
    duracao: "Até você limpar a conversa ou os dados do site." },
  { nome: "jlb_alert_history_v2", onde: "localStorage", categoria: "preferencia",
    paraQue: "Os alertas de mercado que você recebeu.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_alert_last_read", onde: "localStorage", categoria: "preferencia",
    paraQue: "Até qual alerta você já leu.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_push_enabled", onde: "localStorage", categoria: "preferencia",
    paraQue: "Se você ligou os alertas no navegador.", duracao: "Até desligar os alertas." },
  { nome: "jlb_onboarding_v3", onde: "localStorage", categoria: "preferencia",
    paraQue: "Se o tour de boas-vindas já foi visto.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_faixa_boas_vindas", onde: "localStorage", categoria: "preferencia",
    paraQue: "Se você fechou a faixa de boas-vindas da página inicial.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_pwa_dispensado", onde: "localStorage", categoria: "preferencia",
    paraQue: "Se você dispensou o convite para instalar o site como aplicativo.", duracao: "Até limpar os dados do site." },
  { nome: "jlb_briefing_session", onde: "sessionStorage", categoria: "preferencia",
    paraQue: "O briefing do dia já carregado, para não baixar de novo na mesma visita.", duracao: "Até fechar a aba." },

  // ── Medição: só com a sua permissão. Recusar apaga o identificador.
  { nome: "jlb_anon_id", onde: "localStorage", categoria: "medicao",
    paraQue: "Um número sorteado, sem nome, e-mail ou IP, para contar quantas pessoas distintas usaram cada tela.",
    duracao: "Até você recusar a medição (é apagado na hora) ou limpar os dados do site." },
  { nome: "jlb_origem_registrada", onde: "sessionStorage", categoria: "medicao",
    paraQue: "Marca que a origem da visita (Google, WhatsApp…) já foi contada nesta aba.",
    duracao: "Até fechar a aba." },
];
