import { EngineeringEvent, recommendModels } from './engineering';
import { RuntimeTask } from './runtime';
import { buildSpecialistPrompt, getSpecialist, SpecialistPromptInput, SpecialistRole } from './specialists';

export interface AvailableModelInfo {
  id: string;
  name: string;
  vendor?: string;
  family?: string;
}

export interface ModelSelectionDecision {
  modelName: string;
  taskType: string;
  usedHistoricalRecommendation: boolean;
  confidenceScore?: number;
  reason: string;
}

export interface OrchestrationStep {
  order: number;
  role: SpecialistRole;
  taskType: string;
  rationale: string;
}

export interface OrchestrationPlan {
  goal: string;
  steps: OrchestrationStep[];
  maxBudgetSteps: number;
}

export interface OrchestratorSharedContext extends SpecialistPromptInput {
  events: EngineeringEvent[];
  availableModels: AvailableModelInfo[];
  fallbackModelName?: string;
}

export interface SpecialistExecutionResult {
  role: SpecialistRole;
  modelName: string;
  taskType: string;
  output: string;
  durationMs: number;
}

export interface OrchestrationResult {
  goal: string;
  plan: OrchestrationPlan;
  deliverables: SpecialistExecutionResult[];
  consolidatedSummary: string;
  finalPatchOutput?: string;
  budgetUsed: number;
  budgetLimit: number;
  truncatedByBudget: boolean;
}

export type SpecialistInvoker = (input: {
  role: SpecialistRole;
  prompt: string;
  model: ModelSelectionDecision;
}) => Promise<string>;

export function inferDomainTaskType(goal: string, role: SpecialistRole): string {
  const lower = goal.toLowerCase();
  if (/\b(sql|postgres|postgresql|mysql|sqlite|database|banco|migration|schema)\b/.test(lower)) {
    return role === 'dados' ? 'dados-sql' : `${getSpecialist(role).defaultTaskType}-sql`;
  }
  if (/\b(python|pytest|django|fastapi|flask)\b/.test(lower)) {
    return role === 'testador' ? 'testes-python' : `${getSpecialist(role).defaultTaskType}-python`;
  }
  if (/\b(typescript|javascript|node|react|vitest|jest|npm)\b/.test(lower)) {
    return role === 'testador' ? 'testes-javascript' : `${getSpecialist(role).defaultTaskType}-typescript`;
  }
  return getSpecialist(role).defaultTaskType;
}

export function selectModelForSpecialist(
  events: EngineeringEvent[],
  taskType: string,
  availableModels: AvailableModelInfo[],
  fallbackModelName?: string
): ModelSelectionDecision {
  const ranked = recommendModels(events, taskType);
  for (const candidate of ranked) {
    const match = availableModels.find(
      model => model.name === candidate.model || model.id === candidate.model
    );
    if (match) {
      return {
        modelName: match.name,
        taskType,
        usedHistoricalRecommendation: true,
        confidenceScore: candidate.confidenceAdjustedScore,
        reason: `Recomendado pelo histórico (${candidate.attempts} tentativas, taxa ${(candidate.successRate * 100).toFixed(0)}%, score ${candidate.confidenceAdjustedScore.toFixed(2)}).`
      };
    }
  }

  const fallback =
    (fallbackModelName && availableModels.find(m => m.name === fallbackModelName || m.id === fallbackModelName)?.name) ||
    fallbackModelName ||
    availableModels[0]?.name ||
    'default';

  return {
    modelName: fallback,
    taskType,
    usedHistoricalRecommendation: false,
    reason: ranked.length
      ? 'Nenhum modelo recomendado está disponível no momento; usando fallback seguro.'
      : 'Histórico insuficiente para recomendação automática; usando fallback seguro.'
  };
}

export function decomposeTask(
  goal: string,
  hints?: {
    hasFailure?: boolean;
    needsArchitecture?: boolean;
    needsTests?: boolean;
    needsData?: boolean;
    needsResearch?: boolean;
    needsAnalysis?: boolean;
    needsEvolution?: boolean;
    maxBudgetSteps?: number;
  }
): OrchestrationPlan {
  const lower = goal.toLowerCase();
  const maxBudgetSteps = Math.max(1, Math.min(8, hints?.maxBudgetSteps ?? 6));
  const roles: { role: SpecialistRole; rationale: string }[] = [];

  const isFailure = hints?.hasFailure || /\b(erro|error|falha|fail|bug|fix|corrig|exception|crash|stacktrace)\b/.test(lower);
  const needsData = hints?.needsData || /\b(sql|banco|database|tabela|schema|migration|postgres|sqlite|query)\b/.test(lower);
  const needsResearch = hints?.needsResearch || /\b(pesquis|comparar|documenta|biblioteca|framework|escolher)\b/.test(lower);
  const needsAnalysis = hints?.needsAnalysis || /\b(desempenho|performance|complexidade|qualidade|auditoria|seguran)\b/.test(lower);
  const needsEvolution = hints?.needsEvolution || /\b(auto-evolu|evolu[çc][ãa]o do atlas|arquitetura do atlas)\b/.test(lower);
  const needsArchitecture = hints?.needsArchitecture || (!isFailure && (goal.length > 60 || /\b(arquitet|m[óo]dulo|sistema|estrutur|contrato|api)\b/.test(lower)));
  const needsTests = hints?.needsTests ?? true;

  if (needsResearch) {
    roles.push({ role: 'pesquisador', rationale: 'Levantar referências técnicas e trade-offs antes de decidir.' });
  }
  if (needsEvolution) {
    roles.push({ role: 'evolutivo', rationale: 'Avaliar impacto estrutural na arquitetura do próprio Atlas.' });
  }
  if (isFailure) {
    roles.push({ role: 'depurador', rationale: 'Investigar causa raiz da falha com stacktrace e código relevante.' });
  } else {
    if (needsArchitecture) {
      roles.push({ role: 'arquiteto', rationale: 'Definir estrutura modular e contratos antes da codificação.' });
    }
    if (needsData) {
      roles.push({ role: 'dados', rationale: 'Modelar esquema, consultas SQL e integridade de dados.' });
    }
    roles.push({ role: 'desenvolvedor', rationale: 'Implementar as alterações de código planejadas.' });
  }
  if (needsAnalysis) {
    roles.push({ role: 'analista', rationale: 'Verificar qualidade, complexidade, desempenho e riscos.' });
  }
  if (needsTests) {
    roles.push({ role: 'testador', rationale: 'Garantir cobertura de testes e evitar regressões.' });
  }

  const deduped: OrchestrationStep[] = [];
  const seen = new Set<SpecialistRole>();
  for (const item of roles) {
    if (seen.has(item.role)) continue;
    seen.add(item.role);
    deduped.push({
      order: deduped.length + 1,
      role: item.role,
      taskType: inferDomainTaskType(goal, item.role),
      rationale: item.rationale
    });
    if (deduped.length >= maxBudgetSteps) break;
  }

  return { goal, steps: deduped, maxBudgetSteps };
}

