import {
  SPOKEN_DIGIT_WORDS,
  REPEAT_DOUBLE,
  REPEAT_TRIPLE,
  DIGIT_CONNECTORS,
  PII_NUMBER_CONTEXT_RE,
  BENIGN_SPOKEN_CONTEXT_RE,
  MIN_SPOKEN_DIGITS_NEAR_PII,
  MIN_SPOKEN_DIGITS_DEFAULT,
} from "./lexicon/spokenDigits.js";

const MAX_DIGITS = 19;
const CONTEXT_BEFORE = 90;
const CONTEXT_AFTER = 48;

const WORD_TO_DIGIT = new Map();
for (const [word, digit] of SPOKEN_DIGIT_WORDS) {
  const key = word.normalize("NFKC").toLowerCase();
  if (!WORD_TO_DIGIT.has(key)) WORD_TO_DIGIT.set(key, digit);
}

const REPEAT_WORDS = new Map();
for (const w of REPEAT_DOUBLE) REPEAT_WORDS.set(w.normalize("NFKC").toLowerCase(), 2);
for (const w of REPEAT_TRIPLE) REPEAT_WORDS.set(w.normalize("NFKC").toLowerCase(), 3);

function escapeRe(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isIdeographic(word) {
  return /[\u0E00-\u0E7F\u1000-\u109F\u1780-\u17FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(word);
}

const ALL_SPECIAL = [...WORD_TO_DIGIT.keys(), ...REPEAT_WORDS.keys()].sort((a, b) => b.length - a.length);
const BOUNDARY_WORDS = ALL_SPECIAL.filter((w) => !isIdeographic(w));
const OPEN_WORDS = ALL_SPECIAL.filter((w) => isIdeographic(w));
const UNICODE_DIGIT_RE = /[\u0030-\u0039\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\u0E50-\u0E59\u1040-\u1049\uFF10-\uFF19]/gu;

function digitFromChar(ch) {
  const code = ch.codePointAt(0);
  const ranges = [
    [0x0030, 0x0039],
    [0x0660, 0x0669],
    [0x06f0, 0x06f9],
    [0x0966, 0x096f],
    [0x09e6, 0x09ef],
    [0x0e50, 0x0e59],
    [0x1040, 0x1049],
    [0xff10, 0xff19],
  ];
  for (const [from, to] of ranges) {
    if (code >= from && code <= to) return String(code - from);
  }
  return null;
}

function buildWordRegex(words, withBoundary) {
  if (!words.length) return null;
  const body = words.map(escapeRe).join("|");
  if (withBoundary) {
    return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${body})(?![\\p{L}\\p{N}_])`, "giu");
  }
  return new RegExp(body, "gu");
}

const BOUNDARY_RE = buildWordRegex(BOUNDARY_WORDS, true);
const OPEN_RE = buildWordRegex(OPEN_WORDS, false);

function collectWordHits(text, regex) {
  if (!regex) return [];
  const hits = [];
  regex.lastIndex = 0;
  let m;
  while ((m = regex.exec(text)) !== null) {
    const raw = m[0];
    const key = raw.normalize("NFKC").toLowerCase();
    const digit = WORD_TO_DIGIT.get(key);
    const repeat = REPEAT_WORDS.get(key);
    if (digit == null && repeat == null) continue;
    hits.push({
      start: m.index,
      end: m.index + raw.length,
      digit: digit || null,
      repeat: repeat || 0,
    });
    if (regex.lastIndex === m.index) regex.lastIndex += 1;
  }
  return hits;
}

function collectAsciiAndUnicodeDigits(text) {
  const hits = [];
  UNICODE_DIGIT_RE.lastIndex = 0;
  let m;
  while ((m = UNICODE_DIGIT_RE.exec(text)) !== null) {
    const digit = digitFromChar(m[0]);
    if (digit == null) continue;
    hits.push({
      start: m.index,
      end: m.index + m[0].length,
      digit,
      repeat: 0,
    });
  }
  return hits;
}

function isLooseGap(gap) {
  if (!gap) return true;
  if (/^[\s,.\-\/|:;()+~*#]+$/u.test(gap)) return true;
  const tokens = gap
    .toLowerCase()
    .normalize("NFKC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (!tokens.length) return true;
  return tokens.every((t) => DIGIT_CONNECTORS.has(t) || REPEAT_WORDS.has(t));
}

function decodeRun(items) {
  let digits = "";
  let pendingRepeat = 1;
  for (const item of items) {
    if (item.repeat) {
      pendingRepeat = item.repeat;
      continue;
    }
    if (item.digit == null) continue;
    digits += item.digit.repeat(pendingRepeat);
    pendingRepeat = 1;
  }
  return digits;
}

function nearestContextDistance(text, start, end, regex) {
  const from = Math.max(0, start - CONTEXT_BEFORE);
  const to = Math.min(text.length, end + CONTEXT_AFTER);
  const window = text.slice(from, to);
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const re = new RegExp(regex.source, flags);
  let best = null;
  for (const match of window.matchAll(re)) {
    const absStart = from + match.index;
    const absEnd = absStart + match[0].length;
    let distance;
    if (absEnd <= start) distance = start - absEnd;
    else if (absStart >= end) distance = absStart - end;
    else distance = 0;
    if (best == null || distance < best) best = distance;
  }
  return best;
}

function shouldBlockSpokenRun(text, start, end, digitCount) {
  if (digitCount < MIN_SPOKEN_DIGITS_NEAR_PII || digitCount > MAX_DIGITS) return false;

  const piiDistance = nearestContextDistance(text, start, end, PII_NUMBER_CONTEXT_RE);
  const benignDistance = nearestContextDistance(text, start, end, BENIGN_SPOKEN_CONTEXT_RE);

  if (benignDistance != null && (piiDistance == null || benignDistance <= piiDistance) && digitCount < MIN_SPOKEN_DIGITS_DEFAULT) {
    return false;
  }
  if (piiDistance != null && digitCount >= MIN_SPOKEN_DIGITS_NEAR_PII) return true;
  return digitCount >= MIN_SPOKEN_DIGITS_DEFAULT;
}

/**
 * Flag phone/ID/account numbers written as words (or mixed words + digits).
 * Short counts with money/quantity words stay allowed ("two three four five dollars").
 * Short runs next to Mobile / account / passport / etc. are blocked.
 */
export function detectSpokenNumbers(text) {
  if (!text || typeof text !== "string") return [];

  const hits = [
    ...collectWordHits(text, BOUNDARY_RE),
    ...collectWordHits(text, OPEN_RE),
    ...collectAsciiAndUnicodeDigits(text),
  ].sort((a, b) => a.start - b.start || b.end - a.end);

  const merged = [];
  for (const hit of hits) {
    if (merged.some((x) => hit.start < x.end && hit.end > x.start)) continue;
    merged.push(hit);
  }

  const runs = [];
  let current = [];
  for (const hit of merged) {
    if (!current.length) {
      current = [hit];
      continue;
    }
    const prev = current[current.length - 1];
    const gap = text.slice(prev.end, hit.start);
    if (isLooseGap(gap) && hit.start - prev.end <= 24) {
      current.push(hit);
    } else {
      runs.push(current);
      current = [hit];
    }
  }
  if (current.length) runs.push(current);

  const matches = [];
  for (const run of runs) {
    const digits = decodeRun(run);
    const start = run[0].start;
    const end = run[run.length - 1].end;
    if (!shouldBlockSpokenRun(text, start, end, digits.length)) continue;
    const highlight = text.slice(start, end);
    matches.push({
      type: "Spoken phone / ID number",
      value: "*".repeat(Math.min(digits.length, 12)),
      highlight,
      severity: "high",
      source: "spoken-digits",
      start,
      end,
      decodedLength: digits.length,
    });
  }

  return matches;
}
