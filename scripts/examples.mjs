import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaultProject } from '../core/model.ts'
import { plan } from '../core/geometry.ts'
import { coupons, projectFiles } from '../core/export.ts'
import { fixture, library, profile } from '../tests/fixture.mjs'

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
const bench = defaultProject(samson,samson)
Object.assign(bench.rack,{panelWidth:500,railSpacing:482,usableWidth:470,depth:350})
await save('examples/samson-bench',projectFiles(bench,library))
await save('examples/shure-slxd4-dual',projectFiles(defaultProject(shure,shure),library))
const measured = fixture()
measured.centreWidth = 15.3
measured.rear = {enabled:true,ports:4,setback:40,thickness:4,strainRelief:true}
measured.adapters.innerLeft.channels = [15,23]
measured.adapters.innerRight.channels = [15,23]
await save('examples/synthetic-mixed',projectFiles(measured,library))
await save('prototypes/coupons',coupons(library))
