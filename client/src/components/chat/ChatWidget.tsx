/**
 * ChatWidget — botão flutuante do Analista JLB.
 *
 * O launcher é minúsculo e fica no bundle principal; o painel (lógica de
 * streaming, histórico, UI da conversa) é um chunk lazy carregado apenas no
 * primeiro clique — custo zero para quem nunca abre o chat.
 */
import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Sparkles, X } from "lucide-react";
import { track } from "@/lib/analytics";

const ChatPanel = lazy(() => import("./ChatPanel"));

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false); // mantém o chunk montado após o 1º open

  /**
   * O botão SOME AO DESCER e volta ao subir.
   *
   * No celular ele fica sobre a lista de mercados e cobre o canto do botão
   * "Analisar mercado" de qualquer card que esteja embaixo dele — e quem está
   * descendo a lista está lendo cards, não querendo o chat. Encolher o botão não
   * resolveria: o problema é ele estar lá na hora errada.
   *
   * Some só descendo. Ao subir, a pessoa está procurando algo — e é aí que o
   * atalho para perguntar faz sentido. O padrão é o mesmo de app de conteúdo, e
   * o botão continua a um gesto de distância.
   */
  const [visivel, setVisivel] = useState(true);
  const ultimoY = useRef(0);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const jaAbriu = useRef(false);

  useEffect(() => {
    // Com o painel aberto, esconder o botão seria esconder o "fechar".
    if (open) { setVisivel(true); return; }
    const aoRolar = () => {
      const y = window.scrollY;
      // 8px de folga: sem ela, o tremor do dedo no toque faz o botão piscar.
      if (Math.abs(y - ultimoY.current) > 8) {
        setVisivel(y < ultimoY.current || y < 120);
        ultimoY.current = y;
      }
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, [open]);

  const toggle = () => setOpen((v) => {
    if (!v) track("chat_opened");
    return !v;
  });

  // NAV-02: `Escape` não fechava o widget de chat — era um dos três overlays
  // que a auditoria testou e nenhum fechava. Quem navega por teclado ficava
  // preso: para sair era preciso achar o botão com o mouse.
  useEffect(() => {
    if (!open) return;
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [open]);

  // Ao fechar, o foco volta para o botão. Sem isto ele voltava para o começo do
  // documento e quem usa teclado recomeçava a página inteira (item 14 da
  // auditoria de 14/09, junto com o `role="dialog"` do painel).
  useEffect(() => {
    if (open) { jaAbriu.current = true; return; }
    if (jaAbriu.current) botaoRef.current?.focus();
  }, [open]);

  return (
    <>
      {(open || loaded) && (
        <Suspense fallback={null}>
          <ChatPanel open={open} onClose={() => setOpen(false)} onReady={() => setLoaded(true)} />
        </Suspense>
      )}
      <button
        ref={botaoRef}
        onClick={toggle}
        aria-label={open ? "Fechar assistente JLB" : "Abrir assistente JLB"}
        aria-expanded={open}
        // `pointer-events-none` quando escondido: um botão invisível que ainda
        // recebe toque é pior que um botão visível no caminho.
        // Acima de qualquer painel fixo de rodapé (aviso de cookies, comparação):
        // ver hooks/useFolgaInferior.ts. `transition-all` já anima a subida.
        style={{ bottom: "calc(var(--folga-inferior, 0px) + var(--respiro-flutuante))" }}
        // No celular (30/11/2026): menor e com fundo de cartão. O círculo dourado
        // sólido de 48px cobria o valor do dólar na home e o "Atualizar" de
        // /mercados, e era o terceiro bloco dourado da primeira tela. O ícone
        // continua dourado — o atalho continua achável, só deixou de gritar.
        className={`fixed right-4 sm:right-6 z-40 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-card text-primary border border-primary/40 sm:bg-primary sm:text-primary-foreground sm:border-transparent shadow-lg shadow-black/20 flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-300 ${
          visivel ? "translate-y-0 opacity-100" : "translate-y-20 opacity-0 pointer-events-none"
        }`}
      >
        {open ? <X className="w-5 h-5" aria-hidden="true" /> : <Sparkles className="w-5 h-5" aria-hidden="true" />}
      </button>
    </>
  );
}
