import type { FastenerFit, Layout } from './geometry.ts'
import { integralEar, rackSlotTravel } from './geometry.ts'
import { earScrewRange, headAngle, screwLengthLabel, suggestedLength, threadCallout } from './fasteners.ts'
import { adapterFeatures, adapterIds } from './model.ts'
import type { Project } from './model.ts'

type MetalStock = {parts:{id:string;name:string;bounds:number[]}[]; tappedEars:number}

export type BomRow = { item:string; quantity:number|null; specification:string; notes:string }

const millimetres = (value:number) => Number(value.toFixed(2))+' mm'
const dimensions = (values:number[]) => values.map(value=>Number(value.toFixed(2))).join(' × ')+' mm'
const planningK = 0.4

export function billOfMaterials(p: Project, layout: Layout, metalStock?: MetalStock): BomRow[] {
  const rows: BomRow[] = []
  const add = (item:string, quantity:number|null, specification:string, notes:string) =>
    rows.push({item,quantity,specification,notes})
  if (!layout.canExport) add('Fit status',null,'Planning only','Resolve fit errors or unverified measurements before ordering.')
  const parts = new Map(layout.parts.map(part=>[part.id,part]))
  const leftEar = parts.get('ear-left')
  const rightEar = parts.get(p.right ? 'ear-right' : 'blanking-panel')
  const quoteParts = new Map(metalStock?.parts.map(part=>[part.id,part]))
  const manufactured = layout.parts.filter(part=>part.export && part.module!=='rf_template' &&
    (metalStock ? quoteParts.has(part.id) :
      !(part===leftEar && integralEar(p,'left')) && !(part===rightEar && integralEar(p,'right'))))

  for (const part of manufactured) {
    if (part.module==='rf_sheet_ear') {
      const [flange,height,thickness,radius,leg] = part.args.slice(0,5).map(Number)
      const developedWidth = flange+leg-2*(radius+thickness)+Math.PI/2*(radius+planningK*thickness)
      add(part.name,1,`${millimetres(thickness)} sheet; estimated flat blank ${dimensions([developedWidth,height])}`,
        `Formed flange × leg × height ${dimensions([flange,leg,height])}; 90° bend, inside radius ${millimetres(radius)}. Estimate uses K = ${planningK}; have the shop confirm alloy, gauge and flat pattern.`)
      continue
    }
    if (part.module==='rf_bnc_panel' && (metalStock || p.fabrication && p.fabrication!=='proof')) {
      const [width,thickness,height] = part.size
      add(part.name,1,`${millimetres(thickness)} plate; flat blank ${dimensions([width,height])}`,
        'Cut the bulkhead and mounting openings to the part drawing. Confirm material and connector panel limits.')
      continue
    }
    const flange = part.id==='outerLeft' && integralEar(p,'left') ? leftEar
      : part.id==='outerRight' && integralEar(p,'right') ? rightEar : undefined
    const quoted = quoteParts.get(part.id)
    const size = quoted?.bounds ?? (flange ? part.size.map((size,axis)=>Math.max(flange.size[axis],part.origin[axis]-flange.origin[axis]+size)) : part.size)
    const material = !metalStock && (p.fabrication==='proof' || !p.fabrication) ? p.print.material+' fit proof' : 'Metal for review'
    add(quoted?.name ?? part.name+(flange ? ' with integral flange' : ''),1,`${material}; finished envelope ${dimensions(size)}`,
      'Confirm material, stock or print setup before fabrication.')
  }
  for (const ear of [leftEar,rightEar]) if (ear && !ear.export) {
    add(ear.name,1,'Reuse an existing metal ear','Check the rail slots, chassis or adapter pattern, and setback.')
  }

  const rackScrews = layout.parts.filter(part=>part.id.includes('-rack-screw-')).length
  if (rackScrews) {
    add('Rack screws',rackScrews,'Match rack thread and length',
      `Generated slots are ${dimensions([p.rack.railHoleDiameter+rackSlotTravel(p.rack),p.rack.railHoleDiameter])}. Measure the rails to identify the fastener.`)
    add('Rack washers',rackScrews,'Use with heads that need more bearing area','Choose washers that bridge the horizontal slots.')
    add('Rack nuts',rackScrews,'Use cage nuts or clip nuts if required by your rails','Match the selected rack screw thread.')
  }

  for (const id of adapterIds) {
    const part = parts.get(id) ?? (p.fabrication==='sheet' ?
      id==='outerLeft' ? leftEar : id==='outerRight' ? rightEar : undefined : undefined)
    if (!part) continue
    const {holes,face,device,options} = adapterFeatures(p,id)
    const item = `${part.name} chassis screws`
    const seat = options.countersink
    const headStyle = seat ? `Flat-head countersunk, ${seat.angle}° × Ø${millimetres(seat.diameter)}; ` : ''
    if (!holes.length) {
      add(item,null,`${headStyle}Measure ${device?.model ?? 'receiver'} ${face}-side mounting points`,
        'Determine quantity, thread, head size and safe insertion depth from the chassis.')
      continue
    }
    const sheet = part.module==='rf_sheet_ear'
    const thickness = Number(part.args[sheet ? 2 : 0])
    const groups = new Map<string,BomRow>()
    for (const hole of holes) {
      const grip = Math.max(0,thickness-(sheet || seat ? 0 : hole.head?.depth ?? 0))
      const thread = hole.thread ?? 'Thread to verify'
      const specification = `${headStyle}${thread}; grip ${millimetres(grip)}; ${hole.maxInsertion===null ? 'length to verify'
        : (seat ? 'overall length limit from profile ' : 'under-head limit from profile ')+millimetres(grip+hole.maxInsertion)}`
      const notes = `Clearance hole Ø${millimetres(hole.diameter)}. Confirm minimum thread engagement and actual head fit.${seat ? ` Seat depth ${millimetres(hole.head?.depth ?? 0)}. Flat-head length includes the head.` : ''}`
      const key = specification+'|'+notes
      const group = groups.get(key)
      groups.set(key,{item,quantity:Number(group?.quantity ?? 0)+1,specification,notes})
    }
    rows.push(...groups.values())
  }

  const screw = (name:string, quantity:number, fit:FastenerFit, head:string) => {
    const length = fit.selected ?? fit.recommended
    add(name,quantity,`${threadCallout(fit.thread)}; ${length===undefined ? 'length to verify' : screwLengthLabel(fit.thread,length)}; ${head}`,
      fit.selected===undefined ? 'Automatic sizing. Verify the actual hardware stack.' : 'Selected length. Verify the actual hardware stack.')
  }
  const {ear,centre,rear} = layout.joiningScrews
  const earCount = metalStock ? metalStock.tappedEars*2 : layout.parts.filter(part=>part.id.includes('-join-screw-')).length
  if (earCount) {
    const head = p.hardware.headStyle==='countersunk' ? `${headAngle(p.hardware.thread)}° flat head, overall length` : 'Socket head, under-head length'
    const range = earScrewRange(p.hardware,p.frontSetback,true)
    const selected = p.hardware.length
    const quotedEar = {thread:p.hardware.thread,...range,
      selected:selected!==undefined && selected>=range.minimum && selected<=range.maximum ? selected : undefined,
      recommended:suggestedLength(p.hardware.thread,range.minimum,range.maximum)}
    const fit = metalStock ? quotedEar : ear
    if (fit) screw('Ear attachment screws',earCount,fit,head)
    if (!metalStock && p.fabrication==='cnc') {
      const range = earScrewRange(p.hardware,p.frontSetback,false)
      const length = suggestedLength(p.hardware.thread,range.minimum,range.maximum)
      add('Ear attachment screws for plastic fit proof',earCount,`${threadCallout(p.hardware.thread)}; ${length===undefined ? 'length to verify' : screwLengthLabel(p.hardware.thread,length)}; ${head}`,
        'Use with the printed adapter’s retention hardware.')
    }
    if (!metalStock && p.hardware.retention==='captive') add('Ear captive nuts',earCount,threadCallout(p.hardware.thread),'For plastic fit proofs. Match the modeled nut pocket.')
    if (!metalStock && p.hardware.retention==='insert') add('Ear heat-set inserts',earCount,threadCallout(p.hardware.thread),'For plastic fit proofs. Confirm the selected insert dimensions.')
    if (!metalStock && p.hardware.retention==='metal') add('Ear retention hardware',null,threadCallout(p.hardware.thread),'Specify the hardware for the configured pilot holes.')
  }
  for (const [label,fit] of [['Centre lock',centre],['Rear plate',rear]] as const) {
    if (!fit) continue
    screw(label+' screws',2,fit,'Socket head, under-head length')
    add(label+' washers',4,`Fit ${fit.thread} screws`,'One under each head and nut. Verify the resulting grip.')
    add(label+' nuts',2,threadCallout(fit.thread),label==='Centre lock' ? 'Use matching locking nuts.' : 'Confirm wrench clearance.')
  }

  for (const connector of ['Front','Rear'] as const) {
    const bulkheads = layout.parts.filter(part=>part.module==='rf_bulkhead' && part.id.startsWith(connector.toLowerCase()+'-'))
    if (bulkheads.length) add(connector+' BNC bulkheads',bulkheads.length,`50 Ω BNC with panel nuts; Ø${millimetres(p.bnc.diameter)} cutout`,
      'Match cutout flats, nut clearance and panel thickness to the connector drawing.')
  }
  for (const target of ['front','rear'] as const) {
    const count = layout.antennaRoutes?.filter(route=>route.target===target && route.externalPanel)
      .reduce((total,route)=>total+(p[route.side]?.antennas?.count ?? 0),0) ?? 0
    if (count) add(`Separate ${target} BNC panel set`,1,`${count}-port panel with ${count} matching 50 Ω bulkheads`,
      'Source separately and confirm panel location and connector clearance.')
  }
  const cableChannels = layout.parts.filter(part=>part.module==='rf_cable').length
  const externalRoutes = layout.antennaRoutes?.filter(route=>route.channels===0) ?? []
  const externalCount = externalRoutes.reduce((count,route)=>count+(p[route.side]?.antennas?.count ?? 0),0)
  if (cableChannels || externalCount) {
    add('Coax jumpers',cableChannels+externalCount,'50 Ω RG316 or equivalent; length to measure',
      externalCount ? 'Route jumpers externally and check plug types and bend clearance.' : 'Check plug types, path lengths and bend clearance.')
  }
  return rows
}

export function bomCsv(rows: BomRow[]): string {
  const field = (value:string|number|null) => {
    const raw = String(value ?? '')
    const safe = typeof value==='string' && /^[\s]*[=+@-]/.test(raw) ? "'"+raw : raw
    return '"'+safe.replace(/"/g,'""')+'"'
  }
  return [
    ['Item','Quantity','Specification','Notes'],
    ...rows.map(({item,quantity,specification,notes})=>[item,quantity,specification,notes]),
  ].map(row=>row.map(field).join(',')).join('\n')+'\n'
}
