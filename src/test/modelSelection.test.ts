import assert from 'node:assert/strict';
import test from 'node:test';
import { filterAtlasChatModels } from '../core/modelSelection';

test('excludes the Copilot dictation-only model from Atlas chat choices', () => {
  const models = [
    { id: 'copilot-gpt-4.1', name: 'GPT-4.1' },
    { id: 'copilot-dictation-cleanup-luna', name: 'Dictation cleanup' },
    { id: 'claude-sonnet-4', name: 'Claude Sonnet 4' }
  ];

  assert.deepEqual(
    filterAtlasChatModels(models).map(model => model.id),
    ['copilot-gpt-4.1', 'claude-sonnet-4']
  );
});
