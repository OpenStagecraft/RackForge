import { antennaCentreWidth, earWall, joint, minimumAdapterWidths, plan, rackSlotTravel } from './geometry.ts'
import { adapterIds, adapterMount, outerWidths, sheetEar } from './model.ts'
import type { Profile, Project } from './model.ts'

const roundUp = (value: number, step: number) => Number((Math.ceil((value - 1e-9) / step) * step).toFixed(2))
const widthCodes = new Set(['width','ear-width'])
const errors = (p: Project) => plan(p).issues.filter(issue => issue.severity === 'error')

export function selectReceiver(p: Project, side: 'left', receiver: Profile, autoFit: boolean): Project
export function selectReceiver(p: Project, side: 'right', receiver: Profile | null, autoFit: boolean): Project
export function selectReceiver(p: Project, side: 'left' | 'right', receiver: Profile | null, autoFit: boolean): Project {
  if (side === 'left' && !receiver) return p
  const next = side === 'left' && receiver ? {...p,left:receiver} : {...p,right:receiver}
  next.adapters = {...p.adapters}
  if (p.antennaTargets) {
    next.antennaTargets = {...p.antennaTargets}
    delete next.antennaTargets[side]
  }
  for (const id of adapterIds) {
    const {device,face,owner} = adapterMount(next,id)
    const previous = adapterMount(p,id)
    if (device === previous.device && owner === previous.owner) continue
    next.adapters[id] = {
      mode: device?.mounts[face]?.length ? 'profile' : 'blank',
      holes: [], channels: [], reinforced: false, ...(p.adapters[id].countersink ? {countersink:p.adapters[id].countersink} : {}),
    }
  }
  // A rear joining bracket needs two receivers. It remains configured for a later pair.
  if (!next.right && next.rear.enabled) next.rear = {...next.rear,enabled:false}
  return autoFit ? fitReceiverGeometry(next) : next
}

export function fitReceiverGeometry(p: Project): Project {
  const limit = Math.min(p.left.chassis.height,p.right?.chassis.height ?? Infinity,p.rack.unitHeight - p.rack.installZ)
  const adapterHeight = limit > 0 ? Math.min(p.adapterHeight,limit) : p.adapterHeight
  const minimum = minimumAdapterWidths({...p,adapterHeight})
  const leftMin = roundUp(minimum.left,0.01)
  const rightMin = roundUp(minimum.right,0.01)
  const deviceWidth = p.left.chassis.width + (p.right?.chassis.width ?? 0)
  const rackBudget = Math.min(p.rack.usableWidth - p.rack.installX,
    p.rack.railSpacing - p.rack.railHoleDiameter - rackSlotTravel(p.rack) - 2 * Math.max(earWall(p,'left'),earWall(p,'right')))
  const centreForRF = Math.max(minimum.centre,antennaCentreWidth(p))
  const centreMin = roundUp(rackBudget-deviceWidth >= leftMin+rightMin+centreForRF-1e-9
    ? centreForRF : minimum.centre,0.01)
  const setback = p.fabrication==='sheet' ? sheetEar(p).radius+sheetEar(p).thickness
    : Math.max(p.leftEar.thickness,p.rightEar.thickness)
  const current: Project = {
    ...p,
    adapterHeight,
    leftOuter: p.fabrication==='sheet' ? p.leftOuter : Math.max(p.leftOuter,leftMin),
    rightOuter: p.fabrication==='sheet' ? p.rightOuter : Math.max(p.rightOuter,rightMin),
    centreWidth: p.right ? Math.max(p.centreWidth,centreMin) : p.centreWidth,
    frontSetback: Math.max(p.frontSetback,setback),
  }
  const issues = errors(current)
  const baseline = new Set(issues.filter(issue => !widthCodes.has(issue.code)).map(issue => issue.code + issue.message))
  if (!issues.some(issue => widthCodes.has(issue.code))) return current

  // Try the existing offset first. Bring it toward the rack centre only if necessary.
  for (const offsetX of new Set([p.offsetX,0])) {
    const slack = rackBudget - 2 * Math.abs(offsetX) - deviceWidth
    const floor = leftMin + rightMin + (p.right ? centreMin : 0)
    if (slack < floor) continue
    const [currentLeft,currentRight] = outerWidths(current)
    const extra = currentLeft + currentRight + (p.right ? current.centreWidth : 0) - floor
    const fraction = extra > 0 ? Math.min(1,(slack-floor)/extra) : 0
    const shrink = (width: number, low: number) => Math.max(low,Math.floor((low+(width-low)*fraction+1e-8)*100)/100)
    const candidate: Project = {
      ...current, offsetX,
      leftOuter: p.fabrication==='sheet' ? p.leftOuter : shrink(current.leftOuter,leftMin),
      rightOuter: p.fabrication==='sheet' ? p.rightOuter : shrink(current.rightOuter,rightMin),
      centreWidth: p.right ? shrink(current.centreWidth,centreMin) : current.centreWidth,
    }
    if (errors(candidate).every(issue => baseline.has(issue.code + issue.message))) return candidate
  }
  return current
}

export function benchFit(p: Project): Project {
  const {occupied} = plan(p)
  const usableWidth = Math.max(470,p.rack.usableWidth,roundUp(occupied+p.rack.installX+2*Math.abs(p.offsetX),5))
  const railSpacing = Math.max(p.rack.railSpacing,usableWidth+12,
    occupied+2*Math.abs(p.offsetX)+p.rack.railHoleDiameter+rackSlotTravel(p.rack)+2*p.print.wall+0.1)
  const panelWidth = Math.max(p.rack.panelWidth,railSpacing+18,
    railSpacing+p.rack.railHoleDiameter+rackSlotTravel(p.rack)+2*p.print.wall+0.1)
  const chassisDepth = Math.max(p.left.chassis.depth,p.right?.chassis.depth ?? 0)
  const tail = p.rear.enabled ? Math.max(joint.rearPad,p.rear.setback+p.rear.thickness+
    (p.rear.ports ? 16+p.channel.bendRadius : 0)) : p.right ? joint.rearPad : 0
  const depth = Math.max(350,p.rack.depth ?? 0,roundUp(p.frontSetback+chassisDepth+tail,5))
  return {...p,rack:{...p.rack,purpose:'bench',usableWidth,railSpacing,panelWidth,depth}}
}

export function suggestBenchFit(p: Project): Project | null {
  if (p.rack.purpose === 'bench' || !errors(p).some(issue => widthCodes.has(issue.code) ||
      (issue.code==='antenna-route' && antennaCentreWidth(p)>p.centreWidth))) return null
  const candidate = fitReceiverGeometry(benchFit(p))
  return errors(candidate).length === 0 ? candidate : null
}
