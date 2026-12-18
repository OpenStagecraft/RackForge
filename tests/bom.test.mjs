import assert from 'node:assert/strict'
import test from 'node:test'
import { billOfMaterials, bomCsv } from '../core/bom.ts'
import { cncReviewFiles } from '../core/cnc.ts'
import { projectFiles } from '../core/export.ts'
import { plan } from '../core/geometry.ts'
import { createPreset } from '../core/presets.ts'
import { fixture, library, rfFixture } from './fixture.mjs'

test('sheet BOM derives stock estimates from the formed ears and leaves unknown chassis screws open', () => {
  const p = createPreset('samson-cnc')
  const layout = plan(p)
  const rows = billOfMaterials(p,layout)
  const find = item=>rows.find(row=>row.item===item)
  assert.equal(find('Sheet metal left rack ear').quantity,1)
  assert.match(find('Sheet metal left rack ear').specification,/1.5 mm sheet; estimated flat blank 213.1 × 43.66 mm/)
  assert.match(find('Sheet metal left rack ear').notes,/K = 0.4/)
  assert.equal(find('Sheet metal right rack ear chassis screws').quantity,null)
  assert.equal(find('Rack screws').quantity,4)
  assert.match(find('Rack screws').notes,/9.2 × 7.2 mm/)
  assert.equal(find('Centre lock screws').quantity,2)
  assert.match(find('Centre lock screws').specification,/M3 × 0.5; 16 mm/)
  assert.equal(find('Centre lock washers').quantity,4)
  assert.equal(find('Ear attachment screws'),undefined)

  const csv = bomCsv(rows)
  assert.equal(projectFiles(p,library)['bom.csv'],csv)
  assert.match(cncReviewFiles(p,library,'','')['bom.csv'],/estimated flat blank 213.1/)
  p.sheet = {thickness:2,radius:2,screwProjection:2}
  assert.notEqual(bomCsv(billOfMaterials(p,plan(p))),csv)
})

test('measured screw items use the modeled stack and selected imperial locks keep their lengths', () => {
  const p = {...fixture(),fabrication:'sheet',fasteners:{centre:{thread:'#6-32',length:25.4}}}
  const rows = billOfMaterials(p,plan(p))
  const chassis = rows.find(row=>row.item==='Sheet metal left rack ear chassis screws')
  assert.equal(chassis.quantity,2)
  assert.match(chassis.specification,/M3; grip 1.5 mm; under-head limit from profile 5.5 mm/)
  assert.match(rows.find(row=>row.item==='Centre lock screws').specification,/#6-32 UNC; 1 in/)
  assert.match(rows.find(row=>row.item==='Centre lock screws').notes,/Selected length/)
})

test('BOM counts the rear plate, installed bulkheads, coax and optional relocation parts', () => {
  const p = rfFixture()
  p.fabrication = 'cnc'
  const rows = billOfMaterials(p,plan(p))
  assert.equal(rows.find(row=>row.item==='Rear BNC bulkheads').quantity,4)
  assert.match(rows.find(row=>row.item==='Removable rear BNC mounting plate').specification,/2.5 mm plate; flat blank/)
  assert.equal(rows.find(row=>row.item==='Rear plate screws').quantity,2)
  assert.equal(rows.find(row=>row.item==='Coax jumpers').quantity,6)

  const single = createPreset('single')
  single.antennaTargets = {left:'front'}
  const relocated = billOfMaterials(single,plan(single))
  assert.equal(relocated.find(row=>row.item==='Coax jumpers').quantity,2)
})

test('CNC review quantities follow the STEP parts even when exporting a plastic project', () => {
  const p = fixture()
  const files = cncReviewFiles(p,library,'','')
  const manifest = JSON.parse(files['cnc-manifest.json'])
  assert.ok(manifest.parts.find(part=>part.id==='outerLeft').integralEar)
  assert.match(files['bom.csv'],/Left outer adapter with integral flange/)
  assert.doesNotMatch(files['bom.csv'],/Ear attachment screws|Ear captive nuts/)
  assert.match(projectFiles(p,library)['bom.csv'],/Ear attachment screws|Ear captive nuts/)
})

test('CSV escapes quoted fields and neutralizes spreadsheet formulas in imported text', () => {
  const csv = bomCsv([{item:'Part, "left"',quantity:null,specification:'=1+1',notes:'Verify'}])
  assert.ok(csv.includes('"Part, ""left""","","\'=1+1","Verify"'))
})
