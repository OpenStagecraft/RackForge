import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaultProject } from '../core/model.ts'
import { benchFit, fitReceiverGeometry } from '../core/fit.ts'
import { plan } from '../core/geometry.ts'
import { createPreset, presets } from '../core/presets.ts'
import { coupons, projectFiles } from '../core/export.ts'
import { rfFixture, library, profile } from '../tests/fixture.mjs'

async function save(dir, files) {
  await mkdir(dir,{recursive:true})
  await Promise.all(Object.entries(files).map(([name,value]) => writeFile(join(dir,name),value)))
}
const shure = profile('shure-slxd4')
const samson = profile('samson-ur7')
const compact = defaultProject(samson,samson)
Object.assign(compact,{leftOuter:5,rightOuter:5,centreWidth:9})
await save('examples/samson-449-study', {
  'project.json': JSON.stringify(compact,null,2)+'\n',
  'fit.json': JSON.stringify(plan(compact).issues,null,2)+'\n',
})
const thinCnc = fitReceiverGeometry({...defaultProject(samson,samson),fabrication:'cnc'})
await save('examples/samson-449-cnc',projectFiles(thinCnc,library))
const bench = benchFit(defaultProject(samson,samson))
await save('examples/samson-bench',projectFiles(bench,library))
await save('examples/shure-slxd4-dual',projectFiles(defaultProject(shure,shure),library))
await save('examples/synthetic-mixed',projectFiles(rfFixture(),library))
await save('prototypes/coupons',coupons(library))

await save('examples/cnc-presets',Object.fromEntries(presets.map(item=>
  [item.id+'.json',JSON.stringify(createPreset(item.id,'cnc'),null,2)+'\n'])))
await save('examples/cnc-routing',{
  'samson-rear.json': JSON.stringify(fitReceiverGeometry(benchFit({...createPreset('samson-cnc','cnc'),antennaTargets:{left:'rear',right:'rear'}})),null,2)+'\n',
  'shure-front.json': JSON.stringify({...createPreset('single','cnc'),antennaTargets:{left:'front'}},null,2)+'\n',
})

const sheet = createPreset('samson-cnc')
await save('examples/samson-sheet',projectFiles(sheet,library))
