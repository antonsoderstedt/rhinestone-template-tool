import { add, centered, fills, layerBase, shape, type Project } from '../project';

// Fresh layers, not a frozen thumbnail. Every example uses the same outer shape,
// profile and physical width so the comparison survives changes in the engine.
export function techniqueProject(): Project {
  const base: Project = {
    name: 'Sex sätt att fylla en cirkel',
    format: 'studio3.1',
    garment: { model: 'boxy', size: 'L', side: 'back', tone: '#191a2c' },
    layers: [],
  };
  const styles = ['rings', 'spiral', 'flow', 'hex', 'fadeRadial', 'infill'] as const;
  return add(
    base,
    styles.map((style, i) =>
      layerBase('shape', fills[style], {
        style,
        x: 80 * ((i % 3) - 1),
        width: 60,
        rings: centered([shape('round')], 60).rings,
        y: i < 3 ? 247 : 327,
        ss: 'SS6',
        accent: '#f6b85b',
      })
    )
  );
}
