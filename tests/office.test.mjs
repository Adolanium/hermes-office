import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync(new URL('../plugin.js', import.meta.url), 'utf8')

function loadHelpers() {
  const start = source.indexOf('function displayName')
  const end = source.indexOf('function botHandle')
  const moodStart = source.indexOf('function deskMood')
  const moodEnd = source.indexOf('function previewLine')
  const previewEnd = source.indexOf('function pointInRoom')

  assert.ok(start >= 0 && end > start)
  assert.ok(moodStart >= 0 && moodEnd > moodStart)
  assert.ok(previewEnd > moodEnd)

  const context = {}
  vm.runInNewContext(
    `${source.slice(start, end)}\nconst DRAG_PX = 8;\nconst BOT_CHAT_TITLE = 'Bot Chat';\nconst JOBS_SCHEMA_VERSION = 1;\nconst JOB_STATES = { SUBMITTING: 'submitting', RUNNING: 'running', COMPLETED: 'completed', FAILED: 'failed', UNKNOWN: 'unknown' };\nconst TASK_PROMPT_MAX = 4000;\n${source.slice(moodStart, previewEnd)}\nglobalThis.__h = { displayName, deskMood, previewLine, faceMood, movedEnough, near, isNightHour, stickyText, clockLabel, clockHands, nextClockKind, pickBotChatRow, roamMs, easeInOut, resolvePicked, backdropNames, nextBackdrop, idleBotNames, chairCountForGame, pickFreeStool, nextBarStand, placeChairs, assignChairs, beginWalk, advanceWalk, walkHop, freshPizza, claimPizza, gameRing, ringPoint, hopCourse, hopSquash, walkEase, nameHash, typedText, skyState, isBored, weekStart, weekBump, weekLine, completionToken, taskTransition, normalizeJobs, pendingOfficeRequest, answeredOfficeTask, jobIsActive, jobAllowsSubmission, pickBotRoute, headerLine, quietStatus, monthStart, monthBump, monthLeader };`,
    context
  )

  return context.__h
}

test('deskMood is think only for the focused live turn', () => {
  const { deskMood } = loadHelpers()

  assert.equal(deskMood({ isActive: true, turnBusy: true }), 'think')
  assert.equal(deskMood({ isActive: true, turnBusy: false }), 'idle')
  assert.equal(deskMood({ isActive: false, turnBusy: true }), 'idle')
  assert.equal(deskMood({ isActive: false, turnBusy: false, tasked: true }), 'think')
})

test('pickBotChatRow keeps the pinned Bot Chat when it still exists', () => {
  const { pickBotChatRow } = loadHelpers()
  const rows = [
    { id: 'scratch', title: 'Notes' },
    { id: 'forever', title: 'Bot Chat' }
  ]

  assert.equal(pickBotChatRow(rows, 'forever'), 'forever')
  assert.equal(pickBotChatRow(rows, 'gone'), 'forever')
  assert.equal(pickBotChatRow([{ id: 'only', title: 'Other' }], null), null)
  assert.equal(pickBotChatRow([], 'gone'), null)
})

test('resolvePicked matches the task bar to the outlined desk', () => {
  const { resolvePicked } = loadHelpers()
  const roster = [{ name: 'default' }, { name: 'scout' }]

  assert.equal(resolvePicked(roster, null, 'scout'), 'scout')
  assert.equal(resolvePicked(roster, 'default', 'scout'), 'default')
  assert.equal(resolvePicked(roster, 'gone', 'also-gone'), 'default')
})

test('displayName prefers a custom title and calls default Hermes', () => {
  const { displayName } = loadHelpers()

  assert.equal(displayName({ name: 'default' }, {}), 'Hermes')
  assert.equal(displayName({ name: 'scribe' }, { title: 'Notes' }), 'Notes')
})

test('previewLine falls back when the bot has no last message', () => {
  const { previewLine } = loadHelpers()

  assert.equal(previewLine({}), 'Waiting for a task')
  assert.ok(previewLine({ last_session: { preview: 'Hello there' } }).includes('Hello'))
})

test('faceMood prefers held, then pet, then shy, then think', () => {
  const { faceMood } = loadHelpers()

  assert.equal(faceMood({ held: true, pet: true, shy: true, think: true }), 'held')
  assert.equal(faceMood({ held: true, asleep: true }), 'sleep')
  assert.equal(faceMood({ held: false, pet: true, shy: true, think: true }), 'pet')
  assert.equal(faceMood({ clap: true, think: true }), 'clap')
  assert.equal(faceMood({ held: false, pet: false, shy: true, think: true }), 'shy')
  assert.equal(faceMood({ held: false, pet: false, shy: false, think: true }), 'think')
  assert.equal(faceMood({}), 'idle')
})

