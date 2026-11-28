import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { LearningRecord } from './types';
import { AgentCheckpoint, scoreMemory } from './agent';
import { EngineeringEvent } from './engineering';
import { parseRuntimeTask, RuntimeTask } from './runtime';
import { SecurityAuditEvent } from './security';
import { redactSensitiveText } from './workspace';
import { KnowledgeEntry, KnowledgeQuery, KnowledgeSearchHit, parseKnowledgeEntry, queryKnowledge } from './knowledge';
import { ExperimentReport, parseExperimentReport } from './experiment';

export class AtlasStore {
  readonly root: string;
  constructor(workspaceRoot: string) { this.root = path.join(workspaceRoot, '.atlas'); }
  async initialize(): Promise<void> {
    await fs.mkdir(path.join(this.root, 'skills'), { recursive: true });
    await fs.mkdir(path.join(this.root, 'sessions'), { recursive: true });
    await fs.mkdir(path.join(this.root, 'competency-tests'), { recursive: true });
    await fs.mkdir(path.join(this.root, 'proposals'), { recursive: true });
    await fs.mkdir(path.join(this.root, 'runtime'), { recursive: true });
    await fs.mkdir(path.join(this.root, 'knowledge', 'entries'), { recursive: true });
    await fs.mkdir(path.join(this.root, 'knowledge', 'experiments'), { recursive: true });
    const p = path.join(this.root, 'LEIA-ME.md');
    try { await fs.access(p); } catch { await fs.writeFile(p, '# Memória local do Atlas\n\nDados armazenados neste workspace. Revise antes de compartilhar o repositório.\n', 'utf8'); }
  }
  async add(record: LearningRecord): Promise<void> {
    await this.initialize();
    const safeRecord: LearningRecord = {
      ...record,
      topic: redactSensitiveText(record.topic),
      context: redactSensitiveText(record.context),
      lesson: redactSensitiveText(record.lesson),
      evidence: redactSensitiveText(record.evidence),
      outcome: record.outcome ? redactSensitiveText(record.outcome) : undefined
    };
    await fs.appendFile(path.join(this.root, 'learning.jsonl'), JSON.stringify(safeRecord) + '\n', 'utf8');
  }
  async list(): Promise<LearningRecord[]> {
    try {
      const raw = await fs.readFile(path.join(this.root, 'learning.jsonl'), 'utf8');
      return raw.split(/\r?\n/).filter(Boolean).flatMap(line => { try { return [JSON.parse(line) as LearningRecord]; } catch { return []; } });
    } catch { return []; }
  }
  async updateStatus(id: string, status: LearningRecord['status'], outcome?: string): Promise<boolean> {
    const rows = await this.list(); const index = rows.findIndex(x => x.id === id); if (index < 0) return false;
    rows[index] = { ...rows[index], status, outcome: outcome ? redactSensitiveText(outcome) : undefined };
    const temp = path.join(this.root, 'learning.jsonl.tmp');
    await fs.writeFile(temp, rows.map(x => JSON.stringify(x)).join('\n') + (rows.length ? '\n' : ''), 'utf8');
    await fs.rename(temp, path.join(this.root, 'learning.jsonl')); return true;
  }
  async search(query: string, limit = 12): Promise<LearningRecord[]> {
    const rows = await this.list();
    return rows.map(record => ({ record, score: scoreMemory(query, [record.topic, record.context, record.lesson, record.evidence, ...record.tags]) }))
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score || b.record.createdAt.localeCompare(a.record.createdAt))
      .slice(0, limit).map(x => x.record);
  }
  async saveCheckpoint(checkpoint: AgentCheckpoint): Promise<void> {
    await this.initialize();
    const file = path.join(this.root, 'sessions', `${checkpoint.id}.json`);
    const temp = `${file}.tmp`;
    await fs.writeFile(temp, JSON.stringify(checkpoint, null, 2), 'utf8');
    await fs.rename(temp, file);
  }
  async listCheckpoints(): Promise<AgentCheckpoint[]> {
    const dir = path.join(this.root, 'sessions');
    try { const names = await fs.readdir(dir); const rows: AgentCheckpoint[] = [];
      for (const name of names.filter(x => x.endsWith('.json'))) { try { rows.push(JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')) as AgentCheckpoint); } catch { /* checkpoint corrompido é ignorado */ } }
      return rows.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch { return []; }
  }

  async addEngineeringEvent(event: EngineeringEvent): Promise<void> {
    await this.initialize();
    await fs.appendFile(path.join(this.root, 'engineering.jsonl'), JSON.stringify(event) + '\n', 'utf8');
  }
  async listEngineeringEvents(): Promise<EngineeringEvent[]> {
    try { const raw = await fs.readFile(path.join(this.root, 'engineering.jsonl'), 'utf8');
      return raw.split(/\r?\n/).filter(Boolean).flatMap(line => { try { return [JSON.parse(line) as EngineeringEvent]; } catch { return []; } });
    } catch { return []; }
  }
  async addSecurityEvent(event: SecurityAuditEvent): Promise<void> {
    await this.initialize();
    const safeEvent = {
      ...event,
      target: redactSensitiveText(event.target).slice(0, 500),
      detail: redactSensitiveText(event.detail).slice(0, 1000)
    };
    await fs.appendFile(path.join(this.root, 'security.jsonl'), JSON.stringify(safeEvent) + '\n', 'utf8');
  }
  async listSecurityEvents(): Promise<SecurityAuditEvent[]> {
    try {
      const raw = await fs.readFile(path.join(this.root, 'security.jsonl'), 'utf8');
      return raw.split(/\r?\n/).filter(Boolean).flatMap(line => {
        try {
          const value = JSON.parse(line) as Partial<SecurityAuditEvent>;
          if (typeof value.id !== 'string' || typeof value.at !== 'string' || typeof value.target !== 'string' || typeof value.detail !== 'string') return [];
          if (value.action !== 'apply-patch' && value.action !== 'execute-test' && value.action !== 'promote-memory') return [];
          if (value.decision !== 'approved' && value.decision !== 'denied' && value.decision !== 'blocked' && value.decision !== 'completed' && value.decision !== 'failed') return [];
          return [{ id: value.id, at: value.at, action: value.action, decision: value.decision, target: value.target, detail: value.detail }];
        } catch { return []; }
      });
    } catch { return []; }
  }
  async saveCompetencyTest(name: string, content: string): Promise<string> {
    await this.initialize(); const safe = name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0,60) || 'competencia';
    const file = path.join(this.root, 'competency-tests', `${safe}-${Date.now()}.md`); await fs.writeFile(file, content, 'utf8'); return file;
  }
  async saveRuntimeTask(task: RuntimeTask): Promise<void> {
    await this.initialize();
    const file = path.join(this.root, 'runtime', `${task.id}.json`);
    const temp = `${file}.tmp`;
    await fs.writeFile(temp, JSON.stringify(task, null, 2), 'utf8');
    await fs.rename(temp, file);
  }
  async listRuntimeTasks(): Promise<RuntimeTask[]> {
    const dir = path.join(this.root, 'runtime');
    try {
      const names = await fs.readdir(dir);
      const rows: RuntimeTask[] = [];
      for (const name of names.filter(item => item.endsWith('.json'))) {
        try {
          const parsed = parseRuntimeTask(JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')));
          if (parsed) rows.push(parsed);
        } catch { /* tarefa corrompida é ignorada */ }
      }
      return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch { return []; }
  }
  async saveArchitectureProposal(name: string, content: string): Promise<string> {
    await this.initialize(); const safe = name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0,60) || 'proposta';
    const file = path.join(this.root, 'proposals', `${safe}-${Date.now()}.md`); await fs.writeFile(file, content, 'utf8'); return file;
  }

  async saveImportedSkill(slug: string, sourceName: string, content: string): Promise<string> {
    await this.initialize();
    const safe = slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'skill-importada';
    const target = path.join(this.root, 'skills', 'library', safe);
    await fs.mkdir(target, { recursive: true });
    const file = path.join(target, 'SOURCE.md');
    await fs.writeFile(file, `<!-- Origem: ${sourceName.replace(/[<>\r\n]/g, '')} -->\n${content}`, 'utf8');
    return file;
  }
  async saveSkillReview(slug: string, content: string): Promise<string> {
    const dir = path.join(this.root, 'skill-reviews');
    await fs.mkdir(dir, { recursive: true });
    const safe = slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'skill';
    const file = path.join(dir, `${safe}-${Date.now()}.md`);
    await fs.writeFile(file, content, 'utf8');
    return file;
  }

  async saveSkill(slug: string, content: string): Promise<string> {
    await this.initialize(); const safe = slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'nova-skill';
    const target = path.join(this.root, 'skills', safe);
    await fs.mkdir(target, { recursive: true });
    const existing = (await fs.readdir(target)).filter(x => /^SKILL-v\d+\.md$/.test(x));
    const version = existing.reduce((max, name) => Math.max(max, Number(name.match(/v(\d+)/)?.[1] || 0)), 0) + 1;
    const file = path.join(target, `SKILL-v${version}.md`);
    await fs.writeFile(file, content, 'utf8');
    await fs.writeFile(path.join(target, 'LATEST.txt'), `SKILL-v${version}.md\n`, 'utf8');
    return file;
  }

  async saveKnowledgeEntry(entry: KnowledgeEntry): Promise<void> {
    await this.initialize();
    const safeId = entry.id.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 100) || `k-${Date.now()}`;
    const safeEntry: KnowledgeEntry = {
      ...entry,
      id: safeId,
      title: redactSensitiveText(entry.title),
      summary: redactSensitiveText(entry.summary),
      errorSignature: entry.errorSignature ? redactSensitiveText(entry.errorSignature) : undefined,
      worksWhen: entry.worksWhen.map(item => redactSensitiveText(item)),
      failsWhen: entry.failsWhen.map(item => redactSensitiveText(item)),
      source: {
        ...entry.source,
        reference: redactSensitiveText(entry.source.reference),
        excerpt: entry.source.excerpt ? redactSensitiveText(entry.source.excerpt) : undefined
      },
      evidences: entry.evidences.map(ev => ({
        ...ev,
        summary: redactSensitiveText(ev.summary)
      }))
    };
    const file = path.join(this.root, 'knowledge', 'entries', `${safeId}.json`);
    const temp = `${file}.tmp`;
    await fs.writeFile(temp, JSON.stringify(safeEntry, null, 2), 'utf8');
    await fs.rename(temp, file);
  }

  async getKnowledgeEntry(id: string): Promise<KnowledgeEntry | undefined> {
    const safeId = id.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 100);
    if (!safeId) return undefined;
    try {
      const raw = await fs.readFile(path.join(this.root, 'knowledge', 'entries', `${safeId}.json`), 'utf8');
      return parseKnowledgeEntry(JSON.parse(raw));
    } catch {
      return undefined;
    }
  }

  async listKnowledgeEntries(): Promise<KnowledgeEntry[]> {
    const dir = path.join(this.root, 'knowledge', 'entries');
    try {
      const names = await fs.readdir(dir);
      const rows: KnowledgeEntry[] = [];
      for (const name of names.filter(item => item.endsWith('.json'))) {
        try {
          const parsed = parseKnowledgeEntry(JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')));
          if (parsed) rows.push(parsed);
        } catch { /* registro corrompido é ignorado */ }
      }
      return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
    }
  }

  async searchKnowledge(query: KnowledgeQuery): Promise<KnowledgeSearchHit[]> {
    const entries = await this.listKnowledgeEntries();
    return queryKnowledge(entries, query);
  }

  async saveExperimentReport(report: ExperimentReport): Promise<void> {
    await this.initialize();
    const safeId = report.id.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 100) || `exp-${Date.now()}`;
    const safeReport: ExperimentReport = {
      ...report,
      id: safeId,
      title: redactSensitiveText(report.title),
      summary: redactSensitiveText(report.summary),
      baseline: {
        ...report.baseline,
        outputs: report.baseline.outputs.map(out => redactSensitiveText(out).slice(0, 1000))
      },
      candidate: {
        ...report.candidate,
        outputs: report.candidate.outputs.map(out => redactSensitiveText(out).slice(0, 1000))
      }
    };
    const file = path.join(this.root, 'knowledge', 'experiments', `${safeId}.json`);
    const temp = `${file}.tmp`;
    await fs.writeFile(temp, JSON.stringify(safeReport, null, 2), 'utf8');
    await fs.rename(temp, file);
  }

  async listExperimentReports(): Promise<ExperimentReport[]> {
    const dir = path.join(this.root, 'knowledge', 'experiments');
    try {
      const names = await fs.readdir(dir);
      const rows: ExperimentReport[] = [];
      for (const name of names.filter(item => item.endsWith('.json'))) {
        try {
          const parsed = parseExperimentReport(JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')));
          if (parsed) rows.push(parsed);
        } catch { /* relatório corrompido é ignorado */ }
      }
      return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch {
      return [];
    }
  }
}
