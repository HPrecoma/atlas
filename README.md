# Atlas 2.5 — Agent Runtime

Extensão nativa do VS Code, sem frontend web separado. Release 2.5.0.

## Atlas 2.5 — motor de execução

O comando **Atlas: Executar tarefa no runtime do agente** mantém uma tarefa ativa e repete o ciclo desenvolver → executar a suíte em cópia temporária dentro de contêiner → observar a evidência → corrigir. O projeto real só é alterado depois que a suíte passa e o mentor aprova. A tarefa só fica concluída quando essa mesma suíte passa novamente em uma cópia atualizada do projeto.

Três autonomias:

- **Raciocínio:** planeja e decide o próximo passo sem perguntar cada detalhe.
- **Experimentação:** aplica o patch em cópia temporária e roda executor detectado em Docker/Podman, sem rede e com limites de recursos. Sem runtime ou imagem local configurados, não executa.
- **Alteração:** grava no projeto aberto somente com aprovação explícita.

O runtime para quando a mesma falha se repete três vezes, quando duas iterações seguidas não produzem resultado verificável, quando acaba o orçamento (`atlas.maxRuntimeIterations`) ou quando a execução é cancelada. **Atlas: Retomar runtime do agente** continua uma tarefa interrompida ou a aprovação pendente. Tarefa travada ou sem conhecimento suficiente não é retomada sozinha.

