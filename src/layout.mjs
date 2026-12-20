// The camera looks down the negative Z axis. The DOM uses CSS pixels relative
// to the scroll content. Keep scroll and DPR out of persistent coordinates.
export const elevation = 38 * Math.PI / 180
const sin = Math.sin(elevation), cos = Math.cos(elevation)
const clamp = (v, min, max) => Math.max(min,Math.min(max,v))
export function layoutFor(w,h,count) {
  const cols = Math.min(count || 1, w < 650 ? 1 : w < 980 ? 2 : 3)
  const rows = Math.ceil(count/cols)
  const width = 1500 - (3-cols)*270
  const depth = 900 + Math.max(0,rows-2)*358
  const scale = Math.max(.57, Math.min(w/(width+126), h/852))
  const sw = Math.max(w, (width+126)*scale), sh = Math.max(h,(depth*sin+224)*scale)
  const left = (sw-width*scale)/2, top = (sh-(depth*sin-136)*scale)/2
  // A subtle cutaway taper only when the full room fits in the viewport.
  const taper = sw===w && sh===h ? .105 : 0
  const span = y => scale*(1+taper*(clamp(y/sh,0,1)-.65))
  const project = (x,z,height=0) => {
    const y=top+(z*sin-height*cos)*scale
    return {x:sw/2+(x-width/2)*span(y),y}
  }
  const invert = (x,y,height=0) => ({x:width/2+(x-sw/2)/span(y),z:((y-top)/scale+height*cos)/sin})
  const desks = Array.from({length:count},(_,i)=>({
    x:478 + i%cols*274, z:(rows===1?420:292)+Math.floor(i/cols)*358
  }))
  const defaults = {
    coffee:[width-209,78,76],cat:[cols===1?394:664,depth-169,0],
    fan:[95,249,0],chair:[width-190,depth-292,0],bin:[width-270,depth-134,0]
  }
  function prop(id,saved) {
    if (!saved && defaults[id]) {
      const [x,z,y] = defaults[id]
      return {x,z,y}
    }
    return {x:width*saved.x/100, z:100+(saved.y-48)/40*(depth-165),y:0}
  }
  function placement(x,y) {
    const p = invert(x,y,28)
    return {x:clamp(p.x/width*100,6,94),y:clamp(48+(p.z-100)/(depth-165)*40,48,88),visible:true}
  }
  return {taper,cols,rows,width,depth,scale,sw,sh,left,top,desks,project,invert,prop,placement}
}

// Follow open aisles without changing the simulation's time or destination.
// A leg stores its polyline in CSS space and the length in floor units so the
// visible rig, held pointer and DOM hit target interpolate identically.
export function aisle(layout,from,to) {
  const floor=p=>layout.invert(p.x+21,p.y+21,91)
  const a=floor(from), b=floor(to)
  if (Math.abs(a.x-b.x)<28) return null
  const row=layout.desks.find(d=>Math.abs(a.z-d.z)<118 || Math.abs(b.z-d.z)<118)
  if (!row && !layout.desks.some(d=>d.z>Math.min(a.z,b.z) && d.z<Math.max(a.z,b.z))) return null
  const lanes=[...new Set(layout.desks.flatMap(d=>[d.z-153,d.z+153]))]
  const cost=z=>Math.abs(z-a.z)+Math.abs(z-b.z)
  const z=lanes.sort((u,v)=>cost(u)-cost(v))[0]
  const nodes=[a,{x:a.x,z},{x:b.x,z},b]
  let length=0
  const points=nodes.map((p,i)=>{
    const prev=nodes[i-1]
    if(prev) length+=Math.hypot(p.x-prev.x,p.z-prev.z)
    const screen=layout.project(p.x,p.z,91)
    return {x:screen.x-21,y:screen.y-21,d:length}
  })
  return {points,length}
}

// Position metadata is optional. Pre-3D records remain readable as CSS pixels.
// Preserve out-of-view records belonging to other profiles until used.
export function seatAt(layout,point) {
  if(!point || !Number.isFinite(point.x+point.y)) return null
  const p=Number.isFinite(point.floorX+point.floorZ)
    ? layout.project(point.floorX*layout.width,point.floorZ*layout.depth,91)
    : {x:point.x+21,y:point.y+21}
  const a=layout.project(42,85,91),b=layout.project(layout.width-42,layout.depth-54,91)
  return {...point,x:clamp(p.x,a.x,b.x)-21,y:clamp(p.y,a.y,b.y)-21}
}
export function floorSeat(layout,point) {
  const p=layout.invert(point.x+21,point.y+21,91)
  return {...point,floorX:p.x/layout.width,floorZ:p.z/layout.depth}
}
