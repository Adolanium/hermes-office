import library from './office-meshes.js'

// The bake uses right-handed, Y-up floor coordinates. Keep one mesh per
// design within the room so repeated chairs and fittings can be instanced.
export function officeModel(T,name) {
  const bytes=Uint8Array.from(atob(library[name]),c=>c.charCodeAt(0))
  const data=new DataView(bytes.buffer)
  const count=data.getUint16(0,true)
  const lo=[2,6,10].map(i=>data.getFloat32(i,true))
  const extent=[14,18,22].map(i=>data.getFloat32(i,true))
  const points=new Float32Array(count*3),uv=new Float32Array(count*2)
  const colors=new Float32Array(count*3)
  let offset=26
  for(let i=0;i<count;i++) {
    for(let k=0;k<3;k++) {
      const t=data.getUint16(offset,true)/65535
      offset+=2
      points[3*i+k]=lo[k]+extent[k]*t
      if(k===1) colors.fill(.83+.17*t,3*i,3*i+3)
      else uv[i*2+k/2]=t
    }
  }
  function read() {
    let n=0,shift=0,byte
    do {
      byte=bytes[offset++]
      n|=(byte&127)<<shift
      shift+=7
    } while(byte&128)
    return n
  }
  const indices=[]
  let index=0
  while(offset<bytes.length) {
    const size=read()
    let first,last
    for(let j=0;j<size;j++) {
      const n=read()
      index+=(n>>>1)^-(n&1)
      if(!j) first=index
      if(j>=2) indices.push(first,last,index)
      last=index
    }
  }
  const geo=new T.BufferGeometry()
  geo.name=name
  geo.setIndex(indices)
  geo.setAttribute('position',new T.BufferAttribute(points,3))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}
