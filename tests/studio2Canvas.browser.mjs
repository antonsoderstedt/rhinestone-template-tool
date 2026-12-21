// Start the local app, then run node tests/studio2Canvas.browser.mjs.
// Uses an isolated profile, generated fixtures and browser file downloads.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const origin = process.env.STUDIO2_ORIGIN || 'http://127.0.0.1:3020'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):[0-9]+$/)
const browser = await chromium.launch({
  channel: process.env.E2E_CHANNEL || undefined,
  executablePath: process.env.STUDIO2_CHROMIUM || undefined
})
const page = await browser.newPage({ viewport: { width: 1450, height: 940 }, locale: 'sv-SE' })
const errors = []
page.on('pageerror', err => errors.push(err.stack))
page.setDefaultTimeout(7500)
const studio = page.frameLocator('iframe[title="Rhinestone Studio 2.0"]')
const el = selector => studio.locator(selector)
const click = selector => el(selector).click()
const key = k => page.keyboard.press(k)
const close = (x, y) => assert.ok(Math.abs(x - y) < .001, x + ' should equal ' + y)
const stone = (id, x, w) => ({
  id, name: id, type: 'stroke', w, h: 12, x, y: 12, a: 0, ss: 'SS6', gap: 1,
  exact4: true, original: true, color: '#ffffff', pts: [[0, 0, '#ffaa55', 'SS6', 2.54]]
})
const fixture = {
  version: 'rhinestone-studio-2.0', assets: {}, fav: [],
  doc: { name: 'Canvas 20', kind: 'jeans', side: 'back', dx: -106, dy: 185, w: 160, h: 140,
    tone: '#365776', bg: '#191b32', objects: [stone('A', -52, 12), stone('B', -23, 14), stone('C', 41, 18)] }
}
async function load(data) {
  await el('#project').setInputFiles({
    name: 'canvas20.studio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
  })
  await el('header').getByText(data.doc.name, { exact: true }).waitFor()
}
async function save() {
  await el('#canvas').focus()
  const pending = page.waitForEvent('download')
  await key('Control+s')
  const download = await pending
  const json = JSON.parse(await readFile(await download.path(), 'utf8'))
  await download.delete()
  return json
}
async function localObjects() {
  // Verify intermediate commits in this test's fresh, offline workspace.
  // A local write can complete while the optional sync worker is offline.
  await el('.saved').filter({
    hasText: /^(Sparat lokalt|Väntar på synk|Synkar…|Offline · sparat|Synkat|Logga in för synk|Synkfel)$/
  }).waitFor({ state: 'attached' })
  const name = await el('header .doc b').innerText()
  return page.evaluate(name => window.Studio2Vault.read().designs.find(
    entry => entry.snapshot.doc.name === name
  )?.snapshot.doc.objects, name)
}
async function position(x, y) {
  const field = await el('#field').boundingBox()
  return [field.x + field.width * (.5 + x / 160), field.y + field.height * (.5 + y / 140)]
}
async function drag(x, y, tx, ty, during) {
  await page.mouse.move(...await position(x, y))
  await page.mouse.down()
  await page.mouse.move(...await position(tx, ty), { steps: 6 })
  if (during) await during()
  await page.mouse.up()
}
async function shot(name) {
  if (process.env.STUDIO2_SHOTS) await page.screenshot({path: process.env.STUDIO2_SHOTS + '/canvas20-' + name + '.png'})
}
try {
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin && !url.pathname.includes('/api/sync') ? route.continue() : route.abort()
  })
  await page.goto(origin + '/rhinestone/studio/')
  await el('#startup').waitFor({ state: 'detached' })
  if (await el('[data-act="resume20"]').isVisible()) await click('[data-act="resume20"]')
  await load(fixture)
  await el('#canvas').focus()
  await key('Control+a')
  await click('#right [data-act="space:X"]')
  const distributed = await localObjects()
  close(distributed[1].x, -7)
  await page.mouse.click(...await position(-7, 12), { button: 'right' })
  await el('[data-command20="space:X"]').waitFor()
  assert.equal(await el('.layer.selected').count(), 3)
  await shot('menu')
  await key('ArrowDown')
  await key('Escape')
  assert.equal(await el('#context20').count(), 0)
  await key('Control+z')
  close((await localObjects())[1].x, -23)
  await key('Control+Shift+z')
  close((await localObjects())[1].x, -7)
  await key('Control+z')
  await key('Escape')
  await drag(-23, 12, -6.5, 12.35, async () => {
    assert.equal(await el('.gap20.x').count(), 2)
    assert.equal(await el('.guide.y').count(), 1)
    await shot('snap')
  })
  await key('Control+d')
  await key('Control+d')
  const repeated = (await save()).doc.objects
  close(repeated[1].x, -7)
  close(repeated[3].x, 9)
  close(repeated[4].x, 25)
  await key('Control+z')
  await key('Control+z')
  await page.mouse.click(...await position(-7, 12), { button: 'right' })
  await click('[data-command20="detail"]')
  await drag(-7, 12, -5, 16)
  await el('#singleSize20').selectOption('SS8')
  await el('#singleColor20').fill('#123abc')
  await shot('detail')
  const updated = await save()
  const edited = updated.doc.objects[1]
  assert.deepEqual(edited.pts, fixture.doc.objects[1].pts)
  assert.equal(edited.stoneEdits20.length, 1)
  assert.equal(edited.stoneEdits20[0].color, '#123abc')
  assert.equal(edited.stoneEdits20[0].ss, 'SS8')
  await key('Delete')
  const removed = await localObjects()
  assert.equal(removed.length, 3)
  assert.equal(removed[1].stoneEdits20[0].hidden, true)
  await key('Control+z')
  assert.deepEqual((await localObjects())[1].stoneEdits20, edited.stoneEdits20)
  updated.doc.name = 'Canvas 20 reopen'
  await load(updated)
  await click('[data-act="pick:B"]')
  await el('#right [data-k="w"]').fill('28')
  await key('Enter')
  await click('[data-act="size:SS12"]')
  if (await el('#okChange4').isVisible()) await click('#okChange4')
  const resized = (await localObjects())[1]
  close(resized.w, 28)
  assert.equal(resized.ss, 'SS12')
  assert.deepEqual(resized.pts, edited.pts)
  assert.deepEqual(resized.stoneEdits20, edited.stoneEdits20)
  await click('[data-act="restoreSizes20"]')
  await click('[data-act="resetStones20"]')
  const reset = (await localObjects())[1]
  assert.equal(reset.stoneEdits20, undefined)
  assert.equal(reset.sizeOverride20, undefined)
  assert.equal(reset.ss, 'SS6')
  assert.deepEqual(reset.pts, fixture.doc.objects[1].pts)

  // Locked endpoints may guide a drag but cannot enter a transform.
  await click('[data-act="lock:C"]')
  await key('Control+a')
  assert.equal(await el('.layer.selected').count(), 2)
  await click('#right [data-act="menu:align"]')
  await el('#spaceValue20').fill('4,125')
  await click('[data-act="distance20:X"]')
  const spaced = await localObjects()
  const separation = (spaced[0].w + spaced[1].w) / 2 + 4.125
  close(spaced[1].x, -52 + separation)
  close(spaced[2].x, 41)
  await key('Control+g')
  await click('#right [data-act="align:1"]')
  const grouped = await localObjects()
  close(grouped[1].x - grouped[0].x, separation)
  close((grouped[0].x - grouped[0].w / 2) + (grouped[1].x + grouped[1].w / 2), 0)
  assert.equal(grouped[0].group, grouped[1].group)
  await page.mouse.click(...await position(41, 12), { button: 'right' })
  await click('[data-command20="lock:C"]')
  assert.equal((await localObjects())[2].locked, false)

  // The parametric motif stays editable when it is filled and regenerated.
  const motif = { id: 'star', name: 'Stjärna', type: 'motif', key: 'spark', fill: 'outline', w: 40,
    h: 40, x: 0, y: 0, a: 0, gap: 1.2, ss: 'SS6', original: true, color: '#ffffff' }
  await load({ ...fixture, doc: { ...fixture.doc, name: 'Canvas 20 motif', objects: [motif] } })
  await click('[data-act="pick:star"]')
  await click('#right [data-act="detail"]')
  await page.mouse.click(...await position(0, 0))
  await el('#singleColor20').fill('#cc0033')
  await key('Escape')
  await el('#right [data-k="fill"]').selectOption('hex')
  await click('#right [data-act="size:SS8"]')
  await el('#right [data-k="gap"]').press('ArrowRight')
  await click('#right [data-act="color:#70decb"]')
  const refill = await save()
  const star = refill.doc.objects[0]
  assert.equal(star.type, 'motif')
  assert.equal(star.key, 'spark')
  assert.equal(star.ss, 'SS8')
  assert.equal(star.fill, 'hex')
  assert.equal(star.color, '#70decb')
  assert.notEqual(star.gap, motif.gap)
  assert.equal(star.stoneEdits20[0].color, '#cc0033')
  refill.doc.name = 'Canvas 20 motif reopen'
  await load(refill)
  await click('[data-act="pick:star"]')
  assert.equal(await el('#right [data-k="fill"]').inputValue(), 'hex')
  await el('#right [data-k="fill"]').selectOption('outline')
  await click('#right [data-act="detail"]')
  await page.mouse.click(...await position(0, 0))
  assert.equal(await el('#singleColor20').inputValue(), '#cc0033')
  await shot('motif')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('#bar [data-act="showStone20"]')
  await el('#singleColor20').waitFor()
  await shot('mobile')
  const field = await el('#singleColor20').boundingBox()
  assert.ok(field.x >= 0 && field.x + field.width <= 390 && field.y >= 0 && field.y + field.height <= 844)
  assert.equal(await el('#singleColor20').inputValue(), '#cc0033')
  assert.deepEqual(errors, [])
  console.log('Studio 2 canvas passed: equal and custom gaps, live guides, context menu, repeat, stone move/SS/colour/removal, undo, reopen, resize, reset, locks, groups, motif fill and density, narrow viewport.')
} catch (error) {
  await shot('fail')
  console.error(errors, (await el('body').innerText()).slice(0, 1300))
  throw error
} finally {
  await browser.close()
}
