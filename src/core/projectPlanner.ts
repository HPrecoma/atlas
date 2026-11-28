// src/core/projectPlanner.ts
// Simple project planning utility for Etapa 5 (Autonomous Project Development).
// Takes a high‑level description and returns a structured plan describing the
// folder layout, dependencies and basic scripts. This is a lightweight placeholder
// that can be expanded with LLM prompting later.

export interface ProjectPlan {
  /** Root directory where the project will be created */
  root: string;
  /** Map of relative folder paths to an optional description */
  folders: Record<string, string>;
  /** npm dependencies (name -> version) */
  dependencies: Record<string, string>;
  /** npm devDependencies (name -> version) */
  devDependencies: Record<string, string>;
  /** Scripts to add to package.json */
  scripts: Record<string, string>;
  /** Main entry file (relative to root) */
  entryFile: string;
}

/**
 * Very naive planner that extracts a few hints from the user request.
 * Expected format (free‑form English/Portuguese):
 *   "Create a React frontend with a Node Express backend and a PostgreSQL database"
 * The planner will produce a mono‑repo with two subfolders: `frontend` and `backend`.
 * For now the implementation is deterministic based on keyword detection.
 */
export function planProject(request: string, root: string): ProjectPlan {
  const lower = request.toLowerCase();
  const isReact = lower.includes('react');
  const isVue = lower.includes('vue');
  const isAngular = lower.includes('angular');
  const hasBackend = lower.includes('backend') || lower.includes('express') || lower.includes('api');
  const hasPython = lower.includes('python');
  const hasPostgres = lower.includes('postgres') || lower.includes('postgresql');

  const folders: Record<string, string> = {};
  const dependencies: Record<string, string> = {};
  const devDependencies: Record<string, string> = {};
  const scripts: Record<string, string> = {};

  // Frontend folder
  if (isReact) {
    folders['frontend'] = 'React application';
    dependencies['react'] = '^18.2.0';
    dependencies['react-dom'] = '^18.2.0';
    devDependencies['@vitejs/plugin-react'] = '^4.0.0';
    devDependencies['vite'] = '^5.0.0';
    scripts['frontend:dev'] = 'cd frontend && npm run dev';
    scripts['frontend:build'] = 'cd frontend && npm run build';
  } else if (isVue) {
    folders['frontend'] = 'Vue application';
    dependencies['vue'] = '^3.4.0';
    devDependencies['@vitejs/plugin-vue'] = '^4.0.0';
    devDependencies['vite'] = '^5.0.0';
    scripts['frontend:dev'] = 'cd frontend && npm run dev';
    scripts['frontend:build'] = 'cd frontend && npm run build';
  } else if (isAngular) {
    folders['frontend'] = 'Angular application';
    scripts['frontend:dev'] = 'cd frontend && ng serve';
    scripts['frontend:build'] = 'cd frontend && ng build';
  }

  // Backend folder (Node/Express)
  if (hasBackend) {
    folders['backend'] = 'Node.js Express API';
    dependencies['express'] = '^4.18.2';
    devDependencies['nodemon'] = '^3.0.0';
    scripts['backend:start'] = 'cd backend && node index.js';
    scripts['backend:dev'] = 'cd backend && nodemon index.js';
  }

  // Python backend (optional – not fully integrated with npm scripts)
  if (hasPython) {
    folders['backend-py'] = 'Python FastAPI service';
    scripts['backend-py:start'] = 'cd backend-py && uvicorn main:app --reload';
  }

  // Database – we only record intent; actual DB is external.
  if (hasPostgres) {
    scripts['db:setup'] = 'echo "Configure PostgreSQL connection in .env"';
  }

  // Basic entry file – default to root README if nothing else.
  const entryFile = 'README.md';

  return {
    root,
    folders,
    dependencies,
    devDependencies,
    scripts,
    entryFile,
  };
}
