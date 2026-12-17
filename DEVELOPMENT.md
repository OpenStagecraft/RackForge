# Development

Use Node.js 22.12 or newer and install OpenSCAD for rendering. OpenSCAD 2021.01 is the reference CLI version for the initial prototype.

```sh
npm ci
npm run check
npm test
npm run build
npm run examples
npm run test:mesh
```

`dist/` is the static production site. Use `npm run preview` for the production preview. The tests load every device profile through the same schema used in the browser and exercise assembly planning, unsafe geometry, feature collisions, files and ZIP round trips.

## Export and render

```sh
npm run generate -- examples/shure-slxd4-dual/project.json out/shure --mesh=stl
npm run generate -- coupons out/coupons --mesh=3mf
openscad --export-format binstl -o out/shure/innerLeft.stl out/shure/innerLeft.scad
RACKFORGE_STL_DIR=out/mesh npm run test:mesh
```

Choose a different OpenSCAD binary with the `OPENSCAD` environment variable. Mesh checks exercise representative components and check triangle count, finite dimensions, sensible bounds, positive volume, connectivity and orientation of paired triangle edges. Sampled coupon intersections test assembly clearance at multiple points. These checks apply to the generated meshes. Printer tolerance and mechanical performance still require the physical validation plan.

Without a mesh flag the generator exports OpenSCAD and project files without launching a renderer. The optional STL and 3MF flags batch render individual components with OpenSCAD. The SCAD assembly is a multi-material viewing reference. Render individual component files for slicing. Batch generation requires a fresh or empty output folder to avoid confusing earlier parts with the current selection. For a CLI supporting 3MF, use `openscad -o part.3mf part.scad` for a single part.

The RF example also runs CAD intersection checks on the full coax passages through printed ears and centre tails, sampled cable bends around the bracket wings, and the BNC shaft and body envelopes at all four positions.

## Native CNC review solids

The browser builds a CNC review manifest from the same fitting plan as the plastic proof. The optional [CadQuery STEP workflow](CNC_MACHINING.md) uses Python 3.12 and the pinned `requirements-cnc.txt`. Run `npm run generate:cnc -- examples/synthetic-mixed/project.json out/cnc-rf` in that environment to exercise the adapted metal parts and check STEP round trips, including the rear bracket and RF channels.
