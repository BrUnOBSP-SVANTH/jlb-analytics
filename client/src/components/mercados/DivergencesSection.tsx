/**
 * DivergencesSection — onde a JLB discorda do mercado (edges). Escreve o edge store
 * (publishEdges) que os cards leem. Extraido de pages/Apostas.tsx.
 */
import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Scale } from "lucide-react";
import AnimatedSection from "@/components/AnimatedSection";
import { publishEdges, type Divergence } from "@/components/mercados/edgeStore";
import { nomeDaPlataforma } from "@shared/plataforma";
import { traduzir, pareceEmPortugues } from "@/lib/traducao";
import { buscarJson } from "@/lib/api";

/**
 * NO CELULAR ELA NASCE RECOLHIDA (30/11/2026). Aberta, a caixa ocupava a
 * primeira tela inteira de 360px — título, parágrafo de explicação, a lista e
 * o aviso — e a pessoa que abriu "Mercados ao vivo" não via mercado nenhum
 * antes de rolar. A linha de título continua lá, com a contagem, a um toque.
 */
const nasceRecolhida = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(max-width: 639px)").matches ?? false);

export function DivergencesSection() {
  const [divs, setDivs] = useState<Divergence[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [collapsed, setCollapsed] = useState(nasceRecolhida);
  const [traducoes, setTraducoes] = useState<Record<string, string>>({});

  useEffect(() => {
    // `buscarJson` e não `fetch` cru: é a porta única para /api (CLAUDE.md).
    void buscarJson<{ divergences: Divergence[] }>("/api/ai/divergences")
      .then((d) => { if (d?.divergences) { setDivs(d.divergences); publishEdges(d.divergences); } })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Este bloco era a última lista do site inteiro ainda em inglês (medido em
  // 22/09, na captura da /mercados): os cards de baixo já vinham traduzidos e as
  // quatro linhas de divergência, não. `traduzir` junta estes pedidos aos dos
  // cards na MESMA requisição, então custa zero a mais.
  useEffect(() => {
    let vivo = true;
    for (const d of divs) {
      if (pareceEmPortugues(d.title)) continue;
      void traduzir(d.title).then((t) => {
        if (vivo && t) setTraducoes((atual) => ({ ...atual, [d.title]: t }));
      });
    }
    return () => { vivo = false; };
  }, [divs]);

  if (!loaded || divs.length === 0) return null;

  return (
    <AnimatedSection>
      <div className="mb-5 rounded-xl border border-gold/25 bg-gold/3 overflow-hidden">
        <button
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="w-full flex items-center gap-2 px-4 py-3 hover:bg-gold/5 transition-colors text-left"
        >
          <Scale className="w-4 h-4 text-gold shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-foreground">Onde a JLB discorda do mercado</span>
          <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-gold/15 border border-gold/30 text-gold">{divs.length}</span>
          <span className="ml-auto text-xs text-muted-foreground">{collapsed ? "mostrar" : "ocultar"}</span>
        </button>
        {!collapsed && (
          <div className="px-4 pb-4 space-y-2">
            {/* "Edge" e "fair value" saíram do texto (30/11/2026): é jargão de mesa
                de aposta, e quem chega não sabe o que é. A conta é a mesma. */}
            <p className="text-xs text-muted-foreground mb-1 max-w-prose leading-relaxed">
              Mercados em que a estimativa da nossa IA mais se afasta do preço atual. A diferença é a nossa estimativa
              menos o preço, em pontos percentuais. O preço é <strong>ao vivo</strong> e a estimativa é da data
              indicada: parte da diferença pode ser o mercado tendo se movido depois.
            </p>
            {divs.map((d) => {
              const slug = d.marketId.replace(/^(poly-|kalshi-)/, "");
              const href = d.source === "kalshi" ? `/mercados/kalshi-${slug}` : `/mercados/poly-${slug}`;
              return (
                <Link key={d.marketId} href={href}>
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-secondary/20 border border-border/15 hover:border-gold/30 transition-colors cursor-pointer">
                    <div className="flex-1 min-w-0">
                      {/* O português é o título; o original, a linha de baixo. */}
                      {/* Sem tradução, a linha É o original — e leva a marca de
                          texto da fonte, que a regra de número pt-BR não alcança. */}
                      <p className="text-sm font-medium text-foreground line-clamp-2" {...(traducoes[d.title] ? {} : { "data-fonte": "externa" })}>{traducoes[d.title] ?? d.title}</p>
                      {traducoes[d.title] && (
                        <p className="text-[11px] text-muted-foreground truncate" lang="en" data-fonte="externa">{d.title}</p>
                      )}
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Mercado <span className="font-mono text-foreground">{d.currentProb}%</span> ·
                        JLB <span className="font-mono text-gold">{d.aiFairValue}%</span>
                        {nomeDaPlataforma(d.source) && <span className="ml-1">({nomeDaPlataforma(d.source)})</span>}
                        {d.forecastAgeDays !== undefined && (
                          <span className="ml-1 text-muted-foreground">
                            · estimativa de {d.forecastAgeDays === 0 ? "hoje" : `${d.forecastAgeDays}d atrás`}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className={`text-center px-2.5 py-1 rounded-lg shrink-0 ${d.edge > 0 ? "bg-positive/10 text-positive" : "bg-negative/10 text-negative"}`}>
                      <p className="text-[11px]">diferença</p>
                      <p className="text-sm font-mono font-bold">{d.edge > 0 ? "+" : ""}{d.edge} pp</p>
                    </div>
                  </div>
                </Link>
              );
            })}
            <p className="text-xs text-muted-foreground pt-1 leading-relaxed max-w-prose">
              Diferença grande não quer dizer que a IA está certa — o mercado pode saber algo que o modelo não sabe. É um
              ponto de partida para estudar o caso, não uma dica.
            </p>
          </div>
        )}
      </div>
    </AnimatedSection>
  );
}
