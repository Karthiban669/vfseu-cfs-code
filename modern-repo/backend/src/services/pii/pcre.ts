// FORM-04: PCRE2 (/u = UTF + UCP, PHP 8.2+, DEC-026) to JS `u` regex translation
// (FORM appendix §0, §4f, §6). Mechanical; used for fixed legacy patterns and the DB
// script regexes (pii_language_script.allowed_regex, GAP-FORM-2: values not yet reviewed).

/** PCRE-UCP \s members (appendix §0), as class content. */
export const UCP_S_BODY = "\\p{Z}\\t\\n\\v\\f\\r\\x85\\u180E";
/** PCRE-UCP \s as a class. */
export const UCP_S = `[${UCP_S_BODY}]`;
/** PCRE-UCP \w members, as class content. */
export const UCP_W_BODY = "\\p{L}\\p{N}_";
/** PCRE-UCP \b. */
export const UCP_WB = `(?:(?<=[${UCP_W_BODY}])(?![${UCP_W_BODY}])|(?<![${UCP_W_BODY}])(?=[${UCP_W_BODY}]))`;
const UCP_NWB = `(?:(?<=[${UCP_W_BODY}])(?=[${UCP_W_BODY}])|(?<![${UCP_W_BODY}])(?![${UCP_W_BODY}]))`;
// PCRE2 \h and \v (vertical whitespace, not VT) member lists.
const PCRE_H_BODY = "\\t \\xA0\\u1680\\u180E\\u2000-\\u200A\\u202F\\u205F\\u3000";
const PCRE_V_BODY = "\\n\\v\\f\\r\\x85\\u2028\\u2029";

const GENERAL_CATEGORIES = new Set([
  "C", "Cc", "Cf", "Cn", "Co", "Cs",
  "L", "Ll", "Lm", "Lo", "Lt", "Lu",
  "M", "Mc", "Me", "Mn",
  "N", "Nd", "Nl", "No",
  "P", "Pc", "Pd", "Pe", "Pf", "Pi", "Po", "Ps",
  "S", "Sc", "Sk", "Sm", "So",
  "Z", "Zl", "Zp", "Zs",
]);
const PCRE_SPECIAL_PROPERTIES = new Set(["Any", "L&", "Xan", "Xps", "Xsp", "Xwd", "Xuc"]);

/** A PCRE construct with no reviewed JS equivalent; callers treat it like a compile error. */
export class UntranslatablePatternError extends SyntaxError {
  constructor(what: string) {
    super(`Untranslatable PCRE construct: ${what}`);
    this.name = "UntranslatablePatternError";
  }
}

function cpEscape(cp: number): string {
  return `\\u{${cp.toString(16).toUpperCase()}}`;
}

/** A literal character, safe inside and outside a class in `u` mode. */
function literal(ch: string): string {
  return /^[A-Za-z0-9 ]$/.test(ch) ? ch : cpEscape(ch.codePointAt(0) ?? 0);
}

function translateProperty(negated: boolean, name: string): string {
  const p = negated ? "\\P" : "\\p";
  if (name.startsWith("^") || PCRE_SPECIAL_PROPERTIES.has(name)) throw new UntranslatablePatternError(`\\p{${name}}`);
  if (GENERAL_CATEGORIES.has(name)) return `${p}{${name}}`;
  const typed = /^(sc|scx):(.+)$/i.exec(name);
  if (typed) return `${p}{${(typed[1] ?? "").toLowerCase()}=${typed[2] ?? ""}}`;
  // Bare script name: Script_Extensions under PCRE2 10.40+ (DEC-026). Unknown names make
  // the JS RegExp throw, which the caller treats as the legacy compile-failure branch.
  if (/^[A-Za-z][A-Za-z_]*$/.test(name)) return `${p}{scx=${name}}`;
  throw new UntranslatablePatternError(`\\p{${name}}`);
}

