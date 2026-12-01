/**
 * Termos de Uso — JLB Analytics
 *
 * VERSÃO 2.0 (30/11/2026). O que mudou e por quê:
 *
 *  · APOSTAS. A Medida Provisória nº 1.394, de 25/09/2026, proibiu no Brasil a
 *    exploração e a PUBLICIDADE de apostas de quota fixa — e o art. 16, § 1º,
 *    inclui "todo conteúdo que oferte, promova, divulgue ou facilite o acesso",
 *    sem exceção para conteúdo educativo. Em abril, o governo já tinha
 *    classificado os mercados de previsão como aposta (Resolução CMN nº 5.298 e
 *    Nota Técnica SPA/MF nº 2.958) e determinado o bloqueio de Polymarket e
 *    Kalshi. A seção 3 diz com todas as letras o que o site é e o que não é.
 *  · CANAL DE DENÚNCIAS E NOTIFICAÇÕES. O Decreto nº 12.975/2026 (que
 *    regulamenta o Marco Civil) exige de todo provedor de aplicação um canal
 *    permanente de denúncias (art. 16-A, II) e, nos termos de uso, o sistema de
 *    notificações, o devido processo e o relatório anual (art. 20-A). O ranking
 *    mostra nomes escolhidos pelas pessoas: é conteúdo de terceiro.
 *  · PLANOS PAGOS. O direito de arrependimento (7 dias, art. 49 do CDC) e o
 *    cancelamento pelo mesmo caminho da contratação estão escritos antes de
 *    existir cobrança — e não depois.
 *  · ALTERAÇÕES E FORO. "O uso continuado implica concordância" sem aviso prévio
 *    é o tipo de cláusula que o CDC (art. 51) derruba. Agora há aviso de 15 dias,
 *    e o foro é o do domicílio de quem usa (art. 101, I).
 *
 * LEG-01. Sem VERSÃO, quem volta à página não tem como saber se algo mudou desde
 * a última leitura — a data sozinha não diz se a mudança foi de vírgula ou de
 * obrigação.
 */
import PageHeader from "@/components/PageHeader";
import { Link } from "wouter";
import { useSEO } from "@/hooks/useSEO";

const VERSAO = "2.0";
const UPDATED = "30 de novembro de 2026";

/**
 * VERSÃO DO ACEITE. Sobe sempre que o texto muda de forma relevante.
 *
 * É o que dá sentido ao aceite: guardar "aceitou" sem guardar O QUE aceitou não
 * prova nada seis meses depois, quando os termos já mudaram duas vezes. A
 * gravação no cadastro registra esta string — ver lib/aceite.ts.
 */
export const VERSAO_TERMOS = "2026-11-30";

const EMAIL = "contato.jlbanalytics@gmail.com";

function Section({ id, n, title, children }: { id?: string; n: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-3 scroll-mt-20">
      <h2 className="text-lg font-display font-semibold text-[var(--titulo)]">{n}. {title}</h2>
      <div className="text-[15px] text-muted-foreground leading-relaxed space-y-3">{children}</div>
    </section>
  );
}

const F = ({ children }: { children: React.ReactNode }) => <strong className="text-foreground">{children}</strong>;
const Email = ({ assunto }: { assunto?: string }) => (
  <a href={`mailto:${EMAIL}${assunto ? `?subject=${encodeURIComponent(assunto)}` : ""}`}
    className="text-gold underline underline-offset-2 decoration-gold/40 hover:decoration-gold break-all">{EMAIL}</a>
);
const Interno = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href}><span className="text-gold underline underline-offset-2 decoration-gold/40 hover:decoration-gold">{children}</span></Link>
);