test('isNightHour is late evening or early morning', () => {
  const { isNightHour } = loadHelpers()

  assert.equal(isNightHour(new Date(2026, 0, 1, 21)), true)
  assert.equal(isNightHour(new Date(2026, 0, 1, 3)), true)
  assert.equal(isNightHour(new Date(2026, 0, 1, 14)), false)
})

test('near uses a radius', () => {
  const { near } = loadHelpers()

  assert.equal(near({ x: 0, y: 0 }, { x: 3, y: 4 }, 6), true)
  assert.equal(near({ x: 0, y: 0 }, { x: 10, y: 0 }, 6), false)
})

test('movedEnough ignores tiny pointer jitter', () => {
  const { movedEnough } = loadHelpers()

  assert.equal(movedEnough({ x: 0, y: 0 }, { x: 3, y: 3 }), false)
  assert.equal(movedEnough({ x: 0, y: 0 }, { x: 10, y: 0 }), true)
})

test('clockHands are 24 hour digits plus analog angles', () => {
  const { clockLabel, clockHands, nextClockKind } = loadHelpers()
  const noon = new Date(2026, 0, 1, 15, 0)

  assert.equal(clockLabel(noon), '15:00')
  assert.equal(clockHands(noon).hour, 90)
  assert.equal(clockHands(noon).minute, 0)
  assert.equal(nextClockKind('digital'), 'analog')
  assert.equal(nextClockKind('analog'), 'digital')
})

test('easeInOut starts slow, hits the middle, and finishes slow', () => {
  const { easeInOut } = loadHelpers()

  assert.equal(easeInOut(0), 0)
  assert.equal(easeInOut(1), 1)
  assert.ok(easeInOut(0.25) < 0.25)
  assert.ok(easeInOut(0.75) > 0.75)
})

test('roamMs is longer for a farther walk, and stays in range', () => {
  const { roamMs } = loadHelpers()
  const short = roamMs({ x: 0, y: 0 }, { x: 20, y: 0 })
  const long = roamMs({ x: 0, y: 0 }, { x: 400, y: 0 })

  assert.ok(short >= 1400)
  assert.ok(long > short)
  assert.ok(long <= 4200)
})

test('plugin id matches the folder contract', () => {
  assert.match(source, /const ID = 'hermes-office'/)
  assert.match(source, /id: ID/)
  assert.match(source, /path: '\/office'/)
})

