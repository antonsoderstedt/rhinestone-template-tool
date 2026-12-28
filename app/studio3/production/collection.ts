import { models, sizes } from '../../../studio2/wardrobe';
import { type Garment } from '../preview/ground';
import { moveToModel, parseProject, projectName, type Project } from '../project';
import { productionPlan } from '../export';
import { filename } from '../storage';
import type { Variant } from './nameList';

export type Target = Pick<Garment,'model'|'size'>;
export type Strategy = 'auto' | 'relative' | 'exact';
export const labelFor = (target: Target) => models[target.model][0]+' · '+target.size;

export function transfer(p:Project,target:Target,mode:Strategy) {
  const { model,size } = target;
  if (!Object.hasOwn(models,model) || !Object.hasOwn(sizes(model),size))
    throw Error('Välj en modell och storlek ur garderoben.');
  if (p.layers.some(l=>l.locked && l.kind==='fabric'))
    throw Error('Ett låst heltäckande lager skulle räknas om. Lås upp eller gör det till enskilda stenar först.');
  const garment: Garment = {model,size,tone:models[model][4],side:p.garment.side};
  const next = moveToModel(p,garment,mode);
  return {...next,name:projectName(labelFor(target)+' · '+p.name)};
}

export async function makeCollection(
  original:Project, targets:Target[], mode:Strategy, signal:AbortSignal, progress?:(row:Variant)=>void
) {
  if (!targets.length || targets.length>25) throw Error('Välj 1–25 modeller och storlekar.');
  const rows:Variant[]=[];
  for (const [index,target] of targets.entries()) {
    signal.throwIfAborted();
    const row:Variant={index,name:target.model,filename:'',bytes:0};
    try {
      const project=transfer(original,target,mode);
      row.name=labelFor(target);
      row.filename=String(index+1).padStart(2,'0')+'-'+filename(row.name)+'.studio3.json';
      const raw=JSON.stringify(project);
      parseProject(raw);
      row.bytes=new TextEncoder().encode(raw).length;
      if (row.bytes>25_000_000) throw Error('Projektet är för stort att öppna.');
      const plan=productionPlan(project);
      if (plan.errors.length) throw Error(plan.errors.join(' '));
      row.project=project;
      row.stones=plan.stock.reduce((sum,item)=>sum+item.count,0);
      row.sheets=plan.sheets.length;
    } catch(error) {
      row.error=error instanceof Error ? error.message : 'Kunde inte kontrollera plagget.';
    }
    rows.push(row);
    progress?.(row);
    if(index+1<targets.length) await new Promise(resolve=>setTimeout(resolve,0));
  }
  signal.throwIfAborted();
  return rows;
}
