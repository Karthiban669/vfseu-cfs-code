/**
 * Place names anywhere in the text: countries, cities, areas, streets.
 * Shared by the browser (piiHighlight) and the Node service.
 */

import { findCountryMentions } from "./lexicon/countryAliases.js";
import { MAJOR_CITY_NAMES } from "./lexicon/cityNames.js";
import { NAME_STOPWORDS } from "./lexicon/nameOriginCues.js";
import { isExcludedNameToken } from "./lexicon/commonNameExclusions.js";

const LANGUAGE_WORDS = new Set([
  "english", "french", "spanish", "german", "chinese", "arabic", "russian", "portuguese",
  "italian", "japanese", "korean", "thai", "turkish", "dutch", "swedish", "polish", "greek",
  "vietnamese", "indonesian", "mongolian", "burmese", "nepali", "ukrainian", "persian",
  "malay", "français", "francaise", "español", "italiano", "svenska",
]);

const EXTRA_CITY_NAMES = [
  "madras", "bombay", "calcutta", "bangalore", "gothenburg", "peking", "saigon", "rangoon",
  "ulaanbaatar", "ulan bator", "new york", "washington dc", "hong kong", "kuala lumpur",
  "velachery", "adyar", "guindy", "porur", "mylapore", "egmore", "nungambakkam", "kodambakkam",
  "perungudi", "sholinganallur", "thoraipakkam", "medavakkam", "pallavaram", "chromepet", "ambattur",
  "avadi", "vadapalani", "saidapet", "royapettah", "triplicane", "thiruvanmiyur", "ekkatuthangal",
  "koyambedu", "perambur", "madipakkam", "keelkattalai", "nanganallur", "alandur", "teynampet",
  "alwarpet", "kilpauk", "purasawalkam", "washermanpet", "tondiarpet", "mogappair", "villivakkam",
  "kolathur", "madhavaram", "ennore", "thiruvottiyur", "t nagar", "k k nagar", "kk nagar",
  "koramangala", "indiranagar", "whitefield", "jayanagar", "marathahalli", "hebbal", "yelahanka",
  "electronic city", "andheri", "bandra", "borivali", "dadar", "powai", "kurla", "malad", "goregaon",
  "dwarka", "rohini", "saket", "noida", "gurgaon", "gurugram", "karol bagh", "connaught place",
  "gachibowli", "madhapur", "kukatpally", "secunderabad", "banjara hills", "jubilee hills", "hitech city",
  "ченнаи", "мумбаи", "дели", "москва", "москве", "москвы", "санкт-петербург", "стокгольм",
  "лондон", "париж", "пекин", "улан-батор", "улаанбаатар", "катманду",
  "金奈", "孟买", "新德里", "德里", "北京", "上海", "广州", "深圳", "香港", "斯德哥尔摩", "伦敦", "巴黎", "东京",
  "चेन्नई", "मुंबई", "दिल्ली", "नई दिल्ली", "कोलकाता", "बेंगलुरु", "काठमाडौं", "काठमांडू",
  "சென்னை", "மும்பை", "டெல்லி", "கோயம்புத்தூர்", "மதுரை",
  "القاهرة", "الرياض", "دبي", "أبوظبي", "عمان", "بغداد", "دمشق", "بيروت",
  "กรุงเทพ", "กรุงเทพฯ", "เชียงใหม่", "ภูเก็ต",
  "hà nội", "ha noi", "thành phố hồ chí minh", "hồ chí minh", "đà nẵng",
  "ရန်ကုန်", "မန္တလေး", "နေပြည်တော်",
  "東京", "大阪", "서울", "부산",
];

