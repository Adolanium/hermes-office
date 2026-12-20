import assert from 'node:assert/strict'
import test from 'node:test'
import { layoutFor } from '../src/layout.mjs'

const sizes = [[420, 540, 1], [450, 610, 6], [900, 700, 12], [1600, 795, 6], [1440, 810, 30]]
const close = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-7, value + ' ≠ ' + expected)

test('desk floor and head positions invert after panel offsets, scrolling and reflow', () => {
  for (const [w,h,count] of sizes) {
    const l = layoutFor(w,h,count)
    assert.equal(l.desks.length, count)
    assert.equal(new Set(l.desks.map(({ x, z }) => x + ',' + z)).size, count)
    for (const { x, z } of l.desks) {
      for (const y of [0, 28, 91, 125]) {
        const point = l.project(x,z,y)
        assert.ok(point.x > 0 && point.x < l.sw && point.y > 0 && point.y < l.sh)
        const left = 253 - Math.max(0, l.sw - w), top = 88 - Math.max(0, l.sh - h)
        const client = { x: point.x + left, y: point.y + top }
        const actual = l.invert(client.x - left, client.y - top, y)
        close(actual.x, x)
        close(actual.z, z)
      }
    }
  }
})

test('existing arrangements round-trip through every room size without mutating storage', () => {
  for (const saved of [{ x:17, y:79 }, { x:83, y:78 }, { x:6, y:48 }, { x:94, y:88 }]) {
    Object.freeze(saved)
    for (const [w,h,count] of sizes) {
      const l = layoutFor(w,h,count)
      const { x,z } = l.prop('coffee', saved)
      const point = l.project(x,z,28)
      const result = l.placement(point.x, point.y)
      close(result.x, saved.x)
      close(result.y, saved.y)
      assert.equal(result.visible,true)
    }
  }
})

test('out-of-room furniture drags clamp to existing save bounds', () => {
  const l = layoutFor(1600,795,6)
  assert.deepEqual(l.placement(-1e4,-1e4), { x:6, y:48, visible:true })
  assert.deepEqual(l.placement(1e4,1e4), { x:94, y:88, visible:true })
})

import { aisle, seatAt, floorSeat } from '../src/layout.mjs'

test('legacy and normalized seats remain stable after a reflow and reload', () => {
  const wide=layoutFor(1600,828,6), narrow=layoutFor(450,670,6)
  const legacy=Object.freeze({x:550,y:322})
  const encoded=floorSeat(wide,seatAt(wide,legacy))
  const moved=seatAt(narrow,encoded)
  const restored=seatAt(wide,floorSeat(narrow,moved))
  close(restored.x,legacy.x)
  close(restored.y,legacy.y)
  assert.equal(seatAt(wide,{x:NaN,y:1}),null)
  const clamped=seatAt(narrow,{x:9900,y:9100})
  assert.ok(clamped.x<narrow.sw && clamped.y<narrow.sh)
})

test('bar aisle clears both rows of desks and preserves endpoints',()=>{
  const l=layoutFor(1600,828,6)
  for(const desk of l.desks) {
    const point=(x,z)=>{const p=l.project(x,z,91);return {x:p.x-21,y:p.y-21}}
    const a=point(desk.x,desk.z), b=point(l.width-173,430)
    const path=aisle(l,a,b)
    close(path.points[0].x,a.x)
    close(path.points.at(-1).y,b.y)
    const lane=l.invert(path.points[1].x+21,path.points[1].y+21,91)
    assert.ok(l.desks.every(d=>Math.abs(lane.z-d.z)>115))
  }
})

test('the cutaway narrows toward the back only when the whole floor fits', () => {
  const room = layoutFor(1600,828,6)
  const back = room.project(0,0,200)
  const front = room.project(0,room.depth)
  assert.ok(back.x-front.x > 55 && back.x-front.x < 85)
  for (const [z,height] of [[0,200],[room.depth,0]]) {
    const left = room.project(0,z,height)
    const right = room.project(room.width,z,height)
    close(left.x+right.x,room.sw)
    close(room.invert(left.x,left.y,height).x,0)
  }
  const scrolling = layoutFor(450,620,12)
  close(scrolling.project(0,0).x,scrolling.project(0,scrolling.depth).x)
})

test('desks line up across rows and the cat clears the last row of legs', () => {
  for (const [w,h,count] of sizes) {
    const l=layoutFor(w,h,count)
    const cat=l.prop('cat')
    l.desks.forEach(({x,z},i)=>{
      close(x,l.desks[i%l.cols].x)
      close(z,l.desks[i-i%l.cols].z)
      if (Math.abs(z+28-cat.z)<110)
        assert.ok(cat.x+42<x+28 || cat.x-42>x+140)
    })
  }
})
