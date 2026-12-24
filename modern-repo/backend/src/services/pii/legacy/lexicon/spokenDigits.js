/**
 * Digit words 0–9 across CFS languages.
 * Used to catch phone/ID numbers written as words instead of digits.
 * Longest phrases first when matching.
 */
export const SPOKEN_DIGIT_WORDS = [
  // English
  ["zero", "0"], ["nought", "0"], ["naught", "0"], ["oh", "0"], ["nil", "0"],
  ["one", "1"], ["two", "2"], ["three", "3"], ["four", "4"], ["five", "5"],
  ["six", "6"], ["seven", "7"], ["eight", "8"], ["nine", "9"], ["niner", "9"],
  // French
  ["zéro", "0"], ["zero", "0"], ["un", "1"], ["une", "1"], ["deux", "2"],
  ["trois", "3"], ["quatre", "4"], ["cinq", "5"], ["six", "6"], ["sept", "7"],
  ["huit", "8"], ["neuf", "9"],
  // Spanish
  ["cero", "0"], ["uno", "1"], ["una", "1"], ["dos", "2"], ["tres", "3"],
  ["cuatro", "4"], ["cinco", "5"], ["seis", "6"], ["siete", "7"], ["ocho", "8"], ["nueve", "9"],
  // Portuguese
  ["zero", "0"], ["um", "1"], ["uma", "1"], ["dois", "2"], ["duas", "2"], ["três", "3"],
  ["tres", "3"], ["quatro", "4"], ["cinco", "5"], ["seis", "6"], ["sete", "7"],
  ["oito", "8"], ["nove", "9"],
  // German
  ["null", "0"], ["eins", "1"], ["zwei", "2"], ["drei", "3"], ["vier", "4"],
  ["fünf", "5"], ["funf", "5"], ["sechs", "6"], ["sieben", "7"], ["acht", "8"], ["neun", "9"],
  // Italian
  ["zero", "0"], ["uno", "1"], ["due", "2"], ["tre", "3"], ["quattro", "4"],
  ["cinque", "5"], ["sei", "6"], ["sette", "7"], ["otto", "8"], ["nove", "9"],
  // Dutch
  ["nul", "0"], ["een", "1"], ["twee", "2"], ["drie", "3"], ["vier", "4"],
  ["vijf", "5"], ["zes", "6"], ["zeven", "7"], ["acht", "8"], ["negen", "9"],
  // Swedish
  ["noll", "0"], ["ett", "1"], ["en", "1"], ["två", "2"], ["tva", "2"], ["tre", "3"],
  ["fyra", "4"], ["fem", "5"], ["sex", "6"], ["sju", "7"], ["åtta", "8"], ["atta", "8"], ["nio", "9"],
  // Polish
  ["zero", "0"], ["jeden", "1"], ["dwa", "2"], ["trzy", "3"], ["cztery", "4"],
  ["pięć", "5"], ["piec", "5"], ["sześć", "6"], ["szesc", "6"], ["siedem", "7"],
  ["osiem", "8"], ["dziewięć", "9"], ["dziewiec", "9"],
  // Turkish
  ["sıfır", "0"], ["sifir", "0"], ["bir", "1"], ["iki", "2"], ["üç", "3"], ["uc", "3"],
  ["dört", "4"], ["dort", "4"], ["beş", "5"], ["bes", "5"], ["altı", "6"], ["alti", "6"],
  ["yedi", "7"], ["sekiz", "8"], ["dokuz", "9"],
  // Indonesian / Malay
  ["nol", "0"], ["kosong", "0"], ["satu", "1"], ["dua", "2"], ["tiga", "3"],
  ["empat", "4"], ["lima", "5"], ["enam", "6"], ["tujuh", "7"], ["delapan", "8"], ["sembilan", "9"],
  // Vietnamese
  ["không", "0"], ["khong", "0"], ["một", "1"], ["mot", "1"], ["hai", "2"], ["ba", "3"],
  ["bốn", "4"], ["bon", "4"], ["tư", "4"], ["năm", "5"], ["nam", "5"], ["sáu", "6"],
  ["sau", "6"], ["bảy", "7"], ["bay", "7"], ["tám", "8"], ["tam", "8"], ["chín", "9"], ["chin", "9"],
  // Russian
  ["ноль", "0"], ["нуль", "0"], ["один", "1"], ["одна", "1"], ["два", "2"], ["две", "2"],
  ["три", "3"], ["четыре", "4"], ["пять", "5"], ["шесть", "6"], ["семь", "7"],
  ["восемь", "8"], ["девять", "9"],
  // Ukrainian
  ["нуль", "0"], ["один", "1"], ["два", "2"], ["три", "3"], ["чотири", "4"],
  ["п'ять", "5"], ["пять", "5"], ["шість", "6"], ["сім", "7"], ["вісім", "8"], ["дев'ять", "9"],
  // Arabic
  ["صفر", "0"], ["واحد", "1"], ["واحدة", "1"], ["اثنان", "2"], ["اثنين", "2"], ["اثنتان", "2"],
  ["ثلاثة", "3"], ["ثلاث", "3"], ["أربعة", "4"], ["اربعة", "4"], ["أربع", "4"],
  ["خمسة", "5"], ["خمس", "5"], ["ستة", "6"], ["ست", "6"], ["سبعة", "7"], ["سبع", "7"],
  ["ثمانية", "8"], ["ثمان", "8"], ["تسعة", "9"], ["تسع", "9"],
  // Persian / Urdu
  ["صفر", "0"], ["یک", "1"], ["يک", "1"], ["دو", "2"], ["سه", "3"], ["چهار", "4"],
  ["پنج", "5"], ["شش", "6"], ["هفت", "7"], ["هشت", "8"], ["نه", "9"],
  ["ایک", "1"], ["دو", "2"], ["تین", "3"], ["چار", "4"], ["پانچ", "5"],
  ["چھ", "6"], ["سات", "7"], ["آٹھ", "8"], ["نو", "9"],
  // Hindi / Nepali
  ["शून्य", "0"], ["सुन्ना", "0"], ["एक", "1"], ["दो", "2"], ["दुई", "2"], ["तीन", "3"],
  ["चार", "4"], ["पांच", "5"], ["पाँच", "5"], ["छह", "6"], ["छ", "6"], ["छः", "6"],
  ["सात", "7"], ["आठ", "8"], ["नौ", "9"],
  ["shunya", "0"], ["ek", "1"], ["teen", "3"], ["char", "4"],
  ["paanch", "5"], ["panch", "5"], ["chhe", "6"], ["saat", "7"], ["aath", "8"], ["nau", "9"],
  // English teens / tens (grouped spoken phones: "ninety nine forty five…")
  ["ten", "10"], ["eleven", "11"], ["twelve", "12"], ["thirteen", "13"], ["fourteen", "14"],
  ["fifteen", "15"], ["sixteen", "16"], ["seventeen", "17"], ["eighteen", "18"], ["nineteen", "19"],
  ["twenty", "2"], ["thirty", "3"], ["forty", "4"], ["fifty", "5"],
  ["sixty", "6"], ["seventy", "7"], ["eighty", "8"], ["ninety", "9"],
  // French teens / tens
  ["dix", "10"], ["onze", "11"], ["douze", "12"], ["treize", "13"], ["quatorze", "14"],
  ["quinze", "15"], ["seize", "16"], ["vingt", "2"], ["trente", "3"], ["quarante", "4"],
  ["cinquante", "5"], ["soixante", "6"],
  // Spanish teens / tens
  ["diez", "10"], ["doce", "12"], ["trece", "13"], ["catorce", "14"],
  ["quince", "15"], ["veinte", "2"], ["treinta", "3"], ["cuarenta", "4"], ["cincuenta", "5"],
  ["sesenta", "6"], ["setenta", "7"], ["ochenta", "8"], ["noventa", "9"],
  // Bengali
  ["শূন্য", "0"], ["এক", "1"], ["দুই", "2"], ["তিন", "3"], ["চার", "4"],
  ["পাঁচ", "5"], ["ছয়", "6"], ["সাত", "7"], ["আট", "8"], ["নয়", "9"],
  // Tamil
  ["பூஜ்ஜியம்", "0"], ["சுழியம்", "0"], ["ஒன்று", "1"], ["இரண்டு", "2"], ["மூன்று", "3"],
  ["நான்கு", "4"], ["ஐந்து", "5"], ["ஆறு", "6"], ["ஏழு", "7"], ["எட்டு", "8"], ["ஒன்பது", "9"],
  // Thai
  ["ศูนย์", "0"], ["หนึ่ง", "1"], ["สอง", "2"], ["สาม", "3"], ["สี่", "4"],
  ["ห้า", "5"], ["หก", "6"], ["เจ็ด", "7"], ["แปด", "8"], ["เก้า", "9"],
  // Chinese
  ["零", "0"], ["〇", "0"], ["一", "1"], ["二", "2"], ["两", "2"], ["兩", "2"],
  ["三", "3"], ["四", "4"], ["五", "5"], ["六", "6"], ["七", "7"], ["八", "8"], ["九", "9"],
  ["幺", "1"],
  // Japanese (avoid short kana particles like に/し/く)
  ["ゼロ", "0"], ["いち", "1"], ["さん", "3"], ["よん", "4"],
  ["ろく", "6"], ["なな", "7"], ["しち", "7"], ["はち", "8"], ["きゅう", "9"],
  // Korean
  ["영", "0"], ["공", "0"], ["일", "1"], ["이", "2"], ["삼", "3"], ["사", "4"],
  ["오", "5"], ["육", "6"], ["칠", "7"], ["팔", "8"], ["구", "9"],
  // Mongolian
  ["тэг", "0"], ["нэг", "1"], ["хоёр", "2"], ["гурав", "3"], ["дөрөв", "4"],
  ["тав", "5"], ["зургаа", "6"], ["долоо", "7"], ["найм", "8"], ["ес", "9"],
  // Burmese
  ["သုည", "0"], ["တစ်", "1"], ["နှစ်", "2"], ["သုံး", "3"], ["လေး", "4"],
  ["ငါး", "5"], ["ခြောက်", "6"], ["ခုနစ်", "7"], ["ရှစ်", "8"], ["ကိုး", "9"],
];

