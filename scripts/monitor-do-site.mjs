#!/usr/bin/env node
/**
 * Monitor do site — o aviso que faltou de 24/09 a 30/11/2026.
 *
 * Nesses dois meses toda atualização automática rodou na metade da frequência
 * e o rodapé deixou de dizer quando as notícias chegaram. Ninguém soube, porque
 * nada avisava ninguém: o fundador descobriu ao voltar de viagem.
 *
 * Roda no GitHub Actions (.github/workflows/monitor.yml), FORA do servidor —
 * se o site inteiro cair, o aviso ainda sai. Quando algo está errado o script
 * termina com erro, a execução falha e o GitHub manda e-mail ao dono do
 * repositório (o aviso padrão de "workflow failed"). Nenhuma chave nova: lê só
 * o público, GET /api/health/data.
 *
 * Uso local: `node scripts/monitor-do-site.mjs` (JLB_URL muda o endereço).
 */
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** A coleta roda de 2 em 2 horas: três voltas perdidas já é problema. */
export const LIMITE_NOTICIAS_H = 6;
/** O histórico de preços é diário: um dia e meio sem registro já é problema. */
export const LIMITE_PRECOS_H = 36;

const idadeEmHoras = (iso, agora) => {
  const t = new Date(iso ?? "").getTime();
  return Number.isFinite(t) ? (agora - t) / 3_600_000 : Infinity;
};

/**
 * Pura: o que está errado (vira falha e e-mail) e o que merece nota (só aviso).
 *
 * ⚠️ Atraso não basta. Uma tarefa que FALHA a cada volta grava a hora da
 * tentativa e nunca fica "atrasada" — por isso a idade do último dado que deu
 * CERTO é conferida à parte: notícias pela última coleta com sucesso, preços
 * pelo último registro gravado.
 */
export function avaliarSaude(saude, agora = Date.now()) {
  const problemas = [];
  const avisos = [];
  if (!saude || saude.available !== true) {
    problemas.push("O servidor respondeu, mas está sem acesso ao banco de dados.");
    return { problemas, avisos };
  }
  for (const nome of saude.tarefasAtrasadas ?? []) problemas.push(`A tarefa "${nome}" está atrasada.`);

  const noticias = idadeEmHoras(saude.lastArticleAt, agora);
  if (noticias > LIMITE_NOTICIAS_H) {
    problemas.push(noticias === Infinity
      ? "Não há registro de coleta de notícias com sucesso."
      : `A última coleta de notícias que deu certo foi há ${Math.floor(noticias)} horas (o normal é a cada 2).`);
  }
  const precos = idadeEmHoras(saude.lastSnapshotAt, agora);
  if (precos > LIMITE_PRECOS_H) {
    problemas.push(precos === Infinity
      ? "Não há registro do histórico de preços."
      : `O histórico de preços foi gravado pela última vez há ${Math.floor(precos)} horas (o normal é uma vez por dia).`);
  }
  for (const t of saude.tarefas ?? []) {
    if (t.resultado === "erro") avisos.push(`A última execução de "${t.nome}" terminou em erro.`);
  }
  return { problemas, avisos };
}

function relatar(problemas, avisos, nota) {
  const linhas = problemas.length === 0
    ? ["✅ Atualizações automáticas em dia."]
    : ["❌ Algo parou no site:", ...problemas.map((p) => `- ${p}`)];
  if (avisos.length > 0) linhas.push("", "Avisos (não falham a verificação):", ...avisos.map((a) => `- ${a}`));
  if (nota) linhas.push("", nota);
  const texto = linhas.join("\n");
  console.log(texto);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`);
  process.exitCode = problemas.length > 0 ? 1 : 0;
}

async function main() {
  const base = (process.env.JLB_URL ?? "https://jlbanalytics.com").replace(/\/+$/, "");
  let r;
  try {
    // 90 s: o plano grátis do Render dorme e leva quase um minuto para acordar.
    r = await fetch(`${base}/api/health/data`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(90_000) });
  } catch (e) {
    return relatar([`O site não respondeu (${e instanceof Error ? e.message : String(e)}).`], []);
  }
  if (r.headers.get("cf-mitigated") === "challenge") {
    // O Cloudflare pediu prova de humano a ESTE executor. Não é o site fora — e
    // tratar como falha viraria e-mail falso a cada volta, que é o jeito mais
    // rápido de ensinar alguém a ignorar o aviso de verdade.
    console.log("::warning::O Cloudflare pediu verificação ao executor do GitHub; a saúde não pôde ser medida desta vez.");
    return relatar([], [], "A verificação ficou sem resposta do site (desafio do Cloudflare ao executor).");
  }
  if (!r.ok) return relatar([`O site respondeu HTTP ${r.status} em /api/health/data.`], []);
  let saude;
  try { saude = await r.json(); } catch { return relatar(["A resposta de /api/health/data não veio em JSON."], []); }
  const { problemas, avisos } = avaliarSaude(saude);
  relatar(problemas, avisos);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main();
