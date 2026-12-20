import {lighting} from './lighting.js'
import {DirectionalLight, HemisphereLight, LatheGeometry, Mesh, MeshStandardMaterial,
  NeutralToneMapping, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, TorusGeometry,
  Vector2, VSMShadowMap, WebGLRenderer} from 'three'
import {robot} from './robots.js'

// A continuous teal sweep. Project each pixel onto the velvet beneath the
// pedestal, so the contact shadow meets the foot even at the curved edges.
function backdrop(camera) {
  const plane=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{view:{value:camera.matrixWorld},lens:{value:camera.projectionMatrixInverse}},
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform mat4 view,lens;
      float pool(vec2 p){return exp(-dot(p,p));}
      void main(){
        vec3 ray=mat3(view)*(lens*vec4(st*2.-1.,1.,1.)).xyz;
        vec3 origin=view[3].xyz;
        vec2 floorXZ=origin.xz+ray.xz*(11.26+origin.y)/max(.001,-ray.y);
        vec3 c=vec3(.028,.086,.107)
          +vec3(.261,.345,.39)*pool((st-vec2(.56,.91))*vec2(3.,1.78))
          +vec3(.095,.18,.193)*pool((st-vec2(.32,.41))*vec2(3.7,2.5))
          +vec3(.36,.26,.15)*pool((st-vec2(1.,.12))*vec2(2.7,1.93))
          +vec3(.18,.21,.22)*pool((st-vec2(-.12,.07))*vec2(3.,5.));
        float r=max(length(floorXZ)-42.,0.);
        c*=1.-.61*exp(-r*.23)-.31*exp(-r*.042);
        c+=.009*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5);
        gl_FragColor=sRGBTransferEOTF(vec4(c,1.));
      }`
  }))
  plane.frustumCulled=false
  plane.renderOrder=-1
  return plane
}

function plinth(scene) {
  const marble=new MeshStandardMaterial({color:0xdddbd8,roughness:.42})
  const brass=new MeshStandardMaterial({color:0xe2ac51,roughness:.27,metalness:.55})
  const foot=new MeshStandardMaterial({color:0x81522e,roughness:.47,metalness:.3})
  const yaw={value:new Vector2()}
  marble.onBeforeCompile=shader=>{
    shader.uniforms.turn=yaw
    shader.vertexShader='varying vec3 stone;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nstone=position;')
    shader.fragmentShader=`
      varying vec3 stone;
      uniform vec2 turn;
      float hash(vec2 p){return fract(sin(dot(p,vec2(41.31,27.67)))*4713.56);}
      float noise2d(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=stone.xz*.075+stone.y*.11;
        float cloud=noise2d(p)+.41*noise2d(p*2.9)+.18*noise2d(p*6.8)+.07*noise2d(p*16.);
        diffuseColor.rgb*=(.67+.33*smoothstep(.34,.89,cloud))*(.76+.24*smoothstep(-4.,-.14,stone.y));
        vec2 sole=mat2(turn.x,turn.y,-turn.y,turn.x)*stone.xz;
        vec2 d=(vec2(abs(sole.x),sole.y)-vec2(9.5,3.))/vec2(8.,12.);
        diffuseColor.rgb*=1.-.92*exp(-.52*dot(d,d));
      `)
  }
  function tier(radius,y,depth,bevel,material) {
    const profile=[new Vector2(0,y-depth/2)]
    for(const side of [-1,1]) for(let i=0;i<=6;i++){
      const a=(i/6+(side-1)/2)*Math.PI/2
      profile.push(new Vector2(radius-bevel+bevel*Math.cos(a),y+side*(depth/2-bevel)+bevel*Math.sin(a)))
    }
    profile.push(new Vector2(0,y+depth/2))
    const disc=new Mesh(new LatheGeometry(profile,160),material)
    disc.receiveShadow=true
    scene.add(disc)
  }
  tier(47,-3.3,6.32,1.06,marble)
  tier(46.8,-6.68,1.25,.39,brass)
  tier(46.3,-8.64,3.07,.77,marble)
  tier(43,-10.6,1.2,.3,foot)
  for(const radius of [41.8,42.65]){
    const inlay=new Mesh(new TorusGeometry(radius,.14,8,160),brass)
    inlay.position.y=-.158
    inlay.rotation.x=-Math.PI/2
    scene.add(inlay)
  }
  return yaw.value
}

// A second context keeps the office camera and its rig materials
// intact. Render only on input and retain the last frame for the dialog.
export function studio(canvas,color) {
  let angle=0, frame=0, view=createView(canvas,color,angle)
  if(!view)return null
  function lost(event) {
    event.preventDefault()
    // Release GPU resources before the browser creates a new context.
    view?.dispose()
    view=null
  }
  function restored() {
    view=createView(canvas,color,angle)
  }
  canvas.addEventListener('webglcontextlost',lost)
  canvas.addEventListener('webglcontextrestored',restored)
  return {
    rotate(next) {
      if(!Number.isFinite(next))return
      angle=next
      // Coalesce high-frequency pointer events without losing any motion.
      if(!frame)frame=requestAnimationFrame(()=>{
        frame=0
        view?.draw(angle)
      })
    },
    dispose() {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost',lost)
      canvas.removeEventListener('webglcontextrestored',restored)
      view?.dispose()
      view=null
    }
  }
}

function createView(canvas,color,initialAngle) {
  const scene=new Scene()
  let renderer,model,finish
  function dispose() {
    finish?.dispose()
    if(model){
      scene.remove(model.group)
      model.dispose()
    }
    const resources=new Set()
    scene.traverse(o=>{
      for(const r of [o.geometry,o.material,o.shadow])if(r)resources.add(r)
    })
    for(const r of resources)r.dispose()
    scene.clear()
    if(renderer){
      renderer.dispose()
      // A theme or color change may immediately reuse the mounted canvas.
      if(!canvas.isConnected)renderer.forceContextLoss()
    }
  }
  try {
    const context=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true})
    if(!context)return null
    renderer=new WebGLRenderer({canvas,context,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(800,1000,false)
    finish=lighting(renderer,true)
    renderer.toneMapping=NeutralToneMapping
    renderer.toneMappingExposure=.91
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=VSMShadowMap
    const camera=new PerspectiveCamera(2*Math.atan(18/84.5)*180/Math.PI,.8,260,620)
    camera.position.set(0,166,Math.hypot(405,130))
    camera.lookAt(0,54.5,0)
    scene.add(backdrop(camera),new HemisphereLight(0xf5fbff,0xffe6d9,.87))
    const turn=plinth(scene)
    function light(x,y,z,tint,power) {
      const l=new DirectionalLight(tint,power)
      l.position.set(x,y,z)
      l.target.position.y=68
      scene.add(l,l.target)
      return l
    }
    const key=light(-114,203,138,0xfff3e7,2.48)
    key.castShadow=true
    Object.assign(key.shadow.camera,{left:-94,right:94,top:94,bottom:-94,near:70,far:360})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.mapSize.set(768,768)
    key.shadow.bias=-.0006
    key.shadow.normalBias=.28
    key.shadow.radius=10
    key.shadow.intensity=.68
    key.shadow.blurSamples=13
    light(156,118,76,0xbdddfc,.85)
    light(54,174,-90,0xffdfba,1.9)
    light(-131,122,-42,0xbedfff,.63)
    model=robot(true)
    scene.add(model.group)
    model.group.traverse(o=>{
      if(o.isMesh && !o.material.transparent)o.castShadow=o.receiveShadow=true
    })
    function draw(angle) {
      const yaw=angle-.30
      turn.set(Math.cos(yaw),Math.sin(yaw))
      model.update({color,angle:yaw,reduced:true,portrait:true},1.12)
      finish.draw(scene,camera)
    }
    draw(initialAngle)
    return {draw,dispose}
  } catch {
    dispose()
    return null
  }
}