A validação de caminho rejeita `../` e `..\` antes de gravar ou copiar arquivos. Arquivos novos podem ficar em pastas que o runtime cria na cópia e, depois da aprovação, no projeto. Link simbólico continua recusado.

## Novidades

- Memória pesquisável por relevância lexical; conhecimentos verificados e experiências candidatas são apresentados separadamente.
- Checkpoints persistentes em `.atlas/sessions/` permitem pausar e retomar tarefas no mesmo workspace.
- Etapas podem propor conjuntos de até 12 arquivos, com revisão de diff e uma aprovação explícita para aplicar o conjunto.
- Suporte a atualização de arquivos existentes e criação de novos arquivos em pastas já existentes. Remoção de arquivos não é permitida pelo agente.
- Skills versionadas em `.atlas/skills/<skill>/SKILL-vN.md`, com ponteiro `LATEST.txt`; versões anteriores são preservadas.
- Reflexão pós-etapa registra hipótese, evidência, falha e lição candidata.

## Segurança e limites

- Cada conjunto de alterações exige aprovação humana. O runtime cria apenas as pastas-pai do patch aprovado e recusa links simbólicos.
- Sugestões do modelo nunca concedem permissões. Comandos arbitrários de shell sugeridos pelo modelo são recusados; somente runners de teste reconhecidos podem ser solicitados, com aprovação explícita.
- A validação de caminho impede traversal lexical, mas não substitui revisão de links simbólicos, permissões do sistema e conteúdo do patch.
- Arquivos do workspace, skills, conversas importadas, diagnósticos, resultados de ferramentas e memórias são enquadrados como dados não confiáveis. Heurísticas sinalizam alguns padrões de prompt injection, mas não provam segurança nem autorizam ações.
- A API `vscode.LanguageModelChatMessage` disponível nesta extensão oferece papéis `User` e `Assistant`, sem papel `System`. Portanto, instruções internas e conteúdo delimitado ainda são enviados em mensagens do tipo User; os delimitadores ajudam o modelo, mas a autorização confiável é aplicada no código.
- Aprendizados novos são candidatos; sua promoção exige ação explícita do usuário. Textos persistidos passam por redação de padrões comuns de segredos e são novamente tratados como dados não confiáveis quando recuperados.
- A trilha `.atlas/security.jsonl` registra aprovações, bloqueios e resultados, sem armazenar conteúdo dos patches nem saídas completas. Ela é local e editável por quem controla o workspace; não é armazenamento inviolável.
- A execução de testes requer `atlas.containerRuntime` (`auto`, `docker` ou `podman`) e `atlas.containerImage` apontando para imagem local, confiável e compatível. O Atlas não baixa imagens automaticamente e falha fechado se runtime/imagem não estiverem disponíveis.
- Testes executam em cópia temporária que exclui nomes comuns de credenciais, com rede desativada, filesystem base do contêiner somente leitura, capacidades removidas e limites de recursos; a cópia montada é gravável e descartada depois. Isso não detecta todo segredo hardcoded. A cópia não contém `node_modules`; a imagem precisa fornecer dependências compatíveis. O projeto original nunca é montado no contêiner.
- A aprovação de patch mantém as alterações no workspace não salvas, permitindo revisão e Undo do VS Code; o Atlas não publica em produção.
- O Atlas é uma extensão local e herda a identidade/permissões do VS Code e do sistema operacional. Não implementa login próprio, MFA, perfis, RBAC multiusuário ou isolamento entre usuários/projetos.
- A verificação automatizada usa compilação TypeScript, testes de regressão, regras SAST do `eslint-plugin-security` e `npm audit` para dependências. Esses scanners têm cobertura limitada; ausência de alertas não prova segurança.
- A memória é local ao projeto; não é treinamento de pesos do modelo. É recuperação de experiências registradas.
- O VS Code não expõe uma API universal para ler automaticamente históricos privados de todas as extensões de IA. O Atlas usa modelos disponibilizados via `vscode.lm` e importação manual.
- A memória lexical não é busca semântica por embeddings; resultados são ordenados por correspondência de termos.
- Checkpoints retomam no início da próxima etapa não concluída; não restauram processos de terminal nem aplicam novamente alterações anteriores.

| Camada | Estado no Atlas |
| --- | --- |
| Identidade | Extensão local; herda a conta/permissões do VS Code e do SO. Sem MFA ou RBAC próprio. |
| Entradas | Dados externos são delimitados e sinais comuns de injeção são sinalizados; heurística não é barreira de autorização. |
| Memória | Novos registros começam como candidatos; promoção exige ação humana; textos são redigidos e rotulados como dados. |
| Políticas | O código exige grants explícitos vinculados a ação e escopo; o modelo não pode criá-los. |
| Ferramentas | Patches e runners detectados são ações distintas; shell arbitrário proposto pelo modelo é negado. |
| Execução | Docker/Podman com rede desligada e limites; sem runtime ou imagem local, sem execução. |
| Código | Compilação TypeScript, regressões, regras SAST do ESLint Security e auditoria de dependências npm. |
| Publicação | Aprovação humana para aplicar patches; sem publicação automática ou acesso de produção. |
| Auditoria | Eventos locais de autorização e execução em `.atlas/security.jsonl`; log não é imutável nem rollback automático. |

Para habilitar execução, instale e configure manualmente um runtime de contêiner e uma imagem pré-carregada com o runtime de linguagem e dependências do projeto. Imagens não são baixadas pelo Atlas. A compatibilidade varia por linguagem, imagem e dependências nativas; resultados inconclusivos não contam como aprovação.

Verificações locais: `npm test`, `npm run lint:security` e `npm run audit:dependencies`.

## Instalação

`Ctrl+Shift+X` → menu `...` → **Install from VSIX...** → selecione o pacote `atlas-2-engenheiro-2.5.0.vsix` gerado por `npm run package`.

## Comandos novos

- **Atlas: Retomar tarefa interrompida**
- **Atlas: Pesquisar memória por assunto**

## Build e testes

```bash
npm install
npm test
npm run package
```


## Atlas 2.2 — Auditoria de skills externas

Use **Atlas: Importar e avaliar skills de programação** na paleta de comandos ou na barra lateral. Selecione arquivos Markdown ou pastas que contenham `SKILL.md`. O Atlas importa até 50 skills por lote (128 KB por arquivo, profundidade máxima 5), faz auditoria estrutural local e solicita ao modelo selecionado uma revisão semântica.

As skills importadas ficam em `.atlas/skills/library/` e os relatórios em `.atlas/skill-reviews/`. A pontuação automática avalia estrutura e sinais de risco; não comprova correção técnica. O modelo também pode errar. **Nenhuma skill é ativada ou incorporada automaticamente ao prompt operacional.** Revise a origem, licenças, comandos, dependências e compatibilidade; teste em projeto isolado antes de aprovar uso. O Atlas não consegue garantir a leitura de históricos privados de outras extensões de IA.

## Atlas 2.3 — ciclo de engenharia baseado em evidências

Novos comandos: desempenho de engenharia, criação de testes de competência, comparação de estratégias/modelos, recomendação de modelo por tipo de tarefa, detecção de skills desatualizadas e propostas de melhoria arquitetural. O histórico é persistido em `.atlas/engineering.jsonl`; planos de teste e propostas ficam em `.atlas/competency-tests/` e `.atlas/proposals/`.

A taxa de sucesso só considera resultados explicitamente avaliados. Eventos sem execução ou sem resultado observável permanecem como desconhecidos. A recomendação de modelo exige pelo menos três avaliações concluídas para o tipo de tarefa e usa um limite estatístico conservador. Skills são sinalizadas por idade da revisão e data de modificação da origem. Melhorias arquiteturais são apenas propostas: o Atlas não altera sua própria extensão sem aprovação humana.


## Atlas 2.4 — Motor de autoaperfeiçoamento verificável

A versão 2.4 fecha o ciclo operacional com quatro recursos:

- **Testes específicos executáveis:** o Atlas analisa métricas, competências fracas, reincidências e código existente; propõe arquivos de teste completos, pede aprovação para gravar e pode executar um runner detectado.
- **Benchmark de estratégias:** gera quatro patches para a mesma tarefa, mantendo o modelo e a suíte de testes constantes. Cada patch é aplicado a uma cópia temporária do projeto e recebe resultado real da execução.
- **Benchmark de modelos:** submete a mesma tarefa e suíte a 2–4 modelos, testa cada patch em cópia temporária e registra sucesso/falha/inconclusivo por tipo de tarefa.
- **Ciclo de engenharia:** conduz testes, benchmarks, proposta arquitetural e relatório, com confirmações em cada etapa.

### Novos comandos

- **Atlas: Benchmark real de modelos com testes**
- **Atlas: Executar ciclo completo de autoaperfeiçoamento**
- **Atlas: Comparar estratégias e modelos** (agora executa patches em cópias temporárias e compara a mesma suíte)
- **Atlas: Criar testes de competência** (agora propõe arquivos reais e pode executá-los)

### Como funciona a seleção de modelos

A recomendação usa resultados concluídos e exige pelo menos três avaliações por modelo e tipo de tarefa. O ranking usa limite inferior de Wilson, mais conservador com amostras pequenas. O histórico é local ao workspace e não representa um ranking universal. Resultados inconclusivos não contam como sucesso nem falha.

### Segurança e limitações

O Atlas não executa comandos arbitrários fornecidos pelo modelo. Detecta runners conhecidos no projeto e pede confirmação explícita antes da execução. Benchmarks aplicam patches em cópias temporárias, sem modificar os arquivos originais. **Essas cópias não são sandbox de sistema operacional:** scripts de teste do projeto podem acessar rede, processos ou arquivos externos. Execute somente projetos confiáveis. Alterações na própria arquitetura continuam sendo propostas e dependem de aprovação humana.
