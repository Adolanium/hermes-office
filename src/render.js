import {lighting} from './lighting.js'
import * as T from './three.js'
import {environment} from './environment.js'
import {robot} from './robots.js'
import {layoutFor,elevation} from './layout.mjs'
import css from './office.css'
export {aisle,floorSeat,seatAt} from './layout.mjs'
export {studio} from './studio.js'
export {avatar} from './robots.js'
export {css}

function disposeScene(scene, rigs) {
  const resources = new Set()
  for (const rig of rigs) {
    scene.remove(rig.group,rig.deskGroup)
    rig.dispose()
  }
  scene.traverse(node=>{
    if (node.isInstancedMesh) resources.add(node)
    for (const r of [node.geometry,node.material,node.material?.map,node.shadow]) if (r) resources.add(r)
  })
  for (const resource of resources) resource.dispose()
  scene.clear()
}

function setPoint(element,point) {
  if (!element) return
  element.style.setProperty('--ox',point.x+'px')
  element.style.setProperty('--oy',point.y+'px')
}

function placeControls(room,layout) {
  const {project,width,desks,scale}=layout
  room.officeLayout=layout
  const portrait=project(width/2-198,15,110)
  room.style.setProperty('--portrait-x',portrait.x+'px')
  room.style.setProperty('--portrait-y',portrait.y+'px')
  for(const [name,value] of Object.entries({sw:layout.sw,sh:layout.sh,unit:scale})) room.style.setProperty('--'+name,value+'px')
  room.querySelectorAll('[data-desk]').forEach((desk,i)=>{
    const {x,z}=desks[i]
    setPoint(desk,project(x,z,91))
  })
  setPoint(room.querySelector('.office-door'),project(width/2-54,0,84))

}

