/**
 * GraficoDeFundo — o gráfico que fica atrás do título da home.
 *
 * PRIMEIRA TENTATIVA, E POR QUE ELA NÃO SERVIU. Comecei desenhando doze
 * trajetórias de preço espalhadas pelo quadro. A ideia era certa (mostrar a forma
 * do nosso assunto), a execução não: doze linhas sobrepostas não leem como
 * gráfico, leem como linhas jogadas no fundo. O fundador apontou na hora, e tinha
 * razão — quantidade não vira leitura, estrutura vira.
 *
 * O QUE ESTÁ AQUI AGORA é um gráfico de verdade, com duas linhas só. E o par não
 * é escolha estética: é o fato central de um mercado binário. SIM e NÃO são
 * COMPLEMENTARES — se o SIM vale 70%, o NÃO vale exatamente 30%, e as duas somam
 * 100% o tempo todo. Uma sobe na medida exata em que a outra desce, e elas se
 * cruzam nos 50%: o instante de dúvida máxima. É o site inteiro em duas curvas —
 * a incerteza, o cruzamento, a resolução.
 *
 * A curva do NÃO é literalmente `1 − SIM`, calculada e não desenhada de olho.
 * Um gráfico que ilustra dado, num site de dados, tem que obedecer ao dado.
 *
 * Custo: um canvas, sem biblioteca e sem imagem para baixar.
 *
 * Acessibilidade e desempenho:
 *  · `prefers-reduced-motion` → desenha o quadro final e para. Sem exceção.
 *  · redesenha ao redimensionar (com devicePixelRatio) e ao trocar de tema.
 *  · `aria-hidden` e `pointer-events-none`: é papel de parede, não conteúdo.
 */
import { useEffect, useRef } from "react";

/** Pontos da curva. Alto o bastante para a linha sair lisa em tela larga. */
const PASSOS = 160;

export interface Ponto { x: number; y: number }

/**
 * A curva do SIM: começa DESCRENTE (~5%), vira no meio e resolve alto (~95%).
 *
 * A forma conta uma história, e é de propósito. Um mercado que só sobe é uma
 * barra de progresso; o que prende é a VIRADA — o evento que quase ninguém dava
 * como provável e que acabou acontecendo. Como o NÃO é o espelho exato, as duas
 * curvas se cruzam no meio e desenham um X: uma subindo, a outra descendo.
 *
 * Os três trechos: descrença no começo, a virada quando a notícia chega, e a
 * subida que achata perto do teto (a certeza chegando, sem mais o que descobrir).
 */
export function curvaSim(): Ponto[] {
  const pontos: Ponto[] = [];
  for (let i = 0; i <= PASSOS; i++) {
    const t = i / PASSOS;

    // Espinha da curva: sigmoide deslocada — dúvida no começo, virada no meio,
    // certeza no fim. É o formato de quem descobre a resposta aos poucos.
    const sigmoide = 1 / (1 + Math.exp(-9 * (t - 0.46)));
    const base = 0.5 + (sigmoide - 0.5) * 0.92;

    // Ondulação: duas frequências somadas, ambas se apagando no fim. Quando o
    // evento se aproxima, o preço para de balançar — não há mais o que descobrir.
    const balanco =
      Math.sin(t * 11.5) * 0.030 * (1 - t) +
      Math.sin(t * 27 + 1.4) * 0.013 * (1 - t);

    pontos.push({ x: t, y: Math.max(0.03, Math.min(0.97, base + balanco)) });
  }
  return pontos;
}

/**
 * A curva do NÃO. Não é desenhada: é o complemento exato do SIM, porque é isso
 * que ela é num mercado binário. Se a do SIM mudar, esta acompanha sozinha.
 */
export function curvaNao(sim: Ponto[]): Ponto[] {
  return sim.map((p) => ({ x: p.x, y: 1 - p.y }));
}

