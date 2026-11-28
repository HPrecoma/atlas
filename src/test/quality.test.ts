// src/test/quality.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateQualityGates } from "../core/gates";
import { isFlaky } from "../core/performance";

test("Quality Gates evaluation", async () => {
  const result = await evaluateQualityGates([]);
  // Expect lint to pass and complexity within limits
  assert.equal(result.eslintPassed, true);
  assert.equal(result.complexityOk, true);
});

test("Flaky detection - detects flaky when variance high", () => {
  const durations = [100, 200, 50]; // CV > 0.2
  assert.equal(isFlaky(durations), true);
});

test("Flaky detection - stable runs not flagged", () => {
  const durations = [100, 105, 98]; // low variance
  assert.equal(isFlaky(durations), false);
});
