## 2.5.0 — Agent Runtime
- Conteúdo de workspace, memória, skills importadas, diagnósticos e saídas externas agora é delimitado como dado não confiável; sinais heurísticos de prompt injection não concedem permissões.
- Autorizações de patch, promoção de memória e execução de testes são vinculadas por código à ação/escopo e registradas em `.atlas/security.jsonl`.
- Comandos arbitrários sugeridos pelo modelo deixaram de executar no host; somente runners detectados podem ser autorizados.
- Execução de testes agora exige Docker/Podman e uma imagem local configurada, roda em cópia temporária sem rede e com limites de recursos, e falha fechado sem isolamento.
- Cópias de execução excluem dados de dependências, credenciais comuns, diretórios do Atlas e links simbólicos; aprendizados persistidos recebem redação adicional de segredos comuns.
- O Atlas continua sem autenticação própria, MFA ou RBAC multiusuário. Inclui regras SAST do ESLint Security e auditoria npm, sem alegar cobertura completa.
- A API do VS Code disponível não oferece papel System para mensagens de modelo; instruções e conteúdo delimitado ainda trafegam como User, e permissões sensíveis são verificadas independentemente no código.
- Correção da validação de caminho: `../` e `..\` deixam de ser aceitos no Windows.
- Tarefa ativa em `.atlas/runtime/`, com orçamento de iterações, última evidência, próximo passo e motivo de parada.
- Loop de raciocínio e experimentação: o modelo propõe um patch, a suíte detectada roda numa cópia temporária e a evidência volta para a correção seguinte.
- Parada quando a mesma falha se repete, quando duas iterações não produzem resultado verificável, quando o orçamento acaba ou quando o mentor interrompe.
- Alteração do projeto real somente depois que a suíte passa e o mentor aprova. A tarefa só é concluída quando a mesma suíte passa no projeto aberto. Falha nessa verificação mantém a tarefa retomável.
- Pastas-pai ausentes são criadas na cópia temporária e, só depois da aprovação, no projeto real. Link simbólico continua recusado.
- Testes exigem runtime Docker/Podman e imagem local configurada; executam em contêiner sem rede, com limites e cópia temporária, e falham fechado sem isolamento. A execução real em contêiner não foi validada neste host.

## 2.2.0
- Importação de skills Markdown por arquivos ou pastas.
- Auditoria estrutural determinística com pontuação, critérios ausentes e alertas de segurança.
- Avaliação semântica pelo modelo selecionado, tratando skill como conteúdo não confiável.
- Biblioteca de skills importadas e relatórios persistidos em .atlas; nenhuma skill é ativada automaticamente.
- Limites de importação: 50 arquivos, 128 KB por arquivo, profundidade 5; ignora symlinks e pastas de dependências/build.

# Changelog

## 2.1.0 — 2026-11-24
- Memória com recuperação por relevância lexical e separação explícita entre registros verificados e candidatos.
- Checkpoints persistentes, pausa e retomada de tarefas.
- Patches multi-arquivo com atualização/criação, revisão individual dos diffs e aprovação do conjunto.
- Skills versionadas sem sobrescrever versões anteriores.
- Reflexão pós-etapa com registro de evidências e falhas.

## 2.0.0 — 0.2.0
- Primeiro ciclo de desenvolvimento assistido e comparação de modelos.

## 2.3.0 — Engenharia orientada por evidências
- Registro persistente de eventos de tarefa, estratégia, modelo, teste e revisão de engenharia em `.atlas/engineering.jsonl`.
- Painel de métricas por competência: tentativas, sucessos, falhas, taxa de sucesso e erros reincidentes; resultados desconhecidos não contam como sucesso.
- Geração de planos de testes de competência orientados por lacunas observadas, salvos para revisão em `.atlas/competency-tests/`.
- Comparação de estratégias entre modelos disponibilizados pelo VS Code, com avaliação humana baseada em evidência real.
- Recomendação de modelo por tipo de tarefa somente quando há pelo menos duas avaliações concluídas por modelo.
- Detecção de skills que nunca foram revisadas, tiveram origem modificada após a revisão ou ultrapassaram a idade configurada.
- Propostas de melhoria da arquitetura salvas em `.atlas/proposals/`; nenhuma alteração arquitetural é aplicada automaticamente.
- Limitação: testes propostos não são execução automática; resultados sem evidência permanecem desconhecidos.


## 2.4.0 — Motor de autoaperfeiçoamento verificável
- Criação de arquivos de teste reais com base nas competências fracas, erros reincidentes e código do workspace; exige aprovação antes de gravar.
- Detecção de executores convencionais (script `test` do package.json, pytest, cargo test, go test, dotnet test, Maven e Gradle); execução individual exige aprovação e registra saída/código de resultado.
- Benchmark de quatro estratégias com o mesmo modelo e a mesma suíte: cada patch é aplicado em cópia temporária do projeto e os testes são executados para comparar resultados.
- Benchmark de 2 a 4 modelos com a mesma tarefa e suíte, execução em cópias temporárias e registro de resultados por modelo/tipo de tarefa.
- Recomendação de modelos exige ao menos três avaliações concluídas e ordena por limite inferior de Wilson, reduzindo a confiança artificial em amostras pequenas.
- Comando de ciclo completo que conduz geração/execução de testes, benchmark de estratégias, benchmark de modelos, proposta arquitetural e relatório. Cada etapa mantém confirmação humana.
- Nenhuma alteração arquitetural é aplicada automaticamente.
- Limite: as cópias temporárias isolam os arquivos do workspace original, mas não constituem sandbox de sistema operacional; scripts do projeto podem ter efeitos externos. Execute apenas projetos confiáveis e leia as confirmações.
