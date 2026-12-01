/**
 * AvisoDeCookies — a escolha sobre medição, com as duas saídas no mesmo peso.
 *
 * DECISÕES QUE DEFINEM SE ISTO PRESTA OU NÃO:
 *
 * · AS DUAS OPÇÕES APARECEM JUNTAS, e "Só o essencial" não é um link escondido
 *   nem um cinza apagado ao lado de um botão colorido. O padrão da internet é
 *   esconder a recusa atrás de dois cliques; aqui recusar custa o mesmo que
 *   aceitar. Se a recusa é mais difícil que o aceite, não é escolha.
 *
 * · NÃO BLOQUEIA A TELA. É uma faixa no rodapé, não um muro sobre o conteúdo. O
 *   site funciona inteiro sem responder — e até responder, NÃO medimos (ver
 *   lib/cookies.ts: o padrão de quem não escolheu é "essencial").
 *
 * · DIZ O QUE ESTÁ EM JOGO em uma frase, com o link para a lista completa. "Este
 *   site usa cookies" não informa nada; "um identificador aleatório para contar
 *   quantas pessoas usaram cada tela" informa.
 *
 * · NÃO TEM X DE FECHAR. Fechar sem escolher deixaria a pessoa achando que
 *   decidiu quando não decidiu. As duas saídas são decisões.
 *
 * · A ESCOLHA VOLTA QUANDO A PESSOA QUISER (30/11/2026). O mesmo componente
 *   escuta o pedido de "Preferências de cookies" — do rodapé, da Política, ou do
 *   "Escolher" daqui — e abre a central (PreferenciasDeCookies), carregada só
 *   nessa hora.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useFolgaInferior } from "@/hooks/useFolgaInferior";
import { Link } from "wouter";
import { jaEscolheu, definirConsentimento, EVENTO_PREFERENCIAS, VERSAO_DO_AVISO } from "@/lib/cookies";
import { track } from "@/lib/analytics";

const PreferenciasDeCookies = lazy(() => import("./PreferenciasDeCookies"));

export default function AvisoDeCookies() {
  const [aberto, setAberto] = useState(false);
  const [preferencias, setPreferencias] = useState(false);

  useEffect(() => {
    // Só depois de montar: no primeiro quadro o localStorage ainda não foi lido
    // e o aviso piscaria para quem já escolheu.
    if (!jaEscolheu()) setAberto(true);
  }, []);

  useEffect(() => {
    const abrir = () => setPreferencias(true);
    window.addEventListener(EVENTO_PREFERENCIAS, abrir);
    return () => window.removeEventListener(EVENTO_PREFERENCIAS, abrir);
  }, []);

  const painel = useRef<HTMLDivElement>(null);
  // Publica a altura do aviso para o botão do chat ficar acima dele.
  useFolgaInferior("aviso-cookies", painel, aberto && !preferencias);

  function escolher(opcao: "completo" | "essencial") {
    definirConsentimento(opcao);
    // A prova do aceite (LGPD, art. 8º, § 2º). Só existe depois do aceite: quem
    // recusa não gera evento nenhum.
    if (opcao === "completo") track("consentimento", { versao: VERSAO_DO_AVISO, origem: "aviso" });
    setAberto(false);
  }

  function fecharPreferencias() {
    setPreferencias(false);
    // Quem salvou lá dentro já escolheu: a faixa não precisa voltar.
    if (jaEscolheu()) setAberto(false);
  }

  return (
    <>
      {preferencias && (
        <Suspense fallback={null}>
          <PreferenciasDeCookies onFechar={fecharPreferencias} />
        </Suspense>
      )}

      {aberto && !preferencias && (
        <div
          ref={painel}
          role="region"
          aria-label="Aviso de cookies"
          // Fundo sólido e sombra para cima: no celular a faixa fica sobre o
          // conteúdo, e o desfoque antigo deixava o texto de baixo vazar por trás.
          className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background shadow-[0_-10px_30px_-15px_rgb(0_0_0/0.45)]"
        >
          <div className="container py-3 sm:py-4 flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6">
            {/* ⚠️ MEDIDA DE LINHA (Auditoria 21/09, UXP-07): `max-w-prose` segura o
                texto perto de 75 caracteres no monitor largo. No celular, a frase
                é curta de propósito: é a primeira coisa que um visitante novo lê. */}
            <p className="text-[13px] sm:text-sm text-muted-foreground leading-snug flex-1 max-w-prose">
              <strong className="text-foreground">Cookies:</strong> o essencial (login, tema, suas previsões) fica
              sempre. Com a sua permissão, também um{" "}
              <strong className="text-foreground/90">identificador aleatório</strong>, sem nome, e-mail ou IP, para contar
              quantas pessoas usam cada tela.{" "}
              <button type="button" onClick={() => setPreferencias(true)}
                className="text-gold underline underline-offset-2 decoration-gold/50 hover:decoration-gold">
                Escolher
              </button>
              {" · "}
              <Link href="/privacidade#cookies">
                <span className="text-gold underline underline-offset-2 decoration-gold/50 hover:decoration-gold">Ver a lista completa</span>
              </Link>
            </p>

            {/* Os dois botões com o MESMO peso visual: a recusa não pode custar mais
                que o aceite, senão vira escolha só no nome. */}
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => escolher("essencial")}
                className="flex-1 lg:flex-none px-4 py-3 lg:py-2.5 rounded-xl text-sm font-semibold border border-border text-foreground hover:bg-secondary/40 transition-colors"
              >
                Só o essencial
              </button>
              <button
                onClick={() => escolher("completo")}
                className="flex-1 lg:flex-none px-4 py-3 lg:py-2.5 rounded-xl text-sm font-semibold border border-border text-foreground hover:bg-secondary/40 transition-colors"
              >
                Aceitar a medição
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
