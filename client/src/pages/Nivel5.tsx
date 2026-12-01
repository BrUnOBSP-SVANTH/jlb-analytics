/**
 * Nível 5 — Análise Integrada (Premium)
 * Divergência modelo vs. mercado + Ensemble multi-modelo.
 *
 * O coração do produto: nunca diz o que fazer.
 * Mostra onde o modelo diverge do mercado, por que, e o que isso significa.
 */

import { useState, useEffect } from "react";
import { GitMerge, Layers, Info, AlertTriangle } from "lucide-react";
import { useModelCall } from "@/hooks/useModels";
import { awardPoints } from "@/lib/userProgress";
import { useSEO } from "@/hooks/useSEO";
import LevelNav from "@/components/LevelNav";
import PageHeader from "@/components/PageHeader";
import { num } from "@shared/formato";
import { rotuloDoNivel } from "@shared/niveis";
import { ChecagemDeAprendizagem } from "@/components/ChecagemDeAprendizagem";
import { idDoCampo } from "@/lib/campo";

interface DivergenceResult {
  divergence_pct: number; signal: string; label: string;
  educational_note: string; model_probability?: number;
  market_probability?: number; tier?: string; action_note?: string;
  model_confidence?: number; behavioral_note?: string;
}
interface EnsembleResult {
  ensemble_probability: number; ensemble_std: number; method: string;
  weights: Record<string, number>; excluded_models: string[];
  n_models_used: number; signal: string; explanation: string;
  warning?: string;
}

function EducationalNote({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 p-4 rounded-xl bg-primary/5 border border-primary/20">
      <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
      <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">{text}</p>
    </div>
  );
}

