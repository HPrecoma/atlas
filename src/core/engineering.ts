import * as crypto from 'node:crypto';

export type EngineeringOutcome = 'success' | 'failure' | 'unknown';
export interface EngineeringEvent {
  id: string; at: string; kind: 'task' | 'test' | 'model' | 'strategy' | 'skill-review' | 'architecture';
  competence: string; taskType: string; model?: string; strategy?: string;
  outcome: EngineeringOutcome; durationMs?: number; errorSignature?: string;
  evidence: string; relatedSkill?: string;
}
export interface CompetenceMetric {
  competence: string; attempts: number; successes: number; failures: number; unknown: number;
  successRate: number | null; recurringErrors: { signature: string; count: number }[];
}
export function summarizeEngineering(events: EngineeringEvent[]): CompetenceMetric[] {
  const groups = new Map<string, EngineeringEvent[]>();
  for (const event of events.filter(x => x.kind === 'task' || x.kind === 'test')) {
    const key = normalizeCompetence(event.competence || event.taskType || 'geral');
    groups.set(key, [...(groups.get(key) || []), event]);
  }
  return [...groups.entries()].map(([competence, rows]) => {
    const successes = rows.filter(x => x.outcome === 'success').length;
    const failures = rows.filter(x => x.outcome === 'failure').length;
    const known = successes + failures;
    const errors = new Map<string, number>();
    for (const row of rows) if (row.outcome === 'failure' && row.errorSignature) errors.set(row.errorSignature, (errors.get(row.errorSignature) || 0) + 1);
    return { competence, attempts: rows.length, successes, failures, unknown: rows.length - known,
      successRate: known ? successes / known : null,
      recurringErrors: [...errors.entries()].map(([signature, count]) => ({ signature, count })).sort((a,b) => b.count-a.count) };
  }).sort((a,b) => (a.successRate ?? -1) - (b.successRate ?? -1) || b.failures-a.failures);
}
export function recommendWeakCompetences(metrics: CompetenceMetric[], minAttempts = 3): CompetenceMetric[] {
  return metrics.filter(x => x.attempts >= minAttempts && x.successRate !== null && x.successRate < 0.75)
    .sort((a,b) => (a.successRate ?? 1) - (b.successRate ?? 1));
}
export function recommendModels(events: EngineeringEvent[], taskType: string): { model: string; attempts: number; successRate: number; confidenceAdjustedScore: number }[] {
  const rows = events.filter(x => (x.kind === 'model' || x.kind === 'test') && x.model && normalizeCompetence(x.taskType) === normalizeCompetence(taskType) && x.outcome !== 'unknown');
  const groups = new Map<string, EngineeringEvent[]>();
  for (const row of rows) groups.set(row.model!, [...(groups.get(row.model!) || []), row]);
  return [...groups.entries()].map(([model, values]) => ({ model, attempts: values.length,
    successRate: values.filter(x => x.outcome === 'success').length / values.length,
    confidenceAdjustedScore: wilsonLowerBound(values.filter(x => x.outcome === 'success').length, values.length) }))
    .filter(x => x.attempts >= 3).sort((a,b) => b.confidenceAdjustedScore-a.confidenceAdjustedScore || b.successRate-a.successRate || b.attempts-a.attempts);
}
export function wilsonLowerBound(successes: number, attempts: number, z = 1.96): number {
  if (attempts <= 0) return 0;
  const p = successes / attempts, z2 = z * z;
  return (p + z2 / (2 * attempts) - z * Math.sqrt((p * (1-p) + z2 / (4 * attempts)) / attempts)) / (1 + z2 / attempts);
}
export function skillFingerprint(content: string): string { return crypto.createHash('sha256').update(content).digest('hex'); }
export function isSkillStale(reviewedAt: string, modifiedAt: string, maxAgeDays = 180): boolean {
  const reviewed = Date.parse(reviewedAt), modified = Date.parse(modifiedAt);
  if (!Number.isFinite(reviewed) || !Number.isFinite(modified)) return true;
  return modified > reviewed || Date.now() - reviewed > maxAgeDays * 86400000;
}
export function normalizeCompetence(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0,80) || 'geral';
}
export function engineeringReport(events: EngineeringEvent[]): string {
  const metrics = summarizeEngineering(events);
  const weak = recommendWeakCompetences(metrics);
  const lines = ['# Relatório de engenharia do Atlas', '', `Eventos registrados: ${events.length}`, ''];
  if (!metrics.length) lines.push('Ainda não existem resultados suficientes. Execute tarefas e registre resultados de testes para formar uma linha de base.');
  for (const m of metrics) lines.push(`## ${m.competence}`, `- Tentativas: ${m.attempts}`, `- Sucessos: ${m.successes}`, `- Falhas: ${m.failures}`, `- Sem resultado comprovado: ${m.unknown}`, `- Taxa de sucesso: ${m.successRate === null ? 'indeterminada' : `${(m.successRate*100).toFixed(1)}%`}`, `- Erros reincidentes: ${m.recurringErrors.map(x => `${x.signature} (${x.count})`).join('; ') || 'nenhum registrado'}`, '');
  lines.push('## Competências que merecem reforço', ...(weak.length ? weak.map(x => `- ${x.competence}: ${(x.successRate!*100).toFixed(1)}% em ${x.attempts} tentativas`) : ['Nenhuma competência atingiu o critério mínimo (3 tentativas e sucesso abaixo de 75%).']), '', '## Limites', '- Resultados desconhecidos não entram no cálculo da taxa de sucesso.', '- Correlação histórica não prova que um modelo ou estratégia causou o resultado.', '- Métricas dependem de eventos registrados; tarefas sem testes ou confirmação permanecem inconclusivas.');
  return lines.join('\n');
}

