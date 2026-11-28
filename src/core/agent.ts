export interface AgentStep {
  title: string;
  objective: string;
  files: string[];
  verification: string;
}
export interface AgentPlan {
  goal: string;
  steps: AgentStep[];
}
export function parseAgentPlan(raw: string): AgentPlan | undefined {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const start = (fenced || raw).indexOf('{');
  const end = (fenced || raw).lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    const value = JSON.parse((fenced || raw).slice(start, end + 1)) as Partial<AgentPlan>;
    if (typeof value.goal !== 'string' || !Array.isArray(value.steps) || value.steps.length < 1 || value.steps.length > 8) return undefined;
    const steps = value.steps.map((s): AgentStep | undefined => {
      if (!s || typeof s.title !== 'string' || typeof s.objective !== 'string') return undefined;
      return {
        title: s.title.slice(0, 160),
        objective: s.objective.slice(0, 1200),
        files: Array.isArray(s.files) ? s.files.filter((x): x is string => typeof x === 'string').slice(0, 12) : [],
        verification: typeof s.verification === 'string' ? s.verification.slice(0, 600) : 'Executar testes relevantes e revisar o diff.'
      };
    });
    if (steps.some(s => !s)) return undefined;
    return { goal: value.goal.slice(0, 1000), steps: steps as AgentStep[] };
  } catch { return undefined; }
}
export function extractAgentFile(answer: string): { path: string; content: string } | undefined {
  const pathMatch = answer.match(/ATLAS_FILE:\s*([^\r\n]+)/i);
  const start = answer.indexOf('===ATLAS_PATCH_START===');
  const end = answer.indexOf('===ATLAS_PATCH_END===', start + 1);
  if (!pathMatch || start < 0 || end < 0) return undefined;
  const filePath = pathMatch[1].trim().replace(/^["']|["']$/g, '');
  const content = answer.slice(start + '===ATLAS_PATCH_START==='.length, end).replace(/^\r?\n/, '').replace(/\r?\n$/, '');
  if (!filePath || !content.trim() || /(?:TODO: conteúdo omitido|restante do arquivo|\.\.\.)/i.test(content)) return undefined;
  return { path: filePath, content };
}
export function extractAgentCommand(answer: string): string | undefined {
  const match = answer.match(/ATLAS_TEST_COMMAND:\s*([^\r\n]+)/i);
  const command = match?.[1]?.trim();
  if (!command || command.length > 300 || /[\r\n]/.test(command)) return undefined;
  return command;
}
export function isSafeWorkspacePath(root: string, relative: string, pathApi: { resolve: (...parts: string[]) => string; relative: (from: string, to: string) => string; isAbsolute: (p: string) => boolean }): boolean {
  if (!relative || pathApi.isAbsolute(relative)) return false;
  if (relative.split(/[\\/]+/).some(part => part === '..')) return false;
  const resolved = pathApi.resolve(root, relative);
  const rel = pathApi.relative(root, resolved);
  if (!rel || pathApi.isAbsolute(rel)) return false;
  const parts = rel.split(/[\\/]+/).filter(Boolean);
  return parts.length > 0 && parts.every(part => part !== '..');
}


export interface AgentFileChange { path: string; content: string; operation: 'create' | 'update'; }
export function extractAgentChanges(answer: string): AgentFileChange[] | undefined {
  const start = answer.indexOf('===ATLAS_MULTI_PATCH_START===');
  const end = answer.indexOf('===ATLAS_MULTI_PATCH_END===', start + 1);
  if (start < 0 || end < 0) return undefined;
  const raw = answer.slice(start + '===ATLAS_MULTI_PATCH_START==='.length, end).trim();
  try {
    const parsed = JSON.parse(raw) as { files?: unknown };
    if (!Array.isArray(parsed.files) || parsed.files.length < 1 || parsed.files.length > 12) return undefined;
    const seen = new Set<string>();
    const changes: AgentFileChange[] = [];
    for (const item of parsed.files) {
      if (!item || typeof item !== 'object') return undefined;
      const row = item as Record<string, unknown>;
      if (typeof row.path !== 'string' || typeof row.content !== 'string') return undefined;
      const operation = row.operation === 'create' ? 'create' : row.operation === 'update' ? 'update' : undefined;
      const normalized = row.path.replace(/\\/g, '/').replace(/^\.\//, '');
      if (!operation || !normalized || normalized.length > 240 || seen.has(normalized.toLowerCase())) return undefined;
      if (!row.content.trim() || /(?:TODO: conteúdo omitido|restante do arquivo|PLACEHOLDER_CONTENT|\.\.\.)/i.test(row.content)) return undefined;
      seen.add(normalized.toLowerCase());
      changes.push({ path: normalized, content: row.content, operation });
    }
    return changes;
  } catch { return undefined; }
}

export interface AgentCheckpoint {
  id: string; goal: string; plan: AgentPlan; nextStep: number;
  status: 'paused' | 'running' | 'completed' | 'stopped';
  createdAt: string; updatedAt: string; log: string[];
}

export function scoreMemory(query: string, fields: string[]): number {
  const terms = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(x => x.length > 2);
  if (!terms.length) return 0;
  const haystack = fields.join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ' ');
  return terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0) / terms.length;
}
