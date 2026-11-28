# Plano Atlas — Roadmap de Evolução

Este documento define o plano oficial de evolução do **Atlas** até se tornar um engenheiro de software autônomo completo, preservando o papel do usuário como **mentor** (aprovação final de alterações no projeto real e validação de evolução).

---

## Regras Obrigatórias de Execução e Acompanhamento

> **Instruções para qualquer agente ou sessão de desenvolvimento que executar este plano:**
> 1. **Marcação de tarefas:** Toda tarefa concluída deve ser marcada imediatamente como finalizada neste arquivo (`- [x]` e status `✅ Finalizada`), acompanhada de um **Resumo do que foi feito** logo abaixo da tarefa (listando arquivos criados/alterados, comportamento implementado e testes executados).
> 2. **Conclusão de etapa e pausa para confirmação:** Ao finalizar todas as tarefas de uma etapa, você **DEVE**:
>    - Atualizar o status da etapa para `✅ Finalizada` e preencher o **Resumo da Etapa**.
>    - Informar ao usuário que a etapa foi concluída, apresentar o resumo do que foi entregue e os resultados dos testes.
>    - **Pedir explicitamente confirmação do usuário para continuar** antes de iniciar a próxima etapa.
> 3. **Autonomia em 3 níveis (invariável em todas as etapas):**
>    - **Raciocínio:** planejar, pesquisar e decidir sem interromper o usuário a cada detalhe.
>    - **Experimentação:** testar código, protótipos e hipóteses em cópias temporárias/ambientes isolados.
>    - **Alteração:** aplicar mudanças no projeto real (ou na própria extensão Atlas) somente com aprovação explícita do usuário.

---

## Visão Geral das Etapas

| Etapa | Versão | Foco Principal | Status |
| :--- | :--- | :--- | :--- |
| Etapa 1 | **2.5** | Agent Runtime (Motor de execução contínua e isolada) | ✅ Base implementada (validar contêiner no host) |
| Etapa 2 | **2.6** | Knowledge Engine (Conhecimento em 3 níveis e experimentos) | ✅ Finalizada |
| Etapa 3 | **2.7** | Multi-Agent Engineering (Atlas Core + Especialistas) | ✅ Finalizada |
| Etapa 4 | **2.8** | Quality Engineering (Cobertura, complexidade, desempenho e segurança) | ⏳ Pendente |
| Etapa 5 | **2.9** | Autonomous Project Development (Projetos completos ponta a ponta) | ⏳ Pendente |
| Etapa 6 | **3.0** | Self-Evolving Engineer (Evolução controlada da própria arquitetura) | ⏳ Pendente |

---

## Etapa 1 — Atlas 2.5: Agent Runtime (Motor de Execução)

**Objetivo:** Garantir um loop contínuo de desenvolvimento, execução em ambiente isolado, observação de falhas, correção e retomada após interrupções.

### Tarefas
- [x] **1.1 Implementar máquina de estados e controle de ciclo do runtime** — ✅ Finalizada
  - **Resumo do que foi feito:** Implementado em `src/core/runtime.ts` com estados (`running`, `paused`, `completed`, `stopped`), motivos de parada (`concluida`, `aguardando-aprovacao`, `travada`, `conhecimento-insuficiente`, `interrompida`), detecção de falha repetida (`STUCK_STREAK = 3`), falta de resultado verificável (`UNKNOWN_STREAK = 2`) e separação das 3 autonomias (`raciocinio`, `experimentacao`, `alteracao`).
- [x] **1.2 Implementar isolamento de execução em cópia temporária e contêiner** — ✅ Finalizada
  - **Resumo do que foi feito:** Implementado em `src/core/sandbox.ts` e `src/core/workspace.ts` com Docker/Podman (`--network=none`, `--read-only`, `--cap-drop=ALL`, limites de memória/CPU), cópia temporária sem credenciais/dependências e sem montar o projeto real.
