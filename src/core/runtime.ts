import { AgentFileChange } from './agent';
import { createKnowledgeEntry, KnowledgeEntry, markKnowledgeExperimented, promoteKnowledge, recordKnowledgeBoundaryFailure } from './knowledge';

export type RuntimeStopReason =
  | 'concluida'
  | 'aguardando-aprovacao'
  | 'travada'
  | 'conhecimento-insuficiente'
  | 'interrompida';

export type RuntimeAutonomy = 'raciocinio' | 'experimentacao' | 'alteracao';
export type RuntimeOutcome = 'success' | 'failure' | 'unknown';

export interface RuntimeAttempt {
  iteration: number;
  action: string;
  outcome: RuntimeOutcome;
  evidence: string;
  errorSignature?: string;
  hadPatch: boolean;
  specialist?: string;
  selectedModel?: string;
}

export interface RuntimeTestCommand {
  label: string;
  executable: string;
  args: string[];
}

export interface RuntimeTask {
  id: string;
  goal: string;
  status: 'running' | 'paused' | 'completed' | 'stopped';
  iteration: number;
  maxIterations: number;
  attempts: RuntimeAttempt[];
  lastEvidence: string;
  nextStep: string;
  stopReason?: RuntimeStopReason;
  autonomy: RuntimeAutonomy;
  pendingChanges?: AgentFileChange[];
  writtenToProject: boolean;
  testCommand?: RuntimeTestCommand;
  createdAt: string;
  updatedAt: string;
  log: string[];
}

export interface RuntimeObservation {
  action: string;
  outcome: RuntimeOutcome;
  evidence: string;
  errorSignature?: string;
  hadPatch: boolean;
  changes?: AgentFileChange[];
  specialist?: string;
  selectedModel?: string;
}

const STUCK_STREAK = 3;
const UNKNOWN_STREAK = 2;

export function createRuntimeTask(input: { id: string; goal: string; maxIterations: number; at: string }): RuntimeTask {
  const maxIterations = Math.min(12, Math.max(1, Math.floor(input.maxIterations) || 1));
  return {
    id: input.id,
    goal: input.goal.slice(0, 1000),
    status: 'running',
    iteration: 0,
    maxIterations,
    attempts: [],
    lastEvidence: '',
    nextStep: 'Planejar a implementação e validá-la na cópia temporária.',
    autonomy: 'raciocinio',
    writtenToProject: false,
    createdAt: input.at,
    updatedAt: input.at,
    log: [`Tarefa: ${input.goal.slice(0, 1000)}`]
  };
}

export function signatureFromEvidence(evidence: string): string | undefined {
  const match = evidence.match(/(?:Error|ERRO|FAIL|FAILED|Exception|error:)[^\r\n]{0,130}/i);
  const signature = match?.[0]?.trim();
  return signature || undefined;
}

