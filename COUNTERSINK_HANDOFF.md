# Chassis countersinks handoff

Work paused on 2026-12-17. The base commit is `9adc8cb`, which adds the bill of materials and CSV exports.

## Where work stopped

- The draft adds a per-adapter option for 82° or 90° flat-head chassis screws. It models tapered recesses from the exposed face in OpenSCAD and STEP. The BOM includes head diameter, angle and the overall length convention.
- New sheet metal presets preselect a 6.72 mm diameter, 90° head for the outer adapters. A blank chassis pattern still produces a drillable leg. The default 1.5 mm sheet needs review when actual holes are entered. A 6.72 mm head with a 3.4 mm clearance hole needs a 1.66 mm recess. The draft requires at least 0.4 mm of straight bore below it.
- Rack slots still use flat-bearing heads or washers. Existing counterbores without an explicit countersink keep their existing geometry.

## Verification at pause

Type checking, 48 automated tests and the production build passed. The native STEP exporter produced four solids for the synthetic flat-head fixture. The full OpenSCAD mesh run and browser check of the countersink controls were not confirmed before work paused.

If work resumes, finish those checks and decide whether the sheet presets should opt into countersinking. Confirm the intended screw drawing, material thickness and shop operation. Real receiver fit and strength still need physical validation.
