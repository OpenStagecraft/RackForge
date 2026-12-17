import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import { defaultProject, threadHardware } from '../core/model.ts'
import { plan } from '../core/geometry.ts'
import { coupons, makeZip, projectFiles } from '../core/export.ts'
import { readProfile, readProject } from '../core/io.ts'
import { fixture, library, profile, rfFixture, synthetic } from './fixture.mjs'

const ur7 = profile('samson-ur7')
const shure = profile('shure-slxd4')
const check = (p, code) => plan(p).issues.find(i => i.code === code)
test('all nine committed profiles validate with unique IDs and unknown real hole patterns', () => {
  const directory = new URL('../profiles/',import.meta.url)
  const all = readdirSync(directory).filter(name => name.endsWith('.json')).map(name => readProfile(readFileSync(new URL(name,directory),'utf8')))
  assert.equal(new Set(all.map(item => item.id)).size,9)
  assert.ok(all.every(item => item.mounts.left === null && !item.verification.measured))
})
test('Samson 5/9/5 has no clearance, insufficient ear material and an unresolved rounded height', () => {
  const p = {...defaultProject(ur7,ur7),leftOuter:5,rightOuter:5,centreWidth:9}
  assert.equal(plan(p).occupied,449)
  assert.equal(check(p,'rounded-height')?.severity,'unverified')
  assert.equal(check(p,'width')?.severity,'error')
  assert.equal(check(p,'ear-pocket')?.severity,'error')
  assert.throws(() => projectFiles(p,library))
})
test('two SLXD4s and a mixed Samson/Shure fit the width and expose uncertainties', () => {
  for (const left of [shure,ur7]) {
    const p = defaultProject(left,shure)
    assert.ok(plan(p).canExport)
    assert.ok(plan(p).remaining > 0)
    assert.ok(!plan({...p,experimental:false}).canExport)
  }
})
test('mixed heights, asymmetrical ears and single-device blanking panel', () => {
  const p = fixture()
  p.leftOuter = 11
  p.rightOuter = 12
  p.offsetX = 2
  assert.ok(plan(p).canExport)
  const [left,right] = plan(p).earWidths
  assert.notEqual(left,right)
  p.right = null
  const layout = plan(p)
  assert.ok(layout.canExport)
  assert.ok(layout.parts.some(p => p.id === 'blanking-panel'))
  assert.ok(!layout.parts.some(p => p.id === 'innerLeft'))
})
test('custom holes, drill template and mixed depths', () => {
  const p = fixture()
  p.adapters.outerLeft.mode = 'custom'
  p.adapters.outerLeft.holes = synthetic().mounts.left
  const files = projectFiles(p,library)
  assert.match(files['outerLeft.scad'],/device_holes = \[\[118, 11, 3.4, 6, 2\]/)
  assert.match(files['outerLeft-template.scad'],/rf_template\(depth, height, holes\);/)
  p.adapters.outerLeft.holes[0].u = 0
  assert.ok(check(p,'hole-edge'))
})
test('rejects oversized devices and incompatible joint versions', () => {
  const p = defaultProject(synthetic(305,50),shure)
  p.interfaceVersion = 'unknown'
  for (const code of ['width','height','interface']) assert.ok(check(p,code))
  p.left.chassis.width = -2
  assert.throws(() => readProject(JSON.stringify(p)))
})
test('cable channel bore, hardware paths and interference checks', () => {
  const p = fixture()
  assert.match(projectFiles(p,library)['innerRight.scad'],/channel_z = \[\]/)
  p.adapters.innerRight.channels = [4,34]
  assert.ok(plan(p).canExport)
  assert.match(projectFiles(p,library)['innerRight.scad'],/channel_z = \[4, 34\]/)
  p.adapters.innerRight.channels = [11]
  assert.ok(check(p,'cable-hole'))
  p.adapters.innerRight.channels = [19]
  p.centreWidth = 10
  assert.ok(check(p,'cable-hardware'))
})
test('plain and 4-port rear brackets, front of ear fit and unsuitable panel thickness', () => {
  const p = fixture()
  p.rear.enabled = true
  assert.match(projectFiles(p,library)['rear-bracket.scad'],/port_x = \[\]/)
  p.rear.ports = 4
  p.rear.strainRelief = true
  const files = projectFiles(p,library)
  assert.match(files['rear-bracket.scad'],/port_x = \[\]/)
  assert.match(files['rear-bnc-panel.scad'],/port_x = \[[\d.]+, [\d.]+, [\d.]+, [\d.]+\]/)
  assert.match(files['rear-bnc-panel.scad'],/thickness = 2.5/)
  p.rear.thickness = 6
  assert.ok(plan(p).canExport)
  p.rear.panelThickness = 6
  assert.ok(check(p,'rear-panel'))
  const single = defaultProject(shure,null)
  single.rightEar.frontBnc = true
  single.rightEar.thickness = 4
  assert.ok(plan(single).canExport)
  assert.ok(plan(single).parts.some(part => part.id === 'front-bnc-1'))
})
test('checks nut pocket, flush screw heads, rack depth and dimensional keepouts', () => {
  const p = fixture()
  p.hardware = threadHardware('M5')
  assert.ok(check(p,'ear-pocket'))
  p.adapters.innerLeft.mode = 'custom'
  p.adapters.innerLeft.holes = [{...synthetic().mounts.right[0],head:null}]
  assert.ok(check(p,'head-flush'))
  p.rack.depth = 162
  assert.ok(check(p,'depth'))
  assert.ok(check(p,'joint-depth'))
  p.left.vents = [{face:'left',u:32,z:28,width:10,height:5,projection:0}]
  assert.ok(check(p,'side-keepout'))
})
test('coupons share rail geometry at five tolerance values and manufacturing ZIP round trips', () => {
  const variants = coupons(library)
  assert.equal(Object.keys(variants).length,10)
  assert.match(variants['coupon-0.15-female.scad'],/rf_coupon\(2, 0.15, 6.7/)
  assert.match(variants['coupon-0.60-male.scad'],/rf_coupon\(1, 0.6, 6.7/)
  const p = fixture()
  const files = projectFiles(p,library)
  const restored = unzipSync(makeZip(files))
  assert.deepEqual(readProject(strFromU8(restored['project.json'])),p)
  assert.equal(strFromU8(restored['assembly.scad']),files['assembly.scad'])
  assert.throws(() => readProfile(JSON.stringify({...p.left, id:'oops();'})))
  assert.throws(() => readProject(JSON.stringify({...p, adapterHeight:'include <file>'})))
})

test('profile channel heights feed the centre, outer adapter and matching ear notches', () => {
  const p = readProject(JSON.stringify(rfFixture()))
  const layout = plan(p)
  assert.ok(layout.canExport)
  assert.equal(layout.parts.find(part=>part.id==='innerRight-cable-1').size[1],185)
  assert.equal(layout.parts.find(part=>part.id==='outerLeft-cable-1').origin[1],0)
  const files = projectFiles(p,library)
  assert.match(files['innerRight.scad'],/channel_z = \[4, 34\]/)
  assert.match(files['ear-left.scad'],/channel_z = \[4.1\]/)
  p.right.cableChannelZ.left = [4,25]
  assert.ok(check(p,'cable-lock'))
  p.right.cableChannelZ.left = [4]
  assert.ok(check(p,'cable-profile'))
  delete p.right.cableChannelZ
  assert.doesNotThrow(()=>readProject(JSON.stringify(p)))
  p.right.cableChannelZ = {left:[4,34],right:null}
  p.rear.setback = 42
  assert.ok(check(p,'cable-rear-bend'))
})
test('every rear BNC barrel clears the wing faces and rear panel edges', () => {
  for (const ports of [1,2,3,4]) {
    const p = rfFixture()
    p.rear.ports = ports
    const layout = plan(p)
    assert.ok(layout.canExport)
    const bracket = layout.parts.find(part=>part.id==='rear-bracket')
    const panel = layout.parts.find(part=>part.id==='rear-bnc-panel')
    const halfWidth = panel.size[0]/2
    const centred = panel.origin[0]+halfWidth
    assert.ok(bracket.size[0]<panel.size[0])
    assert.deepEqual(bracket.args[14].map(z=>z+bracket.origin[2]).map(n=>+n.toFixed(4)),
      panel.args[3].map(z=>z+panel.origin[2]).map(n=>+n.toFixed(4)))
    const portsInPreview = layout.parts.filter(part=>part.module==='rf_bulkhead')
    assert.equal(portsInPreview.length,ports)
    for (const port of portsInPreview) {
      const x = Math.abs(port.origin[0]-centred)
      assert.ok(x - 12 >= bracket.size[0]/2)
      assert.ok(x + p.bnc.bodyDiameter/2 <= halfWidth)
    }
  }
})

test('rear BNC plate exports keyed openings and validates plug depth independently of carrier thickness', () => {
  const p = rfFixture()
  p.bnc.diameter = 12.83
  p.bnc.flat = 6.005
  p.bnc.rearDoubleFlat = true
  p.bnc.maxPanel = 4.83
  p.rear.thickness = 6
  const plate = plan(p).parts.find(part=>part.id==='rear-bnc-panel')
  assert.equal(plate.args[8],true)
  assert.equal(plate.size[1],2.5)
  assert.ok(plan(p).canExport)
  p.bnc.rearPlugDepth = 90
  assert.ok(check(p,'rear-plug'))
  assert.ok(check(p,'rear-depth'))
})
