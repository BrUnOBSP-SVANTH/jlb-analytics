/**
 * Layout — raiz visual do JLB Analytics.
 * Identity: obsidian bg, gold/dado accents, glass-card.
 * A navegação (Navbar) e o rodapé (Footer) vivem em components/layout/*.
 */
import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import CommandPalette from "./CommandPalette";
import AvisoDeCookies from "./AvisoDeCookies";
import { track } from "@/lib/analytics";
import { podeMedir } from "@/lib/cookies";
import { origemDaSessao } from "@/lib/origemDaVisita";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

export default function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  // page_view a cada mudança de rota (SPA não dispara navegação do browser).
  // O primeiro que SAI de fato leva a origem da visita (Google, Instagram,
  // WhatsApp...) — só com consentimento, senão a vez de registrar se perderia.
  useEffect(() => { track("page_view", podeMedir() ? origemDaSessao() : undefined); }, [location]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Skip-link (WCAG 2.4.1): visível só ao receber foco via teclado */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Pular para o conteúdo
      </a>
      <CommandPalette />
      {/* A escolha sobre medição. Não bloqueia a tela: o site funciona inteiro
          sem responder — e enquanto não responder, não medimos. */}
      <AvisoDeCookies />
      <Navbar />
      {/* Altura mínima de uma tela (menos a barra do topo): enquanto o conteúdo
          carrega, o rodapé fica abaixo da dobra em vez de aparecer no meio e ser
          empurrado depois. O Lighthouse media 0,32 de CLS em /mercados, e o
          rodapé era o maior culpado (30/11/2026). */}
      <main id="main-content" tabIndex={-1} className="flex-1 min-h-[calc(100svh-3.5rem)] focus:outline-none">{children}</main>
      <Footer />
    </div>
  );
}
