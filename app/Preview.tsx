import { useId, useState } from 'react'
import type { Kind, Layout, Part } from '../core/geometry.ts'
import type { Vec } from '../core/model.ts'

const paint: Record<Kind,string[]> = {
  device: ['#52657a','#394a5d','#62758b'],
  printed: ['#58d3be','#258e83','#74ead3'],
  metal: ['#b8c2cc','#798b9d','#d2dae4'],
  rf: ['#ffb45c','#ab661b','#ffce89'],
}
const legend: Record<Kind,string> = {device:'Receiver',printed:'Printed part',metal:'Metal / RF connector',rf:'RG316'}
const faces = [[0,1,3,2],[2,3,7,6],[0,1,5,4],[0,2,6,4],[1,3,7,5],[4,5,7,6]]

function corners(part: Part, exploded: boolean): Vec[] {
  const sign = part.sign ?? 1
  const centre = part.origin[0] + sign*part.size[0]/2
  const dx = exploded ? Math.sign(centre) * (part.kind === 'device' ? 23 : 44) : 0
  const dy = exploded ? part.module === 'rf_rear' || part.id.startsWith('rear-bnc') ? 22 : part.module === 'rf_ear' ? -18 : 0 : 0
  const dz = exploded && part.kind !== 'device' ? part.kind === 'metal' ? 25 : 12 : 0
  const origin = [...part.origin] as Vec
  if (part.module === 'rf_bulkhead' || part.module === 'rf_cable') {
    origin[0] -= part.size[0]/2
    origin[2] -= part.size[2]/2
  } else if (part.module === 'rf_bolt') {
    origin[1] -= part.size[1]/2
    origin[2] -= part.size[2]/2
  }
  return Array.from({length:8},(_,i) => [
    origin[0]+dx+((i&1) ? sign*part.size[0] : 0),
    origin[1]+dy+((i&2) ? part.size[1] : 0),
    origin[2]+dz+((i&4) ? part.size[2] : 0),
  ])
}
export function Preview({layout}: {layout: Layout}) {
  const [angle,setAngle] = useState(18)
  const [exploded,setExploded] = useState(false)
  const [selected,setSelected] = useState('')
  const label = useId()
  const radians = angle*Math.PI/180
  const co = Math.cos(radians), si = Math.sin(radians)
  const visible = layout.parts.filter(p => p.size.every(n => n > 0))
  const active = visible.some(part => part.id === selected) ? selected : ''
  const project = ([x,y,z]: Vec) => [x*co-y*si, -(x*si+y*co)*0.43-z*0.91, (x*si+y*co)*0.91-z*0.43]
  const boxes = visible.map(part => ({part, corners: corners(part,exploded).map(project)}))
  const points = boxes.flatMap(box => box.corners)
  const lowX = Math.min(...points.map(point => point[0]),0) - 18
  const lowY = Math.min(...points.map(point => point[1]),0) - 18
  const w = Math.max(...points.map(point => point[0]),0) - lowX + 18
  const h = Math.max(...points.map(point => point[1]),0) - lowY + 18
  const polygons = boxes.flatMap(box => faces.map((face,i) => ({
    part: box.part,
    points: face.map(j => box.corners[j]),
    color: paint[box.part.kind][i === 5 ? 2 : i === 2 || i === 3 ? 0 : 1],
    key: box.part.id+'-'+i,
  }))).sort((a,b) => b.points.reduce((sum,p) => sum+p[2],0)-a.points.reduce((sum,p) => sum+p[2],0))
  return <section className="card preview">
    <div className="section-title"><div><h2 id={label}>Assembly preview</h2><p className="muted">Planning envelopes. Open assembly.scad for the modeled solids.</p></div>
      <button type="button" aria-pressed={exploded} onClick={()=>setExploded(!exploded)}>{exploded ? 'Assembled view' : 'Exploded view'}</button></div>
    <svg viewBox={`${lowX} ${lowY} ${w} ${h}`} role="img" aria-labelledby={label} className="model">
      {polygons.map(p => <polygon key={p.key} points={p.points.map(point => point.slice(0,2).join(',')).join(' ')}
        fill={p.color} stroke={active === p.part.id ? '#fff7bc' : '#182631'} strokeWidth={active === p.part.id ? 1.6 : 0.7}
        opacity={!active || active === p.part.id ? 1 : 0.35} onClick={()=>setSelected(active === p.part.id ? '' : p.part.id)}>
        <title>{p.part.name}</title></polygon>)}
    </svg>
    <div className="viewer-tools">
      <label>Rotate <input type="range" min="-75" max="75" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label>
      <label>Highlight <select value={active} onChange={e=>setSelected(e.target.value)}>
        <option value="">All parts</option>
        {visible.map(part=><option value={part.id} key={part.id}>{part.name}</option>)}
      </select></label>
    </div>
    <ul className="legend">{Object.entries(legend).map(([key,value])=><li key={key}><span style={{background:paint[key as Kind][0]}}/>{value}</li>)}</ul>
  </section>
}