/**
 * Translates a PCRE pattern (no delimiters, flags `u` only) to a JS `u` pattern.
 * Throws UntranslatablePatternError for constructs without a reviewed equivalent
 * (possessive/atomic, inline flags, POSIX classes, \G \K \X \C, backreferences, verbs, …).
 */
export function pcreToJs(pattern: string): string {
  const p = pattern;
  const n = p.length;
  let out = "";
  let i = 0;
  let inClass = false;
  let classFirst = false; // next char is the first of a class (a "]" there is literal)

  // PCRE2 rejects a class escape followed by "-" and anything but "]" inside a class
  // ("invalid range in character class", e.g. [\w-z]), so legacy takes the invalid-regex
  // branch. In JS the expansion would form a valid range instead; refuse it here.
  const rejectRangeAfterClassEscape = (): void => {
    if (inClass && p.charAt(i) === "-" && i + 1 < n && p.charAt(i + 1) !== "]") {
      throw new UntranslatablePatternError("range after class escape");
    }
  };

  while (i < n) {
    const c = p.charAt(i);

    if (c === "\\") {
      if (i + 1 >= n) throw new UntranslatablePatternError("trailing backslash");
      const d = p.charAt(i + 1);
      classFirst = false;

      if (d === "Q") {
        const end = p.indexOf("\\E", i + 2);
        const text = end === -1 ? p.slice(i + 2) : p.slice(i + 2, end);
        for (const ch of text) out += literal(ch);
        i = end === -1 ? n : end + 2;
        continue;
      }
      if (d === "E") {
        i += 2;
        continue;
      }
      if (d === "p" || d === "P") {
        let name: string;
        if (p.charAt(i + 2) === "{") {
          const close = p.indexOf("}", i + 3);
          if (close === -1) throw new UntranslatablePatternError("\\p without }");
          name = p.slice(i + 3, close);
          i = close + 1;
        } else {
          name = p.charAt(i + 2);
          i += 3;
        }
        out += translateProperty(d === "P", name);
        rejectRangeAfterClassEscape();
        continue;
      }
      if (d === "x") {
        if (p.charAt(i + 2) === "{") {
          const close = p.indexOf("}", i + 3);
          const hex = close === -1 ? "" : p.slice(i + 3, close);
          if (!/^[0-9A-Fa-f]{1,6}$/.test(hex)) throw new UntranslatablePatternError("\\x{}");
          out += cpEscape(parseInt(hex, 16));
          i = close + 1;
        } else {
          const m = /^[0-9A-Fa-f]{0,2}/.exec(p.slice(i + 2));
          const hex = m?.[0] ?? "";
          out += cpEscape(hex === "" ? 0 : parseInt(hex, 16));
          i += 2 + hex.length;
        }
        continue;
      }
      if (d === "0") {
        const m = /^[0-7]{0,2}/.exec(p.slice(i + 2));
        const oct = m?.[0] ?? "";
        out += cpEscape(oct === "" ? 0 : parseInt(oct, 8));
        i += 2 + oct.length;
        continue;
      }

      i += 2;
      switch (d) {
        case "d": out += "\\p{Nd}"; rejectRangeAfterClassEscape(); continue;
        case "D": out += "\\P{Nd}"; rejectRangeAfterClassEscape(); continue;
        case "w": out += inClass ? UCP_W_BODY : `[${UCP_W_BODY}]`; rejectRangeAfterClassEscape(); continue;
        case "s": out += inClass ? UCP_S_BODY : UCP_S; rejectRangeAfterClassEscape(); continue;
        case "h": out += inClass ? PCRE_H_BODY : `[${PCRE_H_BODY}]`; rejectRangeAfterClassEscape(); continue;
        case "v": out += inClass ? PCRE_V_BODY : `[${PCRE_V_BODY}]`; rejectRangeAfterClassEscape(); continue;
        case "t": case "n": case "r": case "f": out += `\\${d}`; continue;
        case "e": out += "\\x1B"; continue;
        case "a": out += "\\x07"; continue;
        default: break;
      }
      if (!inClass) {
        switch (d) {
          case "W": out += `[^${UCP_W_BODY}]`; continue;
          case "S": out += `[^${UCP_S_BODY}]`; continue;
          case "H": out += `[^${PCRE_H_BODY}]`; continue;
          case "V": out += `[^${PCRE_V_BODY}]`; continue;
          case "b": out += UCP_WB; continue;
          case "B": out += UCP_NWB; continue;
          case "A": out += "^"; continue;
          case "z": out += "$"; continue;
          case "Z": out += "(?=\\n?$)"; continue;
          case "R": out += `(?:\\r\\n|[${PCRE_V_BODY}])`; continue;
          case "N": out += "[^\\n]"; continue;
          default: break;
        }
      } else if (d === "b") {
        out += "\\x08";
        continue;
      }
      // Escaped non-alphanumeric (incl. non-ASCII) is a literal in PCRE.
      if (!/^[A-Za-z0-9]$/.test(d)) {
        const cp = p.codePointAt(i - 1) ?? 0;
        out += cpEscape(cp);
        if (cp > 0xffff) i += 1;
        continue;
      }
      throw new UntranslatablePatternError(`\\${d}`);
    }

    if (inClass) {
      if (c === "]" && !classFirst) {
        out += "]";
        inClass = false;
      } else if (c === "]") {
        out += "\\]";
      } else if (c === "[") {
        if (/^\[:\^?[A-Za-z]+:\]/.test(p.slice(i))) throw new UntranslatablePatternError("POSIX class");
        out += "\\[";
      } else {
        out += c;
      }
      classFirst = false;
      i += 1;
      continue;
    }

    switch (c) {
      case "[":
        inClass = true;
        classFirst = true;
        out += "[";
        i += 1;
        if (p.charAt(i) === "^") {
          out += "^";
          i += 1;
        }
        continue;
      case ".":
        out += "[^\\n]";
        i += 1;
        continue;
      case "$":
        // PCRE $ (no m, no D) also matches before a final newline.
        out += "(?=\\n?$)";
        i += 1;
        continue;
      case "(": {
        if (p.charAt(i + 1) === "*") throw new UntranslatablePatternError("(*VERB)");
        if (p.charAt(i + 1) !== "?") {
          out += "(";
          i += 1;
          continue;
        }
        const rest = p.slice(i + 2);
        let m: RegExpExecArray | null;
        if (/^[:=!]/.test(rest)) {
          out += `(?${rest.charAt(0)}`;
          i += 3;
        } else if (/^<[=!]/.test(rest)) {
          out += `(?${rest.slice(0, 2)}`;
          i += 4;
        } else if ((m = /^(?:<|P<|')([A-Za-z_][A-Za-z0-9_]*)(?:>|')/.exec(rest))) {
          out += `(?<${m[1] ?? ""}>`;
          i += 2 + m[0].length;
        } else {
          throw new UntranslatablePatternError("(? group");
        }
        continue;
      }
      case "{": {
        const q = /^\{\d+(?:,\d*)?\}/.exec(p.slice(i));
        if (q) {
          out += q[0];
          i += q[0].length;
          if (p.charAt(i) === "+") throw new UntranslatablePatternError("possessive quantifier");
        } else {
          out += "\\{";
          i += 1;
        }
        continue;
      }
      case "}":
        out += "\\}";
        i += 1;
        continue;
      case "]":
        out += "\\]";
        i += 1;
        continue;
      case "*":
      case "+":
      case "?":
        out += c;
        i += 1;
        if (p.charAt(i) === "+") throw new UntranslatablePatternError("possessive quantifier");
        continue;
      default: {
        const cp = p.codePointAt(i) ?? 0;
        const ch = String.fromCodePoint(cp);
        out += ch;
        i += ch.length;
      }
    }
  }
  if (inClass) throw new UntranslatablePatternError("unterminated class");
  return out;
}

