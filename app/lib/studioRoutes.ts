// The private Worker and Mac app share one editor. The public build remains
// independent and has no dependency on the private catalog.
export const studio3Default = process.env.NEXT_PUBLIC_STUDIO_DEFAULT === '3' || process.env.NEXT_PUBLIC_STUDIO_PRIVATE === '1';
export const studioStart = studio3Default ? '/studio3' : '/rhinestone';
export const studio3Title = 'Rhinestone Studio 3.0 · Design';

export function isStudioSurface(pathname: string): boolean {
  return pathname === '/' || /^\/rhinestone(?:\/studio)?\/?$/.test(pathname);
}

// Existing layouts and approved Studio 2 transfers must keep their original workflow.
export function combineInStudio3(args: URLSearchParams, useStudio3 = studio3Default): boolean {
  return args.has('studio3') ||
    (useStudio3 && !args.has('stone') && !args.has('layout') && args.get('archive') !== '2');
}

// Decide before either editor can resume a draft. Project keys on these old
// URLs belong to Studio 2, even when they happen to match a Studio 3 key.
export function privateStudioTarget(search: string, hash: string): string {
  const params = new URLSearchParams(search);
  if (needsProjectRecovery(search, hash)) return '/rhinestone/recover/' + search + hash;
  const tool = params.get('tool');
  const mode = params.get('mode');
  if (params.get('project') || (tool === 'atelier' && mode === 'saved')) {
    return '/rhinestone/studio/' + search + hash;
  }
  if (tool === 'atelier') {
    params.set('tool', mode === 'image' || mode === 'text' ? mode : 'motif');
    params.delete('mode');
  } else if (tool === 'svg') params.set('tool', 'reference');
  else if (tool === 'wardrobe') params.set('tool', 'garment');
  else if (tool === 'fitting') params.set('tool', 'preview');
  params.delete('project');
  return '/studio3/' + (params.size ? '?' + params.toString() : '') + hash;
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
