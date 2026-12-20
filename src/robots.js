import {officeModel} from './models.js'
import {finish} from './porcelain.js'
import costume from './chiton.js'
import {softbox} from './lighting.js'
import {knit} from './materials.js'
// All dimensions are in floor units. The rig is evaluated in the worker's local
// frame, so callers can reposition or reparent group without disturbing IK.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, LatheGeometry, Vector2, DataTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh,
  LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RingGeometry, Vector3
} from 'three'

function cushion(radius, steps) {
  const geo = new BoxGeometry(1, 1, 1, steps, steps, steps)
  const { position, normal } = geo.attributes
  const p = new Vector3(), n = new Vector3()
  for (let i = 0; i < position.count; ++i) {
    p.fromBufferAttribute(position, i)
    n.copy(p).clampScalar(radius - .5, .5 - radius)
    p.sub(n).normalize()
    normal.setXYZ(i, p.x, p.y, p.z)
    n.addScaledVector(p, radius)
    position.setXYZ(i, n.x, n.y, n.z)
  }
  return geo
}

// A shallow petasos with a turned-up brim. Raise the front so the
// expression reads even from the high camera above the desk.
function petasos(profile) {
  const rim=profile.map(([r,y])=>new Vector2(r,y))
  const rounded=[rim[0]]
  for(let i=1;i<rim.length;i++) {
    const a=rim[i-1], b=rim[i]
    rounded.push(a.clone().lerp(b,.2),a.clone().lerp(b,.8))
  }
  rounded.push(rim.at(-1))
  const geo=new LatheGeometry(rounded,64)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    p.setY(i,p.getY(i)+z*.28+Math.max(0,z-17)*.24-.09*Math.abs(p.getX(i)))
  }
  geo.computeVertexNormals()
  // Blend the duplicated seam after shaping the brim.
  const normals=geo.attributes.normal, tmp=new Vector3(), end=p.count-rounded.length
  for(let i=0;i<rounded.length;i++) {
    tmp.fromBufferAttribute(normals,i).add(new Vector3().fromBufferAttribute(normals,end+i)).normalize()
    for(const j of [i,end+i]) normals.setXYZ(j,tmp.x,tmp.y,tmp.z)
  }
  return geo
}

// A tapered, swept flight feather. Its base is tucked into the next row.
function feather() {
  const geo=cushion(.49,9)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5
    p.setXYZ(i,p.getX(i)*(1.2-.8*t),t,p.getZ(i)*(1.22-.88*t)-.21*t*t)
  }
  geo.computeVertexNormals()
  return geo
}

// The same Blender mesh is used for every messenger. Each material
// supplies its own profile color, including the darker shoulder mantle.
function tunic() {
  const bytes=Uint8Array.from(atob(costume),c=>c.charCodeAt(0))
  const data=new DataView(bytes.buffer)
  const positions=[], uv=[], colors=[], indices=[], tailoring=[]
  const palette=[0xffffff,0xa6b9d5,0xffeacf,0xffb84c,0x8d441c].map(c=>new Color(c))
  let offset=0
  while(offset<data.byteLength) {
    const width=bytes[offset++], height=bytes[offset++], dye=bytes[offset++]
    const c=palette[dye]
    for(let i=0;i<height;i++) for(let j=0;j<width;j++,offset+=6) {
      const x=data.getInt16(offset,true)/256, y=data.getInt16(offset+2,true)/256
      const z=data.getInt16(offset+4,true)/256
      const a=positions.length/3,b=j===width-1?a-j:a+1
      if(i) indices.push(a-width,b-width,b,a-width,b,a)
      positions.push(x,y,z)
      tailoring.push(j/width,i/(height-1),dye)
      uv.push((x+z+34)/68,(y+34)/50)
      const ao=1-.29*clamp((y-2)/10)-.14*clamp((-y-23)/9)
      colors.push(c.r*ao,c.g*ao,c.b*ao,dye<2?1:0)
    }
  }
  const geo=new BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  geo.setAttribute('tailoring',new BufferAttribute(new Float32Array(tailoring),3))
  geo.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  geo.setAttribute('color',new BufferAttribute(new Float32Array(colors),4))
  geo.computeVertexNormals()
  return geo
}

