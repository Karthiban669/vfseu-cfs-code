/**
 * Letter closings. A capitalised name right after one of these (same line or the
 * next line) is treated as the sender's name: "Thanks, Marian", "Kind regards,\nSidharth".
 */
export const SIGNOFF_CUES = [
  // English
  "thanks and regards", "thanks & regards", "thanks n regards", "thanks in advance", "thank you so much",
  "thank you very much", "thank you", "thanks a lot", "many thanks", "thanks", "thank u", "thx", "regards",
  "kind regards", "best regards", "warm regards", "warmest regards", "with regards", "with best regards",
  "yours sincerely", "sincerely yours", "sincerely", "yours faithfully", "faithfully", "yours truly",
  "respectfully", "yours respectfully", "best wishes", "with thanks", "cheers", "best", "cordially",
  // French
  "cordialement", "bien cordialement", "bien à vous", "merci beaucoup", "merci", "salutations",
  "sincères salutations", "veuillez agréer",
  // Spanish
  "saludos cordiales", "un saludo", "saludos", "atentamente", "muchas gracias", "gracias", "cordialmente",
  // Swedish
  "med vänliga hälsningar", "vänliga hälsningar", "vänligen", "hälsningar", "mvh", "tack på förhand", "tack så mycket", "tack",
  // German / Italian / Portuguese / Dutch / Polish
  "mit freundlichen grüßen", "mit freundlichen grüssen", "viele grüße", "liebe grüße", "danke schön", "vielen dank", "danke",
  "cordiali saluti", "distinti saluti", "grazie mille", "grazie",
  "atenciosamente", "cumprimentos", "obrigado", "obrigada",
  "met vriendelijke groet", "vriendelijke groeten", "bedankt",
  "z poważaniem", "pozdrawiam", "dziękuję",
  // Indonesian / Malay
  "hormat saya", "hormat kami", "salam hormat", "terima kasih banyak", "terima kasih", "salam",
  // Russian / Ukrainian / Mongolian
  "с уважением", "заранее спасибо", "большое спасибо", "спасибо", "всего доброго", "з повагою", "дякую",
  "хүндэтгэсэн", "баярлалаа",
  // Turkish
  "saygılarımla", "saygılarımızla", "teşekkürler", "teşekkür ederim", "iyi çalışmalar",
  // Vietnamese
  "trân trọng", "xin cảm ơn", "cảm ơn",
  // Thai / Burmese / Nepali / Hindi / Arabic / Chinese / Japanese / Korean
  "ขอแสดงความนับถือ", "ขอบคุณครับ", "ขอบคุณค่ะ", "ขอบคุณ",
  "ကျေးဇူးတင်ပါတယ်", "လေးစားစွာဖြင့်",
  "धन्यवाद", "सादर", "भवदीय",
  "مع خالص التحية", "مع التحية", "تحياتي", "شكرا جزيلا", "شكرا", "شكراً",
  "此致敬礼", "此致", "谢谢", "敬上",
  "よろしくお願いします", "よろしくお願いいたします", "敬具", "ありがとうございます",
  "감사합니다", "드림", "올림",
];

/**
 * Titles and role labels written directly before a person's name:
 * "Mr Rahul Kumar", "Applicant: SATPATHY SIDHARTH", "our Client PAMEI CHAMPOUTHAILIU".
 */
export const NAME_TITLE_CUES = [
  // Roles
  "applicant", "co-applicant", "client", "customer", "passenger", "traveller", "traveler", "candidate",
  "beneficiary", "holder", "passport holder", "spouse", "husband", "wife", "son", "daughter", "father",
  "mother", "brother", "sister", "child", "minor", "guardian", "employee", "dependent", "dependant",
  "demandeur", "demanderesse", "client", "cliente", "solicitante", "pasajero", "sökande", "resenär",
  "antragsteller", "richiedente", "requerente", "pemohon", "заявитель", "клиент", "пассажир",
  "başvuru sahibi", "người nộp đơn", "khách hàng",
  // Titles
  "mr", "mr.", "mrs", "mrs.", "ms", "ms.", "miss", "mx", "dr", "dr.", "prof", "prof.", "shri", "sri",
  "smt", "smt.", "kumari", "km.", "master", "sir", "madam",
  "monsieur", "madame", "mme", "mlle", "señor", "señora", "señorita", "sr.", "sra.", "srta.",
  "herr", "frau", "signor", "signora", "senhor", "senhora", "dhr.", "mevr.", "pani",
  "bapak", "ibu", "tuan", "puan", "encik", "господин", "госпожа", "г-н", "г-жа",
  "ông", "bà", "นาย", "นาง", "นางสาว", "ဦး", "ဒေါ်", "श्री", "श्रीमती", "सुश्री", "السيد", "السيدة",
];

/** Words that look capitalised after a closing/title but are not names. */
export const SIGNOFF_NON_NAMES = new Set([
  "team", "all", "everyone", "sir", "madam", "again", "advance", "regards", "you", "so", "much",
  "very", "lot", "best", "kind", "warm", "sincerely", "yours", "faithfully", "truly", "dear", "hi",
  "hello", "and", "for", "in", "the", "a", "an", "vfs", "global", "support", "customer", "care",
  "service", "services", "embassy", "consulate", "visa", "centre", "center", "office", "department",
  "please", "regarding", "attached", "below", "above", "same", "details", "applicant", "client",
  "passport", "number", "name", "date", "id", "reference", "appointment", "application",
  "portal", "website", "app", "login", "account", "word", "excel", "office", "card", "degree",
  ...SIGNOFF_CUES.flatMap((cue) => cue.split(/\s+/)),
]);

/** All-caps tokens that are acronyms, not names. */
export const KNOWN_ACRONYMS = new Set([
  "vfs", "vac", "gvcw", "urn", "csp", "aps", "inr", "usd", "eur", "gbp", "sek", "id", "pm", "am", "uk",
  "usa", "us", "uae", "eu", "pnr", "otp", "pdf", "sms", "faq", "ok", "na", "nri", "oci", "pio", "ielts",
  "toefl", "noc", "itr", "gst", "pan", "kyc", "dob", "ref", "no", "nos", "tbd", "asap", "fyi", "atm",
  "upi", "neft", "rtgs", "imps", "ifsc", "iban", "swift", "bic", "vat", "tax", "fee", "fees", "type",
  "schengen", "visa", "passport", "embassy", "consulate", "urgent", "important", "note", "attention",
]);

/**
 * Phrases that introduce a corrected/misspelt name, only used when "name" appears
 * earlier in the same sentence: "name ... is written wrong as Pami".
 */
export const NAME_CORRECTION_CUES = [
  "written wrong as", "written wrongly as", "written incorrectly as", "written as", "spelt as",
  "spelled as", "spelt wrongly as", "spelled wrongly as", "misspelt as", "misspelled as", "printed as",
  "mentioned as", "typed as", "shown as", "showing as", "appears as", "corrected to", "changed to",
  "updated to", "should be", "instead of", "correct spelling is", "correct name is", "actual name is",
  "écrit comme", "orthographié", "escrito como", "aparece como", "skrivet som", "stavat som",
];
