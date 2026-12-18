import type { Kind, Part } from '../core/geometry.ts'
import type { Vec } from '../core/model.ts'
import { explodedOffset, fastenerFaces, horizontalSlotOutline, previewCorners } from './previewLayout.ts'

export const paint: Record<Kind,string[]> = {
  device: ['#52657a','#394a5d','#62758b'],
  printed: ['#58d3be','#258e83','#74ead3'],
  metal: ['#b8c2cc','#798b9d','#d2dae4'],
  rf: ['#ffb45c','#ab661b','#ffce89'],
}

type Cutout = {x:number; z:number; diameter:number; travel:number; flat?:number; doubleFlat?:boolean; sign?:1|-1}
type Surface = {points:Vec[]; color:string; openings?:Cutout[]; sideOpenings?:boolean}
const boxFaces = [[0,1,3,2],[2,3,7,6],[0,1,5,4],[0,2,6,4],[1,3,7,5],[4,5,7,6]]

function sheetSurfaces(part: Part, exploded: boolean, hasRightReceiver: boolean): Surface[] {
  const [w,h,t,r,leg] = part.args.slice(0,5).map(Number)
  const tangent = r+t
  const [dx,dy,dz] = exploded ? explodedOffset(part,hasRightReceiver) : [0,0,0]
  const [x,y,z] = part.origin
  const sign = part.sign ?? 1
  const world = ([u,v,k]:Vec):Vec => [x+dx+sign*u,y+dy+v,z+dz+k]
  const base: Part = {...part,module:'box',sign:1,origin:[0,0,0] as Vec}
  const front = partSurfaces({...base,origin:world([tangent,0,0]),sign,size:[w-tangent,t,h],
    faceHoles:part.faceHoles?.map(hole=>({...hole,x:hole.x-tangent}))},false,false)
  const holes = part.args[12] as number[][]
  const side = partSurfaces({...base,size:[leg-tangent,t,h],faceHoles:holes.map(([y,z,diameter,head,depth])=>
    ({x:y-tangent,z,diameter,depth:t,travel:0,
      ...(depth>0 && depth<t ? {seat:{diameter:head,depth,tapered:true}} : {})}))},false,false).map(surface=>({
      ...surface,points:surface.points.map(([u,v,k])=>world([t-v,u+tangent,k])),
      openings:surface.openings?.map(hole=>({...hole,x:y+dy+tangent+hole.x,z:z+dz+hole.z})),sideOpenings:true,
    }))
  const bend: Surface[] = []
  for (let i=0;i<12;i++) {
    const ring = (index:number, radius:number, height:number) => {
      const angle = index*Math.PI/24
      return world([tangent-radius*Math.cos(angle),tangent-radius*Math.sin(angle),height])
    }
    for (const radius of [r,tangent]) bend.push({color:paint.metal[1],
      points:[ring(i,radius,0),ring(i+1,radius,0),ring(i+1,radius,h),ring(i,radius,h)]})
    for (const height of [0,h]) bend.push({color:paint.metal[2],
      points:[ring(i,r,height),ring(i+1,r,height),ring(i+1,tangent,height),ring(i,tangent,height)]})
  }
  // Omit the straight-leg end caps at the bend tangency planes.
  return [...front.filter((_,i)=>i!==3),...side.filter((_,i)=>i!==3),...bend]
}

function cutoutOutline(diameter:number, travel:number, flat=0, doubleFlat=false): [number,number][] {
  let outline = horizontalSlotOutline(diameter,travel)
  if (!flat) return outline
  // Clip the circular outline at each specified anti-rotation flat.
  for (const sign of doubleFlat ? [1,-1] : [1]) {
    outline = outline.flatMap((point,i): [number,number][]=>{
      const next = outline[(i+1)%outline.length]
      const inside = sign*point[0]<=flat
      if (inside === (sign*next[0]<=flat)) return inside ? [point] : []
      const x = flat*sign
      const z = point[1]+(next[1]-point[1])*(x-point[0])/(next[0]-point[0])
      return inside ? [point,[x,z]] : [[x,z]]
    })
  }
  return outline
}

function bulkheadSurfaces(part: Part, exploded: boolean, hasRightReceiver: boolean): Surface[] {
  const [body,opening,flat,panel,before,after,handedness] = part.args.slice(0,7).map(Number)
  const [dx,dy,dz] = exploded ? explodedOffset(part,hasRightReceiver) : [0,0,0]
  const [x,y,z] = part.origin
  const colors = paint.metal
  const cylinder = (start:number,depth:number,outline:[number,number][],sign=1): Surface[] => {
    const ring = (offset:number): Vec[] => outline.map(([u,v])=>[x+dx+sign*u,y+dy+offset,z+dz+v])
    const a=ring(start), b=ring(start+depth)
    return [
      ...a.map((point,i)=>({
        points:[point,a[(i+1)%a.length],b[(i+1)%a.length],b[i]],
        color:colors[point[0]>=x+dx ? 0 : 1],
      })),
      {points:a,color:colors[2]}, {points:b,color:colors[2]},
    ]
  }
  const barrel = cutoutOutline(body,0)
  const shank = cutoutOutline(opening-0.15,0,Math.max(0,flat-0.075),Boolean(part.args[7]))
  return [...cylinder(0,before,barrel),...cylinder(before,panel,shank,handedness),
    ...cylinder(before+panel,after,barrel)]
}

function partSurfaces(part: Part, exploded: boolean, hasRightReceiver: boolean): Surface[] {
  if (part.module==='rf_bulkhead') return bulkheadSurfaces(part,exploded,hasRightReceiver)
  if (part.module==='rf_sheet_ear') return sheetSurfaces(part,exploded,hasRightReceiver)
  if (part.fastener) return fastenerFaces(part,exploded,hasRightReceiver)
  const size: Vec = part.module==='rf_ear' ? [part.size[0],Number(part.args[2]),part.size[2]] : part.size
  const corners = previewCorners({...part,size},exploded,hasRightReceiver)
  const [x,y,z] = corners[0]
  const sign = part.sign ?? 1
  const colors = paint[part.kind]
  const cutouts = (part.faceHoles ?? []).map(hole=>({...hole,x:x+sign*hole.x,z:z+hole.z,sign}))
  const surfaces: Surface[] = boxFaces.map((face,index)=>({
    points:face.map(i=>corners[i]), color:colors[index===5 ? 2 : index===2 ? 0 : 1],
    openings:index===2 ? cutouts.map(hole=>({...hole,diameter:hole.seat?.diameter ?? hole.diameter}))
      : index===1 ? cutouts : undefined,
  }))
  // The front and rear faces are perforated. The material still has interior
  // bore walls and, where configured, a tapered seat or a counterbore shoulder.
  for (const hole of cutouts) {
    const ring = (depth:number, diameter=hole.diameter): Vec[] => cutoutOutline(diameter,hole.travel,hole.flat,hole.doubleFlat)
      .map(([u,v])=>[hole.x+sign*u,y+depth,hole.z+v])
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
  return cutouts.some(({x,z,travel,diameter,flat,doubleFlat,sign=1}) => {
    const localX = sign*(worldX-x)
    if (flat && (doubleFlat ? Math.abs(localX) : localX)>flat) return false
    const dx = Math.max(0,Math.abs(localX)-travel/2)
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
      const openingAxis = surface.sideOpenings ? 1 : 0
      const wx = points[0][openingAxis], ux = points[i][openingAxis], vx = points[i+1][openingAxis]
      const wz = points[0][2], uz = points[i][2], vz = points[i+1][2]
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