export function selectRuntimeSpecialist(task: RuntimeTask): { role: SpecialistRole; rationale: string } {
  const lastAttempt = task.attempts[task.attempts.length - 1];
  if (lastAttempt?.outcome === 'failure') {
    return { role: 'depurador', rationale: 'Falha observada na iteração anterior; acionando Depurador com stacktrace e código relevante.' };
  }
  if (/\b(criar teste|adicionar teste|escrever teste|testes unit|coverage|cobertura)\b/i.test(task.goal)) {
    return { role: 'testador', rationale: 'Objetivo focado em criação/validação de testes.' };
  }
  if (/\b(sql|banco|database|schema|migration)\b/i.test(task.goal)) {
    return { role: 'dados', rationale: 'Objetivo envolve modelagem de dados ou SQL.' };
  }
  if (task.iteration === 0 && task.goal.length > 80) {
    return { role: 'arquiteto', rationale: 'Planejamento inicial antes da implementação na cópia temporária.' };
  }
  return { role: 'desenvolvedor', rationale: 'Implementação de patch completo para validação em contêiner.' };
}

export async function runOrchestration(
  plan: OrchestrationPlan,
  sharedContext: OrchestratorSharedContext,
  invoker: SpecialistInvoker
): Promise<OrchestrationResult> {
  const deliverables: SpecialistExecutionResult[] = [];
  let architecturePlan = sharedContext.architecturePlan || '';
  let relevantCode = sharedContext.relevantCode || '';
  let finalPatchOutput: string | undefined;
  let truncatedByBudget = false;

  for (const step of plan.steps) {
    if (deliverables.length >= plan.maxBudgetSteps) {
      truncatedByBudget = true;
      break;
    }

    const model = selectModelForSpecialist(
      sharedContext.events,
      step.taskType,
      sharedContext.availableModels,
      sharedContext.fallbackModelName
    );

    const prompt = buildSpecialistPrompt(step.role, {
      goal: sharedContext.goal,
      architecturePlan,
      stacktrace: sharedContext.stacktrace,
      relevantCode,
      knowledge: sharedContext.knowledge,
      tests: sharedContext.tests,
      metrics: sharedContext.metrics,
      schema: sharedContext.schema
    });

    const start = Date.now();
    const output = await invoker({ role: step.role, prompt, model });
    const durationMs = Math.max(1, Date.now() - start);

    deliverables.push({
      role: step.role,
      modelName: model.modelName,
      taskType: step.taskType,
      output,
      durationMs
    });

    if (step.role === 'arquiteto' && output.trim()) {
      architecturePlan = output.trim();
    }
    if ((step.role === 'desenvolvedor' || step.role === 'depurador' || step.role === 'dados') && output.includes('===ATLAS_MULTI_PATCH_START===')) {
      finalPatchOutput = output;
      relevantCode = `${relevantCode}\n\n[Entrega ${step.role}]:\n${output.slice(0, 6000)}`.trim();
    }
    if (step.role === 'testador' && output.includes('===ATLAS_MULTI_PATCH_START===')) {
      finalPatchOutput = output;
    }
  }

  const consolidatedSummary = [
    `# Orquestração ATLAS CORE`,
    `Objetivo: ${plan.goal}`,
    `Especialistas acionados (${deliverables.length}/${plan.steps.length}):`,
    ...deliverables.map((item, idx) => `${idx + 1}. **${getSpecialist(item.role).title}** (${item.modelName} · ${item.taskType}) — ${item.output.slice(0, 240).replace(/\s+/g, ' ')}`)
  ].join('\n');

  return {
    goal: plan.goal,
    plan,
    deliverables,
    consolidatedSummary,
    finalPatchOutput,
    budgetUsed: deliverables.length,
    budgetLimit: plan.maxBudgetSteps,
    truncatedByBudget
  };
}