export function mount(room, snapshot, onLayout) {
  const root=room.closest('.office-root'), wrap=room.parentElement
  const canvas=document.createElement('canvas')
  canvas.className='office-canvas'
  canvas.setAttribute('aria-hidden','true')
  let finish,renderer,scene,layout,art,rigs=[],frame,dirty=true,lost=false,night,previousSelected
  const camera=new T.OrthographicCamera(-1,1,1,-1,1,35000)
  const fallback=()=>{
    root.classList.remove('is-3d')
    for (const plate of art?.plates || []) plate.style.removeProperty('translate')
    delete room.officeLayout
    canvas.hidden=true
    cancelAnimationFrame(frame)
  }
  const onLost=e=>{
    e.preventDefault()
    lost=true
    fallback()
    // Release VAOs before Three attaches the restored WebGL context.
    if(scene) disposeScene(scene,rigs)
    finish?.dispose()
    scene=null
    rigs=[]
  }
  function configureShadows() {
    // A separable blur runs only when the room or props change. A single
    // filtered lookup then covers the full penumbra on every animation frame.
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.VSMShadowMap
    renderer.shadowMap.autoUpdate=false
    renderer.shadowMap.needsUpdate=true
  }
  const onRestore=()=>{finish=lighting(renderer);lost=false;dirty=true;night=undefined;configureShadows();frame=requestAnimationFrame(draw)}
  function size(state) {
    const w=wrap.clientWidth,h=wrap.clientHeight
    if (!w || !h) return false
    const next=layoutFor(w,h,state.bots.length)
    const dark=state.night || !!root.closest('.dark,[data-theme="dark"]') || getComputedStyle(root).colorScheme==='dark'
    if (!scene || next.width!==layout.width || next.depth!==layout.depth || next.desks.length!==layout.desks.length || dark!==night || lost) {
      if (scene) disposeScene(scene,rigs)
      scene=new T.Scene()
      art=environment(T,scene,next,dark)
      for(const item of state.props) {
        const model=art.props[item.id], saved=state.life.props[item.id]
        if(!model) continue
        model.visible=saved?.visible ?? item.unlock===0
        if(!model.visible) continue
        const point=next.prop(item.id,saved)
        model.position.set(point.x,point.y,point.z)
      }
      rigs=state.bots.map(()=>{
        const rig=robot()
        scene.add(rig.group,rig.deskGroup)
        return rig
      })
      renderer.shadowMap.needsUpdate=true
      night=dark
    }
    root.classList.toggle('office-dusk',dark)
    const previous=layout
    layout=next
    art.clockNight=state.night
    // The theme observer watches this class list. Re-adding the same class
    // would schedule another layout and reset manual scrolling every frame.
    if (!root.classList.contains('is-3d')) root.classList.add('is-3d')
    canvas.hidden=false
    placeControls(room,layout)
    if (!previous || layout.scale!==previous.scale || layout.top!==previous.top || layout.left!==previous.left || layout.width!==previous.width || layout.depth!==previous.depth) {
      onLayout(previous,layout)
      previousSelected=null
    }
    art.plates=Array.from(room.querySelectorAll('.office-plate'))
    const dpr=Math.min(2,Math.max(1.25,window.devicePixelRatio||1),Math.sqrt(3000000/(w*h)))
    renderer.setDrawingBufferSize(w,h,dpr)
    camera.left=0
    camera.right=w/layout.scale
    camera.top=0
    camera.bottom=-h/layout.scale
    camera.updateProjectionMatrix()
    dirty=false
    return true
  }
  function draw(ms) {
    if(lost) return
    frame=requestAnimationFrame(draw)
    if(document.hidden) return
    try {
      const state=snapshot()
      if((dirty || state.night!==art?.clockNight) && !size(state)) return
      const {scale,left,top,width,project,invert}=layout
      const selected=state.bots.findIndex(b=>b.selected)
      if(selected!==previousSelected && selected>=0) {
        previousSelected=selected
        const {x,z}=layout.desks[selected], p=project(x,z,91)
        if(p.x<room.scrollLeft+55 || p.x>room.scrollLeft+room.clientWidth-125) room.scrollLeft=p.x-room.clientWidth/2+42
        if(p.y<room.scrollTop+65 || p.y>room.scrollTop+room.clientHeight-110) room.scrollTop=p.y-room.clientHeight/2
      }
      const offset=(top-room.scrollTop)/scale
      camera.position.set((room.scrollLeft-left)/scale, 16000*Math.sin(elevation)+offset*Math.cos(elevation),16000*Math.cos(elevation)-offset*Math.sin(elevation))
      camera.rotation.x=-elevation
      const time=state.reduced?0:ms*.001
      art.animateCat(time,false)
      const occupied=[]
      // Stationary labels reserve their space first. Moving labels follow the
      // same projected head positions as the keyboard and pointer targets.
      for(let i=0;i<state.bots.length;i++) {
        const plate=art.plates[i]
        if(plate && !state.bots[i].point) {
          if(plate.style.translate) plate.style.removeProperty('translate')
          const desk=layout.desks[i], pos=project(desk.x,desk.z,91)
          occupied.push({x:pos.x+43*scale,y:pos.y-64*scale,w:plate.offsetWidth})
        }
      }
      for(let i=0;i<state.bots.length;i++) {
        const b=state.bots[i], desk=layout.desks[i], rig=rigs[i]
        const p=b.point?invert(b.point.x+21,b.point.y+21,91):desk
        const plate=art.plates[i]
        if(plate && b.point) {
          const origin=project(desk.x,desk.z,91)
          const w=plate.offsetWidth
          const x=Math.max(w/2+5,Math.min(layout.sw-w/2-5,b.point.x+21))
          let y=b.point.y+21-b.hop-65*scale
          const step=y<120?32:-32
          for(let j=0;j<occupied.length && occupied.some(o=>Math.abs(o.y-y)<31 && Math.abs(o.x-x)<(o.w+w)/2+3);j++) y+=step
          occupied.push({x,y,w})
          plate.style.translate=(x-origin.x-43*scale)+'px '+(y-origin.y+64*scale)+'px'
        }
        rig.group.position.set(p.x,b.hop/(scale*Math.cos(elevation)),p.z)
        rig.deskGroup.position.set(desk.x,0,desk.z)
        rig.group.visible=!b.point || Number.isFinite(p.x+p.z)
        b.speed/=scale
        art.keyboards[i].visible=!(b.pizza && b.seated)
        art.mugs[i].visible=b.personality==='mugs' && !b.parcel && !b.pizza
        art.cups[i].visible=!(b.parcel||b.pizza||art.mugs[i].visible)
        rig.update(b,ms*.001)
        const chair=art.chairs?.[i]
        if(chair) {
          const target=desk.x-(b.seated?0:23)
          const dx=target-chair.position.x
          // Rebuild the cached shadow once the rolling chair settles.
          if(dx && (state.reduced || Math.abs(dx)<.25)) {
            chair.position.x=target
            renderer.shadowMap.needsUpdate=true
          } else chair.position.x+=dx*.12
        }
      }
      finish.draw(scene,camera,layout)
    } catch(error) {
      console.warn('Office 3D rendering interrupted',error)
      fallback()
    }
  }
  try {
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!context) return
    renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
    finish=lighting(renderer)
    configureShadows()
  } catch { return }
  wrap.prepend(canvas)
  canvas.addEventListener('webglcontextlost',onLost)
  canvas.addEventListener('webglcontextrestored',onRestore)
  const resize=new ResizeObserver(()=>{dirty=true})
  resize.observe(wrap)
  const theme=new MutationObserver(()=>{dirty=true})
  for(let el=root;el;el=el.parentElement) theme.observe(el,{attributes:true,attributeFilter:['class','data-theme']})
  frame=requestAnimationFrame(draw)
  return ()=>{
    resize.disconnect()
    theme.disconnect()
    fallback()
    canvas.removeEventListener('webglcontextlost',onLost)
    canvas.removeEventListener('webglcontextrestored',onRestore)
    if(scene) disposeScene(scene,rigs)
    finish?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
