import type { Kind, Part } from '../core/geometry.ts'
import type { Vec } from '../core/model.ts'
import { fastenerFaces, horizontalSlotOutline, previewCorners } from './previewLayout.ts'

export const paint: Record<Kind,string[]> = {
  device: ['#52657a','#394a5d','#62758b'],
  printed: ['#58d3be','#258e83','#74ead3'],
  metal: ['#b8c2cc','#798b9d','#d2dae4'],
  rf: ['#ffb45c','#ab661b','#ffce89'],
}

type Cutout = {x:number; z:number; diameter:number; travel:number}
type Surface = {points:Vec[]; color:string; openings?:Cutout[]}
const boxFaces = [[0,1,3,2],[2,3,7,6],[0,1,5,4],[0,2,6,4],[1,3,7,5],[4,5,7,6]]

function partSurfaces(part: Part, exploded: boolean, hasRightReceiver: boolean): Surface[] {
  if (part.fastener) return fastenerFaces(part,exploded,hasRightReceiver)
  const size: Vec = part.module==='rf_ear' ? [part.size[0],Number(part.args[2]),part.size[2]] : part.size
  const corners = previewCorners({...part,size},exploded,hasRightReceiver)
  const [x,y,z] = corners[0]
  const sign = part.sign ?? 1
  const colors = paint[part.kind]
  const cutouts = (part.faceHoles ?? []).map(hole=>({...hole,x:x+sign*hole.x,z:z+hole.z}))
  const surfaces: Surface[] = boxFaces.map((face,index)=>({
    points:face.map(i=>corners[i]), color:colors[index===5 ? 2 : index===2 ? 0 : 1],
    openings:index===2 ? cutouts.map(hole=>({...hole,diameter:hole.seat?.diameter ?? hole.diameter}))
      : index===1 ? cutouts : undefined,
  }))
  // The front and rear faces are perforated. The material still has interior
  // bore walls and, where configured, a tapered seat or a counterbore shoulder.
  for (const hole of cutouts) {
    const ring = (depth:number, diameter=hole.diameter): Vec[] => horizontalSlotOutline(diameter,hole.travel)
      .map(([u,v])=>[hole.x+u,y+depth,hole.z+v])
    const rings = [ring(0,hole.seat?.diameter)]
    if (hole.seat) {
      if (!hole.seat.tapered) rings.push(ring(hole.seat.depth,hole.seat.diameter))
      rings.push(ring(hole.seat.depth))
    }
    rings.push(ring(hole.depth))
    for (let k=1;k<rings.length;k++) {
      const start=rings[k-1], end=rings[k]
      for (let i=0;i<start.length;i++) {
        const j=(i+1)%start.length
        const color = end[i][0]+end[j][0] > 2*hole.x ? colors[1] : colors[0]
        surfaces.push({points:[start[i],start[j],end[j],end[i]],color})
      }
    }
  }
  return surfaces
}

// Orthographic projection preserves straight edges and affine depth across each triangle.
function camera(points: Vec[], angle: number, width: number, height: number) {
  const a = angle*Math.PI/180, co=Math.cos(a), si=Math.sin(a)
  const tilt = 27*Math.PI/180, st=Math.sin(tilt), ct=Math.cos(tilt)
  const rotate = ([x,y,z]: Vec): Vec => [x*co-y*si,-(x*si+y*co)*st-z*ct,(x*si+y*co)*ct-z*st]
  const projected = points.map(rotate)
  const left = Math.min(0,...projected.map(p=>p[0])), right = Math.max(0,...projected.map(p=>p[0]))
  const top = Math.min(0,...projected.map(p=>p[1])), bottom = Math.max(0,...projected.map(p=>p[1]))
  const scale = 0.9*Math.min(width/Math.max(1,right-left),height/Math.max(1,bottom-top))
  return (point:Vec): Vec => {
    const [x,y,z] = rotate(point)
    return [(x-(left+right)/2)*scale+width/2,(y-(top+bottom)/2)*scale+height/2,z]
  }
}

function insideOpening(worldX: number, worldZ: number, cutouts: Cutout[]) {
  return cutouts.some(({x,z,travel,diameter}) => {
    const dx = Math.max(0,Math.abs(worldX-x)-travel/2)
    const dz = worldZ-z
    return dx*dx+dz*dz < diameter*diameter/4
  })
}

export function renderPreview(parts: Part[], angle: number, exploded: boolean, active: string,
  width: number, height: number, pixels: Uint8ClampedArray) {
  const right = parts.some(part=>part.id==='receiver-right')
  const scene = parts.map(part=>partSurfaces(part,exploded,right))
  const corners = parts.flatMap(part=>previewCorners(part,exploded,right))
  const project = camera(corners,angle,width,height)
  const depths = new Float32Array(width*height).fill(Infinity)
  const owners = new Uint16Array(width*height)

  for (const [partIndex,surfaces] of scene.entries()) for (const surface of surfaces) {
    const {points,openings} = surface
    const screen = points.map(project)
    const rgb = [1,3,5].map(start=>parseInt(surface.color.slice(start,start+2),16))
    const color = !active || parts[partIndex].id===active ? rgb
      : rgb.map((channel,i)=>Math.round(channel*0.36+[17,28,38][i]*0.64))
    for (let i=1;i+1<screen.length;i++) {
      const [ax,ay,az] = screen[0], [bx,by,bz] = screen[i], [cx,cy,cz] = screen[i+1]
      const determinant = (bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
      if (Math.abs(determinant)<1e-6) continue
      const x0 = Math.max(0,Math.ceil(Math.min(ax,bx,cx)-0.5))
      const x1 = Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-0.5))
      const y0 = Math.max(0,Math.ceil(Math.min(ay,by,cy)-0.5))
      const y1 = Math.min(height-1,Math.floor(Math.max(ay,by,cy)-0.5))
      const stepU = (cy-ay)/determinant
      const stepV = (ay-by)/determinant
      const [wx,,wz] = points[0]
      const [ux,,uz] = points[i]
      const [vx,,vz] = points[i+1]
      for (let y=y0;y<=y1;y++) {
        let u = (x0+0.5-ax)*stepU-(cx-ax)*(y+0.5-ay)/determinant
        let v = (x0+0.5-ax)*stepV+(bx-ax)*(y+0.5-ay)/determinant
        for (let x=x0;x<=x1;x++,u+=stepU,v+=stepV) {
          if (u < -1e-7 || v < -1e-7 || u+v > 1+1e-7) continue
          const pixel = y*width+x
          const depth = az+(bz-az)*u+(cz-az)*v
          if (depth >= depths[pixel]-1e-5) continue
          if (openings?.length && insideOpening(wx+(ux-wx)*u+(vx-wx)*v,wz+(uz-wz)*u+(vz-wz)*v,openings)) continue
          depths[pixel] = depth
          owners[pixel] = partIndex+1
          const rgba = pixel*4
          pixels[rgba] = color[0]
          pixels[rgba+1] = color[1]
          pixels[rgba+2] = color[2]
          pixels[rgba+3] = 255
        }
      }
    }
  }
  return {owners,project}
}
