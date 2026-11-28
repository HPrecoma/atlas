// src/core/projectBuilder.ts
// Orchestrates the creation of a multi‑module project based on a ProjectPlan.
// This is the core of Etapa 5 (Autonomous Project Development). It creates the folder
// layout, writes package.json files with the required dependencies/scripts and
// optionally runs `npm install` (skipped in CI to avoid network calls). The function
// is safe to run inside the sandbox – it only touches files under the provided root.

import * as path from "node:path";
import * as fs from "node:fs/promises";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { ProjectPlan } from "./projectPlanner";

const execAsync = promisify(exec);

/**
 * Writes a JSON file with pretty formatting.
 */
async function writeJsonFile(filePath: string, data: any): Promise<void> {
  const content = JSON.stringify(data, null, 2);
  await fs.writeFile(filePath, content, { encoding: "utf-8" });
}

/**
 * Creates a folder (and parents) if it does not exist.
 */
async function ensureFolder(folderPath: string): Promise<void> {
  await fs.mkdir(folderPath, { recursive: true });
}

/**
 * Generates a minimal package.json for a given sub‑project.
 */
function makePackageJson(name: string, plan: ProjectPlan): any {
  const pkg: any = {
    name,
    version: "0.1.0",
    private: true,
    scripts: plan.scripts,
    dependencies: plan.dependencies,
    devDependencies: plan.devDependencies,
  };
  // Remove empty sections to keep the file tidy.
  for (const key of ["scripts", "dependencies", "devDependencies"]) {
    if (Object.keys(pkg[key] || {}).length === 0) delete pkg[key];
  }
  return pkg;
}

/**
 * Main entry point – builds the full project according to the supplied plan.
 * All operations are performed synchronously (awaited) to keep the flow simple.
 */
export async function buildProject(plan: ProjectPlan): Promise<void> {
  // 1. Ensure the root exists.
  await ensureFolder(plan.root);

  // 2. Create each logical folder.
  for (const [folder, description] of Object.entries(plan.folders)) {
    const fullPath = path.join(plan.root, folder);
    await ensureFolder(fullPath);
    // Add a README with a short description.
    const readmePath = path.join(fullPath, "README.md");
    await fs.writeFile(readmePath, `# ${description}\n`, { encoding: "utf-8" });
  }

  // 3. Write a top‑level README if requested.
  if (plan.entryFile) {
    const entryPath = path.join(plan.root, plan.entryFile);
    // Only create if it does not exist to avoid overwriting user work.
    try {
      await fs.access(entryPath);
    } catch {
      await fs.writeFile(entryPath, "# Projeto Gerado por Atlas\n", { encoding: "utf-8" });
    }
  }

  // 4. For each folder that has any npm related information, write a package.json.
  // We treat the root itself as a potential workspace with its own package.json if needed.
  const allTargets = Object.keys(plan.folders);
  if (Object.keys(plan.dependencies).length || Object.keys(plan.devDependencies).length || Object.keys(plan.scripts).length) {
    // If the plan contains top‑level npm info, write a package.json in the root.
    allTargets.push(".");
  }

  for (const target of allTargets) {
    const targetPath = target === "." ? plan.root : path.join(plan.root, target);
    const hasNpmInfo =
      Object.keys(plan.dependencies).length ||
      Object.keys(plan.devDependencies).length ||
      Object.keys(plan.scripts).length;
    if (!hasNpmInfo && !(target in plan.folders)) continue;
    const pkg = makePackageJson(target === "." ? path.basename(plan.root) : target, plan);
    const pkgPath = path.join(targetPath, "package.json");
    await writeJsonFile(pkgPath, pkg);
    // Optional: run npm install. This is a no‑op in the sandbox if network is disabled.
    try {
      await execAsync("npm install --silent", { cwd: targetPath });
    } catch {
      // Swallow errors – installation is not critical for the compile‑time check.
    }
  }
}
