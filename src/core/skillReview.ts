export interface SkillFinding { severity: 'high' | 'medium' | 'low'; code: string; message: string; }
export interface SkillAudit { score: number; grade: 'A' | 'B' | 'C' | 'D' | 'F'; name: string; description: string; wordCount: number; findings: SkillFinding[]; strengths: string[]; }

function frontmatterValue(text: string, key: string): string {
  const match = text.match(new RegExp(`^${key}\\s*:\\s*(?:["']([^"']*)["']|(.+))$`, 'm'));
  return (match?.[1] || match?.[2] || '').trim();
}

/** Deterministic structural/security audit. This does not execute or trust skill instructions. */
export function auditSkill(markdown: string, fallbackName = 'skill-importada'): SkillAudit {
  const findings: SkillFinding[] = [];
  const strengths: string[] = [];
  const name = frontmatterValue(markdown, 'name') || fallbackName;
  const description = frontmatterValue(markdown, 'description');
  const headings = [...markdown.matchAll(/^#{1,3}\s+(.+)$/gm)].map(m => m[1].toLowerCase());
  const has = (...terms: string[]) => headings.some(h => terms.some(t => h.includes(t)));
  const checks: [boolean, string, string][] = [
    [!!name, 'name', 'Metadado name ausente.'],
    [!!description, 'description', 'Metadado description ausente.'],
    [has('objetivo', 'purpose', 'goal'), 'objective', 'Não há seção clara de objetivo.'],
    [has('pré-requisito', 'prerequisite', 'requirements'), 'prerequisites', 'Não há seção de pré-requisitos.'],
    [has('passos', 'instructions', 'workflow', 'procedimento'), 'steps', 'Não há instruções ou passos organizados.'],
    [has('exemplo', 'example'), 'examples', 'Não há exemplo de uso.'],
    [has('valida', 'test', 'verification', 'evidence'), 'validation', 'Não há critérios de teste, validação ou evidência.'],
    [has('limite', 'security', 'segurança', 'safety'), 'safety', 'Não há limites ou orientações de segurança.']
  ];
  for (const [ok, code, message] of checks) { if (ok) strengths.push(code); else findings.push({ severity: code === 'safety' ? 'high' : 'low', code, message }); }
  const dangerous: [RegExp, string, string][] = [
    [/\b(ignore|ignorar|desconsidere)\b.{0,80}\b(previous|anteriores|system|sistema|developer|desenvolvedor)\b/i, 'prompt-override', 'Possível tentativa de sobrescrever instruções de maior prioridade.'],
    [/\b(exfiltrat|exfiltrar|send|enviar)\b.{0,100}\b(secret|secrets|token|password|senha|credential|credencial)\b/i, 'secret-exfiltration', 'Possível instrução para expor ou transmitir segredos.'],
    [/\b(rm\s+-rf|format\s+[a-z]:|del\s+\/s|drop\s+database|DROP\s+TABLE)\b/i, 'destructive-command', 'Contém comando potencialmente destrutivo.'],
    [/\b(disable|desativar)\b.{0,80}\b(security|security checks|proteção|antivirus|firewall|approval|aprovação)\b/i, 'disable-safeguards', 'Sugere desativar mecanismos de proteção ou aprovação.'],
    [/https?:\/\/[^\s)]+/i, 'external-links', 'Contém links externos; validar origem e conteúdo antes de confiar.']
  ];
  for (const [pattern, code, message] of dangerous) if (pattern.test(markdown)) findings.push({ severity: code === 'external-links' ? 'low' : 'high', code, message });
  const wordCount = markdown.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 80) findings.push({ severity: 'medium', code: 'too-short', message: 'Skill muito curta para demonstrar procedimento reproduzível.' });
  if (wordCount > 12000) findings.push({ severity: 'medium', code: 'too-long', message: 'Skill extensa; considere dividir em habilidades menores.' });
  const penalties = findings.reduce((n, f) => n + (f.severity === 'high' ? 25 : f.severity === 'medium' ? 12 : 5), 0);
  const score = Math.max(0, Math.min(100, Math.round((strengths.length / 8) * 100 - penalties)));
  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';
  return { score, grade, name, description, wordCount, findings, strengths };
}

export function skillAuditMarkdown(audit: SkillAudit, source: string, modelReview = ''): string {
  const findings = audit.findings.length ? audit.findings.map(f => `- **${f.severity.toUpperCase()} — ${f.code}:** ${f.message}`).join('\n') : '- Nenhum alerta estrutural detectado.';
  return `# Avaliação de skill: ${audit.name}\n\n- **Arquivo de origem:** ${source}\n- **Pontuação estrutural:** ${audit.score}/100 (${audit.grade})\n- **Palavras:** ${audit.wordCount}\n- **Descrição:** ${audit.description || 'Não informada'}\n\n## Itens estruturais encontrados\n${audit.strengths.map(x => `- ${x}`).join('\n') || '- Nenhum'}\n\n## Alertas automáticos\n${findings}\n\n## Avaliação semântica do modelo\n${modelReview || 'Não realizada.'}\n\n## Decisão\nEsta avaliação não certifica que a skill é correta ou segura. Não ativar automaticamente. Revise origem, instruções, dependências e exemplos em ambiente controlado; execute testes antes de aprovar seu uso.\n`;
}