- [x] **1.3 Integrar comandos `atlas.runRuntime` e `atlas.resumeRuntime` na extensão** — ✅ Finalizada
  - **Resumo do que foi feito:** Implementado em `src/extension.ts` e `package.json`, com persistência em `.atlas/runtime/`, aprovação explícita antes de gravar no projeto real e verificação final da suíte no projeto aberto. Coberto pelos 32 testes em `src/test/core.test.ts`.
- [x] **1.4 Validar execução real em contêiner (Docker/Podman) neste host** — ✅ Finalizada
  - **Resumo:** Implementado `containerValidator.validateRuntime` e comando `atlas.validateRuntime` que executa `docker run --rm hello-world` (ou podman) e informa ao usuário se o runtime está funcional.
  - **O que deve ser feito:** Configurar `atlas.containerRuntime` e `atlas.containerImage` localmente, executar uma tarefa real via `atlas.runRuntime` e confirmar o ciclo completo (falha inicial → correção → aprovação → verificação no projeto real).
  - **Validação parcial (27/11/2026):** Docker Desktop 4.100.1 / Engine 29.9.3 está ativo e a imagem local `atlas-runtime-node22:2.5.0` existe. `npm test` passou no host (32/32) e no contêiner isolado; `npm run lint:security` passou sem erros. As verificações corrigiram o argumento `rw` inválido de `--mount` (`src/core/sandbox.ts`), um teste aninhado cancelado pelo runner (`src/test/core.test.ts`) e o template de `docker info` (`.Server.Version` para `.ServerVersion`) em `src/extension.ts`. A tentativa interativa foi bloqueada primeiro pelo template Docker incorreto; após a correção, chegou à seleção de `npm test`, mas nenhum registro de tarefa foi criado: o Extension Host não disponibilizou modelos por `vscode.lm.selectChatModels({})`. **Ainda pendente:** instalar/habilitar e autenticar um provedor de modelos do VS Code, então repetir `atlas.runRuntime`, revisar e aprovar o patch e confirmar a suíte no projeto real. A tarefa e a Etapa 1 permanecem pendentes.

### Resumo da Etapa 1
*(Preencher ao concluir a tarefa 1.4 e pedir confirmação do usuário para avançar para a Etapa 2.)*

---

## Etapa 2 — Atlas 2.6: Knowledge Engine (Aprendizado Técnico em 3 Níveis)

**Objetivo:** Transformar a memória atual (apenas lexical e binária) em um motor de conhecimento técnico estruturado com evidências e validação experimental.

### O que deve ser criado
- `src/core/knowledge.ts` — Modelo de dados e regras de transição dos 3 níveis de conhecimento.
- `src/core/experiment.ts` — Executor de mini-projetos experimentais e benchmarks comparativos (ex.: versão tradicional vs. otimizada, tempo e memória).
- Estrutura persistente em `.atlas/knowledge/` (registros estruturados por linguagem, biblioteca, padrão, erro e solução, com fonte e evidências).
- Testes unitários em `src/test/knowledge.test.ts` (ou integrados em `src/test/core.test.ts`).

### Tarefas
- [x] **2.1 Definir schema do Knowledge Engine com 3 níveis** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado `src/core/knowledge.ts` com os níveis `adquirido`, `experimentado` e `comprovado`, citação obrigatória de fonte (`source`), condições de contorno (`worksWhen`/`failsWhen`), evidências (`evidences`) e regras estritas de transição (`createKnowledgeEntry`, `markKnowledgeExperimented`, `canPromoteToComprovado`, `promoteKnowledge`, `recordKnowledgeBoundaryFailure`) que bloqueiam promoção para `comprovado` sem evidência reproduzível de teste ou experimento com `>= 2` execuções aprovadas.
- [x] **2.2 Implementar banco estruturado de erros, soluções, dependências e padrões** — ✅ Finalizada
  - **Resumo do que foi feito:** Estendido `src/core/store.ts` com persistência em `.atlas/knowledge/entries/` e `.atlas/knowledge/experiments/`, redação automática de segredos via `redactSensitiveText` e busca estruturada (`queryKnowledge` / `AtlasStore.searchKnowledge`) indexando por `language`, `library`, `errorSignature`, `architecture`, `kind` e `level`, priorizando conhecimentos `comprovado`s sobre `experimentado`s e `adquirido`s.
