// integrationRunner.ts – runs modules sequentially with checkpoints
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { saveCheckpoint, loadCheckpoint, Checkpoint } from './checkpointManager';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

/**
 * Executes a shell command inside the project root. Returns stdout+stderr.
 */
async function runCommand(root: string, cmd: string): Promise<{ stdout: string; stderr: string; code: number }> {
  try {
    const { stdout, stderr } = await execAsync(cmd, { cwd: root });
    return { stdout, stderr, code: 0 };
  } catch (e: any) {
    return { stdout: e.stdout ?? '', stderr: e.stderr ?? '', code: e.code ?? 1 };
  }
}

/**
 * Runs the integration steps for a generated project.
 * Expected modules (order): database, backend, frontend.
 * After each step a checkpoint JSON is persisted under .atlas/checkpoints/.
 */
export async function runIntegration(root: string): Promise<void> {
  const modules: { name: string; command: string }[] = [
    { name: 'database', command: 'docker compose up -d db' },
    { name: 'backend', command: 'npm run start:backend' },
    { name: 'frontend', command: 'npm run build' },
  ];

  for (const mod of modules) {
    // Load existing checkpoint to allow resume
    const existing = await loadCheckpoint(root, mod.name);
    if (existing?.status === 'completed') continue;

    const cp: Checkpoint = {
      module: mod.name,
      status: 'pending',
      startedAt: new Date().toISOString(),
      logs: [],
    };
    await saveCheckpoint(root, cp);

    const result = await runCommand(root, mod.command);
    cp.logs?.push(`Command: ${mod.command}`);
    cp.logs?.push(`stdout: ${result.stdout}`);
    cp.logs?.push(`stderr: ${result.stderr}`);
    cp.status = result.code === 0 ? 'completed' : 'failed';
    cp.finishedAt = new Date().toISOString();
    await saveCheckpoint(root, cp);

    if (cp.status === 'failed') {
      // abort further steps on failure
      break;
    }
  }
}
