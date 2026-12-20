// The standalone distribution embeds this WebP as a data URI. Each swatch
// uses an inset crop to prevent neighbouring colours bleeding into mipmaps.
import {width,height,mask} from './desk-light.js'
import atlas from './office-materials.webp'
import { CanvasTexture, MirroredRepeatWrapping, SRGBColorSpace } from 'three'

const swatches = new Map()
function surface(id, tile, tint, contrast, repeatX, repeatY) {
  let entry = swatches.get(id)
  if (!entry) {
    const canvas = document.createElement('canvas')
    const side = 384
    canvas.width = canvas.height = side
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, side, side)
    entry = {canvas, waiting:new Set()}
    swatches.set(id, entry)
    decode().then(image => {
      if (image) {
        ctx.save()
        ctx.globalAlpha = contrast
        ctx.drawImage(image, tile%2*side+4, Math.floor(tile/2)*side+4,
          side-8, side-8, 0, 0, side, side)
        ctx.restore()
      }
      if (id === 'planks') {
        for (let y=0; y<side; y+=12) {
          ctx.fillStyle = 'rgba(106, 56, 27, .09)'
          ctx.fillRect(0, y, side, .8)
          ctx.fillStyle = 'rgba(255, 239, 205, .17)'
          ctx.fillRect(0, y+1, side, .6)
        }
      }
      // A route switch can dispose the scene before decoding finishes.
      for (const texture of entry.waiting) texture.needsUpdate = true
      entry.waiting = null
    })
  }
  const map = new CanvasTexture(entry.canvas)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = MirroredRepeatWrapping
  map.repeat.set(repeatX, repeatY)
  if (entry.waiting) {
    entry.waiting.add(map)
    map.addEventListener('dispose', () => entry.waiting?.delete(map))
  }
  return map
}

let source
function decode() {
  return source ??= new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null) // solid colours if host policy blocks data images
    image.src = atlas
  })
}

export const upholstery = () => surface('upholstery', 3, '#fffdf9', .31, 1, 1)
export const knit = () => surface('knit', 2, '#ffffff', .28, 1.25, 1.25)
export const floorMap = (w, d) => surface('planks', 0, '#ceb6a5', .17, w/581, d/640)
export const deskMap = () => surface('oak', 0, '#ede2d4', .23, .86, .68)
export const carpetMap = (w, d) => surface('carpet', 1, '#a4b0b1', .12, w/158, d/158)
export const loungeMap = () => surface('boucle', 3, '#ead4c5', .31, 239/138, 347/138)

// The rug receives a Cycles light-loss field at each desk's local origin.
// Keep movable seats and props in the live shadow map.
export function deskShadow(T,dark) {
  const alpha=atob(mask)
  const pixels=new Uint8Array(width*height*4).fill(255)
  for(let i=0;i<alpha.length;i++) pixels[i*4+3]=alpha.charCodeAt(i)
  const map=new T.DataTexture(pixels,width,height)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return new T.MeshBasicMaterial({
    map,color:0x211d21,transparent:true,depthWrite:false,opacity:dark ? .53 : .69
  })
}