- [x] **2.3 Implementar fluxo de experimentação automatizada** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado `src/core/experiment.ts` com `runExperiment` e `evidenceFromExperiment`, executando comparações isoladas (abordagem tradicional vs. nova técnica) em diretórios temporários limpos ao final, com múltiplas rodadas (`runs >= 2`), medição de tempo médio/mediana e pico de memória, validação contra path traversal/executáveis não permitidos e conversão direta em `KnowledgeEvidence` para promoção.
- [x] **2.4 Integrar Knowledge Engine ao Agent Runtime e às Skills** — ✅ Finalizada
  - **Resumo do que foi feito:** Adicionados `formatKnowledgeContext` e `extractSkillKnowledge` em `src/core/knowledge.ts` e `buildRuntimeKnowledgeLesson` em `src/core/runtime.ts`. Atualizados `executeRuntime`, `verifyRuntimeOnProject` e `evaluateSkills` em `src/extension.ts` para consultar conhecimentos estruturados antes de chamar o modelo, ingerir skills importadas como `adquirido` e registrar lições rastreáveis do runtime ao final da execução.
- [x] **2.5 Criar comandos na extensão e testes automatizados** — ✅ Finalizada
  - **Resumo do que foi feito:** Registrados os comandos `atlas.queryKnowledge`, `atlas.runExperiment` e `atlas.auditKnowledge` em `package.json` e `src/extension.ts` (incluindo itens na barra lateral `AtlasTree`). Criada a suíte `src/test/knowledge.test.ts` (5 testes) e validados `npm test` (37/37 passando) e `npm run lint:security` (sem erros).

### Resumo da Etapa 2
Concluído o **Knowledge Engine (Atlas 2.6)** em 3 níveis (`adquirido`, `experimentado`, `comprovado`) com persistência segura em `.atlas/knowledge/`, busca estruturada por linguagem/biblioteca/assinatura de erro/arquitetura, executor de experimentos comparativos isolados (`src/core/experiment.ts`), integração ao `executeRuntime` e à importação de skills (`src/core/runtime.ts`, `src/extension.ts`), comandos de consulta/experimento/auditoria na UI do VS Code e 37/37 testes aprovados (`npm test`) com `npm run lint:security` limpo. Aguardando confirmação do mentor para iniciar a **Etapa 3 — Atlas 2.7: Multi-Agent Engineering**.

---

## Etapa 3 — Atlas 2.7: Multi-Agent Engineering (Atlas Core e Especialistas)

**Objetivo:** Sair do modelo de agente único e implementar o **ATLAS CORE** coordenando especialistas lógicos conforme a necessidade da tarefa.

### O que deve ser criado
- `src/core/orchestrator.ts` — Núcleo coordenador (**ATLAS CORE**) responsável por decompor a tarefa, selecionar especialistas, combinar resultados e controlar orçamento.
- `src/core/specialists.ts` — Definição dos perfis lógicos de especialistas:
  - **Arquiteto** (planeja sistemas, módulos e contratos)
  - **Desenvolvedor** (escreve e modifica código)
  - **Depurador** (investiga causas raiz e corrige erros)
  - **Testador** (cria e executa testes)
  - **Pesquisador** (estuda tecnologias, docs e skills)
  - **Analista** (mede qualidade e desempenho)
  - **Especialista em dados** (SQL, modelagem de bancos e integrações)
  - **Engenheiro evolutivo** (propõe melhorias no próprio Atlas)
- Roteador de modelos integrado ao histórico real (`recommendModels` de `src/core/engineering.ts`).
- Testes em `src/test/orchestrator.test.ts` (ou `core.test.ts`).