test('floor keeps bot and task controls without extra menus or games', () => {
  assert.doesNotMatch(source, /Office newspaper|Furnish|Toy drawer|Office settings|startMusicalChairs|startHopscotch|beginOfficeIncident/)
  assert.match(source, /jsx\(TaskBar,/)
  assert.match(source, /children: 'back to desk'/)
  assert.match(source, /className: 'office-wall'/)
  assert.doesNotMatch(source, /office-backdrop/)
  assert.doesNotMatch(source, /data:image\/jpeg;base64,/)
  assert.doesNotMatch(source, /AudioContext/)
})

function loadRouting(host) {
  const start = source.indexOf('const botRouteCache = new Map()')
  const end = source.indexOf('function outputText', start)
  assert.ok(start >= 0 && end > start)

  const context = { host }
  vm.runInNewContext(
    `${source.slice(start, end)}\nglobalThis.__r = { botOwnerRoute, pickBotRoute, requestForBot, withBotLease };`,
    context
  )
  return context.__r
}

function loadSkins() {
  const start = source.indexOf('const WALL_H = ')
  const end = source.indexOf("const BOT_CHAT_TITLE = 'Bot Chat'")
  assert.ok(start >= 0 && end > start)

  const context = {}
  vm.runInNewContext(`${source.slice(start, end)}\nglobalThis.__s = { WALL_H, OFFICE_SKINS, skinCss, svgUri };`, context)
  return context.__s
}

test('every room skin is a flat wall band plus a seamless floor tile', () => {
  const { WALL_H, OFFICE_SKINS, skinCss } = loadSkins()
  const names = Object.keys(OFFICE_SKINS)

  assert.deepEqual(names, ['carpet'])

  for (const name of names) {
    const skin = OFFICE_SKINS[name]
    assert.match(skin.wall, /^data:image\/svg\+xml;charset=utf-8,/, `${name} wall`)
    assert.match(skin.floor, /^data:image\/svg\+xml;charset=utf-8,/, `${name} floor`)
    assert.match(skin.wallSize, new RegExp(`^\\d+px ${WALL_H}px$`), `${name} wall band is ${WALL_H}px tall`)
    assert.match(skin.floorSize, /^\d+px \d+px$/, `${name} floor tile has an explicit size`)
    assert.ok(decodeURIComponent(skin.wall).length < 8000, `${name} wall stays small`)
    assert.ok(decodeURIComponent(skin.floor).length < 8000, `${name} floor stays small`)

    const css = skinCss(name, skin)
    assert.match(css, new RegExp(`\\.office-room\\.is-${name} \\{ background: url\\("data:image/svg\\+xml`))
    assert.match(css, /repeat local/, 'floor tile scrolls with the desks')
    assert.match(css, /repeat-x/, 'wall repeats along the top only')
    assert.match(css, new RegExp(`\\.office-root\\.is-night \\.office-room\\.is-${name} `), 'night tint exists')
  }
})

test('svgUri collapses whitespace and encodes the markup', () => {
  const { svgUri } = loadSkins()
  const uri = svgUri(`<svg xmlns='http://www.w3.org/2000/svg'>
    <rect width='1' height='1'/>
  </svg>`)

  assert.equal(uri, `data:image/svg+xml;charset=utf-8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg'><rect width='1' height='1'/></svg>")}`)
})

test('old room choices resolve to the single carpet office', () => {
  const { backdropNames, nextBackdrop } = loadHelpers()

  assert.equal(backdropNames().join(','), 'carpet')
  assert.equal(nextBackdrop('carpet'), 'carpet')
  assert.equal(nextBackdrop('nightclub'), 'carpet')
  assert.equal(nextBackdrop('pizza'), 'carpet')
  assert.equal(nextBackdrop('nope'), 'carpet')
})

test('first bot to the pizza counter gets the slice, the rest get nothing', () => {
  const { freshPizza, claimPizza } = loadHelpers()
  const pie = freshPizza(1000)

  assert.equal(pie.winner, null)
  assert.equal(pie.at, 1000)

  const first = claimPizza(pie, 'scout', 1500)
  assert.equal(first.won, true)
  assert.equal(first.pizza.winner, 'scout')

  const second = claimPizza(first.pizza, 'scribe', 1900)
  assert.equal(second.won, false)
  assert.equal(second.pizza.winner, 'scout', 'the pie remembers who took the slice')

  const again = claimPizza(first.pizza, 'scout', 2200)
  assert.equal(again.won, true, 'the winner walking up again still has their slice')

  const next = claimPizza(freshPizza(3000), 'scribe', 3100)
  assert.equal(next.won, true, 'a new round is a new pie')
  assert.equal(claimPizza(null, 'solo', 10).won, true)
})

test('task completions leave a result at the desk without starting activities', () => {
  assert.match(source, /function startRound\(name, roundToken = null\)/)
  assert.match(source, /leaveNote\(name, now\)/)
  assert.doesNotMatch(source, /goBar: true|startWalkToBar|rememberOffice|tickOfficeLife/)
})

test('idleBotNames leaves thinking bots at their desks', () => {
  const { idleBotNames } = loadHelpers()
  const roster = [{ name: 'scout' }, { name: 'scribe' }, { name: 'default' }]

  assert.deepEqual(idleBotNames(roster, { scout: { t0: 1 } }, 'default', true), ['scribe'])
  assert.deepEqual(idleBotNames(roster, {}, 'scribe', false), ['scout', 'scribe', 'default'])
})

test('chairCountForGame is always one short', () => {
  const { chairCountForGame } = loadHelpers()

  assert.equal(chairCountForGame(4), 3)
  assert.equal(chairCountForGame(1), 0)
  assert.equal(chairCountForGame(0), 0)
})

test('pickFreeStool skips taken spots, then stands beside the last one', () => {
  const { pickFreeStool, nextBarStand } = loadHelpers()
  const stools = [
    { id: '0', x: 0, y: 0 },
    { id: '1', x: 80, y: 0 }
  ]

  assert.equal(pickFreeStool(stools, [{ x: 2, y: 1 }]).id, '1')
  assert.equal(pickFreeStool(stools, []), stools[0])
  assert.equal(nextBarStand(stools, [{ x: 0, y: 0 }, { x: 80, y: 0 }]).id, 'stand-2')
  assert.equal(nextBarStand([], []), null)
})

test('musical chairs sit in the middle and players circle further out', () => {
  const { placeChairs, gameRing, ringPoint } = loadHelpers()
  const box = { x0: 0, y0: 0, x1: 400, y1: 300 }
  const chairs = placeChairs(3, box)
  const cx = chairs.reduce((sum, c) => sum + c.x + 15, 0) / 3
  const cy = chairs.reduce((sum, c) => sum + c.y + 15, 0) / 3

  assert.ok(Math.abs(cx - 200) < 2 && Math.abs(cy - 150) < 2, 'chairs are centred in the box')
  assert.equal(new Set(chairs.map(c => c.id)).size, 3)

  const ring = gameRing(box, 3)
  assert.ok(ring.radius > 60 && ring.radius < 150, `ring is well outside the chairs (${ring.radius})`)

  const start = { x: 320, y: 129 }
  const p1 = ringPoint(ring, start, 0)
  const p2 = ringPoint(ring, p1)
  const dist = p => Math.hypot(p.x + 21 - 200, p.y + 21 - 150)
  assert.ok(Math.abs(dist(p1) - ring.radius) < 1, 'first stop is on the ring')
  assert.ok(Math.abs(dist(p2) - ring.radius) < 1, 'next stop stays on the ring')
  assert.ok(Math.hypot(p2.x - p1.x, p2.y - p1.y) > 40, 'and moves around it')
})

test('assignChairs seats everyone but one leftover', () => {
  const { assignChairs, placeChairs } = loadHelpers()
  const chairs = placeChairs(2, { x0: 0, y0: 0, x1: 200, y1: 200 })
  const result = assignChairs(
    [
      { name: 'near', x: chairs[0].x, y: chairs[0].y },
      { name: 'mid', x: chairs[1].x + 4, y: chairs[1].y },
      { name: 'far', x: 800, y: 800 }
    ],
    chairs
  )

  assert.equal(chairs.length, 2)
  assert.equal(Object.keys(result.assigned).length, 2)
  assert.equal(result.assigned.near.id, chairs[0].id)
  assert.equal(result.leftover, 'far')
})

test('hopscotch goes out and back, hops fast and flat, and squashes on landing', () => {
  const { hopCourse, hopSquash, walkEase, beginWalk, walkHop } = loadHelpers()
  const rows = [{ id: '1' }, { id: '2' }, { id: '3-4' }, { id: '5' }, { id: '6-7' }, { id: '8' }]
  const course = hopCourse(rows).map(r => r.id)

  assert.deepEqual(course, ['1', '2', '3-4', '5', '6-7', '8', '6-7', '5', '3-4', '2', '1'])
  assert.deepEqual(hopCourse([{ id: 'x' }]).map(r => r.id), ['x'])

  const hop = beginWalk({ x: 0, y: 0 }, { x: 0, y: 30 }, 0, 'hopscotch')
  assert.ok(hop.ms >= 360 && hop.ms <= 420, 'a short hop is quick (' + hop.ms + ')')
  assert.equal(walkEase(0.25, 'hopscotch'), 0.25, 'hops travel at a steady speed')
  assert.ok(walkEase(0.25, 'bar') < 0.25, 'walks still ease in')
  assert.equal(walkHop(0.5, 'hopscotch'), 16)
  assert.equal(walkHop(0, 'hopscotch'), 0)

  const land = hopSquash(0.02, 'hopscotch')
  const air = hopSquash(0.6, 'hopscotch')
  const rise = hopSquash(0.24, 'hopscotch')
  assert.ok(land.sx > 1 && land.sy < 1, 'squash on landing')
  assert.ok(rise.sy > 1 && rise.sx < 1, 'stretch on take off')
  assert.equal(air.sx, 1)
  assert.equal(air.sy, 1)
  const flat = hopSquash(0.02, 'bar')
  assert.equal(flat.sx, 1)
  assert.equal(flat.sy, 1)
})

test('typedText types out the screen and nameHash is stable', () => {
  const { typedText, nameHash } = loadHelpers()

  assert.equal(typedText('hello', 0), '▍')
  assert.equal(typedText('hello', 1000 / 28 * 2 + 1), 'he▍')
  assert.equal(typedText('hello', 5000), 'hello')
  assert.equal(typedText('', 5000), '')
  assert.equal(nameHash('scout'), nameHash('scout'))
  assert.notEqual(nameHash('scout'), nameHash('scribe'))
  assert.ok(nameHash('') === 0)
})

test('skyState shares the night window with the room tint and sweeps 0..1', () => {
  const { skyState, isNightHour } = loadHelpers()
  const noon = new Date(2026, 5, 10, 13, 0)
  const dusk = new Date(2026, 5, 10, 18, 0)
  const late = new Date(2026, 5, 10, 22, 0)
  const early = new Date(2026, 5, 11, 4, 0)

  assert.equal(skyState(noon).night, isNightHour(noon))
  assert.equal(skyState(late).night, isNightHour(late))
  assert.equal(skyState(noon).tone, 'day')
  assert.equal(skyState(dusk).tone, 'dusk')
  assert.equal(skyState(late).tone, 'night')
  assert.ok(skyState(noon).t > 0.4 && skyState(noon).t < 0.6, 'sun near the top at 1pm')
  assert.ok(skyState(late).t > 0.2 && skyState(late).t < 0.3, 'moon a quarter across at 10pm')
  assert.ok(skyState(early).t > 0.7, 'moon most of the way at 4am')
  assert.equal(skyState(new Date(2026, 5, 10, 7, 0)).t, 0)
})

test('bored bots, weekly counters, and the recap line', () => {
  const { isBored, weekStart, weekBump, weekLine, faceMood } = loadHelpers()
  const day = 24 * 60 * 60 * 1000

  assert.equal(isBored(0, 10 * day), false, 'never tasked is not bored')
  assert.equal(isBored(1 * day, 2 * day), false)
  assert.equal(isBored(1 * day, 4 * day), true)
  assert.equal(faceMood({ bored: true }), 'bored')
  assert.equal(faceMood({ bored: true, think: true }), 'think')

  const wed = new Date(2026, 7, 19, 15, 0)
  const mon = new Date(weekStart(wed))
  assert.equal(mon.getDay(), 1)
  assert.equal(mon.getHours(), 0)
  assert.equal(weekStart(new Date(2026, 7, 17, 0, 0)), weekStart(wed), 'monday itself is the same week')

  let w = weekBump(null, 'tasks', 'scout', wed.getTime())
  w = weekBump(w, 'pizza', 'scout', wed.getTime())
  w = weekBump(w, 'pizza', 'scout', wed.getTime())
  w = weekBump(w, 'hops', 'scribe', wed.getTime())
  assert.equal(w.tasks, 1)
  assert.equal(w.pizzas.scout, 2)
  assert.equal(w.hops, 1)
  assert.equal(weekLine(w), 'This week: 1 task, scout ate 2 pizzas, 1 hop')
  assert.equal(weekLine(null), null)

  const nextWeek = weekBump(w, 'tasks', 'scout', wed.getTime() + 7 * day)
  assert.equal(nextWeek.tasks, 1, 'a new monday starts fresh')
  assert.equal(nextWeek.hops, 0)
})

test('a round celebrates once even when two paths see the completion', () => {
  const { completionToken } = loadHelpers()

  const fresh = { round: 1000 }
  const token = completionToken(fresh)
  assert.equal(token, 1000, 'first completion of a round goes through')
  assert.equal(completionToken({ ...fresh, doneRound: token }), null, 'second path for the same round is ignored')
  assert.equal(completionToken({ round: 2000, doneRound: 1000 }), 2000, 'a new round can celebrate again')
  assert.equal(completionToken({}), 0, 'old state without a token still celebrates once')
  assert.equal(completionToken({ doneRound: 0 }), null)
})

test('task reducer keeps ambiguous recovery unknown and rejects stale generations', () => {
  const { taskTransition, normalizeJobs } = loadHelpers()
  const job = { id: 'office-1', profile: 'scout', storedSessionId: 'stored-1', prompt: 'read tests', state: 'running', effectsApplied: false }
  assert.equal(taskTransition(job, { type: 'unknown', id: 'other' }), job)
  assert.equal(taskTransition(job, { type: 'unknown', id: job.id }).state, 'unknown')
  assert.equal(taskTransition(job, { type: 'completed', id: job.id }).state, 'completed')
  assert.equal(normalizeJobs({ version: 1, records: { scout: job, broken: { state: 'running' } } }).scout.prompt, 'read tests')
  assert.equal(normalizeJobs({ version: 1, records: { scout: { ...job, state: 'wat' } } }).scout.state, 'unknown')
  assert.equal(Object.keys(normalizeJobs({ version: 2, records: { scout: job } })).length, 0)
})

test('task reducer records explicit failures and ignores late terminal reversals', () => {
  const { taskTransition, jobIsActive, jobAllowsSubmission } = loadHelpers()
  const job = { id: 'office-2', state: 'submitting' }
  const failed = taskTransition(job, { type: 'failed', id: job.id, error: 'provider unavailable' })
  assert.equal(failed.state, 'failed')
  assert.equal(failed.error, 'provider unavailable')
  assert.equal(taskTransition(failed, { type: 'completed', id: job.id }), failed)
  assert.equal(jobIsActive(job), true, 'submitting is an active lifecycle state')
  assert.equal(jobIsActive({ state: 'running' }), true)
  assert.equal(jobAllowsSubmission({ state: 'running' }), false)
  assert.equal(jobAllowsSubmission(failed), true, 'a proven failure can be retried as a new generation')
  assert.equal(jobAllowsSubmission({ state: 'completed' }), true, 'a completed bot can receive another task')
})

test('route selection stays on the active connection and fails on ambiguity', () => {
  const { pickBotRoute } = loadHelpers()
  const routes = [
    { connectionId: 'local', profile: 'scout', targetProfile: 'scout' },
    { connectionId: 'vps', profile: 'scout', targetProfile: 'worker' }
  ]

  assert.equal(pickBotRoute(routes, 'scout', 'vps').connectionId, 'vps')
  assert.equal(pickBotRoute([routes[0]], 'scout', null).connectionId, 'local')
  assert.throws(() => pickBotRoute(routes, 'scout', null), /more than one connection owner/)
  assert.equal(pickBotRoute(routes, 'missing', 'vps'), null)
})

test('requestForBot sends through the exact route and rewrites backend profile operands', async () => {
  const calls = []
  const routes = [
    { connectionId: 'local', profile: 'scout', targetProfile: 'scout' },
    { connectionId: 'vps', profile: 'scout', targetProfile: 'worker' }
  ]
  const host = {
    state: { connectionId: { get: () => 'vps' }, profile: { get: () => 'default' } },
    profileRoutes: async () => routes,
    requestProfile: async (...args) => { calls.push(args); return { ok: true } },
    request: async () => { throw new Error('ambient request must not run') }
  }
  const { requestForBot } = loadRouting(host)

  await requestForBot({ name: 'scout' }, 'session.list', { profile: 'scout' })
  await requestForBot({ name: 'scout' }, 'profiles.configure', { name: 'scout', ui_meta: {} })

  assert.equal(calls.length, 2)
  assert.equal(calls[0][0].connectionId, 'vps')
  assert.equal(calls[0][2].profile, 'worker')
  assert.equal(calls[1][2].name, 'worker')
})

test('withBotLease retains one routed session sequence and always releases it', async () => {
  const events = []
  const route = { connectionId: 'vps', profile: 'scout', targetProfile: 'worker' }
  const host = {
    state: { connectionId: { get: () => 'vps' }, profile: { get: () => 'default' } },
    profileRoutes: async () => [route],
    retainProfile: async owner => {
      events.push(`retain:${owner.connectionId}`)
      return () => events.push('release')
    }
  }
  const { withBotLease } = loadRouting(host)

  await withBotLease({ name: 'scout' }, async owner => events.push(`run:${owner.targetProfile}`))
  assert.deepEqual(events, ['retain:vps', 'run:worker', 'release'])
})

test('requestForBot fails closed when a registry owner cannot be resolved', async () => {
  let dispatched = false
  const host = {
    state: { connectionId: { get: () => 'missing' }, profile: { get: () => 'default' } },
    profileRoutes: async () => [{ connectionId: 'vps', profile: 'scout', targetProfile: 'worker' }],
    requestProfile: async () => { dispatched = true },
    request: async () => { dispatched = true }
  }
  const { requestForBot } = loadRouting(host)

  await assert.rejects(requestForBot({ name: 'scout' }, 'session.list', {}), /connection owner/)
  assert.equal(dispatched, false)
})

test('storage hydration is synchronous and legacy keys remain unchanged', () => {
  assert.match(source, /ctx\.storage\?\.get\?\.\('seats', null\)/)
  assert.match(source, /ctx\.storage\?\.get\?\.\('trophies', null\)/)
  assert.match(source, /ctx\.storage\?\.get\?\.\(JOBS_STORAGE_KEY, null\)/)
  assert.doesNotMatch(source, /Promise\.resolve\(ctx\.storage/)
  for (const key of ['seats', 'clock', 'clockPos', 'lastTask', 'month', 'week', 'hintStage', 'news', 'ritualHour', 'trophies', 'officeLife']) {
    assert.match(source, new RegExp(`get\\?\\.\\('${key}'`), `${key} still hydrates under its legacy key`)
  }
})

test('completion wiring uses session-owned events and no arbitrary new-chat fallback', () => {
  assert.match(source, /const round = completionToken\(row\)/)
  assert.equal((source.match(/celebrate\(/g) || []).length, 2, 'one definition and one session-owned call site')
  assert.match(source, /round: roundToken \|\|/, 'startRound stamps the unique round')
  assert.match(source, /host\.onEvent\('\*', handleJobEvent\)/, 'completion events are correlated through the host event seam')
  assert.match(source, /row\.connectionId && event\.connectionId/, 'events are owner-qualified when the gateway supplies an owner')
  assert.doesNotMatch(source, /host\.newChat/)
  assert.doesNotMatch(source, /tell me about yourself/)
  assert.match(source, /usePulse\(moving \? 16 : 240\)/, 'the 60fps loop only runs while something moves')
})

test('desk task state is passed as a prop instead of reading an undefined jobs variable', () => {
  const start = source.indexOf('function Desk(')
  const end = source.indexOf('function Doodle', start)
  const desk = source.slice(start, end)
  assert.match(desk, /taskState/)
  assert.doesNotMatch(desk, /jobs\[bot\.name\]/)
})

test('keyboard, drag, responsive, recovery, and reduced-motion contracts are hardened', () => {
  assert.match(source, /event\.defaultPrevented \|\| event\.repeat \|\| interactive/)
  assert.match(source, /addEventListener\('pointercancel', cancel\)/)
  assert.match(source, /removeEventListener\('pointercancel', cancel\)/)
  assert.match(source, /addEventListener\('blur', cancel\)/)
  // The page's own width, not the window's: the redesign's rail and side panes take room too.
  assert.match(source, /\.office-root \{[^}]*container-type:inline-size/)
  assert.match(source, /@container \(max-width: 600px\)/)
  assert.match(source, /@container \(max-width: 360px\)/)
  assert.match(source, /pluginCtx\?\.os\?\.writeClipboard/)
  assert.match(source, /children: 'dismiss'/)
  const rm = source.slice(source.indexOf('@media (prefers-reduced-motion: reduce)'))
  assert.match(rm, /\.office-confetti \{ display:none !important; \}/)
})

test('header names and quiet labels', () => {
  const { headerLine, quietStatus } = loadHelpers()

  assert.equal(headerLine(['Scout'], 'thinking', 'thinking'), 'Scout thinking')
  assert.equal(headerLine(['Scout', 'Arke'], 'has news', 'have news'), 'Scout, Arke have news')
  assert.equal(headerLine(['Scout', 'Arke', 'Hermes', 'Nyx'], 'thinking', 'thinking'), 'Scout, Arke +2 thinking')
  assert.equal(headerLine([], 'x', 'y'), '')

  assert.equal(quietStatus('here'), true)
  assert.equal(quietStatus('at desk'), true)
  assert.equal(quietStatus('exploring'), true)
  assert.equal(quietStatus('thinking'), false)
  assert.equal(quietStatus('bored'), false)
  assert.equal(quietStatus('pizza!'), false)
})

test('employee of the month: most tasks wins, ties keep the holder, new month resets', () => {
  const { monthStart, monthBump, monthLeader } = loadHelpers()
  const aug = new Date(2026, 7, 18, 12).getTime()
  const sep = new Date(2026, 8, 2, 9).getTime()

  assert.equal(new Date(monthStart(new Date(aug))).getDate(), 1)
  assert.equal(new Date(monthStart(new Date(aug))).getMonth(), 7)

  let m = monthBump(null, 'scout', aug)
  assert.equal(m.holder, 'scout')
  m = monthBump(m, 'arke', aug)
  assert.equal(m.holder, 'scout', 'a tie does not steal the frame')
  m = monthBump(m, 'arke', aug)
  assert.equal(m.holder, 'arke', 'passing the holder does')
  assert.equal(m.tasks.scout, 1)
  assert.equal(m.tasks.arke, 2)
  assert.equal(monthLeader({ tasks: {} }, 'x'), null)

  const fresh = monthBump(m, 'scout', sep)
  assert.equal(fresh.holder, 'scout', 'september starts from zero')
  assert.deepEqual(Object.keys(fresh.tasks), ['scout'])
})

test('advanceWalk follows a hopscotch path then arrives', () => {
  const { beginWalk, advanceWalk, walkHop } = loadHelpers()
  const first = beginWalk({ x: 0, y: 0 }, { x: 10, y: 0 }, 0, 'hopscotch', [{ x: 20, y: 0 }])
  const mid = advanceWalk(first, first.t0 + first.ms)
  const end = advanceWalk(mid.walk, mid.walk.t0 + mid.walk.ms)

  assert.equal(mid.done, false)
  assert.equal(mid.walk.to.x, 20)
  assert.equal(end.arrived, true)
  assert.equal(end.kind, 'hopscotch')
  assert.ok(walkHop(0.5, 'hopscotch') > walkHop(0.5, 'roam'))
  assert.equal(walkHop(1, 'hopscotch'), 0)
})

test('face: eyes have their own gaze and blink clocks, per-eye groups, and parked lids', () => {
  const faceStart = source.indexOf('function WorkerFace(')
  const faceEnd = source.indexOf('function statusText(')
  assert.ok(faceStart > 0 && faceEnd > faceStart)
  const face = source.slice(faceStart, faceEnd)

  // Gaze wrapper and blink group each get a per-bot duration and delay.
  assert.match(face, /className: 'office-gaze',\s*style: \{\s*animationDuration/)
  assert.match(face, /className: cn\('office-blink', hash % 4 === 0 && 'is-double'\)/)
  // Per-eye groups so a head turn can narrow one eye, plus a lid per eye.
  assert.match(face, /office-eye-l/)
  assert.match(face, /office-eye-r/)
  assert.match(face, /className: 'office-lid'/)
  // Sad lids are drawn only when asked for, and slant up toward the middle.
  assert.match(face, /opacity: sad \? 1 : 0/)
  assert.match(face, /rotate\(\$\{side === 'l' \? -18 : 18\}/)
})

test('face css: idle gaze, double blink, think turn, geometry morph, reduced motion', () => {
  assert.match(source, /@keyframes office-gaze /)
  assert.match(source, /@keyframes office-blink-double /)
  assert.match(source, /\.office-blink\.is-double \{ animation-name: office-blink-double; \}/)
  assert.match(source, /\.office-face-think \.office-eyes \{ animation: office-eyes-turn/)
  assert.match(source, /\.office-face-think \.office-eye-l \{ animation: office-eye-far/)
  assert.match(source, /\.office-face-think \.office-eye-r \{ animation: office-eye-near/)
  assert.match(source, /\.office-pupil, \.office-lid \{ transition: cx \.3s ease, cy \.3s ease, rx \.3s ease, ry \.3s ease/)
  // Reduced motion turns the new animations off too.
  const rm = source.slice(source.indexOf('@media (prefers-reduced-motion: reduce)'))
  assert.match(rm, /\.office-gaze/)
  assert.match(rm, /\.office-face-think \.office-eye-l/)
  assert.match(rm, /\.office-pupil, \.office-lid \{ transition: none; \}/)
})

test('person: sad face when left out of chairs or pizza, only while idle', () => {
  assert.match(source, /sad: Boolean\(noPizza \|\| leftover\) && \(face === 'idle' \|\| face === 'stretch'\)/)
})

test('an owner snapshot restores a pending question without copying its contents', () => {
  const { pendingOfficeRequest } = loadHelpers()
  const state = { session_id:'current', open_requests:[
    { id:'elsewhere', method:'clarify', params:{session_id:'other'} },
    { id:'device', method:'device.camera' },
    { id:'here', method:'clarify', params:{session_id:'current', questions:['Choose?']} }
  ] }
  const request = pendingOfficeRequest(state)
  assert.equal(request.type,'clarify.request')
  assert.deepEqual({...request.payload}, {request_id:'here'})
  state.open_requests.pop()
  assert.equal(pendingOfficeRequest(state),null)
})

test('statusless Desktop snapshots need a matching new final answer before delivery', () => {
  const { answeredOfficeTask, normalizeJobs } = loadHelpers()
  const job = {id:'1', profile:'atlas', storedSessionId:'stored', beforeCount:4, state:'running', prompt:'Write a post'}
  const state = {message_count:6,running:false,open_requests:[],pending:[]}
  const prompt = {role:'user',text:job.prompt}
  const answer = {role:'assistant',text:'Ready.'}
  const page = {session_id:'stored',rows:[prompt,answer]}
  const restored = normalizeJobs({version:1,records:{atlas:job}}).atlas
  assert.equal(answeredOfficeTask(restored,state,page),true)
  assert.equal(answeredOfficeTask({...job,beforeCount:null},state,page),false)
  assert.equal(answeredOfficeTask(job,state,{...page,session_id:'other'}),false)
  for (const blocked of [{message_count:4},{running:true},{status:'error'},{open_requests:[{}]},{pending:[{}]},{hydrating:true}]) {
    assert.equal(answeredOfficeTask(job,{...state,...blocked},page),false)
  }
  for (const rows of [[prompt],[prompt,{...answer,text:''}],[prompt,{...answer,tool_calls:[{}]}],[prompt,answer,{role:'user',text:'Another task'},answer]]) {
    assert.equal(answeredOfficeTask(job,state,{...page,rows}),false)
  }
})
