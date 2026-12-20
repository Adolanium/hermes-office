// Orthographic depth is linear. Compare nearby surfaces in room units so
// contact shading has the same radius at different panel sizes and DPRs.
import {DepthTexture, WebGLRenderTarget, Mesh, PlaneGeometry, ShaderMaterial, Vector2, SRGBColorSpace} from './three.js'

// A large softbox reflected in painted surfaces. Work in camera space so
// the source stays above the cutaway as the user pans through desk rows.
// Diffuse wrap lights the shadow terminator. The wider lobe belongs to
// textiles, while the narrow lobe catches the rolled edges of hard surfaces.
export function softbox(material, textile=false) {
  material.customProgramCacheKey=()=>textile ? 'woven' : 'paint'
  material.onBeforeCompile = shader => {
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      float sky = max(0., dot(normal,normalize(vec3(-.52,.72,.62))));
      float sheen = max(0., dot(normal,normalize(vec3(-.35,.64,.78))));
      float edge = pow(1.-clamp(normal.z,0.,1.),3.);
      float level = min(1.,dot(outgoingLight,vec3(.6,1.1,.3))+.12);
      vec3 lightTint = vec3(1.,.94,.86);
      // Keep shadowed sides cool and pick up warm floor bounce below
      // the horizon. The two lobes separate forms even at desk scale.
      float bounce = max(0.,-normal.y);
      outgoingLight *= .82 + .22*sky;
      outgoingLight += level * (vec3(.075,.063,.052)*bounce
        + vec3(.041,.051,.064)*pow(max(0.,dot(normal,normalize(vec3(.86,.53,.19)))),5.));
      outgoingLight += lightTint * level * (
        ${textile ? '.2*pow(sheen,6.) + .21*edge' : '.103*pow(sheen,12.) + .125*edge'}
        + .024*sky);
      // Compress bright surfaces before the 8-bit scene buffer clips them.
      // Preserve saturated object colours by scaling RGB together.
      if (isOrthographic) {
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        float high=max(peak-.41,0.);
        outgoingLight *= (.41+high/(1.+1.5*high))/max(peak,.41);
      }
      #include <opaque_fragment>`)
  }
  return material
}

// Blend the three local projections across rounded cushions. A planar UV
// alone stretches a single row of fibres down the front of the armrest.
export function wovenSurface(material) {
  const apply=softbox(material,true).onBeforeCompile
  material.customProgramCacheKey=()=> 'upholstery'
  material.onBeforeCompile=shader=>{
    const inputs='varying vec3 weavePos, weaveWeight;\n'
    shader.vertexShader=inputs+shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      weavePos=position/119.;
      weaveWeight=normal*normal;`)
    shader.fragmentShader=inputs+shader.fragmentShader.replace(
      '#include <map_fragment>', `
      vec3 fibre=texture2D(map,weavePos.yz).rgb*weaveWeight.x
                +texture2D(map,weavePos.xz).rgb*weaveWeight.y
                +texture2D(map,weavePos.xy).rgb*weaveWeight.z;
      diffuseColor.rgb*=fibre;`)
    apply(shader)
  }
  return material
}

// A lamp follows the desk in local space. Evaluate its irradiance on the
// lacquer before the softbox rolloff, without adding a light per worker.
export function lampSurface(material) {
  const apply=material.onBeforeCompile
  material.customProgramCacheKey=()=> 'lampSurface'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 board;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nboard=position;')
    shader.fragmentShader='varying vec3 board;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      vec3 toLamp=vec3(-41.,44.,-56.)-board;
      float light=pow(1521./dot(toLamp,toLamp),1.28);
      outgoingLight+=vec3(1.,.59,.23)*diffuseColor.rgb*light*1.24*smoothstep(1.,5.,board.y);
      #include <opaque_fragment>`)
    apply(shader)
  }
  return material
}

// Reflected ceiling light catches the upper edge of the glass, while
// floor bounce tints its lower edge. Use the pane's own UVs during reflow.
export function glazing(material) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 pane;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npane=uv;')
    shader.fragmentShader='varying vec2 pane;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      float band=smoothstep(.48,1.,pane.y);
      float strip=1.-smoothstep(.05,.33,abs(pane.x-.35*pane.y-.22));
      outgoingLight=mix(outgoingLight*vec3(.42,.46,.49),vec3(.56,.7,.74),.53*band+.11*strip);
      diffuseColor.a+=.09*band;
      #include <opaque_fragment>`)
  }
  return material
}

