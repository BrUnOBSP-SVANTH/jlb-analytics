/**
 * Sobre — JLB Analytics
 * Missão, produto, mercado e roadmap — orientado ao investidor.
 */
import PageHeader from "@/components/PageHeader";
import { haQuantoTempo, magnitude } from "@shared/formato";
import AnimatedSection from "@/components/AnimatedSection";
import { useSEO } from "@/hooks/useSEO";
import { Link } from "wouter";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import {
  Target, GraduationCap, BarChart3, Brain, GitMerge,
  Calculator, Activity, ArrowRight, DollarSign, Users,
  Map,
} from "lucide-react";

const OFFERINGS = [
  { icon: GraduationCap, title: "5 Níveis de Educação",        desc: "Progressão estruturada: Fundamentos → Dados → Modelos → Vieses → Análise Integrada. Cada nível com calculadoras interativas." },
  { icon: BarChart3,     title: "Modelos Quantitativos",        desc: "Poisson + Dixon-Coles, Elo, GARCH, Regra de Taylor, ENSO. Cada modelo com premissas e limites documentados — implementados em TypeScript." },
  { icon: Calculator,    title: "Calculadoras EV, Kelly, Brier", desc: "Ferramentas interativas para Valor Esperado, Overround, Brier Score e Kelly — os fundamentos que quase ninguém calcula antes de decidir." },
  { icon: Activity,      title: "Simuladores Monte Carlo",      desc: "Lei dos Grandes Números, Kelly Criterion e calibração interativa. Simulações de até 1.000 rodadas com visualização em tempo real." },
  { icon: Brain,         title: "IA Adaptativa por Domínio",    desc: "Previsão Guiada detecta o nível do usuário (leigo / intermediário / avançado) e aplica o modelo econométrico correto para cada pergunta." },
  { icon: GitMerge,      title: "Cérebro — Base Proprietária",  desc: "Base de conhecimento curada: coleta notícias por RSS e gera sínteses por IA — o motor de contexto que alimenta todas as análises. (Contagem real na seção de métricas.)" },
];

const PRINCIPLES = [
  { title: "EV antes de tudo",        desc: "Qualquer posição que não tenha Valor Esperado calculado não deveria ser tomada.", color: "text-positive",   bg: "bg-positive/10",   border: "border-positive/20" },
  { title: "Calibração, não previsão", desc: "O objetivo não é acertar mais. É ser bem calibrado: quando você diz 70%, deve acontecer 70% das vezes.", color: "text-primary",    bg: "bg-primary/10",    border: "border-primary/20" },
  { title: "Modelos explicam",         desc: "Nenhum modelo é a realidade. Divergências entre modelo e mercado são hipóteses a investigar — não ordens.", color: "text-dado",  bg: "bg-dado/10",  border: "border-dado/20" },
  { title: "Educação, não dependência", desc: "Cada nível torna o usuário mais independente do sistema. Plataformas honestas aumentam capacidade — não criam vício.", color: "text-dado", bg: "bg-dado/10", border: "border-dado/20" },
];

// Metrics fetched dynamically from Supabase where possible
const STATIC_METRICS = [
  { value: "5",   label: "níveis da trilha, do zero ao integrado", sub: "com exercícios e calculadoras em cada um" },
  { value: "5",   label: "níveis de educação progressiva",     sub: "do fundamento à análise integrada" },
];