function costumeMaterial(base) {
  const material=softbox(base.clone(),true)
  const applyLighting=material.onBeforeCompile
  material.customProgramCacheKey=()=> 'chiton'
  const seated={value:0}, pigment={value:new Color()}
  material.userData.seated=seated
  material.userData.pigment=pigment
  material.onBeforeCompile=shader=>{
    shader.uniforms.seated=seated
    // The front of the skirt drapes over the thighs as the knees rise.
    shader.vertexShader='attribute vec3 tailoring; varying vec3 seam; uniform float seated;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      seam=tailoring;
      float lap = seated * smoothstep(16.,32.,-position.y) * smoothstep(-6.,13.,position.z);
      transformed.z += 15.*lap;
      transformed.y += 6.*lap;
    `)
    applyLighting(shader)
    shader.uniforms.pigment=pigment
    shader.fragmentShader='varying vec3 seam; uniform vec3 pigment;\n'+shader.fragmentShader
      .replace('#include <color_fragment>', `
      diffuseColor.rgb *= vColor.rgb * mix(vec3(1.),pigment,vColor.a);
      if(seam.z>3.5) {
        // Saddle stitches on both edges of the leather belt.
        vec2 st=vec2(seam.x*62.,abs(seam.y-.5)-.173);
        float stitch=length(vec2((fract(st.x)-.5)*.19,st.y));
        float coverage=1.-smoothstep(.055,.38,fwidth(seam.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.42,.24),
          coverage*(1.-smoothstep(.027,.052,stitch)));
      }
    `).replace('#include <opaque_fragment>', `
      if(seam.z<2.5) {
        // Fine woven nap disappears below a pixel in the wide view.
        vec2 thread=vMapUv*vec2(176.,152.);
        float resolved=1.-smoothstep(.25,1.1,length(fwidth(thread)));
        float lint=fract(sin(dot(floor(thread*3.),vec2(13.74,41.17)))*11931.13);
        outgoingLight*=.94+resolved*(.24*(lint-.5)+.04*sin(6.283*thread.x));
      }
      if(seam.z>2.5 && seam.z<3.5) {
        outgoingLight*=vec3(.82,.72,.55);
        outgoingLight+=vec3(1.,.72,.38)*(.6*pow(sheen,28.)+.35*edge);
      }
      #include <opaque_fragment>`)
  }
  return material
}

// Sweep a knitted sleeve along the changing shoulder/elbow/wrist curve.
// Both arms use the same topology. No seams open up when a hand rises.
function makeSleeve(leg=false) {
  // The ankle strap follows the shin as it swings, including bent knees.
  const rings = leg ? [[0,2],[.08,8.6],[.2,9],[.34,8.8],[.44,8.6],[.455,7.5],
    [.61,7.4],[.69,7],[.73,6.6],[.74,7.1],[.76,7.2],[.81,7],[.83,6.9],
    [.84,6.1],[.95,5.7],[1,4.8]] : [[0,6],[.07,8],[.18,9],[.3,8.8],[.32,8.6],[.37,8.4],[.39,6.6],
    [.54,7],[.69,6.6],[.77,6.5],[.78,7],[.85,7],[.86,6.3],[.94,6],[1,4]]
  const sides=20, count=rings.length*sides
  const geometry=new BufferGeometry(), indices=[], colors=[], uv=[]
  const pos=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
  const normal=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
  const shorts=new Color(0x494354), skin=new Color(ivory), leather=new Color(0x96512b), piping=new Color(gold)
  for(let i=0;i<rings.length;i++) for(let j=0;j<sides;j++) {
    const a=i*sides+j,b=i*sides+(j+1)%sides
    if(i) indices.push(a-sides,b-sides,a,b-sides,b,a)
    uv.push(j/sides,rings[i][0])
    const c=leg && i<5 ? shorts : leg && (i===9 || i===12) ? piping : leg && (i===10 || i===11) ? leather : skin
    const v=leg && i<5 ? .46+i*.13 : 1
    colors.push(c.r*v,c.g*v,c.b*v)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  geometry.setAttribute('position',pos)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
  const center=new Vector3(), axis=new Vector3(), u=new Vector3(), v=new Vector3(), n=new Vector3()
  const circle=Array.from({length:sides},(_,i)=>[Math.cos(i*Math.PI*2/sides),Math.sin(i*Math.PI*2/sides)])
  const bend=(a,b,c)=>{
    for(let i=0;i<rings.length;i++) {
      const [t,r]=rings[i], k=1-t
      center.copy(a).multiplyScalar(k*k).addScaledVector(b,2*k*t).addScaledVector(c,t*t)
      axis.copy(a).multiplyScalar(-k).addScaledVector(b,k-t).addScaledVector(c,t).normalize()
      if(!i) u.set(1,0,0)
      if(Math.abs(u.dot(axis))>.98) u.set(0,1,0)
      v.crossVectors(axis,u).normalize()
      u.crossVectors(v,axis).normalize()
      for(let j=0;j<sides;j++){
        const [x,y]=circle[j], idx=i*sides+j
        n.copy(u).multiplyScalar(x).addScaledVector(v,y)
        pos.setXYZ(idx,center.x+n.x*r,center.y+n.y*r,center.z+n.z*r)
        n.addScaledVector(axis,i===0?-1.5:i===1?-.6:i>=rings.length-2 ? .7 : 0).normalize()
        normal.setXYZ(idx,n.x,n.y,n.z)
      }
    }
    pos.needsUpdate=normal.needsUpdate=true
  }
  function dyeSleeve(color) {
    const attr=geometry.attributes.color
    const trim=new Color(gold), stone=new Color(ivory)
    for(let i=0;i<rings.length;i++){
      const c=(i===4 || i===5 || i===10 || i===11) ? trim : i>5 ? stone : color
      for(let j=0;j<sides;j++) attr.setXYZ(i*sides+j,c.r,c.g,c.b)
    }
    attr.needsUpdate=true
  }
  return {geometry,bend,dyeSleeve}
}

// Turn the shallow dish and its rolled rim from one continuous profile.
let roomKit
// Materials and geometries are shared within a renderer. A portrait has
// a shorter-lived GL context and must release its own upload listeners.
function createKit(closeUp) {
  // The light's cached room shadow cannot follow a walking worker.
  const rgba = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const r = Math.hypot(i % 32 - 15.5, Math.floor(i / 32) - 15.5) / 16
    rgba.set([255, 255, 255, 255 * Math.max(0, 1 - r * r) ** 2], i * 4)
  }
  const falloff = new DataTexture(rgba, 32, 32)
  falloff.magFilter = LinearFilter
  falloff.needsUpdate = true
  const baked=name=>officeModel({BufferGeometry,BufferAttribute},name)
  // Keep the parcel, tape and stationery in a single unit-scaled batch.
  const wrapping=baked('parcel').scale(1/40,1/27,1/29)
  const forms = [wrapping, cushion(.475, closeUp?9:5), feather(), cushion(.46, 5), cushion(.49, closeUp?15:9), new RingGeometry(38.5, 45, 64), new PlaneGeometry(), tunic(), baked('coffeeSaucer'),
    petasos([[0,3],[25,3],[26,6],[25,12],[21,19],[16,23],[10,26],[5,27],[0,27]]),
    petasos([[25.6,6],[26,6.6],[25.6,10],[24.9,10.5]]),
    petasos([[19,2],[27,1],[30,1.4],[31,2.5],[31,3.8],[30,4.6],[25,5],[21,5]]),
    cushion(.47,closeUp?9:5), cushion(.49,closeUp?21:13), cushion(.485,closeUp?13:7),
    baked('coffeeCup'), baked('ear'), baked('slice')]
  const bronze=finish('gold',.38,.46)
  const finishes = [
    new MeshStandardMaterial({ roughness: .67 }),
    finish('curls',.48),
    finish('feather',.58),
    new MeshBasicMaterial({ toneMapped: false }),
    finish('porcelain',.54),
    new MeshBasicMaterial({ color: 0x36ffee, side: DoubleSide, toneMapped: false }),
    new MeshBasicMaterial({ color: 0x2b2130, map: falloff, transparent: true, opacity: .39, depthWrite: false }),
    new MeshStandardMaterial({roughness:.87,vertexColors:true,map:knit()}),
    new MeshStandardMaterial({color:0xfbf2ee,roughness:.42,vertexColors:true}),
    bronze, new MeshStandardMaterial({roughness:.7}), bronze, bronze,
    finish('face',.57),finish('glaze',.32),
    ...[.36,.36,.72].map(roughness=>new MeshStandardMaterial({roughness,vertexColors:true}))
  ]
  return { forms, finishes, falloff, count:0 }
}

