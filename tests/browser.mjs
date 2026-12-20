// Opt-in isolated integration suite. Start tools/preview/serve.mjs first.
// Install @playwright/test and its Chromium browser in tools/preview, or set
// PLAYWRIGHT_ROOT to a directory containing node_modules/@playwright/test.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = process.env.PLAYWRIGHT_ROOT || fileURLToPath(new URL('../tools/preview/', import.meta.url))
const { chromium } = createRequire(path.resolve(root, 'package.json'))('@playwright/test')
const baseline = process.argv.includes('--baseline')
const url = 'http://127.0.0.1:' + Number(process.env.PORT || 4877) + '/preview.html'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const errors = []
const viewport = { width: 1600, height: 1000 }

async function open(query = '', options = {}) {
  const p = await browser.newPage({ viewport, ...options })
  p.setDefaultTimeout(12000)
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', message => {
    const line = message.text()
    if (/WebGL: INVALID_|Office 3D rendering interrupted|THREE.WebGLProgram: Shader Error/.test(line) && !errors.includes(line)) {
      errors.push(line)
    }
  })
  await p.route('**/*', route => {
    const target = new URL(route.request().url())
    if (target.origin === new URL(url).origin) return route.continue()
    errors.push('Unexpected external request to ' + target.origin)
    return route.abort()
  })
  await p.goto(url + query)
  return p
}

const ready = p => p.locator(baseline ? '.office-plate' : '.office-root.is-3d .office-plate').first().waitFor()
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const stored = (p, key) => p.evaluate(key => JSON.parse(localStorage.getItem('office-preview-' + key)), key)

