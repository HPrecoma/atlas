// src/core/performanceRunner.ts
// Helper utilities to run performance measurements for Atlas 2.8.
// Provides a generic runner that can measure any async task (e.g., the test suite)
// and persist a snapshot under `.atlas/quality/performance`.

import { measureAsync, storePerformanceSnapshot, loadPerformanceSnapshot, isFlaky } from './performance';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

/**
 * Runs a generic async task and records its duration.
 * The snapshot is stored under `.atlas/quality/performance/<key>.json`.
 * Returns the measured duration and a flakiness flag (currently always false).
 */
export async function runPerformanceAnalysis(
  key: string,
  task: () => Promise<any>,
): Promise<{ durationMs: number; flakiness: boolean }> {
  const { durationMs } = await measureAsync(task);
  await storePerformanceSnapshot(key, { durationMs, timestamp: new Date().toISOString() });
  // For a single measurement we cannot detect flakiness yet.
  return { durationMs, flakiness: false };
}

/**
 * Convenience helper that runs the project's test suite (`npm test`)
 * and records the total execution time.
 */
export async function runTestSuitePerformance(): Promise<{ durationMs: number }> {
  const start = Date.now();
  // Execute the test command; we ignore its output here.
  await execAsync('npm test');
  const durationMs = Date.now() - start;
  await storePerformanceSnapshot('test-suite', { durationMs, timestamp: new Date().toISOString() });
  return { durationMs };
}

/**
 * Calculates flakiness based on previously stored snapshots for the given key.
 * Returns true if the coefficient of variation exceeds the default threshold (0.2).
 */
export async function computeFlakiness(key: string, threshold = 0.2): Promise<boolean> {
  const snapshots = [] as number[];
  // Load all snapshot files for the key pattern – simple implementation reads the single file.
  const entry = await loadPerformanceSnapshot(key);
  if (entry && typeof entry.durationMs === 'number') {
    snapshots.push(entry.durationMs);
  }
  if (snapshots.length < 2) return false;
  return isFlaky(snapshots, threshold);
}
