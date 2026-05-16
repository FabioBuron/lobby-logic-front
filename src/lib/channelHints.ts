/**
 * Lógica de recomendación de "usar nombre de canal como contexto".
 */
export const KEYWORD_HINTS: Record<string, string[]> = {
  Bug: ['bug', 'error', 'fallo', 'crash', 'report', 'issue', 'glitch'],
  Balance: ['balance', 'nerf', 'buff', 'weapon', 'stats', 'overpowered', 'weak'],
  Suggestion: ['suggest', 'idea', 'feature', 'request', 'proposal', 'would-be-cool'],
  Performance: ['fps', 'lag', 'stutter', 'optimization', 'loading', 'slow'],
}

export function getChannelHint(channelName: string): string[] {
  const lower = channelName.toLowerCase().replace(/[-_#]/g, ' ')
  return Object.entries(KEYWORD_HINTS)
    .filter(([, keywords]) => keywords.some(kw => lower.includes(kw)))
    .map(([label]) => label)
}