async function performanceSample(p) {
  const cdp = await p.context().newCDPSession(p)
  const memory = []
  const startup = []
  for (let i = 0; i < 4; i++) {
    if (i) await p.reload()
    await ready(p)
    startup.push(Math.round(await p.evaluate(() => performance.now())))
    await p.waitForTimeout(750)
    await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    memory.push(Math.round(usedSize / 1048576 * 10) / 10)
  }
  const metrics = await p.evaluate(async () => {
    const canvas = document.querySelector('canvas.office-canvas') || document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    const frames = []
    let drew = false
    let rendered = 0
    const clear = gl?.clear
    if (gl) gl.clear = function (...args) {
      drew = true
      return clear.apply(this, args)
    }
    await new Promise(resolve => {
      const sample = t => {
        if (drew && frames.length) rendered++
        drew = false
        frames.push(t)
        if (t - frames[0] >= 4000) resolve()
        else requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    if (gl) gl.clear = clear
    const delta = frames.slice(1).map((t, i) => t - frames[i]).sort((a,b) => a-b)
    return {
      renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      renderedFps: Math.round(rendered * 1000 / (frames.at(-1) - frames[0])),
      rafFps: Math.round(delta.length * 1000 / (frames.at(-1) - frames[0])),
      p95ms: +delta[Math.floor(delta.length * .95)].toFixed(1)
    }
  })
  if (!baseline) assert.ok(metrics.renderedFps > 0, 'the canvas must draw frames')
  console.log({ cpu: os.cpus()[0].model, chromium: browser.version(), viewport, ...metrics,
    navigationToControlsMs: startup, postReloadJsHeapMiB: memory })
  await cdp.detach()
}

async function interactions(p) {
  const name = baseline ? 'scout' : 'nova'
  const plate = p.locator('.office-plate').filter({ hasText: new RegExp(name, 'i') }).first()
  await plate.click()
  assert.match(await p.locator('.office-pick-btn').innerText(), new RegExp(name, 'i'))
  const prompt = 'private test ' + Date.now()
  await p.locator('.office-task-input').fill(prompt)
  await p.locator('.office-task-send').click()
  await p.waitForFunction(name => JSON.parse(localStorage.getItem('office-preview-jobs'))?.records[name]?.state === 'running', name)
  await p.waitForFunction(name => JSON.parse(localStorage.getItem('office-preview-trophies'))?.[name] === 1, name)
  await plate.dblclick()
  await p.waitForFunction(name => document.querySelector('#preview-note').textContent.includes('preview-' + name), name)
  await p.locator('#preview-theme').click()
  await ready(p)
  if (!baseline) {
    await checkFocusedOffice(p)
    assert.equal(await stored(p,'officeLife'),null)
    await p.reload()
    await ready(p)
    await checkFocusedOffice(p)
  }
  assert.equal((await stored(p, 'trophies'))[name], 1)
}

async function outcomes() {
  for (const outcome of ['failed', 'unconfirmed', 'question', 'duplicate']) {
    const p = await open('?switchOwner=1&outcome=' + outcome)
    await ready(p)
    const input = p.locator('.office-task-input')
    await p.locator('.office-plate').first().click()
    await input.fill('simulated ' + outcome)
    await p.locator('.office-task-send').click()
    if (outcome === 'failed') {
      await button(p, 'Retry').waitFor()
      assert.equal(await input.inputValue(), 'simulated failed')
    } else if (outcome === 'unconfirmed') {
      // Move the renderer wall clock past the polling deadline. Keep the
      // normal interval and gateway response path in the real plugin.
      await p.evaluate(() => {
        const now = Date.now
        Date.now = () => now() + 601000
      })
      await button(p, 'dismiss').click()
      assert.ok(await p.locator('.office-task-send').isVisible())
    } else if (outcome === 'question') {
      await p.locator('.office-input-request').first().click()
      await p.waitForFunction(() => document.querySelector('#preview-note').textContent.includes('preview-atlas'))
    } else {
      await p.waitForFunction(() => JSON.parse(localStorage.getItem('office-preview-trophies'))?.atlas === 1)
    }
    const trophies = await stored(p, 'trophies')
    assert.equal(trophies?.atlas || 0, outcome === 'duplicate' ? 1 : 0)
    assert.ok(!trophies?.nova)
    await p.close()
  }
}

async function checkFocusedOffice(p) {
  const extras = '.office-life, .office-settings, .office-action, .office-overflow, .office-hop, .office-game-chair, [data-office-prop], .office-boss, .office-newspaper'
  assert.equal(await p.locator(extras).count(),0)
  assert.equal(await p.locator('.office-task-input').count(),1)
  assert.ok(await p.locator('button.office-avatar').isVisible())
}

async function botKeyboard() {
  const p = await open()
  await ready(p)
  await p.locator('.office-pick-btn').click()
  await p.locator('.office-pick-item').filter({hasText:/sage/i}).click()
  assert.match(await p.locator('.office-pick-btn').innerText(), /sage/i)
  await p.evaluate(() => document.activeElement.blur())
  await p.keyboard.press('ArrowRight')
  const pos = (await stored(p, 'seats')).sage
  await p.keyboard.press('Shift+ArrowLeft')
  assert.equal((await stored(p, 'seats')).sage.x, pos.x - 48)
  await p.keyboard.press('p')
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => document.querySelector('#preview-note').textContent.includes('preview-sage'))
  await checkFocusedOffice(p)
  await p.close()
}

async function legacyLayout() {
  const p = await open()
  await ready(p)
  const legacy = {
    chaos:'chaos', quirks:{atlas:'quiet'}, props:{cat:{x:72,y:83,visible:true}},
    stories:[{at:1000,text:'Old record',cast:['atlas']}]
  }
  await p.evaluate(data=>localStorage.setItem('office-preview-officeLife',JSON.stringify(data)),legacy)
  await p.reload()
  await ready(p)
  await p.locator('[data-person="atlas"].quirk-quiet').waitFor()
  await p.evaluate(()=>{
    const now=Date.now
    Date.now=()=>now()+240000
  })
  await p.waitForTimeout(1200)
  await checkFocusedOffice(p)
  assert.equal(await p.locator('.office-wander-layer .office-person').count(),0)
  assert.deepEqual(await stored(p,'officeLife'),legacy)
  await p.close()
}

async function responsive() {
  for (const [count, width, deviceScaleFactor] of [[1, 900, 2], [6, 450, 2], [12, 900, 1], [30, 1600, 1]]) {
    const p = await open('?count=' + count + '&long=1', {
      viewport: { width, height: 760 }, deviceScaleFactor, reducedMotion: 'reduce'
    })
    await ready(p)
    await checkFocusedOffice(p)
    const plates = p.locator('.office-plate')
    assert.equal(await plates.count(), count)
    if (width === 450) {
      // The selected agent is at the top. Browsing the last desk must
      // survive subsequent renders, even before the user clicks it.
      const scroll = await p.locator('.office-room').evaluate(async room => {
        room.scrollTop = room.scrollHeight
        const before = room.scrollTop
        for (let i = 0; i < 5; ++i) await new Promise(resolve => requestAnimationFrame(resolve))
        return { before, after: room.scrollTop }
      })
      assert.ok(scroll.before > 0)
      assert.equal(scroll.after, scroll.before, 'manual scroll should stay at the last desk')
    }
    await plates.last().scrollIntoViewIfNeeded()
    await plates.last().click()
    const rects = await plates.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
    for (const [i, a] of rects.entries()) {
      for (const b of rects.slice(i+1)) {
        assert.ok(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom,
          'nameplates should be separate at ' + width + 'px')
      }
    }
    await p.setViewportSize({ width: width + 150, height: 700 })
    await ready(p)
    const input = p.locator('.office-task-input')
    await input.fill('focus check')
    await input.press('ArrowLeft')
    assert.equal(await input.evaluate(el => el === document.activeElement && el.selectionStart), 10)
    const box = await input.boundingBox()
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 150 && box.y + box.height <= 700)
    await p.close()
  }
  for (const query of ['?count=0', '?state=loading', '?state=error']) {
    const p = await open(query)
    await p.locator('.office-empty').waitFor()
    if (query.endsWith('error')) {
      await p.locator('.office-retry').click()
      await ready(p)
    }
    await p.close()
  }
}

async function changeRoster() {
  const p=await open('?rosterChanges=1')
  await ready(p)
  await p.locator('[data-desk="nova"] .office-plate').click()
  await p.locator('.office-task-input').fill('unsent draft')
  await checkFocusedOffice(p)
  const change=async ids=>{
    await p.evaluate(detail=>window.dispatchEvent(new CustomEvent('preview-roster',{detail})),ids)
    await p.waitForFunction(n=>document.querySelectorAll('.office-plate').length===n && document.querySelectorAll('canvas.office-canvas').length===1,ids.length)
    await ready(p)
  }
  await change([5,1,2])
  assert.equal(await p.locator('.office-pick-btn').innerText(),'Nova')
  await change([0,5])
  assert.equal(await p.locator('.office-pick-btn').innerText(),'Atlas')
  assert.equal(await p.locator('.office-task-input').inputValue(),'unsent draft')
  await checkFocusedOffice(p)
  assert.equal(await stored(p,'jobs'),null)
  await p.close()
}

async function gesturesAndFixture() {
  const p=await open()
  await ready(p)
  const worker=p.locator('[data-person="atlas"]')
  await worker.click()
  await p.locator('.office-hearts').first().waitFor()
  await worker.hover()
  await p.mouse.down()
  await p.locator('.office-person.is-sleep').first().waitFor({timeout:3000})
  await p.mouse.up()
  await worker.hover()
  await p.mouse.down()
  await p.mouse.move(425,525,{steps:16})
  await p.mouse.up()
  await p.locator('.office-wander-layer [data-person="atlas"]').waitFor()
  const pos=(await stored(p,'seats')).atlas
  assert.ok(pos.floorX>0 && pos.floorX<1 && pos.floorZ>0 && pos.floorZ<1)
  await p.locator('[data-desk="atlas"] .office-plate').click()
  await button(p,'back to desk').click()
  await p.locator('[data-desk="atlas"] [data-person="atlas"]').waitFor()
  await p.goto(url+'?fixture=1')
  await ready(p)
  await p.locator('[data-desk="pip"] .office-input-request').waitFor({timeout:16000})
  await p.locator('[data-desk="nova"] .office-memo').waitFor()
  await p.locator('.office-wander-layer .office-person').first().waitFor({state:'detached'})
  assert.equal(await p.locator('.office-pick-btn').innerText(),'Atlas')
  await checkFocusedOffice(p)
  await p.locator('[data-desk="nova"] .office-memo').click()
  await p.waitForFunction(()=>document.querySelector('#preview-note').textContent.includes('preview-nova'))
  await p.close()
}

async function portrait() {
  const p = await open('?transient=1')
  await ready(p)
  const avatar = p.locator('button.office-avatar')
  const canvas = p.locator('.office-studio canvas')
  const draft = p.locator('.office-task-input')
  const selected = await p.locator('.office-pick-btn').innerText()
  await draft.fill('portrait draft')
  await avatar.click()
  await canvas.waitFor()
  const pixels = () => canvas.evaluate(el => el.toDataURL())
  const front = await pixels()
  assert.ok(front.length > 50000, 'the model should fill the canvas')
  await canvas.evaluate(el => new Promise(resolve => {
    const ext = el.getContext('webgl2').getExtension('WEBGL_lose_context')
    el.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(),250), {once:true})
    el.addEventListener('webglcontextrestored', () => resolve(), {once:true})
    ext.loseContext()
  }))
  const restored = await pixels()
  assert.ok(restored.length > 50000, 'restore the portrait before rotating')
  await p.keyboard.press('ArrowRight')
  await p.waitForFunction(first => document.querySelector('.office-studio canvas').toDataURL() !== first, restored)
  const turned = await pixels()
  const box = await canvas.boundingBox()
  await p.mouse.move(box.x + box.width * .25, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * .68, box.y + box.height / 2, {steps:5})
  await p.mouse.up()
  await p.waitForFunction(first => document.querySelector('.office-studio canvas').toDataURL() !== first, turned)
  await p.keyboard.press('Escape')
  await canvas.waitFor({ state:'detached' })
  await avatar.click()
  await canvas.waitFor()
  await p.locator('.office-studio-close').click()
  await canvas.waitFor({ state:'detached' })
  assert.equal(await draft.inputValue(), 'portrait draft')
  assert.equal(await p.locator('.office-pick-btn').innerText(), selected)
  assert.equal(await p.locator('canvas.office-canvas').count(), 1)
  await ready(p)
  await p.close()
}

