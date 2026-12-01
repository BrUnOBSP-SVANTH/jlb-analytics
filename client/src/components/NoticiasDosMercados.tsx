/**
 * "Notícias dos mercados" — o que o Cérebro coletou e a régua ligou a um mercado.
 *
 * Existe porque o fundador voltou de dois meses fora achando o site parado
 * (30/11/2026): ~80 mil notícias tinham entrado e nenhuma aparecia como notícia,
 * só como etiqueta em inglês dentro da página de cada mercado.
 *
 * A lista chega pronta do servidor (lib/noticiasDosMercados.ts), com a data de
 * quando foi montada — aqui só se desenha, e se a lista não vem, a seção diz.
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { buscarJson } from "@/lib/api";
import { haQuantoTempo } from "@shared/formato";
import type { NoticiasDosMercados as Lista } from "@shared/tiposNoticias";

export default function NoticiasDosMercados() {
  const [lista, setLista] = useState<Lista | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let vivo = true;
    buscarJson<Lista>("/api/mercados/noticias")
      .then((l) => { if (vivo) setLista(l); })
      .catch(() => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, []);

  return (
    <section className="py-10 px-4 border-b border-border/20" aria-labelledby="titulo-noticias-dos-mercados">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-1">
          <h2 id="titulo-noticias-dos-mercados" className="text-xl font-display font-semibold text-[var(--titulo)]">
            Notícias dos mercados
          </h2>
          {lista?.atualizadoEm && (
            <span className="text-xs text-muted-foreground">lista montada {haQuantoTempo(lista.atualizadoEm)}</span>
          )}
        </div>
        <p className="text-sm text-muted-foreground mb-5 max-w-prose">
          O que o nosso Cérebro coletou nas últimas 48 horas e ligou a um mercado que acompanhamos.
        </p>

        {falhou ? (
          <p className="text-sm text-muted-foreground">Não foi possível carregar as notícias agora.</p>
        ) : !lista ? (
          // Altura parecida com a da lista, para a página não pular quando ela chega.
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="py-3 border-b border-border/20 space-y-2 animate-pulse">
                <div className="h-3 bg-secondary/40 rounded w-5/6" />
                <div className="h-2.5 bg-secondary/30 rounded w-1/3" />
                <div className="h-2.5 bg-secondary/30 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : lista.itens.length === 0 ? (
          // Sem lista guardada NÃO quer dizer "não houve notícia": é o servidor
          // recém-publicado (a lista sai 12 min depois) ou a montagem falhando
          // há mais de 6 h. A frase diz só o que se sabe.
          <p className="text-sm text-muted-foreground">
            A lista de notícias não está disponível agora. Ela é montada de novo a cada 2 horas.
          </p>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
            {lista.itens.map((n) => (
              <li key={n.url} className="py-3 border-b border-border/20 min-w-0">
                {/* Sem tradução guardada, o original aparece marcado como inglês
                    — para o leitor de tela e para a varredura, que cobra número
                    no formato brasileiro só do texto que é nosso. */}
                <a
                  href={n.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-foreground leading-snug hover:text-primary hover:underline"
                  {...(n.tituloPt ? {} : { lang: "en", "data-fonte": "externa" })}
                >
                  {n.tituloPt ?? n.titulo}
                </a>
                <p className="text-xs text-muted-foreground mt-1">
                  {n.fonte}
                  {n.coletadaEm && <> · {haQuantoTempo(n.coletadaEm)}</>}
                </p>
                <Link
                  href={`/mercados/poly-${n.mercado.id}`}
                  className="mt-1 block text-xs text-primary hover:underline truncate"
                  {...(n.mercado.tituloPt ? {} : { lang: "en", "data-fonte": "externa" })}
                >
                  Mercado: {n.mercado.tituloPt ?? n.mercado.titulo}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
