import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { cncReviewFiles } from '../core/cnc.ts'
import { makeZip, partParameters, projectFiles } from '../core/export.ts'
import { defaultProject, threadHardware } from '../core/model.ts'
import { benchFit, fitReceiverGeometry } from '../core/fit.ts'
import { readProject } from '../core/io.ts'
import { plan } from '../core/geometry.ts'
import { library, profile, rfFixture } from './fixture.mjs'

test('CNC review package includes part parameters and machining callouts', () => {
  const p = rfFixture()
  const files = cncReviewFiles(p,library,'step script','cadquery==2.6.1')
  const manifest = JSON.parse(files['cnc-manifest.json'])
  assert.equal(manifest.purpose,'cnc-review')
  assert.equal(manifest.units,'mm')
  assert.equal(manifest.schemaVersion,2)
  assert.equal(manifest.parts.length,6)
  const outer = manifest.parts.find(part=>part.id==='outerLeft')
  assert.equal(outer.taps,null)
  assert.deepEqual(outer.integralEar.adapterOffset,[6,0.1])
  assert.ok(outer.bounds[0] > outer.parameters.width)
  assert.ok(!manifest.parts.some(part=>part.id==='ear-left' || part.id==='ear-right'))
  assert.equal(outer.parameters.device_holes.length,2)
  assert.deepEqual(manifest.parts.find(part=>part.id==='innerRight').parameters.channel_z,[4,34])
  assert.match(files['CNC-REVIEW.md'],/Blind dovetail undercut/)
  assert.match(files['CNC-REVIEW.md'],/One solid with rack and chassis clearance holes/)
  assert.match(files['CNC-REVIEW.md'],/preliminary or synthetic/)
  const zip = unzipSync(makeZip(files))
  assert.ok(zip['cnc-step.py'])
  assert.ok(zip['requirements-cnc.txt'])
  assert.ok(!Object.keys(zip).some(name=>name.endsWith('.stl') || name.endsWith('.step')))
})

test('CNC keeps tap pilots for an outer adapter that reuses an existing ear', () => {
  const p = rfFixture()
  p.leftEar.kind = 'metal'
  const files = cncReviewFiles(p,library,'','')
  const {parts} = JSON.parse(files['cnc-manifest.json'])
  const left = parts.find(part=>part.id==='outerLeft')
  const right = parts.find(part=>part.id==='outerRight')
  assert.deepEqual(left.taps,{designation:'M3 × 0.5',drillDiameter:2.5,modelDepth:6.7})
  assert.equal(left.integralEar,null)
  assert.equal(right.taps,null)
  assert.ok(right.integralEar)
  assert.match(files['CNC-REVIEW.md'],/Separate ear/)
})

test('wide ears are separate CNC parts with rack slots, and each side can be overridden', () => {
  const p = defaultProject(profile('shure-slxd4'),null)
  p.fabrication = 'cnc'
  const partsFor = project=>JSON.parse(cncReviewFiles(project,library,'','')['cnc-manifest.json']).parts
  const parts = partsFor(p)
  assert.equal(parts.length,4)
  assert.ok(parts.find(part=>part.id==='outerRight').taps)
  const ear = parts.find(part=>part.id==='blanking-panel')
  assert.equal(ear.parameters.rail_travel,2)
  assert.equal(ear.parameters.rail_diameter,7.2)
  assert.equal(ear.parameters.rail_spacing,31.75)
  p.rightEar.attachment = 'integral'
  const edited = partsFor(p)
  assert.equal(edited.length,3)
  const outer = edited.find(part=>part.id==='outerRight')
  assert.equal(outer.taps,null)
  assert.ok(outer.integralEar.parameters.width>100)
  assert.ok(edited.find(part=>part.id==='outerLeft').taps)
})

