import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  auditKnowledgeEntries,
  createKnowledgeEntry,
  extractSkillKnowledge,
  formatKnowledgeContext,
  markKnowledgeExperimented,
  promoteKnowledge,
  queryKnowledge,
  recordKnowledgeBoundaryFailure
} from '../core/knowledge';
import { evidenceFromExperiment, runExperiment } from '../core/experiment';
import { AtlasStore } from '../core/store';
import { applyObservation, buildRuntimeKnowledgeLesson, createRuntimeTask, markRuntimeWritten, recordProjectVerification } from '../core/runtime';

const NOW = '2026-11-27T02:30:00.000Z';

test('knowledge exige fonte explícita e respeita transição de 3 níveis', () => {
  assert.throws(() => createKnowledgeEntry({
    id: 'k-sem-fonte',
    title: 'Sem fonte',
    kind: 'pattern',
    language: 'typescript',
    summary: 'Teste',
    source: { type: 'documentation', reference: '   ' },
    at: NOW
  }));

  const acquired = createKnowledgeEntry({
    id: 'k-1',
    title: 'Usar Map para índice de lookup',
    kind: 'technique',
    language: 'typescript',
    library: 'stdlib',
    architecture: 'in-memory-index',
    summary: 'Map reduz custo de busca repetida de O(n) para O(1).',
    worksWhen: ['Chaves únicas em memória'],
    failsWhen: ['Coleções muito pequenas (< 10 itens) onde overhead não compensa'],
    source: { type: 'documentation', reference: 'MDN Map' },
    at: NOW
  });
  assert.equal(acquired.level, 'adquirido');

  const experimented = markKnowledgeExperimented(acquired, {
    id: 'ev-app',
    at: NOW,
    kind: 'application',
    summary: 'Aplicado em protótipo local',
    reproducible: false
  }, NOW);
  assert.equal(experimented.level, 'experimentado');

  const blockedApp = promoteKnowledge(experimented, {
    id: 'ev-app-only',
    at: NOW,
    kind: 'application',
    summary: 'Apenas aplicado',
    reproducible: true
  }, NOW);
  assert.equal(blockedApp.ok, false);

  const blockedSingleRun = promoteKnowledge(experimented, {
    id: 'ev-1run',
    at: NOW,
    kind: 'experiment',
    summary: 'Rodou 1 vez',
    reproducible: true,
    metrics: { runs: 1, passedRuns: 1, avgDurationMs: 2, medianDurationMs: 2, peakMemoryBytes: 1024 }
  }, NOW);
  assert.equal(blockedSingleRun.ok, false);

  const promoted = promoteKnowledge(experimented, {
    id: 'ev-ok',
    at: NOW,
    kind: 'experiment',
    summary: '3/3 execuções passaram com ganho de 4x.',
    reproducible: true,
    metrics: { runs: 3, passedRuns: 3, avgDurationMs: 1.5, medianDurationMs: 1.4, peakMemoryBytes: 2048, speedupRatio: 4 }
  }, NOW);
  assert.equal(promoted.ok, true);
  if (promoted.ok) {
    assert.equal(promoted.entry.level, 'comprovado');
    const withFailure = recordKnowledgeBoundaryFailure(promoted.entry, 'Chaves não serializáveis em JSON', {
      id: 'ev-bound',
      at: NOW,
      kind: 'test',
      summary: 'Falhou ao serializar Map diretamente com JSON.stringify',
      reproducible: true
    }, NOW);
    assert.equal(withFailure.failsWhen.includes('Chaves não serializáveis em JSON'), true);
  }
});

