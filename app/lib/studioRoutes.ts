// Keep all entry points on one editor and one project store per origin.
export function isStudioSurface(pathname: string): boolean {
  return pathname === '/' || /^\/rhinestone(?:\/studio)?\/?$/.test(pathname);
}

// Older bookmarks can carry a saved generator, asset or shared snapshot.
// Never discard that payload, and never redirect an explicit Studio 2 project.
export function needsProjectRecovery(search: string, hash: string): boolean {
  const params = new URLSearchParams(search);
  if (params.get('project')) return false;
  const tool = params.get('tool');
  return hash.startsWith('#share=') || ['designId', 'asset', 'font', 'text', 'placement'].some((key) => params.get(key)) ||
    Boolean(tool && !['text', 'svg', 'atelier', 'fitting', 'wardrobe', 'projects', 'library'].includes(tool));
}
