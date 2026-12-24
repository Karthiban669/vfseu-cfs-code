function ruCases(nominative) {
  const word = String(nominative || "").trim();
  if (!word) return [];
  const out = new Set([word, word.toLowerCase()]);
  if (word.endsWith("ия") || word.endsWith("ия".toUpperCase())) {
    const stem = word.slice(0, -2);
    [stem + "ии", stem + "ию", stem + "ией", stem + "ие"].forEach((item) => out.add(item));
  } else if (word.endsWith("а")) {
    const stem = word.slice(0, -1);
    [stem + "ы", stem + "у", stem + "ой", stem + "е"].forEach((item) => out.add(item));
  } else if (word.endsWith("я")) {
    const stem = word.slice(0, -1);
    [stem + "и", stem + "ю", stem + "ей", stem + "е"].forEach((item) => out.add(item));
  }
  return [...out];
}

const COUNTRY_ROWS = [
  ["afghanistan", "afghan", "афганистан"],
  ["albania", "albanian", "албания"],
  ["algeria", "algerian", "алжир"],
  ["andorra"],
  ["angola", "angolan"],
  ["argentina", "argentinian", "argentine", "аргентина"],
  ["armenia", "armenian", "армения"],
  ["australia", "australian", "австралия"],
  ["austria", "austrian", "австрия"],
  ["azerbaijan", "azerbaijani", "азербайджан"],
  ["bahrain", "бахрейн"],
  ["bangladesh", "bangladeshi", "бангладеш"],
  ["belarus", "belarusian", "беларусь", "белоруссия"],
  ["belgium", "belgian", "бельгия"],
  ["belize"],
  ["benin"],
  ["bhutan", "bhutanese", "бутан"],
  ["bolivia", "bolivian", "боливия"],
  ["bosnia", "bosnian", "босния"],
  ["botswana"],
  ["brazil", "brazilian", "бразилия", "brasil"],
  ["brunei"],
  ["bulgaria", "bulgarian", "болгария"],
  ["cambodia", "cambodian", "камбоджа"],
  ["cameroon", "cameroonian", "камерун"],
  ["canada", "canadian", "канада"],
  ["chile", "chilean", "чили"],
  ["china", "chinese", "китай", "китайский", "中国", "中國", "الصين", "chine", "chino"],
  ["colombia", "colombian", "колумбия"],
  ["congo", "congolese"],
  ["costa rica"],
  ["croatia", "croatian", "хорватия"],
  ["cuba", "cuban", "куба"],
  ["cyprus", "cypriot", "кипр"],
  ["czech", "czechia", "czech republic", "чехия"],
  ["denmark", "danish", "дания"],
  ["ecuador", "ecuadorian", "эквадор"],
  ["egypt", "egyptian", "egyptien", "égyptien", "égyptienne", "egyptienne", "egipcio", "egipcia", "egyptier", "egyptisk", "ägyptisch", "egiziano", "egípcio", "египет", "египтянин", "مصر", "مصري", "مصرية", "मिस्री", "อียิปต์", "người ai cập", "mısırlı", "埃及", "埃及人"],
  ["estonia", "estonian", "эстония"],
  ["ethiopia", "ethiopian", "эфиопия"],
  ["finland", "finnish", "финляндия"],
  ["france", "french", "франция", "француз", "француженка", "français", "francaise"],
  ["georgia", "georgian", "грузия"],
  ["germany", "german", "германия", "немец", "немка", "deutschland"],
  ["ghana", "ghanaian", "гана"],
  ["greece", "greek", "греция"],
  ["guatemala"],
  ["hungary", "hungarian", "венгрия"],
  ["iceland", "icelandic", "исландия"],
  ["india", "indian", "inde", "indien", "indienne", "indio", "india", "índia", "индия", "индии", "индию", "индией", "индиец", "индийка", "индийский", "भारत", "भारतीय", "الهند", "هندي", "هندية", "印度", "印度人", "インド", "인도", "อินเดีย", "ấn độ", "người ấn độ", "hindistan", "hindistanlı", "энэтхэг", "အိန္ဒိယ", "इन्डिया", "भारतम", "indisk", "indier"],
  ["indonesia", "indonesian", "индонезия", "indonésien", "indonesia"],
  ["iran", "iranian", "иран", "ایران"],
  ["iraq", "iraqi", "ирак", "العراق"],
  ["ireland", "irish", "ирландия"],
  ["israel", "israeli", "израиль"],
  ["italy", "italian", "италия", "italiano"],
  ["ivory coast", "côte d'ivoire"],
  ["jamaica", "jamaican", "ямайка"],
  ["japan", "japanese", "япония", "日本", "japonais"],
  ["jordan", "jordanian", "иордания"],
  ["kazakhstan", "kazakh", "казахстан"],
  ["kenya", "kenyan", "кения"],
  ["kuwait", "kuwaiti", "кувейт"],
  ["kyrgyzstan", "кыргызстан"],
  ["laos", "lao", "лаос"],
  ["latvia", "latvian", "латвия"],
  ["lebanon", "lebanese", "ливан"],
  ["libya", "libyan", "ливия"],
  ["lithuania", "lithuanian", "литва"],
  ["luxembourg"],
  ["malaysia", "malaysian", "малайзия"],
  ["maldives", "maldivian", "мальдивы"],
  ["mali"],
  ["malta", "maltese", "мальта"],
  ["mexico", "mexican", "мексика"],
  ["moldova", "moldovan", "молдова"],
  ["monaco"],
  ["mongolia", "mongolian", "монголия", "монгол"],
  ["montenegro"],
  ["morocco", "moroccan", "марокко"],
  ["mozambique"],
  ["myanmar", "burmese", "burma", "мьянма", "бирма", "မြန်မာ"],
  ["namibia"],
  ["nepal", "nepali", "nepalese", "непал", "नेपाली"],
  ["netherlands", "dutch", "нидерланды", "голландия"],
  ["new zealand", "новозеландия"],
  ["nicaragua"],
  ["nigeria", "nigerian", "нигерия"],
  ["north korea", "кндр"],
  ["north macedonia", "macedonia", "македония"],
  ["norway", "norwegian", "норвегия"],
  ["oman", "omani", "оман"],
  ["pakistan", "pakistani", "пакистан", "پاکستان"],
  ["palestine", "palestinian", "палестина"],
  ["panama"],
  ["paraguay"],
  ["peru", "peruvian", "перу"],
  ["philippines", "filipino", "филиппины"],
  ["poland", "polish", "польша", "поляк"],
  ["portugal", "portuguese", "португалия"],
  ["qatar", "qatari", "катар"],
  ["romania", "romanian", "румыния"],
  ["russia", "russian", "россия", "россию", "россии", "россией", "русский", "русская", "россиянин", "российский"],
  ["rwanda"],
  ["saudi arabia", "saudi", "саудовская аравия", "السعودية"],
  ["senegal", "senegalese"],
  ["serbia", "serbian", "сербия"],
  ["singapore", "singaporean", "сингапур"],
  ["slovakia", "slovak", "словакия"],
  ["slovenia", "slovenian", "словения"],
  ["somalia", "somali"],
  ["south africa", "south african", "юар"],
  ["south korea", "korean", "корея", "한국", "대한민국"],
  ["spain", "spanish", "испания", "españa", "español"],
  ["sri lanka", "sri lankan", "шри-ланка"],
  ["sudan", "sudanese", "судан"],
  ["sweden", "swedish", "suède", "suédois", "suédoise", "suecia", "sueco", "sueca", "svensk", "svenska", "schwede", "schwedisch", "svedese", "sueco", "швеция", "швеции", "швецию", "швед", "шведка", "瑞典", "瑞典人", "สวีเดน", "thụy điển", "isveç", "isveçli"],
  ["switzerland", "swiss", "швейцария"],
  ["syria", "syrian", "сирия"],
  ["taiwan", "тайвань", "台灣", "台湾"],
  ["tajikistan", "таджикистан"],
  ["tanzania"],
  ["thailand", "thai", "таиланд", "тайланд", "ไทย", "tailandia"],
  ["tunisia", "tunisian", "тунис"],
  ["turkey", "turkish", "турция", "türkiye", "turquie"],
  ["turkmenistan"],
  ["uganda"],
  ["ukraine", "ukrainian", "украина", "україна", "українець"],
  ["united arab emirates", "uae", "оаэ", "эмираты"],
  ["united kingdom", "britain", "british", "england", "english", "великобритания", "англия", "британский"],
  ["united states", "usa", "u.s.", "america", "american", "сша", "америка", "американский"],
  ["uruguay"],
  ["uzbekistan", "uzbek", "узбекистан"],
  ["venezuela"],
  ["vietnam", "vietnamese", "вьетнам", "việt nam"],
  ["yemen", "yemeni", "йемен"],
  ["zambia"],
  ["zimbabwe"],
];

