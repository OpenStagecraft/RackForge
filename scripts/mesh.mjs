import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { coupons, partParameters, projectFiles } from '../core/export.ts'
import { fixture, library, profile, rfFixture } from '../tests/fixture.mjs'
import { joint, plan } from '../core/geometry.ts'
import { defaultProject, threadHardware } from '../core/model.ts'
import { fitReceiverGeometry } from '../core/fit.ts'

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
function expectEmpty(name, geometry) {
  const scad = join(work,'clearance.scad')
  const path = join(work,'clearance.stl')
  writeFileSync(scad,library+'\n'+geometry)
  const result = spawnSync(executable,['-o',path,scad],{encoding:'utf8',stdio:['ignore','pipe','pipe']})
  if (result.error) throw result.error
  const report = result.stdout + result.stderr
  assert.match(report,/current top level object is empty/i,`Collision at ${name}. ${report}`)
}
function checkSlide(fit, offset) {
  const spec = JSON.stringify([joint.rise,joint.root,joint.crown,joint.railStart])
  const args = `6.7,25,48,${joint.lockDiameter},${spec}`
  expectEmpty(`coupon fit ${fit}, Y offset ${offset}`,`intersection() {
    translate([0,${offset},0]) rf_coupon(1,${fit},${args});
    translate([${13.4+fit},0,0]) mirror([1,0,0]) rf_coupon(2,${fit},${args});
  }`)
}
function call(part) {
  const value = v => v === null ? 'undef' : Array.isArray(v) ? '['+v.map(value).join(',')+']' : JSON.stringify(v)
  return part.module+'('+part.args.map(value).join(',')+');'
}
function checkRfClearance(project) {
  const {parts} = plan(project)
  const find = id => parts.find(part=>part.id===id)
  const coaxDiameter = project.channel.diameter - 0.04
  const bracket = find('rear-bracket')
  const panel = find('rear-bnc-panel')
  const [width,height,thickness,boltZ,boltD,ports,bore] = panel.args
  const panelOffset = panel.origin.map((value,i)=>value-bracket.origin[i])
  const carrierOffset = panelOffset.map(value=>-value)
  for (const [adapterId,earId] of [['outerLeft','ear-left'],['outerRight','ear-right'],['innerLeft',null],['innerRight',null]]) {
    const adapter = find(adapterId)
    const length = adapter.args[1]
    const offset = earId ? project.frontSetback : 0
    for (const z of adapter.args[11]) {
      const adapterZ = adapter.origin[2]
      expectEmpty(`adapter ${adapterId} full coax passage at Z=${z}`,`intersection() {
        union() {
          translate([0,${offset},${adapterZ}]) ${call(adapter)}
          ${earId ? call(find(earId)) : ''}
        }
        rf_y_bore(${project.channel.diameter/2},-1,${z+adapterZ},${coaxDiameter},${length+offset+2});
      }`)
      if (!earId) {
        const radius = project.channel.bendRadius
        const arcStartX = adapter.origin[0] - bracket.origin[0] + adapter.sign * project.channel.diameter/2
        const arcStartY = adapter.origin[1]+length-bracket.origin[1]
        const samples = Array.from({length:13},(_,i) => {
          const angle = i*Math.PI/24
          return [
            arcStartX - adapter.sign * radius * (1-Math.cos(angle)),
            arcStartY + radius * Math.sin(angle),
            z+adapter.origin[2]-bracket.origin[2],
          ]
        })
        const arc = samples.slice(1).map((point,i) =>
          `hull() { translate(${JSON.stringify(samples[i])}) sphere(d=${coaxDiameter},$fn=12);
            translate(${JSON.stringify(point)}) sphere(d=${coaxDiameter},$fn=12); }`).join('\n')
        expectEmpty(`bracket outlet bend for ${adapterId} at Z=${z}`,`intersection() {
          union() {
            ${call(bracket)}
            translate(${JSON.stringify(panelOffset)}) ${call(panel)}
          }
          union() { ${arc} }
        }`)
      }
    }
  }
  // Use the panel frame for mounting probes and model the 24 mm tool envelope.
  for (const z of boltZ) {
    expectEmpty(' aligned M3 plate attachment through carrier and plate',`intersection() {
      union() {
        ${call(panel)}
        translate(${JSON.stringify(carrierOffset)}) ${call(bracket)}
      }
      rf_y_bore(${width/2},${-bracket.args[2]-0.1},${z},${boltD-0.1},${thickness+bracket.args[2]+0.2});
    }`)
  }
  for (const [index,x] of ports.entries()) {
    expectEmpty(`BNC ${index+1} wrench envelope ahead of the plate`,`intersection() {
      translate(${JSON.stringify(carrierOffset)}) ${call(bracket)}
      rf_y_bore(${x},-20,${height/2},24,19.9);
    }`)
    expectEmpty(`BNC ${index+1} clear panel bore`,`intersection() {
      ${call(panel)}
      rf_y_bore(${x},-0.1,${height/2},${bore-0.1},${thickness+0.2});
    }`)
    const reference = find(`rear-bnc-${index+1}`)
    expectEmpty(`BNC ${index+1} installed reference geometry`,`difference() {
      intersection() {
        ${call(panel)}
        translate([${x},${reference.origin[1]-panel.origin[1]},${height/2}]) ${call(reference)}
      }
      // Exclude exact seating faces, which CGAL reports as intersections.
      for (y = [0,${thickness}])
        translate([-1,y-0.002,-1]) cube([${width+2},0.004,${height+2}]);
    }`)
  }
  console.log('RF example: six continuous coax paths with ear reliefs, four sampled cable bends at the bracket and four unobstructed BNC bores and body envelopes')
}
try {
  for (const [name,source] of Object.entries(coupons(library))) {
    render(name,source,[name.includes('male') && !name.includes('female') ? 9.2 : 6.7,48,25])
  }
  for (const fit of [0.15,0.35,0.6]) for (const offset of [-38,-15,0]) checkSlide(fit,offset)
  console.log('Dovetail coupons: no solid intersections in nine sampled slide positions')
  const p = rfFixture()
  const files = projectFiles(p,library)
  for (const name of ['outerLeft','outerRight','innerLeft','innerRight','ear-left','ear-right','rear-bracket','rear-bnc-panel','innerLeft-template']) {
    render(name+'.scad',files[name+'.scad'],undefined,'synthetic-')
  }
  render('outerLeft.scad',projectFiles(fixture(),library)['outerLeft.scad'],undefined,'ribbed-')
  checkRfClearance(p)
  const slotted = defaultProject(profile('shure-slxd4'),null)
  slotted.fabrication = 'cnc'
  slotted.hardware = {...threadHardware('#6-32'),headStyle:'countersunk',headDiameter:6.9}
  const fitted = fitReceiverGeometry(slotted)
  const ear = plan(fitted).parts.find(part=>part.id==='ear-left')
  const {rail_x,rail_spacing,rail_diameter,rail_travel,thickness,height,boss_x,bolt_z,ear_diameter,head_diameter,head_depth} = partParameters(ear)
  render('ear-left.scad',projectFiles(fitted,library)['ear-left.scad'],ear.size,'countersunk-')
  expectEmpty('slotted ear has horizontal travel and a tapered screw seat',`intersection() {
    ${call(ear)}
    union() {
      for (z=[${height}/2-${rail_spacing}/2,${height}/2+${rail_spacing}/2])
        for (dx=[-${rail_travel}/2,${rail_travel}/2])
          rf_y_bore(${rail_x}+dx,-0.1,z,${rail_diameter}-0.1,${thickness}+0.2);
      translate([${boss_x},0,${bolt_z[0]}]) rotate([-90,0,0])
        cylinder(d1=${head_diameter}-0.1,d2=${ear_diameter}-0.1,h=${head_depth});
    }
  }`)
  const sheet = {...fixture(),fabrication:'sheet'}
  for (const project of [sheet,{...sheet,right:null}]) {
    const sheetFiles = projectFiles(project,library)
    const ears = plan(project).parts.filter(part=>project.right ? part.module==='rf_sheet_ear' : part.id==='blanking-panel')
    for (const ear of ears) {
      render(ear.id+'.scad',sheetFiles[ear.id+'.scad'],ear.size,'sheet-')
      const {thickness,side_holes} = partParameters(ear)
      for (const [y,z,d] of side_holes) expectEmpty('through chassis hole in '+ear.id,`intersection() {
        ${call(ear)}
        rf_x_bore(-0.1,${y},${z},${d-0.1},${thickness+0.2});
      }`)
    }
  }
  const flatHead = {...fixture(),fabrication:'sheet',sheet:{thickness:2.2,radius:1.5,screwProjection:0}}
  flatHead.adapters.outerLeft.countersink = {angle:90,diameter:6.72}
  flatHead.adapters.outerRight.countersink = {angle:82,diameter:6}
  const flatFiles = projectFiles(flatHead,library)
  for (const ear of plan(flatHead).parts.filter(part=>part.module==='rf_sheet_ear')) {
    const {thickness,side_holes} = partParameters(ear)
    render(ear.id+'.scad',flatFiles[ear.id+'.scad'],ear.size,'flat-head-')
    for (const [y,z,d,head,depth] of side_holes) expectEmpty('tapered exposed-side seat in '+ear.id,`intersection() {
      ${call(ear)}
      translate([${thickness-depth},${y},${z}]) rotate([0,90,0])
        cylinder(d1=${d-0.1},d2=${head-0.1},h=${depth});
    }`)
  }
  const ur7 = profile('samson-ur7')
  const bench = defaultProject(ur7,ur7)
  Object.assign(bench.rack,{panelWidth:500,railSpacing:482,usableWidth:470,depth:350})
  const benchFiles = projectFiles(bench,library)
  for (const name of ['outerLeft','outerRight','innerLeft','innerRight']) {
    render(name+'.scad',benchFiles[name+'.scad'],undefined,'ur7-bench-')
  }
  const thin = fitReceiverGeometry({...defaultProject(ur7,ur7),fabrication:'cnc'})
  const thinFiles = projectFiles(thin,library)
  for (const [name,bounds] of [['outerLeft',[22.3,195,43.66]],['outerRight',[22.3,195,43.66]],
    ['innerLeft',[6.35,205,38]],['innerRight',[3.85,205,38]]]) {
    render(name+'.scad',thinFiles[name+'.scad'],bounds,'ur7-thin-')
  }
} finally {
  rmSync(work,{force:true,recursive:true})
}