export interface SafeTestCommand { id: string; label: string; executable: string; args: string[]; taskType: string; }
/** Detecta apenas executores convencionais de testes; nunca aceita comandos vindos do modelo. */
export async function detectTestCommands(root: string): Promise<SafeTestCommand[]> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const found: SafeTestCommand[] = [];
  const exists = async (name: string): Promise<boolean> => { try { await fs.access(path.join(root, name)); return true; } catch { return false; } };
  const hasExtension = async (ext: string): Promise<boolean> => { try { return (await fs.readdir(root)).some(name => name.toLowerCase().endsWith(ext)); } catch { return false; } };
  if (await exists('package.json')) {
    try {
      const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')) as { scripts?: Record<string,string> };
      if (pkg.scripts?.test && !/^\s*(echo\s+.*(no test|error)|exit\s+1)\s*$/i.test(pkg.scripts.test)) {
        const manager = await exists('pnpm-lock.yaml') ? 'pnpm' : await exists('yarn.lock') ? 'yarn' : await exists('bun.lockb') || await exists('bun.lock') ? 'bun' : 'npm';
        found.push({ id: `js-${manager}`, label: `${manager} test (script package.json)`, executable: manager, args: ['test'], taskType: 'testes-javascript' });
      }
    } catch { /* package inválido não gera executor */ }
  }
  if (await exists('pyproject.toml') || await exists('pytest.ini') || await exists('tox.ini') || await exists('setup.cfg'))
    found.push({ id:'python-pytest', label:'Python: pytest', executable: process.platform === 'win32' ? 'python' : 'python3', args:['-m','pytest'], taskType:'testes-python' });
  if (await exists('Cargo.toml')) found.push({ id:'rust-cargo', label:'Rust: cargo test', executable:'cargo', args:['test'], taskType:'testes-rust' });
  if (await exists('go.mod')) found.push({ id:'go-test', label:'Go: go test ./...', executable:'go', args:['test','./...'], taskType:'testes-go' });
  if (await hasExtension('.sln') || await hasExtension('.slnx') || await hasExtension('.csproj')) found.push({ id:'dotnet-test', label:'.NET: dotnet test', executable:'dotnet', args:['test'], taskType:'testes-dotnet' });
  if (await exists('pom.xml')) found.push({ id:'maven-test', label:'Java: Maven test', executable: process.platform === 'win32' ? 'mvn.cmd' : 'mvn', args:['test'], taskType:'testes-java' });
  if (await exists('gradlew') || await exists('gradlew.bat')) found.push({ id:'gradle-test', label:'Java/Kotlin: Gradle test', executable: process.platform === 'win32' ? 'gradlew.bat' : './gradlew', args:['test'], taskType:'testes-jvm' });
  return found;
}