function normalizePlace(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const MAJOR_CITY_SET = new Set([...MAJOR_CITY_NAMES, ...EXTRA_CITY_NAMES.map(normalizePlace)]);
const UNSPACED_CITY_NAMES = EXTRA_CITY_NAMES
  .filter((name) => /[\u0E00-\u0E7F\u1000-\u109F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/u.test(name))
  .sort((a, b) => b.length - a.length);

const WORD_TOKEN = /[\p{L}\p{M}][\p{L}\p{M}'’.\-]*/gu;

function tokenize(text) {
  const tokens = [];
  WORD_TOKEN.lastIndex = 0;
  let match;
  while ((match = WORD_TOKEN.exec(text)) !== null) {
    const raw = match[0].replace(/[.\-']+$/u, "");
    if (!raw) continue;
    tokens.push({ raw, norm: normalizePlace(raw), start: match.index, end: match.index + raw.length });
  }
  return tokens;
}

function isCapitalised(word) {
  return /^\p{Lu}/u.test(word);
}

function hasCase(word) {
  return word.toLowerCase() !== word.toUpperCase();
}

function pushHit(hits, text, start, end, type) {
  if (hits.some((item) => item.start < end && item.end > start)) return;
  const highlight = text.slice(start, end);
  hits.push({ type, highlight, start, end });
}

function collectCityHits(text, tokens, hits, citySet, requireCapital) {
  for (let i = 0; i < tokens.length; i += 1) {
    for (let size = 4; size >= 1; size -= 1) {
      const run = tokens.slice(i, i + size);
      if (run.length < size) continue;
      const gapsOk = run.every((token, idx) => idx === 0 || /^[\s\-]+$/u.test(text.slice(run[idx - 1].end, token.start)));
      if (!gapsOk) continue;
      const key = run.map((token) => token.norm).join(" ");
      if (!citySet.has(key)) continue;
      if (requireCapital && hasCase(run[0].raw) && !isCapitalised(run[0].raw)) continue;
      pushHit(hits, text, run[0].start, run[run.length - 1].end, "Location");
      i += size - 1;
      break;
    }
  }
}

const STREET_TYPES_STRICT = "street|st\\.?|road|rd\\.?|avenue|ave\\.?|lane|ln\\.?|drive|boulevard|blvd|highway|expressway|terrace|crescent|square|plaza|main\\s+road|cross\\s+road|cross|extension|bazaar";
const STREET_TYPES_LOOSE = "salai|nagar|colony|layout|marg|chowk|vihar|enclave|puram|pettai|kottai|bagh|ganj|gunj|mohalla|sector\\s+\\d+|phase\\s+\\d+|block\\s+[a-z0-9]+";

function caseFold(pattern) {
  return pattern.replace(/\\.|[a-z]/g, (ch) => (ch.length > 1 ? ch : `[${ch}${ch.toUpperCase()}]`));
}

const STRICT_STREET_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:\\d+(?:st|nd|rd|th)?|\\p{Lu}[\\p{L}\\p{M}'’.\\-]*|\\p{Lu}{1,4})(?:\\s+\\p{Lu}[\\p{L}\\p{M}'’.\\-]*){0,2}\\s+(?:${caseFold(STREET_TYPES_STRICT)})(?![\\p{L}\\p{N}])`,
  "gu",
);
const LOOSE_STREET_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])[\\p{L}\\p{M}][\\p{L}\\p{M}'’.\\-]*(?:\\s+[\\p{L}\\p{M}][\\p{L}\\p{M}'’.\\-]*)?\\s+(?:${STREET_TYPES_LOOSE})(?![\\p{L}\\p{N}])`,
  "giu",
);
const AREA_SUFFIX_RE =
  /(?<![\p{L}\p{N}])[\p{L}\p{M}]{3,}(?:nagar|puram|pakkam|bakkam|palayam|halli|abad|ganj|gunj|wadi|gatan|vägen|vagen|straße|strasse|straat|gasse|salai|kottai|pettai|patti|ville)(?![\p{L}\p{N}])/giu;
const PREFIX_STREET_RE = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:rue|calle|avenida|viale|piazza|praça|praca|rua|jalan|jl\\.|đường|duong|phố|pho|ulica|ul\\.|улица|ул\\.|проспект|пр-т|шоссе|переулок|бульвар|caddesi|cadde|sokak|sokağı|sk\\.|mahallesi|mah\\.|شارع|حي)\\s+[\\p{L}\\p{M}\\p{N}][\\p{L}\\p{M}\\p{N}'’.\\-]*(?:\\s+[\\p{L}\\p{M}\\p{N}][\\p{L}\\p{M}\\p{N}'’.\\-]*)?",
  "giu",
);
const NATIVE_STREET_RE = /(?:ถนน|ซอย)[\u0E00-\u0E7F]{2,}|[\u0900-\u097F]{2,}(?:नगर|मार्ग|पुर|बाद|गंज|चौक)(?![\u0900-\u097F])|[\u0B80-\u0BFF]{2,}(?:நகர்|சாலை|புரம்|பாக்கம்|பேட்டை|தெரு)(?![\u0B80-\u0BFF])|[\u4E00-\u9FFF]{1,6}(?:路|街|大道|巷|胡同|区|县|镇)|[\u3040-\u30FF\u4E00-\u9FFF]{1,6}(?:丁目|番地)/gu;

