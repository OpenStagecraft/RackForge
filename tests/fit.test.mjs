import assert from 'node:assert/strict'
import test from 'node:test'
import { benchFit, fitReceiverGeometry, selectReceiver, suggestBenchFit } from '../core/fit.ts'
import { minimumAdapterWidths, plan } from '../core/geometry.ts'
import { readProject } from '../core/io.ts'
import { defaultProject, rackEnvelope, rackSizeOf } from '../core/model.ts'
import { profile, synthetic } from './fixture.mjs'

const shure = profile('shure-slxd4')
const samson = profile('samson-ur7')

test('switching both Shure slots to UR7 keeps the rack and offers the matching bench model', () => {
  const initial = defaultProject(shure,shure)
  const mixed = selectReceiver(initial,'left',samson,true)
  assert.ok(plan(mixed).canExport)
  const dual = selectReceiver(mixed,'right',samson,true)
  assert.deepEqual(dual.rack,initial.rack)
  assert.ok(plan(dual).issues.some(issue=>issue.code==='width'))
  assert.equal(plan(dual).canExport,false)
  const bench = suggestBenchFit(dual)
  assert.ok(bench)
  assert.deepEqual(bench,benchFit(defaultProject(samson,samson)))
  assert.ok(plan(bench).canExport)
  assert.equal(readProject(JSON.stringify(bench)).rack.purpose,'bench')
  assert.ok(plan(bench).issues.some(issue=>issue.code==='rounded-height'))
})

test('auto fitting narrows the adapters and adjusts height within the chosen rack', () => {
  const left = synthetic(211,37)
  const right = synthetic(208,41)
  const p = defaultProject(left,right)
  assert.equal(plan(p).canExport,false)
  const next = fitReceiverGeometry(p)
  assert.deepEqual(next.rack,p.rack)
  assert.deepEqual(next.hardware,p.hardware)
  assert.ok(plan(next).canExport)
  assert.equal(next.adapterHeight,37)
  assert.ok(next.centreWidth < p.centreWidth)
  const min = minimumAdapterWidths(next)
  assert.ok(next.leftOuter >= min.left && next.rightOuter >= min.right && next.centreWidth >= min.centre)
})

test('receiver changes use the new profile and clear stale mounting and cable data', () => {
  const p = defaultProject(shure,shure)
  p.adapters.outerLeft.mode = 'custom'
  p.adapters.outerLeft.channels = [4]
  p.adapters.outerRight.channels = [34]
  const next = selectReceiver(p,'left',synthetic(),false)
  assert.equal(next.adapters.outerLeft.mode,'profile')
  assert.equal(next.adapters.innerLeft.mode,'profile')
  assert.deepEqual(next.adapters.outerLeft.channels,[])
  assert.deepEqual(next.adapters.outerRight.channels,[34])
  const single = selectReceiver(next,'right',null,true)
  assert.equal(single.adapters.outerRight.mode,'profile')
  assert.deepEqual(single.adapters.outerRight.channels,[])
})

test('bench fit does not offer a height-incompatible receiver as a width fix', () => {
  const p = defaultProject(synthetic(230,50),synthetic(230))
  assert.equal(suggestBenchFit(p),null)
})

test('rack size presets default to 19-inch and recalculate fit for compact racks', () => {
  const dual = defaultProject(shure,shure)
  assert.equal(rackSizeOf(dual.rack),'19-inch')
  const compact = rackEnvelope('10-inch')
  assert.equal(rackSizeOf(compact),'10-inch')
  assert.equal(compact.panelWidth,254)
  assert.equal(plan({...dual,rack:compact}).canExport,false)
  assert.ok(plan({...dual,right:null,rack:compact}).canExport)
  assert.equal(rackSizeOf({...compact,depth:250}),'10-inch')
  assert.equal(rackSizeOf({...compact,usableWidth:215}),'custom')
  assert.equal(rackSizeOf(benchFit(dual).rack),'custom')
})

test('receiver auto fit sizes two UR7s for the 449 mm integrated CNC envelope', () => {
  const p = {...defaultProject(shure,shure),fabrication:'cnc'}
  const mixed = selectReceiver(p,'left',samson,true)
  const dual = selectReceiver(mixed,'right',samson,true)
  assert.deepEqual(dual.rack,p.rack)
  assert.deepEqual([dual.leftOuter,dual.centreWidth,dual.rightOuter],[5,8,5])
  const layout = plan(dual)
  assert.equal(layout.occupied,448)
  assert.equal(layout.remaining,1)
  assert.ok(layout.canExport)
  assert.ok(layout.issues.some(issue=>issue.code==='rounded-height'))
  assert.equal(suggestBenchFit(dual),null)
  const withSeparateEar = fitReceiverGeometry({...dual,leftEar:{...dual.leftEar,kind:'metal'}})
  assert.equal(plan(withSeparateEar).canExport,false)
})
