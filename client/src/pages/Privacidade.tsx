/**
 * Política de Privacidade (LGPD) — JLB Analytics
 *
 * VERSÃO 2.0 (30/11/2026). O que mudou e por quê, item a item:
 *
 *  · A lista do que fica no aparelho passou de 3 para 24 itens, e agora sai de
 *    lib/armazenamentoDeclarado.ts — a mesma lista que um teste confere contra o
 *    código. O Guia de Cookies da ANPD pede nome, finalidade e duração de cada um.
 *  · "Para mudar de ideia, limpe os dados do navegador" virou um botão. Revogar
 *    tem que ser tão fácil quanto consentir.
 *  · Cada finalidade ganhou a sua base legal, em vez de "as bases seguem o art.
 *    7º" — o art. 9º manda informar finalidade, forma e duração de cada uso.
 *  · "Encarregado (DPO)" sem nome contrariava a Resolução CD/ANPD nº 18/2024
 *    (quem indica encarregado divulga a identidade dele). Como agente de pequeno
 *    porte (Resolução CD/ANPD nº 2/2022), o site pode não indicar — e precisa
 *    manter o canal, que é o que o texto agora diz.
 *  · A transferência internacional ganhou os itens que a Resolução CD/ANPD nº
 *    19/2024 (art. 17, § 2º) pede em linguagem simples.
 *  · Os prazos de 12 e 24 meses existiam só no texto. Agora uma rotina diária os
 *    executa (server/lib/retencao.ts), e um teste prende os dois números.
 *  · A ANPD passou a se chamar Agência Nacional de Proteção de Dados (Lei nº
 *    15.352/2026).
 */
import PageHeader from "@/components/PageHeader";
import { useSEO } from "@/hooks/useSEO";
import { abrirPreferenciasDeCookies } from "@/lib/cookies";
import { ARMAZENAMENTO, ROTULO_DA_CATEGORIA, type Categoria } from "@/lib/armazenamentoDeclarado";

/** Mudou o texto, muda a VERSÃO — ver o histórico na última seção. */
const VERSAO = "2.0";
const UPDATED = "30 de novembro de 2026";
const EMAIL = "contato.jlbanalytics@gmail.com";

function Section({ id, n, title, children }: { id: string; n: string; title: string; children: React.ReactNode }) {
  return (
    // `scroll-mt-20`: a barra do topo é fixa e cobriria o título ao chegar pela âncora.
    <section id={id} className="space-y-3 scroll-mt-20">
      <h2 className="text-lg font-display font-semibold text-[var(--titulo)]">{n}. {title}</h2>
      <div className="text-[15px] text-muted-foreground leading-relaxed space-y-3">{children}</div>
    </section>
  );
}

const Email = () => <a href={`mailto:${EMAIL}`} className="text-gold underline underline-offset-2 decoration-gold/40 hover:decoration-gold break-all">{EMAIL}</a>;
const F = ({ children }: { children: React.ReactNode }) => <strong className="text-foreground">{children}</strong>;

/** Uma linha do "o que, para quê, com que base" — em bloco, para caber no celular. */
function Uso({ oQue, paraQue, base }: { oQue: React.ReactNode; paraQue: React.ReactNode; base: string }) {
  return (
    <li className="rounded-xl border border-border p-4">
      <p className="text-foreground font-medium">{oQue}</p>
      <dl className="mt-2 grid grid-cols-1 sm:grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground/80">Para quê</dt>
        <dd>{paraQue}</dd>
        <dt className="text-muted-foreground/80">Base legal</dt>
        <dd>{base}</dd>
      </dl>
    </li>
  );
}

const SUMARIO: Array<[string, string]> = [
  ["controlador", "Quem cuida dos seus dados"],
  ["dados", "O que tratamos, para quê e com que base"],
  ["compartilhamento", "Com quem compartilhamos"],
  ["transferencia", "Dados fora do Brasil"],
  ["cookies", "Cookies e o que fica no seu aparelho"],
  ["retencao", "Por quanto tempo guardamos"],
  ["seguranca", "Segurança e incidentes"],
  ["direitos", "Seus direitos e como usá-los"],
  ["ia", "Inteligência artificial e decisões automáticas"],
  ["menores", "Crianças e adolescentes"],
  ["versoes", "Mudanças nesta política"],
];

