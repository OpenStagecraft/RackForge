import { adapterFeatures } from './model.ts'
import type { AdapterId, Profile, Project } from './model.ts'
import type { Issue, Layout } from './geometry.ts'

type ReceiverSide = 'left'|'right'
type Location = 'front'|'rear'
type Inspect = (project: Project) => Layout
export type AntennaRoute = {side:ReceiverSide; target:Location; channels:number; externalPanel:boolean}
const sides = ['left','right'] as const

export function nativeAntenna(profile: Profile | null): Location | null {
  const location = profile?.antennas?.location
  return profile?.antennas?.count && (location === 'front' || location === 'rear') ? location : null
}

export function needsCentreAntennaChannel(p: Project): boolean {
  return p.fabrication !== 'sheet' && !!p.right && sides.some(side=>{
    const profile = p[side]
    const native = nativeAntenna(profile)
    const target = p.antennaTargets?.[side]
    return native && target && target !== native && profile?.antennas?.count === 2
  })
}

function channelOrder(p: Project, side: ReceiverSide): AdapterId[] {
  if (!p.right) return ['outerLeft','outerRight']
  return side === 'left' ? ['outerLeft','innerLeft'] : ['outerRight','innerRight']
}

function respectsChecks(before: Project, candidate: Project, inspect: Inspect): boolean {
  const key = (issue: Issue) => issue.code + issue.message
  const existing = new Set(inspect(before).issues.filter(issue=>issue.severity==='error').map(key))
  return inspect(candidate).issues.every(issue=>issue.severity!=='error' || existing.has(key(issue)))
}

function addChannel(p: Project, id: AdapterId, inspect: Inspect): Project | null {
  const {options,channels,offsets} = adapterFeatures(p,id)
  if (channels.length !== options.channels.length || channels.length >= 2) return null
  const edge = Math.ceil((p.print.wall + p.channel.width/2 + 0.65)*10)/10
  const heights = [edge,p.adapterHeight-edge]
  for (let z = Math.ceil(edge); z < p.adapterHeight-edge; z++) heights.push(z)
  for (const z of new Set([...offsets,...heights])) {
    const candidate: Project = {...p,adapters:{...p.adapters,[id]:{
      ...options,channels:[...channels,z],channelSource:'manual',
    }}}
    if (respectsChecks(p,candidate,inspect)) return candidate
  }
  return null
}

function withFrontBulkheads(p: Project, required: number, inspect: Inspect): Project | null {
  if (required > 2) return null
  let next = p
  for (const id of ['leftEar','rightEar'] as const) {
    if (Number(next.leftEar.frontBnc)+Number(next.rightEar.frontBnc)>=required) break
    if (next[id].frontBnc || next[id].kind==='metal') continue
    const candidate: Project = {...next,[id]:{...next[id],frontBnc:true,thickness:Math.min(next[id].thickness,p.bnc.maxPanel)}}
    if (respectsChecks(next,candidate,inspect)) next = candidate
  }
  const layout = inspect(next)
  const ports = Number(next.leftEar.frontBnc && layout.frontBncAvailable[0]) +
    Number(next.rightEar.frontBnc && layout.frontBncAvailable[1])
  return ports>=required ? next : null
}

export function resolveAntennaRouting(p: Project, inspect: Inspect, requiredCentre: number) {
  let project = p
  const routes: AntennaRoute[] = []
  const issues: Issue[] = []
  const counts = {front:0,rear:0}
  for (const side of sides) {
    const profile = p[side]
    const target = p.antennaTargets?.[side]
    if (!profile || !target || target === nativeAntenna(profile)) continue
    const count = profile.antennas?.count ?? 0
    if (!nativeAntenna(profile) || count > 2) {
      issues.push({severity:'error', code:'antenna-profile',
        message:`${profile.model}: enter a known front or rear antenna location and one or two connectors before planning relocation.`})
      continue
    }
    const order = p.fabrication === 'sheet' ? [] : channelOrder(project,side)
    let candidate: Project | null = project
    let missing: AdapterId | null = null
    for (const id of order.slice(0,count)) {
      if (adapterFeatures(candidate,id).channels.length) continue
      candidate = addChannel(candidate,id,inspect)
      if (!candidate) {
        missing = id
        break
      }
    }
    if (!candidate) {
      const inside = missing?.startsWith('inner')
      const centreNote = inside && requiredCentre > project.centreWidth
        ? ` The centre needs at least ${requiredCentre} mm for this channel away from the dovetail. Increase the usable rack width or use a separate cable route.`
        : ' Check mounting holes, wall thickness and channel clearance.'
      issues.push({severity:'error',code:'antenna-route',
        message:`${profile.model} (${side} receiver) needs a channel on the ${inside ? 'centre' : 'outer'} adapter.${centreNote}`})
      continue
    }
    project = candidate
    counts[target] += count
    routes.push({side,target,channels:order.length ? count : 0,externalPanel:false})
  }
  for (const target of ['front','rear'] as const) {
    const required = counts[target]
    if (!required) continue
    let candidate: Project | null = null
    let reason: string | undefined
    if (target==='front') candidate = withFrontBulkheads(project,required,inspect)
    else if (project.right) {
      const ports = Math.max(project.rear.ports,required) as Project['rear']['ports']
      const rear = {...project.rear,enabled:true,ports}
      const next = {...project,rear}
      if (respectsChecks(project,next,inspect)) candidate = next
      else reason = inspect(next).issues.find(issue=>issue.severity==='error' && issue.code.startsWith('rear-'))?.message
    }
    if (candidate) project = candidate
    else {
      issues.push({severity:'warning',code:'antenna-panel',message:`The ${target} layout needs a separate ${required}-port bulkhead panel. ${reason ?? `The current rack, brackets or depth do not clear all ${required} ports.`}`})
      routes.filter(route=>route.target===target).forEach(route=>{route.externalPanel=true})
    }
  }
  if (routes.length) issues.push({severity:'unverified',code:'antenna-leads',
    message:'Check antenna connector positions, end bends, wrench access and jumper length on the actual equipment.'})
  return {project,routes,issues}
}
