/** @vitest-environment jsdom */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_EDITOR_STATE } from '../app/editor/EditorState';
import { TemplateImportToolProperties } from '../app/editor/properties/TemplateImportToolProperties';
import { createImportedTemplate } from '../src/lib/rhinestone-engine/index';

afterEach(cleanup);

function preview(pendingSvgText: string) {
  const dispatch = vi.fn();
  const state = { ...DEFAULT_EDITOR_STATE, templateImportTool: {
    ...DEFAULT_EDITOR_STATE.templateImportTool, pendingSvgText, pendingFileName:'test.svg',uploadedSvgText:'old',
  }};
  const view = render(<TemplateImportToolProperties state={state} dispatch={dispatch}/>);
  const commit = () => {
    fireEvent.click(view.getByRole('button',{name:'Import stones to canvas'}));
    const svgText = dispatch.mock.calls.at(-1)?.[0].updates.uploadedSvgText as string;
    return createImportedTemplate({svgText,defaultStoneSizeId:'SS10'});
  };
  return {...view,dispatch,commit};
}

describe('I1 / I2 / R05 · template import decisions',()=>{
  it('requires a decision about units before replacing the current template',()=>{
    const v=preview('<svg viewBox="0 0 384 384"><circle cx="48" cy="48" r="6.48"/><circle cx="96" cy="48" r="6.48"/></svg>');
    const button=v.getByRole('button',{name:'Import stones to canvas'}) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(v.getByLabelText('Actual hole pattern width (mm)'),{target:{value:'16.129'}});
    fireEvent.click(v.getByLabelText('I checked the physical scale and hole sizes.'));
    expect(v.dispatch).not.toHaveBeenCalled();
    const result=v.commit();
    expect(result.needsScaleConfirmation).toBe(false);
    expect(result.template.stones[1]!.center.x).toBeCloseTo(12.7);
    expect(result.template.stones[1]!.holeDiameterMm).toBeCloseTo(3.429);
  });
  it('requires an explicit review of a non-standard hole even with a declared page scale',()=>{
    const v=preview('<svg width="100mm" viewBox="0 0 100 100"><circle cx="48" cy="48" r="6.48"/></svg>');
    expect((v.getByRole('button',{name:'Import stones to canvas'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(v.getByLabelText('I checked the physical scale and hole sizes.'));
    expect(v.commit().unidentifiedCount).toBe(1);
  });
  it('allows checking the conflicting pair and choosing a fixed-hole copy with external colours',()=>{
    const v=preview('<svg width="100mm" viewBox="0 0 100 100"><circle cx="10" cy="10" r="1.715" fill="red"/><circle cx="13.7" cy="10" r="1.715" fill="black"/></svg>');
    fireEvent.click(v.getByRole('button',{name:'Show conflict'}));
    fireEvent.click(v.getByLabelText('Use drawing colours as stone colours'));
    fireEvent.click(v.getByLabelText('Use a wider copy with the same holes'));
    const r=v.commit();
    expect(r.template.stones[0]!.metadata?.stoneColour).toBe('#ff0000');
    expect(r.template.stones[1]!.metadata?.stoneColour).toBe('#000000');
    expect(r.template.stones[1]!.center.x).toBeGreaterThan(3.938);
    expect(r.template.stones[1]!.holeDiameterMm).toBe(3.43);
  });
  it('flags oversized copies, preserves the original, and focuses the review',()=>{
    const source='<svg width="100mm" viewBox="0 0 100 100"><circle cx="10" cy="10" r="1.715"/><circle cx="10.1" cy="10" r="1.715"/><circle cx="50" cy="10" r="1.715"/></svg>';
    const v=preview(source);
    expect(document.activeElement).toBe(v.getByRole('region',{name:'Review template'}));
    expect(v.getByText(/The copy exceeds one metre/)).toBeTruthy();
    fireEvent.click(v.getByRole('button',{name:'Open original for editing'}));
    expect(v.dispatch.mock.calls[0][0].updates.uploadedSvgText).toBe(source);
  });
  it('cancels without replacing the open design',()=>{
    const v=preview('<svg width="20mm" viewBox="0 0 20 20"><circle cx="5" cy="5" r="1.715"/></svg>');
    fireEvent.click(v.getByRole('button',{name:'Cancel'}));
    const changes=v.dispatch.mock.calls[0]![0].updates;
    expect(changes.pendingSvgText).toBeNull();
    expect(changes.uploadedSvgText).toBeUndefined();
  });
});