/**
 * PHP builds '#' . str_replace('#', '\#', $pattern) . '#u'. A '#' preceded by an odd number
 * of backslashes ends the pattern early (unknown modifier → preg_match false → blocked).
 */
export function breaksPhpHashDelimiter(pattern: string): boolean {
  for (let i = 0; i < pattern.length; i++) {
    if (pattern.charAt(i) !== "#") continue;
    let k = 0;
    for (let j = i - 1; j >= 0 && pattern.charAt(j) === "\\"; j--) k++;
    if (k % 2 === 1) return true;
  }
  return false;
}

/**
 * CHG-028: true when a PCRE pattern repeats a group whose body itself repeats something,
 * e.g. (a+)+, (a*)*, (a|b+)*, ([a-z]+){2,}. Such patterns can backtrack exponentially in
 * Node (no PCRE backtrack limit). "Repeats" means a quantifier whose maximum is above 1
 * (*, +, {n,} or {n,m} with m > 1); ? and {0,1} cannot repeat and are not counted.
 * Escapes and character classes are skipped, so \+ or [+*] never count as quantifiers.
 */
export function hasNestedQuantifier(pattern: string): boolean {
  const p = pattern;
  const n = p.length;
  const groups: boolean[] = [false]; // per open group: does its body repeat something?
  // What the next quantifier would apply to.
  let prev: "none" | "atom" | "quant" | "group" = "none";
  let prevGroupRepeats = false;
  let i = 0;

  const markRepeat = (): void => {
    groups[groups.length - 1] = true;
  };

  while (i < n) {
    const c = p.charAt(i);

    if (c === "\\") {
      const d = p.charAt(i + 1);
      i += 2;
      if ("pPxNgko".includes(d) && p.charAt(i) === "{") {
        const close = p.indexOf("}", i);
        i = close === -1 ? n : close + 1;
      } else if (d === "Q") {
        const end = p.indexOf("\\E", i);
        i = end === -1 ? n : end + 2;
      }
      prev = "atom";
      continue;
    }

    if (c === "[") {
      i++;
      if (p.charAt(i) === "^") i++;
      if (p.charAt(i) === "]") i++; // a leading ] is literal
      while (i < n && p.charAt(i) !== "]") {
        if (p.charAt(i) === "\\") i += 2;
        else if (p.charAt(i) === "[" && p.charAt(i + 1) === ":") {
          const end = p.indexOf(":]", i + 2);
          i = end === -1 ? i + 1 : end + 2;
        } else i++;
      }
      i++; // closing ]
      prev = "atom";
      continue;
    }

    if (c === "(") {
      groups.push(false);
      prev = "none"; // so the ? in (?: (?= (?<name> is not read as a quantifier
      i++;
      continue;
    }

    if (c === ")") {
      const repeats = groups.length > 1 ? (groups.pop() ?? false) : false;
      if (repeats) markRepeat(); // the enclosing group now contains a repeat too
      prev = "group";
      prevGroupRepeats = repeats;
      i++;
      continue;
    }

    if (c === "|") {
      prev = "none";
      i++;
      continue;
    }

    let repeating: boolean | null = null; // null: not a quantifier here
    let len = 1;
    if (c === "*" || c === "+") repeating = true;
    else if (c === "?") repeating = false;
    else if (c === "{") {
      const m = /^\{(\d*)(,?)(\d*)\}/.exec(p.slice(i));
      if (m && (m[1] !== "" || m[3] !== "")) {
        len = m[0].length;
        const max = m[2] === "" ? Number(m[1]) : m[3] === "" ? Infinity : Number(m[3]);
        repeating = max > 1;
      }
    }

    if (repeating !== null && (prev === "atom" || prev === "group")) {
      if (repeating) {
        if (prev === "group" && prevGroupRepeats) return true;
        markRepeat();
      }
      prev = "quant"; // a following ? or + is lazy/possessive, not a new quantifier
      i += len;
      continue;
    }

    prev = prev === "quant" && (c === "?" || c === "+") ? "none" : "atom";
    i++;
  }
  return false;
}