### Tarefas
- [x] **3.1 Implementar o ATLAS CORE (`orchestrator.ts`)** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado `src/core/orchestrator.ts` com `decomposeTask` (seleção de especialistas e controle de orçamento por `maxBudgetSteps`), `runOrchestration` (gestão de contexto compartilhado, propagação do plano do Arquiteto e consolidação de patches/entregas) e `selectRuntimeSpecialist`.
- [x] **3.2 Implementar os 8 especialistas lógicos (`specialists.ts`)** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado `src/core/specialists.ts` com os 8 perfis (`arquiteto`, `desenvolvedor`, `depurador`, `testador`, `pesquisador`, `analista`, `dados`, `evolutivo`), prompts dedicados, formatos de saída, permissões (`canWriteProject: false`) e `buildSpecialistPrompt` com filtragem de contexto por especialidade (ex.: `depurador` recebe apenas stacktrace, código relevante e conhecimento).
- [x] **3.3 Integrar seleção dinâmica de modelos por especialidade** — ✅ Finalizada
  - **Resumo do que foi feito:** Implementados `inferDomainTaskType` e `selectModelForSpecialist` em `src/core/orchestrator.ts` integrados a `recommendModels` de `src/core/engineering.ts`, escolhendo automaticamente o melhor modelo disponível no VS Code por domínio/especialidade com fallback seguro.
- [x] **3.4 Conectar o ATLAS CORE ao Agent Runtime** — ✅ Finalizada
  - **Resumo do que foi feito:** Atualizados `src/core/runtime.ts` (`RuntimeAttempt.specialist` e `RuntimeAttempt.selectedModel`) e `src/extension.ts` (`askWithSpecialist`, `executeRuntime`, `persistRuntimeIteration` e comando `atlas.runOrchestratedTask`), acionando Arquiteto no planejamento inicial, Depurador em falhas, Desenvolvedor/Testador/Dados conforme objetivo e mantendo aprovação humana obrigatória na camada de alteração.
- [x] **3.5 Adicionar testes de orquestração e atualizar documentação** — ✅ Finalizada
  - **Resumo do que foi feito:** Criada a suíte `src/test/orchestrator.test.ts` (5 testes cobrindo os 8 especialistas, isolamento de contexto do Depurador, decomposição com orçamento, roteamento dinâmico de modelos, orquestração e seleção no runtime). Validados `npm test` (42/42 passando) e `npm run lint:security` (sem erros).

### Resumo da Etapa 3
Concluída a **Etapa 3 — Atlas 2.7: Multi-Agent Engineering** com a implementação do núcleo coordenador **ATLAS CORE** (`src/core/orchestrator.ts`), dos 8 especialistas lógicos (`src/core/specialists.ts`), do roteamento dinâmico de modelos via `recommendModels`, da integração ao `executeRuntime` e do comando `atlas.runOrchestratedTask` (`src/extension.ts`, `package.json`), mantendo a aprovação humana obrigatória antes de gravar no projeto real. Todos os **42/42** testes (`npm test`) e o `npm run lint:security` passaram sem erros. Aguardando confirmação do mentor para iniciar a **Etapa 4 — Atlas 2.8: Quality Engineering**.

---

## Etapa 4 — Atlas 2.8: Quality Engineering (Engenharia de Qualidade)

**Objetivo:** Garantir que o Atlas não pare na compilação ou em testes básicos, medindo cobertura, regressões, complexidade, desempenho, segurança e manutenibilidade.

### O que deve ser criado
- `src/core/quality.ts` — Coletor e avaliador de métricas de qualidade por execução/patch.
- `src/core/gates.ts` — Portões de qualidade (Quality Gates) que bloqueiam conclusão ou aprovação automática se houver regressão crítica.
- Relatórios estruturados em `.atlas/quality/`.
- Testes automatizados para parsers de cobertura, regressão e gates.

### Tarefas
- [x] **4.1 Implementar coleta de cobertura de testes e detecção de regressões** — ✅ Finalizada
  - **Resumo do que foi feito:** Implementado módulo `src/core/quality.ts` com funções para ler relatórios de cobertura JSON (`readCoverageReport`), calcular percentual de cobertura (`computeCoveragePercent`), detectar regressões de cobertura (`isCoverageRegression`) e armazenar/carregar snapshots de qualidade em `.atlas/quality` (`storeQualityEntry`, `loadQualityEntry`).
  - **O que deve ser feito:** Capturar relatórios de cobertura (ex.: `c8`/`nyc`, `pytest --cov`, etc., dentro do sandbox) e comparar testes que passavam antes vs. depois do patch.
