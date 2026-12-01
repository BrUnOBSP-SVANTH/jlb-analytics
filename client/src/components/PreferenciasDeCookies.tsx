/**
 * Central de preferências de cookies — a escolha, reaberta a qualquer momento.
 *
 * POR QUE EXISTE (30/11/2026). O aviso perguntava uma vez e, para mudar de
 * ideia, a pessoa precisava limpar os dados do site no navegador. O Guia de
 * Cookies da ANPD pede que revogar seja tão fácil quanto consentir, com as
 * categorias separadas e o não-essencial desligado por padrão. Esta é a "segunda
 * camada" que o guia descreve: abre pelo rodapé de qualquer página, pela Política
 * e pelo próprio aviso.
 *
 * Carregada só quando alguém abre (lazy, em AvisoDeCookies): quase ninguém abre,
 * e quem não abre não baixa.
 */
import { useRef, useState } from "react";
import { Link } from "wouter";
import { X } from "lucide-react";
import { consentimento, dataDaEscolha, definirConsentimento, jaEscolheu, VERSAO_DO_AVISO } from "@/lib/cookies";
import { track } from "@/lib/analytics";
import { useModalA11y } from "@/hooks/useModalA11y";

const FORMATO_DATA = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

export default function PreferenciasDeCookies({ onFechar }: { onFechar: () => void }) {
  const painel = useRef<HTMLDivElement>(null);
  useModalA11y(onFechar, painel);

  // O padrão de quem nunca escolheu é DESLIGADO — caixa pré-marcada não é
  // consentimento (Guia de Cookies da ANPD).
  const [medir, setMedir] = useState(() => consentimento() === "completo");
  const escolheu = jaEscolheu();
  const desde = dataDaEscolha();

  function salvar() {
    const escolha = medir ? "completo" : "essencial";
    definirConsentimento(escolha);
    if (escolha === "completo") track("consentimento", { versao: VERSAO_DO_AVISO, origem: "preferencias" });
    onFechar();
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center sm:p-4" onClick={onFechar}>
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="preferencias-cookies-titulo"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5">
          <div>
            <h2 id="preferencias-cookies-titulo" className="text-lg font-display font-semibold text-foreground">
              Preferências de cookies
            </h2>
            <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
              Você pode mudar de ideia quando quiser, por aqui. Nada aqui é publicidade nem vai para terceiros.
            </p>
          </div>
          {/* Aqui o X é permitido, ao contrário do aviso: fechar não muda nada, a
              escolha anterior continua valendo. */}
          <button type="button" onClick={onFechar} aria-label="Fechar sem mudar nada"
            className="alvo-toque shrink-0 p-2 -mr-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/40 transition-colors">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <section className="rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">Essenciais</h3>
              <span className="text-xs font-medium text-muted-foreground">Sempre ativos</span>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              Login, tema, a sua escolha sobre cookies e o que você criou no site (previsões, progresso, mercados
              seguidos). Sem eles o site não funciona — e eles não saem do seu aparelho, a não ser para a sua própria conta.
            </p>
          </section>

          <section className="rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">
                <label htmlFor="cookie-medicao" className="cursor-pointer">Medição de uso</label>
              </h3>
              {/* Interruptor acessível: é um checkbox de verdade, com o visual por cima. */}
              <label htmlFor="cookie-medicao" className="relative inline-flex items-center cursor-pointer p-2 -m-2">
                <input
                  id="cookie-medicao"
                  type="checkbox"
                  role="switch"
                  aria-checked={medir}
                  checked={medir}
                  onChange={(e) => setMedir(e.target.checked)}
                  className="peer sr-only"
                />
                <span aria-hidden="true"
                  className="w-11 h-6 rounded-full bg-secondary border border-border transition-colors peer-checked:bg-primary peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
                <span aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-2.5 w-5 h-5 rounded-full bg-muted-foreground peer-checked:bg-primary-foreground shadow transition-transform peer-checked:translate-x-5" />
              </label>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              Um <strong className="text-foreground/90">identificador aleatório</strong>, sem nome, e-mail ou IP, só para
              contarmos quantas pessoas usam cada tela. Vai para o nosso servidor e para mais ninguém. Desligar apaga o
              identificador na hora.
            </p>
          </section>

          <p className="text-xs text-muted-foreground">
            {escolheu
              ? <>Sua escolha atual: <strong className="text-foreground/90">{consentimento() === "completo" ? "medição aceita" : "só o essencial"}</strong>{desde ? <> — desde {FORMATO_DATA.format(desde)}</> : null}.</>
              : <>Você ainda não escolheu. Enquanto não escolher, não medimos nada.</>}
            {" "}
            <Link href="/privacidade#cookies" onClick={onFechar}>
              <span className="text-gold underline underline-offset-2">Ver a lista completa do que guardamos</span>
            </Link>
          </p>
        </div>

        <div className="sticky bottom-0 flex gap-2 px-5 pb-5 pt-3 bg-popover border-t border-border/60">
          <button type="button" onClick={onFechar}
            className="flex-1 px-4 py-3 rounded-xl text-sm font-semibold border border-border text-foreground hover:bg-secondary/40 transition-colors">
            Cancelar
          </button>
          <button type="button" onClick={salvar}
            className="flex-1 px-4 py-3 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity">
            Salvar escolha
          </button>
        </div>
      </div>
    </div>
  );
}