export const REPEAT_DOUBLE = new Set([
  "double", "doble", "doppel", "doppio", "dubbel", "duplo",
  "дважды", "ضعف", "दोहरा", "สองเท่า", "两倍",
]);

export const REPEAT_TRIPLE = new Set([
  "triple", "triples", "triplo", "dreifach", "трижды", "तीनगुना",
]);

/** Words that may sit between spoken digits without breaking the run. */
export const DIGIT_CONNECTORS = new Set([
  "and", "n", "et", "y", "e", "och", "und", "en", "и", "و", "और", "และ", "và", "dan", "ve",
  "plus", "then", "slash", "dash", "hyphen", "punkt", "comma",
]);

function buildContextRegex(phrases) {
  const body = [...new Set(phrases)]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"))
    .join("|");
  return new RegExp(`(?:${body})`, "iu");
}

/**
 * Labels that mark a nearby spoken-digit run as a phone / ID / account value.
 * When one of these is near the run, 4+ spoken digits are blocked.
 */
export const PII_NUMBER_CONTEXT_RE = buildContextRegex([
  // English
  "mobile", "cellphone", "cell phone", "telephone", "handphone", "whatsapp", "landline",
  "phone", "call", "contact", "dial", "sms", "otp", "account", "bank", "iban", "ifsc", "swift",
  "a/c", "ac number", "ac no", "acct", "upi", "vpa", "wallet", "gpay", "google pay", "paytm",
  "phonepe", "phone pe", "bhim", "paypal",
  "passport", "ppt", "ppt no", "ppt number", "pp no", "aadhaar", "aadhar", "pan", "ssn", "national id",
  "reference", "ref no", "ref. no", "ref.no", "application id", "app no", "app. no", "app.no", "app#",
  "appointment id", "apt no", "appt no", "visa number", "visa no", "visa", "gwf", "vaf", "urn", "token",
  "debit", "credit", "card", "cvv", "cvc", "pin", "password", "passcode", "number", "digits",
  "mob no", "tel no", "ph no",
  // French / Spanish / Portuguese
  "téléphone", "telephone", "portable", "compte", "passeport", "référence", "reference", "numéro", "numero",
  "teléfono", "telefono", "móvil", "movil", "celular", "cuenta", "pasaporte", "conta", "cartão", "cartao",
  // German / Dutch / Swedish / Italian / Polish / Turkish
  "telefon", "handy", "handynummer", "konto", "passnummer", "kontonummer", "nummer", "mobilnummer", "mobil",
  "telefoon", "rekening", "paspoort", "cellulare", "conto", "passaporto", "telefonnummer",
  "rachunek", "paszport", "numara", "hesap", "pasaport",
  // Russian / Arabic / Hindi / Thai / Vietnamese / Indonesian / Mongolian / Burmese / Chinese
  "телефон", "паспорт", "номер", "счёт", "счет", "мобильн",
  "هاتف", "جوال", "حساب", "جواز", "رقم",
  "मोबाइल", "फोन", "खाता", "पासपोर्ट", "नंबर", "नम्बर", "आधार",
  "โทรศัพท์", "มือถือ", "บัญชี", "พาสปอร์ต", "หมายเลข",
  "điện thoại", "tài khoản", "hộ chiếu",
  "telepon", "paspor", "nomor", "nombor",
  "утас", "данс", "дугаар",
  "ဖုန်း", "အကောင့်", "နံပါတ်",
  "电话", "手机", "账号", "护照", "号码", "银行卡",
]);

