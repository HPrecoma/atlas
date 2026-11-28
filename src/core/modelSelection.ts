export interface ChatModelDescriptor {
  id: string;
}

export function filterAtlasChatModels<T extends ChatModelDescriptor>(models: readonly T[]): T[] {
  return models.filter(model => !model.id.startsWith('copilot-dictation-cleanup-'));
}
