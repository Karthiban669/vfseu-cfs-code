/**
 * PII type names / fragments. These are not values.
 * "date of birth" is a label; "12/05/1990" is a value.
 */

export const PII_LABEL_PHRASES = [
  "date of birth", "d.o.b", "d.o.b.", "dob", "birth date", "birthdate", "birthday",
  "passport", "passport number", "passport no", "passport no.", "passport id", "pp no", "pp no.",
  "ppt number", "ppt no", "ppt no.", "ppt", "pp number", "pass no", "pass number",
  "national id", "national id number", "national identity", "identity proof", "identity document",
  "identity card", "id no", "id no.", "nid", "nationality", "citizenship", "citizen of", "national of",
  "applicant", "applicant name", "full name", "my name is", "name of applicant",
  "reference number", "reference no", "ref number", "ref no", "ref no.", "ref. no", "ref.no", "ref #",
  "appointment id", "appointment number", "appointment no", "apt id", "apt no", "apt. no", "apt.no",
  "appt id", "appt no", "appt. no", "appt.no",
  "credit card", "debit card", "bank account", "account number", "account no",
  "a/c number", "a/c no", "a/c", "ac number", "ac no", "acct number", "acct no", "acct",
  "card number", "card no", "cc number", "cc no",
  "upi id", "upi", "pan", "pan no", "aadhaar", "aadhar", "aadhaar no", "uid",
  "email", "phone", "phone no", "tel no", "tel.", "ph no", "mobile", "mobile no", "mob no", "address",
  "residence permit", "travel document", "travel document number", "td no", "td number",
  "visa application reference number", "visa number", "visa no", "immigration file number",
  "inviting person", "sponsor", "sponsor name", "purpose of application",
  "reason for travel", "purpose of visit", "visa type", "host name",
  "passport copy", "copy of passport", "rp no", "rp number", "emp id", "emp no",
  "bio number", "bio no", "bio id",
  "application id", "application no", "app id", "app no", "app. no", "app.no", "app#", "appl no",
  "group urn", "urn", "urn number", "urn no", "token number", "token no", "token",
  "objet de la demande", "motif du voyage", "propósito de la solicitud",
  "syfte med ansökan", "цель заявления", "申请目的", "الغرض من الطلب",
  "आवेदन का उद्देश्य", "tujuan permohonan", "pessoa que invita",
  "personne invitante", "担保人", "邀请人", "الكفيل", "प्रायोजक",
  "nhà tài trợ", "davet eden kişi",
  "date de naissance", "passeport", "pasaporte", "nationalité", "nacionalidad",
  "дата рождения", "паспорт", "национальность",
];

export const PII_LABEL_FILLERS = new Set([
  "of", "the", "a", "an", "and", "or", "my", "your", "our", "is", "are", "was", "were",
  "be", "to", "for", "with", "on", "in", "at", "by", "from", "as", "no", "nos",
  "number", "num", "id", "card", "account", "document", "documents", "details",
  "information", "personal", "proof", "valid", "equivalent", "process", "renewal",
  "requirements", "requirement", "category",
]);

export const PII_REFUSAL_WORDS = new Set([
  "not", "no", "none", "never", "nil", "n/a", "na", "unknown",
  "given", "disclosed", "provided", "available", "shared", "share",
  "want", "give", "giving", "don't", "dont", "won't", "wont",
]);

const EXTRA_LABEL_WORDS = [
  "date", "birth", "dob", "passport", "nationality", "national", "identity",
  "visa", "applicant", "name", "reference", "appointment", "phone", "mobile",
  "email", "address", "citizenship", "citizen",
];

function phraseWords(phrase) {
  return String(phrase || "")
    .toLowerCase()
    .split(/[^\p{L}0-9]+/u)
    .filter(Boolean);
}

const LABEL_WORD_SET = new Set([
  ...PII_LABEL_FILLERS,
  ...EXTRA_LABEL_WORDS,
  ...PII_LABEL_PHRASES.flatMap(phraseWords),
]);

export function isRefusalText(value) {
  const tokens = phraseWords(value);
  if (!tokens.length) return false;
  return tokens.every((word) => PII_REFUSAL_WORDS.has(word) || PII_LABEL_FILLERS.has(word));
}

export function isUrlText(value) {
  const hit = String(value || "").trim();
  if (!hit) return false;
  if (/^(https?|ftp|ftps|hxxps?):\/\//i.test(hit)) return true;
  if (/^www\./i.test(hit)) return true;
  return /^(?:xn--[a-z0-9-]{2,}|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(com|org|net|edu|gov|io|co|uk|info|biz|xyz|online|site|app|dev|ai|me|us|ca|au|de|fr|ru|cn|jp|br|in|id|ph|my|nz|nl|es|it|ch|se|no|dk|fi|pl|cz|tr|sa|qa|lk|np|vn|th|mx|cc|tv|ly|eu|be|at|ie|pt|kr|tw|ar|cl)\b(?:[/?#:].*)?$/i.test(hit);
}

export function isPiiLabelText(value, source = "") {
  const hit = String(value || "").trim().toLowerCase();
  if (!hit) return true;
  if (/\d/.test(hit) || hit.includes("@")) return false;
  if (PII_LABEL_PHRASES.includes(hit)) return true;
  if (isRefusalText(hit)) return true;

  const tokens = phraseWords(hit);
  if (!tokens.length) return true;
  if (tokens.every((word) => LABEL_WORD_SET.has(word) || PII_REFUSAL_WORDS.has(word))) {
    return true;
  }

  const src = String(source || "").toLowerCase();
  if (tokens.length === 1) {
    const word = tokens[0];
    for (const phrase of PII_LABEL_PHRASES) {
      const words = phraseWords(phrase);
      if (words.includes(word) && (!src || src.includes(phrase))) {
        return true;
      }
    }
  }

  return false;
}
