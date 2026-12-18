import { billOfMaterials, bomCsv } from './bom.ts'
import { strToU8, zipSync } from 'fflate'
import { designWall, integralEar, joint, plan, rackSlotTravel } from './geometry.ts'
import type { FastenerFit, Layout, Part, Value } from './geometry.ts'
import { GENERATOR, INTERFACE, outerWidths } from './model.ts'
import type { Project } from './model.ts'
import { projectProblem } from './io.ts'
import { earScrewRange, headAngle, screwLengthLabel, suggestedLength, threadCallout } from './fasteners.ts'

const colors = {device: [0.22,0.26,0.32], printed: [0.2,0.65,0.77], metal: [0.68,0.73,0.78], rf: [0.92,0.46,0.18]}
function scad(value: Value): string {
  if (value === null) return 'undef'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('CAD parameters must be finite numbers.')
    return Number(value.toFixed(6)).toString()
  }
  if (Array.isArray(value)) return '[' + value.map(scad).join(', ') + ']'
  return JSON.stringify(value)
}
function comment(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]/g, ' ')
}
function header(title: string, p?: Project) {
  const profile = (side: 'left' | 'right') => {
    const item = p?.[side]
    return item ? `${comment(item.id)} revision ${item.revision}` : 'blank'
  }
  return [
    '// RackForge ' + GENERATOR + ' • ' + comment(title),
    '// Mating interface: ' + INTERFACE + ' • units: mm',
    '// Plastic fit proof. Keep equipment independently supported during fit checks.',
    ...(p ? [`// Left: ${profile('left')} | right: ${profile('right')}`,
      `// Print: ${p.print.material}, ${p.print.nozzle} mm nozzle, ${designWall(p)} mm ${p.fabrication==='cnc' ? 'nominal minimum design wall' : 'minimum wall'}.`] : []),
    '',
  ].join('\n')
}
const parameters: Record<string, string[]> = {
  rf_adapter: ['width','length','height','role','fit','rail_end','lock_y','lock_z','lock_diameter','dovetail',
    'device_holes','channel_z','channel_width','channel_depth','wall','ribbed','ear_z','ear_diameter',
    'retention','nut_af','nut_depth','nut_angle','insert_diameter','insert_depth'],
  rf_ear: ['width','height','thickness','setback','adapter_width','boss_x','bolt_z','ear_diameter',
    'head_diameter','head_depth','rail_x','rail_spacing','rail_diameter','bnc_x','bnc_diameter','bnc_flat',
    'channel_z','channel_width','channel_depth','rail_travel','head_angle'],
  rf_sheet_ear: ['width','height','thickness','bend_radius','leg_depth','rail_x','rail_spacing','rail_diameter',
    'rail_travel','bnc_x','bnc_diameter','bnc_flat','side_holes'],
  rf_rear: ['width','height','thickness','run','centre_width','wing','wing_z','lock_y','lock_z','lock_diameter',
    'port_x','bnc_diameter','bnc_flat','strain_relief','panel_bolt_z','panel_bolt_diameter'],
  rf_bnc_panel: ['width','height','thickness','bolt_z','bolt_diameter','port_x','bnc_diameter','bnc_flat','double_flat','strain_relief'],
  rf_template: ['depth','height','holes'],
}
function invocation(part: Part): string {
  return `${part.module}(${part.args.map(scad).join(', ')});`
}
function standalone(part: Part): string {
  const names = parameters[part.module]
  if (!names || names.length !== part.args.length) throw new Error('Missing CAD parameter names for ' + part.id)
  const declaration = names.map((name, i) => `${name} = ${scad(part.args[i])};`).join('\n')
  const local = `${part.module}(${names.join(', ')});`
  // Preserve final handedness in each standalone part.
  return declaration + '\n\n' + (part.sign === -1 ? 'mirror([1, 0, 0]) ' : '') + local + '\n'
}
export function partParameters(part: Part): Record<string,Value> {
  const names = parameters[part.module]
  if (!names || names.length !== part.args.length) throw new Error('Missing CAD parameter names for ' + part.id)
  return Object.fromEntries(names.map((name,i)=>[name,part.args[i]]))
}
export function assemblySource(p: Project, layout: Layout, library: string): string {
  const lines = layout.parts.filter(part => part.module !== 'rf_template').map(part => {
    const mirror = part.sign === -1 ? 'mirror([1, 0, 0]) ' : ''
    return `// ${comment(part.name)}\ncolor(${scad(colors[part.kind])}) translate(${scad(part.origin)}) ${mirror}${invocation(part)}`
  })
  const notes = layout.issues.map(issue => `// ${issue.severity.toUpperCase()}: ${comment(issue.message)}`)
  return [header('assembly visualization',p), ...notes, library, ...lines, ''].join('\n')
}
export function coupons(library: string): Record<string,string> {
  return Object.fromEntries([0.15,0.25,0.35,0.45,0.6].flatMap(fit => ([1,2] as const).map(role => {
    const id = `coupon-${fit.toFixed(2)}-${role === 1 ? 'male' : 'female'}`
    const call = `rf_coupon(${role}, ${fit}, 6.7, 25, 48, ${joint.lockDiameter}, ${scad([joint.rise,joint.root,joint.crown,joint.railStart])});`
    // Mark on the slicer or bag, preserving the working surfaces.
    return [id + '.scad', [header(id),library,call,''].join('\n')]
  })))
}
export function hardwareList(p: Project, layout: Layout): string {
  const screwEntries = layout.parts.filter(part => part.module === 'rf_adapter')
  const ears = p.hardware
  const earScrews = p.fabrication==='sheet' ? 0 : 2 * (['left','right'] as const).filter(side=>!integralEar(p,side)).length
  const channelCount = layout.parts.filter(part => part.module === 'rf_cable').length
  const bncCount = layout.parts.filter(part => part.module === 'rf_bulkhead').length
  const {ear,centre,rear} = layout.joiningScrews
  const callout = (fit:FastenerFit) => {
    const length = fit.selected ?? fit.recommended
    return threadCallout(fit.thread) + (length === undefined ? ' (length to verify)' : ' by '+screwLengthLabel(fit.thread,length))
  }
  const head = ears.headStyle === 'countersunk'
    ? `${headAngle(ears.thread)}° countersunk flat-head, overall length`
    : 'socket-head, length under head'
  const proofRange = earScrewRange(ears,p.frontSetback,false)
  const proofLength = suggestedLength(ears.thread,proofRange.minimum,proofRange.maximum)
  const lines = [
    '# Hardware and assembly notes', '',
    `RackForge ${GENERATOR}, ${p.interfaceVersion}, ${p.print.material}, ${p.print.nozzle} mm nozzle.`, '',
    `- Four rack screws and matching washers or cage nuts for your rails. Rack slots add ${rackSlotTravel(p.rack)} mm total left/right travel around each ${p.rack.railHoleDiameter} mm clearance opening. Use washers or heads that fully bridge the slots.`,
    ...(earScrews && ear ? [
      `- ${earScrews === 4 ? 'Four' : 'Two'} ear screws, ${callout(ear)} (${head}). Check installed ear setback, recess, thread reach and protrusion.`,
      p.fabrication === 'cnc' ? `- Have the shop specify and cut the matching blind threads for separate CNC ears. Confirm full thread depth and bottom clearance. For a plastic proof with the configured ear retention, ${proofLength === undefined ? 'measure the retention stack and specify a separate screw length' : 'start with '+screwLengthLabel(ears.thread,proofLength)+' and confirm retention fit'}.`
        : ears.retention === 'captive' ? `- ${earScrews === 4 ? 'Four' : 'Two'} metal ${ears.thread} nuts. Check actual across flats and thickness against the pockets.`
        : ears.retention === 'insert' ? `- ${earScrews === 4 ? 'Four' : 'Two'} ${ears.thread} heat set inserts of the selected diameter and length.`
        : '- Fabricate or select the metal ear retention hardware before printing. The SCAD body includes pilot bores only.',
    ] : [p.fabrication==='sheet'
      ? '- The sheet ears attach directly to the chassis. Match screw length to the sheet thickness and receiver insertion depth. Route coax jumpers externally.'
      : '- The integral outer brackets use the receiver hardware and rack screws.']),
    ...(centre ? [`- Two ${callout(centre)} socket-head centre through screws (length under head), four washers and two matching locking nuts. Check service clearance at the rear tail.`] : []),
    ...(rear ? [`- Two ${callout(rear)} socket-head rear plate screws (length under head), four washers and two matching nuts. Verify the stack with the selected hardware.`,
      '- Secure the BNC bulkheads with their own panel nuts before fastening the plate to the carrier. Keep the inboard plugs and both tool paths accessible.'] : []),
    ...(bncCount ? [`- ${bncCount} 50 ohm BNC bulkhead connectors. Confirm flats, nut wrench access, maximum panel thickness and cable projections against the datasheet.`] : []),
    ...(channelCount ? [`- ${channelCount} RG316 cables in the selected channels. Choose cable and connector lengths after checking routes and bend radii.`] : []),
    '', 'Use bom.csv for flat-head angle, head diameter and length convention. Match the purchased screw to the modeled countersink. Rack slots use flat-bearing heads or washers.', '',
    ...screwEntries.map(part => {
      const count = (part.args[10] as Value[]).length
      return `- ${part.name}: ${count ? count + ' modeled holes' : 'drillable blank'}. Confirm receiver thread and maximum safe insertion before selecting screws.`
    }),
    '', 'Attach each adapter independently using existing receiver holes. Recess centre screw heads flush.',
    'Slide the assembled receivers together from the front of the female track. Install both rear through bolts.',
    'Slide the assembly into the rack with rear support in place. Reverse these steps for service.',
    '', '**All-plastic builds require separate support.** Use a rack shelf or other independent support that carries the receivers’ full weight. Printed adapters can bend, creep or break under load. Validate the final assembly before putting it into service.', '',
    ...layout.issues.map(issue => `- **${issue.severity}**: ${issue.message}`), '',
  ]
  return lines.join('\n')
}
export function dimensionSheet(p: Project, layout: Layout): string {
  const [leftOuter,rightOuter] = outerWidths(p)
  const n = (value: number) => Number(value.toFixed(2))
  const rows = layout.parts.filter(part => part.export || part.kind === 'device')
    .filter(part => part.module !== 'rf_template')
    .map(part => `| ${comment(part.name).replace(/\|/g,'\\|')} | ${part.origin.map(n).join(', ')} | ${part.size.map(n).join(' × ')} | ${part.sign === -1 ? 'Leftward' : 'Rightward'} |`)
  return [
    '# Assembly dimensions', '',
    'Millimetres throughout. X=0 is rack centre, Y=0 is the front rail plane and Z=0 is the bottom of the faceplate.', '',
    `- Front panel width: ${p.rack.panelWidth} mm. Horizontal hole spacing: ${p.rack.railSpacing} mm.`,
    `- Usable chassis envelope: ${p.rack.usableWidth} mm wide × ${p.rack.unitHeight} mm high. ${p.rack.depth===null ? 'Depth unknown.' : 'Usable depth: '+p.rack.depth+' mm.'}`,
    `- Chassis assembly width: ${n(layout.occupied)} mm. Left/right remaining width: ${n(layout.leftClear)} / ${n(layout.rightClear)} mm.`,
    `- Left/centre/right hardware: ${n(leftOuter)} / ${p.right ? p.centreWidth : 0} / ${n(rightOuter)} mm.`,
    `- Receiver front setback: ${p.frontSetback} mm. Left/right flange spans: ${layout.earWidths.map(n).join(' / ')} mm.`,
    `- Mating interface: ${p.interfaceVersion}, ${p.tolerance} mm tolerance. Minimum modeled wall: ${designWall(p)} mm.`, '',
    '| Part | Installation origin X, Y, Z | Planning envelope X × Y × Z | Local +X |',
    '| --- | --- | --- | --- |', ...rows, '',
    'Open the assembly SCAD to inspect shape details. Use component parameters for machining and check actual printer and fastener dimensions.', '',
  ].join('\n')
}
function proofFlange(p: Project, layout: Layout, part: Part) {
  const left = part.id === 'outerLeft'
  if (!(left || part.id === 'outerRight') || !integralEar(p,left ? 'left' : 'right')) return
  return layout.parts.find(item=>item.id === (left ? 'ear-left' : p.right ? 'ear-right' : 'blanking-panel'))
}

