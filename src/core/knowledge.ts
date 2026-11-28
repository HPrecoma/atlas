import { formatUntrustedInput } from './security';

export type KnowledgeLevel = 'adquirido' | 'experimentado' | 'comprovado';
export type KnowledgeKind = 'error-solution' | 'pattern' | 'dependency' | 'architecture' | 'technique';
export type KnowledgeSourceType = 'documentation' | 'skill' | 'mentor' | 'runtime' | 'diagnostic';

export interface KnowledgeSource {
  type: KnowledgeSourceType;
  reference: string;
  excerpt?: string;
}

export interface ExperimentMetrics {
  runs: number;
  passedRuns: number;
  avgDurationMs: number;
  medianDurationMs: number;
  peakMemoryBytes: number;
  speedupRatio?: number;
}

export interface KnowledgeEvidence {
  id: string;
  at: string;
  kind: 'application' | 'experiment' | 'test';
  summary: string;
  reproducible: boolean;
  experimentId?: string;
  metrics?: ExperimentMetrics;
}

export interface KnowledgeEntry {
  id: string;
  title: string;
  kind: KnowledgeKind;
  level: KnowledgeLevel;
  language: string;
  library?: string;
  architecture?: string;
  errorSignature?: string;
  summary: string;
  worksWhen: string[];
  failsWhen: string[];
  source: KnowledgeSource;
  evidences: KnowledgeEvidence[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateKnowledgeInput {
  id: string;
  title: string;
  kind: KnowledgeKind;
  language: string;
  library?: string;
  architecture?: string;
  errorSignature?: string;
  summary: string;
  worksWhen?: string[];
  failsWhen?: string[];
  source: KnowledgeSource;
  tags?: string[];
  at: string;
}

export interface KnowledgeQuery {
  text?: string;
  language?: string;
  library?: string;
  architecture?: string;
  errorSignature?: string;
  kind?: KnowledgeKind;
  level?: KnowledgeLevel;
  limit?: number;
}

export interface KnowledgeSearchHit {
  entry: KnowledgeEntry;
  score: number;
  matchedFields: string[];
}

export interface KnowledgeAuditSummary {
  total: number;
  byLevel: Record<KnowledgeLevel, number>;
  byKind: Record<KnowledgeKind, number>;
  unverifiedCandidates: KnowledgeEntry[];
  withFailureBoundaries: number;
}

const LEVEL_WEIGHT: Record<KnowledgeLevel, number> = {
  comprovado: 30,
  experimentado: 15,
  adquirido: 5
};

function cleanList(items: string[] | undefined, maxItems = 12, maxLen = 240): string[] {
  if (!items?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim().slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function createKnowledgeEntry(input: CreateKnowledgeInput): KnowledgeEntry {
  const reference = input.source.reference.trim();
  if (!reference) {
    throw new Error('Conhecimento adquirido exige citação explícita da fonte.');
  }
  const title = input.title.trim().slice(0, 180);
  const summary = input.summary.trim().slice(0, 2000);
  if (!title || !summary) {
    throw new Error('Título e resumo do conhecimento são obrigatórios.');
  }
  return {
    id: input.id.trim().slice(0, 100),
    title,
    kind: input.kind,
    level: 'adquirido',
    language: (input.language.trim() || 'general').toLowerCase().slice(0, 40),
    library: input.library?.trim().toLowerCase().slice(0, 80) || undefined,
    architecture: input.architecture?.trim().toLowerCase().slice(0, 80) || undefined,
    errorSignature: input.errorSignature?.trim().slice(0, 180) || undefined,
    summary,
    worksWhen: cleanList(input.worksWhen),
    failsWhen: cleanList(input.failsWhen),
    source: {
      type: input.source.type,
      reference: reference.slice(0, 300),
      excerpt: input.source.excerpt?.trim().slice(0, 500) || undefined
    },
    evidences: [],
    tags: cleanList(input.tags, 16, 40).map(tag => tag.toLowerCase()),
    createdAt: input.at,
    updatedAt: input.at
  };
}

export function markKnowledgeExperimented(
  entry: KnowledgeEntry,
  evidence: KnowledgeEvidence,
  at: string
): KnowledgeEntry {
  const nextLevel: KnowledgeLevel = entry.level === 'comprovado' ? 'comprovado' : 'experimentado';
  return {
    ...entry,
    level: nextLevel,
    evidences: [...entry.evidences, evidence],
    updatedAt: at
  };
}

export function canPromoteToComprovado(evidence: KnowledgeEvidence): { ok: true } | { ok: false; reason: string } {
  if (evidence.kind === 'application') {
    return { ok: false, reason: 'Aplicação isolada sem teste ou experimento reproduzível promove apenas até "experimentado".' };
  }
  if (!evidence.reproducible) {
    return { ok: false, reason: 'A evidência precisa ser reproduzível para promover o conhecimento para "comprovado".' };
  }
  if (!evidence.summary.trim()) {
    return { ok: false, reason: 'A evidência de comprovação precisa descrever o resultado observado.' };
  }
  if (evidence.metrics) {
    if (evidence.metrics.runs < 2) {
      return { ok: false, reason: 'Experimentos comparativos exigem pelo menos 2 execuções para comprovação.' };
    }
    if (evidence.metrics.passedRuns < evidence.metrics.runs) {
      return { ok: false, reason: 'Todas as execuções do experimento precisam passar antes de promover para "comprovado".' };
    }
  }
  return { ok: true };
}

export function promoteKnowledge(
  entry: KnowledgeEntry,
  evidence: KnowledgeEvidence,
  at: string
): { ok: true; entry: KnowledgeEntry } | { ok: false; reason: string } {
  const check = canPromoteToComprovado(evidence);
  if (!check.ok) return check;
  return {
    ok: true,
    entry: {
      ...entry,
      level: 'comprovado',
      evidences: [...entry.evidences, evidence],
      updatedAt: at
    }
  };
}

export function recordKnowledgeBoundaryFailure(
  entry: KnowledgeEntry,
  failureCondition: string,
  evidence: KnowledgeEvidence,
  at: string
): KnowledgeEntry {
  return {
    ...entry,
    failsWhen: cleanList([...entry.failsWhen, failureCondition]),
    evidences: [...entry.evidences, evidence],
    updatedAt: at
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_.:/-]+/i)
    .filter(token => token.length >= 2);
}

export function queryKnowledge(entries: KnowledgeEntry[], query: KnowledgeQuery): KnowledgeSearchHit[] {
  const limit = Math.max(1, Math.min(50, query.limit ?? 12));
  const qLang = query.language?.trim().toLowerCase();
  const qLib = query.library?.trim().toLowerCase();
  const qArch = query.architecture?.trim().toLowerCase();
  const qSig = query.errorSignature?.trim().toLowerCase();
  const textTokens = tokenize(query.text || '');

  const hits: KnowledgeSearchHit[] = [];
  for (const entry of entries) {
    if (query.kind && entry.kind !== query.kind) continue;
    if (query.level && entry.level !== query.level) continue;

    let fieldScore = 0;
    const matchedFields: string[] = [];

    if (qLang) {
      if (entry.language.toLowerCase() === qLang) {
        fieldScore += 18;
        matchedFields.push('language');
      } else if (entry.language !== 'general') {
        continue;
      }
    }
    if (qLib) {
      if (entry.library?.toLowerCase() === qLib) {
        fieldScore += 18;
        matchedFields.push('library');
      } else if (entry.library) {
        continue;
      }
    }
    if (qArch) {
      if (entry.architecture?.toLowerCase() === qArch) {
        fieldScore += 14;
        matchedFields.push('architecture');
      }
    }
    if (qSig) {
      const entrySig = entry.errorSignature?.toLowerCase() || '';
      if (entrySig && (entrySig.includes(qSig) || qSig.includes(entrySig))) {
        fieldScore += 28;
        matchedFields.push('errorSignature');
      }
    }

    let textScore = 0;
    if (textTokens.length) {
      const haystack = [
        entry.title,
        entry.summary,
        entry.language,
        entry.library || '',
        entry.architecture || '',
        entry.errorSignature || '',
        ...entry.worksWhen,
        ...entry.failsWhen,
        ...entry.tags
      ].join(' ').toLowerCase();
      for (const token of textTokens) {
        if (haystack.includes(token)) textScore += 4;
      }
      if (textScore > 0) matchedFields.push('text');
    }

    const hasStructuredFilter = Boolean(qLang || qLib || qArch || qSig || query.kind || query.level);
    if (textTokens.length && textScore === 0 && fieldScore === 0) continue;
    if (!textTokens.length && !hasStructuredFilter) {
      fieldScore = 1;
    }

    const totalScore = fieldScore + textScore + LEVEL_WEIGHT[entry.level];
    if (totalScore > 0) {
      hits.push({ entry, score: totalScore, matchedFields });
    }
  }

  return hits
    .sort((a, b) => b.score - a.score || b.entry.updatedAt.localeCompare(a.entry.updatedAt))
    .slice(0, limit);
}

export function formatKnowledgeContext(hits: KnowledgeSearchHit[]): string {
  if (!hits.length) return 'Nenhum conhecimento estruturado relacionado encontrado.';
  const proven = hits.filter(hit => hit.entry.level === 'comprovado');
  const hypotheses = hits.filter(hit => hit.entry.level !== 'comprovado');

  const serialize = (hit: KnowledgeSearchHit, role: string) =>
    formatUntrustedInput(
      `knowledge:${hit.entry.level}:${hit.entry.id}`,
      JSON.stringify({
        role,
        title: hit.entry.title,
        kind: hit.entry.kind,
        level: hit.entry.level,
        language: hit.entry.language,
        library: hit.entry.library,
        errorSignature: hit.entry.errorSignature,
        summary: hit.entry.summary.slice(0, 600),
        worksWhen: hit.entry.worksWhen,
        failsWhen: hit.entry.failsWhen,
        source: hit.entry.source.reference
      })
    );

  const sections: string[] = [];
  if (proven.length) {
    sections.push(
      'CONHECIMENTOS COMPROVADOS (prioritários):\n' +
      proven.map(hit => serialize(hit, 'prioritario-comprovado')).join('\n')
    );
  }
  if (hypotheses.length) {
    sections.push(
      'CONHECIMENTOS ADQUIRIDOS / EXPERIMENTADOS (hipóteses a validar na cópia isolada):\n' +
      hypotheses.map(hit => serialize(hit, 'hipotese-a-validar')).join('\n')
    );
  }
  return sections.join('\n\n');
}

export function extractSkillKnowledge(
  skillName: string,
  markdown: string,
  at: string,
  language = 'general'
): KnowledgeEntry {
  const safeName = skillName.trim() || 'skill-sem-nome';
  const lines = markdown.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const firstHeading = lines.find(line => line.startsWith('# '))?.replace(/^#\s+/, '');
  const summaryLines = lines.filter(line => !line.startsWith('---') && !line.startsWith('#')).slice(0, 6);
  const summary = summaryLines.join(' ').slice(0, 1200) || `Procedimento extraído da skill ${safeName}.`;

  return createKnowledgeEntry({
    id: `skill-${safeName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)}-${Date.now().toString(36)}`,
    title: (firstHeading || safeName).slice(0, 140),
    kind: 'pattern',
    language,
    summary,
    worksWhen: ['Quando o contexto do projeto corresponder aos pré-requisitos da skill.'],
    failsWhen: ['Em versões incompatíveis ou sem validação na suíte do projeto.'],
    source: {
      type: 'skill',
      reference: `skill:${safeName}`,
      excerpt: summary.slice(0, 300)
    },
    tags: ['skill', language],
    at
  });
}

export function auditKnowledgeEntries(entries: KnowledgeEntry[]): KnowledgeAuditSummary {
  const byLevel: Record<KnowledgeLevel, number> = { adquirido: 0, experimentado: 0, comprovado: 0 };
  const byKind: Record<KnowledgeKind, number> = {
    'error-solution': 0,
    pattern: 0,
    dependency: 0,
    architecture: 0,
    technique: 0
  };
  let withFailureBoundaries = 0;
  const unverifiedCandidates: KnowledgeEntry[] = [];

  for (const entry of entries) {
    byLevel[entry.level] += 1;
    byKind[entry.kind] += 1;
    if (entry.failsWhen.length > 0) withFailureBoundaries += 1;
    if (entry.level !== 'comprovado') unverifiedCandidates.push(entry);
  }

  return {
    total: entries.length,
    byLevel,
    byKind,
    unverifiedCandidates,
    withFailureBoundaries
  };
}

export function parseKnowledgeEntry(raw: unknown): KnowledgeEntry | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<KnowledgeEntry>;
  if (typeof obj.id !== 'string' || typeof obj.title !== 'string' || typeof obj.summary !== 'string') return undefined;
  if (obj.level !== 'adquirido' && obj.level !== 'experimentado' && obj.level !== 'comprovado') return undefined;
  if (
    obj.kind !== 'error-solution' &&
    obj.kind !== 'pattern' &&
    obj.kind !== 'dependency' &&
    obj.kind !== 'architecture' &&
    obj.kind !== 'technique'
  ) {
    return undefined;
  }
  if (!obj.source || typeof obj.source.reference !== 'string') return undefined;
  return {
    id: obj.id,
    title: obj.title,
    kind: obj.kind,
    level: obj.level,
    language: typeof obj.language === 'string' ? obj.language : 'general',
    library: typeof obj.library === 'string' ? obj.library : undefined,
    architecture: typeof obj.architecture === 'string' ? obj.architecture : undefined,
    errorSignature: typeof obj.errorSignature === 'string' ? obj.errorSignature : undefined,
    summary: obj.summary,
    worksWhen: Array.isArray(obj.worksWhen) ? obj.worksWhen.filter((x): x is string => typeof x === 'string') : [],
    failsWhen: Array.isArray(obj.failsWhen) ? obj.failsWhen.filter((x): x is string => typeof x === 'string') : [],
    source: {
      type: obj.source.type,
      reference: obj.source.reference,
      excerpt: typeof obj.source.excerpt === 'string' ? obj.source.excerpt : undefined
    },
    evidences: Array.isArray(obj.evidences) ? obj.evidences : [],
    tags: Array.isArray(obj.tags) ? obj.tags.filter((x): x is string => typeof x === 'string') : [],
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : '',
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : ''
  };
}
