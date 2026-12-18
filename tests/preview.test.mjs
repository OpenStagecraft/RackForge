import assert from 'node:assert/strict'
import test from 'node:test'
import { horizontalSlotOutline, previewCorners } from '../app/previewLayout.ts'
import { renderPreview } from '../app/previewRender.ts'
import { plan } from '../core/geometry.ts'
import { createPreset } from '../core/presets.ts'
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

function frame(parts, angle) {
  const width = 600, height = 300
  const pixels = new Uint8ClampedArray(width*height*4)
  const {owners,project} = renderPreview(parts,angle,false,'',width,height,pixels)
  return {
    owners, pixels,
    pixelAt(point) {
      const [x,y] = project(point)
      return Math.floor(y)*width+Math.floor(x)
    },
  }
}

test('rack slots remain perforated when aligned with the camera and keep their screws as they rotate', () => {
  const p = defaultProject(profile('shure-slxd4'),null)
  p.fabrication = 'cnc'
  const parts = plan(p).parts.filter(part=>part.size.every(n=>n>0))
  const ears = parts.filter(part=>part.module==='rf_ear')
  const screws = parts.filter(part=>part.id.includes('-rack-screw-'))
  assert.equal(screws.length,4)
  const outline = horizontalSlotOutline(7.2,2)
  assert.equal(Math.max(...outline.map(v=>v[0]))-Math.min(...outline.map(v=>v[0])),9.2)

  const hidden = parts.filter(part=>!part.fastener)
  for (const angle of [-20,-10,0,10,20]) {
    const view = frame(hidden,angle)
    for (const ear of ears) for (const hole of ear.faceHoles.filter(hole=>hole.travel===2)) {
      const x = ear.origin[0]+ear.sign*hole.x, z = ear.origin[2]+hole.z
      assert.equal(view.owners[view.pixelAt([x,hole.depth/2,z])],0,ear.id+' slot at '+angle+'°')
      assert.equal(view.owners[view.pixelAt([x+ear.sign*6,0,z])],hidden.indexOf(ear)+1)
    }
  }
  for (const angle of [-75,-60,-30,0,30,60,75]) {
    const view = frame(parts,angle)
    for (const screw of screws) assert.ok(view.owners.includes(parts.indexOf(screw)+1),screw.id+' at '+angle+'°')
  }
})

test('overlapping parts use per-pixel depth independent of draw order', () => {
  const box = (id,kind,origin,size)=>({id,name:id,kind,origin,size,args:[],module:'box'})
  const plate = box('plate','printed',[-35,0,0],[70,3,22])
  const receiver = box('receiver','device',[-12,3,0],[24,60,45])
  const screw = {
    ...box('screw','metal',[0,0,11],[8,25,8]),
    fastener:{axis:'y',direction:1,diameter:4,length:22,head:8,headHeight:3},
  }
  for (const angle of [-70,-40,0,40,70]) {
    const front = frame([plate,receiver,screw],angle)
    const reverse = frame([screw,receiver,plate],angle)
    // Test the projected slot position and the shaft behind its opaque plate.
    assert.equal(front.owners[front.pixelAt([0,-3.1,11])],3)
    assert.notEqual(front.owners[front.pixelAt([0,9,11])],3)
    assert.deepEqual(front.pixels,reverse.pixels)
  }
})

test('BNC openings are visible from the rack front and rear with connectors hidden', () => {
  const front = createPreset('single')
  front.leftEar.frontBnc = true
  const rear = rfFixture()
  rear.bnc.flat = 5
  rear.bnc.rearDoubleFlat = true
  for (const [project,id,angle] of [[front,'ear-left',0],[rear,'rear-bnc-panel',180]]) {
    const parts = plan(project).parts
    const panel = parts.find(part=>part.id===id)
    const cutouts = panel.faceHoles.filter(hole=>hole.flat!==undefined)
    const exposed = frame([panel],angle)
    const attached = frame([panel,...parts.filter(part=>part.module==='rf_bulkhead')],angle)
    assert.equal(cutouts.length,id==='ear-left' ? 1 : 4)
    for (const hole of cutouts) {
      const x = panel.origin[0]+(panel.sign ?? 1)*hole.x
      const point = [x,panel.origin[1]+hole.depth/2,panel.origin[2]+hole.z]
      assert.equal(exposed.owners[exposed.pixelAt(point)],0)
      assert.ok(attached.owners[attached.pixelAt(point)]>1)
      if (hole.doubleFlat) {
        const faceY = panel.origin[1]+hole.depth
        for (const sign of [-1,1]) {
          assert.equal(exposed.owners[exposed.pixelAt([x+sign*6,faceY,point[2]])],1)
        }
      }
    }
  }
})