const STREET_LEAD_STOPWORDS = new Set([
  "the", "a", "an", "my", "your", "our", "this", "that", "on", "in", "at", "by", "to", "from", "near",
  "main", "same", "next", "any", "which", "what", "every", "one", "other", "new", "old",
]);

function leadWordOk(match) {
  const lead = match.split(/\s+/)[0].toLowerCase();
  return !STREET_LEAD_STOPWORDS.has(lead) && !NAME_STOPWORDS.has(lead);
}

function collectPattern(text, regex, hits, check) {
  regex.lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (check && !check(match[0])) {
      const firstGap = match[0].search(/\s/);
      regex.lastIndex = match.index + (firstGap > 0 ? firstGap : 1);
      continue;
    }
    pushHit(hits, text, match.index, match.index + match[0].length, "Address / Area");
    if (match[0].length === 0) regex.lastIndex += 1;
  }
}

function collectCountryHits(text, hits) {
  for (const country of findCountryMentions(text)) {
    const lower = country.alias.toLowerCase();
    if (LANGUAGE_WORDS.has(lower)) continue;
    if (isExcludedNameToken(lower)) continue;
    // "US"/"UK" codes count only as nationality (next to "citizen", "I am from"), not as a bare place.
    if (country.alias.length === 2) continue;
    pushHit(hits, text, country.start, country.end, "Country");
  }
}

function collectUnspacedCities(text, hits) {
  for (const name of UNSPACED_CITY_NAMES) {
    let from = 0;
    while (from < text.length) {
      const at = text.indexOf(name, from);
      if (at === -1) break;
      pushHit(hits, text, at, at + name.length, "Location");
      from = at + name.length;
    }
  }
}

/**
 * @param {string} text
 * @param {{ extraCities?: Set<string> }} [options] extraCities need a capital initial (Latin/Cyrillic).
 */
export function detectPlaces(text, options = {}) {
  const source = String(text || "");
  if (!source.trim()) return [];
  const hits = [];

  collectPattern(source, PREFIX_STREET_RE, hits);
  collectPattern(source, STRICT_STREET_RE, hits, leadWordOk);
  collectPattern(source, LOOSE_STREET_RE, hits, leadWordOk);
  collectPattern(source, AREA_SUFFIX_RE, hits);
  collectPattern(source, NATIVE_STREET_RE, hits);

  collectCountryHits(source, hits);

  const tokens = tokenize(source);
  collectCityHits(source, tokens, hits, MAJOR_CITY_SET, false);
  if (options.extraCities && options.extraCities.size) {
    collectCityHits(source, tokens, hits, options.extraCities, true);
  }
  collectUnspacedCities(source, hits);

  return hits
    .sort((a, b) => a.start - b.start)
    .map((item) => ({
      type: item.type,
      value: item.highlight,
      highlight: item.highlight,
      severity: "high",
      source: "place",
      start: item.start,
      end: item.end,
    }));
}
