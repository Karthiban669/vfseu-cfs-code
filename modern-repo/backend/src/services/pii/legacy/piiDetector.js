/**
 * Regex / structured PII layer. Cue + NLP layers catch names and
 * nationalities this file cannot see from shape alone.
 */

import { PII_PHRASES, BENIGN_CONTEXT_KEYWORDS } from "./lexicon/piiPhrases.js";
import { findCountryAfter } from "./lexicon/countryAliases.js";
import { isPiiLabelText, isRefusalText } from "./lexicon/piiLabels.js";
import { detectSpokenNumbers } from "./spokenNumberDetector.js";
import { NAME_STOPWORDS } from "./lexicon/nameOriginCues.js";
import { SENTENCE_HINT_WORDS } from "./lexicon/sentenceHints.js";
import { collapseSpacedPii, remapPiiHit } from "./spacedPiiNormalizer.js";

const KEYWORD_TRANSLATIONS = PII_PHRASES;

const URL_TLD = "com|org|net|edu|gov|io|co|uk|info|biz|xyz|online|site|app|dev|ai|me|us|ca|au|de|fr|ru|cn|jp|br|in|id|ph|my|nz|nl|es|it|ch|se|no|dk|fi|pl|cz|tr|sa|qa|lk|np|vn|th|mx|cc|tv|ly|eu|be|at|ie|pt|kr|tw|ar|cl";