export function applyObservation(task: RuntimeTask, observation: RuntimeObservation, at: string): RuntimeTask {
  const changes = observation.changes?.filter(change => change.content.trim());
  const hadPatch = observation.hadPatch && !!changes?.length;
  const outcome: RuntimeOutcome = observation.outcome === 'success' && !hadPatch ? 'unknown' : observation.outcome;
  const errorSignature = outcome === 'failure'
    ? (observation.errorSignature || signatureFromEvidence(observation.evidence) || 'falha-sem-assinatura').slice(0, 160)
    : undefined;
  const attempt: RuntimeAttempt = {
    iteration: task.iteration + 1,
    action: observation.action.slice(0, 240),
    outcome,
    evidence: observation.evidence.slice(-4000),
    errorSignature,
    hadPatch,
    specialist: observation.specialist,
    selectedModel: observation.selectedModel
  };
  const next: RuntimeTask = {
    ...task,
    iteration: attempt.iteration,
    attempts: [...task.attempts, attempt],
    lastEvidence: attempt.evidence,
    pendingChanges: undefined,
    stopReason: undefined,
    updatedAt: at,
    log: [...task.log, `Iteração ${attempt.iteration}: ${attempt.outcome} — ${attempt.action}`]
  };
  if (outcome === 'success' && hadPatch) {
    return {
      ...next,
      status: 'paused',
      autonomy: 'alteracao',
      stopReason: 'aguardando-aprovacao',
      pendingChanges: changes,
      nextStep: 'A suíte passou na cópia temporária. Aplique as alterações no projeto real somente com aprovação.'
    };
  }
  if (sameFailureStreak(next.attempts) >= STUCK_STREAK) {
    return halt(next, 'travada', 'A mesma falha se repetiu sem progresso. O runtime parou para não repetir a correção às cegas.');
  }
  if (unusableStreak(next.attempts) >= UNKNOWN_STREAK) {
    return halt(next, 'conhecimento-insuficiente', 'Duas iterações seguidas não produziram um resultado verificável. Falta conhecimento ou uma suíte capaz de julgar a tarefa.');
  }
  if (next.iteration >= next.maxIterations) {
    return halt(next, 'travada', 'O orçamento de iterações acabou antes de uma correção comprovada pela suíte.');
  }
  return {
    ...next,
    status: 'running',
    autonomy: 'experimentacao',
    nextStep: outcome === 'failure' && hadPatch
      ? 'Corrigir o patch com a evidência da suíte e executar de novo na cópia temporária.'
      : 'Produzir um patch completo e executá-lo na cópia temporária.'
  };
}

export function interruptRuntime(task: RuntimeTask, at: string): RuntimeTask {
  return {
    ...task,
    status: 'stopped',
    stopReason: 'interrompida',
    autonomy: 'raciocinio',
    updatedAt: at,
    nextStep: 'Execução interrompida. A tarefa pode ser retomada a partir da última evidência.',
    log: [...task.log, 'Interrompida pelo mentor.']
  };
}

export function resumeRuntimeTask(task: RuntimeTask, at: string): RuntimeTask | undefined {
  if (task.status === 'completed') return undefined;
  if (task.stopReason === 'travada' || task.stopReason === 'conhecimento-insuficiente') return undefined;
  if (task.stopReason === 'aguardando-aprovacao') return { ...task, updatedAt: at };
  if (task.writtenToProject) {
    return { ...task, status: 'running', stopReason: undefined, updatedAt: at, autonomy: 'experimentacao' };
  }
  return {
    ...task,
    status: 'running',
    stopReason: undefined,
    updatedAt: at,
    autonomy: task.attempts.length ? 'experimentacao' : 'raciocinio',
    nextStep: task.attempts.length
      ? 'Continuar o ciclo com a última evidência, ainda na cópia temporária.'
      : task.nextStep
  };
}

export function bindRuntimeCommand(task: RuntimeTask, command: RuntimeTestCommand, at: string): RuntimeTask {
  return {
    ...task,
    testCommand: {
      label: command.label.slice(0, 120),
      executable: command.executable.slice(0, 200),
      args: command.args.slice(0, 8).map(arg => arg.slice(0, 200))
    },
    updatedAt: at
  };
}

export function markRuntimeWritten(task: RuntimeTask, at: string): RuntimeTask {
  if (task.stopReason !== 'aguardando-aprovacao' || !task.pendingChanges?.length) return task;
  return {
    ...task,
    status: 'paused',
    autonomy: 'alteracao',
    pendingChanges: undefined,
    writtenToProject: true,
    stopReason: undefined,
    updatedAt: at,
    nextStep: 'Alterações gravadas no projeto real. A tarefa só termina depois que a mesma suíte passar neste projeto.',
    log: [...task.log, 'Mentor aprovou a gravação no projeto real. A suíte ainda precisa passar aqui.']
  };
}

