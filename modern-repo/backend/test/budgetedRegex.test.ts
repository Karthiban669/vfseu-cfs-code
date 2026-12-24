// CHG-029: a pattern running in the worker is stopped at its time budget and gives no hits
// (the legacy PCRE limit-hit result); normal text still matches; the worker is replaced.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BudgetedRegex } from "../src/services/pii/budgetedRegex.js";

// Synthetic catastrophic pattern: exponential backtracking on "aaaa…b".
const EVIL = "^(a+)+$";
const evilText = `${"a".repeat(40)}b`;

describe("BudgetedRegex (CHG-029)", () => {
  it("returns all full matches in order", async () => {
    const re = new BudgetedRegex("\\d+", "gu", 1000);
    assert.deepEqual(await re.matchAll("a1 b22 c333"), ["1", "22", "333"]);
  });

  it("stops a runaway match at the budget with no hits", async () => {
    const re = new BudgetedRegex(EVIL, "gu", 100);
    await re.matchAll("aa"); // warm the worker so start-up time is not measured
    const t = performance.now();
    const out = await re.matchAll(evilText);
    const elapsed = performance.now() - t;
    assert.deepEqual(out, []);
    assert.ok(elapsed < 1000, `took ${elapsed.toFixed(0)} ms`);
  });

  it("keeps working after a timeout (worker replaced)", async () => {
    const re = new BudgetedRegex(EVIL, "gu", 100);
    assert.deepEqual(await re.matchAll(evilText), []);
    assert.deepEqual(await re.matchAll("aaaa"), ["aaaa"]);
  });

  it("runs queued jobs in order, each with its own budget", async () => {
    const re = new BudgetedRegex(EVIL, "gu", 100);
    const [a, b] = await Promise.all([re.matchAll(evilText), re.matchAll("aaa")]);
    assert.deepEqual(a, []);
    assert.deepEqual(b, ["aaa"]);
  });
});