const ivory = 0xfad8bf, ink = 0x4c3640, gold=0xf7aa41, amber=0xb66a28, hair=0x55291b
const shell = 0, cloth = 1, plume = 2, light = 3, porcelain = 4, selection = 5, shadow = 6
const clamp = t => Math.min(1, Math.max(0, t))
const mix = (a, b, f) => a + (b - a) * f

export function robot(isolated=false) {
  const kit=isolated ? createKit(true) : (roomKit ??= createKit())
  ++kit.count
  const { forms, finishes } = kit
  const group = new Group(), deskGroup = new Group(), rig = new Group()
  const parts = Array.from({length:forms.length},()=>[])
  const fabric=costumeMaterial(finishes[7])
  const body=new Mesh(forms[7],fabric)
  const sleeves=[makeSleeve(),makeSleeve(),makeSleeve(true),makeSleeve(true)]
  const sandal=softbox(new MeshStandardMaterial({roughness:.62,vertexColors:true}))
  const linen=softbox(finishes[7].clone(),true)
  const arms=sleeves.map(({geometry},i)=>new Mesh(geometry,i<2?linen:sandal))
  for(const m of [body,...arms]) {m.frustumCulled=false;group.add(m)}
  const dye = new Color(0x4588d8), shade = new Color(0x3568b8)
  const node = (parent, x = 0, y = 0, z = 0) => {
    const obj = new Object3D()
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  function part(parent, type, color, x, y, z, w, h, d) {
    const obj = node(parent, x, y, z)
    obj.scale.set(w, h, d)
    obj.tint = color?.isColor ? color : new Color(color)
    parts[type].push(obj)
    return obj
  }
  const root = node(rig), chest = node(root), head = node(chest, 0, 31.7, 3)
  const sash = node(chest), suit = node(chest)
  // Rounded cheek planes, a projecting nose and curls beneath the brim.
  part(head, 13, ivory, 0,-2,1, 44,43,43)
  part(head, cloth, hair,0,-4,-4,46,37,41)
  part(head, porcelain, ivory,0,-6,22,5,6,5)
  const smile=[]
  for(const side of [-1,1]){
    const half=node(head,0,-12.26,20.28)
    for(let j=0;j<4;j++){
      const u=(j+.4)/4
      const arc=part(half,cloth,0x742512,side*u*3.48,.56*u*u,-.31*u*u,1.98,1.26-.74*u*u,1.6-.72*u*u)
      arc.rotation.z=side*.32*u
    }
    smile.push(half)
    for(let j=0;j<3;j++) {
      const lock=part(head,cloth,j%2?hair:0x69331e,side*(21-j*1.5),-6-j*3,-1-j*5,10,11,10)
      lock.rotation.x=.6
    }
  }
  for(let i=0;i<18;i++){
    const a=(i+.5)*Math.PI/9, front=Math.cos(a)
    const curl=part(head,cloth,i%3?hair:0x68311d,Math.sin(a)*20,
      -4+14*Math.max(front,0)-4*Math.max(0,-front)+Math.sin(i*7)*1.8,
      front*20-1,11,13,12)
    curl.rotation.z=.57*Math.sin(i*3)
  }
  // Subpixel at desk scale, the flush brass studs follow the raised ridge of the woven hatband.
  if(isolated) for(let i=0;i<48;i++){
    const a=i*Math.PI/24,x=Math.sin(a)*25.8,z=Math.cos(a)*25.8
    part(head,12,gold,x,8.2+z*.28+Math.max(0,z-17)*.24-.09*Math.abs(x),z,.66,.66,.66)
  }
  part(head,9,gold,0,0,0,1,1,1)
  part(head,10,shade,0,0,0,1,1,1)
  part(head,11,0xffb94f,0,0,0,1,1,1)
  part(head,12,0xffda86,0,27,-1,8,4,8)
  part(head,12,0xffdc86,0,23,9,3,8,29).rotation.x=.29
  part(head,12,0xffdf8b,0,16,25,7,8,3)
  part(sash,12,gold,-15,5,14,11,11,5).rotation.y=-.69
  part(sash,14,0x196291,-16.5,5,16,7,7,3.8).rotation.y=-.69
  part(sash,12,gold,0,-18,15.6,8,6,3)
  part(sash,14,0x1e6397,0,-18,16.8,5.6,4,1.5)
  part(sash,12,gold,0,-18,17.6,2.7,.47,.34)
  part(sash,12,gold,0,-18,17.6,.5,2.8,.34)
  body.matrixAutoUpdate=false
  part(suit, shell, ivory, 0, 5, 16, 16, 24, 5)
  part(suit, shell, 0xb94240, 0, 1, 19, 5, 23, 2)
  part(suit, shell, 0xdd6755, 0, 11, 20, 7, 7, 2)
  const limbs = [-1, 1].map(side => {
    part(suit, shell, shade, 10 * side, 4, 19, 7, 28, 3).rotation.z = -side * .37
    part(head,porcelain,ivory,side*21,-7,3,7,11,8)
    const eye = part(head,14,0x291722,side*8,-3,21,5.6,8.6,3.6)
    const sparkle=part(head,light,0xfff6de,side*8,-2,23,1.8,1.8,1)
    const brow=part(head,cloth,hair,side*9,3,20,7,2.3,3)
    // Raised laurel leaves follow the curved crown behind the band.
    for(let i=0;i<4;i++) {
      const theta=.36+i*.32
      const leaf=part(head,12,0xffbf64,side*22*Math.sin(theta),15+5*Math.cos(theta),
        22*Math.cos(theta),3.5,7,4)
      leaf.rotation.set(-.45,side*theta,side*.7,'YXZ')
    }
    // Two overlapping rows of feathers fan out above each temple.
    const wing=node(head,side*23,5,-1)
    for(let j=0;j<4;j++){
      const quill=part(wing,plume,j%2?0xfff2d4:0xfffdf4,side*j*.6,1,2-j*2,
        12,32-j*3,13)
      quill.rotation.set(-.21-j*.32,0,-side*(.76+.13*j),'ZXY')
    }
    for(let j=0;j<3;j++){
      const cover=part(wing,plume,0xfff5da,side*2,1,4-j*3,10,16-j,8)
      cover.rotation.set(-.26-j*.35,0,-side*(.7+.09*j),'ZXY')
    }
    part(wing,12,amber,0,0,0,11,12,12)
    part(wing,12,gold,side*2,1,1,11,11,11)
    part(wing,cloth,dye,side*6,1,2,4,6,6)
    const boot = node(root)
    // A turned leather sole, open toe and brass instep band.
    part(boot,cloth,0x603825,0,-4.5,3,16,4,25)
    part(boot,cloth,0xb56c34,0,-3,3,16,3.8,25)
    part(boot,cloth,ivory,0,.1,3,14,8.8,22)
    part(boot,cloth,0x96512b,0,.3,6,15.6,10.8,8).rotation.y=side*.25
    part(boot,12,gold,0,.5,6,15.9,11.2,4).rotation.y=side*.25
    for(let j=0;j<3;j++){
      const quill=part(boot,plume,j===2?0xffecc3:0xfffbef,side*6,4,-1,5,16-j*2,5)
      quill.rotation.set(-.52-j*.38,0,-side*.78,'ZXY')
    }
    part(boot,12,gold,side*6,4,-1,5,7,7)
    const hand = node(root)
    part(hand, porcelain, ivory, 0, 0, 1, 13, 11, 15)
    part(hand, porcelain, ivory, -5 * side, -1, 4, 7, 8, 8)
    return {
      side, eye, brow, sparkle, wing, boot, hand,
      hip: new Vector3(), knee: new Vector3(), shoulder: new Vector3(), elbow: new Vector3(),
      leg:sleeves[side>0?3:2], sleeve:sleeves[side>0?1:0]
    }
  })
  const parcel = node(root), pizza = node(root), letter = node(root), mug = node(root)
  const fingers = node(limbs[1].hand)
  for(let i=-1;i<=1;i++) part(fingers,porcelain,ivory,i*4.6,6,1,4.8,11-2*Math.abs(i),9).rotation.z=-i*.24
  const clipboard = node(root), rays = node(rig)
  part(clipboard, shell, 0x8b522c, 0, 0, 0, 31.7, 37, 3)
  part(clipboard, shell, ivory, 0, 0, 1.8, 27, 33, 1)
  part(clipboard, shell, 0x718498, 0, 16, 2.8, 14, 6, 2)
  for (let line = 0; line < 4; line++) {
    part(clipboard, shell, 0x364554, 2, 8 - 5 * line, 2.5, 14, 1, .5)
    part(clipboard, shell, 0x399582, -9, 8 - 5 * line, 2.5, 3, 2, .5)
  }
  for (let i = 0; i < 3; i++) {
    part(rays, light, 0xffd45b, 13 * i, -5 * i, 0, 7, 18, 5).rotation.z = -.1 - i * .5
  }
  function carton(container) {
    part(container, shell, 0xce9057, 0, 0, 0, 39, 26, 29)
    part(container, shell, 0xebae72, 0, 10, 0, 39.5, 6, 29.5)
    part(container, shell, 0xffd79d, 0, .3, .1, 8, 26.6, 30)
    part(container, shell, 0xbb804e, 0, 13.7, 0, .7, .3, 28)
    part(container, shell, ivory, 9, 1, 15, 13, 13, .9)
    for (let i = 0; i < 3; i++) part(container, shell, ink, 9, 5 - i * 2, 15.6, 10 - i, .9, .5)
    for (let i = 0; i < 5; i++) part(container, shell, ink, 5 + i * 2, -3, 15.6, i % 2 ? 1.4 : .8, 3, .5)
  }
  carton(parcel)
  part(letter, shell, ivory, 0, 0, 0, 34, 22, 4)
  for (const side of [-1, 1]) part(letter, cloth, 0xe3bb75, side * 8, 5, 2.1, 2, 20, 1).rotation.z = -side * .98
  part(letter, cloth, 0xe5604b, 0, 0, 2.7, 6, 6, 2)
  for(const piece of [15,16]) part(mug, piece, ivory, 0, -8, 0, .84, .91, .84)
  part(mug, cloth, 0x623d29, 0, 6.6, 0, 11, 1, 11)
  part(pizza, 17, 0xffc43e, 0, 0, 0, 1, 1, 1)
  part(pizza, cloth, 0xc46a23, 0, 11, 0, 25, 6, 6)
  for (const [x, y] of [[-4, 5], [4, 4], [0, -2]]) part(pizza, cloth, 0xde362c, x, y, 2, 5, 5, 2)

  const box = node(deskGroup, 105, 72.5, 77)
  box.rotation.y = .87
  // Place the keepsake on the stationary desk while the person wanders.
  const stampParts = parcel.children
  const boxMesh = new InstancedMesh(forms[shell], finishes[shell], stampParts.length)
  stampParts.forEach((obj, i) => {
    obj.updateMatrix()
    boxMesh.setMatrixAt(i, obj.matrix)
    boxMesh.setColorAt(i, obj.tint)
  })
  boxMesh.castShadow = true
  box.add(boxMesh)
  const plate = new Mesh(forms[8], finishes[8])
  plate.position.set(65, 59.35, 64)
  const underPlate = new Mesh(forms[shadow], finishes[shadow])
  underPlate.rotation.x = -Math.PI / 2
  underPlate.scale.set(62, 62, 1)
  underPlate.position.y = .02
  plate.add(underPlate)
  plate.castShadow = true
  deskGroup.add(plate)
  box.visible = plate.visible = false
  const batches = parts.flatMap((list, i) => {
    if (!list.length) return []
    const mesh = new InstancedMesh(forms[i], finishes[i], list.length)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    group.add(mesh)
    mesh.userData.batch=i
    return mesh
  })
  const ring = new Mesh(forms[selection], finishes[selection])
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 3
  const contact = new Mesh(forms[shadow], finishes[shadow])
  contact.rotation.x = -Math.PI / 2
  contact.scale.set(80, 60, 1)
  group.add(ring, contact)
  let last, sit, yaw, step = 0, raise = 0, sleep = 0, lastColor, disposed = false
  function update(s, time) {
    const still = s.reduced || last == null
    const dt = still ? 0 : Math.max(0, Math.min(.1, time - last))
    last = time
    const blend = still ? 1 : 1 - Math.exp(-13 * dt)
    const t = (s.reduced ? 0 : time) + (s.phase || 0) % 83
    const wave = s.reduced ? 0 : Math.sin(t * 4)
    const breath = s.reduced ? 0 : Math.sin(t * 2.2)
    const busy = s.working && !s.question
    const happy = s.pet || s.celebrate
    const victory = s.celebrate && s.personality === 'champion'
    const shy = s.personality === 'quiet'
    const curious = s.personality === 'curious'
    const sipping = s.coffee || (s.celebrate && s.personality === 'mugs')
    const load = !s.question && (s.manager ? clipboard : s.carryParcel ? parcel : s.envelope ? letter : s.pizza ? pizza : sipping ? mug : null)
    const carry = load === parcel || load === letter || load === clipboard
    suit.visible = !!s.manager
    sash.visible = !s.manager
    if (lastColor !== s.color) {
      lastColor = s.color
      dye.set(s.color || '#4588d8')
      // Reduce the value of pale cloth without removing the profile hue.
      dye.multiplyScalar(.77).lerp(new Color(0x4f5a68),.135)
      fabric.userData.pigment.value.copy(dye).multiplyScalar(.86)
      sleeves[0].dyeSleeve(fabric.userData.pigment.value)
      sleeves[1].dyeSleeve(fabric.userData.pigment.value)
      shade.copy(dye).multiplyScalar(.65)
    }
    sit = mix(sit ?? 0, s.seated ? 1 : 0, blend)
    raise = mix(raise, s.question ? 1 : 0, blend)
    sleep = mix(sleep, s.asleep && !s.question ? 1 : 0, blend)
    const target = s.seated ? Math.PI / 2 : s.angle || 0
    yaw = still ? target : yaw + Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * blend
    root.rotation.y = yaw
    const walking = s.walking && !s.held && !s.reduced
    if (walking) step += dt * Math.min(19, (s.speed || 110) * Math.PI / 32)
    // Keep the planted foot moving backwards at walking speed. Use a
    // smoothed return only during the airborne half of each step.
    const stride = walking ? Math.sin(step) : 0
    const bounce = victory ? 9 * Math.max(0, wave) : happy && !shy ? 2 * wave : 0
    const y = 69 - 4 * sit + 2 * Math.abs(stride) + bounce + breath * .8 - sleep * 4
    chest.position.set(stride * 1.7, y, -sleep * 2)
    chest.rotation.z = s.held ? .1 * wave : victory ? .13 * wave : stride * .045
    const glance = s.reduced ? 0 : Math.pow(Math.max(0, Math.sin(t * .93)), 5) * Math.sin(t * .46)
    const look = s.question ? -1.08 : load === pizza ? -.91 : busy ? -.66 : -.79
    head.rotation.set((s.portrait ? -.35 : -.43) + sleep * .85 + (load === pizza ? .27 : busy ? .14 : 0) + (s.pet ? .14 * wave : .04 * breath),
      (s.portrait ? .055 : 0) + look * sit + (curious ? .38 : .19) * glance,
      -.11 * sit + sleep * .23 + (s.failed ? -.19 : s.unknown ? .21 : s.pet ? .22 * breath : .05 * glance), 'YXZ')
    const blink = s.reduced ? 1 : clamp((Math.abs(Math.sin(t * .82)) - .012) * 18)
    const expression=s.failed ? -.56 : s.unknown ? -.15 : happy ? .42 : .12
    smile[0].rotation.z=-expression
    smile[1].rotation.z=expression
    ring.visible = !!s.selected
    ring.position.y = 3 - group.position.y
    ring.position.z = 24 * sit
    contact.visible = !s.seated && !s.portrait
    contact.position.y = 2 - group.position.y
    for (const obj of [pizza, parcel, letter, mug, clipboard]) obj.visible = obj === load
    if (carry) load.position.set(0, y + 11, 36)
    if (s.manager) {
      clipboard.position.set(0, y - 6, 33)
      clipboard.rotation.x = -.27
    }
    fingers.visible = !!s.question && raise>.68
    rays.visible = !!s.question && raise > .7
    rays.position.set(74, y + 73 + breath * 2, 20)
    box.visible = !!s.parcel && !s.carryParcel
    plate.visible = load === pizza && !!s.seated && !box.visible
    for (const limb of limbs) {
      const { side, eye, hand, boot, hip, knee, shoulder, elbow } = limb
      eye.scale.y = 2 + (happy ? 3 : 6.7) * blink * (1 - sleep)
      eye.rotation.z = side * (happy ? -.33 : s.failed ? .3 : 0)
      eye.position.x = side*8 + glance*.9
      eye.position.z = Math.sqrt(21.5**2-eye.position.x**2)+1.3
      limb.sparkle.visible=blink>.55 && sleep<.3 && !happy
      limb.sparkle.position.set(eye.position.x-.65,-1.5,eye.position.z+1.76)
      limb.sparkle.scale.setScalar(limb.sparkle.visible?1.55:0)
      limb.brow.rotation.z=side*(s.failed ? .4 : s.unknown ? -.4 : -.09)
      limb.brow.position.y=3+(s.question?1.5:0)
      limb.wing.rotation.y=-.31*side
      limb.wing.rotation.x=(walking ? .12*stride : 0)+.11*wave*(happy?1:.15)
      const swing = side * stride
      hip.set(9.5 * side, y - 29 - 4 * sit, -3)
      const cycle = (step / Math.PI + (side > 0 ? .5 : 1.5)) % 2
      const lift = walking && cycle < 1 ? Math.sin(cycle * Math.PI) * 10 : 0
      const reachZ = cycle < 1 ? -16 * Math.cos(cycle * Math.PI) : 16 - 32 * (cycle - 1)
      boot.position.set(9.5 * side, 6.5 + lift + Math.max(0, bounce - 3) + 3 * sit, (walking ? reachZ : 0) + 21 * sit)
      knee.lerpVectors(hip, boot.position, .5)
      knee.z += 5 + 10 * sit + lift * .9
      knee.y += 18 * sit
      knee.z += 10 * sit
      knee.y += 5 * sit
      limb.leg.bend(hip,knee,boot.position)
      shoulder.set(16 * side, y + 3, -1)
      const reach = carry ? 1 : sit
      const free = side > 0 && !carry
      const waveHand=free ? raise : 0
      hand.rotation.y=-1.25*waveHand
      hand.scale.set(1+.26*waveHand,1+.23*waveHand,1-.36*waveHand)
      const tap = busy && !s.reduced ? Math.max(0, side * Math.sin(19 * t)) * 5 : 0
      hand.position.set(side * mix(24, carry ? 21 : 18, reach) - (carry ? 0 : 6 * sit),
        mix(y - 25, carry ? y + 10 : 66 + tap, reach),
        mix(5 - 15 * swing, carry ? 36 : 41, reach))
      if (s.manager) {
        hand.position.set(side * 17, y - 9, 34)
      } else if (load === pizza || (free && load === mug)) {
        const sip = .5 + .5 * breath
        hand.position.set(side * 10 - 7 * sit, y + 8 + 6 * sip, 33)
        load.position.set(load === pizza ? -7 * sit : hand.position.x, hand.position.y + 7, hand.position.z + 8)
        load.rotation.z = (load === pizza ? Math.PI + .33 : 0) - .22 + sip * .39
        load.rotation.x = load === pizza ? -1.36 : -.38
      } else if (free && raise > .001) {
        hand.position.set(mix(hand.position.x, 6 + 4 * wave, raise),
          mix(hand.position.y, y + 43, raise), mix(hand.position.z, 49, raise))
      } else if (s.question) {
        hand.position.set(-23, y - 9, 21)
      } else if (!carry && happy) {
        hand.position.set(side * (victory ? 36 : shy ? 16 : 6 + 4 * wave), y + (victory ? 32 : 10), 29)
      } else if (s.held) hand.position.set(31 * side, y - 17 + wave * 3, 11)
      elbow.lerpVectors(shoulder, hand.position, .5)
      elbow.x += side * 10
      if (!carry && !happy) elbow.z -= 6 * sit
      elbow.y -= 7 + (carry || happy ? 0 : 16 * sit)
      if (free && raise > .001) {
        elbow.z += 8 * raise
        elbow.x -= 10 * raise
        elbow.y += 3 * raise
      }
      limb.sleeve.bend(shoulder,elbow,hand.position)
    }
    rig.updateMatrixWorld(true)
    // Lean forward from the seat, keeping the head above the collar.
    fabric.userData.seated.value=sit
    body.matrix.copy(chest.matrixWorld)
    for(let axis=0;axis<3;axis++) {
      body.matrix.elements[4+axis] += body.matrix.elements[8+axis]*.09*sit
    }
    body.matrixWorldNeedsUpdate=true
    for(const mesh of arms) {
      mesh.quaternion.copy(root.quaternion)
    }
    batches.forEach(mesh => {
      const i=mesh.userData.batch
      let count = 0
      for (const part of parts[i]) {
        if (!part.parent.visible) continue
        mesh.setMatrixAt(count, part.matrixWorld)
        mesh.setColorAt(count++, part.tint)
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }
  function dispose() {
    if (disposed) return
    disposed = true
    batches.forEach(mesh => mesh.dispose())
    boxMesh.dispose()
    for (const sleeve of sleeves) sleeve.geometry.dispose()
    fabric.dispose()
    sandal.dispose()
    linen.dispose()
    deskGroup.clear()
    if (--kit.count === 0) {
      for (const item of [...forms, ...finishes]) item.dispose()
      finishes[7].map.dispose()
      kit.falloff.dispose()
      if(kit===roomKit) roomKit=null
    }
    group.clear()
  }
  return { group, deskGroup, update, dispose }
}

// Offline companion portrait for the picker and the selected profile.
export function avatar(color) {
  const fabric = '#' + new Color(color || '#4588d8').getHexString()
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="stone" cx=".7" cy=".38" r=".7">
        <stop stop-color="#fffdf5"/><stop offset=".66" stop-color="#f8e6d0"/><stop offset="1" stop-color="#d1a181"/>
      </radialGradient>
      <radialGradient id="gold" cx=".59" cy=".23" r=".8">
        <stop stop-color="#fff4b2"/><stop offset=".48" stop-color="#f6c45b"/><stop offset=".83" stop-color="#d78b32"/><stop offset="1" stop-color="#9a551f"/>
      </radialGradient>
      <linearGradient id="brim" x2="0" y2="1">
        <stop stop-color="#ffe995"/><stop offset=".54" stop-color="#ffcb58"/><stop offset="1" stop-color="#ae6224"/>
      </linearGradient>
      <linearGradient id="feather" x2=".25" y2="1">
        <stop stop-color="#fffef8"/><stop offset=".54" stop-color="#fff7dd"/><stop offset="1" stop-color="#d5b28a"/>
      </linearGradient>
      <radialGradient id="curl" cx=".38" cy=".3" r=".72">
        <stop stop-color="#ac6940"/><stop offset=".54" stop-color="#77422a"/><stop offset="1" stop-color="#47271f"/>
      </radialGradient>
      <linearGradient id="cloth" x2=".95" y2=".24">
        <stop stop-color="#271828" stop-opacity=".45"/><stop offset=".42" stop-color="white" stop-opacity=".16"/><stop offset="1" stop-color="#271828" stop-opacity=".22"/>
      </linearGradient>
      <g id="wing" stroke-linejoin="round">
        <path d="M21 21C12 21 6 18 5 14L9 14Q3 12 2 7L7 8Q2 5 1 1C9 1 17 4 20 10Q23 15 21 21Z" fill="url(#feather)" stroke="#bf945c" stroke-width=".9"/>
        <path d="M6 7Q14 9 18 16M8 13Q13 13 17 17" stroke="#d0ae7b" stroke-width="1.1" fill="none"/>
      </g>
    </defs>
    <path d="M8 64Q10 52 23 49L39 47Q53 48 57 64" fill="${fabric}"/>
    <path d="M8 64Q10 52 23 49L39 47Q53 48 57 64" fill="url(#cloth)"/>
    <path d="M23 50Q26 58 43 61L51 54L41 47Z" fill="url(#stone)"/>
    <path d="M14 54Q19 48 25 49Q31 57 52 59L54 64H22Z" fill="${fabric}"/>
    <path d="M19 52Q28 61 47 63M14 55L22 64" fill="none" stroke="#351d28" stroke-opacity=".32" stroke-width="2.4"/>
    <path d="M24 51Q30 58 49 60" fill="none" stroke="#fff4d6" stroke-opacity=".65" stroke-width="1.7"/>
    <circle cx="20" cy="54" r="5.2" fill="url(#gold)" stroke="#9d5725"/>
    <circle cx="20" cy="54" r="2.1" fill="${fabric}"/>
    <use href="#wing" transform="translate(64 1) scale(-.9 .92)"/>
    <path d="M13 34Q8 24 19 16Q33 8 47 20Q56 26 54 36L43 48Q10 57 13 34" fill="#4d2c22"/>
    <circle cx="18" cy="42" r="6" fill="url(#curl)"/>
    <circle cx="14" cy="36" r="6" fill="url(#curl)"/>
    <path d="M20 30Q23 19 38 19Q52 19 53 33Q56 44 47 49Q40 54 29 50Q20 47 20 39Z" fill="url(#stone)" stroke="#b67b53" stroke-opacity=".38"/>
    <path d="M20 33Q13 30 15 38Q17 43 23 41" fill="url(#stone)"/>
    <path d="M17 36Q19 35 20 39" stroke="#d19f81" stroke-width="1.6" fill="none"/>
    <g fill="#42271e">
      <ellipse cx="34" cy="36.7" rx="3.1" ry="4.35"/><ellipse cx="48" cy="35.7" rx="2.5" ry="4"/>
    </g>
    <g fill="#fffefa"><circle cx="33.3" cy="35" r="1.1"/><circle cx="47.5" cy="34.3" r=".95"/></g>
    <path d="M30 30Q33 28 36 29M45 28Q48 26 50 28" stroke="#724127" stroke-width="1.65" stroke-linecap="round" fill="none"/>
    <path d="M42 37L44 40L41 41" fill="#ecc6a5"/>
    <path d="M38 44Q41 46.8 45 43.5" stroke="#9b6249" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <g fill="url(#curl)">
      <circle cx="20" cy="30" r="6"/><circle cx="14" cy="28" r="5"/>
      <circle cx="26" cy="25" r="6"/><circle cx="34" cy="22" r="5"/><circle cx="43" cy="21" r="5"/>
    </g>
    <g transform="rotate(-7 32 22)">
      <path d="M11 23Q12 4 31 4Q49 4 53 23Z" fill="url(#gold)" stroke="#b0772a"/>
      <path d="M11.5 20Q31 13 52 19L53 23Q33 19 11 24Z" fill="${fabric}"/>
      <path d="M7 24Q28 15 55 21Q61 23 56 25Q35 21 10 29Q5 30 7 24Z" fill="url(#brim)" stroke="#b2722a" stroke-width=".9"/>
      <path d="M19 22Q38 18 53 22" stroke="#fff1bc" stroke-linecap="round" stroke-width="1.5" fill="none"/>
    </g>
    <use href="#wing" transform="translate(0 1)"/>
    <circle cx="19" cy="21" r="4.6" fill="url(#gold)" stroke="#a76529"/>
    <circle cx="19" cy="21" r="1.6" fill="#fff3b7"/>
  </svg>`
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(art)
}
