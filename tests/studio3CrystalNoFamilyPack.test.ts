import { expect, it, vi } from 'vitest';
import { parseCommand } from '../app/studio3/crystal/commands';
import { propose } from '../app/studio3/crystal/propose';
import { familyFaces, hasFamilyPack } from '../app/studio3/alphabets/families';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

vi.mock('../app/studio3/alphabets/localFaces', () => ({ default: undefined }));

it('explains missing local alphabets without substituting a different face or contacting a service', async () => {
  expect(hasFamilyPack).toBe(false);
  expect(familyFaces).toHaveLength(0);
  const p = { ...createProject(), layers: [] };
  const ctx = { p, id: '', scene: assemble(p) };
  const network = vi.spyOn(globalThis, 'fetch');
  try {
    for (const label of ['Queen', 'Simple Sport Narrow', 'Sport Narrow Tvåfärgad']) {
      const cmd = parseCommand('Skriv ”Max” med ' + label);
      if (cmd.kind !== 'edit') throw Error(JSON.stringify(cmd));
      await expect(propose(ctx, cmd.edit)).rejects.toThrow(/lokala SS10-alfabeten/);
    }
    const ordinary = await propose(ctx, { alphabet: 'original:script', lettering: 'Max' });
    expect(ordinary.p.layers[0].letterDesign?.word).toBe('Max');
    expect(p.layers).toHaveLength(0);
    expect(network).not.toHaveBeenCalled();
  } finally {
    network.mockRestore();
  }
});
