import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readProject } from '../core/io.ts'
import { plan } from '../core/geometry.ts'
import { coupons, projectFiles } from '../core/export.ts'

const [input, destination = 'out'] = process.argv.slice(2)
if (!input) {
  console.error('Usage: npm run generate -- <project.json | coupons> [directory]')
  process.exit(1)
}
try {
  const library = await readFile(new URL('../cad/rackforge.scad', import.meta.url), 'utf8')
  let files
  if (input === 'coupons') {
    files = coupons(library)
  } else {
    const project = readProject(await readFile(input,'utf8'))
    const layout = plan(project)
    for (const issue of layout.issues) console.error(`[${issue.severity}] ${issue.message}`)
    files = projectFiles(project,library)
  }
  await mkdir(destination,{recursive:true})
  await Promise.all(Object.entries(files).map(([name,value]) => writeFile(join(destination,name),value)))
  console.log(`Wrote ${Object.keys(files).length} files to ${destination}`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
