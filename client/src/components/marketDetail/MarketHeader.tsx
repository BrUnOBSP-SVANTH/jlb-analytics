/**
 * MarketHeader — cabeçalho da tela de detalhe (fonte, categoria, link externo,
 * título e nota de boas-vindas). Extraído de pages/MarketDetail.tsx. Só lê `market`.
 *
 * (30/11/2026) O título era o original em inglês ("Democratic Presidential
 * Nominee 2028"), em 32px dourado, numa tela feita para o público brasileiro —
 * e a categoria vinha em CAIXA ALTA e em inglês ("UNITED STATES"). Agora o
 * título é a tradução, com o original logo abaixo (é ele que vale na
 * liquidação), e a categoria passa pela mesma tradução.
 */
import { useEffect, useState } from "react";
import AnimatedSection from "@/components/AnimatedSection";
import { ExternalLink } from "lucide-react";
import { type MarketBasic } from "@/components/marketDetail/types";
import { linkExternoPermitido, nomeDaPlataforma, verNaPlataforma } from "@shared/plataforma";
import { traduzir, pareceEmPortugues } from "@/lib/traducao";

export function MarketHeader({ market }: { market: MarketBasic }) {
  // Plataforma de aposta não vira link (MP 1.394/2026) — ver shared/plataforma.ts.
  const link = linkExternoPermitido(market.externalUrl);

  const [titulo, setTitulo] = useState<string | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    if (market.title && !pareceEmPortugues(market.title)) void traduzir(market.title).then((t) => { if (vivo) setTitulo(t); });
    if (market.category && !pareceEmPortugues(market.category)) void traduzir(market.category).then((t) => { if (vivo) setCategoria(t); });
    return () => { vivo = false; };
  }, [market.title, market.category]);
  const traduzido = Boolean(titulo && titulo !== market.title);

  return (
    <AnimatedSection delay={0.05}>
      <div className="glass-card rounded-xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
            {nomeDaPlataforma(market.source) ?? market.source}
          </span>
          {market.category && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-secondary/30 text-muted-foreground border border-border/20">
              {categoria ?? market.category}
            </span>
          )}
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              {verNaPlataforma(market.source)}
            </a>
          ) : (
            <span className="ml-auto text-xs text-muted-foreground">Fonte: {nomeDaPlataforma(market.source) ?? "plataforma externa"}</span>
          )}
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--titulo)] leading-snug text-balance">
          {traduzido ? titulo : market.title}
        </h1>
        {traduzido && (
          <p className="text-sm text-muted-foreground leading-snug" lang="en" data-fonte="externa">
            Original: {market.title}
          </p>
        )}
        {/* No celular esta apresentação some: ela empurrava o preço — o motivo de
            a pessoa estar na tela — para a segunda dobra. */}
        <p className="hidden sm:block text-xs text-muted-foreground leading-relaxed max-w-prose">
          Esta tela reúne tudo sobre este mercado — o preço atual, o histórico, o consenso das fontes e as ferramentas
          para você pensar com lógica, não no achismo. Abaixo, cada seção explica o que mostra e como usar.
        </p>
      </div>
    </AnimatedSection>
  );
}
