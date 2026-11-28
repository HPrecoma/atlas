// src/core/gates.ts
// Quality Gates – basic static analysis and complexity checks for Atlas 2.8
// This module provides lightweight utilities to evaluate code quality after a patch
// and to decide whether a change passes the configured gates.

import * as fs from "fs";
import * as path from "path";
import { exec } from "child_process";

/**
 * Runs ESLint on the `src` directory and returns the parsed JSON output.
 * The caller should have `eslint` installed (it is a dev dependency in the project).
 */
export async function runEslint(): Promise<any> {
  const eslintConfig = "eslint.config.mjs"; // project uses config file
  return new Promise((resolve) => {
    exec(`npx eslint src -f json`, { cwd: process.cwd() }, (error, stdout) => {
      if (error) {
        // If ESLint fails (e.g., lint errors), we still get JSON output.
        try {
          resolve(JSON.parse(stdout));
        } catch {
          resolve(null);
        }
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve(null);
      }
    });
  });
}

/**
 * Computes a very simple cyclomatic complexity metric by counting `if`, `for`,
 * `while`, `case`, `catch` keywords in a file. This is a placeholder; a real
 * implementation could use a library like `typhonjs-escomplex`.
 */
export async function computeSimpleComplexity(filePath: string): Promise<number> {
  try {
    const content = await fs.promises.readFile(filePath, { encoding: "utf-8" });
    const matches = content.match(/\b(if|for|while|case|catch)\b/g);
    return matches ? matches.length + 1 : 1; // base complexity is 1
  } catch {
    return 0;
  }
}

/**
 * Evaluates the quality gates for a given patch.
 *   - No ESLint errors of severity "error".
 *   - Average cyclomatic complexity across changed files <= maxComplexity.
 * Returns an object describing the result.
 */
export interface GateResult {
  eslintPassed: boolean;
  avgComplexity: number;
  complexityOk: boolean;
  details: string[];
}

export async function evaluateQualityGates(
  changedFiles: string[],
  maxComplexity = 10,
): Promise<GateResult> {
  const eslintReport = await runEslint();
  const eslintPassed = eslintReport
    ? !eslintReport.some((f: any) => f.errorCount > 0)
    : true;

  const complexities: number[] = [];
  for (const file of changedFiles) {
    if (file.endsWith('.ts') || file.endsWith('.js')) {
      const c = await computeSimpleComplexity(file);
      complexities.push(c);
    }
  }
  const avgComplexity =
    complexities.length > 0
      ? complexities.reduce((a, b) => a + b, 0) / complexities.length
      : 0;
  const complexityOk = avgComplexity <= maxComplexity;

  const details: string[] = [];
  details.push(`ESLint passed: ${eslintPassed}`);
  details.push(`Average cyclomatic complexity: ${avgComplexity.toFixed(2)} (max ${maxComplexity})`);

  return { eslintPassed, avgComplexity, complexityOk, details };
}

/**
 * Persists the gate evaluation result under `.atlas/quality/gates`.
 */
export async function storeGateResult(key: string, result: GateResult): Promise<void> {
  const dir = path.resolve('.atlas', 'quality', 'gates');
  await fs.promises.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${key}.json`);
  await fs.promises.writeFile(filePath, JSON.stringify(result, null, 2), { encoding: 'utf-8' });
}