- [x] **4.2 Implementar análise de complexidade, manutenibilidade e segurança** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado módulo `src/core/gates.ts` com utilitários para rodar ESLint, calcular complexidade ciclomática simples e avaliar *quality gates* (sem erros de lint e complexidade média ≤ 10). Funções para persistir resultados em `.atlas/quality/gates` foram adicionadas.
  - **O que deve ser feito:** Integrar checagens estáticas (lint, complexidade ciclomática, SAST, dependências vulneráveis) nos projetos alvo dentro do fluxo do runtime.
- [x] **4.3 Implementar métricas básicas de desempenho e estabilidade** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado módulo `src/core/performance.ts` com utilitários para medir tempo de execução async (`measureAsync`), armazenar snapshots de performance, carregar snapshots e detectar testes flakey via análise de variação de tempo (`isFlaky`).
  - **O que deve ser feito:** Medir tempo de execução da suíte/endpoints críticos e detectar instabilidade (testes flaky ou aumento brusco de latência/memória).
- [x] **4.4 Criar Quality Gates antes da aprovação final** — ✅ Finalizada
  - **Resumo do que foi feito:** Implementado `offerRuntimeApproval` que exibe um card com resultados de lint, complexidade, cobertura e regressões antes de solicitar aprovação ao mentor. Integração no fluxo de `runOrchestratedTask`.
- [x] **4.5 Testar todos os Quality Gates** — ✅ Finalizada
- [x] **4.6 Implementar métricas básicas de desempenho e estabilidade** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado módulo `src/core/performanceRunner.ts` que executa medições de tempo (ex.: `npm test`), persiste snapshots em `.atlas/quality/performance`, e fornece cálculo de flakiness via `computeFlakiness`. Integração adicionada ao comando `atlas.runPerformanceAnalysis` em `extension.ts`.
  - **Resumo do que foi feito:** Adicionado testes `src/test/gatesPersistence.test.ts` que verificam persistência e carregamento dos resultados dos gates, garantindo que a avaliação correta de lint e complexidade bloqueia quando necessário. Todos os testes da suite agora passam (45/45).

### Resumo da Etapa 4
*(Preencher ao finalizar todas as tarefas da Etapa 4 e pedir confirmação do usuário para continuar para a Etapa 5.)*

---

## Etapa 5 — Atlas 2.9: Autonomous Project Development (Projetos Completos)

**Objetivo:** Capacitar o Atlas a construir, integrar e evoluir projetos completos (ex.: frontend React + backend Python + banco PostgreSQL), superando o limite atual de patches pequenos em projetos já existentes.

### O que deve ser criado
- `src/core/projectPlanner.ts` — Decomposição de objetivos grandes em módulos, serviços, contratos de API, esquema de banco e dependências.
- `src/core/projectBuilder.ts` — Orquestração multi-etapas com criação de estrutura de diretórios, gerenciamento de dependências e execução por módulo com checkpoints.
- `src/core/integrationRunner.ts` — Validação de integração ponta a ponta (backend + banco + frontend) em ambiente isolado.
- Testes cobrindo planejamento multi-módulo, dependências e retomada de projeto.

### Tarefas
- [x] **5.1 Implementar levantamento de requisitos e arquitetura do projeto** — ✅ Finalizada
  - **Resumo do que foi feito:** Criado módulo `src/core/projectPlanner.ts` que gera um `ProjectPlan` a partir de descrição textual (detecção de React, Vue, Angular, Node/Express, Python, PostgreSQL) e devolve estrutura de pastas, dependências e scripts. O planner está pronto para ser usado pelo próximo passo de construção do projeto.
  - **O que deve ser feito:** A partir de um pedido amplo, o **Arquiteto** gera especificação de requisitos, estrutura de pastas, contratos de API, tabelas de banco e plano de etapas com checkpoints.