test('busca estruturada prioriza comprovado e filtra por erro, linguagem e biblioteca', () => {
  const acquired = createKnowledgeEntry({
    id: 'k-acq',
    title: 'Corrigir ENOENT verificando pasta',
    kind: 'error-solution',
    language: 'typescript',
    library: 'node:fs',
    errorSignature: 'ENOENT: no such file or directory',
    summary: 'Criar diretório pai com mkdir recursive.',
    source: { type: 'documentation', reference: 'Node.js fs docs' },
    at: NOW
  });

  const baseProven = createKnowledgeEntry({
    id: 'k-prov',
    title: 'Corrigir ENOENT com preparePatchTarget',
    kind: 'error-solution',
    language: 'typescript',
    library: 'node:fs',
    errorSignature: 'ENOENT: no such file or directory',
    summary: 'Usar preparePatchTarget antes de gravar.',
    source: { type: 'runtime', reference: 'runtime:task-1' },
    at: NOW
  });
  const provenRes = promoteKnowledge(baseProven, {
    id: 'ev-prov',
    at: NOW,
    kind: 'test',
    summary: 'Suíte passou 3/3',
    reproducible: true
  }, NOW);
  assert.equal(provenRes.ok, true);
  if (!provenRes.ok) return;

  const pythonOther = createKnowledgeEntry({
    id: 'k-py',
    title: 'Corrigir FileNotFoundError',
    kind: 'error-solution',
    language: 'python',
    library: 'pathlib',
    errorSignature: 'FileNotFoundError',
    summary: 'Usar Path.mkdir(parents=True, exist_ok=True).',
    source: { type: 'documentation', reference: 'Python pathlib' },
    at: NOW
  });

  const hits = queryKnowledge([acquired, provenRes.entry, pythonOther], {
    language: 'typescript',
    library: 'node:fs',
    errorSignature: 'ENOENT'
  });
  assert.equal(hits.length, 2);
  assert.equal(hits[0].entry.id, 'k-prov');
  assert.equal(hits[1].entry.id, 'k-acq');

  const ctx = formatKnowledgeContext(hits);
  assert.match(ctx, /CONHECIMENTOS COMPROVADOS/);
  assert.match(ctx, /hipóteses a validar/i);
});

test('experimento isolado executa múltiplas rodadas, compara métricas, limpa pasta temporária e promove conhecimento', async () => {
  await assert.rejects(() => runExperiment({
    id: 'exp-bad-path',
    title: 'Path traversal',
    language: 'javascript',
    baseline: { label: 'a', files: { '../fora.js': '1' }, command: { executable: 'node', args: ['run.js'] } },
    candidate: { label: 'b', files: { 'run.js': '1' }, command: { executable: 'node', args: ['run.js'] } }
  }, {
    runner: async () => ({ passed: true, durationMs: 1, peakMemoryBytes: 100, output: 'ok' })
  }));

  let observedTempDir = '';
  let callIndex = 0;
  const report = await runExperiment({
    id: 'exp-bench-1',
    title: 'Loop O(n) vs fórmula O(1)',
    knowledgeId: 'k-bench',
    language: 'javascript',
    runs: 3,
    baseline: { label: 'Tradicional', files: { 'run.js': 'console.log(1)' }, command: { executable: 'node', args: ['run.js'] } },
    candidate: { label: 'Otimizada', files: { 'run.js': 'console.log(2)' }, command: { executable: 'node', args: ['run.js'] } }
  }, {
    now: NOW,
    runner: async (cwd) => {
      observedTempDir = path.dirname(cwd);
      callIndex += 1;
      const isCandidate = cwd.endsWith('candidate');
      return {
        passed: true,
        durationMs: isCandidate ? 2 : 10,
        peakMemoryBytes: isCandidate ? 1024 : 4096,
        output: `run-${callIndex}`
      };
    }
  });

  assert.equal(report.runs, 3);
  assert.equal(report.winner, 'candidate');
  assert.equal(report.reproducible, true);
  assert.equal(report.speedupRatio, 5);
  assert.equal(report.memoryDeltaBytes, -3072);
  await assert.rejects(() => fs.access(observedTempDir));

  const entry = createKnowledgeEntry({
    id: 'k-bench',
    title: 'Fórmula fechada em vez de loop',
    kind: 'technique',
    language: 'javascript',
    summary: 'Substitui iteração linear por soma aritmética.',
    source: { type: 'mentor', reference: 'mentor:benchmark' },
    at: NOW
  });
  const promoted = promoteKnowledge(entry, evidenceFromExperiment(report), NOW);
  assert.equal(promoted.ok, true);
  if (promoted.ok) {
    assert.equal(promoted.entry.level, 'comprovado');
    assert.equal(promoted.entry.evidences[0].experimentId, 'exp-bench-1');
  }
});

