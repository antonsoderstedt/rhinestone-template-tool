// Lighthouse budget for the studio (plan 3.8). Reads a Lighthouse JSON report and fails when a number is worse than the budget.
// Usage: node scripts/lighthouse-check.mjs report.json
import { readFileSync } from 'node:fs';

const BUDGET = {
  categories: { accessibility: 0.9, 'best-practices': 0.9 }, // 0..1, higher is better
  audits: {
    'cumulative-layout-shift': { max: 0.1 },
    'total-blocking-time': { max: 800 }, // ms, on Lighthouse's throttled mobile profile
  },
};

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/lighthouse-check.mjs report.json');
  process.exit(2);
}
const report = JSON.parse(readFileSync(file, 'utf8'));
const failures = [];

for (const [id, min] of Object.entries(BUDGET.categories)) {
  const score = report.categories?.[id]?.score;
  console.log(`${id}: ${score === undefined ? 'missing' : Math.round(score * 100)} (budget >= ${Math.round(min * 100)})`);
  if (typeof score !== 'number' || score < min) failures.push(`${id} score ${score} is under ${min}`);
}
for (const [id, limit] of Object.entries(BUDGET.audits)) {
  const value = report.audits?.[id]?.numericValue;
  console.log(`${id}: ${value === undefined ? 'missing' : Math.round(value * 1000) / 1000} (budget <= ${limit.max})`);
  if (typeof value !== 'number' || value > limit.max) failures.push(`${id} is ${value}, over ${limit.max}`);
}
if (failures.length > 0) {
  console.error('\nLighthouse budget broken:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('\nLighthouse budget kept.');
