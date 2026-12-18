import { adapterFeatures, adapterIds, INTERFACE, outerWidths, sheetEar } from './model.ts'
import type { AdapterId, Ear, Hole, Profile, Project, Vec } from './model.ts'
import { needsCentreAntennaChannel, resolveAntennaRouting } from './antenna.ts'
import type { AntennaRoute } from './antenna.ts'
import { earSeat, earScrewRange, earSocketDepth, interconnect, screwSizes, suggestedLength, throughMinimum } from './fasteners.ts'
import type { ScrewThread } from './fasteners.ts'

export const joint = {
  rise: 2.5, root: 5, crown: 10, railStart: 3, rearPad: 16, lockDiameter: 3.4, lockOffset: 6,
} as const
export type Severity = 'error' | 'warning' | 'unverified'
export type Issue = {severity: Severity; code: string; message: string}
export type Kind = 'device' | 'printed' | 'metal' | 'rf'
export type Value = number | boolean | string | null | Value[]
export type Fastener = {axis: 'x'|'y'; direction: 1|-1; diameter: number; length: number; head: number; headHeight: number; tapered?: boolean}
export type Part = {
  id: string; name: string; kind: Kind; module: string; args: Value[]
  origin: Vec; size: Vec; sign?: 1 | -1; export?: boolean
  fastener?: Fastener; faceHoles?: {x:number; z:number; diameter:number; travel:number; depth:number; flat?:number; doubleFlat?:boolean; seat?:{depth:number; diameter:number; tapered:boolean}}[]; attachedTo?: string
}
export type FastenerFit = {thread:ScrewThread; minimum:number; maximum:number; recommended?:number; selected?:number}
export type Layout = {
  parts: Part[]; issues: Issue[]; occupied: number; remaining: number; leftClear: number; rightClear: number
  earWidths: [number, number]; frontBncAvailable: [boolean, boolean]
  joiningScrews: Partial<Record<'ear'|'centre'|'rear',FastenerFit>>
  centreHalf: number; height: number; canExport: boolean; antennaRoutes?: AntennaRoute[]
}
export function holeValues(holes: Hole[]): Value[] {
  return holes.map(h => [h.u, h.z, h.diameter, h.head?.diameter ?? 0, h.head?.depth ?? 0, ...(h.head?.angle ? [h.head.angle] : [])])
}
const near = (a: number, b: number, distance: number) => Math.abs(a - b) < distance - 1e-7
const overlaps = (a: number, spanA: number, b: number, spanB: number) => a < b + spanB - 1e-7 && b < a + spanA - 1e-7
const pretty = (x: number) => Number(x.toFixed(2))

function earHardwareEnvelope(hw: Project['hardware']) {
  const pocketWidth = hw.retention === 'insert' ? hw.insertDiameter
    : hw.retention === 'captive' ? hw.nutAF / Math.cos(Math.PI / 6) : hw.clearance
  return {pocketWidth, projectedHead: Math.max(hw.headDiameter, hw.clearance)}
}

export const wideEarThreshold = 60

export function rackSlotTravel(rack: Project['rack']) {
  return rack.railSlotTravel ?? 2
}

export function earSpans(p: Project): [number,number] {
  const [leftOuter,rightOuter] = outerWidths(p)
  const occupied = p.left.chassis.width + (p.right?.chassis.width ?? 0) + leftOuter + rightOuter + (p.right ? p.centreWidth : 0)
  const halfGap = (p.rack.panelWidth - occupied)/2
  return [halfGap+leftOuter+p.offsetX,halfGap+rightOuter-p.offsetX]
}

export function cncIntegralEar(p: Project, side: 'left' | 'right') {
  const ear = side === 'left' ? p.leftEar : p.rightEar
  if (ear.kind === 'metal' || ear.attachment === 'screwed') return false
  if (ear.attachment === 'integral') return true
  return earSpans(p)[side === 'left' ? 0 : 1] < wideEarThreshold
}

export function integralEar(p: Project, side: 'left' | 'right') {
  return p.fabrication === 'cnc' && cncIntegralEar(p,side)
}

export function designWall(p: Project) {
  return p.fabrication === 'cnc' || p.fabrication === 'sheet' ? 1.25 : p.print.wall
}

export function earWall(p: Project, side: 'left' | 'right') {
  return p.fabrication==='sheet' || integralEar(p,side) ? designWall(p) : p.print.wall
}

function featureThickness(p: Project, id: AdapterId, wall: number) {
  const {holes,channels} = adapterFeatures(p,id)
  const floor = Math.max(0,...holes.map(hole=>hole.head ? hole.head.depth + wall : 0))
  if (!channels.length) return floor
  const overlapsSocket = id === 'innerRight' && channels.some(z =>
    near(z,p.adapterHeight/2,joint.crown/2+p.tolerance+p.channel.width/2+0.65+wall))
  return Math.max(floor,p.channel.depth+wall+(overlapsSocket ? joint.rise : 0))
}

export function minimumAdapterWidths(p: Project) {
  const {pocketWidth,projectedHead} = earHardwareEnvelope(p.hardware)
  const separate = Math.max(pocketWidth,projectedHead) + 2 * p.print.wall
  const wall = designWall(p)
  const half = Math.max(joint.rise + wall, wall + interconnect(p,'centre').clearance / 2,
    featureThickness(p,'innerLeft',wall),featureThickness(p,'innerRight',wall))
  if (p.fabrication==='sheet') {
    const [left,right] = outerWidths(p)
    return {left,right,centre:Math.max(8,2*half+p.tolerance)}
  }
  return {
    left: Math.max(integralEar(p,'left') ? 5 : separate,featureThickness(p,'outerLeft',earWall(p,'left'))),
    right: Math.max(integralEar(p,'right') ? 5 : separate,featureThickness(p,'outerRight',earWall(p,'right'))),
    centre: Math.max(p.fabrication === 'cnc' ? 8 : 0,2 * half + p.tolerance),
  }
}

export function antennaCentreWidth(p: Project): number {
  if (!needsCentreAntennaChannel(p)) return 0
  // A channel fully outside the dovetail still needs its depth plus back wall on both halves.
  return Number((Math.ceil((2 * (p.channel.depth + designWall(p)) + p.tolerance - 1e-9)*100)/100).toFixed(2))
}

