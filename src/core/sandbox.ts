import * as path from 'node:path';

export type ContainerRuntime = 'docker' | 'podman';

export interface SandboxCommand {
  runtime: ContainerRuntime;
  image: string;
  workspacePath: string;
  executable: string;
  args: readonly string[];
}

export function buildSandboxCommand(input: SandboxCommand): { executable: string; args: string[] } {
  const resolvedWorkspace = path.resolve(input.workspacePath);
  if (!path.isAbsolute(resolvedWorkspace) || resolvedWorkspace.includes(',')) {
    throw new Error('O caminho do workspace não pode ser montado com segurança no contêiner.');
  }
  const workspacePath = resolvedWorkspace.replace(/\\/g, '/');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/:@+-]{0,255}$/.test(input.image)) {
    throw new Error('A imagem do contêiner está ausente ou contém caracteres inválidos.');
  }
  if (!/^[a-zA-Z0-9._+-]+$/.test(input.executable) || input.args.some(arg => arg.includes('\0'))) {
    throw new Error('O comando de teste contém argumentos inválidos.');
  }

  const args = [
    'run',
    '--rm',
    '--pull=never',
    '--network=none',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--pids-limit=128',
    '--memory=1g',
    '--cpus=2',
    '--user=1000:1000',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--mount',
    `type=bind,source=${workspacePath},target=/workspace`,
    '--workdir',
    '/workspace',
    input.image,
    containerExecutable(input.executable),
    ...input.args
  ];
  return { executable: input.runtime, args };
}

export function getContainerCandidates(preference: 'auto' | ContainerRuntime): ContainerRuntime[] {
  return preference === 'auto' ? ['docker', 'podman'] : [preference];
}

export function containerExecutable(command: string): string {
  if (command === 'python') return 'python3';
  if (command === 'mvn.cmd') return 'mvn';
  if (command === 'gradlew.bat') return './gradlew';
  return command;
}
