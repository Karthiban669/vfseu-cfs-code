import { detectPII, mask } from "./piiDetector.js";
import { extractEntities, isNlpReady } from "./nlpEntityDetector.js";
import {
  detectCuePii,
  NAME_INTRO_CUES,
  ORIGIN_CUES,
  WEAK_NAME_CUES,
  SIGNOFF_CUES,
  NAME_TITLE_CUES,
  cuePattern,
} from "./cuePiiDetector.js";
import { INVITER_CUES, SPONSOR_CUES } from "./lexicon/relationCues.js";
import { isPiiLabelText, isRefusalText, isUrlText } from "./lexicon/piiLabels.js";
import { isExcludedNameToken, looksLikeSentence } from "./lexicon/commonNameExclusions.js";
import { NAME_STOPWORDS } from "./lexicon/nameOriginCues.js";
import { collapseSpacedPii, remapPiiHit } from "./spacedPiiNormalizer.js";
import { SIGNOFF_NON_NAMES } from "./lexicon/signoffCues.js";
import { readFileSync } from "node:fs";

const PROXIMITY_CHARS = 80;
const MIN_SCORE = Number(process.env.PII_NLP_MIN_SCORE || 0.5);
const TITLE_CASE_LOC_MIN_SCORE = Number(process.env.PII_NLP_TITLE_LOC_MIN_SCORE || 0.8);

function loadExtendedCities() {
  try {
    const url = new URL("./lexicon/cityNamesExtended.json", import.meta.url);
    return new Set(JSON.parse(readFileSync(url, "utf8")));
  } catch (error) {
    console.warn("[pii] extended city list not loaded:", error.message);
    return new Set();
  }
}

const EXTENDED_CITY_SET = loadExtendedCities();

function contextRegex(phrases) {
  return new RegExp([...phrases].sort((a, b) => b.length - a.length).map(cuePattern).join("|"), "iu");
}

const NAME_CONTEXT_RE = contextRegex([
  ...NAME_INTRO_CUES,
  ...INVITER_CUES,
  ...SPONSOR_CUES,
  ...WEAK_NAME_CUES,
  ...SIGNOFF_CUES,
  ...NAME_TITLE_CUES,
]);
const LOCATION_CONTEXT_RE = contextRegex(ORIGIN_CUES);

function nearContext(text, start, end, regex) {
  const from = Math.max(0, (Number.isFinite(start) ? start : 0) - PROXIMITY_CHARS);
  const to = Math.min(text.length, (Number.isFinite(end) ? end : text.length) + PROXIMITY_CHARS);
  return regex.test(text.slice(from, to));
}

function cleanWord(word) {
  return String(word || "").replace(/##/g, "").replace(/^Ġ/, "").trim();
}

function resolveInSource(text, raw) {
  const source = String(text || "");
  const needle = cleanWord(raw);
  if (!needle || !source) return "";

  const lower = source.toLowerCase();
  const direct = needle.toLowerCase();
  const directAt = lower.indexOf(direct);
  if (directAt !== -1) {
    return source.slice(directAt, directAt + needle.length);
  }

  const tokens = needle.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return "";

  const first = tokens[0].toLowerCase();
  const last = tokens[tokens.length - 1].toLowerCase();
  let from = 0;
  while (from < lower.length) {
    const start = lower.indexOf(first, from);
    if (start === -1) break;
    const end = lower.indexOf(last, start + first.length);
    if (end !== -1) {
      const span = source.slice(start, end + tokens[tokens.length - 1].length);
      const collapsedSpan = span.replace(/\s+/g, "").toLowerCase();
      const collapsedNeedle = tokens.join("").toLowerCase();
      if (collapsedSpan === collapsedNeedle) {
        return span;
      }
    }
    from = start + 1;
  }

  return "";
}

function mergeEntities(entities, text) {
  const lower = String(text || "").toLowerCase();
  const placed = [];
  let cursor = 0;
  const sorted = [...entities].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));

  for (const entity of sorted) {
    const word = cleanWord(entity.word);
    if (!word) continue;

    let start = -1;
    if (Number.isFinite(entity.start) && Number.isFinite(entity.end) && entity.end > entity.start) {
      const sliced = text.slice(entity.start, entity.end);
      const inner = sliced.toLowerCase().indexOf(word.toLowerCase());
      if (inner !== -1) {
        start = entity.start + inner;
      }
    }
    if (start === -1) {
      start = lower.indexOf(word.toLowerCase(), cursor);
    }
    if (start === -1) {
      start = lower.indexOf(word.toLowerCase());
    }
    if (start === -1) continue;

    const current = {
      ...entity,
      word: text.slice(start, start + word.length),
      start,
      end: start + word.length,
    };

    const prev = placed[placed.length - 1];
    if (prev && prev.entity === current.entity && current.start - prev.end <= 2) {
      prev.end = Math.max(prev.end, current.end);
      prev.word = text.slice(prev.start, prev.end);
      prev.score = Math.max(prev.score, current.score);
    } else {
      placed.push(current);
    }
    cursor = Math.max(cursor, current.start);
  }

  return placed;
}