export default function Termos() {
  useSEO("Termos de Uso", "As regras de uso da JLB Analytics: o que a plataforma é e não é, conta, conteúdo, planos, cancelamento, denúncias e seus direitos.");

  return (
    <div>
      <PageHeader title="Termos de Uso" subtitle="As regras para usar a JLB Analytics — e o que você pode esperar de nós." />
      <div className="container py-10 md:py-12">
        <div className="max-w-3xl">
          {/* Data do TEXTO, não do site — ver a nota igual em Privacidade.tsx. */}
          <p className="text-xs text-muted-foreground mb-6">Versão {VERSAO} deste texto · revisado em {UPDATED}</p>

          <div className="rounded-2xl border border-border bg-card p-5 md:p-6 mb-10">
            <h2 className="text-base font-semibold text-foreground">Em 30 segundos</h2>
            <ul className="mt-3 space-y-2 text-[15px] text-muted-foreground leading-relaxed list-disc pl-5">
              <li>A JLB é <F>educação e análise</F>: não é casa de apostas, corretora nem consultoria, e não recomenda apostas.</li>
              <li>Nossas análises <F>erram</F> — e o histórico completo, com os erros, é público.</li>
              <li>É para <F>maiores de 18 anos</F>.</li>
              <li>Viu algo errado ou ilegal no site? O canal de denúncias está na seção 8.</li>
            </ul>
          </div>

          <div className="space-y-10">
            <Section n="1" title="Aceitação">
              <p>Ao usar a JLB Analytics (“plataforma”), você concorda com estes Termos e com a nossa{" "}
                <Interno href="/privacidade">Política de Privacidade</Interno>. Se não concordar, não use a plataforma.</p>
            </Section>

            <Section n="2" title="Natureza do serviço">
              <p>A JLB Analytics é uma plataforma de <F>educação e análise quantitativa</F> sobre mercados de previsão e probabilidade. <F>Não somos casa de apostas, corretora, plataforma de negociação nem consultoria de investimentos</F>, e não intermediamos transações financeiras.</p>
              <p>Todo conteúdo — modelos, probabilidades, análises de IA, estimativas e comparações com o mercado — é informativo e educativo. <F>Nada aqui é recomendação de aposta, investimento ou qualquer decisão financeira.</F> As decisões são de quem as toma.</p>
            </Section>

            <Section id="apostas" n="3" title="Apostas: o que a plataforma não faz">
              <p>No Brasil, a exploração e a publicidade de apostas de quota fixa estão proibidas pela Medida Provisória nº 1.394/2026, e os mercados de previsão estrangeiros foram tratados como aposta pelo governo, que determinou o bloqueio deles em abril de 2026. Por isso, com todas as letras:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><F>Não oferecemos, não intermediamos, não divulgamos e não facilitamos o acesso</F> a apostas de nenhum tipo.</li>
                <li>As probabilidades do Polymarket, do Kalshi e do Manifold aparecem aqui como <F>informação pública sobre o que as pessoas esperam</F> de um evento — para estudo, comparação e análise. Essas plataformas não são autorizadas a operar no Brasil.</li>
                <li><F>Não temos afiliação, parceria, link de indicação nem qualquer remuneração</F> de plataforma de apostas ou de mercado de previsão.</li>
                <li>A <F>banca simulada</F> e os <F>duelos</F> usam pontos e dinheiro fictício. Nenhum valor é depositado, apostado ou sacado, em nenhuma hipótese.</li>
              </ul>
            </Section>

            <Section n="4" title="O que a plataforma não é, e o que ela não promete">
              <p className="text-foreground/90">Esta seção existe para não deixar dúvida. Leia antes de criar conta.</p>

              <p><F>Nós erramos, e mostramos o quanto.</F> Nossas análises são probabilísticas: quando dizemos 70%, a coisa
                não acontece em 3 de cada 10 vezes — e isso não é defeito, é o que “70%” significa. O histórico completo de
                acertos e erros da nossa IA fica publicado e auditável em <Interno href="/track-record">Track Record</Interno>,
                atualizado sozinho conforme os mercados resolvem, inclusive quando erramos.</p>

              <p><F>Análise não é garantia de ganho.</F> Nenhum número, estimativa, sinal de divergência ou texto gerado por IA
                nesta plataforma garante lucro, acerto ou resultado. Mesmo uma análise correta pode terminar em prejuízo — é
                assim que probabilidade funciona.</p>

              <p><F>Não vendemos método de ganho, nem tecnologia para burlar sistema nenhum.</F> Não oferecemos, e nunca vamos
                oferecer: esquema de ganho garantido, técnica para contornar regras, limites ou segurança de casas de apostas
                ou plataformas, promessa de retorno astronômico, “robô” que aposta por você ou grupo de sinais pagos. Se você
                chegou procurando isso, esta plataforma não serve para você — e desconfie de quem oferecer.</p>

              <p><F>O que nós somos:</F> uma plataforma de EDUCAÇÃO e ANÁLISE quantitativa. Reunimos dados públicos de
                mercado, notícias e modelos estatísticos para ajudar você a pensar em probabilidades com método — e a medir a
                própria calibração ao longo do tempo. O produto é o raciocínio, não o palpite.</p>

              <p><F>Se apostar deixou de ser escolha, procure ajuda.</F> Jogo pode causar dependência. No Brasil, os
                Jogadores Anônimos atendem em{" "}
                <a href="https://jogadoresanonimos.com.br" target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-2 decoration-gold/40 hover:decoration-gold">jogadoresanonimos.com.br</a>,
                o CVV atende 24 horas pelo telefone <F>188</F>, e o CAPS da sua cidade oferece tratamento gratuito pelo SUS.</p>
            </Section>

            <Section n="5" title="Quem pode usar">
              <p>A plataforma é para pessoas com <F>18 anos ou mais</F> e plena capacidade civil. Ao criar uma conta, você declara ter 18 anos ou mais.</p>
            </Section>

            <Section n="6" title="Sua conta">
              <p>Algumas funções exigem conta. Você cuida da sua senha e responde pelo que for feito com a sua conta; se perceber uso que não foi seu, avise pelo e-mail abaixo.</p>
              <p>Você pode <F>excluir a conta quando quiser</F>, em Perfil → Excluir conta. Nós podemos suspender ou encerrar uma conta que descumpra estes Termos — dizendo o motivo e ouvindo você antes, salvo quando a lei ou a urgência do caso não permitirem.</p>
            </Section>

            <Section n="7" title="Uso aceitável">
              <p>Você concorda em não: (a) usar a plataforma para fins ilegais; (b) tentar burlar limites de uso, login ou segurança; (c) copiar em massa, raspar ou revender o conteúdo; (d) sobrecarregar o serviço com pedidos automáticos; (e) explorar falhas ou tentar descompilar o sistema; (f) publicar, no nome do seu perfil ou em qualquer campo, conteúdo ilegal, ofensivo, enganoso ou que divulgue apostas.</p>
            </Section>

            <Section id="denuncias" n="8" title="Conteúdo de usuários, denúncias e notificações">
              <p>Algumas coisas que aparecem no site são escritas por quem usa — por exemplo, o nome exibido no ranking e nos duelos. Quem publica responde pelo que publica.</p>
              <p><F>Canal de denúncias.</F> Qualquer pessoa, com ou sem conta, pode denunciar conteúdo ilegal ou que viole estes Termos pelo e-mail <Email assunto="Denúncia" />, com o assunto “Denúncia”, dizendo o endereço da página e o que está errado. O canal é permanente e não exige cadastro.</p>
              <p><F>Como tratamos.</F> Analisamos cada denúncia, retiramos o que for ilegal e avisamos quem publicou o motivo da retirada, com a chance de contestar — e respondemos a quem denunciou. Ordens de autoridades e decisões judiciais são cumpridas na forma da lei.</p>
              <p><F>Transparência.</F> Publicaremos, uma vez por ano, quantas notificações recebemos e o que foi feito com elas. A plataforma não vende anúncios nem impulsionamento de conteúdo.</p>
            </Section>

            <Section id="planos" n="9" title="Planos pagos, cancelamento e arrependimento">
              <p>Hoje a plataforma é gratuita. Quando o plano Premium estiver à venda, valem estas regras:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li>O preço, o que o plano inclui e a forma de cobrança aparecem <F>antes</F> de você pagar.</li>
                <li>A assinatura renova sozinha a cada período, até você cancelar.</li>
                <li><F>Cancelar é tão fácil quanto assinar:</F> em Perfil → Gerenciar assinatura, sem precisar falar com ninguém. O cancelamento vale a partir do período seguinte, e você mantém o acesso até o fim do que já pagou.</li>
                <li><F>Direito de arrependimento:</F> você pode desistir em até 7 dias da contratação e recebe de volta tudo o que pagou (art. 49 do Código de Defesa do Consumidor). Basta pedir pelo e-mail abaixo.</li>
                <li>Os pagamentos são processados pelo Stripe. Não vemos nem guardamos os dados do seu cartão.</li>
              </ul>
            </Section>

            <Section n="10" title="Propriedade intelectual">
              <p>A plataforma, a marca JLB Analytics, os textos, os modelos, a base de conhecimento Cérebro e o código são protegidos por direitos de propriedade intelectual. Os dados de mercado pertencem aos seus provedores (Polymarket, Kalshi, Manifold, Banco Central do Brasil, entre outros) e aparecem aqui com a fonte indicada.</p>
            </Section>

            <Section n="11" title="Dados de terceiros, inteligência artificial e disponibilidade">
              <p>Usamos dados públicos (Polymarket, Kalshi, Manifold, Banco Central do Brasil, Yahoo Finance, NewsAPI) e IA de terceiros — <F>Anthropic, Google e Groq</F>, em cadeia: quando um não responde, o pedido segue para o seguinte. A <Interno href="/privacidade">Política de Privacidade</Interno> detalha o que cada um recebe.</p>
              <p><F>Texto gerado por IA pode errar</F>, inventar ou estar desatualizado. Leia como uma opinião automatizada, não como fato. Dados de terceiros podem ter atraso, falha ou imprecisão, e não garantimos que o serviço fique no ar sem interrupção.</p>
            </Section>

            <Section n="12" title="Responsabilidade">
              <p>A plataforma é oferecida como está. Não respondemos por decisões de aposta ou de investimento tomadas a partir do conteúdo, nem por perdas que venham delas. <F>Nada nestes Termos tira direitos que o Código de Defesa do Consumidor garante a você.</F></p>
            </Section>

            <Section n="13" title="Mudanças nestes Termos">
              <p>Quando mudarmos algo relevante, avisaremos no site com pelo menos <F>15 dias de antecedência</F>, dizendo o que mudou. Se não concordar, você pode excluir a conta antes de a mudança valer. A versão e a data ficam no topo da página.</p>
            </Section>

            <Section n="14" title="Lei e foro">
              <p>Estes Termos seguem a lei brasileira. Se surgir uma disputa, fale com a gente primeiro — e você também pode usar o <a href="https://www.consumidor.gov.br" target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-2 decoration-gold/40 hover:decoration-gold">consumidor.gov.br</a>. Se for à Justiça, vale o foro do seu domicílio (art. 101, I, do Código de Defesa do Consumidor).</p>
            </Section>

            <Section n="15" title="Contato">
              <p>Dúvidas, pedidos e reclamações: <Email />.</p>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
