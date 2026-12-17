import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { cncReviewFiles } from '../core/cnc.ts'
import { makeZip, projectFiles } from '../core/export.ts'
import { defaultProject } from '../core/model.ts'
import { benchFit, fitReceiverGeometry } from '../core/fit.ts'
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

test('CNC keeps tap pilots only for an outer adapter that reuses an existing ear', () => {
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
  assert.match(files['CNC-REVIEW.md'],/Reused external ear/)
})

test('CNC uses an integral right blanking flange for a single receiver', () => {
  const p = defaultProject(profile('shure-slxd4'),null)
  const files = cncReviewFiles(p,library,'','')
  const {parts} = JSON.parse(files['cnc-manifest.json'])
  assert.equal(parts.length,2)
  assert.equal(parts[1].id,'outerRight')
  assert.equal(parts[1].taps,null)
  assert.ok(parts[1].integralEar.parameters.width > 100)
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
