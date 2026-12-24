/**
 * Undo spacing used to hide PII.
 * "P A r t h a" becomes "Partha". "1 2 3 4 5 6 7 8" and "123 456 7 8 9" become continuous digits.
 * map[collapsedIndex] is the original index of that character, so hits can be drawn on the spaced text.
 */

function isLetter(ch) {
  return /\p{L}/u.test(ch || "");
}

function isDigit(ch) {
  return /\p{N}/u.test(ch || "");
}

function isAlnum(ch) {
  return isLetter(ch) || isDigit(ch);
}

const ID_JOIN_SKIP = new Set([
  "a", "an", "am", "as", "at", "be", "by", "do", "he", "if", "in", "is", "it", "my", "no", "of", "on", "or", "so", "to", "we",
  "the", "and", "for", "are", "was", "has", "had", "not", "but", "you", "our", "his", "her", "its",
]);

function gapSize(source, index) {
  const first = source[index];
  if (first !== " " && first !== "\t") return 0;
  const second = source[index + 1];
  if (second !== " " && second !== "\t") return 1;
  const third = source[index + 2];
  if (third === " " || third === "\t" || third === "\n" || third === "\r") return 0;
  return 2;
}

// Short words that are never treated as a fragment of a spaced-out name ("F r a nk" -> "nk" is a fragment, "is" is not).
const FRAGMENT_SKIP = new Set([
  ...ID_JOIN_SKIP,
  "i", "me", "us", "up", "hi", "ok", "go", "id", "pm", "mr", "ms", "dr", "vs",
  "how", "who", "why", "can", "may", "get", "got", "new", "one", "two", "day", "see", "any", "all", "yes",
  "did", "per", "via", "who", "out", "off", "own", "too", "now", "pls", "plz", "thx", "mrs", "sir",
]);

const MAX_FRAGMENT = 3;

function readToken(source, start) {
  let end = start;
  while (end < source.length && isAlnum(source[end])) end += 1;
  return end;
}

function isNameFragment(source, start, end) {
  const length = end - start;
  if (length < 2 || length > MAX_FRAGMENT) return false;
  const word = source.slice(start, end);
  if (!/^\p{L}+$/u.test(word)) return false;
  return !FRAGMENT_SKIP.has(word.toLowerCase());
}

/**
 * A run of single characters separated by spaces ("P a r t h a"), optionally mixed with short
 * fragments ("F r a nk", "p a r t h a s a r a t hy", "Fr a n k"). The run stops before any token
 * it cannot absorb (a normal word, a stopword), instead of being discarded.
 */
function matchSingleCharRun(source, index) {
  if (!isAlnum(source[index])) return null;
  if (index > 0 && isAlnum(source[index - 1])) return null;

  const keep = [];
  let singles = 0;
  let fragments = 0;
  let previousWasFragment = false;
  let cursor = index;
  while (cursor < source.length && isAlnum(source[cursor])) {
    const end = readToken(source, cursor);
    const single = end - cursor === 1;
    if (!single) {
      if (previousWasFragment || !isNameFragment(source, cursor, end)) break;
      fragments += 1;
    } else {
      singles += 1;
    }
    previousWasFragment = !single;
    for (let at = cursor; at < end; at += 1) keep.push(at);
    const gap = gapSize(source, end);
    if (gap && isAlnum(source[end + gap])) {
      cursor = end + gap;
      continue;
    }
    break;
  }
  if (singles < 3 || singles <= fragments) return null;
  return { end: keep[keep.length - 1] + 1, keep, digitsOnly: keep.every((at) => isDigit(source[at])) };
}

function matchDigitGroupRun(source, index) {
  if (!isDigit(source[index])) return null;
  if (index > 0 && isAlnum(source[index - 1])) return null;

  const keep = [];
  let cursor = index;
  let groups = 0;
  while (cursor < source.length && isDigit(source[cursor])) {
    let end = cursor;
    while (end < source.length && isDigit(source[end])) end += 1;
    if (end - cursor > 8) return null;
    for (let at = cursor; at < end; at += 1) keep.push(at);
    groups += 1;
    const gap = gapSize(source, end);
    if (gap && isDigit(source[end + gap])) {
      cursor = end + gap;
      continue;
    }
    break;
  }
  if (groups < 2 || keep.length < 2) return null;
  return { end: keep[keep.length - 1] + 1, keep, digitsOnly: true };
}

function matchIdJoin(source, index) {
  const gap = gapSize(source, index);
  if (!gap) return null;
  let back = index - 1;
  let letters = 0;
  while (back >= 0 && isLetter(source[back])) {
    letters += 1;
    back -= 1;
  }
  if (letters < 1 || letters > 3) return null;
  if (back >= 0 && isAlnum(source[back])) return null;
  const prefix = source.slice(back + 1, index).toLowerCase();
  if (ID_JOIN_SKIP.has(prefix)) return null;
  let cursor = index + gap;
  let digits = 0;
  while (cursor < source.length && isDigit(source[cursor])) {
    digits += 1;
    cursor += 1;
  }
  if (digits < 6) return null;
  return { end: index + gap, keep: [], digitsOnly: false };
}

function matchSymbolGap(source, index) {
  const gap = gapSize(source, index);
  if (!gap) return null;
  const prev = source[index - 1];
  const next = source[index + gap];
  const prevOk = isAlnum(prev) || prev === "@" || prev === "." || prev === "/" || prev === "-";
  const nextOk = isAlnum(next) || next === "@" || next === "." || next === "/" || next === "-";
  const touchesSymbol = prev === "@" || prev === "." || prev === "/" || prev === "-"
    || next === "@" || next === "." || next === "/" || next === "-";
  if (!prevOk || !nextOk || !touchesSymbol) return null;
  return { end: index + gap, keep: [], digitsOnly: false };
}

export function collapseSpacedPii(text) {
  const source = String(text || "");
  const map = [];
  const spacedDigitSpans = [];
  let out = "";
  let index = 0;

  while (index < source.length) {
    const single = matchSingleCharRun(source, index);
    const digits = matchDigitGroupRun(source, index);
    const chosen = [single, digits]
      .filter(Boolean)
      .sort((a, b) => b.keep.length - a.keep.length)[0];

    if (chosen) {
      if (chosen.digitsOnly && chosen.keep.length >= 6) {
        spacedDigitSpans.push([index, chosen.end]);
      }
      for (const at of chosen.keep) {
        map.push(at);
        out += source[at];
      }
      index = chosen.end;
      continue;
    }

    const symbolGap = matchSymbolGap(source, index) || matchIdJoin(source, index);
    if (symbolGap) {
      index = symbolGap.end;
      continue;
    }

    map.push(index);
    out += source[index];
    index += 1;
  }

  return { text: out, map, changed: out !== source, spacedDigitSpans };
}

export function remapPiiHit(hit, collapsed, original) {
  if (!collapsed?.changed || !Number.isFinite(hit?.start) || !Number.isFinite(hit?.end) || hit.end <= hit.start) {
    return hit;
  }
  const start = collapsed.map[hit.start];
  const last = collapsed.map[Math.min(hit.end, collapsed.map.length) - 1];
  if (!Number.isFinite(start) || !Number.isFinite(last)) return hit;
  const end = last + 1;
  return {
    ...hit,
    start,
    end,
    highlight: original.slice(start, end),
  };
}
