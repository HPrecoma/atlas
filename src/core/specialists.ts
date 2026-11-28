export type SpecialistRole =
  | 'arquiteto'
  | 'desenvolvedor'
  | 'depurador'
  | 'testador'
  | 'pesquisador'
  | 'analista'
  | 'dados'
  | 'evolutivo';

export type ContextField =
  | 'goal'
  | 'architecturePlan'
  | 'stacktrace'
  | 'relevantCode'
  | 'knowledge'
  | 'tests'
  | 'metrics'
  | 'schema';

export interface SpecialistPermissions {
  canProposePatch: boolean;
  canProposeTests: boolean;
  canWriteProject: false;
  maxContextChars: number;
  allowedContextFields: readonly ContextField[];
}

export interface SpecialistProfile {
  role: SpecialistRole;
  title: string;
  mission: string;
  defaultTaskType: string;
  expectedInputs: readonly string[];
  expectedOutputFormat: string;
  permissions: SpecialistPermissions;
  systemPrompt: string;
}

export interface SpecialistPromptInput {
  goal: string;
  architecturePlan?: string;
  stacktrace?: string;
  relevantCode?: string;
  knowledge?: string;
  tests?: string;
  metrics?: string;
  schema?: string;
}

export const SPECIALISTS: Record<SpecialistRole, SpecialistProfile> = {
  arquiteto: {
    role: 'arquiteto',
    title: 'Arquiteto',
    mission: 'Planejar sistemas, módulos, limites de responsabilidade e contratos entre componentes.',
    defaultTaskType: 'arquitetura',
    expectedInputs: ['goal', 'relevantCode', 'knowledge', 'schema'],
    expectedOutputFormat: 'Plano estruturado com módulos afetados, contratos, riscos e critérios de aceitação.',
    permissions: {
      canProposePatch: false,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 24000,
      allowedContextFields: ['goal', 'relevantCode', 'knowledge', 'schema']
    },
    systemPrompt: 'Você é o especialista Arquiteto do ATLAS CORE. Defina estrutura modular, contratos e passos claros sem gerar código desnecessário.'
  },
  desenvolvedor: {
    role: 'desenvolvedor',
    title: 'Desenvolvedor',
    mission: 'Escrever e modificar código limpo e completo seguindo o plano arquitetural.',
    defaultTaskType: 'implementacao',
    expectedInputs: ['goal', 'architecturePlan', 'relevantCode', 'knowledge', 'schema'],
    expectedOutputFormat: 'Patch completo no formato ===ATLAS_MULTI_PATCH_START=== ... ===ATLAS_MULTI_PATCH_END===.',
    permissions: {
      canProposePatch: true,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 36000,
      allowedContextFields: ['goal', 'architecturePlan', 'relevantCode', 'knowledge', 'schema']
    },
    systemPrompt: 'Você é o especialista Desenvolvedor do ATLAS CORE. Implemente a solução completa respeitando o plano arquitetural e as restrições do projeto.'
  },
  depurador: {
    role: 'depurador',
    title: 'Depurador',
    mission: 'Investigar causas raiz a partir de stacktrace e código relevante e propor correção cirúrgica.',
    defaultTaskType: 'depuracao',
    expectedInputs: ['stacktrace', 'relevantCode'],
    expectedOutputFormat: 'Causa raiz identificada + patch completo corretivo.',
    permissions: {
      canProposePatch: true,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 20000,
      allowedContextFields: ['goal', 'stacktrace', 'relevantCode', 'knowledge']
    },
    systemPrompt: 'Você é o especialista Depurador do ATLAS CORE. Analise exclusivamente o stacktrace, a evidência do erro e o código relevante para corrigir a causa raiz.'
  },
  testador: {
    role: 'testador',
    title: 'Testador',
    mission: 'Criar e aprimorar testes automatizados cobrindo casos de sucesso, borda e regressão.',
    defaultTaskType: 'testes',
    expectedInputs: ['goal', 'architecturePlan', 'relevantCode', 'tests'],
    expectedOutputFormat: 'Casos de teste ou patch com arquivos de teste completos.',
    permissions: {
      canProposePatch: true,
      canProposeTests: true,
      canWriteProject: false,
      maxContextChars: 28000,
      allowedContextFields: ['goal', 'architecturePlan', 'relevantCode', 'tests', 'knowledge']
    },
    systemPrompt: 'Você é o especialista Testador do ATLAS CORE. Crie testes determinísticos que comprovem comportamento esperado e evitem regressões.'
  },
  pesquisador: {
    role: 'pesquisador',
    title: 'Pesquisador',
    mission: 'Estudar tecnologias, APIs, documentação e skills aplicáveis antes da implementação.',
    defaultTaskType: 'pesquisa',
    expectedInputs: ['goal', 'knowledge'],
    expectedOutputFormat: 'Resumo técnico com opções, trade-offs, compatibilidade e referências verificáveis.',
    permissions: {
      canProposePatch: false,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 20000,
      allowedContextFields: ['goal', 'knowledge']
    },
    systemPrompt: 'Você é o especialista Pesquisador do ATLAS CORE. Compare abordagens técnicas com base em evidências, documentação e skills sem inventar APIs.'
  },
  analista: {
    role: 'analista',
    title: 'Analista',
    mission: 'Medir qualidade, complexidade, desempenho, riscos de segurança e aderência aos requisitos.',
    defaultTaskType: 'analise',
    expectedInputs: ['goal', 'relevantCode', 'metrics', 'tests'],
    expectedOutputFormat: 'Parecer técnico objetivo com gargalos, riscos e recomendações mensuráveis.',
    permissions: {
      canProposePatch: false,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 24000,
      allowedContextFields: ['goal', 'relevantCode', 'metrics', 'tests']
    },
    systemPrompt: 'Você é o especialista Analista do ATLAS CORE. Avalie qualidade, desempenho, complexidade e segurança com critérios objetivos.'
  },
  dados: {
    role: 'dados',
    title: 'Especialista em dados',
    mission: 'Projetar consultas SQL, modelagem de bancos, migrações e integrações de dados consistentes.',
    defaultTaskType: 'dados-sql',
    expectedInputs: ['goal', 'schema', 'relevantCode', 'knowledge'],
    expectedOutputFormat: 'Esquema/consulta SQL ou contrato de integração de dados com foco em integridade e índices.',
    permissions: {
      canProposePatch: true,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 26000,
      allowedContextFields: ['goal', 'schema', 'relevantCode', 'knowledge']
    },
    systemPrompt: 'Você é o Especialista em dados do ATLAS CORE. Projete modelagem, SQL e integrações garantindo integridade referencial, segurança e desempenho.'
  },
  evolutivo: {
    role: 'evolutivo',
    title: 'Engenheiro evolutivo',
    mission: 'Identificar gargalos recorrentes no próprio Atlas e propor evoluções arquiteturais seguras.',
    defaultTaskType: 'auto-evolucao',
    expectedInputs: ['goal', 'metrics', 'relevantCode', 'knowledge'],
    expectedOutputFormat: 'Proposta de evolução com hipótese, impacto esperado, riscos e plano de regressão.',
    permissions: {
      canProposePatch: false,
      canProposeTests: false,
      canWriteProject: false,
      maxContextChars: 24000,
      allowedContextFields: ['goal', 'metrics', 'relevantCode', 'knowledge']
    },
    systemPrompt: 'Você é o Engenheiro evolutivo do ATLAS CORE. Proponha melhorias estruturais na arquitetura do Atlas baseadas em métricas reais, sempre exigindo aprovação humana.'
  }
};