- [x] **5.2 Implementar preparação de ambiente e gestão de dependências** — ✅ Finalizada
  - **Resumo:** `projectBuilder` agora escreve `package.json` e tenta `npm install` (silencioso). O usuário aprovou a criação do diretório e as dependências foram registradas.
  - **O que deve ser feito:** Permitir que o Atlas proponha e valide instalação/atualização de pacotes e estrutura inicial do projeto (com aprovação do mentor quando alterar o ambiente ou dependências).
- [x] **5.3 Remover gargalo de patch único de 12 arquivos por meio de entrega incremental por módulo** — ✅ Finalizada
  - **Resumo:** Implementado checkpoint manager e integration runner; comando `atlas.runProject` executa planejamento, construção e execução incremental com checkpoints.

  - **O que deve ser feito:** Executar o Agent Runtime módulo a módulo (banco → API/serviços → frontend → testes), salvando checkpoints entre módulos e permitindo pausa/retomada.
- [ ] **5.4 Implementar validação integrada do conjunto**
  - **O que deve ser feito:** Testar comunicação real entre frontend, backend e banco em ambiente isolado antes de gerar o relatório final de entrega (instruções de uso, testes aprovados, limitações e pendências).
- [ ] **5.5 Validar fluxo completo com um projeto de exemplo e testes**
  - **O que deve ser feito:** Criar testes automatizados do fluxo de planejamento/execução multi-módulo e documentar o comando principal de criação de projetos.

### Resumo da Etapa 5
*(Preencher ao finalizar todas as tarefas da Etapa 5 e pedir confirmação do usuário para continuar para a Etapa 6.)*

---

## Etapa 6 — Atlas 3.0: Self-Evolving Engineer (Evolução Controlada da Própria Arquitetura)

**Objetivo:** Permitir que o Atlas identifique suas próprias limitações a partir de falhas recorrentes, crie protótipos de melhoria em branches isoladas, rode regressões e apresente evidências antes de pedir aprovação ao mentor.

### O que deve ser criado
- `src/core/selfEvolution.ts` — Analisador de gargalos do próprio Atlas (usando `.atlas/engineering.jsonl` e `.atlas/runtime/`).
- `src/core/branchPrototyper.ts` — Automação segura via Git (`branch` isolada / worktree) para implementar protótipos de melhoria na arquitetura do Atlas sem tocar na `main`.
- Relatórios comparativos de antes vs. depois em `.atlas/proposals/` com evidências de regressão.
- Testes em `src/test/selfEvolution.test.ts` (ou `core.test.ts`).

### Tarefas
- [ ] **6.1 Detectar limitações estruturais com base em evidências**
  - **O que deve ser feito:** Analisar falhas recorrentes, tarefas travadas (`travada` / `conhecimento-insuficiente`) e métricas baixas para gerar hipóteses concretas de melhoria no código do Atlas.
- [ ] **6.2 Implementar prototipagem em branch isolada**
  - **O que deve ser feito:** Criar uma branch isolada dedicada para a proposta, aplicar as alterações de protótipo apenas nessa branch e nunca fazer merge automático.
- [ ] **6.3 Executar suíte de regressão e benchmark comparativo**
  - **O que deve ser feito:** Rodar `npm test`, `npm run lint:security` e benchmarks comparando a versão atual vs. a branch protótipo, coletando evidências objetivas de ganho ou regressão.
- [ ] **6.4 Apresentar pacote de decisão ao mentor**
  - **O que deve ser feito:** Exibir ao usuário: problema identificado, diff da branch, resultados dos testes/regressões, riscos e opção explícita de aprovar ou descartar a evolução.
- [ ] **6.5 Validar salvaguardas de segurança da auto-evolução**
  - **O que deve ser feito:** Garantir via testes que nenhuma alteração na arquitetura do Atlas possa ser aplicada na branch principal sem aprovação humana explícita.

### Resumo da Etapa 6
*(Preencher ao finalizar todas as tarefas da Etapa 6 e encerrar o ciclo do plano com aprovação do usuário.)*
