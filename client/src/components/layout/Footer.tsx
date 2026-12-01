/**
 * Footer — rodapé do site + selo de frescor de dados (DataFreshness).
 * Extraído de components/Layout.tsx.
 */
import { useState, useEffect } from "react";
import { Link } from "wouter";
import { NIVEIS, rotuloDoNivel } from "@shared/niveis";
import { abrirTutorial } from "@/lib/tutorial";
import { abrirPreferenciasDeCookies } from "@/lib/cookies";
import { buscarJson } from "@/lib/api";

/** O e-mail que existe de verdade — o mesmo da Política de Privacidade. */
const EMAIL_CONTATO = "contato.jlbanalytics@gmail.com";

/** "há 2h", "há 3d" — idade amigável de um timestamp ISO. */
function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return `há ${mins}min`;
  const h = Math.round(mins / 60);
  if (h < 48) return `há ${h}h`;
  return `há ${Math.round(h / 24)}d`;
}

/** Frescor real dos pipelines de dados — confiança p/ o usuário, alarme p/ nós. */
function DataFreshness() {
  const [data, setData] = useState<{ lastArticleAt: string | null; lastSnapshotAt: string | null } | null>(null);

  useEffect(() => {
    // `buscarJson`, a porta única para /api (CLAUDE.md), com dedup e cache curto.
    void buscarJson<{ available: boolean; lastArticleAt: string | null; lastSnapshotAt: string | null }>("/api/health/data")
      .then((d) => { if (d?.available) setData(d); })
      .catch(() => {});
  }, []);

  if (!data || (!data.lastArticleAt && !data.lastSnapshotAt)) return null;
  return (
    <p className="text-[11px] text-muted-foreground text-center tabular-nums">
      {/* "Notícias coletadas", e não "Cérebro atualizado": quem abre o site quer
          saber se as notícias estão chegando, e não sabe o que é o Cérebro. Esta
          linha sumiu de todas as páginas por dois meses (a consulta estourava o
          tempo) e o fundador concluiu que o site tinha parado — ver
          /api/health/data no servidor. */}
      {data.lastArticleAt && <>notícias coletadas {timeAgo(data.lastArticleAt)}</>}
      {data.lastArticleAt && data.lastSnapshotAt && <span className="mx-1.5 text-border/40">·</span>}
      {/* Isto NÃO é a idade do preço na tela (auditoria de 14/09, item 17). O
          preço vem ao vivo da plataforma a cada minuto — o topo de /mercados
          mostra a hora dessa leitura. O que este número diz é quando gravamos o
          último ponto do HISTÓRICO, e dizer "preços de mercado há 48min" embaixo
          de um selo AO VIVO fazia as duas linhas se contradizerem na mesma tela. */}
      {data.lastSnapshotAt && <>histórico de preços gravado {timeAgo(data.lastSnapshotAt)}</>}
    </p>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border/30 bg-card/30 mt-auto">
      <div className="container py-10">
        {/* TRV-13: estas colunas eram <h4> dentro de <footer>, sem h3 acima —
            um salto de nível em TODAS as rotas do site, porque o rodapé é
            global. O nível de título vem da hierarquia do conteúdo; o tamanho
            vem do CSS, que não mudou. */}
        {/* DUAS colunas já no celular (30/11/2026): em uma só, o rodapé ocupava
            quase duas telas de 360px — cinco listas empilhadas depois de a pessoa
            já ter chegado ao fim da página. */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-x-6 gap-y-8 mb-8">
          <div className="col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-6 h-6 rounded-md bg-gold/12 border border-gold/25 flex items-center justify-center overflow-hidden">
                <svg viewBox="0 0 32 32" className="w-full h-full text-gold" aria-hidden="true">
                  <path d="M6.5 21.5 L12.5 14 L17.5 18 L25 8.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="25" cy="8.5" r="2.2" fill="currentColor" />
                </svg>
              </div>
              <span className="text-sm font-display font-bold text-foreground">JLB Analytics</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
              Educação quantitativa para mercados preditivos.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Aprender</h2>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => abrirTutorial()}
                className="block text-sm text-gold hover:text-gold/80 transition-colors text-left font-medium"
              >
                Vídeo Tutorial (Tour)
              </button>
              {[
                { label: "Trilha Completa",         href: "/educacao" },
                // Nome do nível vem de shared/niveis.ts: o rodapé dizia
                // "Psicologia" para o que a página chama de "Vieses e
                // Psicologia", e quem clicava achava que tinha errado o
                // caminho (TXT-02).
                ...NIVEIS.map((nv) => ({ label: rotuloDoNivel(nv.n, true), href: nv.href })),
              ].map((l) => (
                <Link key={l.href} href={l.href}>
                  <span className="block text-sm text-muted-foreground hover:text-foreground transition-colors">{l.label}</span>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Mercados & Dados</h2>
            <div className="space-y-1.5">
              {[
                { label: "Mercados Ao Vivo", href: "/mercados"  },
                { label: "Análise de Mercados", href: "/noticias" },
                { label: "Briefing IA",     href: "/briefing" },
                // A marca inteira se apoia nele ("inclusive quando erra") e o
                // rodapé não tinha link (auditoria de 14/09, item 9).
                { label: "Track Record",    href: "/track-record" },
              ].map((l) => (
                <Link key={l.href} href={l.href}>
                  <span className="block text-sm text-muted-foreground hover:text-foreground transition-colors">{l.label}</span>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Ferramentas</h2>
            <div className="space-y-1.5">
              {[
                { label: "Previsão IA",   href: "/previsao"    },
                { label: "Banca Simulada", href: "/portfolio"  },
                { label: "Simulador EV",  href: "/simulador"   },
                { label: "Calculadoras",  href: "/calculadoras"},
                { label: "Dashboard",     href: "/dashboard"   },
              ].map((l) => (
                <Link key={l.href} href={l.href}>
                  <span className="block text-sm text-muted-foreground hover:text-foreground transition-colors">{l.label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* LEG-04: o rodapé tinha quatro colunas de navegação, disclaimers e
              copyright — e nenhum e-mail, formulário ou rede social. A página
              /imprensa é boa e não tinha porta de entrada nenhuma. */}
          {/* Duas colunas no celular: o e-mail não cabe em meia largura de 360px. */}
          <div className="col-span-2 lg:col-span-1">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Contato</h2>
            <div className="space-y-1.5">
              <a href={`mailto:${EMAIL_CONTATO}`}
                className="block text-sm text-muted-foreground hover:text-foreground transition-colors break-all">
                {EMAIL_CONTATO}
              </a>
              <Link href="/imprensa">
                <span className="block text-sm text-muted-foreground hover:text-foreground transition-colors">Para a imprensa</span>
              </Link>
              <Link href="/planos">
                <span className="block text-sm text-muted-foreground hover:text-foreground transition-colors">Planos e preços</span>
              </Link>
              <Link href="/sobre">
                <span className="block text-sm text-muted-foreground hover:text-foreground transition-colors">Sobre a plataforma</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="border-t border-border/30 pt-6 space-y-3">
          {/* MP 1.394/2026: a publicidade de apostas de quota fixa é proibida no
              Brasil, inclusive o conteúdo que "facilite o acesso" a elas. O
              rodapé diz o que o site é e o que não é em toda página — e o 18+
              continua, porque o assunto não é para menores. */}
          <p className="text-xs text-muted-foreground text-center leading-relaxed max-w-prose mx-auto">
            Conteúdo educativo, para maiores de 18 anos. Não oferecemos, intermediamos nem recomendamos apostas ou
            investimentos. Dados de mercado vêm de fontes públicas e podem ter atraso.
          </p>
          {/* Os quatro destinos legais, sempre à mão. "Preferências de cookies" é
              um botão, não um link: abre a central aqui mesmo — mudar de ideia não
              pode exigir limpar o navegador (Guia de Cookies da ANPD). O canal de
              denúncias é exigido de todo provedor de aplicação pelo Decreto
              12.975/2026 (art. 16-A, II). */}
          <nav aria-label="Informações legais"
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs">
            <Link href="/termos"><span className="text-muted-foreground hover:text-foreground transition-colors">Termos de Uso</span></Link>
            <Link href="/privacidade"><span className="text-muted-foreground hover:text-foreground transition-colors">Política de Privacidade</span></Link>
            <button type="button" onClick={() => abrirPreferenciasDeCookies()}
              className="text-muted-foreground hover:text-foreground transition-colors underline-offset-2 hover:underline">
              Preferências de cookies
            </button>
            <Link href="/termos#denuncias"><span className="text-muted-foreground hover:text-foreground transition-colors">Canal de denúncias</span></Link>
          </nav>
          {/* LEG-02: falta a identificação do controlador (razão social e CNPJ).
              A Política de Privacidade cita ANPD e encarregado sem dizer quem é o
              controlador. Isso depende de dado que só o fundador tem — o lugar
              está pronto, o texto entra quando o dado existir. */}
          <p className="text-xs text-muted-foreground text-center">
            &copy; {new Date().getFullYear()} JLB Analytics. Todos os direitos reservados.
          </p>
          <DataFreshness />
        </div>
      </div>
    </footer>
  );
}
