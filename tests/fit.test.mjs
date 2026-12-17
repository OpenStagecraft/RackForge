import assert from 'node:assert/strict'
import test from 'node:test'
import { benchFit, fitReceiverGeometry, selectReceiver, suggestBenchFit } from '../core/fit.ts'
import { minimumAdapterWidths, plan } from '../core/geometry.ts'
import { readProject } from '../core/io.ts'
import { defaultProject } from '../core/model.ts'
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
  assert.ok(next.leftOuter >= min.outer && next.rightOuter >= min.outer && next.centreWidth >= min.centre)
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