test('AtlasStore persiste conhecimentos e experimentos em .atlas/knowledge com redação de segredos', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'atlas-knowledge-store-'));
  try {
    const store = new AtlasStore(dir);
    const entry = createKnowledgeEntry({
      id: 'k-secret-test',
      title: 'Token sk-1234567890abcdefghijklmnop não deve vazar',
      kind: 'pattern',
      language: 'typescript',
      summary: 'Sempre redigir ghp_123456789012345678901234567890123456 antes de salvar.',
      source: { type: 'mentor', reference: 'revisão' },
      at: NOW
    });
    await store.saveKnowledgeEntry(entry);

    const loaded = await store.getKnowledgeEntry('k-secret-test');
    assert.ok(loaded);
    assert.equal(loaded.title.includes('sk-1234567890'), false);
    assert.equal(loaded.summary.includes('ghp_1234567890'), false);

    const hits = await store.searchKnowledge({ language: 'typescript' });
    assert.equal(hits.length, 1);

    const report = await runExperiment({
      id: 'exp-store-1',
      title: 'Teste store',
      language: 'javascript',
      runs: 2,
      baseline: { label: 'A', files: { 'a.js': '1' }, command: { executable: 'node', args: ['a.js'] } },
      candidate: { label: 'B', files: { 'b.js': '2' }, command: { executable: 'node', args: ['b.js'] } }
    }, {
      now: NOW,
      runner: async () => ({ passed: true, durationMs: 4, peakMemoryBytes: 512, output: 'ok' })
    });
    await store.saveExperimentReport(report);
    const reports = await store.listExperimentReports();
    assert.equal(reports.length, 1);
    assert.equal(reports[0].id, 'exp-store-1');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('integração com runtime e skills gera lições estruturadas e auditoria correta', () => {
  const skillEntry = extractSkillKnowledge('docker-sandbox', '# Sandbox Seguro\nExecutar testes sem rede e com volume read-only.', NOW, 'typescript');
  assert.equal(skillEntry.level, 'adquirido');
  assert.equal(skillEntry.source.type, 'skill');
  assert.equal(skillEntry.source.reference, 'skill:docker-sandbox');

  let task = createRuntimeTask({ id: 'rt-know-1', goal: 'Corrigir erro de tipo', maxIterations: 3, at: NOW });
  task = applyObservation(task, { action: 'tentativa 1', outcome: 'failure', evidence: 'Error: TS2322 type mismatch', hadPatch: true, changes: [{ path: 'src/a.ts', operation: 'update', content: 'export const a = 1;' }] }, NOW);
  task = applyObservation(task, { action: 'tentativa 2', outcome: 'success', evidence: '32/32 passed', hadPatch: true, changes: [{ path: 'src/a.ts', operation: 'update', content: 'export const a: number = 1;' }] }, NOW);
  task = markRuntimeWritten(task, NOW);
  task = recordProjectVerification(task, { outcome: 'success', evidence: '32/32 passed on project' }, NOW);

  const lesson = buildRuntimeKnowledgeLesson(task, NOW);
  assert.equal(lesson.level, 'comprovado');
  assert.equal(lesson.kind, 'error-solution');
  assert.equal(lesson.source.reference, 'runtime:rt-know-1');

  const audit = auditKnowledgeEntries([skillEntry, lesson]);
  assert.equal(audit.total, 2);
  assert.equal(audit.byLevel.adquirido, 1);
  assert.equal(audit.byLevel.comprovado, 1);
  assert.equal(audit.unverifiedCandidates.length, 1);
});
