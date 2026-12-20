import React from 'react'
import { createRoot } from 'react-dom/client'
import plugin from '../../plugin.js'
const fixture = new URLSearchParams(location.search).has('fixture')
const memory = new Map()
const transient = fixture || new URLSearchParams(location.search).has('transient')
let pluginTranslations
plugin.register({
  i18n: {
    register: (base, layers) => { pluginTranslations=layers.redesign.en },
    t: (key,...args) => {
      const value=key.split('.').reduce((obj,k)=>obj?.[k],pluginTranslations)
      return typeof value==='function' ? value(...args) : value ?? key
    }
  },
  storage: transient ? { get:(key,fallback)=>memory.get(key) ?? fallback,set:(key,value)=>memory.set(key,value) } : { get: (key, fallback) => { try { return JSON.parse(localStorage.getItem(`office-preview-${key}`)) ?? fallback } catch { return fallback } }, set: (key, value) => localStorage.setItem(`office-preview-${key}`, JSON.stringify(value)) },
  register: entry => { if (entry.area === 'route') createRoot(document.querySelector('#app')).render(entry.render()) },
  onDispose: () => {}
})
document.querySelector('#preview-theme').onclick = () => document.documentElement.classList.toggle('dark')
// The fixture operates real picker and composer controls. It never writes to
// the plugin's job, reward, movement or question state directly.
if (fixture) {
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
  const stage = async () => {
    for (let i=0;i<100 && !document.querySelector('.office-plate');i++) await wait(100)
    document.querySelector('.office-hint-close')?.click()
    for (const index of [5,1,2,0]) {
      document.querySelectorAll('.office-plate')[index]?.click()
      await wait(80)
      if (!index) break
      const input = document.querySelector('.office-task-input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Prepare the team briefing')
      input.dispatchEvent(new Event('input',{bubbles:true}))
      await wait(80)
      document.querySelector('.office-task-send')?.click()
      await wait(index===5 ? 350 : index===1 ? 5700 : 300)
      if (index===1) {
        document.querySelector('[data-desk=pixel] .office-memo')?.click()
        for(const el of document.querySelectorAll('.office-home')) if(el.textContent==='back to desk') el.click()
      }
    }
    document.activeElement?.blur()
  }
  stage()
}
