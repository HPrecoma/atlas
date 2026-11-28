// checkpointManager.ts – simple JSON based checkpoint persistence
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface Checkpoint {
  module: string; // e.g. 'database', 'backend', 'frontend'
  status: 'pending' | 'completed' | 'failed';
  startedAt: string;
  finishedAt?: string;
  logs?: string[];
}

const CHECKPOINT_DIR = '.atlas/checkpoints';

async function ensureDir(root: string): Promise<string> {
  const dir = path.join(root, CHECKPOINT_DIR);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function saveCheckpoint(root: string, cp: Checkpoint): Promise<void> {
  const dir = await ensureDir(root);
  const file = path.join(dir, `${cp.module}.json`);
  await fs.writeFile(file, JSON.stringify(cp, null, 2), 'utf8');
}

export async function loadCheckpoint(root: string, module: string): Promise<Checkpoint | undefined> {
  const file = path.join(root, CHECKPOINT_DIR, `${module}.json`);
  try {
    const data = await fs.readFile(file, 'utf8');
    return JSON.parse(data) as Checkpoint;
  } catch {
    return undefined;
  }
}

export async function listPending(root: string): Promise<Checkpoint[]> {
  const dir = path.join(root, CHECKPOINT_DIR);
  try {
    const files = await fs.readdir(dir);
    const checkpoints: Checkpoint[] = [];
    for (const f of files) {
      if (f.endsWith('.json')) {
        const cp = await loadCheckpoint(root, f.slice(0, -5));
        if (cp && cp.status !== 'completed') checkpoints.push(cp);
      }
    }
    return checkpoints;
  } catch {
    return [];
  }
}
