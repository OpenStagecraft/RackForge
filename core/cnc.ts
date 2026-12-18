import { billOfMaterials, bomCsv } from './bom.ts'
import { assemblySource, dimensionSheet, hardwareList, partParameters } from './export.ts'
import { cncIntegralEar, plan } from './geometry.ts'
import { projectProblem } from './io.ts'
import { GENERATOR } from './model.ts'
import type { Project } from './model.ts'

import { earSocketDepth, screwSizes, threadCallout } from './fasteners.ts'

export function cncReviewFiles(p: Project, library: string, stepScript: string, requirements: string): Record<string,string> {
  const problem = projectProblem(p)
  if (problem) throw new Error(problem)
  const layout = plan(p)
  if (!layout.canExport) throw new Error('Resolve the fit checks before generating a CNC review package.')

  const leftEar = p.fabrication!=='sheet' && cncIntegralEar(p,'left') ? layout.parts.find(part=>part.export && part.id==='ear-left') : undefined
  const rightEar = p.fabrication!=='sheet' && cncIntegralEar(p,'right') ? layout.parts.find(part=>part.export && (part.id==='ear-right' || part.id==='blanking-panel')) : undefined
  // The supplied metal ear option represents an existing part, so it stays separate.
  const parts = layout.parts.filter(part => part.export && part.module !== 'rf_template' && part !== leftEar && part !== rightEar).map(part => {
    const parameters = partParameters(part)
    const ear = part.id === 'outerLeft' ? leftEar : part.id === 'outerRight' ? rightEar : undefined
    const tapped = part.module === 'rf_adapter' && parameters.role === 0 && !ear
    const taps = tapped ? {
      designation: threadCallout(p.hardware.thread),
      drillDiameter: screwSizes[p.hardware.thread].pilot,
      modelDepth: earSocketDepth(p.hardware),
    } : null
    const adapterOffset = ear ? [part.origin[1] - ear.origin[1], part.origin[2] - ear.origin[2]] : null
    const [dy,dz] = adapterOffset ?? [0,0]
    return {
      id:part.id, name:ear ? part.name + ' with integral flange' : part.name,
      module:part.module, handedness:part.sign ?? 1,
      bounds:ear ? [Math.max(ear.size[0],part.size[0]),dy+part.size[1],Math.max(ear.size[2],dz+part.size[2])] : part.size,
      parameters, taps,
      integralEar:ear ? {parameters:partParameters(ear),adapterOffset} : null,
    }
  })
  const needsPattern = parts.some(({parameters})=>
    Array.isArray(parameters.device_holes) && parameters.device_holes.length===0 ||
    Array.isArray(parameters.side_holes) && parameters.side_holes.length===0)
  const hasProofOnlyInputs = [p.left,p.right].some(device=>device && (device.verification.synthetic || !device.verification.measured))
  const blockers = [
    ...(hasProofOnlyInputs ? ['At least one device profile is preliminary or synthetic. Verify the actual rack and chassis measurements.'] : []),
    ...(needsPattern ? ['At least one adapter has a blank device mounting face. Supply the measured hole positions and screw details before ordering.'] : []),
    ...(p.rack.purpose === 'bench' ? ['This is a custom bench envelope. Confirm the intended rack before ordering.'] : []),
  ]
  const notes = [
    '# CNC machining review', '',
    'Design review only. Confirm fit on an independently supported prototype and obtain a shop review and approved drawing before ordering. Verify the final assembly under its intended load and service conditions.', '',
    `Generator ${GENERATOR}, ${p.interfaceVersion}, dimensions in mm. ${p.fabrication==='sheet' ? 'Quote sheet ears as formed parts. Select a bendable alloy and gauge with the shop. Quote the centre adapters separately.' : 'Material for an initial quote discussion: 6061-T6 aluminum. Alloy, temper and finish are pending review.'}`, '',
    '## Prepare a quote', '',
    '1. Generate one native solid STEP per part. Install the pinned requirements in a Python virtual environment, then run `python cnc-step.py cnc-manifest.json step`.',
    '2. Review each solid in CAD. The accompanying assembly SCAD is the fit proof reference.',
    '3. Prepare a dimensioned drawing with datums, thread and engagement depths, required corner relief, finish allowances and critical tolerances.',
    '4. Ask the supplier to confirm cutter access and fit before approving the drawing and placing any order.', '',
    '## Parts', '',
    '| STEP file | Part | Envelope X × Y × Z (mm) | Notes |', '| --- | --- | --- | --- |',
    ...parts.map(part=>`| ${part.id}.step | ${part.name} | ${part.bounds.map(n=>Number(n.toFixed(2))).join(' × ')} | ${part.taps
      ? `Separate ear. Two front blind ${part.taps.designation} thread callouts. STEP shows Ø${part.taps.drillDiameter} × ${part.taps.modelDepth} pilot only.`
      : part.module === 'rf_sheet_ear' ? 'Formed sheet ear. Confirm gauge, alloy, inside radius, flange length, and hole-to-bend limits.'
      : part.integralEar ? 'One solid with rack and chassis clearance holes. Confirm the inside corner radius and screw access.'
      : part.parameters.role === 2 ? 'Blind dovetail undercut. Confirm tool entry, end relief and approach with the shop.'
      : part.module === 'rf_bnc_panel' ? 'Flat bolt-on bulkhead plate. Use the connector’s own nut and verify both-face tool clearance.'
      : part.module === 'rf_rear' ? 'Check tool reach and inside wing radii. Consider a fabricated bracket if required.'
      : 'Check mounting hole locations, finish and edge treatment.'} |`), '',
    '## Differences from the plastic proof', '',
    ...(p.fabrication==='sheet' ? ['- The ear STEP files are formed sheet reference solids. Ask the fabricator to develop the flat pattern using its material, tooling and bend allowance. Check all chassis hole locations before ordering.', '- Use externally routed coax jumpers.'] : [
    '- Generated CNC ears may be integral or separately screwed to the adapters. Separate generated ears are exported as their own solid with mounting holes. Use plate stock or review a sheet metal option for wide ears. The chassis screws use the receivers’ existing threads. Rack screws use the rack rails or nuts.']),
    ...(parts.some(({parameters})=>[parameters.side_holes,parameters.device_holes]
      .some(holes=>Array.isArray(holes) && holes.some(hole=>Array.isArray(hole) && Number(hole[5])>0)))
      ? ['- Specify the modeled countersinks as a secondary operation. Confirm the exposed side, included angle, and screw-head diameter on the drawing. See bom.csv.'] : []),
    '- The centre lock and optional rear bracket use through bolts and separate nuts.',
    ...(parts.some(part=>part.taps) ? ['- A screwed-on ear stays separate. Confirm the front thread class, engagement, bottom clearance and screw lengths with the shop.'] : []),
    ...(p.fabrication==='sheet' ? [] : ['- CNC reference solids omit the printed web recesses. Cable grooves keep the central rounded section and omit the printed flares. Specify edge relief and verify actual cable clearance.']),
    '- The dovetail, bolt pattern and component datums are retained. Resolve tooling radii, internal corners and the tolerance stack together for both halves. Printed fit values are starting geometry only.',
    '- Existing metal reference ears, drilling templates, electronics and fastener envelopes are excluded from the STEP parts.', '',
    '## Before ordering', '',
    ...blockers.map(note=>'- '+note),
    ...layout.issues.filter(issue=>issue.severity==='unverified' || issue.code==='antenna-panel').map(issue=>'- '+issue.message),
    '- Inspect the STEP solids and reconcile them with the final drawing. Order a first article and physically verify fit, fasteners and support before any production batch.', '',
  ].join('\n')
  return {
    'CNC-REVIEW.md':notes,
    'cnc-manifest.json':JSON.stringify({schemaVersion:2,generator:GENERATOR,interfaceVersion:p.interfaceVersion,
      purpose:'cnc-review',units:'mm',parts},null,2)+'\n',
    'project.json':JSON.stringify(p,null,2)+'\n',
    'bom.csv':bomCsv(billOfMaterials(p,layout,{parts,tappedEars:parts.filter(part=>part.taps).length})),
    'hardware.md':hardwareList(p,layout),
    'dimensions.md':dimensionSheet(p,layout).replace('# Assembly dimensions','# Plastic fit proof dimensions'),
    'assembly-reference.scad':assemblySource(p,layout,library),
    'cnc-step.py':stepScript,
    'requirements-cnc.txt':requirements,
  }
}
