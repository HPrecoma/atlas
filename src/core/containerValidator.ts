// src/core/containerValidator.ts
import { execSync } from 'node:child_process';
import { ContainerRuntime } from './sandbox';

/**
 * Attempts to run a minimal container (hello-world) with the given runtime.
 * Returns true if the container runs and prints the expected message.
 */
export function validateRuntime(runtime: ContainerRuntime): boolean {
  try {
    const cmd = runtime === 'docker' ? 'docker' : 'podman';
    // Pull may be needed; use --rm to ensure cleanup.
    const out = execSync(`${cmd} run --rm hello-world`, { stdio: 'pipe' }).toString();
    return out.includes('Hello from Docker!') || out.includes('Hello from Podman');
  } catch {
    return false;
  }
}
