import samsonData from '../profiles/samson-ur7.json' with { type: 'json' }
import shureData from '../profiles/shure-slxd4.json' with { type: 'json' }
import { metricCountersink } from './fasteners.ts'
import { fitReceiverGeometry } from './fit.ts'
import { readProfile } from './io.ts'
import { customProfile, defaultProject, rackEnvelope } from './model.ts'
import type { Project } from './model.ts'

const samson = readProfile(JSON.stringify(samsonData))
const shure = readProfile(JSON.stringify(shureData))
export const presetProfiles = [samson,shure]

export const presets = [
  {id:'custom',label:'Custom',description:'Editable receiver on the left and a blanking panel on the right.'},
  {id:'samson-cnc',label:'Dual Samson UR7 · 19-inch',description:'Thin brackets. Confirm the chassis height and actual rack clearance.'},
  {id:'mixed',label:'Samson UR7 + Shure SLXD4 · 19-inch',description:'Mixed receiver pair with independently mounted centre adapters.'},
  {id:'shure',label:'Dual Shure SLXD4 · 19-inch',description:'Standard 1U reference for two SLXD4 receivers.'},
  {id:'single',label:'Single Shure SLXD4 · 19-inch',description:'One receiver with a right blanking flange.'},
  {id:'compact-single',label:'Single Shure SLXD4 · 10-inch',description:'One receiver in a nominal compact rack. Measure the rails and internal width.'},
] as const

export type PresetId = typeof presets[number]['id']

export function createPreset(id: PresetId, fabrication: NonNullable<Project['fabrication']> = 'sheet'): Project {
  const left = id === 'custom' ? customProfile() : id === 'samson-cnc' || id === 'mixed' ? samson : shure
  const right = id === 'samson-cnc' ? samson : id === 'mixed' || id === 'shure' ? shure : null
  const p = defaultProject(structuredClone(left),structuredClone(right))
  if (id === 'compact-single') p.rack = rackEnvelope('10-inch')
  if (fabrication==='sheet') {
    p.adapters.outerLeft.countersink = {...metricCountersink}
    p.adapters.outerRight.countersink = {...metricCountersink}
    if (id==='samson-cnc') p.centreWidth = 11
  }
  return fitReceiverGeometry({...p,fabrication})
}
