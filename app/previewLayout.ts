import type { Part } from '../core/geometry.ts'
import type { Vec } from '../core/model.ts'

function explodedOffset(part: Part, hasRightReceiver: boolean): Vec {
  // Keep the stack ordered from left ear to right ear, even when the
  // centre joint sits to one side of the rack midpoint.
  const group = part.id.split('-cable-')[0]
  const receiverShift = hasRightReceiver ? 36 : 0
  const outerShift = receiverShift + 16
  let x = 0
  if (group.startsWith('receiver-left')) x = -receiverShift
  else if (group.startsWith('receiver-right')) x = receiverShift
  else if (group === 'innerLeft') x = -12
  else if (group === 'innerRight') x = 12
  else if (['outerLeft','ear-left','front-bnc-0'].includes(group)) x = -outerShift
  else if (['outerRight','ear-right','blanking-panel','front-bnc-1'].includes(group)) x = outerShift

  const y = part.id.startsWith('rear-bnc-') ? 52 : part.module === 'rf_rear' ? 22
    : part.module === 'rf_ear' || part.id.startsWith('front-bnc-') ? -18 : 0
  const z = part.kind === 'device' ? 0 : part.kind === 'metal' ? 25 : 12
  return [x,y,z]
}

export function previewCorners(part: Part, exploded: boolean, hasRightReceiver: boolean): Vec[] {
  const sign = part.sign ?? 1
  const [dx,dy,dz] = exploded ? explodedOffset(part,hasRightReceiver) : [0,0,0]
  const origin = [...part.origin] as Vec
  if (part.module === 'rf_bulkhead' || part.module === 'rf_cable') {
    origin[0] -= part.size[0]/2
    origin[2] -= part.size[2]/2
  } else if (part.module === 'rf_bolt') {
    origin[1] -= part.size[1]/2
    origin[2] -= part.size[2]/2
  }
  return Array.from({length:8},(_,i) => [
    origin[0]+dx+((i&1) ? sign*part.size[0] : 0),
    origin[1]+dy+((i&2) ? part.size[1] : 0),
    origin[2]+dz+((i&4) ? part.size[2] : 0),
  ])
}
