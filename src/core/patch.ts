const START = '===ATLAS_PATCH_START===';
const END = '===ATLAS_PATCH_END===';
export function extractProposedFile(answer: string): string | undefined {
  const start = answer.indexOf(START); if (start < 0) return undefined;
  const end = answer.indexOf(END, start + START.length); if (end < 0) return undefined;
  const content = answer.slice(start + START.length, end).replace(/^\r?\n/, '').replace(/\r?\n$/, '');
  if (!content.trim() || /(?:TODO: conteúdo omitido|restante do arquivo|\.\.\.)/i.test(content)) return undefined;
  return content;
}
