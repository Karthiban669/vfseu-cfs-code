/**
 * Words that must never be treated as a person name, even if NER scores them.
 * Ordinary function words + visa-form vocabulary.
 */
import { SENTENCE_HINT_WORDS } from "./sentenceHints.js";

export const NAME_EXCLUSIONS = new Set([
  "what", "when", "where", "why", "how", "which", "who", "whom", "whose",
  "this", "that", "these", "those", "there", "here", "then", "than",
  "please", "kindly", "thank", "thanks", "hello", "hi", "dear",
  "want", "need", "have", "has", "had", "can", "could", "would", "should",
  "will", "shall", "may", "might", "must", "do", "does", "did", "done",
  "about", "regarding", "because", "after", "before", "during", "while",
  "with", "without", "into", "onto", "from", "over", "under", "between",
  "visa", "visas", "centre", "center", "appointment", "application",
  "process", "processing", "document", "documents", "passport", "nationality",
  "information", "details", "requirement", "requirements", "category",
  "query", "question", "help", "support", "status", "delay", "pending",
  "renewal", "apply", "applying", "applied", "applicant", "submission",
  "reference", "number", "date", "birth", "email", "phone", "mobile",
  "address", "city", "country", "mission", "office", "slot", "booking",
  "sponsor", "inviting", "inviter", "invitee", "host", "letter", "tourist",
  "street", "road", "avenue", "lane", "drive", "boulevard", "place", "court",
  "circle", "crescent", "nagar", "colony", "main", "london", "uk", "usa",
  "business", "student", "transit", "family", "visit", "purpose", "reason",
  "quoi", "quand", "pourquoi", "comment", "quel", "quelle",
  "que", "cuando", "porque", "como", "cual",
  "vad", "när", "varför", "hur",
  "что", "когда", "почему", "как",
  "ماذا", "متى", "لماذا", "كيف",
  "क्या", "कब", "क्यों", "कैसे",
  "อะไร", "เมื่อไหร่", "ทำไม",
  "gì", "khi", "tại",
  "apa", "kapan", "mengapa", "bagaimana",
  "je", "suis", "est", "nous", "vous", "ils", "elles",
  "är", "och", "att", "för",
  "tujuan", "permohonan", "kunjungan", "keluarga",
  "iam", "im", "unable", "able", "needs", "info", "book", "upload", "details",
  // Visa-centre service vocabulary, so short topic queries ("VAC timing", "VAC location") are not read as names.
  "vac", "vfs", "timing", "timings", "time", "times", "hours", "hour", "opening", "closing", "working",
  "location", "locations", "locate", "nearest", "near", "nearby", "branch", "branches", "directions", "map",
  "contact", "contacts", "holiday", "holidays", "schedule", "reschedule", "rescheduling", "cancel",
  "cancellation", "fee", "fees", "charges", "charge", "cost", "price", "payment", "payments", "refund",
  "refunds", "receipt", "invoice", "track", "tracking", "courier", "delivery", "collection", "pickup",
  "biometric", "biometrics", "photo", "photos", "photograph", "form", "forms", "checklist", "service",
  "services", "premium", "lounge", "counter", "token", "queue", "waiting", "wait", "parking", "today",
  "tomorrow", "weekend", "saturday", "sunday", "open", "closed", "available", "availability", "update",
  "updates", "result", "decision", "approval", "rejection", "rejected", "approved", "issue", "problem",
]);

export const SENTENCE_HINT_RE =
  /\b(what|when|where|why|how|which|who|please|kindly|want|need|needs|have|has|can|could|would|should|will|regarding|about|because|after|before|during|this|that|with|from|is|are|was|were|am|iam|im|do|does|did|may|might|must|the|to|for|and|my|unable|not)\b/iu;

export function isExcludedNameToken(word) {
  const lower = String(word || "").toLowerCase();
  return !lower || NAME_EXCLUSIONS.has(lower);
}

export function looksLikeSentence(text) {
  const source = String(text || "");
  if (SENTENCE_HINT_RE.test(source)) return true;
  const words = source.toLowerCase().match(/[\p{L}\p{M}'’]+/gu) || [];
  return words.some((word) => SENTENCE_HINT_WORDS.has(word));
}
