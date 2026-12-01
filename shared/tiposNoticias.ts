/**
 * O formato da seção "Notícias dos mercados" — o mesmo tipo dos dois lados.
 *
 * Quem monta é a tarefa de fundo (server/lib/noticiasDosMercados.ts); quem
 * desenha é a home. Mora em `shared/` pelo mesmo motivo de tiposDestaques.ts:
 * os dois lados precisam concordar sobre o que cada campo quer dizer.
 */
export interface NoticiaDeMercado {
  /** Como a redação publicou. */
  titulo: string;
  /** Em português, quando a tradução guardada existe. Sem ela, a tela mostra o original. */
  tituloPt?: string;
  fonte: string;
  url: string;
  /** Data de publicação que o feed informou — às vezes só o dia. */
  publicadaEm?: string;
  /** Quando o Cérebro coletou (hora exata). É o "há X" da tela. */
  coletadaEm?: string;
  /** O mercado do catálogo a que a régua de relevância ligou a notícia. */
  mercado: { id: string; titulo: string; tituloPt?: string };
}

export interface NoticiasDosMercados {
  itens: NoticiaDeMercado[];
  /** De quando é a lista. `null` quando não há lista válida guardada. */
  atualizadoEm: string | null;
}
