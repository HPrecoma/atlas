import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpecialistPrompt, getSpecialist, listSpecialists } from '../core/specialists';
import {
  decomposeTask,
  inferDomainTaskType,
  runOrchestration,
  selectModelForSpecialist,
  selectRuntimeSpecialist
} from '../core/orchestrator';
import { EngineeringEvent } from '../core/engineering';
import { applyObservation, createRuntimeTask } from '../core/runtime';

const NOW = '2026-11-27T09:50:00.000Z';

test('define todos os 8 especialistas com permissões seguras e isolamento de contexto para depurador', () => {
  const all = listSpecialists();
  assert.equal(all.length, 8);
  for (const profile of all) {
    assert.equal(profile.permissions.canWriteProject, false);
  }

  const depuradorPrompt = buildSpecialistPrompt('depurador', {
    goal: 'Corrigir crash no parser',
    stacktrace: 'TypeError: Cannot read properties of undefined',
    relevantCode: 'export function parse() {}',
    architecturePlan: 'PLANO_SECRETO_NAO_ENVIAR',
    schema: 'CREATE TABLE x (id INT);',
    metrics: 'p99=100ms'
  });
  assert.match(depuradorPrompt, /TypeError: Cannot read properties of undefined/);
  assert.match(depuradorPrompt, /export function parse/);
  assert.equal(depuradorPrompt.includes('PLANO_SECRETO_NAO_ENVIAR'), false);
  assert.equal(depuradorPrompt.includes('CREATE TABLE x'), false);
  assert.equal(depuradorPrompt.includes('p99=100ms'), false);
});

test('decomposeTask seleciona especialistas adequados ao objetivo e respeita orçamento', () => {
  const bugPlan = decomposeTask('Corrigir erro TypeError no módulo de autenticação');
  assert.equal(bugPlan.steps[0].role, 'depurador');
  assert.equal(bugPlan.steps.some(s => s.role === 'testador'), true);

  const sqlPlan = decomposeTask('Criar migration SQL e tabela de pedidos em PostgreSQL com arquitetura modular e testes');
  assert.equal(sqlPlan.steps.some(s => s.role === 'arquiteto'), true);
  assert.equal(sqlPlan.steps.some(s => s.role === 'dados'), true);
  assert.equal(sqlPlan.steps.some(s => s.role === 'desenvolvedor'), true);
  assert.equal(sqlPlan.steps.some(s => s.role === 'testador'), true);

  const capped = decomposeTask('Pesquisar framework, modelar SQL, medir desempenho e criar testes', { maxBudgetSteps: 2 });
  assert.equal(capped.steps.length, 2);
});

test('selectModelForSpecialist usa recommendModels quando há histórico suficiente e faz fallback seguro', () => {
  const events: EngineeringEvent[] = [
    { id: '1', at: NOW, kind: 'model', competence: 'ts', taskType: 'implementacao-typescript', model: 'Model-A', outcome: 'success', evidence: 'ok' },
    { id: '2', at: NOW, kind: 'model', competence: 'ts', taskType: 'implementacao-typescript', model: 'Model-A', outcome: 'success', evidence: 'ok' },
    { id: '3', at: NOW, kind: 'model', competence: 'ts', taskType: 'implementacao-typescript', model: 'Model-A', outcome: 'success', evidence: 'ok' },
    { id: '4', at: NOW, kind: 'model', competence: 'ts', taskType: 'implementacao-typescript', model: 'Model-B', outcome: 'failure', evidence: 'err' },
    { id: '5', at: NOW, kind: 'model', competence: 'ts', taskType: 'implementacao-typescript', model: 'Model-B', outcome: 'failure', evidence: 'err' },
    { id: '6', at: NOW, kind: 'model', competence: 'ts', taskType: 'implementacao-typescript', model: 'Model-B', outcome: 'success', evidence: 'ok' }
  ];

  const available = [
    { id: 'a', name: 'Model-A' },
    { id: 'b', name: 'Model-B' }
  ];

  const picked = selectModelForSpecialist(events, 'implementacao-typescript', available, 'Model-B');
  assert.equal(picked.modelName, 'Model-A');
  assert.equal(picked.usedHistoricalRecommendation, true);

  const fallback = selectModelForSpecialist(events, 'testes-python', [{ id: 'b', name: 'Model-B' }], 'Model-B');
  assert.equal(fallback.modelName, 'Model-B');
  assert.equal(fallback.usedHistoricalRecommendation, false);

  assert.equal(inferDomainTaskType('Consulta SQL em PostgreSQL', 'dados'), 'dados-sql');
  assert.equal(inferDomainTaskType('Escrever testes em pytest', 'testador'), 'testes-python');
});

test('runOrchestration coordena especialistas, propaga plano do Arquiteto e consolida entrega', async () => {
  const plan = decomposeTask('Implementar serviço completo de cache em TypeScript com arquitetura desacoplada e testes');
  const seenPrompts: Record<string, string> = {};

  const result = await runOrchestration(
    plan,
    {
      goal: plan.goal,
      relevantCode: 'export class App {}',
      events: [],
      availableModels: [{ id: 'm1', name: 'Gemini-Pro' }],
      fallbackModelName: 'Gemini-Pro'
    },
    async ({ role, prompt }) => {
      seenPrompts[role] = prompt;
      if (role === 'arquiteto') return 'Contrato: criar interface CacheStore e classe MemoryCache.';
      if (role === 'desenvolvedor') return '===ATLAS_MULTI_PATCH_START===\n{"files":[{"path":"src/cache.ts","operation":"create","content":"export class MemoryCache {}"}]}\n===ATLAS_MULTI_PATCH_END===';
      return `Entrega do ${getSpecialist(role).title}`;
    }
  );

  assert.equal(result.deliverables.length, plan.steps.length);
  assert.match(seenPrompts.desenvolvedor, /Contrato: criar interface CacheStore/);
  assert.ok(result.finalPatchOutput?.includes('===ATLAS_MULTI_PATCH_START==='));
  assert.match(result.consolidatedSummary, /Orquestração ATLAS CORE/);
});

test('selectRuntimeSpecialist direciona planejamento, falhas e testes no Agent Runtime', () => {
  const longGoalTask = createRuntimeTask({
    id: 'rt-1',
    goal: 'Refatorar módulo de persistência em múltiplos arquivos preservando contratos e compatibilidade retroativa',
    maxIterations: 4,
    at: NOW
  });
  assert.equal(selectRuntimeSpecialist(longGoalTask).role, 'arquiteto');

  const failedTask = applyObservation(longGoalTask, {
    action: 'tentativa 1',
    outcome: 'failure',
    evidence: 'Error: TS2345 Argument not assignable',
    hadPatch: true,
    changes: [{ path: 'src/a.ts', operation: 'update', content: 'export const x = 1;' }]
  }, NOW);
  assert.equal(selectRuntimeSpecialist(failedTask).role, 'depurador');

  const testTask = createRuntimeTask({
    id: 'rt-2',
    goal: 'Criar testes unitários para o módulo de cache',
    maxIterations: 3,
    at: NOW
  });
  assert.equal(selectRuntimeSpecialist(testTask).role, 'testador');
});