const ORDEM: Categoria[] = ["essencial", "preferencia", "medicao"];

export default function Privacidade() {
  useSEO("Política de Privacidade", "Como a JLB Analytics trata seus dados: o que coletamos, para quê, com quem compartilhamos, por quanto tempo e como exercer seus direitos (LGPD).");

  return (
    <div>
      <PageHeader title="Política de Privacidade" subtitle="Como tratamos os seus dados, em português claro — conforme a LGPD (Lei nº 13.709/2018)." />
      <div className="container py-10 md:py-12">
        <div className="max-w-3xl">
          {/* "Texto revisado em", e não "última atualização": o fundador leu a
              data desta linha como a última atualização do SITE (30/11/2026). É
              a data do texto jurídico — os dados mudam todo dia. */}
          <p className="text-xs text-muted-foreground mb-6">Versão {VERSAO} deste texto · revisado em {UPDATED}</p>

          {/* O resumo vem antes de tudo: é o que a maioria lê, e precisa bastar. */}
          <div className="rounded-2xl border border-border bg-card p-5 md:p-6 mb-8">
            <h2 className="text-base font-semibold text-foreground">Em 30 segundos</h2>
            <ul className="mt-3 space-y-2 text-[15px] text-muted-foreground leading-relaxed list-disc pl-5">
              <li>Coletamos o mínimo: o e-mail da conta, o que você cria no site e — só se você deixar — uma medição anônima de uso.</li>
              <li><F>Não vendemos dados</F>, não temos publicidade e não usamos rastreador de terceiro.</li>
              <li>O texto que você manda para a IA analisar é processado por um provedor de IA, fora do Brasil.</li>
              <li>Você pode ver, corrigir, levar ou apagar os seus dados. Excluir a conta é um botão no Perfil.</li>
              <li>Qualquer dúvida: <Email />.</li>
            </ul>
          </div>

          <nav aria-label="Nesta página" className="mb-10">
            <p className="text-sm font-semibold text-foreground mb-2">Nesta página</p>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm list-decimal pl-5">
              {SUMARIO.map(([id, titulo]) => (
                <li key={id}><a href={`#${id}`} className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">{titulo}</a></li>
              ))}
            </ol>
          </nav>

          <div className="space-y-10">
            <Section id="controlador" n="1" title="Quem cuida dos seus dados">
              <p>A <F>JLB Analytics</F> é a <F>controladora</F> dos dados pessoais tratados nesta plataforma: é quem decide para que e como eles são usados.</p>
              <p>Somos um <F>agente de tratamento de pequeno porte</F> (Resolução CD/ANPD nº 2/2022). Por isso a lei não nos obriga a indicar um encarregado de dados — mas mantemos um canal direto, que atende os pedidos de quem tem dados aqui e as comunicações da Agência Nacional de Proteção de Dados (ANPD): <Email />.</p>
            </Section>

            <Section id="dados" n="2" title="O que tratamos, para quê e com que base">
              <p>“Base legal” é o motivo que a LGPD aceita para cada uso (art. 7º). Usamos quatro: <F>execução do contrato</F> (o que é preciso para o serviço que você pediu funcionar), <F>consentimento</F> (só com a sua permissão, que você pode retirar), <F>legítimo interesse</F> (um interesse nosso que não passa por cima dos seus direitos) e <F>obrigação legal</F>.</p>
              <ul className="space-y-3">
                <Uso oQue="Sua conta: e-mail e senha (o Supabase guarda só uma versão embaralhada dela, que não dá para desfazer) — ou, se entrar com o Google, o e-mail, o nome e a foto da conta Google"
                  paraQue="Criar a conta e deixar você entrar." base="Execução do contrato (art. 7º, V)" />
                <Uso oQue="O aceite dos Termos: a data e a versão aceita"
                  paraQue="Saber exatamente o que foi aceito, se um dia houver dúvida." base="Exercício regular de direitos (art. 7º, VI)" />
                <Uso oQue="O que você cria: previsões, progresso na trilha, pontos, banca simulada, duelos, mercados seguidos e o nome que aparece no ranking"
                  paraQue="Prestar o serviço — guardar o seu histórico e mostrar a sua calibração." base="Execução do contrato (art. 7º, V)" />
                <Uso oQue="A cota de IA: quantas análises a conta fez no mês e uma impressão digital (hash) do e-mail normalizado — sem pontos e sem o trecho depois do “+”"
                  paraQue="Fazer a cota grátis valer por pessoa, e não por conta. Do hash não dá para recuperar o e-mail, e ele não serve para mais nada."
                  base="Legítimo interesse em impedir o abuso do plano gratuito (art. 7º, IX)" />
                <Uso oQue="O texto que você envia para a IA: perguntas no chat e pedidos de análise"
                  paraQue="Gerar a resposta que você pediu. O texto vai para um provedor de IA (seção 3)." base="Execução do contrato (art. 7º, V)" />
                <Uso oQue="A avaliação 👍/👎 de uma resposta do chat, junto com a pergunta e a resposta daquela conversa (e a sua conta, se você estiver conectado)"
                  paraQue="Descobrir onde a IA erra." base="Legítimo interesse em melhorar o serviço (art. 7º, IX)" />
                <Uso oQue="Alertas no navegador: o endereço técnico de entrega do seu navegador, as chaves de criptografia que ele gera e os mercados que você segue"
                  paraQue="Avisar quando um mercado que você segue se mexe." base="Consentimento — a permissão que você dá no navegador (art. 7º, I)" />
                <Uso oQue="E-mails que você pediu (resumo semanal, alertas) e a lista de espera do Premium (e-mail e data)"
                  paraQue="Mandar o que você pediu; na lista de espera, só avisar quando o preço sair." base="Consentimento (art. 7º, I)" />
                <Uso oQue="Medição de uso: identificador aleatório, página e ação, o site de onde você veio (só o endereço do site, como “google.com”), data e hora"
                  paraQue="Saber quais telas as pessoas usam e onde desistem. Só acontece se você aceitar."
                  base="Consentimento (art. 7º, I)" />
                <Uso oQue="Segurança: o endereço IP de cada pedido, guardado por poucos minutos na memória do servidor — e anotado no registro do servidor só quando há atividade suspeita"
                  paraQue="Limitar abusos e bloquear ataques." base="Legítimo interesse e dever de segurança (arts. 7º, IX, e 46)" />
                <Uso oQue="Pagamento, quando o Premium estiver à venda: o plano e o identificador de cliente no Stripe — os dados do cartão ficam com o Stripe, nunca conosco"
                  paraQue="Cobrar e manter a assinatura." base="Execução do contrato e obrigação legal fiscal (art. 7º, V e II)" />
              </ul>
              <p>Não coletamos dado financeiro de apostas reais: a plataforma é educativa e a banca é simulada. Também <F>não registramos o seu endereço de IP</F> para contar a cota de IA ou para a medição de uso.</p>
            </Section>

            <Section id="compartilhamento" n="3" title="Com quem compartilhamos">
              <p>Só com quem viabiliza o serviço (os “operadores”), e só o necessário:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><F>Supabase</F> — login e banco de dados.</li>
                <li><F>Render</F> — hospedagem do site e do servidor: tudo o que o site recebe passa por ele.</li>
                <li><F>Anthropic (Claude), Google (Gemini) e Groq</F> — processam o texto das análises de IA, em cadeia: se o primeiro não responde, o pedido segue para o seguinte, e é ele que recebe o que você escreveu. Hoje, na prática, o Google é quem mais atende.</li>
                <li><F>Stripe</F> — pagamentos do Premium, quando houver.</li>
                <li><F>Provedor de e-mail</F> — só para os e-mails que você pediu.</li>
              </ul>
              <p><F>Um aviso honesto sobre os planos gratuitos de IA.</F> Usamos camadas gratuitas desses provedores, e os termos de alguns deles permitem que o conteúdo enviado seja usado para treinar os modelos. Por isso a regra da casa: <F>não escreva dado pessoal, sigiloso ou de terceiros</F> nos campos de análise e no chat.</p>
              <p>As cotações do Polymarket, do Kalshi e do Manifold são buscadas pelo nosso servidor: o seu navegador não conversa com essas plataformas, e elas não recebem nada sobre você.</p>
              <p>Também entregamos dados a autoridades quando a lei ou um juiz obrigar. <F>Não vendemos dados pessoais</F> e não os compartilhamos com anunciantes.</p>
            </Section>

            <Section id="transferencia" n="4" title="Dados fora do Brasil">
              <p>Todos os operadores da seção 3 ficam nos <F>Estados Unidos</F>. Isso é uma <F>transferência internacional</F> de dados (art. 33 da LGPD) — os seus dados são tratados fora do Brasil. Em linguagem direta:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><F>Quais dados e para quê:</F> os da conta e o que você cria (Supabase e Render, para o site funcionar); o texto que você manda para análise (provedores de IA, para responder); dados de pagamento (Stripe, quando houver).</li>
                <li><F>Por quanto tempo:</F> pelos prazos da seção 6. Os provedores de IA processam o texto para responder e seguem as próprias regras de retenção.</li>
                <li><F>Com que fundamento:</F> a transferência é necessária para prestar o serviço que você pediu (art. 33, IX), e é feita com operadores que assumem, em contrato, compromissos de proteção dos dados.</li>
                <li><F>Responsabilidade:</F> nós respondemos perante você e a ANPD; os operadores respondem pelo que fizerem fora das nossas instruções (art. 42).</li>
                <li><F>Seus direitos:</F> os mesmos da seção 8, inclusive reclamar à ANPD. Se quiser saber quais garantias cada provedor oferece, peça pelo canal de privacidade — respondemos em até 15 dias.</li>
              </ul>
            </Section>

            <Section id="cookies" n="5" title="Cookies e o que fica no seu aparelho">
              <p><F>Começando pelo que não fazemos:</F> não usamos cookie de publicidade, rastreador de terceiro, pixel de rede social nem nada que siga você para fora deste site.</p>
              <p>O site também <F>não grava cookies</F> no sentido técnico: tudo fica no armazenamento local do navegador. A regra, porém, é a mesma dos cookies — e a escolha também. São três grupos:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><F>Essencial</F> — sem isso o site não funciona (o login, por exemplo). Não depende de permissão.</li>
                <li><F>Preferência sua</F> — só existe porque você usou o recurso (tema, filtros, previsões). Fica no seu aparelho.</li>
                <li><F>Medição (opcional)</F> — só com a sua permissão. É desligada por padrão.</li>
              </ul>

              <div className="rounded-xl border border-gold/30 bg-gold/5 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <p className="flex-1 text-sm"><F>A escolha é sua e muda quando você quiser.</F> Recusar apaga o identificador na hora. Enquanto você não responde ao aviso, não medimos nada.</p>
                <button type="button" onClick={() => abrirPreferenciasDeCookies()}
                  className="shrink-0 px-4 py-2.5 rounded-xl text-sm font-semibold border border-border text-foreground hover:bg-secondary/40 transition-colors">
                  Preferências de cookies
                </button>
              </div>

              {ORDEM.map((categoria) => (
                <div key={categoria}>
                  <h3 className="text-base font-semibold text-foreground mt-6 mb-2">{ROTULO_DA_CATEGORIA[categoria]}</h3>
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {ARMAZENAMENTO.filter((i) => i.categoria === categoria).map((i) => (
                      <li key={i.nome} className="p-3.5">
                        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <code className="text-[13px] text-foreground break-all">{i.nome}</code>
                          <span className="text-xs text-muted-foreground">{i.onde}</span>
                        </p>
                        <p className="mt-1 text-sm">{i.paraQue}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">Dura: {i.duracao}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Section>

            <Section id="retencao" n="6" title="Por quanto tempo guardamos">
              <ul className="list-disc pl-5 space-y-2">
                <li><F>Conta e o que você criou:</F> enquanto a conta existir. Ao excluir a conta (Perfil → Excluir conta), apagamos na hora da base em uso; cópias de segurança do provedor, quando existem, expiram em até 30 dias. Uma exceção, explicada na própria tela de exclusão: previsões já resolvidas que entraram no histórico público saem do seu nome, mas a contagem agregada permanece — apagar resultado depois de saber o desfecho seria esconder erro.</li>
                <li><F>Avaliações 👍/👎 do chat:</F> até 12 meses, apagadas automaticamente.</li>
                <li><F>Medição de uso:</F> até 24 meses, apagada automaticamente.</li>
                <li><F>Hash do e-mail (cota):</F> enquanto a conta existir; sai junto com ela.</li>
                <li><F>Alertas no navegador:</F> enquanto a permissão estiver ativa. Se o navegador revogar, apagamos o registro no primeiro envio que falhar.</li>
                <li><F>Lista de espera e e-mails:</F> até você pedir para sair, ou até o lançamento do Premium (na lista de espera).</li>
                <li><F>IP para segurança:</F> minutos, na memória do servidor. Os provedores de hospedagem e de login guardam registros técnicos de acesso pelos prazos deles, normalmente de poucos dias.</li>
                <li><F>O que fica no seu aparelho:</F> até você apagar (seção 5).</li>
              </ul>
            </Section>

            <Section id="seguranca" n="7" title="Segurança e incidentes">
              <p>O banco só deixa cada pessoa ler as próprias linhas (RLS), as chaves de serviço ficam só no servidor, toda conexão é criptografada (HTTPS), há limite de tentativas e conferimos no cadastro se a senha já apareceu em vazamentos.</p>
              <p>Nenhuma proteção é perfeita. Se acontecer um incidente de segurança que possa trazer risco ou dano relevante a você, avisaremos você e a ANPD em até <F>3 dias úteis</F>, dizendo o que aconteceu, quais dados foram afetados e o que fazer (Resolução CD/ANPD nº 15/2024).</p>
            </Section>

            <Section id="direitos" n="8" title="Seus direitos e como usá-los">
              <p>A LGPD (art. 18) garante a você, a qualquer momento:</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>saber se tratamos dados seus e ter acesso a eles;</li>
                <li>corrigir dados incompletos, errados ou desatualizados;</li>
                <li>pedir anonimização, bloqueio ou eliminação do que for desnecessário ou excessivo;</li>
                <li>levar os seus dados para outro serviço (portabilidade);</li>
                <li>apagar os dados tratados com o seu consentimento, e retirar esse consentimento;</li>
                <li>saber com quem compartilhamos, e o que acontece se você não consentir;</li>
                <li>se opor a um tratamento feito por legítimo interesse;</li>
                <li>pedir que uma pessoa revise uma decisão automática (seção 9).</li>
              </ul>
              <p><F>Como pedir:</F> escreva para <Email /> a partir do e-mail da sua conta, para podermos conferir que é você. A confirmação simples sai na hora; a resposta completa, em até 15 dias (art. 19). Duas coisas você faz sozinho, sem pedir: <F>excluir a conta</F> (Perfil → Excluir conta) e <F>mudar a escolha sobre cookies</F> (rodapé → Preferências de cookies).</p>
              <p>Se achar que não resolvemos, você pode reclamar à <F>Agência Nacional de Proteção de Dados (ANPD)</F>, em <a href="https://www.gov.br/anpd/pt-br" target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-2 decoration-gold/40 hover:decoration-gold">gov.br/anpd</a>.</p>
            </Section>

            <Section id="ia" n="9" title="Inteligência artificial e decisões automáticas">
              <p>As análises de IA são sobre <F>mercados</F>, não sobre você: não montamos perfil de pessoas nem decidimos nada sobre você com IA.</p>
              <p>Há uma decisão automática: para a cota grátis valer por pessoa, o sistema reconhece quando duas contas usam a mesma caixa de e-mail e conta as análises juntas. Se achar que ele errou com você, peça revisão pelo canal de privacidade — uma pessoa confere (art. 20 da LGPD).</p>
            </Section>

            <Section id="menores" n="10" title="Crianças e adolescentes">
              <p>A plataforma é para <F>maiores de 18 anos</F>, e quem cria conta declara ter essa idade. Não coletamos de propósito dados de crianças e adolescentes; se soubermos que uma conta é de menor, nós a apagamos.</p>
            </Section>

            <Section id="versoes" n="11" title="Mudanças nesta política">
              <p>Quando mudarmos algo relevante — um novo uso, um novo operador, um novo dado —, avisaremos no site antes de a mudança valer, e a versão abaixo sobe.</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><F>2.0 — 30/11/2026:</F> resumo no topo; base legal de cada uso; lista completa do que fica no aparelho; central para mudar a escolha sobre cookies a qualquer momento; dados fora do Brasil explicados item a item; canal de privacidade no lugar de “encarregado” sem nome; prazos de 12 e 24 meses agora cumpridos por rotina automática.</li>
                <li><F>1.1 — 24/09/2026:</F> passou a citar Google (Gemini), Groq e Render, a transferência internacional e os prazos de retenção.</li>
                <li><F>1.0 — 09/09/2026:</F> primeira versão.</li>
              </ul>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
