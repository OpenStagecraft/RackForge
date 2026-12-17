import { assemblySource, dimensionSheet, partParameters } from './export.ts'
import { plan } from './geometry.ts'
import { projectProblem } from './io.ts'
import { GENERATOR } from './model.ts'
import type { Project } from './model.ts'

const threads = {
  M3: {pitch:0.5,pilot:2.5},
  M4: {pitch:0.7,pilot:3.3},
  M5: {pitch:0.8,pilot:4.2},
}

export function cncReviewFiles(p: Project, library: string, stepScript: string, requirements: string): Record<string,string> {
  const problem = projectProblem(p)
  if (problem) throw new Error(problem)
  const layout = plan(p)
  if (!layout.canExport) throw new Error('Resolve the fit checks before generating a CNC review package.')

  const parts = layout.parts.filter(part => part.export && part.module !== 'rf_template').map(part => {
    const parameters = partParameters(part)
    const tapped = part.module === 'rf_adapter' && parameters.role === 0
    const taps = tapped ? {
      designation: `${p.hardware.thread} × ${threads[p.hardware.thread].pitch}`,
      drillDiameter: threads[p.hardware.thread].pilot,
      modelDepth: p.hardware.retention === 'captive' ? p.hardware.nutDepth + 4
        : p.hardware.retention === 'insert' ? p.hardware.insertDepth + 1 : 4,
    } : null
    return {
      id:part.id, name:part.name, module:part.module, handedness:part.sign ?? 1,
      bounds:part.size, parameters, taps,
    }
  })
  const needsPattern = parts.some(part => part.module === 'rf_adapter' &&
    Array.isArray(part.parameters.device_holes) && part.parameters.device_holes.length === 0)
  const hasProofOnlyInputs = [p.left,p.right].some(device=>device && (device.verification.synthetic || !device.verification.measured))
  const blockers = [
    ...(hasProofOnlyInputs ? ['At least one device profile is preliminary or synthetic. Verify the actual rack and chassis measurements.'] : []),
    ...(needsPattern ? ['At least one adapter has a blank device mounting face. Supply the measured hole positions and screw details before ordering.'] : []),
    ...(p.rack.purpose === 'bench' ? ['This is a custom bench envelope. Confirm the intended rack before ordering.'] : []),
  ]
  const notes = [
    '# CNC machining review', '',
    'Design review only. Confirm fit on an independently supported prototype and obtain a shop review and approved drawing before ordering. Verify the final assembly under its intended load and service conditions.', '',
    `Generator ${GENERATOR}, ${p.interfaceVersion}, dimensions in mm. Material for an initial quote discussion: 6061-T6 aluminum. Alloy, temper and finish are pending review.`, '',
    '## Prepare a quote', '',
    '1. Generate one native solid STEP per part. Install the pinned requirements in a Python virtual environment, then run `python cnc-step.py cnc-manifest.json step`.',
    '2. Review each solid in CAD. The accompanying assembly SCAD is the fit proof reference.',
    '3. Prepare a dimensioned drawing with datums, thread and engagement depths, required corner relief, finish allowances and critical tolerances.',
    '4. Ask the supplier to confirm cutter access and fit before approving the drawing and placing any order.', '',
    '## Parts', '',
    '| STEP file | Part | Notes |', '| --- | --- | --- |',
    ...parts.map(part=>`| ${part.id}.step | ${part.name} | ${part.taps
      ? `Two front blind ${part.taps.designation} thread callouts. STEP shows Ø${part.taps.drillDiameter} × ${part.taps.modelDepth} pilot only.`
      : part.parameters.role === 2 ? 'Blind dovetail undercut. Confirm tool entry, end relief and approach with the shop.'
      : part.module === 'rf_rear' ? 'Check tool reach and inside wing radii. Consider a fabricated bracket if required.'
      : 'Check mounting hole locations, finish and edge treatment.'} |`), '',
    '## Differences from the plastic proof', '',
    '- Outer adapters replace printed nut pockets and insert bores with pilots for tapped front holes. Confirm thread class, engagement, bottom clearance and screw lengths with the shop.',
    '- CNC reference solids omit the printed web recesses. Cable grooves keep the central rounded section and omit the printed flares. Specify edge relief and verify actual cable clearance.',
    '- The dovetail, bolt pattern and component datums are retained. Resolve tooling radii, internal corners and the tolerance stack together for both halves. Printed fit values are starting geometry only.',
    '- Existing metal reference ears, drilling templates, electronics and fastener envelopes are excluded from the STEP parts.', '',
    '## Before ordering', '',
    ...blockers.map(note=>'- '+note),
    ...layout.issues.filter(issue=>issue.severity==='unverified').map(issue=>'- '+issue.message),
    '- Inspect the STEP solids and reconcile them with the final drawing. Order a first article and physically verify fit, fasteners and support before any production batch.', '',
  ].join('\n')
  return {
    'CNC-REVIEW.md':notes,
    'cnc-manifest.json':JSON.stringify({schemaVersion:1,generator:GENERATOR,interfaceVersion:p.interfaceVersion,
      purpose:'cnc-review',units:'mm',parts},null,2)+'\n',
    'project.json':JSON.stringify(p,null,2)+'\n',
    'dimensions.md':dimensionSheet(p,layout),
    'assembly-reference.scad':assemblySource(p,layout,library),
    'cnc-step.py':stepScript,
    'requirements-cnc.txt':requirements,
  }
}