// ─── Calculadora de Divergência ───────────────────────────────────────────────
function DivergenceCalculator() {
  const [modelP, setModelP] = useState("0.62");
  const [marketP, setMarketP] = useState("0.45");
  const [confidence, setConfidence] = useState("0.7");
  const [context, setContext] = useState("esportes");
  const { data, loading, error, run } = useModelCall<DivergenceResult>("/api/level5/divergence");

  const tierColors: Record<string, string> = {
    negligible: "text-muted-foreground",
    moderate: "text-warning",
    strong: "text-primary",
    extreme_low: "text-negative",
    extreme: "text-negative",
  };

  const divAbs = data ? Math.abs(data.divergence_pct) : 0;

  return (
    <div className="glass-card rounded-xl p-6 space-y-5">
      <div className="flex items-center gap-2">
        <GitMerge className="w-5 h-5 text-primary" />
        <h2 className="font-semibold text-foreground">Divergência Modelo vs. Mercado</h2>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        O sistema compara a probabilidade calculada pelos modelos com a probabilidade
        precificada pelo mercado preditivo e explica o desvio. Nunca recomenda posição.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={idDoCampo("Probabilidade do modelo (0–1)")} className="block text-xs text-muted-foreground mb-1">Probabilidade do modelo (0–1)</label>
          <input id={idDoCampo("Probabilidade do modelo (0–1)")} type="range" min="0.01" max="0.99" step="0.01" value={modelP}
            onChange={(e) => setModelP(e.target.value)} className="w-full accent-primary" />
          <div className="flex justify-between text-xs mt-0.5">
            <span className="text-muted-foreground">0%</span>
            <span className="font-medium text-foreground">{num((parseFloat(modelP) * 100), 0)}%</span>
            <span className="text-muted-foreground">100%</span>
          </div>
        </div>
        <div>
          <label htmlFor={idDoCampo("Probabilidade do mercado (0–1)")} className="block text-xs text-muted-foreground mb-1">Probabilidade do mercado (0–1)</label>
          <input id={idDoCampo("Probabilidade do mercado (0–1)")} type="range" min="0.01" max="0.99" step="0.01" value={marketP}
            onChange={(e) => setMarketP(e.target.value)} className="w-full accent-primary" />
          <div className="flex justify-between text-xs mt-0.5">
            <span className="text-muted-foreground">0%</span>
            <span className="font-medium text-foreground">{num((parseFloat(marketP) * 100), 0)}%</span>
            <span className="text-muted-foreground">100%</span>
          </div>
        </div>
        <div>
          <label htmlFor={idDoCampo("Confiança no modelo (Skill Score calibrado)")} className="block text-xs text-muted-foreground mb-1">Confiança no modelo (Skill Score calibrado)</label>
          <input id={idDoCampo("Confiança no modelo (Skill Score calibrado)")} type="range" min="0" max="1" step="0.05" value={confidence}
            onChange={(e) => setConfidence(e.target.value)} className="w-full accent-primary" />
          <div className="flex justify-between text-xs mt-0.5">
            <span className="text-muted-foreground">0%</span>
            <span className="font-medium text-foreground">{num((parseFloat(confidence) * 100), 0)}%</span>
            <span className="text-muted-foreground">100%</span>
          </div>
        </div>
        <div>
          <label htmlFor={idDoCampo("Segmento")} className="block text-xs text-muted-foreground mb-1">Segmento</label>
          <select id={idDoCampo("Segmento")} value={context} onChange={(e) => setContext(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border/50 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary">
            {["economia", "esportes", "eleições", "clima", "tecnologia", "empresas", "cripto"].map((s) => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>
        </div>
      </div>

      <button onClick={() => run({ model_probability: parseFloat(modelP), market_probability: parseFloat(marketP), model_confidence: parseFloat(confidence), context })}
        disabled={loading}
        className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90 disabled:opacity-50">
        {loading ? "Analisando divergência..." : "Calcular divergência"}
      </button>

      {data && (
        <div className="space-y-4">
          {/* Visualização da divergência */}
          <div className="p-4 rounded-xl bg-secondary/30 space-y-3">
            <div className="flex justify-between items-end">
              <div className="text-center">
                <div className="text-2xl font-bold text-primary">{num((parseFloat(modelP) * 100), 0)}%</div>
                <div className="text-xs text-muted-foreground">Modelo</div>
              </div>
              <div className="text-center flex-1">
                <div className={`text-3xl font-bold ${data.divergence_pct > 0 ? "text-positive" : "text-negative"}`}>
                  {data.divergence_pct > 0 ? "+" : ""}{num(data.divergence_pct, 1)} pp
                </div>
                <div className={`text-xs ${tierColors[data.tier ?? ""] ?? "text-muted-foreground"}`}>
                  {data.label}
                </div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-foreground">{num((parseFloat(marketP) * 100), 0)}%</div>
                <div className="text-xs text-muted-foreground">Mercado</div>
              </div>
            </div>

            {/* Barra visual */}
            <div className="relative h-3 rounded-full bg-border/20 overflow-hidden">
              <div className="absolute inset-y-0 bg-border/40" style={{ left: "50%", width: "1px" }} />
              <div
                className={`absolute inset-y-0 rounded-full ${data.divergence_pct > 0 ? "bg-positive/60" : "bg-negative/60"}`}
                style={{
                  left: data.divergence_pct > 0 ? "50%" : `${50 + data.divergence_pct / 2}%`,
                  width: `${Math.min(50, divAbs / 2)}%`,
                }}
              />
            </div>
          </div>

          {data.action_note && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-secondary/30 border border-border/30">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">{data.action_note}</p>
            </div>
          )}

          {data.behavioral_note && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-dado/5 border border-dado/20">
              <Info className="w-4 h-4 text-dado shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">{data.behavioral_note}</p>
            </div>
          )}

          <EducationalNote text={data.educational_note} />
        </div>
      )}
      {error && <div className="text-xs text-negative p-2">{error}</div>}
    </div>
  );
}

// ─── Ensemble Multi-Modelo ────────────────────────────────────────────────────
function EnsembleCalculator() {
  const [modelsText, setModelsText] = useState(
    JSON.stringify({ arima: 0.62, poisson: 0.58, elo: 0.70 }, null, 2)
  );
  const [skillsText, setSkillsText] = useState(
    JSON.stringify({ arima: 0.18, poisson: 0.25, elo: 0.10 }, null, 2)
  );
  const { data, loading, error, run } = useModelCall<EnsembleResult>("/api/level5/ensemble");

  const parseJSON = (s: string) => {
    try { return JSON.parse(s) as Record<string, number>; } catch { return null; }
  };

  return (
    <div className="glass-card rounded-xl p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Layers className="w-5 h-5 text-primary" />
        <h2 className="font-semibold text-foreground">Ensemble Multi-Modelo</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Combina múltiplos modelos ponderados pelo Skill Score histórico.
        Modelos com SS ≤ 0 são excluídos — pior que chutar não agrega informação.
      </p>

      <div className="grid gap-3 lg:grid-cols-2">
        <div>
          <label htmlFor={idDoCampo("Probabilidades dos modelos (JSON)")} className="block text-xs text-muted-foreground mb-1">Probabilidades dos modelos (JSON)</label>
          <textarea id={idDoCampo("Probabilidades dos modelos (JSON)")} value={modelsText} onChange={(e) => setModelsText(e.target.value)} rows={5}
            className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border/50 text-sm font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none" />
        </div>
        <div>
          <label htmlFor={idDoCampo("Skill Scores históricos (JSON)")} className="block text-xs text-muted-foreground mb-1">Skill Scores históricos (JSON)</label>
          <textarea id={idDoCampo("Skill Scores históricos (JSON)")} value={skillsText} onChange={(e) => setSkillsText(e.target.value)} rows={5}
            className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border/50 text-sm font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none" />
        </div>
      </div>

      <button
        onClick={() => {
          const mp = parseJSON(modelsText);
          const ms = parseJSON(skillsText);
          if (!mp || !ms) return;
          run({ model_probabilities: mp, model_skill_scores: ms });
        }}
        disabled={loading}
        className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50">
        {loading ? "Calculando ensemble..." : "Calcular ensemble"}
      </button>

      {data && (
        <div className="space-y-4">
          <div className="text-center p-4 rounded-xl bg-secondary/30">
            <div className="text-xs text-muted-foreground">P ensemble (ponderado por Skill Score)</div>
            <div className="text-4xl font-bold text-primary my-1">{Number.isFinite(data.ensemble_probability) ? `${num((data.ensemble_probability * 100), 1)}%` : "—"}</div>
            <div className="text-xs text-muted-foreground">{Number.isFinite(data.ensemble_std) ? `± ${num((data.ensemble_std * 100), 1)}% dispersão entre modelos` : "sem modelos válidos para combinar (todos com Skill Score ≤ 0)"}</div>
          </div>

          {data.warning && (
            <div className="p-3 rounded-lg bg-warning/5 border border-warning/30">
              <p className="text-xs text-warning">{data.warning}</p>
            </div>
          )}

          <div>
            <div className="text-xs text-muted-foreground mb-2">Pesos por modelo ({data.n_models_used} usados)</div>
            <div className="space-y-1.5">
              {Object.entries(data.weights).map(([name, weight]) => (
                <div key={name} className="flex items-center gap-2">
                  <span className="text-xs text-foreground w-20">{name}</span>
                  <div className="flex-1 h-2 rounded-full bg-border/20 overflow-hidden">
                    <div className="h-2 rounded-full bg-primary/70" style={{ width: `${weight * 100}%` }} />
                  </div>
                  <span className="text-xs text-muted-foreground w-10 text-right">{num((weight * 100), 1)}%</span>
                </div>
              ))}
            </div>
          </div>

          {data.excluded_models.length > 0 && (
            <div className="text-xs text-muted-foreground">
              Modelos excluídos (SS ≤ 0): <span className="text-negative">{data.excluded_models.join(", ")}</span>
            </div>
          )}

          <EducationalNote text={data.explanation} />
        </div>
      )}
      {error && <div className="text-xs text-negative p-2">{error}</div>}
    </div>
  );
}

export default function Nivel5() {
  useSEO(rotuloDoNivel(5), "Combine modelos, dados e julgamento calibrado numa análise completa de mercado.");
  // Gate de pontos REMOVIDO (mesmo motivo do Nível 4): o conteúdo do núcleo não deve
  // ficar preso atrás de um grind em localStorage. Nível acessível a todos.
  useEffect(() => {
    awardPoints("level_visited", "Visitou o Nível 5 — Análise Integrada", "level_visited_5");
  }, []);

  return (
    <div>
      <PageHeader
        nota="Nível 5 da trilha, avançado."
        title="Análise Integrada"
        subtitle="O sistema nunca diz o que fazer. Mostra onde os modelos divergem do mercado, por que divergem, e o que essa divergência significa — para que você decida com informação real."
      />
    {/* Corpo alinhado ao título (forma editorial da casa): com `mx-auto` ele centralizava e descolava do cabeçalho no desktop (30/11/2026). */}
    <div className="container py-8">
    <div className="max-w-5xl space-y-8">

      {/* Aviso pedagógico principal */}
      <div className="p-4 rounded-xl border border-primary/30 bg-primary/5">
        <p className="max-w-prose text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Princípio central do Nível 5:</strong>{" "}
          divergência modelo-mercado não é sinal de compra ou venda. É um sinal de investigação.
          O mercado pode ter informação que o modelo não tem. O modelo pode ter capturado uma
          anomalia que o mercado ainda não precificou. Sua função é descobrir qual dos dois está certo —
          e com qual grau de confiança.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <DivergenceCalculator />
        </div>
        <div className="lg:col-span-2">
          <EnsembleCalculator />
        </div>
      </div>

      {/* APR-02: é a checagem que conclui o nível — não a calculadora. */}
      <ChecagemDeAprendizagem nivel={5} titulo="Concluiu o Nível 5 — Análise Integrada" />

      <LevelNav current={5} />
    </div>
    </div>
    </div>
  );
}
