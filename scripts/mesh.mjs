import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { coupons, projectFiles } from '../core/export.ts'
import { fixture, library, profile } from '../tests/fixture.mjs'
import { joint } from '../core/geometry.ts'
import { defaultProject } from '../core/model.ts'

const executable = process.env.OPENSCAD || 'openscad'
const output = process.env.RACKFORGE_STL_DIR
const work = mkdtempSync(join(tmpdir(),'rackforge-mesh-'))
if (output) mkdirSync(output,{recursive:true})

function stlTriangles(data) {
  const count = data.length >= 84 ? data.readUInt32LE(80) : 0
  if (count > 0 && data.length === 84 + 50 * count) {
    return Array.from({length:count},(_,i) => Array.from({length:3},(_,j) =>
      Array.from({length:3},(_,k) => data.readFloatLE(96+i*50+j*12+k*4))))
  }
  const vertices = [...data.toString().matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)]
    .map(match => match.slice(1).map(Number))
  assert.equal(vertices.length % 3,0)
  return Array.from({length:vertices.length/3},(_,i) => vertices.slice(i*3,i*3+3))
}
function inspect(triangles, bounds) {
  assert.ok(triangles.length >= 12, 'empty mesh or insufficient faces')
  const lo = [Infinity,Infinity,Infinity]
  const hi = [-Infinity,-Infinity,-Infinity]
  const edges = new Map()
  const vertices = new Map()
  let volume = 0
  const key = vector => vector.map(value => Math.round(value*1e5)).join(',')
  for (const [a,b,c] of triangles) {
    volume += (a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
    for (const [from,to] of [[a,b],[b,c],[c,a]]) {
      from.forEach((value,i) => {
        assert.ok(Number.isFinite(value))
        lo[i] = Math.min(lo[i],value)
        hi[i] = Math.max(hi[i],value)
      })
      const first = key(from), second = key(to)
      assert.notEqual(first,second,'degenerate face')
      const id = first < second ? first + '|' + second : second + '|' + first
      const edge = edges.get(id) ?? [0,0]
      edge[first < second ? 0 : 1]++
      edges.set(id,edge)
      if (!vertices.has(first)) vertices.set(first,new Set())
      if (!vertices.has(second)) vertices.set(second,new Set())
      vertices.get(first).add(second)
      vertices.get(second).add(first)
    }
  }
  assert.ok(volume > 1,'mesh lacks positive enclosed volume')
  const invalid = [...edges.values()].filter(([a,b]) => a !== 1 || b !== 1)
  assert.equal(invalid.length,0,'nonmanifold boundary or inconsistent winding')
  const stack = [vertices.keys().next().value]
  const visited = new Set(stack)
  while (stack.length) {
    for (const next of vertices.get(stack.pop())) if (!visited.has(next)) {
      visited.add(next)
      stack.push(next)
    }
  }
  assert.equal(visited.size,vertices.size,'disconnected part')
  const span = hi.map((value,i) => value-lo[i])
  if (bounds) span.forEach((value,i) => assert.ok(Math.abs(value-bounds[i]) < 0.08, `bounds ${span} vs ${bounds}`))
  return span.map(value => Math.round(value*100)/100)
}
function render(name, source, bounds, prefix='') {
  const model = join(work,name)
  const filename = prefix + name.replace(/\.scad$/,'.stl')
  const mesh = join(output || work,filename)
  writeFileSync(model,source)
  const result = spawnSync(executable,['--export-format','binstl','-o',mesh,model],{encoding:'utf8',stdio:['ignore','pipe','pipe']})
  if (result.error) throw result.error
  const report = result.stdout + result.stderr
  assert.equal(result.status,0,report)
  assert.ok(!/ERROR:|WARNING:/.test(report),report)
  const triangles = stlTriangles(readFileSync(mesh))
  console.log(`${filename}: ${triangles.length} triangles, ${inspect(triangles,bounds).join(' × ')} mm`)
}
function checkSlide(fit, offset) {
  const spec = JSON.stringify([joint.rise,joint.root,joint.crown,joint.railStart])
  const args = `6.7,25,48,${joint.lockDiameter},${spec}`
  const scad = join(work,'slide.scad')
  const path = join(work,'slide.stl')
  const model = `intersection() {
    translate([0,${offset},0]) rf_coupon(1,${fit},${args});
    translate([${13.4+fit},0,0]) mirror([1,0,0]) rf_coupon(2,${fit},${args});
  }`
  writeFileSync(scad,library+'\n'+model)
  const result = spawnSync(executable,['-o',path,scad],{encoding:'utf8',stdio:['ignore','pipe','pipe']})
  if (result.error) throw result.error
  const report = result.stdout + result.stderr
  assert.match(report,/current top level object is empty/i,`Coupon collision at fit ${fit} and Y ${offset}. ${report}`)
}
try {
  for (const [name,source] of Object.entries(coupons(library))) {
    render(name,source,[name.includes('male') && !name.includes('female') ? 9.2 : 6.7,48,25])
  }
  for (const fit of [0.15,0.35,0.6]) for (const offset of [-38,-15,0]) checkSlide(fit,offset)
  console.log('Dovetail coupons: no solid intersections in nine sampled slide positions')
  const p = fixture()
  p.centreWidth = 15.3
  p.rear = {enabled:true,ports:4,setback:40,thickness:4,strainRelief:true}
  p.adapters.innerRight.channels = [15,23]
  const files = projectFiles(p,library)
  for (const name of ['outerLeft','innerLeft','innerRight','ear-left','rear-bracket','innerLeft-template']) {
    render(name+'.scad',files[name+'.scad'],undefined,'synthetic-')
  }
  const ur7 = profile('samson-ur7')
  const bench = defaultProject(ur7,ur7)
  Object.assign(bench.rack,{panelWidth:500,railSpacing:482,usableWidth:470,depth:350})
  const benchFiles = projectFiles(bench,library)
  for (const name of ['outerLeft','outerRight','innerLeft','innerRight']) {
    render(name+'.scad',benchFiles[name+'.scad'],undefined,'ur7-bench-')
  }
} finally {
  rmSync(work,{force:true,recursive:true})
}