test('CNC handoff flags blank faces and bench racks and enforces fit errors', () => {
  const samson = profile('samson-ur7')
  const project = defaultProject(samson,samson)
  const files = cncReviewFiles(benchFit(project),library,'','')
  assert.match(files['CNC-REVIEW.md'],/blank device mounting face/)
  assert.match(files['CNC-REVIEW.md'],/custom bench envelope/)
  assert.throws(()=>cncReviewFiles(project,library,'',''),/fit checks/)
})

test('thin UR7 CNC review and plastic fit proofs both export integral brackets', () => {
  const p = fitReceiverGeometry({...defaultProject(profile('samson-ur7'),profile('samson-ur7')),fabrication:'cnc'})
  const files = cncReviewFiles(p,library,'','')
  const {parts} = JSON.parse(files['cnc-manifest.json'])
  assert.equal(parts[0].parameters.width,5)
  assert.equal(parts[0].taps,null)
  assert.equal(parts.length,4)
  const proof = projectFiles(p,library)
  assert.match(proof['outerLeft.scad'],/Integral outer bracket fit proof/)
  assert.ok(!proof['ear-left.scad'])
  assert.match(proof['hardware.md'],/integral outer brackets/)
})

test('joining screw choices update bores, tap pilots, head seats, lengths and the hardware list', () => {
  const p = defaultProject(profile('shure-slxd4'),profile('shure-slxd4'))
  p.fabrication = 'cnc'
  p.leftEar.attachment = 'screwed'
  p.hardware = {...threadHardware('#6-32'),headStyle:'countersunk',headDiameter:6.9}
  p.fasteners = {centre:{thread:'M4',length:30},rear:{thread:'#4-40'}}
  p.rear = {...p.rear,enabled:true,ports:2,setback:50}
  const fitted = fitReceiverGeometry(p)
  const files = cncReviewFiles(fitted,library,'','')
  const {parts} = JSON.parse(files['cnc-manifest.json'])
  const find = id => parts.find(part=>part.id===id).parameters
  assert.equal(parts.find(part=>part.id==='outerLeft').taps.designation,'#6-32 UNC')
  assert.equal(find('ear-left').head_angle,82)
  assert.ok(find('ear-left').head_depth>1.5 && find('ear-left').head_depth<1.8)
  assert.equal(find('ear-left').ear_diameter,3.9)
  assert.equal(find('ear-left').rail_diameter,7.2)
  assert.equal(find('innerRight').lock_diameter,4.5)
  assert.equal(find('rear-bracket').lock_diameter,4.5)
  assert.equal(find('rear-bracket').panel_bolt_diameter,3.2)
  assert.equal(find('rear-bnc-panel').bolt_diameter,3.2)
  assert.match(files['hardware.md'],/#6-32 UNC by 3\/8 in \(82° countersunk/)
  assert.match(files['hardware.md'],/M4 × 0.7 by 30 mm/)
  assert.match(files['hardware.md'],/#4-40 UNC by 1\/2 in/)
  assert.deepEqual(readProject(files['project.json']),fitted)

  fitted.hardware.length = 25.4
  fitted.fasteners.centre.length = 6
  fitted.fasteners.rear.length = 100
  assert.deepEqual(plan(fitted).issues.filter(issue=>issue.severity==='error').map(issue=>issue.code),
    ['ear-screw-length','centre-screw-length','rear-screw-length'])
  assert.throws(()=>cncReviewFiles(fitted,library,'',''),/fit checks/)
})

test('metric countersinks use 90° and require enough flange material', () => {
  const p = defaultProject(profile('shure-slxd4'),null)
  p.fabrication = 'cnc'
  p.hardware = {...threadHardware('M4'),headStyle:'countersunk',headDiameter:8.96}
  const fitted = fitReceiverGeometry(p)
  const ear = plan(fitted).parts.find(part=>part.id==='ear-left')
  assert.equal(partParameters(ear).head_angle,90)
  fitted.leftEar.thickness = 3
  assert.ok(plan(fitted).issues.some(issue=>issue.code==='ear-head'))
})
