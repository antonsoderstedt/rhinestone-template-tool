import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  createWorkspaceBackup,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from '../app/lib/workspaceBackup';
import { readWorkspaceVault } from '../app/lib/workspaceVault';
import { restoreWorkspaceBackup } from '../app/lib/restoreWorkspaceBackup';
import { PLAN_STORAGE_KEY, readPlans, type SavedPlan } from '../app/garment/measuredPlans';
import { emptyLayout, readLayouts, readLayout } from '../app/combine/layoutStorage';

const createdAt = '2026-12-24T11:10:00Z';
const plan: SavedPlan = {
  id: 'ficka',
  name: 'Vänster bak',
  updatedAt: createdAt,
  areaId: null,
  garmentId: 'jeans',
  size: 'M',
  zoneId: 'back-pocket',
  ownW: '147,5',
  ownH: '155',
  sheetW: 180,
  sheetH: 220,
  offsetX: 7.2,
  offsetY: 5.3,
  stoneSize: 'SS6',
  pattern: 'grid',
  density: 'standard',
  copies: 1,
  seed: 23,
  mirrored: true,
  turned: false,
  quantities: { M: 3 },
};
const layout = {
  ...emptyLayout(),
  name: 'Luna',
  updatedAt: createdAt,
  id: 'luna',
  version: 'abc-1-2-3-front',
  htv: 'v1',
  stone: 'r2',
  placement: 'full-front',
  vinylWidth: 180,
};
const archive = () =>
  createWorkspaceBackup({
    createdAt,
    rhinestoneDesigns: [],
    htvDesigns: [],
    garmentPlans: [Object.assign({}, plan, { photo: 'private-photo', approvedAt: createdAt })],
    layouts: [Object.assign({}, layout, { art: 'private-photo' })],
  });
const ops = { repository: { get: vi.fn(), save: vi.fn() }, read: readWorkspaceVault, write: vi.fn() };

beforeEach(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, v: string) => memory.set(key, v),
    removeItem: (key: string) => memory.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('moves the complete plan and material placement to a new device, without photos or approvals', async () => {
  const text = serializeWorkspaceBackup(archive());
  expect(text).not.toMatch(/private-photo|approvedAt/);
  const { backup } = parseWorkspaceBackup(text);
  expect(backup.version).toBe(3);
  const result = await restoreWorkspaceBackup(backup, ops);
  expect(result.failed).toEqual([]);
  expect(result.summary).toMatchObject({ addedPlans: 1, addedLayouts: 1 });
  expect(readPlans()).toEqual([plan]);
  expect(readLayouts()).toEqual([layout]);
  const retry = await restoreWorkspaceBackup(backup, ops);
  expect(retry.summary.keptNewer).toBe(2);
  expect(readLayouts()).toHaveLength(1);
  expect(readPlans()).toHaveLength(1);
});

it('preserves local versions when backup IDs collide and skips malformed neighbours', async () => {
  const a = archive();
  await restoreWorkspaceBackup(a, ops);
  const parsed = parseWorkspaceBackup(
    JSON.stringify({
      ...a,
      garmentPlans: [
        { ...plan, ownW: '5' },
        { ...plan, sheetH: 221 },
      ],
      layouts: [
        { ...layout, side: 'left' },
        { ...layout, gap: 42 },
      ],
    }),
  );
  expect(parsed.skippedCount).toBe(2);
  expect((await restoreWorkspaceBackup(parsed.backup, ops)).failed).toEqual([plan.name, layout.name]);
  expect(readPlans()).toEqual([plan]);
  expect(readLayouts()).toEqual([layout]);
});

it('reports a protected damaged store without clearing it or blocking another store', async () => {
  localStorage.setItem(PLAN_STORAGE_KEY, '{');
  const result = await restoreWorkspaceBackup(archive(), ops);
  expect(result.failed).toEqual([plan.name]);
  expect(localStorage.getItem(PLAN_STORAGE_KEY)).toBe('{');
  expect(readLayouts()).toEqual([layout]);
});

it('rejects unknown zones, size or invalid version fields instead of moving the print', () => {
  for (const bad of [{ zone: 'crown' }, { size: 'Standard' }, { model: 'toString' }, { version: 'invalid' }])
    expect(readLayout({ ...layout, ...bad })).toBeNull();
});
