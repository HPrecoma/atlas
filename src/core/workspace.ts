import type * as vscode from 'vscode';
import * as fs from 'node:fs/promises';
import * as fsSync from 'node:fs';
import * as path from 'node:path';
import { isSafeWorkspacePath } from './agent';
const EXCLUDED = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.venv', 'venv', 'vendor', '.atlas']);
const EXECUTION_EXCLUDED = new Set([...EXCLUDED, '.vscode', '.cursor', '.ssh', '.aws', '.azure', '.config']);
const SECRET_NAMES = new Set(['id_rsa', 'id_ed25519', 'credentials.json', 'secret.json', 'secrets.json']);
const TEXT_EXT = new Set(['.ts','.tsx','.js','.jsx','.mjs','.cjs','.json','.md','.py','.cs','.java','.go','.rs','.php','.rb','.html','.css','.scss','.sql','.yml','.yaml','.toml','.xml','.sh','.ps1']);
export interface WorkspaceFile { relativePath: string; content: string; }

function isSensitivePath(relativePath: string): boolean {
  const name = relativePath.split('/').pop()?.toLowerCase() || '';
  return name === '.env'
    || name.startsWith('.env.')
    || SECRET_NAMES.has(name)
    || name.endsWith('.pem')
    || name.endsWith('.p12')
    || name.endsWith('.pfx')
    || name.endsWith('.key');
}

export async function copyWorkspaceForExecution(source: string, destination: string): Promise<void> {
  const root = await fs.realpath(source);
  const filter = (entry: string): boolean => {
    const relative = path.relative(root, entry);
    if (!relative) return true;
    const normalized = relative.replace(/\\/g, '/');
    const parts = normalized.split('/');
    if (parts.some(part => EXECUTION_EXCLUDED.has(part)) || isSensitivePath(normalized)) return false;
    try { return !fsSync.lstatSync(entry).isSymbolicLink(); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  };
  await fs.cp(root, destination, { recursive: true, filter });
}

export async function collectWorkspace(root: string, maxFiles: number, maxChars: number, maxTotalChars = 100000): Promise<WorkspaceFile[]> {
  const found: WorkspaceFile[] = [];
  let totalChars = 0;
  async function walk(dir: string): Promise<void> {
    if (found.length >= maxFiles || totalChars >= maxTotalChars) return;
    let entries; try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (found.length >= maxFiles || totalChars >= maxTotalChars) break;
      if (entry.name.startsWith('.') || EXCLUDED.has(entry.name)) continue;
      const full = path.join(dir, entry.name); const rel = path.relative(root, full).replace(/\\/g, '/');
      if (isSensitivePath(rel)) continue;
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && TEXT_EXT.has(path.extname(entry.name).toLowerCase())) {
        try { const stat = await fs.stat(full); if (stat.size > maxChars * 3) continue;
          const content = await fs.readFile(full, 'utf8');
          if (content.includes('\0') || /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content)) continue;
          const clipped = content.slice(0, Math.min(maxChars, maxTotalChars - totalChars));
          found.push({ relativePath: rel, content: redactSensitiveText(clipped) });
          totalChars += clipped.length;
        } catch { /* arquivo inacessível: ignorar */ }
      }
    }
  }
  await walk(root); return found;
}
export function diagnosticsText(items: readonly vscode.Diagnostic[]): string {
  return items.map(d => `${d.severity === 0 ? 'ERRO' : d.severity === 1 ? 'AVISO' : 'INFO'} linha ${d.range.start.line + 1}: ${d.message} [${d.source || 'diagnóstico'} ${d.code || ''}]`).join('\n');
}

export async function preparePatchTarget(root: string, relativePath: string, operation: 'create' | 'update'): Promise<{ ok: true; target: string } | { ok: false; detail: string }> {
  if (!isSafeWorkspacePath(root, relativePath, path)) return { ok: false, detail: `Caminho recusado: ${relativePath}` };
  const target = path.resolve(root, relativePath);
  const parentParts = path.relative(root, path.dirname(target)).split(path.sep).filter(Boolean);
  let cursor = root;
  for (const part of parentParts) {
    cursor = path.join(cursor, part);
    try {
      const stat = await fs.lstat(cursor);
      if (stat.isSymbolicLink()) return { ok: false, detail: `Link simbólico recusado: ${relativePath}` };
      if (!stat.isDirectory()) return { ok: false, detail: `O caminho ${relativePath} passa por um arquivo.` };
    } catch {
      await fs.mkdir(cursor);
    }
  }
  try {
    const stat = await fs.lstat(target);
    if (stat.isSymbolicLink()) return { ok: false, detail: `Link simbólico recusado: ${relativePath}` };
    if (operation === 'create') return { ok: false, detail: `O arquivo ${relativePath} já existe.` };
    if (!stat.isFile()) return { ok: false, detail: `O arquivo ${relativePath} não existe para atualização.` };
  } catch {
    if (operation === 'update') return { ok: false, detail: `O arquivo ${relativePath} não existe para atualização.` };
  }
  try {
    const rootReal = await fs.realpath(root);
    const probeReal = await fs.realpath(operation === 'create' ? path.dirname(target) : target);
    const rel = path.relative(rootReal, probeReal);
    if (rel !== '' && (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel))) {
      return { ok: false, detail: `Link simbólico ou destino fora do workspace: ${relativePath}` };
    }
  } catch {
    return { ok: false, detail: `Link simbólico ou destino fora do workspace: ${relativePath}` };
  }
  return { ok: true, target };
}

export function redactSensitiveText(text: string): string {
  return text
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd|secret)\s*[:=]\s*)["']?[^"'\s,;]+["']?/gi, '$1[REDACTED]')
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g, '[REDACTED_TOKEN]');
}
