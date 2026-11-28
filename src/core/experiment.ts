import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import { KnowledgeEvidence } from './knowledge';

const execFileAsync = promisify(execFileCallback);

const ALLOWED_EXECUTABLES = new Set(['node', 'python', 'python3', 'npm', 'npx']);

export interface ExperimentCommand {
  executable: string;
  args: string[];
}

export interface ExperimentApproach {
  label: string;
  files: Record<string, string>;
  command: ExperimentCommand;
}

export interface ExperimentSpec {
  id: string;
  title: string;
  knowledgeId?: string;
  language: string;
  runs?: number;
  baseline: ExperimentApproach;
  candidate: ExperimentApproach;
}

export interface ExperimentRunOutcome {
  passed: boolean;
  durationMs: number;
  peakMemoryBytes: number;
  output: string;
}

export interface ExperimentVariantResult {
  label: string;
  runs: number;
  passedRuns: number;
  durationsMs: number[];
  avgDurationMs: number;
  medianDurationMs: number;
  peakMemoryBytes: number;
  outputs: string[];
}

export interface ExperimentReport {
  id: string;
  title: string;
  knowledgeId?: string;
  createdAt: string;
  runs: number;
  baseline: ExperimentVariantResult;
  candidate: ExperimentVariantResult;
  winner: 'candidate' | 'baseline' | 'tie' | 'inconclusive';
  speedupRatio: number;
  memoryDeltaBytes: number;
  reproducible: boolean;
  summary: string;
}

export type ExperimentRunner = (
  cwd: string,
  command: ExperimentCommand
) => Promise<ExperimentRunOutcome>;

function validateRelativeFilePath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').trim();
  if (!normalized || path.isAbsolute(normalized) || normalized.startsWith('..') || normalized.includes('/../') || normalized.includes('\0')) {
    throw new Error(`Caminho de arquivo experimental inválido: ${relativePath}`);
  }
  return normalized;
}

function validateCommand(command: ExperimentCommand): void {
  if (!ALLOWED_EXECUTABLES.has(command.executable)) {
    throw new Error(`Executável não permitido em experimento isolado: ${command.executable}`);
  }
  if (command.args.some(arg => arg.includes('\0'))) {
    throw new Error('Argumento de comando inválido no experimento.');
  }
}

export async function defaultExperimentRunner(cwd: string, command: ExperimentCommand): Promise<ExperimentRunOutcome> {
  validateCommand(command);
  const startNs = process.hrtime.bigint();
  const memBefore = process.memoryUsage().rss;
  try {
    const result = await execFileAsync(command.executable, command.args, {
      cwd,
      timeout: 30000,
      maxBuffer: 1024 * 1024,
      windowsHide: true
    });
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const memAfter = process.memoryUsage().rss;
    return {
      passed: true,
      durationMs: Math.max(0.01, Number(elapsedMs.toFixed(3))),
      peakMemoryBytes: Math.max(memBefore, memAfter),
      output: `${result.stdout || ''}${result.stderr || ''}`.trim().slice(0, 1000)
    };
  } catch (error) {
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const memAfter = process.memoryUsage().rss;
    const message = error instanceof Error ? error.message : String(error);
    return {
      passed: false,
      durationMs: Math.max(0.01, Number(elapsedMs.toFixed(3))),
      peakMemoryBytes: Math.max(memBefore, memAfter),
      output: message.slice(0, 1000)
    };
  }
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(3));
}

function average(values: number[]): number {
  if (!values.length) return 0;
  const total = values.reduce((acc, val) => acc + val, 0);
  return Number((total / values.length).toFixed(3));
}

async function materializeApproach(rootDir: string, approach: ExperimentApproach): Promise<void> {
  await fs.mkdir(rootDir, { recursive: true });
  for (const [relPath, content] of Object.entries(approach.files)) {
    const safeRel = validateRelativeFilePath(relPath);
    const fullPath = path.join(rootDir, safeRel);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf8');
  }
}

