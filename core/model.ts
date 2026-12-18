import { version } from '../package.json' with { type: 'json' }
import { countersinkDepth, screwSizes } from './fasteners.ts'
import type { Countersink, HeadStyle, ScrewThread, ThroughScrew } from './fasteners.ts'

export const INTERFACE = 'RF-DT1'
export const GENERATOR = version

export type Side = 'left' | 'right' | 'rear' | 'front'
export type Vec = [number, number, number]
export type Hole = {
  u: number
  z: number
  diameter: number
  thread: string | null
  maxInsertion: number | null
  head: { diameter: number; depth: number; angle?:82|90 } | null
}
export type Dimensions = { width: number; height: number; depth: number }
export type Zone = { face: Side; u: number; z: number; width: number; height: number; projection: number }
export type Profile = {
  schemaVersion: 1
  id: string
  revision: number
  manufacturer: string
  model: string
  category: string
  chassis: Dimensions
  roundedHeight: boolean
  frontPanel: (Dimensions & { x: number; y: number; z: number }) | null
  massKg: number | null
  mounts: Record<'left' | 'right' | 'rear', Hole[] | null>
  cableChannelZ?: Record<'left' | 'right', number[] | null>
  connectors: Zone[] | null
  vents: Zone[] | null
  recesses: Zone[] | null
  antennas: { count: number; connector: string | null; location: Side } | null
  orientations: ('upright' | 'inverted')[]
  sources: { url: string; title: string }[]
  provenance: string
  verification: Record<'preliminary' | 'measured' | 'cadFit' | 'testPrinted' | 'fitTested' | 'mechanicallyTested' | 'synthetic', boolean>
}

export const adapterIds = ['outerLeft', 'innerLeft', 'innerRight', 'outerRight'] as const
export type AdapterId = typeof adapterIds[number]
export type AdapterOptions = { mode: 'blank' | 'profile' | 'custom'; holes: Hole[]; channels: number[]; channelSource?: 'manual' | 'profile'; reinforced: boolean; countersink?: Countersink }
export type Ear = { kind: 'printed' | 'metal'; thickness: number; frontBnc: boolean; attachment?: 'auto' | 'screwed' | 'integral' }
export type Hardware = {
  thread: ScrewThread
  headStyle?: HeadStyle
  length?: number
  clearance: number; nutAF: number; nutDepth: number; nutAngle: 0 | 30
  headDiameter: number; headDepth: number
  retention: 'captive' | 'insert' | 'metal'
  insertDiameter: number; insertDepth: number
}
export type SheetEar = {thickness:number; radius:number; screwProjection:number}
export const defaultSheetEar: SheetEar = {thickness:1.5,radius:1.5,screwProjection:2}
export function sheetEar(p: Project) { return p.sheet ?? defaultSheetEar }
export function outerWidths(p: Project): [number,number] {
  if (p.fabrication !== 'sheet') return [p.leftOuter,p.rightOuter]
  const sheet = sheetEar(p)
  const width = sheet.thickness+sheet.screwProjection
  return [width,width]
}
export type Project = {
  schemaVersion: 1
  fabrication?: 'cnc' | 'proof' | 'sheet'
  sheet?: SheetEar
  antennaTargets?: Partial<Record<'left' | 'right', 'front' | 'rear'>>
  interfaceVersion: string
  rack: {
    purpose?: 'bench'
    panelWidth: number; railSpacing: number; unitHeight: number; panelHeight: number
    usableWidth: number; depth: number | null; railHoleSpacing: number; railHoleDiameter: number; railSlotTravel?: number
    installX: number; installZ: number
  }
  left: Profile; right: Profile | null
  leftOuter: number; rightOuter: number; centreWidth: number; tolerance: number
  leftEar: Ear; rightEar: Ear
  frontSetback: number
  hardware: Hardware
  fasteners?: {centre?: ThroughScrew; rear?: ThroughScrew}
  adapterHeight: number
  offsetX: number
  adapters: Record<AdapterId, AdapterOptions>
  channel: { width: number; depth: number; diameter: number; bendRadius: number }
  bnc: { diameter: number; flat: number | null; bodyDiameter: number; maxPanel: number; rearToolDiameter?: number; rearPlugDepth?: number; rearDoubleFlat?: boolean }
  frontCentre: boolean
  rear: { enabled: boolean; ports: 0 | 1 | 2 | 3 | 4; setback: number; thickness: number; strainRelief: boolean; panelThickness?: number }
  print: { material: 'PETG' | 'ASA' | 'nylon'; nozzle: number; wall: number }
  experimental: boolean
}

