/** Build-time switch for new artwork. Explicitly saved recipes keep their generator. */
export function autoEnabled(stage: string | undefined) {
  return stage === undefined || stage === 'pilot';
}