export function plan(p: Project): Layout {
  if (!p.antennaTargets?.left && !p.antennaTargets?.right) return planGeometry(p)
  const routing = resolveAntennaRouting(p,planGeometry,antennaCentreWidth(p))
  const layout = planGeometry(routing.project)
  const canExport = layout.canExport && !routing.issues.some(issue=>issue.severity==='error' ||
    (issue.severity==='unverified' && !p.experimental))
  return {...layout,issues:[...routing.issues,...layout.issues],canExport,antennaRoutes:routing.routes}
}

function planGeometry(p: Project): Layout {
  const issues: Issue[] = []
  const parts: Part[] = []
  const add = (severity: Severity, code: string, message: string) => issues.push({severity, code, message})
  const error = (code: string, message: string) => add('error', code, message)
  const uncertain = (code: string, message: string) => add('unverified', code, message)
  const warn = (code: string, message: string) => add('warning', code, message)
  function screw(id: string, name: string, origin: Vec, fastener: Fastener, attachedTo: string) {
    const {axis,direction,diameter,length,head,headHeight,tapered=false} = fastener
    const span = length+headHeight
    parts.push({id,name,origin,kind:'metal',module:'rf_reference_screw',
      args:[axis,direction,diameter,length,head,headHeight,tapered],
      size:axis==='x' ? [span,head,head] : [head,span,head], fastener,attachedTo})
  }
  const {rack, left, right, hardware: hw, bnc, print, channel} = p
  const wall = designWall(p)
  const centreScrew = interconnect(p,'centre')
  const rearScrew = interconnect(p,'rear')
  const lockDiameter = centreScrew.clearance
  const seat = earSeat(hw)
  const joiningScrews: Layout['joiningScrews'] = {}
  function sizeScrew(kind: keyof Layout['joiningScrews'], label:string, thread:ScrewThread, minimum:number, maximum:number, selected?:number) {
    const recommended = suggestedLength(thread,minimum,maximum)
    joiningScrews[kind] = {thread,minimum,maximum,recommended,selected}
    if (maximum < minimum-1e-7) {
      error(kind+'-screw-stack',`${label} has insufficient room for engagement and bottom clearance in the current stack.`)
    } else if (selected !== undefined && (selected < minimum-1e-7 || selected > maximum+1e-7)) {
      error(kind+'-screw-length',`${label} length must be ${Number.isFinite(maximum) ? `${pretty(minimum)}–${pretty(maximum)} mm` : `at least ${pretty(minimum)} mm`} for the current stack.`)
    } else if (selected === undefined && recommended === undefined) {
      uncertain(kind+'-screw-stock',`${label}: no standard length in the list suits the current stack. Verify a custom length or adjust the mounting geometry.`)
    }
    return selected ?? recommended ?? minimum
  }
  const sheet = p.fabrication==='sheet' ? sheetEar(p) : null
  const [leftOuter,rightOuter] = outerWidths(p)
  const separateEars = !sheet && (!integralEar(p,'left') || !integralEar(p,'right'))
  const earRange = earScrewRange(hw,p.frontSetback,p.fabrication==='cnc')
  const earLength = separateEars ? sizeScrew('ear','Ear attachment screw',hw.thread,earRange.minimum,earRange.maximum,hw.length) : 0
  const fit = p.tolerance
  const centreHalf = right ? (p.centreWidth - fit) / 2 : 0
  const occupied = left.chassis.width + (right?.chassis.width ?? 0) + leftOuter + rightOuter + (right ? p.centreWidth : 0)
  const remaining = rack.usableWidth - occupied
  const leftClear = remaining / 2 + p.offsetX
  const rightClear = remaining / 2 - p.offsetX
  const x0 = -occupied / 2 + p.offsetX
  const x1 = x0 + leftOuter
  const x2 = x1 + left.chassis.width
  const x3 = x2 + (right ? p.centreWidth : 0)
  const x4 = x3 + (right?.chassis.width ?? 0)
  const z0 = rack.installZ / 2
  const y0 = p.frontSetback
  const height = Math.max(left.chassis.height, right?.chassis.height ?? 0)
  const maxDepth = Math.max(left.chassis.depth, right?.chassis.depth ?? 0)
  const lockY = maxDepth + joint.rearPad / 2
  const jointDepth = maxDepth + joint.rearPad
  const railEnd = Math.min(left.chassis.depth, right?.chassis.depth ?? left.chassis.depth, 105) - 4
  const h = p.adapterHeight
  const lockZ = [h / 2 - joint.lockOffset, h / 2 + joint.lockOffset]
  const rearLand = Math.max(lockDiameter,p.rear.ports ? rearScrew.clearance : 0)/2+wall
  const rearWingZ = [lockZ[0]-rearLand,lockZ[1]+rearLand]
  let centreHasChannels = false
  const outerChannels: [number[],number[]] = [[],[]]
  const earWidths = earSpans(p)
  const frontBncAvailable: [boolean, boolean] = [false, false]
  const slotTravel = rackSlotTravel(rack)
  const railHalfX = (rack.railHoleDiameter+slotTravel)/2
  const railRange = rack.railHoleSpacing / 2 + rack.railHoleDiameter / 2
  const earBoltZ = [rack.panelHeight / 2 - 9, rack.panelHeight / 2 + 9]
  const {pocketWidth,projectedHead} = earHardwareEnvelope(hw)
  const minimumWidths = minimumAdapterWidths(p)
  if (p.fabrication === 'cnc') warn('cnc-review', 'CNC review dimensions are for geometric fit. Verify measured mounting points and have the shop review the flange and dovetail before ordering.')
  if (sheet) {
    warn('sheet-review','Sheet ear proof. Verify bend radius, minimum flange, mounting hardware and support with the fabricator before ordering.')
    if (adapterIds.some(id=>p.adapters[id].channels.length)) warn('sheet-channels','Stored coax channels are disabled in sheet metal mode. Route jumpers separately.')
    if (sheet.radius+sheet.thickness > y0) error('sheet-setback','Device setback must clear the outer bend radius.')
  }
  if (rack.purpose === 'bench') warn('bench-envelope', 'Custom bench envelope. Its mounting dimensions differ from a standard 19-inch rack.')
  if (p.interfaceVersion !== INTERFACE) error('interface', 'Unsupported mating interface version.')
  if (rack.panelWidth <= rack.usableWidth || rack.railSpacing >= rack.panelWidth ||
      rack.usableWidth >= rack.railSpacing || rack.panelHeight > rack.unitHeight) {
    error('rack-reference', 'Rack width references and faceplate height are inconsistent.')
  }
  if (leftClear < rack.installX / 2 - 1e-7 || rightClear < rack.installX / 2 - 1e-7) {
    error('width', `Assembly needs ${pretty(occupied + rack.installX)} mm including installation clearance. Check the rear envelope and offset.`)
  }
  if (rack.railSpacing / 2 + railHalfX + wall > rack.panelWidth / 2 ||
      railRange + wall > rack.panelHeight / 2) error('rail-hole-edge', 'Rack holes leave too little material at the flange edge.')
  if (h + rack.installZ > rack.unitHeight || h > Math.min(left.chassis.height, right?.chassis.height ?? Infinity)) {
    error('adapter-height', 'Adapter height exceeds the rack or projects above a chassis.')
  }
  if (!sheet && p.fabrication !== 'cnc' && wall < print.nozzle * 3) error('nozzle-wall', 'Use a wall thickness of at least three nominal nozzle widths.')
  if (separateEars && (hw.clearance <= screwSizes[hw.thread].diameter || hw.headDiameter <= hw.clearance ||
      (hw.retention === 'captive' && hw.nutAF <= hw.clearance) ||
      (hw.retention === 'insert' && hw.insertDiameter <= hw.clearance))) {
    error('ear-hardware', 'Ear screw clearance, head and retention dimensions do not fit the selected thread.')
  }
  if (right && (fit < 0.12 || fit > 0.8)) error('tolerance', 'RF-DT1 allows 0.12 to 0.8 mm tolerance per specified axis.')
  if (right && p.centreWidth < minimumWidths.centre) {
    error('centre-width', `RF-DT1 requires at least ${pretty(minimumWidths.centre)} mm with this wall and fit. Increase the centre width.`)
  }
  if (right && (h / 2 - joint.lockOffset - lockDiameter / 2 < wall || railEnd - joint.railStart < 30 ||
      joint.crown / 2 + fit + wall > h / 2)) {
    error('joint-envelope', 'The centre rail or rear locking screws lack sufficient engagement or edge material.')
  }
  const flat = bnc.flat ?? 0
  const cutoutRadius = bnc.diameter / 2
  const bodyR = bnc.bodyDiameter / 2
  if (bnc.bodyDiameter < bnc.diameter || (bnc.rearDoubleFlat && !flat) || (flat && (flat >= cutoutRadius || flat < cutoutRadius / 2))) {
    error('bnc-spec', 'BNC body clearance must cover the opening. The optional flat is the radial distance from the center to the cut edge.')
  }
  function device(profile: Profile, x: number, id: string) {
    const {width, height, depth} = profile.chassis
    if (height + rack.installZ > rack.unitHeight) {
      const message = `${profile.model} is listed at ${height} mm. Measure the actual installed height against the ${rack.unitHeight} mm envelope.`
      if (profile.roundedHeight && !profile.verification.measured) uncertain('rounded-height', message)
      else error('height', message)
    }
    if (rack.depth !== null && y0 + depth > rack.depth) error('depth', `${profile.model} exceeds the available rack depth.`)
    const availableDepth = rack.depth
    if (availableDepth !== null && profile.connectors?.some(zone=>zone.face==='rear' && y0+depth+zone.projection>availableDepth)) {
      error('connector-depth', `${profile.model} rear connectors and plugs exceed the available rack depth.`)
    }
    if (!profile.orientations.includes('upright')) error('orientation', `${profile.model} does not specify upright mounting.`)
    if (!profile.verification.measured || profile.verification.synthetic) uncertain('profile', `${profile.model}: ${profile.provenance}`)
    if (!profile.frontPanel) uncertain('fascia', `${profile.model}: measure front panel overhang and offset.`)
    if (profile.frontPanel) {
      const f = profile.frontPanel
      const frontX = x + f.x
      const crossesEars = (frontX < x1 || frontX + f.width > x4) && overlaps(y0 + f.y, f.depth, 0, y0)
      const exceedsRearWidth = f.y + f.depth > 0 && (frontX < -rack.usableWidth/2 || frontX+f.width > rack.usableWidth/2)
      if (crossesEars || exceedsRearWidth || frontX < -rack.panelWidth / 2 || frontX + f.width > rack.panelWidth / 2 ||
          z0 + f.z < 0 || z0 + f.z + f.height > rack.unitHeight) {
        error('fascia-envelope', `${profile.model} front panel exceeds the envelope or intersects a rack ear.`)
      }
      parts.push({id: `${id}-fascia`, name: `${profile.model} fascia`, kind: 'device', module: 'rf_box',
        args: [f.width, f.depth, f.height], origin: [frontX, y0 + f.y, z0 + f.z], size: [f.width, f.depth, f.height]})
    }
    parts.push({id, name: `${profile.manufacturer} ${profile.model}`, kind: 'device', module: 'rf_box',
      args: [width, depth, height], origin: [x, y0, z0], size: [width, depth, height]})
  }
  device(left, x1, 'receiver-left')
  if (right) device(right, x3, 'receiver-right')
  const fuselages = parts.filter(part => part.kind === 'device')
  for (const l of fuselages.filter(part => part.id.startsWith('receiver-left'))) {
    for (const r of fuselages.filter(part => part.id.startsWith('receiver-right'))) {
      if (l.origin.every((origin, i) => overlaps(origin, l.size[i], r.origin[i], r.size[i]))) {
        error('device-collision', `${l.name} intersects ${r.name}.`)
      }
    }
  }

  const bounds: Record<AdapterId, [Profile | null, number, number, 1 | -1, number]> = {
    outerLeft: [left, p.leftOuter, x1, -1, 0],
    innerLeft: [right ? left : null, centreHalf, x2, 1, 1],
    innerRight: [right, centreHalf, x3, -1, 2],
    outerRight: [right ?? left, p.rightOuter, x4, 1, 0],
  }
  const labels = {outerLeft: 'Left outer adapter', innerLeft: 'Left centre adapter', innerRight: 'Right centre adapter', outerRight: 'Right outer adapter'}
  function adapter(id: AdapterId) {
    const [profile, width, x, sign, role] = bounds[id]
    if (!profile || (sheet && !role)) return
    const name = labels[id]
    const outerSide = id === 'outerLeft' ? 'left' : 'right'
    const integral = role === 0 && integralEar(p,outerSide)
    const separateEar = role === 0 && !integral
    const wall = separateEar ? print.wall : designWall(p)
    const {depth} = profile.chassis
    const length = role ? jointDepth : depth
    const {options,holes,channels,face:side} = adapterFeatures(p,id)
    const count = sheet ? 0 : options.channels.length
    const fromProfile = options.channelSource === 'profile'
    if (count && fromProfile && channels.length < count) {
      error('cable-profile', `${name}: profile has fewer than ${count} suggested channels for the ${side} side. Enter channel heights manually or update the profile.`)
    }
    if (role && channels.length) centreHasChannels = true
    if (id === 'outerLeft') outerChannels[0] = channels
    if (id === 'outerRight') outerChannels[1] = channels
    if (width < wall * 2) error('adapter-wall', `${name} is too thin for two minimum walls.`)
    const earZ = integral ? [] : earBoltZ.map(z => z - z0)
    if (integral && width < minimumWidths[outerSide]) {
      error('cnc-outer-width', `${name} requires at least ${minimumWidths[outerSide]} mm for the integral bracket review geometry.`)
    }
    if (separateEar && (width < Math.max(pocketWidth,projectedHead) + 2 * wall ||
        earZ.some(z => z < pocketWidth / 2 + wall || z > h - pocketWidth / 2 - wall))) {
      error('ear-pocket', `${name} lacks room for the ${hw.thread} ear fastener and its walls.`)
    }
    const pocketEnd = earSocketDepth(hw)
    if (separateEar && hw.retention === 'metal') uncertain('metal-retention', `${name}: match a metal plate or threaded hardware to the pilot holes before use.`)
    if (separateEar && depth < pocketEnd + wall * 2) error('ear-depth', `${name} is too short for the ear fastener.`)
    if (holes.length === 0) {
      if (options.mode !== 'blank') error('no-holes', `${name} has no mounting coordinates. Select blank mode or provide a pattern.`)
      else uncertain('drill', `${name} is drillable. Locate the existing screws before drilling. Keep clear of the joint, channels and ear hardware.`)
    } else if (holes.some(hole => hole.thread === null || hole.maxInsertion === null)) {
      uncertain('screw-length', `${name}: confirm device threads and maximum screw insertion.`)
    }
    for (const [index, hole] of holes.entries()) {
      const r = Math.max(hole.diameter, hole.head?.diameter ?? 0) / 2
      const label = `${name} hole ${index + 1}`
      if (hole.u - r < wall || hole.u + r > depth - wall || hole.z - r < wall || hole.z + r > h - wall) {
        error('hole-edge', `${label} is outside the supported mounting surface or too close to an edge.`)
      }
      if (hole.head && (hole.head.diameter <= hole.diameter || hole.head.depth > width - wall)) {
        error('head-pocket', `${label} has an incompatible screw head recess.`)
      }
      if (role && !hole.head) error('head-flush', `${label} requires a flush head recess before the centre halves can slide together.`)
      if (role && hole.u - r < railEnd + wall && near(hole.z, h / 2, joint.crown / 2 + fit + r + wall)) {
        error('hole-joint', `${label} intersects the dovetail zone.`)
      }
      if (separateEar && hole.u - r < pocketEnd + wall && earZ.some(z => near(z, hole.z, r + pocketWidth / 2 + wall))) {
        error('hole-ear', `${label} intersects the ear fastener.`)
      }
      for (const previous of holes.slice(0, index)) {
        const otherR = Math.max(previous.diameter, previous.head?.diameter ?? 0) / 2
        if (Math.hypot(hole.u - previous.u, hole.z - previous.z) < r + otherR + wall) error('hole-spacing', `${label} is too close to another mounting hole.`)
      }
      if (!role && !hole.head) uncertain('head-projection', `${label}: verify that the screw head clears the rack rail. Use a flush screw or add installation clearance.`)
    }
    if (channels.length) {
      if (channel.width < channel.diameter + 0.5 || channel.depth < channel.diameter + 0.5) {
        error('cable-fit', 'Cable channels need at least 0.5 mm diametric and depth clearance.')
      }
      if (channel.width < 2 || width - channel.depth < wall) error('cable-wall', `${name} lacks a wall behind the channel. Route cable separately.`)
      if (depth < 8) error('cable-depth', `${name} is too short for rounded channel entries.`)
      if (!profile.vents) uncertain('cable-vents', `${name}: measure ventilation and cable entry/exit paths. Verify a ${channel.bendRadius} mm bend radius against the selected RG316 cable.`)
    }
    const flare = channel.width / 2 + 0.65
    for (const [index, z] of channels.entries()) {
      if (z < wall + flare || z > h - wall - flare || channels.slice(0, index).some(other => near(z, other, 2 * flare + wall))) {
        error('cable-edge', `${name} channel is too near an edge or the other channel.`)
      }
      if ((role === 2 && width - channel.depth - joint.rise < wall &&
          near(z, h / 2, joint.crown / 2 + fit + flare + wall)) ||
          (separateEar && width / 2 - Math.max(pocketWidth,projectedHead) / 2 - channel.depth < wall &&
          earZ.some(zBolt => near(zBolt, z, Math.max(pocketWidth,projectedHead) / 2 + flare + wall)))) {
        error('cable-hardware', `${name} channel intersects the joint or ear fastener zone.`)
      }
      if (holes.some(hole => near(hole.z, z, Math.max(hole.diameter, hole.head?.diameter ?? 0) / 2 + flare + wall))) {
        error('cable-hole', `${name} channel crosses a device screw.`)
      }
      const lockHardwareDiameter = Math.max(lockDiameter,centreScrew.head,centreScrew.nutAF/Math.cos(Math.PI/6))
      if (role && lockZ.some(zBolt => near(z, zBolt, channel.width / 2 + lockHardwareDiameter / 2 + wall))) {
        error('cable-lock', `${name} channel crosses the rear locking screws.`)
      }
      if (role && p.rear.enabled && overlaps(z - flare, 2 * flare, rearWingZ[0], rearWingZ[1] - rearWingZ[0])) {
        error('cable-wing', `${name} exit needs a height above or below the rear bracket wings.`)
      }
    }
    for (const zone of [...profile.vents ?? [], ...profile.connectors ?? []].filter(zone => zone.face === side)) {
      if (zone.u < depth && zone.z < h) error('side-keepout', `${name} covers a measured side ventilation or connector keepout.`)
    }
    const ribbed = options.reinforced && p.fabrication !== 'cnc' && !role && holes.length > 0 && channels.length === 0
    if (options.reinforced && !ribbed) warn('ribs-disabled', `${name}: keeping solid material around the unmeasured drill area, the joint or cable paths.`)
    const args: Value[] = [
      width, length, h, role, fit, railEnd, lockY, lockZ, lockDiameter, [joint.rise, joint.root, joint.crown, joint.railStart],
      holeValues(holes), channels, channel.width, channel.depth, wall, ribbed,
      earZ, hw.clearance, hw.retention, hw.nutAF, hw.nutDepth, hw.nutAngle, hw.insertDiameter, hw.insertDepth,
    ]
    parts.push({id, name, kind: 'printed', module: 'rf_adapter', args, origin: [x,y0,z0],
      size: [width + (role === 1 ? joint.rise : 0),length,h], sign, export: true})
    for (const [index,hole] of holes.entries()) {
      if (!hole.thread) continue
      const metric = /^M([0-9]+(?:\.[0-9]+)?)/i.exec(hole.thread)
      const diameter = Math.min(metric ? Number(metric[1]) : hole.diameter, hole.diameter)
      const depth = Math.max(0,hole.head?.depth ?? 0)
      const tapered = !!hole.head?.angle
      screw(`${id}-device-screw-${index+1}`, `${name} chassis screw reference`,
        [x+sign*(width-depth),y0+hole.u,z0+hole.z],
        {axis:'x',direction:sign===1 ? -1 : 1,diameter,length:width-depth+Math.min(hole.maxInsertion ?? 3,3),
          head:hole.head?.diameter ?? diameter*1.75,headHeight:depth || diameter*0.6,tapered},id)
    }
    if (holes.length) parts.push({id: `${id}-template`, name: `${name} drilling template`, kind: 'printed',
      module: 'rf_template', args: [depth,h,holeValues(holes)], origin: [x,y0,z0], size: [0,0,0], sign, export: true})
    for (const [index, z] of channels.entries()) {
      parts.push({id: `${id}-cable-${index + 1}`, name: `${name} RG316`, kind: 'rf', module: 'rf_cable',
        args: [length + (role ? 0 : y0), channel.diameter], origin: [x + sign * channel.diameter / 2, role ? y0 : 0,z + z0],
        size: [channel.diameter,length + (role ? 0 : y0),channel.diameter]})
    }
  }
  adapterIds.forEach(adapter)

  function ear(options: Ear, index: 0 | 1, x: number, adapterW: number, sign: 1 | -1) {
    const thickness = sheet?.thickness ?? options.thickness
    const bend = sheet ? thickness+sheet.radius : 0
    const integral = !!sheet || integralEar(p,index ? 'right' : 'left')
    const wall = earWall(p,index ? 'right' : 'left')
    const name = index ? right ? 'Right rack ear' : 'Right blanking panel' : 'Left rack ear'
    const width = earWidths[index]
    const railX = sign * (sign * rack.railSpacing / 2 - x)
    const bossX = adapterW / 2
    const sideEdge = Math.max(adapterW,bend)
    const bncX = (sideEdge + railX - railHalfX) / 2
    if (thickness > y0 || (!sheet && thickness < wall)) error('ear-thickness', `${name} thickness must be between the wall and device setback.`)
    if (railX - railHalfX - wall < sideEdge ||
        railX + railHalfX + wall > width ||
        (!integral && earBoltZ.some(z => z < projectedHead / 2 + wall || z > rack.panelHeight - projectedHead / 2 - wall))) {
      error('ear-width', `${name} cannot fit the rail and adapter hardware with the required edge material.`)
    }
    if (!integral && seat.depth >= thickness - wall) error('ear-head', `${name} is too thin for the specified ear screw recess.`)
    if (!sheet && options.kind === 'metal') {
      uncertain('metal-ear', `${name}: match the hole pattern and setback against your metal ear or fabrication drawing.`)
      if (outerChannels[index].length) uncertain('metal-ear-cable', `${name}: the metal ear must have matching front edge cable reliefs or use a separate cable route.`)
    }
    const bncGlobalX = x + sign * bncX
    frontBncAvailable[index] = thickness <= bnc.maxPanel && bncX - bodyR - wall >= sideEdge &&
      bncX + bodyR + wall <= width && rack.panelHeight / 2 >= bodyR + wall &&
      Math.abs(bncGlobalX) + bodyR <= rack.usableWidth / 2 &&
      !near(bncX, railX, bodyR + railHalfX + wall)
    if (options.frontBnc) {
      if (!frontBncAvailable[index]) {
        error('front-bnc', `${name} cannot clear the BNC body, rail hardware and panel thickness.`)
      } else {
        uncertain('front-bnc-clearance', `${name}: verify the actual bulkhead, RF plug and bend clearance behind the rail.`)
        parts.push({id: `front-bnc-${index}`, name: 'Front BNC bulkhead envelope', kind: 'metal', module: 'rf_bulkhead',
          args: [bnc.bodyDiameter,bnc.diameter,flat,thickness,3,13,sign],
          attachedTo:index ? right ? 'ear-right' : 'blanking-panel' : 'ear-left',
          origin: [x + sign * bncX,-3,rack.panelHeight/2], size: [bnc.bodyDiameter,thickness+16,bnc.bodyDiameter]})
      }
    }
    if (width > 110 && (sheet || options.kind === 'printed')) warn('wide-ear', integral ? `${name} has a long flange. Confirm stock size and support the receiver on a shelf.` : `${name} has a long span. Use a shelf and consider a metal flange.`)
    const id = index ? right ? 'ear-right' : 'blanking-panel' : 'ear-left'
    const rackZ = [rack.panelHeight/2-rack.railHoleSpacing/2,rack.panelHeight/2+rack.railHoleSpacing/2]
    const faceHoles: NonNullable<Part['faceHoles']> = rackZ.map(z=>({x:railX,z,diameter:rack.railHoleDiameter,travel:slotTravel,depth:thickness}))
    if (!integral) faceHoles.push(...earBoltZ.map(z=>({x:bossX,z,diameter:hw.clearance,travel:0,depth:thickness,
      ...(seat.depth>0 ? {seat:{depth:seat.depth,diameter:hw.headDiameter,tapered:!!seat.angle}} : {})})))
    if (options.frontBnc) faceHoles.push({x:bncX,z:rack.panelHeight/2,diameter:bnc.diameter,travel:0,depth:thickness,flat})
    const rackDiameter = Math.min(6,rack.railHoleDiameter*0.9)
    for (const [hole,z] of rackZ.entries()) {
      screw(`${id}-rack-screw-${hole+1}`, `${name} rack screw reference`,[x+sign*railX,0,z],
        {axis:'y',direction:1,diameter:rackDiameter,length:thickness+6,head:rackDiameter*1.8,headHeight:2.8},id)
    }
    if (!integral) for (const [hole,z] of earBoltZ.entries()) {
      const headHeight = seat.angle ? seat.depth : Math.min(screwSizes[hw.thread].diameter,3)
      const headBase = seat.angle ? seat.depth : seat.bearingOffset
      screw(`${id}-join-screw-${hole+1}`, `${name} attachment screw reference`,
        [x+sign*bossX,headBase,z],
        {axis:'y',direction:1,diameter:screwSizes[hw.thread].diameter,length:Math.max(0.1,earLength-(seat.angle ? seat.depth : 0)),
          head:hw.headDiameter,headHeight,tapered:!!seat.angle},id)
    }
    if (sheet) {
      const adapter = index ? 'outerRight' : 'outerLeft'
      const {device,holes,options:mounting,face,owner} = adapterFeatures(p,adapter)
      if (!device) return
      const depth = device.chassis.depth
      const leg = y0 + (holes.length ? Math.min(depth,Math.max(35,...holes.map(hole=>hole.u+Math.max(hole.diameter,mounting.countersink?.diameter ?? 0)/2+wall+4))) : depth)
      const seat = mounting.countersink
      const sideHoles = holes.map(hole=>[y0+hole.u,z0+hole.z,hole.diameter,
        ...(seat && hole.head ? [seat.diameter,hole.head.depth,seat.angle] : [])])
      if (width < Math.max(9.5,2*bend) || leg < Math.max(9.5,2*bend)) {
        error('sheet-flange',`${name}: a leg is too short for the assumed 9.5 mm minimum flange and selected bend radius.`)
      }
      if (!holes.length) {
        if (mounting.mode==='blank') uncertain('sheet-drill',`${name}: blank side leg. Measure the existing chassis holes before drilling or ordering.`)
        else error('sheet-holes',`${name}: provide a side mounting pattern or choose a drillable blank.`)
        if (seat) uncertain('sheet-seat-blank',`${name}: verify the chosen flat-head screw and gauge before cutting the countersink. The blank side leg has no mounting holes.`)
      }
      if (holes.length) uncertain('sheet-screw',seat
        ? `${name}: verify the ${seat.angle}° flat-head screw dimensions and safe chassis insertion. The recess is cut from the exposed side.`
        : `${name}: check screw insertion and actual head projection against the configured ${sheet.screwProjection} mm allowance.`)
      for (const [i,[y,z,d,head,depth]] of sideHoles.entries()) {
        const r = Math.max(d,head ?? 0)/2+wall
        if (seat && (depth<=0 || depth>thickness-0.4+1e-7)) {
          error('sheet-countersink',`${name}: chassis hole ${i+1} requires a head wider than the hole and at least 0.4 mm of straight bore below the countersink. Check the head size or use thicker sheet.`)
        }
        if (y-r < Math.max(bend,y0) || y+r > leg || z-r < z0 || z+r > Math.min(rack.panelHeight,z0+device.chassis.height)) {
          error('sheet-hole-edge',`${name}: chassis hole ${i+1} is too close to an edge or the bend.`)
        }
        if (sideHoles.slice(0,i).some(([oy,oz,od,oh])=>Math.hypot(y-oy,z-oz)<(Math.max(d,head ?? 0)+Math.max(od,oh ?? 0))/2+wall)) {
          error('sheet-hole-spacing',`${name}: chassis holes leave insufficient material between openings.`)
        }
      }
      for (const [i,hole] of holes.entries()) {
        if (!hole.thread || (!seat && !sheet.screwProjection)) continue
        const metric = /^M([0-9]+(?:\.[0-9]+)?)/i.exec(hole.thread)
        const diameter = Math.min(metric ? Number(metric[1]) : hole.diameter,hole.diameter)
        const depth = seat ? Math.max(0,hole.head?.depth ?? 0) : 0
        screw(`${id}-device-screw-${i+1}`,`${name} chassis screw reference`,
          [x+sign*(thickness-depth),y0+hole.u,z0+hole.z],
          {axis:'x',direction:sign===1 ? -1 : 1,diameter,length:Math.max(0.1,thickness-depth+Math.min(hole.maxInsertion ?? 3,3)),
            head:seat?.diameter ?? hole.head?.diameter ?? diameter*1.75,headHeight:seat ? depth : sheet.screwProjection,tapered:!!seat},id)
      }
      for (const zone of [...device.vents ?? [],...device.connectors ?? []].filter(zone=>zone.face===face)) {
        if (zone.u<leg-y0 && zone.z<rack.panelHeight-z0) error('sheet-keepout',`${name}: side leg covers a measured vent or connector.`)
      }
      const fascia = fuselages.find(part=>part.id===`receiver-${owner}-fascia`)
      if (fascia && overlaps(Math.min(x,x+sign*thickness),thickness,fascia.origin[0],fascia.size[0]) &&
          overlaps(bend,leg-bend,fascia.origin[1],fascia.size[1])) error('sheet-fascia',`${name}: side leg intersects the front panel overhang.`)
      parts.push({id,name:'Sheet metal '+name.toLowerCase(),faceHoles,kind:'metal',module:'rf_sheet_ear',
        args:[width,rack.panelHeight,thickness,sheet.radius,leg,railX,rack.railHoleSpacing,rack.railHoleDiameter,
          slotTravel,options.frontBnc ? bncX : null,bnc.diameter,flat,sideHoles],
        origin:[x,0,0],size:[width,leg,rack.panelHeight],sign,export:true})
      return
    }
    parts.push({id, name, faceHoles, kind: options.kind === 'printed' ? 'printed' : 'metal',
      module: 'rf_ear', args: [width,rack.panelHeight,thickness,y0,adapterW,bossX,integral ? [] : earBoltZ,hw.clearance,hw.headDiameter,integral ? 0 : seat.depth,
        railX,rack.railHoleSpacing,rack.railHoleDiameter, options.frontBnc ? bncX : null,bnc.diameter,flat,
        outerChannels[index].map(z => z + z0),channel.width,channel.depth,slotTravel,integral ? 0 : seat.angle],
      origin: [x,0,0], size: [width,y0,rack.panelHeight], sign, export: options.kind === 'printed'})
  }
  ear(p.leftEar, 0, x1, leftOuter, -1)
  ear(p.rightEar, 1, x4, rightOuter, 1)
  if (p.frontCentre) error('centre-rf', 'RF-DT1 occupies the centre barrel space. Use a wide rack ear or a separate rack panel for BNC bulkheads.')
  if (right) {
    const wings = p.rear.enabled ? Math.max(3, wall * 2) : 0
    const grip = p.centreWidth + wings * 2
    const maxLength = rack.usableWidth/2 - (x2-wings)
    const length = sizeScrew('centre','Centre lock screw',centreScrew.thread,
      throughMinimum(centreScrew.thread,grip),maxLength,centreScrew.length)
    const headHeight = Math.min(centreScrew.diameter,3)
    for (const [index, z] of lockZ.entries()) {
      const id = `lock-${index + 1}`
      screw(id,`Centre ${centreScrew.thread} through bolt`,[x2-wings,y0+lockY,z0+z],
        {axis:'x',direction:1,diameter:centreScrew.diameter,length,head:centreScrew.head,headHeight},'innerLeft')
      parts.push({id:id+'-nut',name:`Centre ${centreScrew.thread} nut`,kind:'metal',module:'rf_reference_nut',
        args:[centreScrew.nutAF,centreScrew.nutDepth,centreScrew.diameter],
        origin:[x2+p.centreWidth+wings,y0+lockY,z0+z],size:[0,0,0],attachedTo:'innerRight'})
    }
    if (rack.depth !== null && y0 + jointDepth > rack.depth) error('joint-depth', 'The locking tail exceeds the selected rack depth.')
  }
  if (p.rear.enabled) {
    const {ports, setback, thickness, strainRelief} = p.rear
    const rearY = maxDepth + setback
    const wing = Math.max(3,wall * 2)
    const panelT = ports ? p.rear.panelThickness ?? 2.5 : 0
    const plugDepth = bnc.rearPlugDepth ?? 20
    const toolR = Math.max(bodyR,(bnc.rearToolDiameter ?? 24)/2)
    const carrierHalf = p.centreWidth / 2 + wing + (ports ? wall : wall + 4)
    const bracketHalf = !ports && strainRelief ? Math.max(15,carrierHalf) : carrierHalf
    const plateHalfH = Math.max(bodyR+wall,joint.lockOffset+Math.max(lockDiameter,rearScrew.head)/2+wall+1)
    const plateZ = h/2 - plateHalfH
    const panelBoltZ = lockZ.map(z=>z-plateZ)
    const portPitch = 2 * toolR + 2 * wall
    const firstPort = bracketHalf + toolR + wall
    const offsets = Array.from({length:ports},(_,i) => (i % 2 === 0 ? 1 : -1) * (firstPort + Math.floor(i/2)*portPitch))
      .sort((a,b)=>a-b)
    const plateHalfW = Math.max(bracketHalf,...offsets.map(offset=>Math.abs(offset)+bodyR+wall))
    const portX = offsets.map(offset=>plateHalfW+offset)
    const centreX = x2 + p.centreWidth/2
    const rearX = centreX - (ports ? plateHalfW : bracketHalf)
    const rearWidth = 2 * (ports ? plateHalfW : bracketHalf)
    const bracketStart = lockY - 5
    const plateY = rearY + thickness
    const bracketZ = ports ? rearWingZ[0] : 0
    const bracketHeight = ports ? rearWingZ[1]-bracketZ : h
    if (!right) error('rear-single', 'The rear bracket needs both centre adapters.')
    if (setback < joint.rearPad + wall * 2 || thickness < wall) {
      error('rear-bnc', 'The rear carrier lacks support material or space behind the locking tail.')
    }
    if (ports && (panelT < wall || panelT > bnc.maxPanel || z0 + plateZ < 0 ||
        z0 + plateZ + 2*plateHalfH > rack.unitHeight ||
        z0 + h/2-toolR < 0 || z0+h/2+toolR > rack.unitHeight)) {
      error('rear-panel', 'The bolt-on BNC plate needs enough material and wrench space. Check its thickness against the connector’s maximum panel thickness and rack height.')
    }
    const panelTool = Math.max(8,rearScrew.nutAF+2.3)
    if (ports && (p.centreWidth < panelTool-1e-7 ||
        lockZ[1]-lockZ[0] < rearScrew.head+wall ||
        bracketHeight / 2 - joint.lockOffset < rearScrew.clearance/2+wall-1e-7)) {
      error('rear-panel-fastener', `The rear plate needs a ${pretty(panelTool)} mm centre tool opening and enough material around both attachment holes.`)
    }
    if (ports && plateY - plugDepth < maxDepth) error('rear-plug', 'Increase the setback to clear the inboard BNC plugs behind the receivers.')
    if (rearX < -rack.usableWidth / 2 || rearX + rearWidth > rack.usableWidth / 2 ||
        offsets.some(offset=>Math.abs(centreX+offset)+toolR > rack.usableWidth/2)) error('rear-width', 'The rear plate or carrier exceeds the chassis envelope.')
    const reach = ports ? plugDepth+channel.bendRadius : 0
    if (rack.depth !== null && y0 + plateY + panelT + reach > rack.depth) error('rear-depth', 'Rear carrier, plate, connector and cable allowance exceed rack depth.')
    if (ports && setback < plugDepth + channel.bendRadius) warn('rear-bend', 'Check the inboard BNC plugs and cable bends against the actual setback.')
    if (centreHasChannels && setback - joint.rearPad < channel.bendRadius + channel.diameter) {
      error('cable-rear-bend', 'Increase rear setback to leave the configured bend radius and cable diameter behind the centre adapter outlets.')
    }
    const receiverOffsets = [[left,x1],[right,x3]] as const
    for (const [profile,x] of receiverOffsets) {
      if (!profile) continue
      if (!profile.connectors || !profile.vents) uncertain('rear-clearance', `${profile.model}: map rear connectors, ventilation and installed plugs before using a rear bracket.`)
      for (const zone of [...profile.connectors ?? [], ...profile.vents ?? []].filter(zone=>zone.face==='rear')) {
        const zoneEnd = profile.chassis.depth+zone.projection
        const zoneX = x + zone.u
        const atPlate = ports && zoneEnd > plateY && overlaps(zoneX,zone.width,rearX,rearWidth) &&
          overlaps(zone.z,zone.height,plateZ,2*plateHalfH)
        const atPort = ports && zoneEnd > plateY-plugDepth && offsets.some(offset=>
          overlaps(zoneX,zone.width,centreX+offset-bodyR,2*bodyR) && overlaps(zone.z,zone.height,h/2-bodyR,2*bodyR))
        const atBridge = zoneEnd > rearY && overlaps(zoneX,zone.width,centreX-bracketHalf,2*bracketHalf) &&
          overlaps(zone.z,zone.height,bracketZ,bracketHeight)
        const atWing = zoneEnd > bracketStart && overlaps(zone.z,zone.height,rearWingZ[0],rearWingZ[1]-rearWingZ[0]) &&
          (overlaps(zoneX,zone.width,x2-wing,wing) || overlaps(zoneX,zone.width,x2+p.centreWidth,wing))
        if (atPlate || atPort || atBridge || atWing) error('rear-keepout', `${profile.model} rear keepout intersects the carrier, plate or BNC plug allowance.`)
      }
    }
    parts.push({id:'rear-bracket',name:ports ? 'Compact rear plate carrier' : 'Rear joining bracket',kind:'printed',
      module:'rf_rear',args:[2*bracketHalf,bracketHeight,thickness,rearY-bracketStart,p.centreWidth,wing,
        rearWingZ.map(z=>z-bracketZ),lockY-bracketStart,lockZ.map(z=>z-bracketZ),lockDiameter,
        [],bnc.diameter,flat,!ports && strainRelief,ports ? lockZ.map(z=>z-bracketZ) : [],rearScrew.clearance],
      origin:[centreX-bracketHalf,y0+bracketStart,z0+bracketZ],
      size:[2*bracketHalf,rearY-bracketStart+thickness,bracketHeight],export:true})
    if (ports) {
      const grip = panelT+thickness
      const length = sizeScrew('rear','Rear plate screw',rearScrew.thread,
        throughMinimum(rearScrew.thread,grip),grip+setback-joint.rearPad-wall,rearScrew.length)
      for (const [hole,z] of lockZ.entries()) {
        screw(`rear-bnc-panel-screw-${hole+1}`,'Rear plate attachment screw reference',[centreX,y0+plateY+panelT,z0+z],
          {axis:'y',direction:-1,diameter:rearScrew.diameter,length,head:rearScrew.head,headHeight:Math.min(rearScrew.diameter,3)},'rear-bnc-panel')
      }
      uncertain('rear-panel-hardware', 'Verify the selected 50-ohm BNC jack-to-jack bulkhead cutout, flats, thread length and nut tool against its drawing. Mount the bulkheads on the removable plate before installing the carrier.')
      parts.push({id:'rear-bnc-panel',name:'Removable rear BNC mounting plate',kind:'printed',
        module:'rf_bnc_panel',faceHoles:[
          ...panelBoltZ.map(z=>({x:rearWidth/2,z,diameter:rearScrew.clearance,travel:0,depth:panelT})),
          ...portX.map(x=>({x,z:plateHalfH,diameter:bnc.diameter,travel:0,depth:panelT,flat,doubleFlat:bnc.rearDoubleFlat})),
        ],args:[rearWidth,2*plateHalfH,panelT,panelBoltZ,rearScrew.clearance,portX,bnc.diameter,flat,
          bnc.rearDoubleFlat ?? false,strainRelief],
        origin:[rearX,y0+plateY,z0+plateZ],size:[rearWidth,panelT,2*plateHalfH],export:true})
    }
    for (let i=0;i<ports;i++) {
      parts.push({id:`rear-bnc-${i+1}`,name:'Rear BNC bulkhead envelope',kind:'metal',module:'rf_bulkhead',
        args:[bnc.bodyDiameter,bnc.diameter,flat,panelT,plugDepth,plugDepth,1,bnc.rearDoubleFlat ?? false],
        attachedTo:'rear-bnc-panel',origin:[centreX+offsets[i],y0+plateY-plugDepth,z0+h/2],
        size:[bnc.bodyDiameter,panelT+2*plugDepth,bnc.bodyDiameter]})
    }
  }
  if (rack.depth === null) uncertain('rack-depth', 'Measure usable rack depth, connector projection and rear service room.')
  if (left.verification.synthetic || right?.verification.synthetic) uncertain('synthetic', 'This project contains a synthetic test fixture.')
  for (const part of parts.filter(part => (part.module === 'rf_adapter' || part.module === 'rf_rear') && part.size[0] > 0)) {
    const end = part.origin[0] + (part.sign ?? 1) * part.size[0]
    const a = Math.min(part.origin[0],end)
    const b = Math.max(part.origin[0],end)
    for (const f of fuselages.filter(fuselage => fuselage.id.endsWith('-fascia'))) {
      if (overlaps(a,b-a,f.origin[0],f.size[0]) &&
          overlaps(part.origin[1],part.size[1],f.origin[1],f.size[1]) &&
          overlaps(part.origin[2],part.size[2],f.origin[2],f.size[2])) error('adapter-fascia', `${part.name} intersects ${f.name}.`)
    }
  }
  const canExport = !issues.some(i => i.severity === 'error' || (i.severity === 'unverified' && !p.experimental))
  return {parts,issues,occupied,remaining,leftClear,rightClear,earWidths,frontBncAvailable,joiningScrews,centreHalf,height,canExport}
}