export function getSpecialist(role: SpecialistRole): SpecialistProfile {
  return SPECIALISTS[role];
}

export function listSpecialists(): SpecialistProfile[] {
  return Object.values(SPECIALISTS);
}

export function buildSpecialistPrompt(role: SpecialistRole, input: SpecialistPromptInput): string {
  const profile = getSpecialist(role);
  const allowed = new Set(profile.permissions.allowedContextFields);
  const sections: string[] = [
    profile.systemPrompt,
    `PAPEL: ${profile.title} (${profile.role})`,
    `MISSÃO: ${profile.mission}`,
    `SAÍDA ESPERADA: ${profile.expectedOutputFormat}`
  ];

  if (allowed.has('goal') && input.goal.trim()) {
    sections.push(`OBJETIVO:\n${input.goal.trim()}`);
  }
  if (allowed.has('stacktrace') && input.stacktrace?.trim()) {
    sections.push(`STACKTRACE / EVIDÊNCIA DA FALHA:\n${input.stacktrace.trim()}`);
  }
  if (allowed.has('architecturePlan') && input.architecturePlan?.trim()) {
    sections.push(`PLANO ARQUITETURAL:\n${input.architecturePlan.trim()}`);
  }
  if (allowed.has('schema') && input.schema?.trim()) {
    sections.push(`ESQUEMA / DADOS:\n${input.schema.trim()}`);
  }
  if (allowed.has('knowledge') && input.knowledge?.trim()) {
    sections.push(`CONHECIMENTO ESTRUTURADO:\n${input.knowledge.trim()}`);
  }
  if (allowed.has('metrics') && input.metrics?.trim()) {
    sections.push(`MÉTRICAS OBSERVADAS:\n${input.metrics.trim()}`);
  }
  if (allowed.has('tests') && input.tests?.trim()) {
    sections.push(`CONTEXTO DE TESTES:\n${input.tests.trim()}`);
  }
  if (allowed.has('relevantCode') && input.relevantCode?.trim()) {
    sections.push(`CÓDIGO RELEVANTE:\n${input.relevantCode.trim()}`);
  }

  return sections.join('\n\n').slice(0, profile.permissions.maxContextChars);
}
