import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { Kind, Layout, Part } from '../core/geometry.ts'
import { paint, renderPreview } from './previewRender.ts'

const legend: Record<Kind,string> = {device:'Receiver',printed:'Printed part',metal:'Metal / RF connector',rf:'RG316'}

export function Preview({layout}: {layout: Layout}) {
  const [angle,setAngle] = useState(18)
  const [exploded,setExploded] = useState(false)
  const [selected,setSelected] = useState('')
  const [showScrews,setShowScrews] = useState(true)
  const [showBulkheads,setShowBulkheads] = useState(false)
  const hasBulkheads = layout.parts.some(part=>part.module==='rf_bulkhead')
  const label = useId()
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<{owners:Uint16Array; parts:Part[]}|null>(null)
  const visible = useMemo(()=>layout.parts.filter(part=>part.size.every(n=>n>0) && (showScrews || !part.fastener) &&
    (showBulkheads || part.module!=='rf_bulkhead')),[layout,showScrews,showBulkheads])
  const active = visible.some(part=>part.id===selected) ? selected : ''

  useEffect(()=>{
    const view = canvas.current
    if (!view) return
    const context = view.getContext('2d')
    if (!context) return
    let pending = 0
    const draw = () => {
      const ratio = Math.min(window.devicePixelRatio,1.5)
      const width = Math.max(1,Math.round(view.clientWidth*ratio))
      const height = Math.max(1,Math.round(view.clientHeight*ratio))
      if (view.width!==width) view.width=width
      if (view.height!==height) view.height=height
      const image = context.createImageData(width,height)
      const {owners} = renderPreview(visible,angle,exploded,active,width,height,image.data)
      context.putImageData(image,0,0)
      frame.current = {owners,parts:visible}
    }
    const schedule = () => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(view)
    schedule()
    return ()=>{
      observer.disconnect()
      cancelAnimationFrame(pending)
    }
  },[visible,angle,exploded,active])

  function hit(event: PointerEvent<HTMLCanvasElement>) {
    const view = event.currentTarget
    const rendered = frame.current
    if (!rendered) return undefined
    const rect = view.getBoundingClientRect()
    const x = Math.floor((event.clientX-rect.left-view.clientLeft)*view.width/view.clientWidth)
    const y = Math.floor((event.clientY-rect.top-view.clientTop)*view.height/view.clientHeight)
    if (x<0 || y<0 || x>=view.width || y>=view.height) return undefined
    return rendered.parts[rendered.owners[y*view.width+x]-1]
  }

  return <section className="card preview">
    <div className="section-title"><div><h2 id={label}>Assembly preview</h2><p className="muted">Planning preview. Rotate to see front and rear cutouts. Open assembly.scad for the modeled solids.</p></div>
      <button type="button" aria-pressed={exploded} onClick={()=>setExploded(!exploded)}>{exploded ? 'Assembled view' : 'Exploded view'}</button></div>
    <canvas ref={canvas} role="img" aria-labelledby={label} className="model"
      onPointerMove={event=>{
        const part = hit(event)
        event.currentTarget.title = part?.name ?? ''
        event.currentTarget.style.cursor = part ? 'pointer' : ''
      }}
      onPointerUp={event=>{
        const part = hit(event)
        setSelected(part && active!==part.id ? part.id : '')
      }}/>
    <div className="viewer-tools">
      <label className="toggle"><input type="checkbox" checked={showScrews} onChange={e=>setShowScrews(e.target.checked)}/> Show screws</label>
      {hasBulkheads && <label className="toggle"><input type="checkbox" checked={showBulkheads} onChange={e=>setShowBulkheads(e.target.checked)}/> Show BNC connectors</label>}
      <label>Rotate <input type="range" min="-180" max="180" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label>
      <label>Highlight <select value={active} onChange={e=>setSelected(e.target.value)}>
        <option value="">All parts</option>
        {visible.map(part=><option value={part.id} key={part.id}>{part.name}</option>)}
      </select></label>
    </div>
    <ul className="legend">{Object.entries(legend).map(([key,value])=><li key={key}><span style={{background:paint[key as Kind][0]}}/>{value}</li>)}</ul>
  </section>
}
