import { readFileSync } from 'node:fs'
import { customProfile, defaultProject } from '../core/model.ts'
import { readProfile } from '../core/io.ts'

export const library = readFileSync(new URL('../cad/rackforge.scad',import.meta.url),'utf8')
export const profile = id => readProfile(readFileSync(new URL(`../profiles/${id}.json`,import.meta.url),'utf8'))
export const synthetic = (width=197,height=42,depth=152) => {
  const device = customProfile()
  const hole = (u,z) => ({u,z,diameter:3.4,thread:'M3',maxInsertion:4,head:{diameter:6,depth:2}})
  return {
    ...device,id:`synthetic-${width}-${height}-${depth}`,manufacturer:'Synthetic',model:'Bench fixture',category:'test fixture',
    chassis:{width,height,depth},mounts:{left:[hole(118,11),hole(128,27)],right:[hole(120,11),hole(130,27)],
      rear:[hole(25,10),hole(145,10)]},cableChannelZ:{left:[4,34],right:[4,34]},vents:[],connectors:[],
    frontPanel:{width,height,depth:2,x:0,y:0,z:0},verification:{...device.verification,synthetic:true},
    provenance:'Synthetic holes for automated CAD checks. No relationship to any receiver.'
  }
}
export function fixture() {
  const p = defaultProject(synthetic(),synthetic(204,43,169))
  p.rack.depth = 320
  for (const a of Object.values(p.adapters)) a.mode = 'profile'
  p.adapters.outerLeft.reinforced = true
  return p
}

export function rfFixture() {
  const p = fixture()
  p.rear = {enabled:true,ports:4,setback:50,thickness:4,strainRelief:true}
  for (const key of ['innerLeft','innerRight','outerLeft','outerRight']) {
    p.adapters[key].channels = key.startsWith('inner') ? [0,0] : [0]
    p.adapters[key].channelSource = 'profile'
  }
  return p
}
