import assert from 'node:assert/strict'
import test from 'node:test'
import { cncReviewFiles } from '../core/cnc.ts'
import { partParameters, projectFiles } from '../core/export.ts'
import { fitReceiverGeometry } from '../core/fit.ts'
import { plan } from '../core/geometry.ts'
import { readProject } from '../core/io.ts'
import { createPreset, presets } from '../core/presets.ts'
import { fixture, library } from './fixture.mjs'

test('sheet ear thickness and screw heads determine the dual UR7 width budget', () => {
  const p = createPreset('samson-cnc')
  p.antennaTargets = {left:'rear',right:'rear'}
  p.adapters.innerLeft.channels = [9]
  const layout = plan(p)
  assert.equal(layout.occupied,448)
  assert.equal(layout.remaining,1)
  assert.equal(layout.canExport,true)
  assert.equal(layout.parts.filter(part=>part.module==='rf_sheet_ear').length,2)
  assert.ok(!layout.parts.some(part=>part.id.startsWith('outer') || part.module==='rf_cable'))
  assert.ok(layout.antennaRoutes.every(route=>route.channels===0))
  assert.ok(layout.issues.some(issue=>issue.code==='sheet-channels'))
  assert.ok(layout.issues.some(issue=>issue.code==='sheet-drill'))
  assert.deepEqual(readProject(projectFiles(p,library)['project.json']),p)
  p.centreWidth = 12
  assert.equal(plan(p).canExport,false)
  assert.equal(fitReceiverGeometry(p).centreWidth,11)
})

test('formed ear exports share rack slots and chassis clearance holes, with cut-through side holes', () => {
  const p = {...fixture(),fabrication:'sheet'}
  const files = cncReviewFiles(p,library,'','')
  const parts = JSON.parse(files['cnc-manifest.json']).parts
  const left = parts.find(part=>part.id==='ear-left')
  assert.equal(left.module,'rf_sheet_ear')
  assert.equal(left.handedness,-1)
  assert.equal(left.taps,null)
  assert.equal(left.parameters.rail_travel,2)
  assert.equal(left.parameters.thickness,1.5)
  assert.deepEqual(left.parameters.side_holes,[[124,11.1,3.4],[134,27.1,3.4]])
  assert.equal(parts.find(part=>part.id==='ear-right').handedness,1)
  assert.ok(projectFiles(p,library)['ear-left.scad'].includes('side_holes ='))
  assert.match(files['CNC-REVIEW.md'],/develop the flat pattern/)

  p.adapters.outerLeft.mode = 'custom'
  p.adapters.outerLeft.holes = [{...p.left.mounts.left[0],u:0.2}]
  assert.ok(plan(p).issues.some(issue=>issue.code==='sheet-hole-edge'))
})

test('the sheet blanking panel mounts to the right face of a single receiver', () => {
  const p = {...fixture(),right:null,fabrication:'sheet'}
  const layout = plan(p)
  const rightPanel = layout.parts.find(part=>part.id==='blanking-panel')
  const receiver = layout.parts.find(part=>part.id==='receiver-left')
  assert.equal(layout.occupied,204)
  assert.equal(layout.canExport,true)
  assert.equal(rightPanel.module,'rf_sheet_ear')
  assert.equal(rightPanel.origin[0],receiver.origin[0]+receiver.size[0])
  assert.equal(rightPanel.sign,1)
  const parameters = partParameters(rightPanel)
  assert.equal(parameters.thickness,1.5)
  assert.ok(parameters.leg_depth>p.frontSetback)
  assert.deepEqual(parameters.side_holes,[[126,11.1,3.4],[136,27.1,3.4]])
  const files = cncReviewFiles(p,library,'','')
  const panel = JSON.parse(files['cnc-manifest.json']).parts.find(part=>part.id==='blanking-panel')
  assert.equal(panel.module,'rf_sheet_ear')
  assert.deepEqual(panel.parameters.side_holes,parameters.side_holes)

  const custom = plan(createPreset('custom'))
  assert.equal(custom.parts.find(part=>part.id==='blanking-panel').module,'rf_sheet_ear')
  assert.ok(custom.issues.some(issue=>issue.code==='sheet-drill' && issue.message.includes('Right blanking panel')))
})

test('new projects and all built-in presets default to sheet metal', () => {
  for (const preset of presets) {
    const p = createPreset(preset.id)
    const layout = plan(p)
    assert.equal(p.fabrication,'sheet')
    assert.equal(layout.canExport,true,preset.id)
    assert.ok(layout.parts.some(part=>part.module==='rf_sheet_ear'),preset.id)
  }
})

test('chassis screw countersinks validate gauge and export tapered seats on both sheet ears', () => {
  const p = {...fixture(),fabrication:'sheet'}
  p.adapters.outerLeft.countersink = {diameter:6.72,angle:90}
  p.adapters.outerRight.countersink = {diameter:6.0,angle:82}
  assert.ok(plan(p).issues.some(issue=>issue.code==='sheet-countersink'))
  assert.equal(plan(p).canExport,false)
  p.sheet = {thickness:2.2,radius:1.5,screwProjection:0}
  const layout = plan(p)
  assert.equal(layout.canExport,true)
  const files = cncReviewFiles(p,library,'','')
  const manifest = JSON.parse(files['cnc-manifest.json'])
  for (const [side,angle,diameter] of [['left',90,6.72],['right',82,6]]) {
    const ear = manifest.parts.find(part=>part.id==='ear-'+side)
    const hole = ear.parameters.side_holes[0]
    assert.equal(hole[3],diameter)
    assert.ok(Math.abs(hole[4]-(diameter-hole[2])/(2*Math.tan(angle*Math.PI/360)))<1e-8)
    assert.equal(hole[5],angle)
    assert.match(files['bom.csv'],new RegExp(`Flat-head countersunk, ${angle}°`))
  }
  assert.match(files['bom.csv'],/overall length limit from profile 6.2 mm/)
  assert.match(files['CNC-REVIEW.md'],/countersinks as a secondary operation/)
  assert.match(projectFiles(p,library)['ear-left.scad'],/6.72, 1.66, 90/)
  assert.deepEqual(readProject(files['project.json']),p)
})

test('solid centre adapters support countersinks without altering existing counterbores', () => {
  const p = {...fixture(),fabrication:'cnc'}
  p.adapters.innerLeft.countersink = {angle:90,diameter:6.72}
  const files = cncReviewFiles(p,library,'','')
  const {parts} = JSON.parse(files['cnc-manifest.json'])
  assert.equal(parts.find(part=>part.id==='innerLeft').parameters.device_holes[0][5],90)
  assert.equal(parts.find(part=>part.id==='innerRight').parameters.device_holes[0].length,5)
  assert.match(files['bom.csv'],/Flat-head countersunk, 90°/)
})
