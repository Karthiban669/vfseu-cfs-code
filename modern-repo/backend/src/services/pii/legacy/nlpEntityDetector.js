import { env, pipeline } from "@huggingface/transformers";

const MODEL_ID = process.env.PII_NER_MODEL || "Xenova/bert-base-multilingual-cased-ner-hrl";
const DEFAULT_MIN_SCORE = Number(process.env.PII_NLP_MIN_SCORE || 0.5);

let nerPipeline = null;
let loadError = null;

env.allowLocalModels = false;
env.useBrowserCache = false;

export function isNlpReady() {
  return Boolean(nerPipeline);
}

export function getNlpLoadError() {
  return loadError;
}

export async function preloadModel() {
  if (nerPipeline) {
    return nerPipeline;
  }

  loadError = null;
  const lastPct = { value: -1 };

  try {
    nerPipeline = await pipeline("token-classification", MODEL_ID, {
      aggregation_strategy: "simple",
      progress_callback: (event) => {
        if (!event || event.status !== "progress") {
          return;
        }
        const pct = Math.max(0, Math.min(100, Math.round(Number(event.progress) || 0)));
        if (pct > lastPct.value && (pct >= lastPct.value + 20 || (pct === 100 && lastPct.value < 100))) {
          lastPct.value = pct;
          console.log(`[startup] Loading PII NLP model… ${pct}%`);
        }
      },
    });
    return nerPipeline;
  } catch (error) {
    loadError = error;
    nerPipeline = null;
    throw error;
  }
}

function normalizeEntity(item) {
  const group = String(item.entity_group || item.entity || "")
    .replace(/^[BI]-/i, "")
    .toUpperCase();
  return {
    entity: group,
    word: String(item.word || "").replace(/^##/, "").trim(),
    score: Number(item.score) || 0,
    start: Number.isFinite(item.start) ? item.start : null,
    end: Number.isFinite(item.end) ? item.end : null,
  };
}

export async function extractEntities(text, { minScore = DEFAULT_MIN_SCORE } = {}) {
  if (!nerPipeline || !text || typeof text !== "string") {
    return [];
  }

    const raw = await nerPipeline(text, { aggregation_strategy: "simple" });
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map(normalizeEntity)
    .filter((item) => item.word && item.score >= minScore);
}