export function recordProjectVerification(task: RuntimeTask, observation: { outcome: RuntimeOutcome; evidence: string }, at: string): RuntimeTask {
  if (!task.writtenToProject || task.status === 'completed') return task;
  const outcome = observation.outcome;
  const errorSignature = outcome === 'failure'
    ? (signatureFromEvidence(observation.evidence) || 'falha-sem-assinatura').slice(0, 160)
    : undefined;
  const attempt: RuntimeAttempt = {
    iteration: task.iteration,
    action: 'suíte no projeto real',
    outcome,
    evidence: observation.evidence.slice(-4000),
    errorSignature,
    hadPatch: true
  };
  const next: RuntimeTask = {
    ...task,
    attempts: [...task.attempts, attempt],
    lastEvidence: attempt.evidence,
    pendingChanges: undefined,
    writtenToProject: true,
    updatedAt: at,
    log: [...task.log, `Verificação no projeto real: ${outcome}`]
  };
  if (outcome === 'success') {
    return {
      ...next,
      status: 'completed',
      stopReason: 'concluida',
      autonomy: 'alteracao',
      nextStep: 'A suíte passou no projeto real depois da aprovação.'
    };
  }
  if (outcome === 'unknown') {
    return halt(next, 'conhecimento-insuficiente', 'A suíte no projeto real não produziu um resultado verificável. A tarefa não foi concluída.');
  }
  if (sameFailureStreak(next.attempts) >= STUCK_STREAK) {
    return halt(next, 'travada', 'A mesma falha se repetiu no projeto real. O runtime parou para não repetir a correção às cegas.');
  }
  return {
    ...next,
    status: 'paused',
    autonomy: 'experimentacao',
    stopReason: undefined,
    nextStep: 'A suíte falhou no projeto real. Corrija com essa evidência e valide de novo na cópia temporária antes de pedir outra aprovação.'
  };
}

export function runtimeSummary(task: RuntimeTask): string {
  const lines = [
    `# Runtime do Atlas`,
    '',
    `Objetivo: ${task.goal}`,
    `Estado: ${task.status}`,
    `Autonomia atual: ${task.autonomy}`,
    `Iteração: ${task.iteration}/${task.maxIterations}`,
    `Projeto real: ${task.writtenToProject ? 'com gravação aprovada' : 'sem gravação deste runtime'}`,
    `Parada: ${task.stopReason || 'em andamento'}`,
    `Próximo passo: ${task.nextStep}`,
    '',
    '## Tentativas'
  ];
  if (!task.attempts.length) lines.push('Nenhuma iteração executada.');
  for (const attempt of task.attempts) {
    lines.push(`- ${attempt.iteration}. ${attempt.outcome}${attempt.errorSignature ? ` (${attempt.errorSignature})` : ''} — ${attempt.action}`);
  }
  if (task.lastEvidence) lines.push('', '## Última evidência', task.lastEvidence);
  return lines.join('\n');
}

