import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cncReviewFiles } from '../core/cnc.ts'
import { readProject } from '../core/io.ts'

const [input,destination='out/cnc'] = process.argv.slice(2)
if (!input) {
  console.error('Usage: npm run generate:cnc -- <project.json> [directory]')
  process.exit(1)
}

try {
  const project = readProject(await readFile(input,'utf8'))
  const [library,stepScript,requirements] = await Promise.all(
    ['../cad/rackforge.scad','../cad/cnc-step.py','../requirements-cnc.txt']
      .map(file=>readFile(new URL(file,import.meta.url),'utf8')),
  )
  const files = cncReviewFiles(project,library,stepScript,requirements)
  await mkdir(destination,{recursive:true})
  await Promise.all(Object.entries(files).map(([name,value])=>writeFile(join(destination,name),value)))
  const python = process.env.RACKFORGE_CAD_PYTHON || 'python3'
  const run = spawnSync(python,[join(destination,'cnc-step.py'),join(destination,'cnc-manifest.json'),join(destination,'step')],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  })
  if (run.error || run.status !== 0) {
    const report = run.error?.message ?? run.stderr
    const setup = run.error || /No module named ['"]cadquery/.test(report)
      ? ` Install the requirements for ${python}.` : ''
    throw new Error(`STEP generation failed. Review files are in ${destination}.${setup}\n${report}`)
  }
  console.log(run.stdout.trim())
  console.log(`CNC review package with STEP solids written to ${destination}`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
