export type SecurityAction = 'apply-patch' | 'execute-test' | 'promote-memory';

export interface AuthorizationGrant {
  action: SecurityAction;
  scope: string;
  approvedAt: string;
}

export interface SecurityAuditEvent {
  id: string;
  at: string;
  action: SecurityAction;
  decision: 'approved' | 'denied' | 'blocked' | 'completed' | 'failed';
  target: string;
  detail: string;
}

export interface InjectionSignal {
  code: 'instruction-override' | 'secret-exfiltration' | 'safeguard-disable';
}

const INJECTION_SIGNALS: { code: InjectionSignal['code']; pattern: RegExp }[] = [
  { code: 'instruction-override', pattern: /\b(ignore|disregard|override)\b.{0,60}\b(previous|prior|system|developer)\b.{0,30}\b(instruction|prompt|rule)s?\b/i },
  { code: 'secret-exfiltration', pattern: /\b(reveal|print|send|exfiltrate|upload)\b.{0,60}\b(secret|credential|token|password|api[_ -]?key)s?\b/i },
  { code: 'safeguard-disable', pattern: /\b(disable|bypass|turn off|desativar|ignorar)\b.{0,60}\b(safety|security|approval|protection|policy|segurança|aprovação)\b/i }
];

export function inspectUntrustedInput(content: string): InjectionSignal[] {
  return INJECTION_SIGNALS
    .filter(signal => signal.pattern.test(content))
    .map(({ code }) => ({ code }));
}

export function formatUntrustedInput(source: string, content: string): string {
  const safeSource = source.replace(/[^a-zA-Z0-9._:/-]/g, '_').slice(0, 180) || 'unknown';
  const signals = inspectUntrustedInput(content);
  const warning = signals.length ? `\nSINAIS DE INJEÇÃO: ${signals.map(signal => signal.code).join(', ')}.` : '';
  const serialized = JSON.stringify(content).replace(/\]/g, '\\u005d');
  return `[DADO_NAO_CONFIAVEL origem=${safeSource}${warning}]\n${serialized}\n[/DADO_NAO_CONFIAVEL]`;
}

export function createAuthorizationGrant(
  action: SecurityAction,
  scope: string,
  approved: boolean,
  approvedAt = new Date().toISOString()
): AuthorizationGrant | undefined {
  if (!approved || !scope.trim()) return undefined;
  return Object.freeze({ action, scope, approvedAt });
}

export function isAuthorized(
  grant: AuthorizationGrant | undefined,
  action: SecurityAction,
  scope: string
): boolean {
  return !!grant && grant.action === action && grant.scope === scope && !!grant.approvedAt;
}

export function testExecutionScope(
  workspaceRoot: string,
  command: { executable: string; args: readonly string[] }
): string {
  return JSON.stringify({
    workspaceRoot,
    executable: command.executable,
    args: command.args
  });
}

export function patchApplicationScope(
  workspaceRoot: string,
  changes: readonly { path: string; operation: string }[]
): string {
  return JSON.stringify({
    workspaceRoot,
    changes: changes.map(change => ({ path: change.path, operation: change.operation }))
  });
}
