import { useId, useState } from 'react'
import type { Kind, Layout, Part } from '../core/geometry.ts'
import type { Vec } from '../core/model.ts'
import { explodedOffset, fastenerFaces, horizontalSlotOutline, occludes, previewBounds, previewCorners } from './previewLayout.ts'

const paint: Record<Kind,string[]> = {
  device: ['#52657a','#394a5d','#62758b'],
  printed: ['#58d3be','#258e83','#74ead3'],
  metal: ['#b8c2cc','#798b9d','#d2dae4'],
  rf: ['#ffb45c','#ab661b','#ffce89'],
}
const legend: Record<Kind,string> = {device:'Receiver',printed:'Printed part',metal:'Metal / RF connector',rf:'RG316'}
const faces = [[0,1,3,2],[2,3,7,6],[0,1,5,4],[0,2,6,4],[1,3,7,5],[4,5,7,6]]

export function Preview({layout}: {layout: Layout}) {
  const [angle,setAngle] = useState(18)
  const [exploded,setExploded] = useState(false)
  const [selected,setSelected] = useState('')
  const [showScrews,setShowScrews] = useState(true)
  const label = useId()
  const radians = angle*Math.PI/180
  const co = Math.cos(radians), si = Math.sin(radians)
  const visible = layout.parts.filter(p => p.size.every(n => n > 0) && (showScrews || !p.fastener))
  const active = visible.some(part => part.id === selected) ? selected : ''
  const project = ([x,y,z]: Vec) => [x*co-y*si, -(x*si+y*co)*0.43-z*0.91, (x*si+y*co)*0.91-z*0.43]
  const hasRightReceiver = visible.some(part => part.id === 'receiver-right')
  const boxes = visible.map(part => {
    const thickness = part.module==='rf_ear' ? Number(part.args[2]) : part.size[1]
    const skin = {...part,size:[part.size[0],thickness,part.size[2]] as Vec}
    const corners = previewCorners(skin,exploded,hasRightReceiver)
    return {part,corners,bounds:previewBounds(corners),thickness}
  })
  const points = boxes.flatMap(box=>box.corners.map(project))
  const lowX = Math.min(...points.map(point => point[0]),0) - 18
  const lowY = Math.min(...points.map(point => point[1]),0) - 18
  const w = Math.max(...points.map(point => point[0]),0) - lowX + 18
  const h = Math.max(...points.map(point => point[1]),0) - lowY + 18
  const towardCamera: Vec = [-si*0.91,-co*0.91,0.43]
  const pointList = (points:number[][]) => points.map(point => point.slice(0,2).join(',')).join(' ')
  const path = (points:number[][]) => 'M'+pointList(points)+'Z'
  const depth = (points:number[][]) => points.reduce((sum,p)=>sum+p[2],0)/points.length
  type Surface = {part:Part; points:number[][]; holes:number[][][]; color:string; key:string; clipId?:string}
  const byDepth = (a:Surface,b:Surface) => depth(b.points)-depth(a.points)
  const solids: Surface[] = []
  const screws: Surface[] = []
  const boreClips = new Map<string,string>()
  for (const {part,corners,thickness} of boxes) {
    if (part.fastener) {
      for (const [index,face] of fastenerFaces(part,exploded,hasRightReceiver).entries()) {
        const middle = [0,1,2].map(axis=>face.points.reduce((sum,point)=>sum+point[axis],0)/face.points.length) as Vec
        // Test hardware against nearby volume, not the average depth of a large rack or chassis face.
        if (boxes.some(box=>{
          if (box.part.fastener || !occludes(middle,towardCamera,box.bounds)) return false
          if (part.attachedTo!==box.part.id || !box.part.faceHoles || towardCamera[1]>=0) return true
          const [dx,,dz] = exploded ? explodedOffset(box.part,hasRightReceiver) : [0,0,0]
          const [x,,z] = box.part.origin
          const distance = (box.bounds.min[1]-middle[1])/towardCamera[1]
          return !box.part.faceHoles.some(hole=>{
            const at = (t:number,diameter:number) => {
              const offsetX = middle[0]+towardCamera[0]*t-x-dx-(box.part.sign ?? 1)*hole.x
              const offsetZ = middle[2]+towardCamera[2]*t-z-dz-hole.z
              return Math.hypot(Math.max(0,Math.abs(offsetX)-hole.travel/2),offsetZ) <= diameter/2
            }
            // Samples at the boundaries of each straight or tapered section suffice.
            const seat = hole.seat
            if (!at(distance,seat?.diameter ?? hole.diameter)) return false
            const entry = Math.max(0,(box.bounds.max[1]-middle[1])/towardCamera[1])
            if (seat) {
              const shoulder = distance+seat.depth/towardCamera[1]
              if (entry<=shoulder && shoulder<=distance && !at(shoulder,hole.diameter)) return false
              const diameter = entry>shoulder && !seat.tapered ? seat.diameter : hole.diameter
              return at(entry,diameter)
            }
            return at(entry,hole.diameter)
          })
        })) continue
        screws.push({part,points:face.points.map(project),holes:[],color:face.color,key:part.id+'-'+index})
      }
      continue
    }
    const [dx,dy,dz] = exploded ? explodedOffset(part,hasRightReceiver) : [0,0,0]
    const [x,y,z] = part.origin
    const sign = part.sign ?? 1
    const bores = (part.faceHoles ?? []).map(hole=>{
      const at = (t:number, diameter=hole.diameter) => horizontalSlotOutline(diameter,hole.travel)
        .map(([u,v]): Vec=>[x+dx+sign*(hole.x+u),y+dy+t,z+dz+hole.z+v])
      const front = at(0,hole.seat?.diameter)
      const back = at(thickness)
      const rings = hole.seat
        ? [front,...(hole.seat.tapered ? [] : [at(hole.seat.depth,hole.seat.diameter)]),at(hole.seat.depth),back]
        : [front,back]
      return {front,back,rings}
    })
    for (const [i,face] of faces.entries()) {
      const holes = i===2 ? bores.map(hole=>hole.front.map(project)) : i===1 ? bores.map(hole=>hole.back.map(project)) : []
      solids.push({part,points:face.map(j=>project(corners[j])),holes,
        color:paint[part.kind][i===5 ? 2 : i===2 || i===3 ? 0 : 1],key:part.id+'-'+i})
    }
    for (const [holeIndex,hole] of bores.entries()) for (const [i,point] of hole.front.entries()) {
      const j=(i+1)%hole.front.length
      // The inner wall faces the opposite direction from the slot outline.
      const a=hole.front[j][0]-point[0], b=hole.front[j][2]-point[2]
      if ((-b*towardCamera[0]+a*towardCamera[2])*sign <= 0) continue
      const clipId = label+'-'+part.id+'-opening-'+holeIndex
      if (!boreClips.has(clipId)) boreClips.set(clipId,path(hole.front.map(project)))
      for (let k=1;k<hole.rings.length;k++) {
        const start=hole.rings[k-1], end=hole.rings[k]
        solids.push({part,points:[start[i],start[j],end[j],end[i]].map(project),
          holes:[],clipId,color:k===1 && hole.rings.length>2 ? '#389487' : '#28776e',key:part.id+'-bore-'+holeIndex+'-'+i+'-'+k})
      }
    }
  }
  solids.sort(byDepth)
  screws.sort(byDepth)
  return <section className="card preview">
    <div className="section-title"><div><h2 id={label}>Assembly preview</h2><p className="muted">Planning envelopes with screw references. Open assembly.scad for the modeled solids.</p></div>
      <button type="button" aria-pressed={exploded} onClick={()=>setExploded(!exploded)}>{exploded ? 'Assembled view' : 'Exploded view'}</button></div>
    <svg viewBox={`${lowX} ${lowY} ${w} ${h}`} role="img" aria-labelledby={label} className="model">
      <defs>{[...boreClips].map(([id,d])=><clipPath id={id} key={id}><path d={d}/></clipPath>)}</defs>
      {[...solids,...screws].map(p => {
        const common = {
          fill:p.color, stroke:active === p.part.id ? '#fff7bc' : '#182631',
          strokeWidth:active === p.part.id ? 1.6 : p.part.fastener ? 0.25 : 0.7,
        }
        return <g key={p.key} data-part={p.part.id} clipPath={p.clipId ? `url(#${p.clipId})` : undefined} opacity={!active || active === p.part.id ? 1 : 0.35}
          onClick={()=>setSelected(active === p.part.id ? '' : p.part.id)}>
          {p.holes.length ? <path data-clearance-holes fillRule="evenodd"
            d={[p.points,...p.holes].map(path).join(' ')} {...common}><title>{p.part.name}</title></path>
            : <polygon points={pointList(p.points)} {...common}><title>{p.part.name}</title></polygon>}
        </g>
      })}

    </svg>
    <div className="viewer-tools">
      <label className="toggle"><input type="checkbox" checked={showScrews} onChange={e=>setShowScrews(e.target.checked)}/> Show screws</label>
      <label>Rotate <input type="range" min="-75" max="75" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label>
      <label>Highlight <select value={active} onChange={e=>setSelected(e.target.value)}>
        <option value="">All parts</option>
        {visible.map(part=><option value={part.id} key={part.id}>{part.name}</option>)}
      </select></label>
    </div>
    <ul className="legend">{Object.entries(legend).map(([key,value])=><li key={key}><span style={{background:paint[key as Kind][0]}}/>{value}</li>)}</ul>
  </section>
}
