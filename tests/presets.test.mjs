import assert from 'node:assert/strict'
import test from 'node:test'
import { createPreset, presets } from '../core/presets.ts'
import { nativeAntenna } from '../core/antenna.ts'
import { cncReviewFiles } from '../core/cnc.ts'
import { fitReceiverGeometry, suggestBenchFit } from '../core/fit.ts'
import { plan } from '../core/geometry.ts'
import { readProject } from '../core/io.ts'
import { library } from './fixture.mjs'

const cadPackage = p => cncReviewFiles(p,library,'','')
const manifest = p => JSON.parse(cadPackage(p)['cnc-manifest.json'])
const withTargets = (id,left,right) => ({...createPreset(id,'cnc'),antennaTargets:{left,right}})
const projected = (layout,part) => layout.parts.filter(entry=>entry.id.startsWith(part) && entry.id!=='rear-bnc-panel' && entry.module!=='rf_reference_screw')

test('every preset is a CNC layout with the intended width allowance and solid count', () => {
  const expected = {
    custom:[217,449,4], 'samson-cnc':[448,449,4], mixed:[445.7,449,4],
    shure:[427.7,449,4], single:[217,449,4], 'compact-single':[217,220,2],
  }
  for (const item of presets) {
    const p = createPreset(item.id,'cnc')
    const [width,usable,parts] = expected[item.id]
    const layout = plan(p)
    assert.equal(p.fabrication,'cnc',item.id)
    assert.ok(layout.canExport,item.id)
    assert.equal(Number(layout.occupied.toFixed(2)),width,item.id)
    assert.equal(p.rack.usableWidth,usable,item.id)
    assert.ok(usable-width>=p.rack.installX,item.id)
    assert.equal(manifest(p).parts.length,parts,item.id)
    const adapters = manifest(p).parts.filter(part=>part.id.startsWith('outer'))
    assert.equal(adapters.filter(part=>part.taps).length,['custom','single'].includes(item.id) ? 2 : 0,item.id)
  }
})

test('native antenna defaults add no holes or channels', () => {
  const mixed = createPreset('mixed','cnc')
  assert.equal(nativeAntenna(mixed.left),'front')
  assert.equal(nativeAntenna(mixed.right),'rear')
  const layout = plan(withTargets('mixed','front','rear'))
  assert.equal(projected(layout,'rear-bnc-').length,0)
  assert.ok(layout.parts.every(part=>part.kind!=='rf'))
})

test('dual UR7 uses one route per side and refuses to crowd both into an outer bracket', () => {
  const p = readProject(JSON.stringify(withTargets('samson-cnc','rear','rear')))
  const blocked = plan(p)
  assert.equal(blocked.occupied,448)
  assert.equal(blocked.canExport,false)
  assert.equal(blocked.issues.filter(i=>i.code==='antenna-route' && i.message.includes('8.8 mm')).length,2)
  assert.ok(blocked.parts.every(part=>part.kind!=='rf'))
  const bench = suggestBenchFit(p)
  assert.ok(bench)
  assert.equal(bench.centreWidth,8.8)
  assert.equal(bench.rack.purpose,'bench')
  const layout = plan(bench)
  assert.ok(layout.canExport)
  assert.equal(projected(layout,'rear-bnc-').length,4)
  for (const id of ['outerLeft','innerLeft','innerRight','outerRight']) {
    assert.equal(projected(layout,id+'-cable-').length,1)
    assert.equal(manifest(bench).parts.find(part=>part.id===id).parameters.channel_z.length,1)
  }
  const measuredRack = fitReceiverGeometry({...p,rack:{...p.rack,usableWidth:449.8}})
  assert.equal(measuredRack.centreWidth,8.8)
  assert.ok(plan(measuredRack).canExport)
})

test('front relocation puts BNC openings only where the rack flanges have room', () => {
  const single = plan(withTargets('single','front'))
  assert.equal(projected(single,'front-bnc-').length,2)
  assert.equal(single.antennaRoutes[0].externalPanel,false)
  const dual = withTargets('shure','front','front')
  const tight = plan(dual)
  assert.equal(projected(tight,'front-bnc-').length,0)
  assert.ok(tight.antennaRoutes.every(route=>route.externalPanel))
  assert.match(cadPackage(dual)['CNC-REVIEW.md'],/separate 4-port bulkhead panel/)
})

test('auto fit protects the stock behind a known screw head recess', () => {
  const p = createPreset('mixed','cnc')
  p.adapters.outerLeft.mode = 'custom'
  p.adapters.outerLeft.holes = [{u:20,z:10,diameter:3.5,head:{diameter:6,depth:5},thread:'M3',maxInsertion:4}]
  p.leftOuter = 5
  const fitted = fitReceiverGeometry(p)
  assert.equal(fitted.leftOuter,6.25)
  assert.ok(plan(fitted).canExport)
})

test('known rear plug projection can invalidate a bare chassis depth fit', () => {
  const p = createPreset('single','cnc')
  p.rack.depth = 170
  p.left.connectors = [{face:'rear',u:15,z:10,width:15,height:15,projection:20}]
  const layout = plan(p)
  assert.ok(layout.issues.some(issue=>issue.code==='connector-depth'))
  assert.equal(layout.canExport,false)
})