const UNSAFE_CODE_PATTERNS = [
  { type: "URL / website", regex: new RegExp(`(?:https?:\\/\\/|ftp:\\/\\/|www\\.)[^\\s<>"'\\]]+`, "gi") },
  { type: "URL / website", regex: new RegExp(`\\b(?:xn--[a-z0-9-]{2,}|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${URL_TLD})\\b(?:[\\/\\?#][^\\s<>"']*)?`, "gi") },
  { type: "Unsafe script / HTML", regex: /<\s*\/?\s*[a-z!?]|javascript\s*:|vbscript\s*:|on(?:error|load|click)\s*=/gi },
  { type: "SQL / injection content", regex: /\b(?:union\b[\s\S]{0,80}\bselect|insert\s+into|delete\s+from|drop\s+(?:table|database)|waitfor\s+delay)\b/gi },
];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ASCII_OR_LATIN = /^[\x00-\x7F\u00C0-\u017F\s./'’-]+$/;

function buildAlternation(phrases) {
  return [...phrases]
    .sort((a, b) => b.length - a.length)
    .map((p) => {
      const esc = escapeRegex(p);
      return ASCII_OR_LATIN.test(p) ? `\\b${esc}\\b` : esc;
    })
    .join("|");
}

function flattenKeywords() {
  const flat = [];
  for (const [concept, langs] of Object.entries(KEYWORD_TRANSLATIONS)) {
    for (const [lang, phrases] of Object.entries(langs)) {
      for (const phrase of phrases) {
        flat.push({ concept, lang, phrase });
      }
    }
  }
  return flat;
}

const FLAT_KEYWORDS = flattenKeywords();
const KEYWORD_REGEX = new RegExp(buildAlternation(FLAT_KEYWORDS.map((k) => k.phrase)), "giu");
const PHRASE_TO_ENTRY = new Map(FLAT_KEYWORDS.map((k) => [k.phrase.toLowerCase(), k]));
const BENIGN_REGEX = new RegExp(buildAlternation(BENIGN_CONTEXT_KEYWORDS), "giu");

function luhnCheck(numStr) {
  const digits = numStr.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const MONTH_NAMES =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?" +
  "|jan(?:vier)?|f[eé]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[eé]cembre" +
  "|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre" +
  "|januari|februari|maart|maret|mei|juli|agustus|oktober|desember" +
  "|januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december" +
  "|januar|februar|m[aä]rz|maerz|april|mai|juni|juli|august|oktober|dezember" +
  "|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre" +
  "|janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro" +
  "|ocak|[sş]ubat|mart|nisan|may[iı]s|haziran|temmuz|a[gğ]ustos|eyl[uü]l|ekim|kas[iı]m|aral[iı]k" +
  "|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря" +
  "|січня|лютого|березня|квітня|травня|червня|липня|серпня|вересня|жовтня|листопада|грудня" +
  "|जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर" +
  "|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر";

const STREET_TYPES =
  "rue|via|street|st\\.?|road|rd\\.?|avenue|ave\\.?|lane|ln\\.?|drive|dr\\.?|blvd|boulevard|way|place|pl\\.?|court|ct\\.?|circle|crescent|strasse|straat|plaza|nagar|layout|colony|gali|marg|sector|block";

const DATE_MONTH_BODY =
  `(?:` +
  `\\d{1,2}(?:st|nd|rd|th)?[\\s./\\-]+(?:${MONTH_NAMES})\\.?[\\s./\\-]+\\d{2,4}` +
  `|` +
  `(?:${MONTH_NAMES})\\.?[\\s./\\-]+\\d{1,2}(?:st|nd|rd|th)?[,\\s./\\-]+\\d{2,4}` +
  `)`;

const ADDRESS_BODY =
  `\\d{1,5}(?:\\s*,\\s*|\\s+)` +
  `(?:` +
  `(?:${STREET_TYPES})\\s+[\\p{L}0-9][\\p{L}0-9'.\\-]*` +
  `|` +
  `[\\p{L}][\\p{L}0-9'.\\-]*(?:\\s+[\\p{L}][\\p{L}0-9'.\\-]*){0,5}\\s+(?:${STREET_TYPES})` +
  `)` +
  `(?:\\s*,\\s*[\\p{L}0-9'.\\-]+(?:\\s+[\\p{L}0-9'.\\-]*){0,4}){0,4}`;

const FILE_EXTENSIONS =
  "pdf|jpe?g|jpe|jfif|png|gif|bmp|tiff?|webp|heic|heif|svg|psd|raw|cr2|nef" +
  "|docx?|dotx?|odt|rtf|txt|pages|xlsx?|xlsm|csv|ods|numbers|pptx?|odp|key" +
  "|zip|rar|7z|tar|gz|tgz|bz2|exe|msi|bat|cmd|sh|ps1|apk|ipa|dmg|iso|jar" +
  "|mp3|mp4|m4a|m4v|mov|avi|mkv|wmv|wav|ogg|flac|3gp|eml|msg|vcf|ics|xml|json|html?|php|aspx?|jsp|py";

const FILE_NAME_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}@])(?:[\\p{L}\\p{N}_()\\[\\]~-]+(?:\\.[\\p{L}\\p{N}_()\\[\\]~-]+)*)?\\.(?:${FILE_EXTENSIONS})(?![\\p{L}\\p{N}])`,
  "giu",
);

const PAYMENT_APPS =
  "g-?pay|google\\s*pay|paytm|phone\\s*pe|phonepe|bhim|amazon\\s*pay|mobikwik|free\\s*charge|bharat\\s*pe|bharatpe" +
  "|whatsapp\\s*pay|paypal|venmo|cash\\s*app|zelle|revolut|skrill|alipay|wechat\\s*pay|gcash|grab\\s*pay|go-?pay" +
  "|shopee\\s*pay|true\\s*money|prompt\\s*pay|momo|zalo\\s*pay|kakao\\s*pay|line\\s*pay|paypay|swish|vipps" +
  "|apple\\s*pay|samsung\\s*pay|upi";

const PAYMENT_APP_NUMBER_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${PAYMENT_APPS})(?:[\\s-]+(?:id|number|no\\.?|upi|vpa|wallet|account|mobile|is|my)){0,3}\\s*[:#\\-]?\\s*\\+?\\d[\\d\\s().-]{5,22}\\d(?![\\d])`,
  "giu",
);

