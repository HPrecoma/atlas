// src/core/performance.ts
// Basic performance and stability utilities for Atlas 2.8
// Provides lightweight helpers to time test suites or critical functions
// and to detect flaky behavior based on simple variance thresholds.

import * as fs from "fs";
import * as path from "path";
import { performance } from "perf_hooks";

/**
 * Measures the execution time (in milliseconds) of an async function.
 * Returns an object with the elapsed time and the function's result.
 */
export async function measureAsync<T>(fn: () => Promise<T>): Promise<{
  durationMs: number;
  result: T;
}> {
  const start = performance.now();
  const result = await fn();
  const end = performance.now();
  return { durationMs: end - start, result };
}

/**
 * Stores a performance snapshot under `.atlas/quality/performance`.
 * `key` should be a short identifier (e.g., "testRun-20231127-01").
 */
export async function storePerformanceSnapshot(key: string, payload: any): Promise<void> {
  const dir = path.resolve('.atlas', 'quality', 'performance');
  await fs.promises.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${key}.json`);
  await fs.promises.writeFile(filePath, JSON.stringify(payload, null, 2), { encoding: 'utf-8' });
}

/**
 * Loads a previously stored performance snapshot; returns `null` if missing.
 */
export async function loadPerformanceSnapshot(key: string): Promise<any | null> {
  const filePath = path.resolve('.atlas', 'quality', 'performance', `${key}.json`);
  try {
    const data = await fs.promises.readFile(filePath, { encoding: 'utf-8' });
    return JSON.parse(data);
  } catch {
    return null;
  }
}

/**
 * Detects flaky tests by examining a list of duration measurements.
 * Returns `true` if the coefficient of variation (stddev / mean) exceeds the
 * provided `threshold` (default 0.2 => 20%). Simple statistical approach.
 */
export function isFlaky(durationsMs: number[], threshold = 0.2): boolean {
  if (durationsMs.length < 2) return false;
  const mean = durationsMs.reduce((a, b) => a + b, 0) / durationsMs.length;
  const variance =
    durationsMs.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (durationsMs.length - 1);
  const stddev = Math.sqrt(variance);
  const cv = stddev / mean;
  return cv > threshold;
}
