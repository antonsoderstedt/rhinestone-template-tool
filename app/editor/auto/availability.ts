/** Build-time rollout. Only the opt-in entry point changes. */
export function autoEnabled(stage: string | undefined) {
  return stage === undefined || stage === 'pilot';
}
