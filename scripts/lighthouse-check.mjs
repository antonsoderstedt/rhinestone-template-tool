// Lighthouse budget for the studio (plan 3.8). Reads a Lighthouse JSON report and fails when a number is worse than the budget.
// Usage: node scripts/lighthouse-check.mjs report.json
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Measured on CI (2026-12-02): the first run gave CLS 0.341, TBT 1361 ms; after the layout-shift fix two runs gave CLS 0.168 and TBT 1805 ms (TBT swings about
// 400 ms between runs). The CLS limit sits above the current value so only a real regression fails; the TBT limit sits above the noisy range. Accessibility and
// best-practices must stay above 90.
export const BUDGET = {
  categories: { accessibility: 0.9, 'best-practices': 0.9 }, // 0..1, higher is better
  audits: {
    'cumulative-layout-shift': { max: 0.25 },
    'total-blocking-time': { max: 2200 }, // ms, on Lighthouse's throttled mobile profile
  },
};

/** Compares a Lighthouse report with the budget. Returns the printable lines and the failures. Pure. */
export function checkReport(report, budget = BUDGET) {
  const lines = [];
  const failures = [];
  for (const [id, min] of Object.entries(budget.categories)) {
    const score = report.categories?.[id]?.score;
    lines.push(`${id}: ${score === undefined ? 'missing' : Math.round(score * 100)} (budget >= ${Math.round(min * 100)})`);
    if (typeof score !== 'number' || score < min) failures.push(`${id} score ${score} is under ${min}`);
  }
  for (const [id, limit] of Object.entries(budget.audits)) {
    const value = report.audits?.[id]?.numericValue;
    lines.push(`${id}: ${value === undefined ? 'missing' : Math.round(value * 1000) / 1000} (budget <= ${limit.max})`);
    if (typeof value !== 'number' || value > limit.max) failures.push(`${id} is ${value}, over ${limit.max}`);
  }
  return { lines, failures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/lighthouse-check.mjs report.json');
    process.exit(2);
  }
  const { lines, failures } = checkReport(JSON.parse(readFileSync(file, 'utf8')));
  console.log(lines.join('\n'));
  if (failures.length > 0) {
    console.error('\nLighthouse budget broken:\n- ' + failures.join('\n- '));
    process.exit(1);
  }
  console.log('\nLighthouse budget kept.');
}
