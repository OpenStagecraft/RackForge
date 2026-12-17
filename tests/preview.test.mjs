import assert from 'node:assert/strict'
import test from 'node:test'
import { fastenerFaces, horizontalSlotOutline, occludes, previewBounds, previewCorners } from '../app/previewLayout.ts'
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

test('rack slots are horizontal material openings and the visible screw heads clear the ears', () => {
  const p = defaultProject(profile('shure-slxd4'),null)
  p.fabrication = 'cnc'
  const {parts} = plan(p)
  const ears = parts.filter(part=>part.module==='rf_ear')
  const screws = parts.filter(part=>part.id.includes('-rack-screw-'))
  assert.equal(screws.length,4)
  for (const ear of ears) {
    assert.equal(ear.faceHoles.filter(hole=>hole.travel===2).length,2)
    const outline = horizontalSlotOutline(7.2,2)
    assert.equal(Math.max(...outline.map(v=>v[0]))-Math.min(...outline.map(v=>v[0])),9.2)
    for (const screw of screws.filter(part=>part.attachedTo===ear.id)) {
      const headTop = fastenerFaces(screw,false,false).at(-2).points[0]
      for (const angle of [-75,-30,0,30,75]) {
        const a = angle*Math.PI/180
        const toward = [-0.91*Math.sin(a),-0.91*Math.cos(a),0.43]
        assert.equal(occludes(headTop,toward,previewBounds(previewCorners(ear,false,false))),false)
      }
    }
  }
})
