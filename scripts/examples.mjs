import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaultProject } from '../core/model.ts'
import { benchFit, fitReceiverGeometry } from '../core/fit.ts'
import { plan } from '../core/geometry.ts'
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