export default function Sobre() {
  useSEO("Sobre — metodologia, mercado e roadmap", "Educação quantitativa para o mercado preditivo brasileiro: método, modelo de negócio, métricas reais e roadmap da JLB Analytics.");
  const [articleCount, setArticleCount] = useState<number | null>(null);
  const [analysisCount, setAnalysisCount] = useState<number | null>(null);
  /** Quando a síntese mais recente foi escrita — ver a nota no `metrics`. */
  const [ultimaSintese, setUltimaSintese] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      // `estimated`, e não `exact` (30/11/2026): contar ~90 mil linhas com filtro
      // estoura o limite de 3 s que o Supabase dá ao visitante — medido: 500 em
      // 4,3 s na primeira tentativa, a varredura pegou na home e aqui. A tela
      // mostra o número como aproximado ("≈ 89,8 mil"), que é o que ele é.
      supabase.from("cerebro_articles").select("id", { count: "estimated", head: true }).eq("status", "active"),
      supabase.from("cerebro_analyses").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("cerebro_analyses").select("updated_at").eq("status", "active")
        .order("updated_at", { ascending: false }).limit(1),
    ]).then(([artRes, anaRes, ultimaRes]) => {
      if (artRes.count != null) setArticleCount(artRes.count);
      if (anaRes.count != null) setAnalysisCount(anaRes.count);
      const quando = (ultimaRes.data as { updated_at: string | null }[] | null)?.[0]?.updated_at;
      if (quando) setUltimaSintese(quando);
    }).catch(() => {});
  }, []);

  const metrics = [
    { value: articleCount != null ? `≈ ${magnitude(articleCount)}` : "…", label: "artigos na base Cérebro",          sub: "atualizado diariamente via RSS" },
    // A IDADE VAI JUNTO COM A CONTAGEM. Em 17/09/2026 esta linha dizia "187
    // sínteses IA ativas" enquanto a mais nova era de 14/07 — o sintetizador
    // estava parado havia 65 dias e o número, sozinho, dizia o contrário. Contar
    // acervo é fácil; o que informa é quando ele foi atualizado pela última vez.
    { value: analysisCount != null ? String(analysisCount) : "…",               label: "sínteses IA ativas",
      sub: ultimaSintese ? `a mais recente, ${haQuantoTempo(ultimaSintese)}` : "domínios: macro, política, esportes, cripto" },
    ...STATIC_METRICS,
  ];

  return (
    <div>
      <PageHeader
        title="Sobre a JLB Analytics"
        subtitle="A plataforma de educação quantitativa para o mercado preditivo brasileiro."
      />

      <div className="container py-12 space-y-16 max-w-5xl mx-auto">

        {/* Mission */}
        <AnimatedSection>
          <div className="glass-card rounded-xl p-8 border border-gold/20">
            <div className="flex items-start gap-4">
              <Target className="w-8 h-8 text-gold shrink-0 mt-1" aria-hidden="true" />
              <div>
                <h2 className="text-xl font-display font-bold text-[var(--titulo)] mb-4">Missão</h2>
                <p className="text-muted-foreground leading-relaxed">
                  A JLB Analytics nasceu de uma premissa simples: a maioria das pessoas participa de mercados preditivos
                  — apostas esportivas, Polymarket, Kalshi — sem nunca ter calculado o Valor Esperado de uma única posição.
                  Não por falta de inteligência, mas por falta de estrutura.
                </p>
                <p className="text-muted-foreground leading-relaxed mt-3">
                  Nossa missão é fornecer essa estrutura. Cinco níveis de conhecimento progressivo, modelos quantitativos
                  com premissas documentadas, ferramentas de calibração e uma IA contextualizada — tudo focado em
                  transformar intuição em análise rigorosa.
                </p>
                <p className="text-muted-foreground leading-relaxed mt-3">
                  <strong className="text-foreground">O que não fazemos:</strong>{" "}
                  não recomendamos posições, apostas ou investimentos. O sistema mostra onde o mercado pode estar errado —
                  a decisão é sempre do usuário.
                </p>
              </div>
            </div>
          </div>
        </AnimatedSection>

        {/* Platform metrics */}
        <AnimatedSection>
          <h2 className="text-xl font-display font-bold text-[var(--titulo)] mb-6">Plataforma em números</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {metrics.map((m) => (
              <div key={m.label} className="glass-card rounded-xl p-5 text-center">
                {m.value === "…" ? (
                  <div className="h-9 w-20 mx-auto mb-1 rounded bg-secondary/40 animate-pulse" aria-label="carregando" />
                ) : (
                  <p className="text-3xl font-bold font-mono text-gold mb-1">{m.value}</p>
                )}
                <p className="text-xs font-semibold text-foreground mb-0.5">{m.label}</p>
                <p className="text-[11px] text-muted-foreground">{m.sub}</p>
              </div>
            ))}
          </div>
        </AnimatedSection>

        {/* What we offer */}
        <AnimatedSection>
          <h2 className="text-xl font-display font-bold text-[var(--titulo)] mb-6">O que a plataforma entrega</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {OFFERINGS.map((item, i) => {
              const Icon = item.icon;
              return (
                <AnimatedSection key={item.title} delay={i * 0.06}>
                  <div className="glass-card rounded-xl p-5 h-full">
                    <Icon className="w-5 h-5 text-dado mb-3" aria-hidden="true" />
                    <h3 className="font-display font-semibold text-foreground mb-1 text-sm">{item.title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">{item.desc}</p>
                  </div>
                </AnimatedSection>
              );
            })}
          </div>
        </AnimatedSection>

        {/* Business model */}
        <AnimatedSection>
          <h2 className="text-xl font-display font-bold text-[var(--titulo)] mb-6">Modelo de negócio</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-card rounded-xl p-5 border border-positive/20">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-positive/10 flex items-center justify-center">
                  <Users className="w-4 h-4 text-positive" />
                </div>
                <span className="text-sm font-semibold text-foreground">Freemium</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
                Os cinco níveis da trilha, calculadoras, simuladores, Banca Simulada e Track Record —
                grátis. Sem cadastro para explorar.
              </p>
            </div>
            <div className="glass-card rounded-xl p-5 border border-gold/20">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center">
                  <DollarSign className="w-4 h-4 text-gold" />
                </div>
                <span className="text-sm font-semibold text-foreground">Premium</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
                Tira o limite mensal de análises de IA, e só isso. A IA, o Track Record e os erros
                publicados são os mesmos para quem paga e para quem não paga.
              </p>
            </div>
          </div>
        </AnimatedSection>

        {/* Principles */}
        <AnimatedSection>
          <h2 className="text-xl font-display font-bold text-[var(--titulo)] mb-6">Princípios de design</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PRINCIPLES.map((p) => (
              <div key={p.title} className={`p-5 rounded-xl border ${p.border} ${p.bg}`}>
                <p className={`font-semibold text-sm mb-2 ${p.color}`}>{p.title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">{p.desc}</p>
              </div>
            ))}
          </div>
        </AnimatedSection>

        {/* CTA */}
        <AnimatedSection>
          <div className="text-center py-4 space-y-4">
            <p className="text-muted-foreground text-sm max-w-lg mx-auto">
              A melhor forma de entender a plataforma é usá-la.
              Comece pelo Nível 1 — gratuito, sem cadastro, menos de 10 minutos.
            </p>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <Link href="/nivel/1">
                <span className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity">
                  Começar Nível 1 <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </Link>
              <Link href="/mercados">
                <span className="inline-flex items-center gap-2 px-7 py-3 rounded-lg border border-border/50 text-foreground font-medium hover:bg-secondary/30 transition-colors">
                  Ver Mercados ao Vivo <Map className="w-4 h-4" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>
        </AnimatedSection>

        {/* Disclaimer */}
        <AnimatedSection>
          <div className="glass-card rounded-xl p-5 border-border/20">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Aviso Legal</h3>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
              Plataforma exclusivamente educacional. Dados, modelos e análises não constituem recomendação de investimento,
              consultoria financeira ou incentivo a apostas. Dados via APIs públicas — podem apresentar atraso.
              Modelos são simplificações e falham sob condições que violam suas premissas.
              Participação em mercados preditivos envolve risco de perda de capital.
            </p>
          </div>
        </AnimatedSection>

      </div>
    </div>
  );
}
