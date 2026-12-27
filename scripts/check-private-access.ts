import { execFileSync } from 'node:child_process';
import { verifyAccess } from './private-release';

// Bind the anonymous test to the active Worker selected by Wrangler. An
// unrelated Access login page, even under the same team, is not sufficient.
function wrangler(...args: string[]) {
  return JSON.parse(execFileSync('node_modules/.bin/wrangler', [...args, '--json'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  }));
}

const [name, origin, team, database] = process.argv.slice(2);
const audience = process.env.CF_POLICY_AUD;
if (!audience || !database) throw Error('Missing Access audience or D1 binding');
const deployments: { created_on: string; versions: { version_id: string; percentage: number }[] }[] =
  wrangler('deployments', 'list', '--name', name);
const active = deployments.sort((a, b) => b.created_on.localeCompare(a.created_on))[0]?.versions;
if (active?.length !== 1 || active[0].percentage !== 100) throw Error('Check active Worker version before rollout.');
const version = active[0].version_id;
const { resources } = wrangler('versions', 'view', version, '--name', name);
const bindings = new Map<string, { text?: string; id?: string }>(
  resources.bindings.map((binding: { name: string }) => [binding.name, binding])
);
if (bindings.get('DB')?.id !== database || bindings.get('TEAM_DOMAIN')?.text !== team ||
    bindings.get('POLICY_AUD')?.text !== audience || bindings.has('ALLOW_UNAUTHENTICATED'))
  throw Error('Access or database differs from the active Worker.');
verifyAccess(name, origin, team, audience).then(() =>
  console.log('Access and D1 verified for the existing Worker version', version)
);