export default function GraficoDeFundo({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const sim = curvaSim();
    const nao = curvaNao(sim);

    let animId = 0;
    let progresso = semMovimento ? 1 : 0;

    // ⚠️ O TAMANHO É LIDO UMA VEZ, e depois só quando muda (30/11/2026). Ler
    // `clientWidth` dentro de `desenhar()` fazia ~110 leituras de layout durante
    // a animação — justamente enquanto o resto da home ainda monta, e cada
    // leitura com o DOM sujo força o navegador a recalcular a página inteira. O
    // Lighthouse no celular media ~97 ms de "reflow forçado" vindo daqui.
    let L = canvas.clientWidth;
    let A = canvas.clientHeight;

    function desenhar() {
      const canvas = canvasRef.current;
      if (!canvas || !ctx) return;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== L * dpr || canvas.height !== A * dpr) {
        canvas.width = L * dpr;
        canvas.height = A * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      ctx.clearRect(0, 0, L, A);
      if (L < 2 || A < 2) return;

      // Sobre preto, dourado a 15% salta; sobre o creme do tema claro ele quase
      // some, porque o contraste contra fundo claro é muito menor. Cada tema tem
      // seu tom — mesma discrição, presença igual.
      //
      // 🔴 A CURVA DO NÃO ERA AZUL (matiz 240), e a grade também (260). Este
      // desenho é a primeira coisa que alguém vê ao abrir o site, e era o único
      // azul que sobreviveu à revisão de paleta de 27/09/2026 — porque é
      // pintado em <canvas>, por JavaScript. Nenhuma varredura de CSS
      // computado o enxerga: não existe elemento, não existe `style`, não
      // existe token. Só o olho pega.
      //
      // Agora o NÃO usa o mesmo branco-quente do `--dado`, que é exatamente o
      // papel dele aqui: o dourado é o lado que vence (a marca), o NÃO é o
      // outro dado. Duas cores de mesma família e pesos diferentes leem como UM
      // gráfico; dourado contra azul lia como duas coisas brigando.
      const claro = document.documentElement.getAttribute("data-theme") === "light"
        || document.documentElement.classList.contains("light");
      const ouro   = (op: number) => claro ? `oklch(0.55 0.13 78 / ${op}%)`   : `oklch(0.80 0.13 85 / ${op}%)`;
      const neutro = (op: number) => claro ? `oklch(0.48 0.028 78 / ${op}%)`  : `oklch(0.80 0.030 80 / ${op}%)`;
      const cinza  = (op: number) => claro ? `oklch(0.45 0.015 80 / ${op}%)`  : `oklch(0.75 0.015 80 / ${op}%)`;

      // NO CELULAR O GRÁFICO PRECISA SER OUTRO. Medido em 390px: com a mesma
      // faixa de 0–100% numa tela estreita e alta, as duas curvas ficam quase
      // VERTICAIS e se cruzam bem atrás do título — vira um X gigante brigando
      // com o texto, o oposto de pano de fundo. O desenho certo para tela larga
      // é o desenho errado para tela estreita.
      //
      // A saída não é esconder: é ACHATAR. Em tela estreita as curvas usam só a
      // faixa do meio, então cruzam suave e passam por trás do título sem
      // disputar com ele. A leitura do gráfico (uma sobe, outra desce, cruzam)
      // continua inteira.
      // (30/11/2026) No celular a faixa desceu de 26–74% para 58–94% da altura:
      // no meio, as curvas cortavam o parágrafo de abertura linha por linha — e
      // texto riscado por traço é a primeira impressão de "site feio" que o
      // fundador recebeu. Embaixo, elas passam por trás dos botões, que têm fundo.
      const estreito = L < 640;
      const topo = estreito ? A * 0.58 : A * 0.08;
      const alturaUtil = estreito ? A * 0.36 : A * 0.84;
      const emY = (v: number) => topo + (1 - v) * alturaUtil;
      const emX = (v: number) => v * L;

      // ── GRADE. É o que transforma duas linhas soltas em gráfico: dá escala, e
      // sem escala curva nenhuma significa coisa alguma. A dos 50% é tracejada e
      // dourada porque não é só mais um nível — é a linha da dúvida.
      ctx.lineWidth = 1;
      for (const nivel of [0, 0.25, 0.5, 0.75, 1]) {
        const meio = nivel === 0.5;
        ctx.strokeStyle = meio ? ouro(16) : cinza(7);
        ctx.setLineDash(meio ? [4, 6] : []);
        ctx.beginPath();
        ctx.moveTo(0, emY(nivel));
        ctx.lineTo(L, emY(nivel));
        ctx.stroke();
      }
      ctx.setLineDash([]);

      const ate = Math.max(1, Math.floor(progresso * PASSOS));
      const caminho = (pts: Ponto[]) => {
        ctx.beginPath();
        for (let k = 0; k <= ate; k++) {
          const x = emX(pts[k].x), y = emY(pts[k].y);
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      };

      // ── Área sob o SIM. Dá peso ao lado que vence e deixa claro qual é a curva
      // principal — duas linhas de mesmo peso competiriam entre si.
      const degrade = ctx.createLinearGradient(0, topo, 0, topo + alturaUtil);
      degrade.addColorStop(0, ouro(claro ? 13 : 11));
      degrade.addColorStop(1, ouro(0));
      ctx.fillStyle = degrade;
      caminho(sim);
      ctx.lineTo(emX(sim[ate].x), emY(0));
      ctx.lineTo(0, emY(0));
      ctx.closePath();
      ctx.fill();

      // ── NÃO primeiro (fica atrás), SIM por cima: a hierarquia segue quem vence.
      ctx.lineWidth = estreito ? 1.6 : 2;
      ctx.strokeStyle = neutro((claro ? 40 : 34) - (estreito ? 10 : 0));
      caminho(nao);
      ctx.stroke();

      ctx.lineWidth = estreito ? 1.9 : 2.4;
      ctx.strokeStyle = ouro((claro ? 46 : 42) - (estreito ? 12 : 0));
      caminho(sim);
      ctx.stroke();

      // ── O cruzamento nos 50%: o ponto em que as duas valem o mesmo. É o mais
      // informativo do desenho, então ganha marca própria.
      const iCruz = sim.findIndex((p, k) => k > 0.1 * PASSOS && p.y >= 0.5);
      if (iCruz > 0 && ate >= iCruz) {
        ctx.strokeStyle = ouro(30);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(emX(sim[iCruz].x), emY(0.5), 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // ── As pontas, quando a curva termina: é a RESOLUÇÃO — um lado passa a
      // valer tudo, o outro nada. É o momento que o site inteiro celebra.
      if (ate >= PASSOS) {
        for (const [pts, cor] of [[sim, ouro(70)], [nao, neutro(58)]] as const) {
          ctx.fillStyle = cor;
          ctx.beginPath();
          ctx.arc(emX(pts[PASSOS].x) - 2, emY(pts[PASSOS].y), 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function quadro() {
      progresso = Math.min(1, progresso + 0.009);
      desenhar();
      if (progresso < 1) animId = requestAnimationFrame(quadro);
    }

    desenhar();
    if (!semMovimento) animId = requestAnimationFrame(quadro);

    // O tamanho muda por rotação, janela ou fonte maior — o observador avisa sem
    // ninguém precisar perguntar a cada quadro.
    const medidor = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(([e]) => {
          L = Math.round(e.contentRect.width);
          A = Math.round(e.contentRect.height);
          desenhar();
        })
      : null;
    medidor?.observe(canvas);

    // Trocar de tema tem que redesenhar. A animação termina em ~2s e para; sem
    // isto, quem clicasse no sol/lua depois ficaria com o traço do tema anterior
    // — quase invisível no claro, e sem erro nenhum para denunciar.
    const observador = new MutationObserver(() => desenhar());
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });

    return () => {
      cancelAnimationFrame(animId);
      medidor?.disconnect();
      observador.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
}
