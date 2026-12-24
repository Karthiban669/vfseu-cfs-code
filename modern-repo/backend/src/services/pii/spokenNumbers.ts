// FORM-04: port of api/spokenNumberDetector.php (FORM appendix §5). Offsets are UTF-8 byte
// offsets, as in PHP. NFKC applies (intl present, DEC-026). Lexicon: the pii-guard copy,
// byte-identical to api/spokenDigits.json (GAP-FORM-12 settled).
import { readFileSync } from "node:fs";
import { UCP_S_BODY } from "./pcre.js";

interface Lexicon {
  words: Map<string, string>;
  double: Set<string>;
  triple: Set<string>;
  connectors: Set<string>;
}

interface Hit {
  start: number;
  end: number;
  digit: string | null;
  repeat: number;
}

const MIN_DIGITS = 4;
const STRONG_DIGITS = 8;
const MAX_DIGITS = 19;
const WINDOW_BEFORE = 90;
const WINDOW_AFTER = 48;
const MAX_GAP = 24;

// §5g, verbatim; each PCRE-UCP \s replaced by the S class.
const S = `[${UCP_S_BODY}]`;
const PII_SOURCE =
  "(?:call|phone|mobile|cellphone|cell|whatsapp|whats\\s*app|contact|reach|ring|dial|tel|telephone|handphone|landline|sms|otp|account|a\\/?c|bank|iban|ifsc|swift|upi|vpa|wallet|g-?pay|google\\s*pay|paytm|phone\\s*pe|phonepe|bhim|paypal|passport|aadhaar|aadhar|pan|ssn|national\\s*id|identity|reference|ref(?:erence)?\\s*(?:no|number|id|#)?|application\\s*(?:id|no|number)|appointment\\s*(?:id|no|number)|visa(?:\\s*(?:no|number|ref))?|gwf|vaf|urn|token|card|debit|credit|cvv|cvc|pin|password|passcode|number|no\\.?|num|digits?|téléphone|telephone|portable|compte|passeport|référence|reference|numéro|numero|teléfono|telefono|móvil|movil|celular|cuenta|pasaporte|conta|cartão|cartao|telefon|handy|konto|passnummer|kontonummer|nummer|mobil|mobilnummer|pass|handynummer|telefoon|rekening|paspoort|cellulare|conto|passaporto|telefonnummer|rachunek|paszport|numara|hesap|pasaport|телефон|мобильн|сч[её]т|паспорт|номер|рахунок|هاتف|جوال|محمول|حساب|جواز|رقم|मोबाइल|फोन|खाता|पासपोर्ट|नंबर|नम्बर|आधार|โทร|มือถือ|บัญชี|พาสปอร์ต|หมายเลข|เลข|điện\\s*thoại|di\\s*động|tài\\s*khoản|hộ\\s*chiếu|telepon|handphone|paspor|nomor|nombor|утас|данс|дугаар|ဖုန်း|အကောင့်|ပတ်စပို့|နံပါတ်|电话|手机|账号|护照|号码|银行卡)";
const BENIGN_SOURCE =
  "(?:dollar|dollars|usd|euro|euros|eur|gbp|pound|pounds|sek|krona|kronor|inr|rupee|rupees|rs\\.?|yen|yuan|baht|dong|lira|ringgit|peso|pesos|fee|fees|amount|cost|price|charge|charges|day|days|week|weeks|month|months|year|years|hour|hours|minute|minutes|slot|slots|times|people|person|persons|document|documents|copy|copies|page|pages|photo|photos|attempt|attempts|working\\s*days?|francs?|jours?|semaines?|mois|ans?|fois|personnes?|días?|dias?|semanas?|años?|anos?|personas?|documentos?|tage?|wochen?|jahre?|dagar?|veckor?|år|gånger?|hari|minggu|bulan|tahun|orang|dokumen|rupiah|дней|дня|недел|месяц|лет|года|рубл|доллар|евро|يوم|أيام|دولار|يورو|ريال|درهم|दिन|हफ्ते|महीने|साल|रुपये|डॉलर|วัน|สัปดาห์|เดือน|ปี|บาท|ครั้ง|天|日|周|月|年|元|美元|欧元|次|份|人)";
const PII_RE = new RegExp(PII_SOURCE.replace(/\\s/g, S), "giu");
const BENIGN_RE = new RegExp(BENIGN_SOURCE.replace(/\\s/g, S), "giu");
const LOOSE_GAP_RE = new RegExp(`^[${UCP_S_BODY},.\\-\\/|:;()+~*#]+$`, "u");

const utf8Strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

let lexiconCache: Lexicon | null | undefined;

/** §5a: one-time load; unreadable or non-object → no lexicon (detector returns []). */
function lexicon(): Lexicon | null {
  if (lexiconCache !== undefined) return lexiconCache;
  try {
    const raw: unknown = JSON.parse(
      readFileSync(new URL("./legacy/lexicon/spokenDigits.json", import.meta.url), "utf8"),
    );
    if (raw === null || typeof raw !== "object") {
      lexiconCache = null;
    } else {
      const obj = raw as Record<string, unknown>;
      const words = new Map<string, string>();
      const w = obj.words;
      if (w !== null && typeof w === "object") {
        for (const [k, v] of Object.entries(w as Record<string, unknown>)) words.set(k, String(v));
      }
      const set = (v: unknown) => new Set(Array.isArray(v) ? v.map((x) => String(x)) : []);
      lexiconCache = { words, double: set(obj.double), triple: set(obj.triple), connectors: set(obj.connectors) };
    }
  } catch {
    lexiconCache = null;
  }
  return lexiconCache;
}

