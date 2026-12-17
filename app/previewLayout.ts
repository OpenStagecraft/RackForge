import type { Part } from '../core/geometry.ts'
import type { Vec } from '../core/model.ts'

export function explodedOffset(part: Part, hasRightReceiver: boolean): Vec {
  // Keep the stack ordered from left ear to right ear, even when the
  // centre joint sits to one side of the rack midpoint.
  const group = (part.attachedTo ?? part.id).split('-cable-')[0]
  const receiverShift = hasRightReceiver ? 36 : 0
  const outerShift = receiverShift + 16
  let x = 0
  if (group.startsWith('receiver-left')) x = -receiverShift
  else if (group.startsWith('receiver-right')) x = receiverShift
  else if (group === 'innerLeft') x = -12
  else if (group === 'innerRight') x = 12
  else if (['outerLeft','ear-left','front-bnc-0'].includes(group)) x = -outerShift
  else if (['outerRight','ear-right','blanking-panel','front-bnc-1'].includes(group)) x = outerShift

  const ear = ['ear-left','ear-right','blanking-panel'].includes(group)
  const y = group.startsWith('rear-bnc-') ? 52 : part.module === 'rf_rear' ? 22
    : ear || group.startsWith('front-bnc-') ? -18 : 0
  const z = part.kind === 'device' ? 0 : part.attachedTo ? 12 : part.kind === 'metal' ? 25 : 12
  if (part.fastener && part.attachedTo) {
    const travel = -part.fastener.direction * 8
    return part.fastener.axis === 'x' ? [x+travel,y,z] : [x,y+travel,z]
  }
  return [x,y,z]
}

export function previewCorners(part: Part, exploded: boolean, hasRightReceiver: boolean): Vec[] {
  const sign = part.sign ?? 1
  const [dx,dy,dz] = exploded ? explodedOffset(part,hasRightReceiver) : [0,0,0]
  const origin = [...part.origin] as Vec
  if (part.fastener) {
    const {axis,direction,length,headHeight,head} = part.fastener
    const along = direction===1 ? -headHeight : -length
    if (axis==='x') {
      origin[0] += along
      origin[1] -= head/2
    } else {
      origin[0] -= head/2
      origin[1] += along
    }
    origin[2] -= head/2
  } else if (part.module === 'rf_bulkhead' || part.module === 'rf_cable') {
    origin[0] -= part.size[0]/2
    origin[2] -= part.size[2]/2
  }
  return Array.from({length:8},(_,i) => [
    origin[0]+dx+((i&1) ? sign*part.size[0] : 0),
    origin[1]+dy+((i&2) ? part.size[1] : 0),
    origin[2]+dz+((i&4) ? part.size[2] : 0),
  ])
}


// Screw heads and shanks use the same placement and dimensions as the CAD reference.
export function fastenerFaces(part: Part, exploded: boolean, hasRightReceiver: boolean) {
  const f = part.fastener
  if (!f) return []
  const [dx,dy,dz] = exploded ? explodedOffset(part,hasRightReceiver) : [0,0,0]
  const [x,y,z] = part.origin
  const ring = (offset:number,radius:number,segments=16): Vec[] =>
    Array.from({length:segments},(_,i)=>{
      const theta=2*Math.PI*i/segments
      const c=radius*Math.cos(theta), s=radius*Math.sin(theta), t=f.direction*offset
      return f.axis==='x' ? [x+dx+t,y+dy+c,z+dz+s] : [x+dx+c,y+dy+t,z+dz+s]
    })
  const tube = (start:number,end:number,radius:number,endRadius=radius) => {
    const a = ring(start,radius), b = ring(end,endRadius)
    return [
      ...a.map((point,i)=>({points:[point,a[(i+1)%a.length],b[(i+1)%b.length],b[i]],
        color:i>=4 && i<=11 ? '#8193a2' : '#a9b7c5'})),
      {points:b,color:'#a9b7c5'},
    ]
  }
  return [
    ...tube(0,f.length,f.diameter/2),
    ...tube(-f.headHeight,0,f.head/2,f.tapered ? f.diameter/2 : f.head/2),
    {points:ring(-f.headHeight,f.head/2),color:'#d5e0e8'},
    {points:ring(-f.headHeight-0.03,f.head*0.22,6),color:'#384651'},
  ]
}

export function horizontalSlotOutline(diameter: number, travel: number): [number,number][] {
  const points: [number,number][] = []
  const r = diameter/2
  for (const sign of [1,-1]) {
    for (let i=0; i<=12; i++) {
      const a = -Math.PI/2 + Math.PI*i/12 + (sign===-1 ? Math.PI : 0)
      points.push([sign*travel/2+r*Math.cos(a),r*Math.sin(a)])
    }
  }
  return points
}

export type Bounds = {min:Vec; max:Vec}
export function previewBounds(corners: Vec[]): Bounds {
  const x = corners.map(p=>p[0]), y = corners.map(p=>p[1]), z = corners.map(p=>p[2])
  return {min:[Math.min(...x),Math.min(...y),Math.min(...z)],max:[Math.max(...x),Math.max(...y),Math.max(...z)]}
}

export function occludes(point: Vec, towardCamera: Vec, bounds: Bounds): boolean {
  let entry = 0.025
  let exit = Infinity
  for (let i=0; i<3; i++) {
    const direction = towardCamera[i]
    if (Math.abs(direction)<1e-8) {
      if (point[i]<=bounds.min[i] || point[i]>=bounds.max[i]) return false
      continue
    }
    const a = (bounds.min[i]-point[i])/direction
    const b = (bounds.max[i]-point[i])/direction
    entry = Math.max(entry,Math.min(a,b))
    exit = Math.min(exit,Math.max(a,b))
    if (entry>=exit) return false
  }
  return entry<exit
}
