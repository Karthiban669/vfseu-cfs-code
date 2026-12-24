// FORM-04 script gate: PCRE → JS translation (FORM appendix §6) and the DB-pattern safety
// checks (CHG-028 nested quantifiers; PCRE2 class-range parity from the code-quality review).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UntranslatablePatternError, hasNestedQuantifier, pcreToJs } from "../src/services/pii/pcre.js";

const compile = (p: string) => new RegExp(pcreToJs(p), "u");

describe("pcreToJs", () => {
  it("translates \\d to Unicode decimal digits (PCRE UCP)", () => {
    assert.equal(pcreToJs("\\d"), "\\p{Nd}");
    assert.ok(compile("^\\d+$").test("١٢٣")); // Arabic-Indic digits are \p{Nd}
  });

  it("translates \\w to Unicode letters, numbers and underscore", () => {
    const re = compile("^\\w+$");
    assert.ok(re.test("Ünïcødé_123"));
    assert.ok(!re.test("a-b"));
  });

  it("keeps a Latin script pattern working", () => {
    const re = compile("^[\\p{Latin}\\s]+$");
    assert.ok(re.test("Bonjour tout le monde"));
    assert.ok(!re.test("Привет"));
  });

  it("rejects constructs with no reviewed JS equivalent", () => {
    assert.throws(() => pcreToJs("[[:alpha:]]"), UntranslatablePatternError);
    assert.throws(() => pcreToJs("\\"), UntranslatablePatternError);
  });

  it("rejects a class escape followed by a range hyphen, like PCRE2", () => {
    for (const p of ["[\\w-z]", "[\\s-x]", "[\\d-z]", "[\\p{L}-z]"]) {
      assert.throws(() => pcreToJs(p), UntranslatablePatternError, p);
    }
  });

  it("accepts a hyphen that is last in the class, like PCRE2", () => {
    assert.ok(compile("^[\\w-]+$").test("a-b_c"));
  });
});

describe("hasNestedQuantifier (CHG-028)", () => {
  it("flags a repeated group whose body repeats", () => {
    for (const p of ["(a+)+", "(a*)*", "(a|b+)*", "([a-z]+){2,}", "(?:a+)+", "(a+?)+", "^\\p{L}+(?:\\s+\\p{L}+)*$"]) {
      assert.equal(hasNestedQuantifier(p), true, p);
    }
  });

  it("allows patterns that cannot repeat a repeating group", () => {
    for (const p of ["(a+)?", "(a+){0,1}", "(ab){2}", "^[\\p{Latin}\\s]+$", "a+b*c?", "(abc)+"]) {
      assert.equal(hasNestedQuantifier(p), false, p);
    }
  });

  it("ignores quantifier characters that are escaped or inside a class", () => {
    for (const p of ["(\\+)+", "([+*])+", "([]+])+", "(\\Qa+\\E)+", "([[:alpha:]+])+"]) {
      assert.equal(hasNestedQuantifier(p), false, p);
    }
  });
});