const TIER1_PATTERNS = [
  { type: "Email", regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { type: "File Name", regex: FILE_NAME_REGEX },
  { type: "Payment App Number", regex: PAYMENT_APP_NUMBER_REGEX },
  { type: "UPI ID", regex: /[\w.]{2,64}@(?:oksbi|okhdfcbank|okicici|okaxis|okbizaxis|paytm|ptyes|ptsbi|pthdfc|ptaxis|ybl|apl|axl|ibl|upi|waicici|wahdfcbank|wasbi|waaxis|freecharge|ikwik|hdfcbank|sbi|icici|axisbank|axis|pnb|ubi|yesbank|yesbankltd|kotak|airtel|fbl|idfcbank|jupiteraxis|naviaxis|abfspay|sliceaxis|barodampay|unionbank|federal|rbl|aubank|indus|pingpay)\b/gi },
  { type: "UPI ID", regex: /[a-zA-Z0-9._]{2,64}@[a-zA-Z]{2,15}\b(?!\.)/g },
  { type: "PAN", regex: /\b[A-Z]{5}\d{4}[A-Z]\b/gi },
  { type: "Credit Card", regex: /\b(?:\d{4}[\s-]){3}\d{4}\b/g },
  { type: "Aadhaar", regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b(?![\s-]?\d)/g },
  { type: "Visa Application Reference", regex: /\b(?:GWF|VAF)[\s-]?\d{6,12}\b/gi },
  // Mission/country-style visa codes, only kept when "visa" (etc.) is nearby: "visa SWE 123"
  { type: "Visa Application Reference", regex: /\b[A-Z]{2,4}[\s-]\d{3,12}\b/g, requiresVisaContext: true },
  { type: "Residence Permit Number", regex: /\bRP[\s:-]?[A-Z]?\d{6,12}\b/gi },
  { type: "Biometric Reference Number", regex: /\bBIO[\s:-]?\d{6,12}\b/gi },
  { type: "Immigration File Number", regex: /\bIMM[\s-]?\d{4}[\s-]?\d{4,8}\b/gi },
  { type: "Travel Document Number", regex: /\bTD[\s:-]?\d{6,12}\b/gi },
  { type: "Application / Appointment ID", regex: /\b[A-Z]{2,8}-[A-Z]{2,4}\d{5,12}(?:\/\d{1,3})?\b/g },
  { type: "Reference / URN Number", regex: /\b[A-Z]{2,5}\d{8,16}(?:\/\d{1,3})?\b/g },
  { type: "Passport Number", regex: /\b[A-Z]{1,2}\d{6,9}\b/g },
  { type: "IBAN", regex: /\b[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{3,4}){2,7}\b/g },
  { type: "International Phone Number", regex: /\+\d{1,3}[-.\s]?\(?\d{1,4}\)?(?:[-.\s]?\d{2,4}){2,4}\b/g },
  { type: "Local Phone Number (grouped)", regex: /\(\d{2,4}\)[-.\s]?\d{2,4}(?:[-.\s]?\d{2,4}){0,3}|\b\d{2,4}[-.\s]\d{2,4}[-.\s]\d{2,4}(?:[-.\s]?\d{0,4})?\b/g },
  { type: "Date (numeric)", regex: /\b(?:\d{4}[/\-.]\d{1,2}[/\-.]\d{1,2}|\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4})\b/g },
  { type: "Date (CJK)", regex: /\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日/g },
  {
    type: "Date (month name)",
    regex: new RegExp(`\\b${DATE_MONTH_BODY}\\b`, "giu"),
  },
  {
    type: "Address",
    regex: new RegExp(`\\b${ADDRESS_BODY}\\b`, "giu"),
  },
  { type: "Solid Digit Block", regex: /\b\d{9,19}\b/g },
];