const aliases = new Map();

function addAlias(alias, canonical) {
  const key = String(alias || "").trim();
  if (key.length < 3) return;
  const lower = key.toLowerCase();
  if (!aliases.has(lower) || aliases.get(lower).length < canonical.length) {
    aliases.set(lower, canonical);
  }
}

for (const row of COUNTRY_ROWS) {
  const canonical = row[0];
  for (const part of row) {
    addAlias(part, canonical);
    if (/[А-Яа-яЁёІіЇїЄє]/.test(part)) {
      for (const inflected of ruCases(part)) {
        addAlias(inflected, canonical);
      }
    }
  }
}

export const COUNTRY_ALIAS_LIST = [...aliases.entries()]
  .sort((a, b) => b[0].length - a[0].length);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const COUNTRY_REGEX = new RegExp(
  COUNTRY_ALIAS_LIST
    .map(([alias]) => `(?<![\\p{L}\\p{N}])${escapeRegex(alias)}(?![\\p{L}\\p{N}])`)
    .join("|"),
  "giu",
);

export function findCountryMentions(text) {
  const source = String(text || "");
  const hits = [];
  COUNTRY_REGEX.lastIndex = 0;
  let match;
  while ((match = COUNTRY_REGEX.exec(source)) !== null) {
    const alias = match[0];
    const canonical = aliases.get(alias.toLowerCase()) || alias;
    hits.push({
      start: match.index,
      end: match.index + alias.length,
      alias,
      canonical,
    });
    if (match[0].length === 0) {
      COUNTRY_REGEX.lastIndex += 1;
    }
  }
  // Two-letter codes ("US citizen", "UK national") only in upper case, so the pronoun "us" never matches.
  SHORT_CODE_REGEX.lastIndex = 0;
  while ((match = SHORT_CODE_REGEX.exec(source)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (hits.some((hit) => hit.start < end && hit.end > start)) continue;
    hits.push({ start, end, alias: match[0], canonical: SHORT_CODES[match[0]] });
  }
  hits.sort((a, b) => a.start - b.start);
  return hits;
}

const SHORT_CODES = { US: "united states", UK: "united kingdom" };
const SHORT_CODE_REGEX = /(?<![\p{L}\p{N}.])(?:US|UK)(?![\p{L}\p{N}])/gu;

export function findCountryAfter(text, from, maxDistance = 48) {
  const source = String(text || "");
  const sliceStart = from;
  const slice = source.slice(sliceStart, sliceStart + maxDistance);
  if (!slice) return null;
  const lower = slice.toLowerCase();
  for (const [alias, canonical] of COUNTRY_ALIAS_LIST) {
    const at = lower.indexOf(alias);
    if (at === -1 || at > 12) continue;
    const aliasInSource = slice.slice(at, at + alias.length);
    return {
      start: sliceStart + at,
      end: sliceStart + at + alias.length,
      alias: aliasInSource,
      canonical,
    };
  }
  return null;
}