export function lighting(renderer,portrait=false) {
  const target = new WebGLRenderTarget(1,1,{
    samples:Math.min(renderer.capabilities.maxSamples,4),
    depthTexture:new DepthTexture(1,1), colorSpace:SRGBColorSpace
  })
  const uniforms = {
    picture:{value:target.texture}, depthMap:{value:target.depthTexture},
    pixel:{value:new Vector2()}, extent:{value:new Vector2()},
    near:{value:0}, range:{value:0}, taper:{value:new Vector2()}
  }
  const material = new ShaderMaterial({
    depthTest:false, depthWrite:false, uniforms,
    defines:portrait ? {PORTRAIT:1} : {},
    vertexShader:`
      varying vec2 screen;
      void main() {
        screen = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D picture, depthMap;
      uniform vec2 pixel, extent, taper;
      uniform float range, near;
      varying vec2 screen;
      float heightAt(vec2 p) {
        float depth=texture2D(depthMap,p).r;
        #ifdef PORTRAIT
          // Recover linear camera depth, measured in tenths of a model unit.
          return -10.*near*(near+range)/(near+(1.-depth)*range);
        #else
          return -depth*range;
        #endif
      }
      float slope(vec2 p, vec2 offset, float h) {
        float a = heightAt(p+offset)-h;
        float b = h-heightAt(p-offset);
        return abs(a)<abs(b) ? a : b;
      }
      void main() {
        vec2 p = screen;
        p.x = .5 + (screen.x-.5)/(taper.x + (1.-screen.y)*taper.y);
        if (p.x<0. || p.x>1.) discard;
        vec4 color = texture2D(picture,p);
        if (color.a==0.) discard;
        float h = heightAt(p);
        #ifdef PORTRAIT
          if (h <= -10.*(near+range)) {
            gl_FragColor = color;
            #include <colorspace_fragment>
            return;
          }
          vec2 span = extent*(-h);
        #else
          if (h <= -range) discard;
          vec2 span = extent;
        #endif
        vec2 stepSize = pixel*span;
        vec2 gradient = vec2(slope(p,vec2(pixel.x,0.),h),slope(p,vec2(0.,pixel.y),h))/stepSize;
        vec3 normal = normalize(vec3(-gradient,1.));
        float occlusion = 0.;
        // Decorrelate the spiral between adjacent pixels to avoid repeated
        // silhouettes on large flat surfaces beside the furniture.
        float spin = 6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        vec2 dir = vec2(cos(spin),sin(spin));
        for (int i=0;i<28;i++) {
          float f = (float(i)+.5)/28.;
          vec2 delta = dir*(1.2+34.*f*f);
          vec2 q = p+delta/span;
          vec3 v = vec3((floor(q/pixel)+.5-p/pixel)*stepSize,heightAt(q)-h);
          float dist = max(.1,length(v));
          occlusion += max(0.,dot(normal,v)/dist-.08)*(1.-smoothstep(9.,61.,dist));
          dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        // Soften the ambient shadow boundary without blurring silhouettes.
        #ifdef PORTRAIT
          color.rgb *= 1.-min(.38,occlusion*.059);
        #else
          color.rgb *= 1.-min(.61,occlusion*.092);
          float luma = dot(color.rgb,vec3(.2126,.7152,.0722));
          color.rgb = mix(color.rgb,vec3(luma),.065);
          color.rgb += vec3(.017,.013,.009)*smoothstep(.05,.72,luma);
          // Retain a little warm bounce in the darkest materials.
          color.rgb = color.rgb*.957 + vec3(.013,.011,.010)*color.a;
        #endif
        gl_FragColor = color;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const quad = new Mesh(new PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  return {
    draw(scene,camera,layout) {
      const size=renderer.getDrawingBufferSize(uniforms.pixel.value)
      target.setSize(size.x,size.y)
      size.set(1/size.x,1/size.y)
      if(portrait) {
        const projection=camera.projectionMatrix.elements
        uniforms.extent.value.set(2/projection[0],2/projection[5])
        uniforms.near.value=camera.near
      } else uniforms.extent.value.set(camera.right,-camera.bottom)
      uniforms.range.value=camera.far-camera.near
      const taper=portrait ? 0 : layout.taper
      uniforms.taper.value.set(1-taper*.65,taper)
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(quad,camera)
    },
    dispose() {
      target.dispose()
      material.dispose()
      quad.geometry.dispose()
    }
  }
}
