import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { readProject } from '../core/io.ts'
import { plan } from '../core/geometry.ts'
import { coupons, projectFiles } from '../core/export.ts'

const args = process.argv.slice(2)
const [input, destination = 'out'] = args.filter(arg => !arg.startsWith('--'))
const meshOptions = args.filter(arg => arg.startsWith('--'))
const mesh = meshOptions[0]?.split('=')[1]
if (!input || meshOptions.length > 1 || (meshOptions.length && !['--mesh=stl','--mesh=3mf'].includes(meshOptions[0]))) {
  console.error('Usage: npm run generate -- <project.json | coupons> [directory] [--mesh=stl|--mesh=3mf]')
  process.exit(1)
}
async function render(files) {
  const executable = process.env.OPENSCAD || 'openscad'
  const scratch = await mkdtemp(join(resolve(destination),'.rackforge-'))
  try {
    const rendered = []
    for (const name of Object.keys(files).filter(name=>name.endsWith('.scad') && name !== 'assembly.scad')) {
      const basename = name.replace(/\.scad$/,'.'+mesh)
      const output = join(scratch,basename)
      const options = mesh === 'stl' ? ['--export-format','binstl'] : []
      const result = spawnSync(executable,[...options,'-o',output,resolve(destination,name)],{
        encoding:'utf8',stdio:['ignore','pipe','pipe'],
      })
      if (result.error) throw result.error
      const report = result.stdout+result.stderr
      if (result.status !== 0 || /ERROR:|WARNING:/.test(report)) {
        throw new Error(`Could not render ${name}.\n${report}`)
      }
      rendered.push(basename)
    }
    for (const name of rendered) await rename(join(scratch,name),join(destination,name))
    console.log(`Rendered ${rendered.length} ${mesh.toUpperCase()} files in ${destination}`)
  } finally {
    await rm(scratch,{force:true,recursive:true})
  }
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
  console.log(`Wrote ${Object.keys(files).length} source and project files to ${destination}`)
  if (mesh) await render(files)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
