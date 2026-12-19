/** @vitest-environment jsdom */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DesignCollectionPicker, { filterDesigns, type DesignCollectionEntry } from '../app/editor/controls/DesignCollectionPicker';
import { checkDesign } from '../src/lib/library/designQuality';
import type { CompactDesign } from '../src/lib/rhinestone-engine/templateImport/compactDesign';

const source: CompactDesign = { v: 1, w: 12, h: 5, c: [], s: [200, 200, 343, -1, 570, 200, 343, -1] };
const original = { ...source, s: [...source.s] };
original.s[4] = 630;
const entry: DesignCollectionEntry = { id: 'a', title: 'Star', file: 'd/a.json', category: 'Sky', stones: 2, widthMm: 7.1, heightMm: 3.4, stoneMm: 3.43, quality: checkDesign(source) };
const designs = [entry, { ...entry, id: 'b', title: 'Moon', quality: checkDesign(original) }, { ...entry, id: 'c', title: 'Sun', quality: undefined }];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Template filters', () => {
  it('uses the entire proposed copy, even when the dimensions in the old index are smaller', () => {
    expect(filterDesigns(designs, '', 'all', { width: 7.2 })).toEqual([]);
    expect(filterDesigns(designs, '', 'all', { height: 3.42 })).toEqual([]);
    expect(filterDesigns(designs, 'star', 'Sky', { width: 7.38, height: 3.43 })).toEqual([entry]);
    expect(filterDesigns(designs, '', 'all', { group: 'unchecked' })).toEqual([designs[2]]);
  });

  it('combines status and decimal-comma limits, clears filters and opens the unchanged source for review', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.endsWith('index.json') ? { designs } : source)));
    const picked = vi.fn();
    const view = render(<DesignCollectionPicker onPick={picked}/>);
    fireEvent.click(view.getByRole('button', { name: /Browse the design/ }));
    fireEvent.change(await view.findByLabelText('Spacing and dimensions'), { target: { value: 'copy' } });
    expect(view.queryByText('Moon')).toBeNull();
    fireEvent.change(view.getByLabelText('Max width (mm)'), { target: { value: '7,2' } });
    expect(view.queryByText('Star')).toBeNull();
    fireEvent.change(view.getByLabelText('Max width (mm)'), { target: { value: '7,4' } });
    expect(view.getByText('Star')).toBeTruthy();
    fireEvent.click(view.getByText('Clear filters'));
    expect(view.getByText('Moon')).toBeTruthy();
    fireEvent.click(view.getByText('Star'));
    await vi.waitFor(() => expect(picked).toHaveBeenCalledOnce());
    expect(picked.mock.calls[0][0]).toContain('cx="5.7"');
  });
});