export function buildRuntimeKnowledgeLesson(task: RuntimeTask, at = task.updatedAt): KnowledgeEntry {
  const firstFailure = task.attempts.find(attempt => attempt.outcome === 'failure' && attempt.errorSignature);
  const lastSuccess = [...task.attempts].reverse().find(attempt => attempt.outcome === 'success');
  const isErrorFix = Boolean(firstFailure);
  const summary = task.stopReason === 'concluida'
    ? `Solução validada no projeto real para "${task.goal.slice(0, 120)}" em ${task.iteration} iteração(ões).`
    : `Execução do runtime (${task.stopReason || task.status}) para "${task.goal.slice(0, 120)}": ${task.nextStep}`;

  let entry = createKnowledgeEntry({
    id: `rt-${task.id}`.slice(0, 100),
    title: `${isErrorFix ? 'Correção' : 'Implementação'}: ${task.goal.slice(0, 100)}`,
    kind: isErrorFix ? 'error-solution' : 'pattern',
    language: 'general',
    errorSignature: firstFailure?.errorSignature,
    summary,
    worksWhen: task.testCommand ? [`Quando validado por ${task.testCommand.executable} ${task.testCommand.args.join(' ')}`] : [],
    failsWhen: task.stopReason === 'travada' || task.stopReason === 'conhecimento-insuficiente'
      ? [task.nextStep]
      : [],
    source: {
      type: 'runtime',
      reference: `runtime:${task.id}`,
      excerpt: task.lastEvidence.slice(0, 300) || undefined
    },
    tags: ['runtime', task.stopReason || task.status],
    at
  });

  if (task.stopReason === 'concluida' && task.writtenToProject && lastSuccess) {
    const promoted = promoteKnowledge(entry, {
      id: `ev-rt-${task.id}`,
      at,
      kind: 'test',
      summary: lastSuccess.evidence.slice(0, 400) || 'Suíte aprovada no projeto real.',
      reproducible: true
    }, at);
    if (promoted.ok) entry = promoted.entry;
  } else if (lastSuccess) {
    entry = markKnowledgeExperimented(entry, {
      id: `ev-rt-${task.id}`,
      at,
      kind: 'application',
      summary: lastSuccess.evidence.slice(0, 400) || 'Patch validado apenas na cópia temporária.',
      reproducible: false
    }, at);
  } else if (firstFailure) {
    entry = recordKnowledgeBoundaryFailure(entry, firstFailure.errorSignature || 'falha-recorrente', {
      id: `ev-fail-${task.id}`,
      at,
      kind: 'test',
      summary: firstFailure.evidence.slice(0, 400),
      reproducible: false
    }, at);
  }

  return entry;
}

export function parseRuntimeTask(value: unknown): RuntimeTask | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const row = value as Partial<RuntimeTask>;
  if (typeof row.id !== 'string' || typeof row.goal !== 'string' || !Array.isArray(row.attempts)) return undefined;
  if (row.status !== 'running' && row.status !== 'paused' && row.status !== 'completed' && row.status !== 'stopped') return undefined;
  if (row.autonomy !== 'raciocinio' && row.autonomy !== 'experimentacao' && row.autonomy !== 'alteracao') return undefined;
  if (typeof row.iteration !== 'number' || typeof row.maxIterations !== 'number') return undefined;
  return { ...row, writtenToProject: row.writtenToProject === true, testCommand: parseRuntimeCommand(row.testCommand) } as RuntimeTask;
}

function parseRuntimeCommand(value: unknown): RuntimeTestCommand | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const command = value as Partial<RuntimeTestCommand>;
  if (typeof command.label !== 'string' || typeof command.executable !== 'string' || !Array.isArray(command.args)) return undefined;
  if (!command.executable || command.executable.length > 200 || command.args.length < 1 || command.args.length > 8) return undefined;
  if (!command.args.every(arg => typeof arg === 'string' && arg.length <= 200)) return undefined;
  return { label: command.label.slice(0, 120), executable: command.executable, args: command.args };
}

function halt(task: RuntimeTask, reason: RuntimeStopReason, nextStep: string): RuntimeTask {
  return { ...task, status: 'stopped', autonomy: 'raciocinio', stopReason: reason, pendingChanges: undefined, nextStep };
}

function sameFailureStreak(attempts: RuntimeAttempt[]): number {
  const last = attempts[attempts.length - 1];
  if (!last || last.outcome !== 'failure' || !last.errorSignature) return 0;
  let count = 0;
  for (let index = attempts.length - 1; index >= 0; index--) {
    const row = attempts[index];
    if (row.outcome !== 'failure' || row.errorSignature !== last.errorSignature) break;
    count++;
  }
  return count;
}

function unusableStreak(attempts: RuntimeAttempt[]): number {
  let count = 0;
  for (let index = attempts.length - 1; index >= 0; index--) {
    const row = attempts[index];
    if (row.outcome === 'failure' || (row.outcome === 'success' && row.hadPatch)) break;
    count++;
  }
  return count;
}