export function adapterMount(p: Project, id: AdapterId) {
  const owner = id === 'outerLeft' || id === 'innerLeft' || (id === 'outerRight' && !p.right) ? 'left' : 'right'
  const device = id === 'innerLeft' && !p.right ? null : p[owner]
  const face: 'left' | 'right' = id === 'outerLeft' || id === 'innerRight' ? 'left' : 'right'
  return {device,face,owner}
}

export function adapterFeatures(p: Project, id: AdapterId) {
  const {device,face,owner} = adapterMount(p,id)
  const options = p.adapters[id]
  const pattern = options.mode === 'profile' ? device?.mounts[face] ?? [] : options.mode === 'custom' ? options.holes : []
  const countersink = options.countersink
  const holes: Hole[] = countersink ? pattern.map(hole=>({...hole,head:{
    ...countersink,depth:countersinkDepth(countersink.diameter,hole.diameter,countersink.angle),
  }})) : pattern
  const offsets = device?.cableChannelZ?.[face] ?? []
  const channels = p.fabrication === 'sheet' ? [] : options.channelSource === 'profile' ? offsets.slice(0,options.channels.length) : options.channels
  return {device,face,owner,options,holes,channels,offsets}
}

const oneUnit = {unitHeight: 44.45, panelHeight: 43.66, railHoleSpacing: 31.75, railHoleDiameter: 7.2}
export const rackSizes = ['19-inch','10-inch'] as const
export type RackSize = typeof rackSizes[number]
const rackDimensions = {
  '19-inch': {...oneUnit,panelWidth: 482.6,railSpacing: 465.1,usableWidth: 449},
  '10-inch': {...oneUnit,panelWidth: 254,railSpacing: 236.5,usableWidth: 220},
}

export function rackEnvelope(size: RackSize): Project['rack'] {
  return {...rackDimensions[size],depth: null,installX: 1,installZ: 0.2}
}

export function rackSizeOf(rack: Project['rack']): RackSize | 'custom' {
  if (rack.purpose === 'bench') return 'custom'
  return rackSizes.find(size => {
    const dimensions = rackDimensions[size]
    return (Object.keys(dimensions) as (keyof typeof dimensions)[]).every(key => rack[key] === dimensions[key])
  }) ?? 'custom'
}

export function threadHardware(thread: Hardware['thread']): Hardware {
  const spec = screwSizes[thread]
  return {thread, clearance: thread==='M3' ? 3.3 : spec.clearance, nutAF:spec.nutAF, nutDepth:spec.nutDepth,
    nutAngle:0,headDiameter:spec.head,headDepth:0,
    retention:'captive',insertDiameter:spec.insertDiameter,insertDepth:spec.insertDepth}
}
export function defaultProject(left: Profile, right: Profile | null): Project {
  const ear = (): Ear => ({kind: 'printed', thickness: 6, frontBnc: false})
  const adapter = (): AdapterOptions => ({mode: 'blank', holes: [], channels: [], reinforced: false})
  return {
    schemaVersion: 1, interfaceVersion: INTERFACE, left, right,
    rack: rackEnvelope('19-inch'),
    leftOuter: 10, rightOuter: 10, centreWidth: 13.7, tolerance: 0.3, leftEar: ear(), rightEar: ear(),
    frontSetback: 6, hardware: threadHardware('M3'), adapterHeight: 38, offsetX: 0,
    adapters: {outerLeft: adapter(), innerLeft: adapter(), innerRight: adapter(), outerRight: adapter()},
    channel: {width: 3.4, depth: 3, diameter: 2.5, bendRadius: 25},
    bnc: {diameter: 13, flat: null, bodyDiameter: 18, maxPanel: 5},
    frontCentre: false, rear: {enabled: false, ports: 0, setback: 46, thickness: 4, strainRelief: false},
    print: {material: 'PETG', nozzle: 0.4, wall: 1.6}, experimental: true,
  }
}
export function customProfile(): Profile {
  return {
    schemaVersion: 1, revision: 1, id: 'custom-receiver', manufacturer: 'Custom', model: 'Receiver',
    category: 'wireless receiver', chassis: {width: 197, height: 42, depth: 150}, roundedHeight: false,
    frontPanel: null, massKg: null, mounts: {left: null, right: null, rear: null},
    cableChannelZ: {left:null,right:null}, connectors: null, vents: null, recesses: null, antennas: null, orientations: ['upright'], sources: [],
    provenance: 'User supplied values. Confirm dimensions and mounting features independently.',
    verification: {preliminary: true, measured: false, cadFit: false, testPrinted: false, fitTested: false,
      mechanicallyTested: false, synthetic: false},
  }
}