const PROXIMITY_WINDOW = 60;
const BENIGN_SUPPRESSION_WINDOW = 40;
const VALUE_TOKEN_REGEX = /\b(?:[A-Za-z0-9]+[\-/]?){1,4}\d[A-Za-z0-9\-/]*\b/;
const CAPITALIZED_NAME_REGEX = /\b[A-Z][A-Za-z]+(?:[ \t]+[A-Z][A-Za-z]+){0,2}\b/;
const UNICODE_NAME_REGEX = /[\p{L}\p{M}][\p{L}\p{M}'’.\-]{1,}(?:[ \t]+[\p{L}\p{M}][\p{L}\p{M}'’.\-]{1,}){0,3}/u;
const DATE_VALUE_REGEX = new RegExp(
  `\\b(?:\\d{4}[/\\-.]\\d{1,2}[/\\-.]\\d{1,2}|\\d{1,2}[/\\-.]\\d{1,2}[/\\-.]\\d{2,4}|${DATE_MONTH_BODY})\\b`,
  "i",
);
const ADDRESS_VALUE_REGEX = new RegExp(`\\b${ADDRESS_BODY}\\b`, "iu");
const EMAIL_VALUE_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_VALUE_REGEX = /(?:\+\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{2,4}(?:[-.\s]?\d{2,4}){1,3}/;
const ID_CONCEPTS = new Set([
  "passport",
  "travel_document",
  "visa_reference",
  "reference_number",
  "appointment",
  "bank_account",
  "credit_card",
  "upi",
  "pan",
  "aadhaar",
  "national_id",
  "biometric_ref",
  "employer_number",
  "immigration_file",
  "residence_permit",
  "bank_card",
  "application_id",
  "group_urn",
  "token_number",
]);
const GENERIC_VALUE_WORDS = new Set([
  "not", "disclosed", "the", "a", "an", "and", "or", "for", "from", "your", "our",
  "process", "renewal", "requirements", "requirement", "equivalent", "accepted",
  "documents", "document", "valid", "proof", "help", "understanding", "category",
  "applying", "under", "residents", "wondering", "about", "some", "need",
  "identity", "national", "visa", "centre", "center", "please", "what", "which",
]);

function looksLikePersonName(value) {
  const words = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const useful = words.filter((word) => {
    const lower = word.toLowerCase();
    if (GENERIC_VALUE_WORDS.has(lower) || NAME_STOPWORDS.has(lower) || SENTENCE_HINT_WORDS.has(lower)) return false;
    if (isPiiLabelText(word) || isRefusalText(word)) return false;
    if (/^\d+$/.test(word)) return false;
    return word.length >= 2;
  });
  return useful.length >= 1 && useful.join(" ").length >= 3;
}

function matchInWindows(regex, after, before) {
  const afterMatch = after.match(regex);
  if (afterMatch) {
    return { match: afterMatch, fromAfter: true };
  }
  const beforeMatch = before.match(regex);
  if (beforeMatch) {
    return { match: beforeMatch, fromAfter: false };
  }
  return null;
}

function usableValue(match, source) {
  if (!match || !match[0]) return null;
  const value = String(match[0]).trim();
  if (!value || isRefusalText(value) || isPiiLabelText(value, source)) return null;
  return match;
}

function extractKeywordValue(hit, after, before, source) {
  const concept = hit.concept;

  if (concept === "date_of_birth") {
    const found = matchInWindows(DATE_VALUE_REGEX, after, before);
    return found ? usableValue(found.match, source) : null;
  }
  if (concept === "email") {
    const found = matchInWindows(EMAIL_VALUE_REGEX, after, before);
    return found ? usableValue(found.match, source) : null;
  }
  if (concept === "phone" || concept === "mobile") {
    const found = matchInWindows(PHONE_VALUE_REGEX, after, before);
    return found ? usableValue(found.match, source) : null;
  }
  if (concept === "nationality") {
    const country = findCountryAfter(after, 0, PROXIMITY_WINDOW)
      || findCountryAfter(before, 0, PROXIMITY_WINDOW);
    if (!country || isPiiLabelText(country.alias, source)) return null;
    return { 0: country.alias, index: country.start };
  }
  if (concept === "applicant_name" || concept === "applicant" || concept === "inviting_person" || concept === "sponsor") {
    const labelled = /^[ \t]*[:：\-–—]/u.test(after);
    const found = after.match(CAPITALIZED_NAME_REGEX) || (labelled ? after.match(UNICODE_NAME_REGEX) : null);
    if (found && looksLikePersonName(found[0]) && usableValue(found, source)) return found;
    return null;
  }
  if (concept === "purpose_of_application") {
    if (!/^[\s]*[:–—-]/.test(after)) return null;
    const found = after.match(/[:–—-]\s*([\p{L}\p{N}][^.!?\n]{1,80})/u);
    if (found && usableValue([found[1]], source)) {
      return { 0: found[1].trim(), index: after.indexOf(found[1]) };
    }
    return null;
  }
  if (concept === "address") {
    const found = matchInWindows(ADDRESS_VALUE_REGEX, after, before);
    return found ? usableValue(found.match, source) : null;
  }
  if (ID_CONCEPTS.has(concept)) {
    const found = matchInWindows(VALUE_TOKEN_REGEX, after, before);
    if (found && /\d/.test(found.match[0])) return usableValue(found.match, source);
    return null;
  }
  return null;
}

export function mask(value) {
  const text = String(value || "");
  if (text.length <= 4) return "*".repeat(text.length);
  return text.slice(0, 2) + "*".repeat(Math.max(0, text.length - 4)) + text.slice(-2);
}

function pushMatch(matches, claimedRanges, item) {
  matches.push(item);
  if (Number.isFinite(item.start) && Number.isFinite(item.end)) {
    claimedRanges.push([item.start, item.end]);
  }
}

function overlapsClaimed(claimedRanges, start, end) {
  return claimedRanges.some(([s, e]) => start < e && end > s);
}

export function detectPII(text, options = {}) {
  if (!text || typeof text !== "string") {
    return { isPII: false, severity: "none", matches: [] };
  }

  if (!options.collapsed) {
    const collapsed = collapseSpacedPii(text);
    if (collapsed.changed) {
      const result = detectPII(collapsed.text, { collapsed: true });
      result.matches = result.matches.map((hit) => {
        const remapped = remapPiiHit(hit, collapsed, text);
        if (remapped.highlight && remapped.highlight !== hit.highlight) remapped.value = mask(remapped.highlight);
        return remapped;
      });
      for (const [start, end] of collapsed.spacedDigitSpans) {
        if (result.matches.some((item) => Number.isFinite(item.start) && item.start < end && item.end > start)) continue;
        const highlight = text.slice(start, end);
        result.matches.push({
          type: "Digit sequence",
          value: mask(highlight),
          highlight,
          severity: "high",
          source: "spaced",
          start,
          end,
        });
      }
      const hasHigh = result.matches.some((item) => item.severity === "high");
      const hasMedium = result.matches.some((item) => item.severity === "medium");
      result.isPII = result.matches.length > 0;
      result.severity = hasHigh ? "high" : hasMedium ? "medium" : "none";
      return result;
    }
  }

  const matches = [];
  const claimedRanges = [];

  const benignSpans = [];
  BENIGN_REGEX.lastIndex = 0;
  let bm;
  while ((bm = BENIGN_REGEX.exec(text)) !== null) {
    benignSpans.push([bm.index, bm.index + bm[0].length]);
  }
  const nearBenignContext = (start, end) =>
    benignSpans.some(([s, e]) => start - e <= BENIGN_SUPPRESSION_WINDOW && s - end <= BENIGN_SUPPRESSION_WINDOW);

  const keywordHits = [];
  KEYWORD_REGEX.lastIndex = 0;
  let km;
  while ((km = KEYWORD_REGEX.exec(text)) !== null) {
    const entry = PHRASE_TO_ENTRY.get(km[0].toLowerCase()) || { phrase: km[0], lang: "?" };
    keywordHits.push({
      keyword: entry.phrase,
      concept: entry.concept,
      lang: entry.lang,
      start: km.index,
      end: km.index + km[0].length,
    });
  }

  const priorityTypes = new Set([
    "Email",
    "File Name",
    "Payment App Number",
    "UPI ID",
    "PAN",
    "Aadhaar",
    "Visa Application Reference",
    "Residence Permit Number",
    "Biometric Reference Number",
    "Immigration File Number",
    "Travel Document Number",
    "Application / Appointment ID",
    "Reference / URN Number",
    "Passport Number",
    "Credit Card",
    "IBAN",
  ]);
  const priorityPatterns = TIER1_PATTERNS.filter((item) => priorityTypes.has(item.type));
  const remainingPatterns = TIER1_PATTERNS.filter((item) => !priorityTypes.has(item.type));

  const hasVisaCue = /\b(?:visa|visum|visado|visering|schengen|gwf|vaf)\b/iu.test(text);
  for (const { type, regex, requiresVisaContext } of priorityPatterns) {
    if (requiresVisaContext && !hasVisaCue) continue;
    regex.lastIndex = 0;
    let vm;
    while ((vm = regex.exec(text)) !== null) {
      const raw = vm[0];
      const start = vm.index;
      const end = start + raw.length;
      if (overlapsClaimed(claimedRanges, start, end)) continue;
      if (requiresVisaContext) {
        const around = text.slice(Math.max(0, start - 60), Math.min(text.length, end + 20));
        if (!/\b(?:visa|visum|visado|visering|schengen|gwf|vaf)\b/iu.test(around)) continue;
      }
      pushMatch(matches, claimedRanges, {
        type,
        value: mask(raw),
        highlight: raw,
        severity: "high",
        source: "regex",
        start,
        end,
      });
    }
  }

  for (const { type, regex } of UNSAFE_CODE_PATTERNS) {
    regex.lastIndex = 0;
    let vm;
    while ((vm = regex.exec(text)) !== null) {
      const raw = vm[0];
      const start = vm.index;
      const end = start + raw.length;
      if (overlapsClaimed(claimedRanges, start, end)) continue;
      // Keep PII abbreviations like ref.no / app.no / apt.no out of the URL detector (.no TLD).
      if (type === "URL / website" && (isPiiLabelText(raw, text) || /^(?:ref|app|apt|appt|appl|tel|mob|ppt|pp)\.no\.?$/i.test(raw))) {
        continue;
      }
      pushMatch(matches, claimedRanges, {
        type,
        value: mask(raw),
        highlight: raw,
        severity: "high",
        source: "regex",
        start,
        end,
      });
    }
  }

  for (const spoken of detectSpokenNumbers(text)) {
    if (overlapsClaimed(claimedRanges, spoken.start, spoken.end)) continue;
    pushMatch(matches, claimedRanges, spoken);
  }

  const specificFirst = [
    ...remainingPatterns.filter((p) => p.type !== "Solid Digit Block"),
    ...remainingPatterns.filter((p) => p.type === "Solid Digit Block"),
  ];

  for (const { type, regex } of specificFirst) {
    regex.lastIndex = 0;
    let vm;
    while ((vm = regex.exec(text)) !== null) {
      const raw = vm[0];
      const start = vm.index;
      const end = start + raw.length;
      if (overlapsClaimed(claimedRanges, start, end)) continue;

      if (type === "Solid Digit Block") {
        if (raw.length >= 13 && raw.length <= 19 && luhnCheck(raw)) {
          pushMatch(matches, claimedRanges, {
            type: "Credit Card",
            value: mask(raw),
            highlight: raw,
            severity: "high",
            source: "regex",
            start,
            end,
          });
        } else if (nearBenignContext(start, end)) {
          claimedRanges.push([start, end]);
        } else {
          pushMatch(matches, claimedRanges, {
            type: "Digit sequence (unlabeled — verify)",
            value: mask(raw),
            highlight: raw,
            severity: "medium",
            source: "regex",
            start,
            end,
          });
        }
        continue;
      }

      if (type === "Local Phone Number (grouped)") {
        const digitsOnly = raw.replace(/\D/g, "");
        if (digitsOnly.length >= 13 && digitsOnly.length <= 19 && luhnCheck(raw)) {
          pushMatch(matches, claimedRanges, {
            type: "Credit Card",
            value: mask(raw),
            highlight: raw,
            severity: "high",
            source: "regex",
            start,
            end,
          });
          continue;
        }
        if (nearBenignContext(start, end)) {
          claimedRanges.push([start, end]);
          continue;
        }
      }

      const dateOnlyWarn = type.startsWith("Date") && !/\b(dob|d\.o\.b|birth|born|naissance|geburt|födels|рождения|date of birth)\b/i.test(text);
      pushMatch(matches, claimedRanges, {
        type,
        value: mask(raw),
        highlight: raw,
        severity: dateOnlyWarn ? "medium" : "high",
        source: "regex",
        start,
        end,
      });
    }
  }

  for (const hit of keywordHits) {
    if (nearBenignContext(hit.start, hit.end)) continue;

    const windowStart = hit.end;
    const after = text.slice(windowStart, Math.min(text.length, hit.end + PROXIMITY_WINDOW));
    const before = text.slice(Math.max(0, hit.start - PROXIMITY_WINDOW), hit.start);
    const valueMatch = extractKeywordValue(hit, after, before, text);
    if (!valueMatch) {
      continue;
    }

    const inAfter = after.indexOf(valueMatch[0]) !== -1;
    const vStart = inAfter
      ? windowStart + after.indexOf(valueMatch[0])
      : Math.max(0, hit.start - PROXIMITY_WINDOW) + before.indexOf(valueMatch[0]);
    const vEnd = vStart + valueMatch[0].length;
    pushMatch(matches, claimedRanges, {
      type: `Keyword+Value: ${hit.keyword}`,
      value: mask(valueMatch[0]),
      highlight: valueMatch[0],
      severity: "high",
      source: "regex",
      start: vStart,
      end: vEnd,
    });
  }

  const highSpans = matches
    .filter((m) => m.severity === "high" && Number.isFinite(m.start))
    .map((m) => [m.start, m.end]);
  const pruned = matches.filter((m) => {
    if (m.type !== "Digit sequence (unlabeled — verify)" || !Number.isFinite(m.start)) return true;
    return !highSpans.some(([s, e]) => m.start < e && m.end > s);
  });

  const hasHigh = pruned.some((x) => x.severity === "high");
  const hasMedium = pruned.some((x) => x.severity === "medium");

  return {
    isPII: pruned.length > 0,
    severity: hasHigh ? "high" : hasMedium ? "medium" : "none",
    matches: dedupe(pruned),
  };
}

function dedupe(matches) {
  const seen = new Set();
  return matches.filter((m) => {
    const key = `${m.type}|${m.highlight || m.value}|${m.start ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const PII_KEYWORDS = [...new Set(FLAT_KEYWORDS.filter((k) => k.lang === "en").map((k) => k.phrase))];
export { KEYWORD_TRANSLATIONS, BENIGN_CONTEXT_KEYWORDS };
