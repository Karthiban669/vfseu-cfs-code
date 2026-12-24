import { NAME_INTRO_CUES, ORIGIN_CUES, NAME_STOPWORDS, WEAK_NAME_CUES, WEAK_CUE_NON_NAMES } from "./lexicon/nameOriginCues.js";
import { INVITER_CUES, SPONSOR_CUES, PURPOSE_CUES } from "./lexicon/relationCues.js";
import { findCountryMentions, findCountryAfter } from "./lexicon/countryAliases.js";
import { isPiiLabelText, isRefusalText } from "./lexicon/piiLabels.js";
import { isExcludedNameToken, looksLikeSentence } from "./lexicon/commonNameExclusions.js";
import { detectPlaces } from "./placePiiDetector.js";
import { collapseSpacedPii, remapPiiHit } from "./spacedPiiNormalizer.js";
import { SIGNOFF_CUES, NAME_TITLE_CUES, SIGNOFF_NON_NAMES, KNOWN_ACRONYMS, NAME_CORRECTION_CUES } from "./lexicon/signoffCues.js";
import { SENTENCE_HINT_WORDS } from "./lexicon/sentenceHints.js";

function mask(value) {
  const text = String(value || "");
  if (text.length <= 4) return "*".repeat(text.length);
  return text.slice(0, 2) + "*".repeat(Math.max(0, text.length - 4)) + text.slice(-2);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isUnspacedCue(phrase) {
  return !/\s/.test(phrase) && /[^\u0000-\u024F]/.test(phrase);
}

function cuePattern(phrase) {
  const esc = escapeRegex(phrase);
  if (isUnspacedCue(phrase)) {
    return `(?<![\\p{L}\\p{N}])${esc}`;
  }
  return `(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`;
}

const NAME_CUE_REGEX = new RegExp(NAME_INTRO_CUES.map(cuePattern).join("|"), "giu");
const ORIGIN_CUE_REGEX = new RegExp(ORIGIN_CUES.map(cuePattern).join("|"), "giu");
const INVITER_CUE_REGEX = new RegExp(INVITER_CUES.map(cuePattern).join("|"), "giu");
const SPONSOR_CUE_REGEX = new RegExp(SPONSOR_CUES.map(cuePattern).join("|"), "giu");
const PURPOSE_CUE_REGEX = new RegExp(PURPOSE_CUES.map(cuePattern).join("|"), "giu");
const WEAK_NAME_CUE_REGEX = new RegExp(WEAK_NAME_CUES.map(cuePattern).join("|"), "giu");

const CAPITALISED_WORD = /^\p{Lu}[\p{Ll}\p{M}'’.\-]+$/u;

function isWeakCueNameToken(word) {
  const lower = String(word || "").toLowerCase();
  if (word.length < 2 || !CAPITALISED_WORD.test(word)) return false;
  return !WEAK_CUE_NON_NAMES.has(lower)
    && !NAME_STOPWORDS.has(lower)
    && !isExcludedNameToken(word)
    && !isRefusalText(word)
    && !isPiiLabelText(word)
    && !WEAK_NAME_CUES.includes(lower);
}

function extractWeakCueName(text, from) {
  const tokenRe = /[\p{L}\p{M}][\p{L}\p{M}'’.\-]*/gu;
  tokenRe.lastIndex = from;
  const tokens = [];
  let end = from;
  while (tokens.length < 4) {
    const match = tokenRe.exec(text);
    if (!match) break;
    const gap = text.slice(end, match.index);
    if (!/^[\s:,\-–—]*$/u.test(gap) || (tokens.length && /[,:]/.test(gap))) break;
    if (!isWeakCueNameToken(match[0])) break;
    tokens.push({ word: match[0], start: match.index, end: match.index + match[0].length });
    end = match.index + match[0].length;
  }
  if (!tokens.length) return null;
  const name = tokens.map((item) => item.word).join(" ");
  if (tokens.length === 1 && name.length < 3) return null;
  return { name, start: tokens[0].start, end: tokens[tokens.length - 1].end };
}

function longestFirstRegex(phrases) {
  return new RegExp([...new Set(phrases)].sort((a, b) => b.length - a.length).map(cuePattern).join("|"), "giu");
}

const SIGNOFF_CUE_REGEX = longestFirstRegex(SIGNOFF_CUES);
const TITLE_CUE_REGEX = longestFirstRegex(NAME_TITLE_CUES);
const CORRECTION_CUE_REGEX = longestFirstRegex(NAME_CORRECTION_CUES);
const NAME_MENTION_RE = /(?<![\p{L}])(?:name|nom|nombre|namn|name|nome|naam|nama|имя|isim|tên)(?![\p{L}])/iu;
const ALL_CAPS_WORD = /^\p{Lu}[\p{Lu}\p{M}'’.\-]+$/u;

function isUncasedScript(word) {
  return word.toLowerCase() === word.toUpperCase();
}

function isCueNameToken(word, labelled = false) {
  const clean = word.replace(/[.'’\-]+$/u, "");
  const lower = clean.toLowerCase();
  if (clean.length < 2) return false;
  const shapeOk = CAPITALISED_WORD.test(clean)
    || (ALL_CAPS_WORD.test(clean) && clean.length >= 3 && !KNOWN_ACRONYMS.has(lower))
    || (isUncasedScript(clean) && /\p{L}/u.test(clean));
  if (!shapeOk) return false;
  return !SIGNOFF_NON_NAMES.has(lower)
    && !WEAK_CUE_NON_NAMES.has(lower)
    && !NAME_STOPWORDS.has(lower)
    && (labelled || !SENTENCE_HINT_WORDS.has(lower))
    && !isExcludedNameToken(clean)
    && !isRefusalText(clean)
    && !isPiiLabelText(clean);
}

/**
 * Name right after a sign-off / title / correction cue. Newlines are allowed between
 * the cue and the name, but not inside the name.
 */
function extractCueName(text, from, { mustEndLine = false } = {}) {
  const lead = /^[\s,.:;!\-–—、，：]*/u.exec(text.slice(from))[0];
  if ((lead.match(/\n/g) || []).length > 2) return null;
  const labelled = /[:：]/u.test(lead);
  const tokenRe = /[\p{L}\p{M}][\p{L}\p{M}'’.\-]*/gu;
  tokenRe.lastIndex = from + lead.length;
  const tokens = [];
  let end = from + lead.length;
  while (tokens.length < 4) {
    const match = tokenRe.exec(text);
    if (!match) break;
    if (tokens.length && !/^[ \t]+$/.test(text.slice(end, match.index))) break;
    if (!tokens.length && match.index !== end) break;
    const word = match[0].replace(/[.'’\-]+$/u, "");
    if (!isCueNameToken(word, labelled)) break;
    tokens.push({ word, start: match.index, end: match.index + word.length });
    end = match.index + word.length;
  }
  if (!tokens.length) return null;
  const name = tokens.map((item) => item.word).join(" ");
  if (name.length < 3) return null;
  if (mustEndLine) {
    const restOfLine = text.slice(end).split(/[\r\n]/)[0];
    const endsLine = /^[ \t]*(?:$|[,.!;。！])/u.test(restOfLine);
    const onlyNamesLeft = restOfLine.trim().split(/\s+/).length <= 2
      && restOfLine.trim().split(/\s+/).every((word) => /^\p{Lu}/u.test(word));
    if (!endsLine && !onlyNamesLeft) return null;
  }
  return { name, start: tokens[0].start, end };
}

function pushCueNameHits(matches, source, regex, type, options, accept = () => true) {
  for (const cue of findCues(regex, source)) {
    if (!accept(cue)) continue;
    const extracted = extractCueName(source, cue.end, options);
    if (!extracted) continue;
    const already = matches.some((item) => item.start < extracted.end && item.end > extracted.start);
    if (already) continue;
    matches.push({
      type,
      value: mask(extracted.name),
      highlight: extracted.name,
      severity: "high",
      source: "cue",
      start: extracted.start,
      end: extracted.end,
    });
  }
}

function nameMentionedBefore(source, cue) {
  const sentenceStart = Math.max(
    source.lastIndexOf(".", cue.start - 1),
    source.lastIndexOf("!", cue.start - 1),
    source.lastIndexOf("?", cue.start - 1),
    source.lastIndexOf("\n", cue.start - 1),
  );
  return NAME_MENTION_RE.test(source.slice(sentenceStart + 1, cue.start));
}

const NAME_HIT_TYPES = new Set(["Applicant Name", "Inviting Person", "Sponsor", "Signature Name"]);

/** Every other whole-word occurrence of an already detected name token. */
function pushRepeatedNames(matches, source) {
  const words = new Map();
  for (const item of matches) {
    if (!NAME_HIT_TYPES.has(item.type)) continue;
    for (const word of item.highlight.split(/\s+/)) {
      if (word.length >= 3) words.set(word.toLowerCase(), item.type);
    }
  }
  for (const [word, type] of words) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}@._-])${escapeRegex(word)}(?![\\p{L}\\p{N}@])`, "giu");
    let match;
    while ((match = re.exec(source)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (matches.some((item) => item.start < end && item.end > start)) continue;
      matches.push({ type, value: mask(match[0]), highlight: match[0], severity: "high", source: "cue", start, end });
    }
  }
}

const NAME_TOKEN = /[\p{L}\p{M}][\p{L}\p{M}'’.−-]*/gu;
const STOP_PUNCT = /^\s*[,.;!?…，、。；]/u;

function restStartsWithOrigin(text, index) {
  const rest = text.slice(index).toLowerCase();
  return ORIGIN_CUES.some((cue) => rest.startsWith(cue.toLowerCase()));
}

/** Common 3-letter words and placeholders that are not names, e.g. "Name: yes", "name: xyz". */
const SHORT_NON_NAMES = new Set([
  "abc", "xyz", "xxx", "yyy", "zzz", "aaa", "nil", "nul", "n/a", "tbd", "tba", "etc",
  "yes", "yep", "nah", "not", "any", "all", "new", "old", "use", "see", "one", "two", "six", "ten",
  "the", "and", "but", "for", "nor", "yet", "are", "was", "has", "had", "can", "did", "got", "get",
  "put", "set", "let", "may", "say", "via", "per", "too", "now", "off", "out", "own", "why", "how",
  "who", "what", "its", "our", "his", "her", "him", "she", "you", "they", "them", "few", "lot",
  "bad", "big", "odd", "end", "due", "fee", "pay", "day", "age", "sex", "dob", "id", "pin", "ref",
  "box", "job", "law", "tax", "key", "way", "men", "kid", "son", "mom", "dad", "wife", "visa",
  "same", "full", "last", "first", "else", "wrong", "fine", "okay", "ok", "here", "also",
]);

function extractNameAfter(text, from) {
  let pos = from;
  while (pos < text.length && /[\s:–—\-是为はが는은인的の]+/u.test(text[pos])) {
    pos += 1;
  }
  if (pos < text.length && /["'«»]/.test(text[pos])) {
    pos += 1;
  }

  const tokens = [];
  let start = -1;
  let end = pos;
  NAME_TOKEN.lastIndex = pos;

  while (tokens.length < 4) {
    const match = NAME_TOKEN.exec(text);
    if (!match) break;
    if (match.index - end > 2) break;
    if (restStartsWithOrigin(text, match.index)) break;

    const word = match[0];
    const lower = word.toLowerCase();
    if (
      NAME_STOPWORDS.has(lower)
      || isExcludedNameToken(word)
      || isRefusalText(word)
      || isPiiLabelText(word, text)
      || ORIGIN_CUES.some((cue) => cue.toLowerCase() === lower)
    ) {
      if (tokens.length) break;
      end = match.index + word.length;
      continue;
    }
    if (word.length < 2) break;

    if (start === -1) start = match.index;
    tokens.push(word);
    end = match.index + word.length;
    if (STOP_PUNCT.test(text.slice(end))) break;
  }

  if (start === -1 || !tokens.length) return null;
  const name = tokens.join(" ");
  const cjkName = /[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff\uac00-\ud7af]/.test(name);
  // 3-letter names (Joe, Ann, Raj) right after a name cue are real names (ticket 282).
  if (name.length < 3 && !(cjkName && name.length >= 2)) return null;
  if (tokens.length === 1 && name.length === 3 && SHORT_NON_NAMES.has(name.toLowerCase())) return null;
  if (isPiiLabelText(name, text) || isRefusalText(name)) return null;
  return { name, start, end };
}

function findCues(regex, text) {
  const hits = [];
  regex.lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    hits.push({
      cue: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
    if (match[0].length === 0) regex.lastIndex += 1;
  }
  return hits;
}

function isNear(cue, country) {
  if (country.start < cue.end && cue.start < country.end) {
    return true;
  }
  const distance = country.start >= cue.end
    ? country.start - cue.end
    : cue.start - country.end;
  return distance >= 0 && distance <= 48;
}

function pushNationality(matches, seen, country) {
  const key = `${country.start}:${country.end}`;
  if (seen.has(key)) return;
  seen.add(key);
  matches.push({
    type: "Nationality",
    value: mask(country.alias),
    highlight: country.alias,
    severity: "high",
    source: "cue",
    start: country.start,
    end: country.end,
  });
}

export function detectCuePii(text, options = {}) {
  const source = String(text || "");
  if (!source.trim()) return [];

  if (!options.collapsed) {
    const collapsed = collapseSpacedPii(source);
    if (collapsed.changed) {
      return detectCuePii(collapsed.text, { ...options, collapsed: true }).map((hit) => {
        const remapped = remapPiiHit(hit, collapsed, source);
        if (remapped.highlight && remapped.highlight !== hit.highlight) remapped.value = mask(remapped.highlight);
        return remapped;
      });
    }
  }

  const matches = [];
  const seen = new Set();

  pushNamedCueHits(matches, source, INVITER_CUE_REGEX, "Inviting Person");
  pushNamedCueHits(matches, source, SPONSOR_CUE_REGEX, "Sponsor");
  pushNamedCueHits(matches, source, NAME_CUE_REGEX, "Applicant Name");
  const countryMentions = findCountryMentions(source);
  for (const cue of findCues(WEAK_NAME_CUE_REGEX, source)) {
    const extracted = extractWeakCueName(source, cue.end);
    if (!extracted) continue;
    if (countryMentions.some((item) => item.start <= extracted.start && item.end >= extracted.end)) continue;
    const already = matches.some((item) => item.start < extracted.end && item.end > extracted.start);
    if (already) continue;
    matches.push({
      type: "Applicant Name",
      value: mask(extracted.name),
      highlight: extracted.name,
      severity: "high",
      source: "cue",
      start: extracted.start,
      end: extracted.end,
    });
  }
  pushCueNameHits(matches, source, TITLE_CUE_REGEX, "Applicant Name");
  pushCueNameHits(matches, source, SIGNOFF_CUE_REGEX, "Signature Name", { mustEndLine: true });
  pushCueNameHits(matches, source, CORRECTION_CUE_REGEX, "Applicant Name", {}, (cue) => nameMentionedBefore(source, cue));
  pushPurposeHits(matches, source);

  const originHits = findCues(ORIGIN_CUE_REGEX, source);
  const countries = findCountryMentions(source);
  for (const country of countries) {
    if (originHits.some((cue) => isNear(cue, country))) {
      pushNationality(matches, seen, country);
    }
  }
  for (const cue of originHits) {
    const after = findCountryAfter(source, cue.end);
    if (after) {
      pushNationality(matches, seen, after);
    }
  }

  for (const place of detectPlaces(source, options)) {
    const already = matches.some((item) => item.start < place.end && item.end > place.start);
    if (already) continue;
    matches.push({ ...place, value: mask(place.highlight) });
  }

  for (const extracted of detectStandaloneNames(source)) {
    const already = matches.some((item) => item.start < extracted.end && item.end > extracted.start);
    if (already) continue;
    matches.push({
      type: "Applicant Name",
      value: mask(extracted.name),
      highlight: extracted.name,
      severity: "high",
      source: "cue",
      start: extracted.start,
      end: extracted.end,
    });
  }

  pushRepeatedNames(matches, source);
  return matches;
}

function pushNamedCueHits(matches, source, regex, type) {
  for (const cue of findCues(regex, source)) {
    const extracted = extractNameAfter(source, cue.end);
    if (!extracted) continue;
    const already = matches.some((item) => item.start < extracted.end && item.end > extracted.start);
    if (already) continue;
    matches.push({
      type,
      value: mask(extracted.name),
      highlight: extracted.name,
      severity: "high",
      source: "cue",
      start: extracted.start,
      end: extracted.end,
    });
  }
}

function extractPurposeAfter(text, from) {
  let pos = from;
  while (pos < text.length && /\s/u.test(text[pos])) {
    pos += 1;
  }
  if (pos >= text.length || !/[:–—\-]/u.test(text[pos])) {
    return null;
  }
  pos += 1;
  while (pos < text.length && /\s/u.test(text[pos])) {
    pos += 1;
  }
  const rest = text.slice(pos);
  const match = rest.match(/^[\p{L}\p{N}][^.!?\n]{1,80}/u);
  if (!match) return null;
  const value = match[0].trim().replace(/[,;，、]+$/u, "");
  if (value.length < 3 || isRefusalText(value) || isPiiLabelText(value, text)) {
    return null;
  }
  return { value, start: pos, end: pos + value.length };
}

function pushPurposeHits(matches, source) {
  for (const cue of findCues(PURPOSE_CUE_REGEX, source)) {
    const extracted = extractPurposeAfter(source, cue.end);
    if (!extracted) continue;
    const already = matches.some((item) => item.start < extracted.end && item.end > extracted.start);
    if (already) continue;
    matches.push({
      type: "Purpose of Application",
      value: mask(extracted.value),
      highlight: extracted.value,
      severity: "high",
      source: "cue",
      start: extracted.start,
      end: extracted.end,
    });
  }
}

function isNameLikeToken(word) {
  const token = String(word || "");
  if (token.length < 3) return false;
  if (!/^[\p{L}][\p{L}'’.\-]*$/u.test(token)) return false;
  if (/\.\p{L}/u.test(token)) return false;
  const lower = token.toLowerCase();
  return !NAME_STOPWORDS.has(lower)
    && !SIGNOFF_NON_NAMES.has(lower)
    && !KNOWN_ACRONYMS.has(lower)
    && !isExcludedNameToken(token)
    && !isPiiLabelText(token)
    && !isRefusalText(token);
}

function detectStandaloneNames(text) {
  if (looksLikeSentence(text)) return [];

  const hits = [];
  const tokenRe = /[\p{L}][\p{L}'’.\-]*/gu;
  const tokens = [];
  let match;
  while ((match = tokenRe.exec(text)) !== null) {
    tokens.push({ word: match[0], start: match.index, end: match.index + match[0].length });
  }

  let index = 0;
  while (index < tokens.length) {
    if (!isNameLikeToken(tokens[index].word)) {
      index += 1;
      continue;
    }
    let last = index;
    while (last + 1 < tokens.length && isNameLikeToken(tokens[last + 1].word)) {
      const gap = text.slice(tokens[last].end, tokens[last + 1].start);
      if (!/^\s+$/.test(gap)) break;
      last += 1;
    }
    const run = tokens.slice(index, last + 1);
    const name = run.map((item) => item.word).join(" ");
    if (run.length >= 2) {
      hits.push({ name, start: run[0].start, end: run[run.length - 1].end });
    }
    index = last + 1;
  }

  return hits;
}

export { NAME_INTRO_CUES, ORIGIN_CUES, INVITER_CUES, SPONSOR_CUES, PURPOSE_CUES, WEAK_NAME_CUES, SIGNOFF_CUES, NAME_TITLE_CUES, cuePattern };