async function graphicsFallback() {
  const p = await open()
  await ready(p)
  const lost = await p.locator('canvas.office-canvas').evaluate(canvas => {
    const ext = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    if (!ext) return false
    ext.loseContext()
    window.restoreOfficeContext = () => ext.restoreContext()
    return true
  })
  assert.ok(lost, 'test browser must support WEBGL_lose_context')
  await p.locator('.office-root:not(.is-3d) .office-plate').first().waitFor()
  await p.locator('.office-task-input').fill('retained draft')
  await p.evaluate(() => window.restoreOfficeContext())
  await ready(p)
  assert.equal(await p.locator('.office-task-input').inputValue(), 'retained draft')
  await p.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.startsWith('webgl') ? null : original.call(this, kind, ...args)
    }
  })
  await p.reload()
  await p.locator('.office-root:not(.is-3d) .office-plate').first().waitFor()
  await p.locator('button.office-avatar').click()
  await p.locator('.office-studio img').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.office-task-input').fill('fallback delivery')
  await p.locator('.office-task-send').click()
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('office-preview-trophies'))?.atlas === 1)
  await p.close()
}

try {
  const p = await open()
  await performanceSample(p)
  await interactions(p)
  await p.close()
  if (!baseline) {
    await outcomes()
    await botKeyboard()
    await legacyLayout()
    await responsive()
    await changeRoster()
    await gesturesAndFixture()
    await portrait()
    await graphicsFallback()
  }
  assert.deepEqual(errors, [])
  console.log('Browser tests passed')
} finally {
  await browser.close()
}
