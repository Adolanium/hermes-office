import {officeModel} from './models.js'
import {glazing, lampSurface, softbox, wovenSurface} from './lighting.js'
import { carpetMap, deskMap, deskShadow, floorMap, loungeMap, upholstery } from './materials.js'
// World dimensions are in the same units as the floor simulation. Static models
// are grouped by material and primitive so each batch takes one draw call.
export function environment(T, scene, layout, dark) {
  const { width: W, depth: D } = layout
  const meshes=new Map()
  const model=name=>{
    if(!meshes.has(name)) meshes.set(name,officeModel(T,name))
    return meshes.get(name)
  }
  const mid = W / 2
  const mx = Math.min(346,mid-248)
  const ivory = 0xfff7e5, trim = 0xe7dbc2, slate = 0x36444d, ink = 0x192735
  const sage = 0xa5bfab, pine = 0x4a786a, oak = 0xf4c794, navy = 0x395371
  const paper = 0xfffcf3, brass = 0xd8a258
  const sun = new T.DirectionalLight(dark ? 0xffcc93 : 0xffecda, dark ? 1.26 : 1.97)
  sun.position.set(mid - 800, 1300, D / 2 + 490)
  sun.target.position.set(mid, 0, D / 2)
  sun.castShadow = true
  const radius = Math.hypot(W, D) * .54
  if (D > 1800) sun.position.sub(sun.target.position).multiplyScalar(D/1800).add(sun.target.position)
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 2200 + D })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.bias = -.00042
  sun.shadow.normalBias = 1.1
  sun.shadow.radius = Math.min(19, 17600/radius)
  sun.shadow.intensity = dark ? .49 : .51
  sun.shadow.blurSamples = 19
  scene.add(sun, sun.target, new T.HemisphereLight(dark ? 0xabccff : 0xe3edff, dark ? 0x8a7087 : 0xffe1c9, dark ? 1.12 : 1.16))

  // A broad overhead fill from the right and a cooler rear rim.
  const bounce=new T.DirectionalLight(dark ? 0xffc693 : 0xe1efff,dark ? .26 : .73)
  bounce.position.set(.57,1.2,-.07)
  const rim=new T.DirectionalLight(dark ? 0x9fbaff : 0xfffaff,dark ? .41 : .31)
  rim.position.set(.32,.91,-1)
  // A broad pool of window light across the rug and a warm light beneath
  // the cabinets. Both stay fixed to the room during scrolling and resizing.
  const windowLight=new T.PointLight(dark ? 0x9cc8ff : 0xfff9eb,dark ? 29500 : 96000,1580)
  windowLight.position.set(W>1250 ? W-456 : mid+99,536,188)
  const worktop=new T.PointLight(0xffb761,dark ? 1500 : 435,174)
  worktop.position.set(W-136,122,65)
  scene.add(bounce,rim,windowLight,worktop)

  const matte = softbox(new T.MeshLambertMaterial())
  const fabric = wovenSurface(new T.MeshLambertMaterial({vertexColors:true,map:upholstery()}))
  const shaded = softbox(new T.MeshLambertMaterial({vertexColors:true}))
  // Bake soft creases and contact shading into the geometry. Small surface
  // gradients give the edge of the slab and the walls a little bounce light.
  function toned(geometry,intensity) {
    const p=geometry.attributes.position
    const colors=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const value=intensity(p.getX(i),p.getY(i),p.getZ(i))
      colors[i*3]=value
      colors[i*3+1]=value
      colors[i*3+2]=value
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    return geometry
  }
  const panel=toned(new T.BoxGeometry(1,1,1,64,24,1),(x,y)=>{
    const edge=Math.exp(-(.5-Math.abs(x))*33)
    const base=Math.exp(-(.5+y)*7), crown=Math.exp(-(.5-y)*18)
    return 1.13-.36*edge-.34*base-.28*crown
  })
  const fascia=toned(new T.BoxGeometry(1,1,1,10,10,1),(x,y)=>
    .82+.18*(y+.5)-.13*Math.exp(-(.5-Math.abs(x))*18))
  const glass = glazing(new T.MeshBasicMaterial({ color: 0x709797, transparent: true, opacity: .35, depthWrite: false }))
  const shine = new T.MeshBasicMaterial({ color: 0xfaffff, transparent: true, opacity: .055, depthWrite: false })
  const lit = new T.MeshBasicMaterial()
  const square = new T.BoxGeometry(), sphere = new T.SphereGeometry(.5, 20, 14)
  const tube = new T.CylinderGeometry(.5, .5, 1, 40)
  const ring = new T.TorusGeometry(.42,.04,6,24)
  const plane = new T.PlaneGeometry()
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64 - 31.5) / 32, (Math.floor(i / 64) - 31.5) / 32)
    pixels.set([255,255,255, Math.round(255 * Math.max(0, 1-r*r) ** 3)], i*4)
  }
  const falloff = new T.DataTexture(pixels,64,64)
  falloff.magFilter = T.LinearFilter
  falloff.needsUpdate = true
  const soft = new T.MeshBasicMaterial({color:0x281c23,map:falloff,transparent:true,depthWrite:false,opacity:.35})
  const glow = new T.MeshBasicMaterial({color:0xffc76a,map:falloff,transparent:true,depthWrite:false,opacity:.44,blending:T.AdditiveBlending})
  const rounded = new Map()
  function beveled(w,h,d,r) {
    const key = [w,h,d,r].join('/')
    if (rounded.has(key)) return rounded.get(key)
    const g = new T.BoxGeometry(w,h,d,7,7,7)
    const {position, normal} = g.attributes
    const v = new T.Vector3(), n = new T.Vector3()
    r = Math.min(w/2,h/2,d/2,r)
    for(let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i)
      n.set(v.x/w,v.y/h,v.z/d).multiplyScalar(7)
      n.set(Math.sign(n.x)*Math.max(0,Math.abs(n.x)-.5),
        Math.sign(n.y)*Math.max(0,Math.abs(n.y)-.5),
        Math.sign(n.z)*Math.max(0,Math.abs(n.z)-.5)).normalize()
      position.setXYZ(i, Math.sign(v.x)*(w/2-r)+n.x*r, Math.sign(v.y)*(h/2-r)+n.y*r, Math.sign(v.z)*(d/2-r)+n.z*r)
      normal.setXYZ(i,n.x,n.y,n.z)
    }
    rounded.set(key,g)
    return g
  }
  let batches = new Map(), origin = new T.Matrix4()
  const pose = new T.Object3D()
  function place(g,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,m=matte) {
    const key = g.id + '/' + m.id
    if (!batches.has(key)) batches.set(key,{g,m,instances:[]})
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.rotation.set(rx,ry,rz)
    pose.updateMatrix()
    batches.get(key).instances.push([pose.matrix.clone().premultiply(origin),c])
  }
  function local(x,y,z,angle,fn) {
    const old = origin
    origin = old.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,y,z))
    fn()
    origin = old
  }
  function finish() {
    const group = new T.Group()
    const color = new T.Color()
    for (const {g,m,instances} of batches.values()) {
      const mesh = new T.InstancedMesh(g,m,instances.length)
      instances.forEach(([matrix,c],i) => {
        mesh.setMatrixAt(i,matrix)
        if(c!=null) mesh.setColorAt(i,color.set(c))
      })
      mesh.castShadow = m === matte || m === shaded || m === fabric || m === deskSurface || m === workSurface
      mesh.receiveShadow = !m.transparent && m !== lit
      group.add(mesh)
    }
    batches.clear()
    scene.add(group)
    return group
  }
  function box(c,x,y,z,w,h,d,r=0,rz=0,m=matte) {
    if (r) place(beveled(w,h,d,r),c,x,y,z,1,1,1,0,0,rz,m)
    else place(square,c,x,y,z,w,h,d,0,0,rz,m)
  }
  // All Blender pivots and interaction anchors share the same floor units.
  const fit=(name,color,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0,m=shaded)=>
    place(model(name),color,x,y,z,w,h,d,rx,ry,rz,m)
  const ball = (c,x,y,z,w,h,d,rz=0) => place(sphere,c,x,y,z,w,h,d,0,0,rz)
  const disc = (c,x,y,z,w,h,d=w) => place(tube,c,x,y,z,w,h,d)
  const shade = (x,z,w,d,y=.75,m=soft) => place(plane,null,x,y,z,w,d,1,-Math.PI/2,0,0,m)
  const wallShade = (x,y,z,w,h) => place(plane,null,x,y,z,w,h,1,0,0,0,soft)
  const leaf=toned(model('blade'),(x,y)=>.59+.014*y-.13*Math.exp(-Math.abs(x)*.8))
  const pot=toned(model('stoneware'),(x,y)=>.72+.009*y)
  function plant(x,y,z,size=1) {
    const small=size<.7
    if(!y && z===13) z=24*size
    shade(x,z,92*size,83*size,y+.8)
    shade(x,z,65*size,64*size,y+1)
    shade(x,z,48*size,47*size,y+1.1)
    place(pot,0xf6dfc5,x,y,z,size,size,size,0,0,0,shaded)
    disc(0x7f5734,x,y+28.7*size,z,31*size,2*size)
    const flip=x<W/2 && x>100?-1:1
    const leaves=[
      // Height, tilt from vertical, distance toward the viewer, colour
      [1.21,-.41,-5,0x9abd39],[1,.58,-3,0x89ab2b],
      [.83,1.02,0,0x80a62e],[.78,-1.05,2,0x93b831],
      [.56,.93,5,0x95bd35],[.61,-.17,7,0x7a9e28]
    ]
    for(const [height,roll,front,c] of leaves) {
      const length=size*height*(small?.58:1)
      place(leaf,c,x,y+27*size,z+front*size,
        size*(small?.87:1)*(.68+height*.29),length,size,
        -.14+front*.027,roll*flip*.17,roll*flip,shaded)
    }
  }
  function mug(x,y,z,c) {
    shade(x,z,37,36,y+.8)
    local(x,y,z,-.18,()=>{
      place(model('coffeeCup'),c,0,0,0,1,1,1)
      place(model('ear'),c,0,0,0,1,1,1)
      disc(0xac6f42,0,15.6,0,14,.9)
      disc(0x65412b,0,16,0,12,.28)
    })
  }
  const penumbra = deskShadow(T,dark)
  const deskSurface=softbox(new T.MeshLambertMaterial({map:deskMap()}))
  const workSurface=dark ? lampSurface(softbox(new T.MeshLambertMaterial({map:deskSurface.map}))) : deskSurface
  const seatShell=toned(model('taskSeat'),(x,y,z)=>
    .97+.08*Math.cos(x*.26)+.1*Math.cos(z*.13)+.001*y)
  const pad=model('seatPad'), backPad=model('seatBack')
  function chair(c,meeting=false) {
    shade(0,0,148,134,2)
    if (meeting) {
      for (const s of [-1,1]) for (const t of [-1,1]) {
        place(model('oakLeg'),slate,s*19,0,t*17,.55,.7,.55,0,0,s*.11,shaded)
        shade(s*19,t*17,27,27,1)
      }
      place(pad,c,0,36,0,.53,.62,.68,0,0,0,fabric)
      place(backPad,c,0,59,-23,.52,.47,.73,0,0,0,fabric)
      return
    }
    const iron = 0x46444a
    disc(iron,0,17,0,8,20)
    disc(0x838489,0,19,0,7,5)
    disc(0x252529,0,9,0,12,7)
    for(let j=0;j<5;j++) local(0,0,0,.54+j*Math.PI*.4,()=>{
      place(square,iron,0,9,16,5,4,33,.11)
      disc(iron,0,6,31,4,6)
      place(tube,0x2d2a30,0,3.8,32,8,7,8,0,0,Math.PI/2)
      place(tube,0x535159,0,3.8,32,4,7.5,4,0,0,Math.PI/2)
      shade(0,32,32,30,1)
      shade(0,32,16,16,.6)
    })
    box(iron,0,20,0,38,6,38,3)
    place(seatShell,c,0,0,0,1,1,1,0,0,0,fabric)
  }

  // Cutaway shell, maple planks and stippled carpet.
  box(0x7b6d67,mid,-17,D/2,W+40,28,D+40,5)
  const planks=new T.MeshLambertMaterial({map:floorMap(W,D)})
  place(plane,null,mid,0,D/2,W+3,D+3,1,-Math.PI/2,0,0,planks)
  const rugWidth=W-634, rugDepth=D-200
  const carpetMat=new T.MeshLambertMaterial({map:carpetMap(rugWidth,rugDepth)})
  function rugSurface(rugWidth,rugDepth) {
    const rug = new T.Shape()
    const a=rugWidth/2,b=rugDepth/2
    rug.moveTo(-a+22,-b)
    rug.lineTo(a-22,-b).quadraticCurveTo(a,-b,a,-b+22).lineTo(a,b-22).quadraticCurveTo(a,b,a-22,b)
    rug.lineTo(-a+22,b).quadraticCurveTo(-a,b,-a,b-22).lineTo(-a,-b+22).quadraticCurveTo(-a,-b,-a+22,-b)
    const pile = new T.ShapeGeometry(rug)
    const uv=pile.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/rugWidth,uv.getY(i)/rugDepth)
    return pile
  }
  const pile=rugSurface(rugWidth,rugDepth)
  place(pile,0x6f757a,mid+49,.4,D/2+1,1.004,1.006,1,-Math.PI/2)
  place(pile,null,mid+49,1.5,D/2-2,1,1,1,-Math.PI/2,0,0,carpetMat)
  // A broad penumbra runs along the baseboards beneath the tighter contact line.
  shade(mid,0,W*2.3,180,1)
  shade(mid,6,W*1.8,98,1)
  for (const edge of [5,W-5]) shade(edge,D/2,119,D*1.9,1)
  place(panel,0x9dbea9,mid,100,-10,W+31,200,20,0,0,0,shaded)
  wallShade(mid,195,1,W*2,47)
  for(const x of [0,mx,W]) wallShade(x,104,1,213,484)
  wallShade(mid,14,1,W*1.75,44)
  box(trim,mid,10,3,W,19,7)
  box(ivory,mid,200,-9,W+38,16,26,2)
  const partitionDepth=314, partitionHeight=148
  const rearHeight=200, frontHeight=120
  const entrance=mid-34
  // The cap, panels and jambs use exactly the same edge at each end.
  // Interpolate the cross-section along the length instead of independently
  // rotating trim pieces, which would leave a gap at the mitres.
  function wallRun(x,depth,start,end,inset,thickness,capWidth,color,capColor=0xffeedc,material=shaded) {
    const wall=new T.BoxGeometry(1,1,1,1,12,32)
    const crown=beveled(capWidth,10,depth,1.8).clone()
    const height=t=>start+(end-start)*t
    toned(wall,(_,y,z)=>1-.16*Math.exp(-(.5-Math.abs(z))*18)-.18*Math.exp(-(.5+y)*8))
    const vertices=wall.attributes.position, rim=crown.attributes.position
    for(let i=0;i<vertices.count;i++){
      const t=vertices.getZ(i)+.5, f=vertices.getY(i)+.5
      vertices.setXYZ(i,x+vertices.getX(i)*thickness+inset*(1-f),f*height(t),t*depth)
    }
    for(let i=0;i<rim.count;i++){
      const z=rim.getZ(i)+depth/2
      rim.setXYZ(i,x+rim.getX(i),height(z/depth)+rim.getY(i)+4,z)
    }
    wall.computeVertexNormals()
    crown.computeVertexNormals()
    place(wall,color,0,0,0,1,1,1,0,0,0,material)
    toned(crown,(u,y,z)=>{
      const edge=Math.abs(u-x)/(capWidth/2)
      const ends=Math.exp(-z/22)+Math.exp(-(depth-z)/22)
      return 1-.19*edge**3-.24*ends
    })
    place(crown,capColor,0,0,0,1,1,1,0,0,0,shaded)
  }
  for(const x of [-8,mx,W-295,W+8]){
    box(0xbca99e,x,200,-5,30,24,34,3)
    fit('cornerCap',0xd8c5b8,x,211,-5)
  }
  for(const s of [-1,1]) {
    const x = mid+s*(mid+8)
    wallRun(x,D,rearHeight,frontHeight,-s*28,22,24,0xffecd6)
    box(trim,x-s*30,8,D/2,17,16,D,1)
    const run=mid-96+s*(mid-entrance)
    const center=entrance+s*(96+run/2)
    place(fascia,0x8d8174,center,34,D+7,run,68,22,0,0,0,shaded)
    box(ivory,center,72,D+7,run,9,22,2)
    box(0x99877e,x,frontHeight/2+4,D+3,40,frontHeight+8,40,3)
    fit('baseCap',0xd8c4b6,x,frontHeight+9,D+3)
    box(null,entrance+s*48,44,D,94,88,4,0,0,glass)
    box(0x425d58,entrance+s*48,44,D-4,94,88,2)
    box(slate,entrance+s*96,44,D,7,91,9)
    box(slate,entrance+s*4,44,D,5,89,6)
    fit('pull',slate,entrance+s*15,47,D+10)
    for(const y of [34,60]) box(0x657079,entrance+s*15,y,D+6,4,4,9,1)
    box(null,entrance+s*50,44,D+3,20,78,1,0,-.29,shine)
    box(null,entrance+s*50,64,D+3,83,2,1,0,0,shine)
  }
  for(const y of [4,87]) box(slate,entrance,y,D,200,6,10)
  box(0x788681,entrance,-5,D+10,194,9,20,2)
  fit('entryMat',0x69988d,entrance,-19,D+33)
  for(let i=-3;i<=3;i++) box(0x608f84,entrance,-16.47,D+33+i*5,108,.12,.75)
  const door = mid-54
  wallShade(door,76,2,203,308)
  for(const side of [-1,1]) fit('doorStile',0x554749,door+47*side,79,8)
  fit('doorHead',0x534749,door,153,8)
  fit('doorPanel',0xe9ad77,door,74,10)
  for(let i=-2;i<=2;i++) {
    box(0xc98c59,door+14*i,74,13.2,.72,146,.6)
    box(0xf6bf8c,door+14*i+.7,74,13.2,.56,146,.6)
  }
  box(slate,door+27,64,15,7,22,4,2)
  fit('handleHub',slate,door+27,66,16,1,1,1,Math.PI/2)
  fit('pull',slate,door+18,66,24,1,.59,1,0,0,Math.PI/2)

  const portrait = mid-198
  {
    wallShade(portrait,104,2,167,207)
    fit('walnutFrame',0x51454a,portrait,111,10)
    box(ivory,portrait,111,12,80,104,4)
    box(0xf7e7d5,portrait,111,17,67,91,3)
  }
  if (W>1250) {
    const board=mid+103
    wallShade(board,95,2,255,198)
    fit('corkFrame',0xe9a866,board,105,12)
    place(panel,0xd79e69,board,105,16,130,95,5,0,0,0,shaded)
    for(let i=0;i<3;i++){
      const x=board+[-31,18,37][i], y=[108,118,82][i]
      wallShade(x+1,y-3,19,65,76)
      fit('ticket',[paper,0xffd178,0xaccfd2][i],x,y,20,[1,.75,.5][i],[1,33/53,24/53][i])
      fit('peg',i?0xeb7551:trim,x,y+[23,13,9][i],21,1,1,1,Math.PI/2)
    }
    for(let i=0;i<6;i++) box(trim,board-31,96+i*5,22,26,1,1)
  }
  const wx = W>1250 ? W-456 : mid+99
  {
    wallShade(wx,112,2,254,209)
    fit('casement',slate,wx,116,20)
    box(dark?0x19314c:0xa5dafa,wx,116,14,131,97,4,0,0,lit)
    for(let i=0;i<6;i++){
      const height=[59,39,23,25,35,50][i]
      ball(dark?0x31505c:i%2?0x8bb15a:0xa7c868,wx+(i-2.5)*20,66+height*.45,18,31,height,7)
    }
    box(slate,wx,69,25,136,5,6)
    box(null,wx-40,118,23,16,77,1,0,-.24,shine)
    if (dark) {
      place(sphere,0xffedab,wx+37,143,18,22,22,3,0,0,0,lit)
      place(sphere,0x19314c,wx+43,146,20,18,18,3,0,0,0,lit)
      for(let i=0;i<8;i++) box(0xfff6cc,wx-53+13*i,125+Math.sin(19*i+2)*17,20,2,3,1,0,0,lit)
    }
    box(slate,wx,116,24,6,101,4)
    fit('stoneSill',ivory,wx,61,17)
  }
  if (W>1000) plant(W-365,0,13,1.16)
  if(W>1250) plant(433,0,12,1.22)

  wallShade(mx*.57,116,1,236,177)
  fit('chartFrame',0x443e42,mx*.57,125,12)
  box(paper,mx*.57,125,12,123,79,4)
  for(let i=0;i<3;i++) box(0x67a59b,mx*.57+(i-1)*21,112+i*6,15.5,14,17+i*12,3)
  local(0,0,-36,0,()=>{
    for(const x of [mx*.37,mx*.765]) for(const z of [109,234]) local(x,0,z,x<mx*.5?1.18:-1.18,()=>chair(navy,true))
    shade(mx*.57,173,mx*.65,298)
    shade(mx*.57,173,mx*.73,379)
    for(const z of [110,221]) disc(slate,mx*.57,31,z,13,60)
    place(model('ovalTop'),0xffe4c3,mx*.57,0,173,1,1,1,0,0,0,deskSurface)
    plant(mx*.57,67,173,.57)
  })
  plant(68,0,13,W<1000?.76:1.25)
  // The side glass follows the rake of the cap down to the front jamb.
  const railZ=partitionDepth, railY=partitionHeight
  wallRun(mx,railZ,rearHeight,railY,12,5,8,null,slate,glass)
  box(trim,mx+12,8,railZ/2,13,16,railZ,1)
  for(const z of [4,railZ/2,railZ]) {
    const h=rearHeight+(railY-rearHeight)*z/railZ
    const width=z===railZ/2 ? 4 : 12
    const post=beveled(width,h,width,1).clone()
    const positions=post.attributes.position
    for(let i=0;i<positions.count;i++) {
      positions.setX(i,positions.getX(i)+12*(.5-positions.getY(i)/h))
    }
    post.computeVertexNormals()
    place(post,z===railZ/2 ? slate : trim,mx,h/2,z,1,1,1)
  }
  const leftJamb=34, rightJamb=mx, span=rightJamb-leftJamb
  const pane=span/4, center=(leftJamb+rightJamb)/2
  for(let i=0;i<4;i++){
    const x=leftJamb+pane*(i+.5)
    box(null,x,railY/2,railZ+8,pane-4,railY-8,4,0,0,glass)
    box(null,x,railY/2,railZ+11,13,railY-18,1,0,-.24,shine)
  }
  for(let i=0;i<=4;i++) {
    const x=leftJamb+i*pane
    fit('mullion',slate,x,railY/2,railZ+8)
    box(0x677079,x-2,railY/2,railZ+11.5,1,railY-6,1)
  }
  for(const y of [4,railY]) {
    fit('rail',slate,center,y,railZ+7,(span+8)/8)
    box(0x77818a,center,y+3,railZ+12,span+6,1,1)
  }
  box(slate,mx,railY,railZ+3,9,9,17,1)
  // Stand the handle off the glass with two matching mounting feet.
  for(const y of [50,78]) box(0x657079,rightJamb-pane+13,y,railZ+7,4,4,13,1)
  fit('pull',slate,rightJamb-pane+13,64,railZ+14)
  shade(center,railZ+2,span*1.72,40,1.4)

  const lz = D-276
  // Tilt the side print toward the cutaway camera.
  local(42,138,lz,1.16,()=>{
    fit('printFrame',pine,0,0,2)
    box(paper,0,0,5,117,88,2)
    ball(0x82a99c,-11,-6,7,70,40,2,.2)
    ball(0xd49d59,22,18,8,21,21,2)
  })
  const linen=new T.MeshLambertMaterial({map:loungeMap()})
  const lounge=rugSurface(239,347)
  place(lounge,0xba947b,210,2,lz+4,1.005,1.012,1,-Math.PI/2)
  place(lounge,null,210,6,lz,1,1,1,-Math.PI/2,0,0,linen)
  shade(132,lz,255,510,7.4)
  local(136,5,lz-1,Math.PI/2,()=>{
    shade(0,0,348,170,2)
    for(const s of [-1,1]) for(const t of [-1,1]) disc(0x7e4f2e,133*s,10,39*t,11,20)
    place(model('sofaBase'),0xbd5937,0,33,0,1,1,1,0,0,0,fabric)
    for(const s of [-1,1]) {
      place(model('sofaArm'),0xdf7548,134*s,51,0,1,1,1,0,0,0,fabric)
      place(pad,0xe18046,60*s,52,8,1,1,1,0,0,0,fabric)
      place(backPad,0xd47340,60*s,79,-37,1,1,1,0,0,0,fabric)
    }
    shade(81,0,110,90,64)
    place(model('pillow'),ivory,76,88,2,1,1,1,-.56,-.71,.36,fabric)
  })
  shade(248,lz,174,153,7.7)
  for(let i=0;i<3;i++) local(248,0,lz,i*Math.PI*2/3+Math.PI,()=>{
    place(model('oakLeg'),0x805234,0,6,34,.84,.78,.84,-.17,0,0,shaded)
    shade(0,34,29,29,7)
  })
  place(model('roundTop'),0xffe9cd,248,0,lz,1,1,1,0,0,0,deskSurface)
  shade(238,lz+16,72,76,54)
  local(238,56,lz+16,-.22,()=>{
    fit('book',pine,0,0,0)
    box(paper,0,0,1,36,4,34)
  })
  plant(257,53,lz-21,.53)
  plant(74,0,D-125,1.29)

  place(panel,0xffe8cd,W-145,100,1,290,200,7,0,0,0,shaded)
  shade(W-145,100,382,91,1.2)
  wallShade(W-145,135,8,386,90)
  // The top surface coincides with the saved coffee-machine anchor at y=76.
  local(W-147,0,58,0,()=>{
    box(0x37564a,0,5,0,223,10,79,2)
    box(0x436451,0,34.5,-5,231,56,91,2)
    box(0x37564a,0,66,41,231,7,5,1)
    place(model('worktop'),0xf0d7bc,0,76,0,1,1,1)
    const steel=0x564f48
    place(model('basin'),0xaca298,64,76,22,1,1,1,0,0,0,shaded)
    disc(steel,64,65.3,22,8,1)
    disc(0x272932,64,66,22,4,.5)
    disc(steel,64,77,-4,9,3)
    const spout=new T.CatmullRomCurve3([[77,-4],[104,-4],[111,0],[113,7],
      [111,14],[105,17],[99,17]].map(([y,z])=>new T.Vector3(64,y,z)))
    place(new T.TubeGeometry(spout,20,2.42,12,false),steel,0,0,0,1,1,1)
    disc(steel,64,99,17,6,4)
    box(steel,69,84,-4,10,3,4,1)
    disc(steel,74,88,-4,3,12)
    mug(-12,76,22,ivory)
    mug(12,76,22,ivory)
    box(0x426556,0,156,-32,234,58,44,2)
    for(let i=0;i<5;i++) {
      const x=(i-2)*46.8
      place(fascia,0x679785,x,156,-8,45.9,57,5,0,0,0,shaded)
      box(brass,x+(i%2?-14:14),136,-4,2.3,9,3,1)
      if(i===0){
        for(const y of [22,52]){
          place(fascia,0x64947c,x,y,42,45.8,29,5,0,0,0,shaded)
          box(brass,x,y+4,46,13,2.6,3,1)
        }
      } else {
        place(fascia,0x64947c,x,37,42,45.8,59,5,0,0,0,shaded)
        box(brass,x+(i%2?14:-14),55,46,2.5,11,3,1)
      }
    }
    box(0xffc262,0,127,-10,230,3,4,0,0,lit)
    shade(0,11,367,130,78,glow)
    place(plane,null,0,106,-34,436,97,1,0,0,0,glow)
    place(plane,null,0,116,-3,430,106,1,0,0,0,glow)
    if (dark) {
      place(plane,null,0,113,-45,363,171,1,0,0,0,glow)
      shade(0,59,411,325,2,glow)
    }
  })
  shade(W-130,341,302,196)
  shade(W-130,384,322,114,1.2)
  box(0x435e55,W-130,5,341,179,10,98,5)
  box(0x73977f,W-130,43,341,188,76,106,10)
  wallShade(W-130,80,395,318,65)
  box(0xc6a176,W-130,79,341,192,5,112,2)
  box(0xffe8d3,W-130,84.5,341,195,9,118,4)
  for(const x of [W-173,W-100]) {
    shade(x,430,96,82)
    for(let j=0;j<4;j++) local(x,0,430,j*Math.PI/2+.72,()=>{
      place(tube,0x423d39,16,27,0,5,55,5,0,0,.19)
      disc(0x392f2d,21,2,0,5.5,4)
      shade(21,0,21,22,1)
    })
    place(model('footrail'),0x51453c,x,19,430,1,1,1)
    disc(0x614834,x,52,430,31,5)
    place(model('saddle'),0xefaf6e,x,54,430,1,1,1,0,0,0,shaded)
  }
  plant(W-82,0,D-159,1.51)

  for (const {x,z} of layout.desks) local(x,0,z+28,0,()=>{
    shade(84,0,256,288,1.9,penumbra)
    shade(15,8,119,129,2.3)
    for (const dx of [38,130]) for (const dz of [-67,67]) {
      place(model('oakLeg'),0xe4d1ba,dx,0,dz,1,1,1,0,0,0,shaded)
      shade(dx,dz,26,26,2.1)
    }
    place(model('deskTop'),0xffffff,84,54,0,1,1,1,0,0,0,workSurface)
    box(0xffdead,84,57,76.1,106,1,1)
    local(81,59,-4,-1.19,()=>{
      shade(0,0,74,42,1)
      shade(-4,-6,132,61,.65)
      box(0x49464a,0,2,0,39,4,17,2)
      box(0x47484a,0,17,-3,9,32,7,2)
      // Tilt the display up toward both the worker and the cutaway camera.
      const monitorBase=origin
      origin=origin.clone().multiply(new T.Matrix4().makeRotationX(-.17).setPosition(0,39,0))
      place(model('display'),0x49464a,0,0,0,1,1,1,0,0,0,shaded)
      box(0x2e4046,0,0,3,67,43,1.5)
      for(let i=0;i<5;i++) {
        const w=[20,42,33,18,28][i]
        box(i%3 ? 0x8fcbb9 : 0x7aafbd,w/2-26+(i%2)*4,14-i*6,4,w,1.9,.6,0,0,lit)
      }
      box(null,16,0,4.7,11,37,.3,0,-.27,shine)
      box(0xb0ffda,26,-22,3,3,1,1,0,0,lit)
      origin=monitorBase
    })
    plant(118,59,-56,.48)
    if (dark) {
      fit('deskLight',brass,43,59,-56)
      fit('linenShade',0xffdf98,43,98,-56,1,1,1,0,0,0,lit)
      place(plane,null,43,98,-48,101,101,1,0,0,0,glow)
    }
  })
  const room=finish()
  const keyboards=layout.desks.map(({x,z})=>{
    shade(46,-11,58,136,59.7)
    place(model('keyboard'),0x484951,46,61,-11,1,1,1,0,0,0,shaded)
    for(let row=0;row<12;row++) for(let col=0;col<4;col++) {
      fit('keycap',0x696971,38.5+col*5,63.45,-38.5+5*row)
    }
    const keys=finish()
    keys.position.set(x,0,z+28)
    return keys
  })
  const mugs=layout.desks.map(({x,z})=>{
    for(let j=0;j<3;j++) mug(0,0,j*22,[paper,pine,navy][j])
    const group=finish()
    group.position.set(x+120,59,z+20)
    return group
  })
  const cups = layout.desks.map(({x,z})=>{
    shade(0,2,47,53,.7)
    place(model('organizer'),0x495257,0,0,0,1,1,1,0,0,0,shaded)
    for(let j=0;j<4;j++) fit('stationery',[oak,pine,navy,brass][j],j*4-6,24,0,1,j%2?.75:1.1,1,0,0,.15*Math.sin(j*4))
    const cup=finish()
    cup.position.set(x+118,59,z+68)
    return cup
  })
  const chairs = layout.desks.map(({x,z})=>{
    local(0,0,0,1.57,()=>chair(0x565357))
    const seat=finish()
    seat.position.set(x-4,2,z+13)
    return seat
  })
  function pie() {
    shade(0,1,106,99,1)
    box(0xc08045,0,2,0,63,4,63,1.6)
    box(0xffdf9d,0,4,0,59,2,59)
    for (const s of [-1,1]) {
      box(0xd49456,s*30,7,0,3,10,61)
      box(0xd49456,0,7,s*30,61,10,3)
    }
    // Fold the lid and both flaps about a common cardboard hinge.
    local(0,10,-30,0,()=>{
      place(square,oak,0,27,-12,61,60,2,-.42)
      for(const s of [-1,1])place(square,0xc28650,s*29,28,-9,2,60,7,-.42)
      place(square,0xf2cf9b,0,56,-21,61,3,9,-.42)
    })
    place(model('focaccia'),0xd08037,0,5,0,1,1,1)
    disc(0xb54926,0,9.6,0,45,2)
    disc(0xffbe4c,0,10.4,0,42,2)
    for(let i=0;i<10;i++) {
      const x=Math.sin(i*2.4)*Math.sqrt(i)*5.7,z=Math.cos(i*2.4)*Math.sqrt(i)*5.7
      disc(0xb8341f,x,11.7,z,7,1.1)
      disc(0xe26333,x+.7,12.35,z+1,1.5,.4)
    }
  }
  pie()
  const pizza=finish()
  pizza.position.set(W-130,89,361)
  pizza.rotation.y=-.58
  const props={}
  pie()
  props['pizza-box']=finish()
  chair(0x536a7c)
  props.chair=finish()
  shade(0,0,106,89,.8)
  box(0x373637,0,29,-11,57,57,24,4)
  box(0x433f3d,0,4,0,60,8,53,3)
  box(0x72685e,0,8,13,52,2,22,1)
  for(let j=-4;j<=4;j++)box(0x3c3736,j*5,9,13,1.6,.8,17)
  place(model('espresso'),0x493f3c,0,43,0,1,1,1)
  box(0xa69686,0,54,24,55,17,3,1)
  box(0x403b3e,0,54,26,14,7,1)
  box(0xa6e6ca,0,54,27,8,2,1,0,0,lit)
  for(const s of [-1,1]) {
    place(tube,0x564943,s*18,54,26,8,3,8,Math.PI/2)
    place(tube,ivory,s*18,54,28,6,3,6,Math.PI/2)
  }
  disc(0x363639,0,42,12,19,7)
  disc(0xb5a99b,0,37,12,13,4)
  disc(ink,0,34,12,6,5)
  mug(0,9,12,ivory)
  props.coffee=finish()

  // A sleeping tabby. Pigment follows each curved surface, including
  // the tail, so stripes never float when the cat stretches or turns.
  const ginger=0xe99446, cream=0xffefcf
  function fur(name,pattern) {
    const coat=softbox(new T.MeshLambertMaterial(),true)
    const lighting=coat.onBeforeCompile
    coat.customProgramCacheKey=()=>name
    coat.onBeforeCompile=shader=>{
      lighting(shader)
      shader.vertexShader='varying vec3 furPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nfurPoint=position;')
      shader.fragmentShader='varying vec3 furPoint;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>', `
        vec3 orange=vec3(.92,.306,.059), cinnamon=vec3(.522,.12,.026);
        vec3 milk=vec3(1.,.858,.61);
        vec3 p=furPoint;
        float x=p.x,y=p.y,z=p.z;
        ${pattern}
        diffuseColor.rgb *= coatTint;
        `)
    }
    place(model(name),null,0,0,0,1,1,1,0,0,0,coat)
  }
  shade(0,1,129,110,2)
  shade(-6,7,103,70,2.2)
  local(8,19,-3,0,()=>fur('tabbyBack',`
    float wave = abs(fract((x+.009*z*z+1.2*sin(z*.2))*.103+.5)-.5);
    float band = (1.-smoothstep(.1,.23,wave))*smoothstep(-1.,11.,y);
    vec3 coatTint=mix(milk,mix(orange,cinnamon,band),smoothstep(-14.,-9.,y));
  `))
  ball(ginger,21,14,8,35,26,27)
  for(const s of [-1,1]) {
    ball(cream,-17+s*8,7,20,16,10,16)
    for(const d of [-1,1]) ball(0xe7c7a3,-17+s*8+d*2,7,27,.8,3,1)
  }
  props.cat=finish()
  // The tilted head rests on the forepaws. Stripes are painted directly
  // on the sculpt in object space so they stay put during a mouse chase.
  fur('tabbyHead',`
    float crown = min(abs(x),abs(abs(x)-4.2-.14*y));
    float band = (1.-smoothstep(.6,1.8,crown))*smoothstep(5.,11.,y);
    float cheek = min(abs(y+.13*z),abs(y+.13*z-4.));
    band=max(band,(1.-smoothstep(.5,1.65,cheek))*smoothstep(14.,19.,abs(x)));
    vec3 coatTint=mix(milk,mix(orange,cinnamon,band),smoothstep(-6.,-4.,y-1.5*cos(x*.29)));
  `)
  const ear=model('tabbyEar')
  for(const s of [-1,1]) {
    place(ear,ginger,s*13,15,-1,1,1,1,0,0,-s*.34)
    place(ear,0xeb957e,s*13.7,16,2,.64,.66,.63,0,0,-s*.34)
    ball(cream,4*s,-5,17,12,9,5)
    for(const j of [-1,1]) box(cream,s*16,-5+j*2,15,15,.65,.65,0,j*s*.12)
  }
  ball(0x803f35,0,-3,20,5.4,3.4,3)
  for(const s of [-1,1]) ball(0x80442e,s*1.6,-6,19.5,4,1.1,1,s*.33)
  const catHead=finish()
  for(const s of [-1,1]) {
    for(let i=-3;i<=3;i++) ball(0x513328,s*9+i*1.14,.18*i*i,17.1-s*i*.31,2.2,1.9,2.4)
  }
  const lids=finish()
  for(const s of [-1,1]) {
    ball(0x40261d,s*9,1,17.2,5,6,3.3)
    ball(cream,s*9-.6,2.3,18.8,1.6,1.6,1.1)
  }
  const eyes=finish()
  catHead.add(lids,eyes)
  catHead.position.set(-17,23,6)
  props.cat.add(catHead)
  fur('tabbyCurl',`
    float t=atan(z+3.,x-10.);
    float band=1.-smoothstep(.11,.2,abs(fract(t*2.55)-.5));
    vec3 coatTint=mix(mix(orange,cinnamon,band),milk,smoothstep(1.74,1.82,t));
  `)
  const catTail=finish()
  catTail.position.y=15
  props.cat.add(catTail)
  function animateCat(time,chasing) {
    const breath=Math.sin(time*2.1)
    props.cat.scale.y=1+.018*breath
    catHead.rotation.set(chasing?-.56:-.7+.013*breath,chasing?.48*Math.cos(time*3):-.16,-.1)
    catHead.position.y=chasing?30+2*Math.sin(time*9):23
    catTail.rotation.y=(chasing?.27:.045)*Math.sin(time*(chasing?8:1.6))
    eyes.visible=chasing
    lids.visible=!chasing
  }
  place(model('fanStand'),slate,0,0,0,1,1,1)
  place(tube,0x9cb9bf,0,51,0,49,10,49,Math.PI/2)
  place(ring,slate,0,51,5,55,55,40)
  place(ring,ivory,0,51,10,46,46,15)
  for(let j=0;j<3;j++){
    place(model('fanBlade'),pine,0,51,6,1,1,1,0,0,j*Math.PI*2/3)
  }
  for(let i=0;i<8;i++) box(0xbac8c5,0,51,10,46,1,1,0,i*Math.PI/8)
  ball(ivory,0,51,10,11,11,7)
  props.fan=finish()
  place(model('paperBin'),slate,0,0,0,1,1,1)
  disc(ink,0,36,0,32,2)
  for(let j=0;j<4;j++) ball(paper,Math.sin(j*2)*8,35,Math.cos(j*2)*8,15,14,15)
  props.bin=finish()
  fit('walnutFrame',oak,0,28,1,48/89,56/114,.78)
  fit('ticket',ivory,0,28,4,1.06,.94,1)
  for(let i=0;i<4;i++) box(slate,0,42-i*5,7,32,2,2)
  ball(0xb43d25,10,15,8,11,11,4)
  props.certificate=finish()
  fit('tank',0x76c9d5,0,27,0)
  for(const y of [5,50]) fit('tankRim',slate,0,y,0)
  for(const s of [-1,1]) {
    ball(ginger,16*s,24+7*s,18,22,13,7)
    ball(ink,11*s,25+7*s,21,2.5,2.5,1.8)
    for(const d of [-1,1]) ball(0xe37f31,28*s,24+7*s+3*d,18,10,6,5,s*d*.56)
    for(let i=0;i<3;i++) ball(0xd9f6fb,(4+i*3)*s,29+s*7+i*5,18,3,3,2)
  }
  props.aquarium=finish()
  place(model('fanStand'),slate,0,0,0,1.24,.42,1.24)
  disc(slate,0,7,0,50,8)
  ball(0xd44329,0,14,0,39,27,39)
  props.button=finish()
  return { room, props, pizza, chairs, keyboards, cups, mugs, animateCat }
}
