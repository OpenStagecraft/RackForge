# Architecture

A project JSON stores rack dimensions, receiver profile snapshots, component options and print assumptions. The TypeScript layout calculates positions, checks feature clearances and produces a component plan. The browser draws planning envelopes from the same plan. The exported OpenSCAD assembly calls the same solid modules as each standalone part. The CLI can render those files independently.

Assembly axes are X across the rack, Y rearward from the rails and Z up. The local adapter frame uses positive X away from the chassis, Y rearward and Z up. The generator mirrors parts from this frame. Dimensions that affect mating live in the versioned interface, separate from the device profiles.

The initial plan has two slots, with the second optionally a panel. A layout pass emits a list of placed parts so preview and export do not depend on the number of devices. Future layouts can add other placement strategies.

## Data flow

1. AJV admits project and profile JSON against Draft 7 schemas. Projects carry profile snapshots. A changed database profile cannot silently change an older export.
2. The planner applies rack, device, part and feature rules. It returns placed component parameters and a set of errors, warnings and unverified observations. Errors always block manufacturing exports. Unverified observations require experimental mode.
3. The canvas preview uses planner bounds, face cutouts and reference fasteners. Orthographic projection and a per-pixel depth buffer resolve visibility for every surface. The same depth result drives click selection. The assembly SCAD contains the full part geometry.
4. The exporter emits trusted module calls with numerical or validated data arguments. The app downloads individual files or a ZIP. The CLI invokes the same TypeScript and loads the same library from disk.

The browser is static. Files stay in the browser unless the user separately transfers them. The production bundle supports relative asset paths. Receiver offsets are bottom aligned. The rack preset uses a centered row plus a programmable lateral offset. Profile connector zones and recesses use face coordinates defined in [DEVICE_PROFILES.md](DEVICE_PROFILES.md). Side keepouts are conservative. Chassis recesses are recorded for future features. The planner does not route cables in 3D or model structural loads.

## CAD process

Version RF-DT1 fixes the cross section and minimum engagement. A project picks total gap, manufacturing tolerance and a seating depth consistent with the shorter profile. A receiver face can differ on each side. Body blocks are conservatively solid around the joint and surfaces marked for drilling. Known outer mounting patterns can use an optional recessed web with preserved screw pads. Mechanical comparison and dimensions are in [MECHANICAL_INTERFACE.md](MECHANICAL_INTERFACE.md).

Browser OpenSCAD WebAssembly is a follow-up. The OpenSCAD Playground provides a reference for a worker, virtual file system and output handling. A future browser renderer should lazy load a pinned binary, impose memory and time limits, allow cancellation, preserve the CLI as the reference and compare actual meshes. See [OpenSCAD Web Playground](https://github.com/openscad/openscad-playground).

The CNC review exporter serializes the same named component parameters into a JSON manifest. The downloadable Python script builds native STEP solids with CadQuery and applies process specific features such as integral outer brackets and tap pilots for reused ears. The browser keeps its static build and the CAD kernel runs locally. STEP outputs are reviewed separately from the plastic geometry. See [CNC_MACHINING.md](CNC_MACHINING.md).

Sheet fabrication mode replaces outer adapters with formed 90° ears. The width planner uses the sheet gauge and the configured chassis screw projection. OpenSCAD and CadQuery consume the same bend, slot and side-hole parameters. The shop develops the flat pattern from the formed STEP. Channel settings are ignored by geometry and automatic antenna routing in this mode.
