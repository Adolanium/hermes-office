import { useEffect, useState, useSyncExternalStore } from 'react'
export function atom(initial) {
  let value = initial
  const listeners = new Set()
  return { get: () => value, set: next => { value = next; listeners.forEach(fn => fn()) }, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) } }
}
export const useValue = state => useSyncExternalStore(state.subscribe, state.get)
export const cn = (...bits) => bits.filter(Boolean).join(' ')
export const haptic = () => {}
export const profileColor = name => ({ scout: '#dfa15d', arke: '#83b0a0', scribe: '#cf8d79', default: '#a5aacb' })[name] || '#dfa15d'
export const Tip = ({ children }) => children
export const PALETTE_AREA = 'palette', ROUTES_AREA = 'route', SIDEBAR_NAV_AREA = 'nav', STATUSBAR_AREAS = { right: 'right' }
const listeners = new Set()
const inflight = new Set()
const query = new URLSearchParams(location.search)
const outcome = query.get('outcome')
const team = ['atlas','nova','pip','echo','sage','pixel']
const colors = ['#4996dc','#75b77b','#f37f70','#ad71cf','#ffbc3b','#f8873a']
export const profiles = Array.from({length:Math.min(100,Number(query.get('count') ?? 6))}, (_,i) => ({
  name: team[i] || 'worker-' + (i+1),
  title: query.has('long') ? 'Very long agent name — צוות ' + (i+1) : undefined,
  ui_meta: { 'hermes-bots': { color: colors[i%6] } }
}))
export const host = {
  state: { busy: atom(false), profile: atom('atlas') },
  request: async (method) => method === 'profiles.list' ? { profiles } : {},
  requestProfile: async (name, method, params) => {
    const id = `preview-${name}`
    if (method === 'session.list') return { sessions: [{ id, title: 'Bot Chat' }] }
    if (method === 'session.resume') return { session_id: id, session_key: id }
    if (method === 'session.state') return { session_id: id, running: inflight.has(id), status: inflight.has(id) ? 'running' : 'idle' }
    if (method === 'prompt.submit') {
      inflight.add(id)
      if (query.has('switchOwner')) host.state.profile.set(name === 'atlas' ? 'nova' : 'atlas')
      if (outcome === 'unconfirmed') return {}
      if (outcome === 'question' || (query.has('fixture') && name === 'pip')) {
        setTimeout(() => listeners.forEach(fn => fn({session_id:id, type:'clarify.request',payload:{request_id:'preview-question'}})),350)
        return {}
      }
      setTimeout(() => {
        inflight.delete(id)
        const payload = outcome === 'failed' ? { status: 'error', error: 'Simulated task failure' } : { status: 'ok' }
        const complete = () => listeners.forEach(fn => fn({ session_id: id, type: 'message.complete', payload }))
        complete()
        if (outcome === 'duplicate') complete()
      }, outcome ? 650 : query.has('fixture') ? (name === 'pixel' ? 650 : 1800) : 6000)
    }
    return {}
  },
  onEvent: (_, fn) => { listeners.add(fn); return () => listeners.delete(fn) },
  openSession: async id => { document.querySelector('#preview-note').textContent = `Opened ${id}. This preview uses simulated tasks.` },
  notifyError: error => { document.querySelector('#preview-note').textContent = String(error) },
  navigate: () => {}
}
export function useQuery({ queryFn }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(query.get('state') === 'error')
  useEffect(() => { if (!error && query.get('state') !== 'loading') queryFn().then(setData) }, [error])
  useEffect(() => {
    if (!query.has('rosterChanges')) return
    const change = event => setData({profiles:event.detail.map(i=>profiles[i]).filter(Boolean)})
    window.addEventListener('preview-roster',change)
    return () => window.removeEventListener('preview-roster',change)
  },[])
  return { data, isLoading: !data && !error, error, refetch: () => setError(false) }
}