/** Kept for older imports; same as the broader PII number context. */
export const PHONE_CONTEXT_RE = PII_NUMBER_CONTEXT_RE;

/**
 * Nearby words that mean the spoken digits are a quantity / amount, not an ID.
 * Example: "two three four five dollars" stays allowed.
 */
export const BENIGN_SPOKEN_CONTEXT_RE = buildContextRegex([
  "dollars", "dollar", "usd", "euros", "euro", "eur", "gbp", "pounds", "pound", "sek", "kronor", "krona",
  "inr", "rupees", "rupee", "yen", "yuan", "baht", "dong", "lira", "ringgit", "pesos", "peso",
  "fees", "fee", "amount", "cost", "price", "charges", "charge",
  "days", "day", "weeks", "week", "months", "month", "years", "year", "hours", "hour", "minutes", "minute",
  "slots", "slot", "times", "people", "persons", "person",
  "documents", "document", "copies", "copy", "pages", "page", "photos", "photo",
  "attempts", "attempt", "working days",
  "francs", "jours", "semaines", "mois", "fois", "personnes",
  "días", "dias", "semanas", "años", "anos", "personas", "documentos",
  "tage", "wochen", "jahre", "dagar", "veckor", "gånger",
  "hari", "minggu", "bulan", "tahun", "orang", "dokumen", "rupiah",
  "дней", "дня", "месяц", "года", "рубл", "доллар", "евро",
  "يوم", "أيام", "دولار", "يورو", "ريال", "درهم",
  "दिन", "हफ्ते", "महीने", "साल", "रुपये", "डॉलर",
  "วัน", "สัปดาห์", "เดือน", "ปี", "บาท", "ครั้ง",
  "天", "日", "周", "月", "年", "元", "美元", "欧元", "次", "份", "人",
]);

/** Minimum spoken digits when a PII label is nearby. */
export const MIN_SPOKEN_DIGITS_NEAR_PII = 4;
/** Minimum spoken digits with no PII label (standalone long IDs). */
export const MIN_SPOKEN_DIGITS_DEFAULT = 8;
