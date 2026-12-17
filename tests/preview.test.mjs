import assert from 'node:assert/strict'
import test from 'node:test'
import { previewCorners } from '../app/previewLayout.ts'
import { plan } from '../core/geometry.ts'
import { defaultProject } from '../core/model.ts'
import { profile, rfFixture } from './fixture.mjs'

function bounds(parts, id, dual = true) {
  const part = parts.find(part => part.id === id)
  const x = previewCorners(part,true,dual).map(point => point[0])
  return [Math.min(...x),Math.max(...x)]
}

test('exploded centre adapters stay between the two receivers across rack offsets', () => {
  const shure = profile('shure-slxd4')
  for (const p of [defaultProject(shure,shure),rfFixture()]) {
    for (const offset of [-12,0,12]) {
      p.offsetX = offset
      const {parts} = plan(p)
      const ordered = ['outerLeft','receiver-left','innerLeft','innerRight','receiver-right','outerRight']
        .map(id => bounds(parts,id))
      for (let i=1; i<ordered.length; i++) assert.ok(ordered[i-1][1] < ordered[i][0])
    }
  }
})

test('exploded single receiver stays between the outer adapters', () => {
  const {parts} = plan(defaultProject(profile('shure-slxd4'),null))
  const receiver = bounds(parts,'receiver-left',false)
  assert.ok(bounds(parts,'outerLeft',false)[1] < receiver[0])
  assert.ok(receiver[1] < bounds(parts,'outerRight',false)[0])
})
