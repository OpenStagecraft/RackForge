import type { Hardware } from './model.ts'

export const screwSizes = {
  M3: {diameter:3, clearance:3.4, pitch:.5, pilot:2.5, nutAF:5.7, nutDepth:2.7, head:6, flatHead:6.72, insertDiameter:4.2, insertDepth:5},
  M4: {diameter:4, clearance:4.5, pitch:.7, pilot:3.3, nutAF:7.2, nutDepth:3.4, head:7.8, flatHead:8.96, insertDiameter:5.5, insertDepth:6},
  M5: {diameter:5, clearance:5.5, pitch:.8, pilot:4.2, nutAF:8.2, nutDepth:4.4, head:9.5, flatHead:11.2, insertDiameter:6.4, insertDepth:7},
  '#4-40': {diameter:2.845, clearance:3.2, pitch:.635, pilot:2.261, nutAF:6.5, nutDepth:2.5, head:5.8, flatHead:5.6, insertDiameter:4.1, insertDepth:5},
  '#6-32': {diameter:3.505, clearance:3.9, pitch:.79375, pilot:2.705, nutAF:8.1, nutDepth:2.9, head:7, flatHead:6.9, insertDiameter:4.8, insertDepth:6},
  '#8-32': {diameter:4.166, clearance:4.6, pitch:.79375, pilot:3.454, nutAF:9.7, nutDepth:3.4, head:8.3, flatHead:8.2, insertDiameter:5.6, insertDepth:6},
} as const

export type ScrewThread = keyof typeof screwSizes
export type HeadStyle = 'socket' | 'countersunk'
export type ThroughScrew = {thread: ScrewThread; length?: number}

const metricLengths = [6,8,10,12,16,20,25,30,35,40,45,50,60,70,80,90,100]
const inchLengths: [string,number][] = [
  ['1/4',.25],['5/16',.3125],['3/8',.375],['7/16',.4375],['1/2',.5],
  ['5/8',.625],['3/4',.75],['7/8',.875],['1',1],['1 1/4',1.25],
  ['1 1/2',1.5],['1 3/4',1.75],['2',2],['2 1/2',2.5],['3',3],['4',4],
]

export function screwLengths(thread:ScrewThread): {label:string;mm:number}[] {
  return thread.startsWith('#') ? inchLengths.map(([label,inches])=>({label:label+' in',mm:inches*25.4}))
    : metricLengths.map(mm=>({label:mm+' mm',mm}))
}

export function screwLengthLabel(thread:ScrewThread, length:number) {
  return screwLengths(thread).find(option=>Math.abs(option.mm-length)<1e-5)?.label ?? Number(length.toFixed(2))+' mm'
}

export function suggestedLength(thread:ScrewThread, minimum:number, maximum=Infinity) {
  return screwLengths(thread).find(option=>option.mm>=minimum-1e-6 && option.mm<=maximum+1e-6)?.mm
}

export function headAngle(thread:ScrewThread) {
  return thread.startsWith('#') ? 82 : 90
}

export function threadCallout(thread:ScrewThread) {
  return thread.startsWith('#') ? thread+' UNC' : thread+' × '+screwSizes[thread].pitch
}

export function interconnect(p: {fasteners?: {centre?:ThroughScrew;rear?:ThroughScrew}}, kind:'centre'|'rear') {
  const screw = p.fasteners?.[kind] ?? {thread:'M3'}
  return {...screw,...screwSizes[screw.thread]}
}

export type Countersink = {angle:82|90; diameter:number}
export const metricCountersink: Countersink = {angle:90,diameter:screwSizes.M3.flatHead}
export function countersinkDepth(mouth:number, bore:number, angle:number) {
  return (mouth-bore)/(2*Math.tan(angle*Math.PI/360))
}

export function earSeat(hw: Hardware) {
  const angle = hw.headStyle === 'countersunk' ? headAngle(hw.thread) : 0
  const depth = angle ? Math.max(0,countersinkDepth(hw.headDiameter,hw.clearance,angle)) : hw.headDepth
  return {angle,depth,bearingOffset:angle ? 0 : depth}
}

export function earSocketDepth(hw: Hardware) {
  return hw.retention === 'captive' ? hw.nutDepth+4 : hw.retention === 'insert' ? hw.insertDepth+1 : 4
}

export function earScrewRange(hw: Hardware, setback: number, cnc: boolean) {
  const grip = setback-earSeat(hw).bearingOffset
  const spec = screwSizes[hw.thread]
  const engagement = cnc ? spec.diameter : hw.retention === 'captive' ? 3+hw.nutDepth : hw.retention === 'insert' ? hw.insertDepth : spec.diameter
  return {minimum:grip+engagement, maximum:grip+earSocketDepth(hw)-(cnc ? .5 : 0)}
}

export function throughMinimum(thread: ScrewThread, grip: number) {
  const {nutDepth,pitch} = screwSizes[thread]
  return grip+nutDepth+2*pitch+1.3 // Two exposed threads and a thin washer on each side.
}