export function proofComponents(p: Project, layout: Layout) {
  return layout.parts.filter(part=>part.export && (part.module !== 'rf_ear' ||
    !integralEar(p,part.id === 'ear-left' ? 'left' : 'right')))
}

function integralProof(adapter: Part, flange: Part): string {
  const offset = adapter.origin.map((value,i)=>i === 0 ? 0 : value - flange.origin[i])
  const mirror = adapter.sign === -1 ? 'mirror([1, 0, 0]) ' : ''
  return `// Integral outer bracket fit proof. Adapter and flange use the same local X datum.
${mirror}union() {
  ${invocation(flange)}
  translate(${scad(offset)}) ${invocation(adapter)}
}
`
}

export function projectFiles(p: Project, library: string): Record<string,string> {
  const problem = projectProblem(p)
  if (problem) throw new Error(problem)
  const layout = plan(p)
  if (!layout.canExport) throw new Error('Fix blocking fit checks before exporting manufacturing geometry.')
  const parts = Object.fromEntries(proofComponents(p,layout).map(part => {
    const flange = proofFlange(p,layout,part)
    return [part.id + '.scad',[header(part.name,p),library,flange ? integralProof(part,flange) : standalone(part)].join('\n')]
  }))
  return {
    'project.json': JSON.stringify(p,null,2) + '\n',
    'assembly.scad': assemblySource(p,layout,library),
    'bom.csv':bomCsv(billOfMaterials(p,layout)),
    'hardware.md': hardwareList(p,layout),
    'dimensions.md': dimensionSheet(p,layout),
    ...parts,
  }
}
export function makeZip(files: Record<string,string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([name,value]) => [name,strToU8(value)])))
}
