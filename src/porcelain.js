// Analytic reflections of the portrait lights. No environment map, screen
// texture or additional render passes are needed in the moving office.
import {MeshStandardMaterial} from 'three'

const highlights = `
  vec3 V = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
  vec3 R = reflect(-V,normal);
  float edge = pow(1.-max(0.,dot(V,normal)),3.);
  float key = max(0.,dot(R,normalize(vec3(-.64,.69,.62))));
  float strip = max(0.,dot(R,normalize(vec3(.77,.44,-.48))));
  float rim = max(0.,dot(R,normalize(vec3(-.79,.25,-.57))));
  float fill = max(0.,dot(R,normalize(vec3(.88,-.08,.57))));
`

const finishes = {
  gold: `
    // Broad warm studio cards separated by dark bands of reflected room.
    float horizon = smoothstep(-.34,.18,R.y);
    float floorLight = smoothstep(.55,.95,-R.y);
    vec3 metal = diffuseColor.rgb * (.039 + .25*horizon + .121*floorLight
      + .42*pow(key,6.) + .19*pow(fill,8.));
    metal += vec3(1.,.82,.53) * (1.64*pow(key,35.) + 1.55*pow(strip,21.) + .8*pow(rim,23.));
    metal += vec3(.55,.68,.81) * (.35*pow(fill,28.) + .25*edge);
    outgoingLight = .265*outgoingLight + metal;
  `,
  face: `
    vec3 local = sculpt;
    float blush = 1.-smoothstep(.0,.207,length(vec3(abs(local.x)-.296,local.y+.145,local.z-.39)));
    float brim = smoothstep(-.09,.25,local.y);
    float under = smoothstep(.22,.51,-local.y);
    outgoingLight *= mix(vec3(1.),vec3(1.015,.785,.762),blush);
    outgoingLight *= 1.-.36*brim-.12*under;
    outgoingLight += vec3(.08,.045,.032)*max(0.,-normal.y)
      + vec3(.25,.182,.124)*edge + vec3(.054,.047,.04)*pow(key,7.);
  `,
  porcelain: `
    outgoingLight += vec3(.21,.15,.115)*edge + vec3(.057,.032,.022)*max(0.,-normal.y);
  `,
  glaze: `
    outgoingLight = .62*outgoingLight + vec3(.008,.004,.003)
      + vec3(.26,.2,.14)*pow(key,28.) + vec3(.29,.38,.45)*pow(fill,49.)
      + vec3(.21,.16,.124)*pow(strip,16.) + .12*edge;
  `,
  feather: `
    float u = abs(sculpt.x), t = sculpt.y;
    float shaft = 1.-smoothstep(.005,.032,u);
    float line = t-.69*u;
    float vane = pow(.5+.5*cos(69.*line),7.)*(1.-smoothstep(.012,.065,fwidth(line)));
    outgoingLight *= .58+.47*smoothstep(0.,.78,t)+.15*shaft-.105*vane;
    outgoingLight += vec3(.22,.211,.18)*edge;
  `,
  curls: `
    outgoingLight *= .83+.16*max(0.,normal.y);
    outgoingLight += .085*pow(key,12.)+.067*pow(strip,14.)+.052*edge;
  `
}

export function finish(name,roughness,metalness=0) {
  const material=new MeshStandardMaterial({roughness,metalness})
  material.customProgramCacheKey=()=>name
  material.onBeforeCompile=shader=>{
    if(name==='face'||name==='feather') {
      shader.vertexShader='varying vec3 sculpt;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nsculpt=position;')
      shader.fragmentShader='varying vec3 sculpt;\n'+shader.fragmentShader
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      highlights+finishes[name]+'\n#include <opaque_fragment>')
  }
  return material
}
