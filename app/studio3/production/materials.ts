import type { ProductionPlan } from '../export';

type Bin = { available?: number; per100?: number; article?: string };
export type Sample = { diameter?: number; notes?: string; verified?:{cutter:string;material:string;diameter:number} };
type OrderInput = {project:string; revision:string; copies:number; minutes?:number; reuse:boolean};
export type Order = OrderInput & {flock:number;vinyl:number;reserve:number;planned:number;actual:number;booked:number};
export type Workshop = {
  version: 1;
  reserve: number;
  inventory: Record<string, Bin>;
  prices: { flock?: number; vinyl?: number };
  samples: Record<string, Sample>;
  orders?: Order[];
};

export function emptyWorkshop(): Workshop {
  return { version: 1, reserve: 5, inventory: {}, prices: {}, samples: {} };
}

export const stockKey = ({ ss, color }: { ss: string; color: string }) => ss + '/' + color.toLowerCase();

export function estimate(
  plan: Pick<ProductionPlan, 'stock' | 'sheets'>,
  shop: Workshop,
  copies: number,
  reuse: boolean
) {
  if (!Number.isInteger(copies) || copies < 1 || copies > 1000) throw Error('Välj 1–1 000 plagg.');
  let cost = 0, missingPrices = 0;
  const lines = plan.stock.map(row => {
    const key = stockKey(row);
    const { available, per100, article } = shop.inventory[key] ?? {};
    const need = copies * row.count;
    const withReserve = Math.ceil(need * (100 + shop.reserve) / 100);
    const missing = available === undefined ? undefined : Math.max(0, withReserve - available);
    if (per100 === undefined) missingPrices++;
    else cost += withReserve * per100 / 100;
    return { key, ...row, need, withReserve, available, per100, article, missing };
  });
  // Gross stock cut from rectangles including the actual SVG margins.
  const area = { flock: 0, vinyl: 0 };
  for (const { material, w, h } of plan.sheets) {
    const quantity = material === 'flock' && reuse ? 1 : copies;
    area[material] += w * h * quantity / 1_000_000;
  }
  for (const material of ['flock', 'vinyl'] as const) {
    if (!area[material]) continue;
    const price = shop.prices[material];
    if (price === undefined) missingPrices++;
    else cost += area[material] * price;
  }
  return { lines, cost, area, missingPrices };
}

export function consume(shop: Workshop, lines: ReturnType<typeof estimate>['lines']): Workshop {
  const inventory = { ...shop.inventory };
  for (const { key, need } of lines) {
    const available = inventory[key]?.available;
    if (available === undefined || available < need || !Number.isSafeInteger(need) || need < 1)
      throw Error('Fyll i ett tillräckligt lagersaldo för alla stenar.');
    inventory[key] = { ...inventory[key], available: available - need };
  }
  return { ...shop, inventory };
}

export function validOrder(order: Order) {
  const amount = (n:number) => Number.isSafeInteger(n) && n>0;
  return !!order && typeof order.project==='string' && /^\d+-\d+$/.test(order.project) &&
    typeof order.revision==='string' && /^\d+-\d+$/.test(order.revision) &&
    amount(order.copies) && order.copies<=1000 && typeof order.reuse==='boolean' &&
    (order.minutes===undefined || (Number.isSafeInteger(order.minutes) && order.minutes>=0 && order.minutes<=1e8)) &&
    Number.isInteger(order.reserve) && order.reserve>=0 && order.reserve<=100 &&
    [order.flock,order.vinyl].every(n=>Number.isFinite(n) && n>=0) &&
    amount(order.booked) && order.booked<8.64e15 && amount(order.planned) && amount(order.actual);
}

// The local receipt and the balance are saved in a single workshop write,
// so a rejected stale write or an undo also restores the previous receipt.
export function bookOrder(shop:Workshop,quote:ReturnType<typeof estimate>,input:OrderInput,counts:Record<string,number>) {
  const lines=quote.lines.map(row=>({...row,need:counts[row.key]??row.need}));
  const order:Order={
    ...input,...quote.area,reserve:shop.reserve,
    planned:quote.lines.reduce((sum,row)=>sum+row.need,0),
    actual:lines.reduce((sum,row)=>sum+row.need,0),
    booked:Date.now(),
  };
  if(!validOrder(order)) throw Error('Kontrollera underlaget och arbetstiden.');
  const used=consume(shop,lines);
  return {...used,orders:[order,...(shop.orders??[])].slice(0,50)};
}
