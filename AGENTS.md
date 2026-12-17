# RackForge repository guide

Keep inputs in millimetres, with X across the rack, Y measured rearward from the rail plane, and Z measured up. Keep layout, validation, and component parameters in `core/`, reusable solids in `cad/`, and UI interactions in `app/`. Build UI features against the same project validator used by the CLI.

Record unknown measurements as null. Keep synthetic fixtures in tests. Preserve the provenance and revision of every profile. Version any incompatible change to a mating interface.

Run `npm run check`, `npm test`, and `npm run build`. Install OpenSCAD and run `npm run test:mesh` for CAD changes. Regenerate committed manufacturing examples with `npm run examples`.

Make focused local commits. Obtain explicit authorization before pushing or publishing.
