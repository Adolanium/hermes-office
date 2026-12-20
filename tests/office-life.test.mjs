import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync(new URL('../plugin.js', import.meta.url), 'utf8')
const slice = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)))
const plain = value => JSON.parse(JSON.stringify(value))

function setup() {
  const atom = value => ({ get: () => value, set: next => { value = next } })
  const context = {
    atom, $officeInput: atom({}),
    JOB_STATES: { SUBMITTING: 'submitting', RUNNING: 'running' }
  }
  vm.runInNewContext([
    slice('function nameHash(', 'function typedText('),
    slice('function jobIsActive(', 'function jobAllowsSubmission('),
    slice('const OFFICE_QUIRKS =', 'function PropArt('),
    'globalThis.life = { normalizeOfficeLife, officeQuirk, handleOfficeInput, $officeLife }'
  ].join('\n'), context)
  return { ...context.life, context }
}

test('legacy layout validates quirks and coordinates without loading scene history', () => {
  const h = setup()
  const life = h.normalizeOfficeLife({ chaos: 'invalid', quirks: { scout: 'mugs', arke: 'bad' }, props: { cat: { x: -400, y: 200 }, fan: { x: 'bad', y: 5 } }, stories: Array.from({ length: 80 }, (_, at) => ({ at, text: 'recorded', cast: ['scout'], scene: 'missing' })) })
  assert.deepEqual(plain(life.quirks), { scout: 'mugs' })
  assert.deepEqual(plain(life.props.cat), { x: 6, y: 88, visible: true })
  assert.equal(life.props.fan, undefined)
  assert.equal(life.chaos, undefined)
  assert.equal(life.stories, undefined)
})

test('personality stays stable and saved choices override the default', () => {
  const h = setup()
  const first = h.officeQuirk('scout').id
  assert.equal(h.officeQuirk('scout').id, first)
  h.$officeLife.set(h.normalizeOfficeLife({ quirks: { scout: 'quiet' } }))
  assert.equal(h.officeQuirk('scout').id, 'quiet')
})

test('input requests clear only on their matching resolution or the turn ending', () => {
  const h = setup(), row = { state: 'running', id: 'job-1' }
  h.handleOfficeInput('scout', row, { type: 'clarify.request', payload: { request_id: 'new' } })
  h.handleOfficeInput('scout', row, { type: 'clarify.expire', payload: { request_id: 'old' } })
  assert.equal(h.context.$officeInput.get().scout.id, 'new')
  h.handleOfficeInput('scout', row, { type: 'tool.complete', payload: { tool_id: 'new' } })
  assert.equal(h.context.$officeInput.get().scout, undefined)
  h.handleOfficeInput('scout', { state: 'completed' }, { type: 'approval.request', payload: { request_id: 'late' } })
  assert.equal(h.context.$officeInput.get().scout, undefined)
})