/** §5b: NFKC then mb_strtolower. */
function norm(s: string): string {
  return s.normalize("NFKC").toLowerCase();
}

const DIGIT_RANGES = [0x0030, 0x0660, 0x06f0, 0x0966, 0x09e6, 0x0e50, 0x1040, 0xff10];

/** §5c. */
function unicodeDigit(ch: string): string | null {
  const cp = ch.codePointAt(0) ?? -1;
  for (const base of DIGIT_RANGES) if (cp >= base && cp <= base + 9) return String(cp - base);
  return null;
}

const bytes = (s: string): number => Buffer.byteLength(s, "utf8");

/** §5d. */
function collectHits(source: string, lex: Lexicon): Hit[] {
  const hits: Hit[] = [];
  let lastIndex = 0;
  let lastByte = 0;
  for (const m of source.matchAll(/[\p{L}\p{N}]+/gu)) {
    const token = m[0];
    const index = m.index ?? 0;
    const start = lastByte + bytes(source.slice(lastIndex, index));
    lastIndex = index;
    lastByte = start;
    const key = norm(token);
    const word = lex.words.get(key);
    if (word !== undefined) {
      hits.push({ start, end: start + bytes(token), digit: word, repeat: 0 });
    } else if (lex.double.has(key)) {
      hits.push({ start, end: start + bytes(token), digit: null, repeat: 2 });
    } else if (lex.triple.has(key)) {
      hits.push({ start, end: start + bytes(token), digit: null, repeat: 3 });
    } else {
      let offset = start;
      for (const ch of token) {
        const digit = lex.words.get(norm(ch)) ?? unicodeDigit(ch);
        const len = bytes(ch);
        if (digit !== null) hits.push({ start: offset, end: offset + len, digit, repeat: 0 });
        offset += len;
      }
    }
  }
  return hits;
}

/** §5e. */
function looseGap(gap: string, lex: Lexicon): boolean {
  if (gap === "" || LOOSE_GAP_RE.test(gap)) return true;
  const toks = norm(gap)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t !== "");
  if (toks.length === 0) return true;
  return toks.every((t) => lex.connectors.has(t) || lex.double.has(t) || lex.triple.has(t));
}

/** §5f decode(). */
function decode(run: Hit[]): string {
  let digits = "";
  let pending = 1;
  for (const item of run) {
    if (item.repeat > 0) {
      pending = item.repeat;
      continue;
    }
    if (item.digit === null) continue;
    digits += item.digit.repeat(pending);
    pending = 1;
  }
  return digits;
}

/** §5f nearest(): null for an empty window or one cut inside a multi-byte character. */
function nearest(buf: Buffer, start: number, end: number, re: RegExp): number | null {
  const from = Math.max(0, start - WINDOW_BEFORE);
  const to = Math.min(buf.length, end + WINDOW_AFTER);
  if (to <= from) return null;
  let window: string;
  try {
    window = utf8Strict.decode(buf.subarray(from, to));
  } catch {
    return null;
  }
  let best: number | null = null;
  for (const m of window.matchAll(re)) {
    const absStart = from + bytes(window.slice(0, m.index ?? 0));
    const absEnd = absStart + bytes(m[0]);
    const d = absEnd <= start ? start - absEnd : absStart >= end ? absStart - end : 0;
    if (best === null || d < best) best = d;
  }
  return best;
}

function shouldBlock(buf: Buffer, start: number, end: number, count: number): boolean {
  if (count < MIN_DIGITS || count > MAX_DIGITS) return false;
  const pii = nearest(buf, start, end, PII_RE);
  const benign = nearest(buf, start, end, BENIGN_RE);
  if (benign !== null && (pii === null || benign <= pii) && count < STRONG_DIGITS) return false;
  if (pii !== null) return true;
  return count >= STRONG_DIGITS;
}

/** Spoken / written digit runs that block (in order, duplicates kept). */
export function spokenNumberHighlights(source: string): string[] {
  const lex = lexicon();
  if (!lex || source === "") return [];
  const buf = Buffer.from(source, "utf8");
  const hits = collectHits(source, lex);

  const runs: Hit[][] = [];
  let current: Hit[] = [];
  for (const hit of hits) {
    const prev = current[current.length - 1];
    if (prev) {
      const gap = buf.subarray(prev.end, hit.start).toString("utf8");
      if (looseGap(gap, lex) && hit.start - prev.end <= MAX_GAP) {
        current.push(hit);
        continue;
      }
      runs.push(current);
    }
    current = [hit];
  }
  if (current.length) runs.push(current);

  const out: string[] = [];
  for (const run of runs) {
    const first = run[0];
    const last = run[run.length - 1];
    if (!first || !last) continue;
    if (!shouldBlock(buf, first.start, last.end, decode(run).length)) continue;
    const text = buf.subarray(first.start, last.end).toString("utf8");
    if (text !== "") out.push(text);
  }
  return out;
}
