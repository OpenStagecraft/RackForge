import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { cncReviewFiles } from '../core/cnc.ts'
import { makeZip } from '../core/export.ts'
import { defaultProject } from '../core/model.ts'
import { benchFit } from '../core/fit.ts'
import { library, profile, rfFixture } from './fixture.mjs'

test('CNC review package includes part parameters and machining callouts', () => {
  const p = rfFixture()
  const files = cncReviewFiles(p,library,'step script','cadquery==2.6.1')
  const manifest = JSON.parse(files['cnc-manifest.json'])
  assert.equal(manifest.purpose,'cnc-review')
  assert.equal(manifest.units,'mm')
  assert.equal(manifest.parts.length,7)
  const outer = manifest.parts.find(part=>part.id==='outerLeft')
  assert.deepEqual(outer.taps,{designation:'M3 × 0.5',drillDiameter:2.5,modelDepth:6.7})
  assert.equal(outer.parameters.device_holes.length,2)
  assert.deepEqual(manifest.parts.find(part=>part.id==='innerRight').parameters.channel_z,[4,34])
  assert.match(files['CNC-REVIEW.md'],/Blind dovetail undercut/)
  assert.match(files['CNC-REVIEW.md'],/preliminary or synthetic/)
  const zip = unzipSync(makeZip(files))
  assert.ok(zip['cnc-step.py'])
  assert.ok(zip['requirements-cnc.txt'])
  assert.ok(!Object.keys(zip).some(name=>name.endsWith('.stl') || name.endsWith('.step')))
})

test('CNC handoff flags blank faces and bench racks and enforces fit errors', () => {
  const samson = profile('samson-ur7')
  const project = defaultProject(samson,samson)
  const files = cncReviewFiles(benchFit(project),library,'','')
  assert.match(files['CNC-REVIEW.md'],/blank device mounting face/)
  assert.match(files['CNC-REVIEW.md'],/custom bench envelope/)
  assert.throws(()=>cncReviewFiles(project,library,'',''),/fit checks/)
})