async function executeVariant(
  dir: string,
  approach: ExperimentApproach,
  runs: number,
  runner: ExperimentRunner
): Promise<ExperimentVariantResult> {
  validateCommand(approach.command);
  const durationsMs: number[] = [];
  const outputs: string[] = [];
  let passedRuns = 0;
  let peakMemoryBytes = 0;

  for (let i = 0; i < runs; i += 1) {
    const res = await runner(dir, approach.command);
    if (res.passed) passedRuns += 1;
    durationsMs.push(res.durationMs);
    if (res.peakMemoryBytes > peakMemoryBytes) peakMemoryBytes = res.peakMemoryBytes;
    if (res.output) outputs.push(res.output.slice(0, 400));
  }

  return {
    label: approach.label,
    runs,
    passedRuns,
    durationsMs,
    avgDurationMs: average(durationsMs),
    medianDurationMs: median(durationsMs),
    peakMemoryBytes,
    outputs: outputs.slice(0, runs)
  };
}

export async function runExperiment(
  spec: ExperimentSpec,
  options?: { runner?: ExperimentRunner; now?: string }
): Promise<ExperimentReport> {
  const runs = Math.min(10, Math.max(2, Math.floor(spec.runs ?? 3)));
  const runner = options?.runner ?? defaultExperimentRunner;
  const createdAt = options?.now ?? new Date().toISOString();
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'atlas-exp-'));

  try {
    const baselineDir = path.join(tempRoot, 'baseline');
    const candidateDir = path.join(tempRoot, 'candidate');
    await materializeApproach(baselineDir, spec.baseline);
    await materializeApproach(candidateDir, spec.candidate);

    const baseline = await executeVariant(baselineDir, spec.baseline, runs, runner);
    const candidate = await executeVariant(candidateDir, spec.candidate, runs, runner);

    const candidateAllPassed = candidate.passedRuns === runs;
    const baselineAllPassed = baseline.passedRuns === runs;
    const speedupRatio = candidate.avgDurationMs > 0
      ? Number((baseline.avgDurationMs / candidate.avgDurationMs).toFixed(3))
      : 1;
    const memoryDeltaBytes = candidate.peakMemoryBytes - baseline.peakMemoryBytes;

    let winner: ExperimentReport['winner'] = 'inconclusive';
    if (candidateAllPassed && !baselineAllPassed) {
      winner = 'candidate';
    } else if (!candidateAllPassed && baselineAllPassed) {
      winner = 'baseline';
    } else if (candidateAllPassed && baselineAllPassed) {
      if (speedupRatio >= 1.05) winner = 'candidate';
      else if (speedupRatio <= 0.95) winner = 'baseline';
      else winner = 'tie';
    }

    const reproducible = runs >= 2 && candidateAllPassed;
    const summary = [
      `Experimento "${spec.title}" (${runs} execuções):`,
      `Tradicional (${baseline.label}): ${baseline.passedRuns}/${runs} passou, média ${baseline.avgDurationMs} ms, pico ${baseline.peakMemoryBytes} B.`,
      `Nova técnica (${candidate.label}): ${candidate.passedRuns}/${runs} passou, média ${candidate.avgDurationMs} ms, pico ${candidate.peakMemoryBytes} B.`,
      `Vencedor: ${winner} (speedup ${speedupRatio}x, delta memória ${memoryDeltaBytes} B, reproduzível: ${reproducible ? 'sim' : 'não'}).`
    ].join(' ');

    return {
      id: spec.id,
      title: spec.title,
      knowledgeId: spec.knowledgeId,
      createdAt,
      runs,
      baseline,
      candidate,
      winner,
      speedupRatio,
      memoryDeltaBytes,
      reproducible,
      summary
    };
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
}

export function evidenceFromExperiment(report: ExperimentReport): KnowledgeEvidence {
  return {
    id: `ev-${report.id}`,
    at: report.createdAt,
    kind: 'experiment',
    summary: report.summary,
    reproducible: report.reproducible,
    experimentId: report.id,
    metrics: {
      runs: report.runs,
      passedRuns: report.candidate.passedRuns,
      avgDurationMs: report.candidate.avgDurationMs,
      medianDurationMs: report.candidate.medianDurationMs,
      peakMemoryBytes: report.candidate.peakMemoryBytes,
      speedupRatio: report.speedupRatio
    }
  };
}

export function parseExperimentReport(raw: unknown): ExperimentReport | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<ExperimentReport>;
  if (typeof obj.id !== 'string' || typeof obj.title !== 'string' || typeof obj.createdAt !== 'string') return undefined;
  if (typeof obj.runs !== 'number' || !obj.baseline || !obj.candidate) return undefined;
  return obj as ExperimentReport;
}
