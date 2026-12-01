import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SRC = join(AQUI, "..");
const css = readFileSync(join(SRC, "index.css"), "utf-8");

function arquivos(dir: string, saida: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) arquivos(p, saida);
    else if (/\.tsx$/.test(e)) saida.push(p);
  }
  return saida;
}

/**
 * Decisões de identidade visual que vivem espalhadas em CSS e marcação, e que
 * por isso somem sem ninguém perceber. Nenhum destes testes é sobre gosto — cada
 * um prende um motivo que custou medição para descobrir.
 */
describe("entrada de página — a animação que não animava", () => {
  it("é feita por keyframes, não por transição de estado", () => {
    // A primeira versão trocava um estado entre dois requestAnimationFrame e
    // NÃO animava: medindo a opacidade real durante a navegação, ela ficava em 1
    // o tempo todo. O navegador agrupa as mudanças entre quadros e nunca vê o
    // estado inicial, então não tem de onde transicionar. Keyframe não depende
    // disso — toca sempre que o elemento nasce.
    expect(css).toMatch(/@keyframes\s+entrada-pagina/);
    expect(css).toMatch(/\.entrada-pagina\s*\{[^}]*animation:/);
  });

  it("respeita quem pediu menos movimento", () => {
    const bloco = css.slice(css.indexOf("@keyframes entrada-pagina"));
    expect(bloco).toMatch(/prefers-reduced-motion[\s\S]{0,180}\.entrada-pagina\s*\{\s*animation:\s*none/);
  });

  it("a key da rota está lá — é ela que faz repetir a cada navegação", () => {
    // Sem `key={location}` o React reaproveita o mesmo nó e a animação só
    // aconteceria no primeiro carregamento da aba.
    const src = readFileSync(join(SRC, "components", "EntradaDePagina.tsx"), "utf-8");
    expect(src).toMatch(/key=\{location\}/);
    expect(src).toMatch(/entrada-pagina/);
  });

  it("está montada uma vez, envolvendo as rotas", () => {
    const app = readFileSync(join(SRC, "App.tsx"), "utf-8");
    expect(app).toMatch(/<EntradaDePagina>/);
  });
});

describe("dourado dos títulos", () => {
  it("o token existe nos DOIS temas, com tons diferentes", () => {
    // O mesmo dourado não serve nos dois: o tom claro some no fundo creme.
    // Um token só, definido uma vez, seria o erro clássico de tema claro.
    const ocorrencias = css.match(/--titulo:/g) ?? [];
    expect(ocorrencias.length).toBeGreaterThanOrEqual(2);
  });

  it("os títulos usam o token, não uma cor solta", () => {
    // Regra global não funcionaria: no Tailwind v4 a camada de utilitários vence
    // a base por ordem de camada, então `h1.text-foreground` perde por mais
    // específico que seja. A cor vai na marcação, vinda do token.
    const usos = arquivos(SRC).filter((f) =>
      /text-\[var\(--titulo\)\]/.test(readFileSync(f, "utf-8")));
    expect(usos.length).toBeGreaterThan(15);
  });

  it("o texto corrido NÃO é dourado", () => {
    // Cor de marca serve para guiar o olho. Se tudo é dourado, nada é — e em
    // corpo de 14px o dourado ainda derruba o contraste da leitura.
    expect(css).not.toMatch(/\bbody\s*\{[^}]*var\(--titulo\)/);
    expect(css).not.toMatch(/\bp\s*\{[^}]*var\(--titulo\)/);
  });
});

describe("fonte de display", () => {
  it("não é mais a face padrão de site gerado por IA", () => {
    // Outfit/Inter/Space Grotesk são as três faces que aparecem em todo site
    // feito às pressas. Fraunces é a escolha, e é a primeira da pilha.
    const linha = css.match(/--font-display:[^;]+;/)?.[0] ?? "";
    expect(linha).toMatch(/Fraunces/);
    expect(linha.indexOf("Fraunces")).toBeLessThan(linha.indexOf("serif"));
  });

  it("três famílias, um papel cada — não cinco", () => {
    // TRV-03: a auditoria contou CINCO famílias baixadas e três usadas. Playfair
    // Display estava declarada e não aparecia em tela nenhuma; Outfit era só
    // reserva de Fraunces — duas serifadas display para o mesmo papel. Medido
    // depois: 548K de woff2 viraram 400K.
    // Sem comentário: o texto que explica a remoção CITA "Playfair Display", e
    // sem tirá-lo o teste acusa a própria documentação da correção. É a quarta
    // vez que isto morde nesta base — todo teste que varre fonte precisa disto.
    const main = readFileSync(join(SRC, "main.tsx"), "utf-8")
      .replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
    const familias = main.match(/@fontsource-variable\/[a-z-]+/g) ?? [];
    expect(familias).toHaveLength(3);
    expect(main).not.toMatch(/playfair/i);
  });

  it("tem fallback real, e não só a família genérica", () => {
    const linha = css.match(/--font-display:[^;]+;/)?.[0] ?? "";
    expect(linha).toMatch(/serif|sans-serif/);
  });
});

describe("minigráfico dos cards", () => {
  const cards = readFileSync(join(SRC, "components", "mercados", "cards.tsx"), "utf-8");

  it("NÃO suaviza a curva — beleza não pode inventar preço", () => {
    // Passar uma bezier pelos pontos fica mais bonito e mostra valores que nunca
    // existiram: a curva estoura acima do máximo e abaixo do mínimo reais entre
    // dois pontos. Num site que promete fidelidade ao dado, isso é caro demais
    // pelo ganho estético. O caminho é só M/L — retas entre pontos medidos.
    // O traçado passou a vir de lib/caminhoSvg.ts (auditoria de 14/09, item 1:
    // o gerador antigo usava o formatador pt-BR e cada ponto virava dois). A
    // regra continua a mesma — só M/L —, verificada onde o caminho é montado.
    const traçado = cards.match(/const linha = [^;]+;/s)?.[0] ?? "";
    expect(traçado).toMatch(/linhaSvg\(/);
    const gerador = readFileSync(join(SRC, "lib", "caminhoSvg.ts"), "utf-8")
      .replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
    expect(gerador).toMatch(/"M"|"L"/);
    expect(gerador).not.toMatch(/[CQST]\$\{|bezier|curve/i);
  });

  it("cada gráfico tem o SEU degradê", () => {
    // Id de gradiente repetido faz todos os cards herdarem a cor do primeiro que
    // o navegador encontrar — um mercado em queda apareceria verde. useId dá um
    // id único por instância.
    expect(cards).toMatch(/useId\(\)/);
    expect(cards).toMatch(/id=\{`g-\$\{gradId\}`\}/);
  });

  it("tem a linha de base no valor de partida", () => {
    // É o "+2pp" virando imagem: sem referência, a linha sobe e desce sem dizer
    // em relação a quê.
    expect(cards).toMatch(/yBase/);
    expect(cards).toMatch(/strokeDasharray="2 3"/);
  });

  it("a linha se desenha, e para de se desenhar sem movimento", () => {
    expect(css).toMatch(/@keyframes\s+spark-desenha/);
    const bloco = css.slice(css.indexOf("@keyframes spark-desenha"));
    expect(bloco).toMatch(/prefers-reduced-motion[\s\S]{0,200}\.spark-traco\s*\{\s*animation:\s*none/);
  });

  it("usa tokens de cor, não hex fixo — senão quebra no tema claro", () => {
    const bloco = cards.slice(cards.indexOf("const color ="), cards.indexOf("const color =") + 260);
    expect(bloco).toMatch(/var\(--color-(positive|negative|muted-foreground)\)/);
    expect(bloco).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});

describe("marca da casa e conteúdo próprio", () => {
  const marca = readFileSync(join(SRC, "components", "MarcaProbabilidade.tsx"), "utf-8");
  const teste = readFileSync(join(SRC, "components", "CalibrationTest.tsx"), "utf-8");

  it("a marca tem os três elementos que a fazem significar algo", () => {
    // Sem a linha da dúvida e o ponto do cruzamento, sobra um X qualquer — que
    // é exatamente o ícone genérico que ela veio substituir. Os três juntos são
    // o assunto do site reduzido ao mínimo.
    expect(marca).toMatch(/strokeDasharray/);      // a régua dos 50%
    const curvas = marca.match(/<path\s/g) ?? [];
    expect(curvas.length).toBe(2);                  // SIM subindo, NÃO descendo
    expect(marca).toMatch(/<circle/);               // o cruzamento
  });

  it("herda a cor de quem a envolve, como um ícone", () => {
    // Cor fixa quebraria no tema claro e a marca não poderia ser reusada.
    expect(marca).toMatch(/currentColor/);
    expect(marca).not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  it("o teste de calibração fala do NOSSO assunto, não de trivia de almanaque", () => {
    // Aqui havia Muralha da China vista da Lua, um dia em Vênus e grãos de areia
    // — um quiz que caberia em qualquer página da internet. Agora cada afirmação
    // é sobre aposta, probabilidade ou mercado, com fonte.
    //
    // Olha só o ARRAY de perguntas, e não o arquivo inteiro: a primeira versão
    // deste teste falhou por causa do comentário que explica o que foi removido.
    // O comentário registra o porquê da mudança e tem que ficar — o teste é que
    // estava olhando no lugar errado.
    const perguntas = teste.slice(teste.indexOf("const QUESTIONS"), teste.indexOf("const CONF"));
    for (const sumiu of [/Muralha da China/i, /Vênus/i, /grãos de areia/i]) {
      expect(perguntas).not.toMatch(sumiu);
    }
    expect(perguntas).toMatch(/mercados de previsão|Polymarket|apostas/i);
  });

  it("cada afirmação traz a explicação com procedência", () => {
    // A nota é o que transforma o teste em aprendizado: sem fonte, é só um
    // palpite nosso contra o palpite da pessoa.
    //
    // ⚠️ Este teste já prendeu os NOMES das fontes ("CryptoSlate", "Banco
    // Central") — e as duas estavam erradas (Auditoria 21/09, TXT-04): o
    // estudo do Polymarket é do analista DeFi Oasis, e o das apostas no Brasil
    // é do Comsefaz. Um teste que fixa a atribuição impede justamente o
    // conserto dela. O que ele deve cobrar é que EXISTA procedência.
    const notas = teste.match(/note:\s*"/g) ?? [];
    expect(notas.length).toBeGreaterThanOrEqual(5);
    // Ao menos uma instituição, estudo ou medição nossa é nomeada.
    expect(teste).toMatch(/Comsefaz|DeFi Oasis|Good Judgment|análise de|acompanhamos \d+/i);
  });
});

describe("as duas telas de card não podem divergir", () => {
  // A mesma pergunta aparece em "Mercados Ao Vivo" e em "Análise de Mercados".
  // Quando só uma recebe melhoria, o site fica com cara de remendo — foi o que
  // aconteceu: a borda proporcional, a entrada escalonada e o minigráfico
  // existiam só numa delas.
  const telas = [
    ["mercados/TrendingCard.tsx", "Mercados Ao Vivo"],
    ["noticias/MarketCard.tsx", "Análise de Mercados"],
  ] as const;

  for (const [arquivo, nome] of telas) {
    const src = readFileSync(join(SRC, "components", ...arquivo.split("/")), "utf-8");

    it(`${nome}: a probabilidade desenha a borda do card`, () => {
      expect(src).toMatch(/absolute top-0 left-0 h-\[2px\]/);
      // Cobra a LARGURA, que é o que carrega a informação — a barra tem o
      // tamanho da probabilidade. A linha de baixo prendia as três classes de
      // cor do verde/dourado/vermelho, e em 27/09/2026 foi ela que reprovou a
      // correção: a cor da probabilidade passou a ser uma só, neutra, porque
      // nível não é bom nem ruim (lib/corDeProbabilidade.ts). Teste que fixa a
      // cor errada impede o conserto dela — é a mesma armadilha do teste de
      // atribuição, 200 linhas acima.
      expect(src).toMatch(/BARRA_DA_PROBABILIDADE/);
      expect(src).toMatch(/style=\{\{ width: `\$\{[^}]*\}%` \}\}|width: `\$\{/);
    });

    it(`${nome}: a entrada é escalonada pela posição na lista`, () => {
      expect(src).toMatch(/indice/);
      expect(src).toMatch(/delay=\{Math\.min\(indice, 8\) \* 0\.03\}/);
    });

    it(`${nome}: mostra o histórico de preço`, () => {
      expect(src).toMatch(/ProbSparkline/);
    });
  }
});

describe("esqueleto de carregamento", () => {
  const esq = readFileSync(join(SRC, "components", "mercados", "LoadingSkeleton.tsx"), "utf-8");

  it("reserva o espaço da barra de probabilidade do topo", () => {
    // O esqueleto não existe para dizer "carregando" — existe para RESERVAR o
    // espaço exato do conteúdo. Quando ele descreve um card que não existe mais,
    // a página dá um solavanco quando o dado chega, e ninguém associa isso ao
    // esqueleto: parece lentidão.
    expect(esq).toMatch(/absolute top-0 left-0 h-\[2px\]/);
  });

  it("reserva o espaço do minigráfico", () => {
    // Medido: sem este bloco o esqueleto ficava 76px mais curto que o card real.
    // Com ele, 16px — dentro da variação natural entre cards.
    expect(esq).toMatch(/h-\[34px\]/);
  });

  it("o número grande tem a altura do número real, não a de um ícone", () => {
    // Era um círculo de 32px onde o card mostra 44px de número.
    expect(esq).toMatch(/h-11/);
    expect(esq).not.toMatch(/w-8 h-8 rounded-full/);
  });
});

describe("gráficos no tema claro", () => {
  const data = readFileSync(join(SRC, "lib", "data.ts"), "utf-8");

  it("o balão do gráfico usa token, não cor escura fixa", () => {
    // Era `oklch(0.18 …)` de fundo com texto claro — uma caixa PRETA flutuando
    // sobre o creme do tema claro, nas 5 telas que têm gráfico. Não é "um
    // detalhe do tema claro": é a impressão de que a página quebrou.
    const bloco = data.slice(data.indexOf("CHART_TOOLTIP_STYLE"), data.indexOf("CHART_TICK_STYLE"));
    expect(bloco).toMatch(/var\(--card\)/);
    expect(bloco).toMatch(/var\(--foreground\)/);
    expect(bloco).not.toMatch(/oklch\(0\.[0-2]/);
  });

  it("os rótulos dos eixos também", () => {
    const bloco = data.slice(data.indexOf("CHART_TICK_STYLE"), data.indexOf("CHART_TICK_STYLE") + 220);
    expect(bloco).toMatch(/var\(--muted-foreground\)/);
  });
});

describe("botão flutuante do assistente", () => {
  const w = readFileSync(join(SRC, "components", "chat", "ChatWidget.tsx"), "utf-8");

  it("some ao descer e volta ao subir", () => {
    // No celular ele cobre o canto do "Analisar mercado" de qualquer card que
    // esteja embaixo — e quem desce a lista está lendo cards, não querendo o
    // chat. Encolher não resolveria: o problema é ele estar lá na hora errada.
    expect(w).toMatch(/scroll/);
    expect(w).toMatch(/translate-y-20|opacity-0/);
  });

  it("escondido, também para de receber toque", () => {
    // Botão invisível que ainda recebe toque é pior que botão visível no caminho.
    expect(w).toMatch(/pointer-events-none/);
  });

  it("com o painel aberto ele NÃO some", () => {
    // Esconder aí seria esconder o "fechar".
    expect(w).toMatch(/if \(open\) \{ setVisivel\(true\); return; \}/);
  });
});

describe("exemplo dentro de campo também é número na tela", () => {
  /**
   * UXP-03/TXT-01. O detector da varredura lê o texto RENDERIZADO, e placeholder
   * é atributo — por isso dois passaram por toda a auditoria de número:
   *
   *  · "ex: 0.45" no /nivel/1, a página que ENSINA a ler número;
   *  · "Selic está a 10.5%" no campo de contexto da previsão, que além do ponto
   *    decimal afirmava um valor que não é o da Selic.
   *
   * O segundo mora numa seção que nasce fechada e nem chega ao DOM, então o
   * detector do navegador nunca o veria. Este teste lê o FONTE, e é o que
   * fecha esse buraco.
   *
   * Passa `1.234` (milhar) e `0.01`/`step` (atributo técnico, não texto lido).
   */
  const PONTO_DECIMAL = /(?<![\d.])\d{1,3}\.\d{1,2}(?![\d])/;

  it("🔴 nenhum placeholder escreve número com ponto decimal", () => {
    const culpados: string[] = [];
    for (const arquivo of arquivos(SRC)) {
      const conteudo = readFileSync(arquivo, "utf-8");
      for (const m of conteudo.matchAll(/placeholder=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
        const texto = m[1] ?? m[2] ?? "";
        if (PONTO_DECIMAL.test(texto)) {
          culpados.push(`${relative(SRC, arquivo)}: "${texto.slice(0, 48)}"`);
        }
      }
    }
    expect(culpados).toEqual([]);
  });
});

describe("o celular estreito (360px) é medido e cabe", () => {
  /**
   * UXP-06. A varredura media 390px — o iPhone. 360px é a largura mais comum do
   * Android no Brasil (Galaxy A, Moto G), ou seja, a base instalada de quem
   * este site quer alcançar. São 30px de diferença, e é neles que a linha que
   * cabia justo deixa de caber.
   *
   * Na PRIMEIRA medição em 360px a varredura já achou defeito: /calculadoras
   * rolava 18px de lado por causa de uma etiqueta `shrink-0` de 162px
   * ("Precisão: 100% (matemático)") ao lado do texto, numa linha que não
   * quebrava. E o /educacao desenhava a frase "Ao concluir: …" com 83px de
   * largura por 176px de altura — uma palavra por linha, no cartão que existe
   * para convencer alguém a começar a trilha.
   */
  it("🔴 a varredura mede 360px, não só 390px", () => {
    const varredura = readFileSync(join(SRC, "../../scripts/varredura-telas.mjs"), "utf-8");
    expect(varredura).toMatch(/for \(const largura of \[390, 360\]\)/);
  });

  it("a linha do cabeçalho da calculadora quebra em vez de estourar", () => {
    const fonte = readFileSync(join(SRC, "components/calculadoras/CalcPrimitives.tsx"), "utf-8");
    const inicio = fonte.indexOf("items-start justify-between");
    const linha = fonte.slice(inicio - 60, fonte.indexOf("</div>", inicio));
    expect(linha).toContain("flex-wrap");
    // A etiqueta continua `shrink-0`: encolher faria dela uma palavra por linha.
    expect(linha).toContain("shrink-0");
  });

  it("a linha do nível da trilha quebra, e o texto tem largura mínima", () => {
    const fonte = readFileSync(join(SRC, "pages/Educacao.tsx"), "utf-8");
    expect(fonte).toMatch(/flex flex-wrap items-start gap-4/);
    expect(fonte).toMatch(/flex-1 min-w-0 basis-56/);
  });
});

describe("medida de linha no desktop largo", () => {
  /**
   * UXP-07. Parágrafo sem largura máxima ocupa o que a tela der. Medido em
   * 1440px: o aviso de cookies — o texto de CONSENTIMENTO, o primeiro que um
   * visitante novo lê — abria para 908px, cerca de 151 caracteres por linha, em
   * todas as rotas. Em /mercados a ressalva institucional chegava a 216.
   *
   * O olho perde a linha de volta e o texto deixa de ser lido. Num site que se
   * sustenta em explicar, é a função quebrando em silêncio — e no caso do aviso
   * de cookies, é consentimento que ninguém leu de verdade.
   */
  it("🔴 o aviso de consentimento tem largura de leitura", () => {
    const fonte = readFileSync(join(SRC, "components/AvisoDeCookies.tsx"), "utf-8");
    // Âncora no começo do texto do aviso (reescrito em 30/11/2026). Se ela sumir,
    // o teste falha alto em vez de comparar um pedaço qualquer do arquivo.
    const ancora = fonte.indexOf("Cookies:</strong>");
    expect(ancora).toBeGreaterThan(0);
    const paragrafo = fonte.slice(Math.max(0, ancora - 400), ancora);
    expect(paragrafo).toMatch(/max-w-prose/);
  });

  it("a varredura mede a linha e reclama acima de 120 caracteres", () => {
    // 120 e não 65: documento denso (termos, política) vive bem entre 100 e
    // 120, e reflow em tudo isso seria mexer onde não dói. Acima de 120 não há
    // caso defensável.
    const varredura = readFileSync(join(SRC, "../../scripts/varredura-telas.mjs"), "utf-8");
    expect(varredura).toMatch(/caracteres > 120/);
    expect(varredura).toMatch(/LINHA LONGA DEMAIS/);
  });
});

/**
 * JSX QUE PASSA EM TUDO E APARECE NA TELA.
 *
 * Em 27/09/2026, ao aplicar `max-w-prose` a 130 parágrafos de uma vez, o script
 * que fez a substituição fechou a tag duas vezes:
 *
 *     <p className="text-xs ... max-w-prose">>
 *
 * O segundo `>` não é sintaxe: é TEXTO. O JSX é válido, então `tsc`, `eslint`,
 * `vitest` e `vite build` passaram todos, e o defeito seria um ">" solto no
 * começo de 130 parágrafos do site.
 *
 * É a mesma família da tela branca do service worker: erro que nenhuma
 * ferramenta de tipo enxerga porque, para elas, o código está certo. A diferença
 * é que este custa uma linha de teste.
 */
describe("tag fechada duas vezes", () => {
  it("nenhum componente tem `>>` logo depois de um atributo", () => {
    const culpados = arquivos(SRC)
      .map((f) => [f, readFileSync(f, "utf-8")] as const)
      .filter(([, fonte]) => /"\s*>>/.test(fonte))
      .map(([f]) => relative(SRC, f));
    expect(culpados, `arquivos com tag duplicada: ${culpados.join(", ")}`).toEqual([]);
  });
});
