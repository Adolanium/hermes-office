import assert from 'node:assert/strict'
import test from 'node:test'
import library from '../src/office-meshes.js'
import { officeModel } from '../src/models.js'

// Exercise the shipped decoder without a WebGL context or preview dependencies.
class BufferGeometry {
  attributes = {}
  setAttribute(key, attribute) { this.attributes[key] = attribute }
  setIndex(index) { this.index = index }
  computeVertexNormals() {}
}
class BufferAttribute {
  constructor(array, size) { this.array = array; this.count = array.length / size }
}
const model = name => officeModel({BufferGeometry, BufferAttribute}, name)

test('baked parts decode into complete indexed triangles at finite coordinates', () => {
  for (const name of Object.keys(library)) {
    const { index, attributes: {position, uv, color} } = model(name)
    assert.ok(index.length > 0 && index.length % 3 === 0, name)
    assert.ok(index.every(i => Number.isInteger(i) && i >= 0 && i < position.count), name)
    for (const attr of [position, uv, color]) {
      assert.equal(attr.count, position.count, name)
      assert.ok(attr.array.every(Number.isFinite), name)
    }
  }
})

test('worktop and accessory contact planes agree in office units', () => {
  const bounds = (name, y) => {
    const values = model(name).attributes.position.array.filter((_,i)=>i%3===1)
    return [Math.min(...values)+y, Math.max(...values)+y]
  }
  const [bottom, surface] = bounds('deskTop',54)
  assert.ok(bounds('oakLeg',0)[1]>=bottom)
  assert.equal(surface,59)
  assert.equal(bounds('keyboard',61)[0],surface)
  for (const name of ['coffeeCup','organizer','deskLight','stoneware']) {
    assert.ok(Math.abs(bounds(name,surface)[0]-surface)<.05,name)
  }
})

test('Cycles desk shadow fades at tile edges and contacts all four feet', async () => {
  const {width,height,mask}=await import('../src/desk-light.js')
  const pixels=Buffer.from(mask,'base64')
  assert.equal(pixels.length,width*height)
  for(let i=0;i<pixels.length;i++) {
    if(i<width || i>=pixels.length-width || i%width===0 || i%width===width-1)
      assert.equal(pixels[i],0)
  }
  // EXR scanlines and WebGL data textures both begin at the bottom.
  for(const x of [-46,46]) for(const z of [-67,67]) {
    const u=Math.floor(width*(.5+x/256)), v=Math.floor(height*(.5-z/288))
    assert.ok(pixels[v*width+u]>180, 'missing contact at '+[x,z])
  }
})