function entitySpan(text, entity) {
  const fromWord = resolveInSource(text, entity.word);
  if (fromWord) {
    const start = text.toLowerCase().indexOf(fromWord.toLowerCase());
    return { start, end: start + fromWord.length, raw: fromWord };
  }

  if (Number.isFinite(entity.start) && Number.isFinite(entity.end) && entity.end > entity.start) {
    const sliced = text.slice(entity.start, entity.end);
    const resolved = resolveInSource(text, sliced);
    if (resolved) {
      const start = text.toLowerCase().indexOf(resolved.toLowerCase());
      return { start, end: start + resolved.length, raw: resolved };
    }
  }

  return { start: null, end: null, raw: "" };
}

function nlpMatchFromEntity(text, entity, fromTitleCase = false) {
  const { start, end, raw } = entitySpan(text, entity);
  if (!raw || isPiiLabelText(raw, text) || isRefusalText(raw) || isUrlText(raw)) {
    return null;
  }

  const group = entity.entity;

  if (group === "PER" || group === "PERSON") {
    const tokens = raw.split(/\s+/).filter(Boolean);
    if (tokens.some((token) => isExcludedNameToken(token) || SIGNOFF_NON_NAMES.has(token.toLowerCase()))) {
      return null;
    }
    if (raw.length < 3 || tokens.some((token) => /^\p{Ll}/u.test(token))) {
      return null;
    }
    const hasNameCue = nearContext(text, start, end, NAME_CONTEXT_RE);
    const standaloneName = !looksLikeSentence(text)
      && (tokens.length >= 2 || (tokens.length === 1 && raw.length >= 8));
    if (!hasNameCue && !standaloneName) {
      return null;
    }
    return {
      type: "Applicant Name",
      value: mask(raw),
      highlight: raw,
      severity: "high",
      source: "nlp",
      score: entity.score,
      start,
      end,
    };
  }

  if (group === "LOC" || group === "GPE" || group === "LOCATION") {
    const tokens = raw.split(/\s+/).filter(Boolean);
    if (fromTitleCase && tokens.some((token) => isExcludedNameToken(token) || NAME_STOPWORDS.has(token.toLowerCase()))) {
      return null;
    }
    return {
      type: nearContext(text, start, end, LOCATION_CONTEXT_RE) ? "Nationality" : "Location",
      value: mask(raw),
      highlight: raw,
      severity: "high",
      source: "nlp",
      score: entity.score,
      start,
      end,
    };
  }

  return null;
}

function overlaps(a, b) {
  if (!Number.isFinite(a.start) || !Number.isFinite(b.start)) return false;
  return a.start < b.end && a.end > b.start;
}

function titleCaseSameLength(text) {
  return text.replace(/(^|[^\p{L}\p{N}'’])(\p{Ll})/gu, (whole, lead, letter) => {
    const upper = letter.toUpperCase();
    return upper.length === letter.length ? lead + upper : whole;
  });
}

async function collectEntities(text) {
  const entities = mergeEntities(await extractEntities(text, { minScore: MIN_SCORE }), text)
    .map((entity) => ({ entity, fromTitleCase: false }));

  const titled = titleCaseSameLength(text);
  if (titled !== text && titled.length === text.length) {
    const titledEntities = mergeEntities(await extractEntities(titled, { minScore: TITLE_CASE_LOC_MIN_SCORE }), titled)
      .filter((entity) => ["LOC", "GPE", "LOCATION"].includes(entity.entity))
      .map((entity) => ({ entity, fromTitleCase: true }));
    entities.push(...titledEntities);
  }
  return entities;
}

export async function detectPiiHybrid(text) {
  const collapsed = collapseSpacedPii(text);
  const regexResult = detectPII(text);
  const matches = [...detectCuePii(text, { extraCities: EXTENDED_CITY_SET }), ...(regexResult.matches || [])]
    .filter((item) => {
      if (item.source === "spoken-digits" || item.type === "File Name" || item.type === "Payment App Number") return true;
      return !isPiiLabelText(item.highlight, text) && !isRefusalText(item.highlight);
    });

  if (isNlpReady()) {
    for (const { entity, fromTitleCase } of await collectEntities(collapsed.text)) {
      const found = nlpMatchFromEntity(collapsed.text, entity, fromTitleCase);
      if (!found) continue;
      const nlpMatch = remapPiiHit(found, collapsed, text);
      if (nlpMatch.highlight && nlpMatch.highlight !== found.highlight) nlpMatch.value = mask(nlpMatch.highlight);
      const alreadyCovered = matches.some((existing) => overlaps(existing, nlpMatch));
      if (alreadyCovered && nlpMatch.severity !== "high") continue;
      if (alreadyCovered && nlpMatch.severity === "high") {
        const idx = matches.findIndex((existing) => overlaps(existing, nlpMatch) && existing.severity !== "high");
        if (idx !== -1) {
          matches[idx] = nlpMatch;
          continue;
        }
      }
      if (!alreadyCovered) {
        matches.push(nlpMatch);
      }
    }
  }

  const hasHigh = matches.some((item) => item.severity === "high");
  const hasMedium = matches.some((item) => item.severity === "medium");

  return {
    isPII: matches.length > 0,
    severity: hasHigh ? "high" : hasMedium ? "medium" : "none",
    matches,
    nlpReady: isNlpReady(),
  };
}
