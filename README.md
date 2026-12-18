# RackForge

RackForge designs modular rack mounts for wireless receivers. Print plastic fit proofs, then prepare native STEP solids for CNC machining review. It includes an experimental sliding joint, interchangeable rack ears, drillable adapters, optional RG316 channels and rear bulkhead brackets.

See the [changelog](CHANGELOG.md) for release notes.

## Run locally

Requires Node.js 22.12 or newer. OpenSCAD is required for local mesh rendering.

```sh
npm ci
npm run dev
```

Open the address Vite prints. The **Custom** preset starts with an editable receiver on the left and a blanking panel on the right. The built-in presets start with sheet metal outer ears. The front/rear antenna selectors start at each receiver’s native location. In sheet metal mode, relocated antennas use externally routed jumpers. Select the receivers, review **Fit checks**, then use **Download fit proof package** for the project, assembly, component sources and hardware notes. Configuration can always be saved while fit checks are unresolved. Import a saved project or a device profile from JSON.

Receiver changes automatically size the adapters for the selected rack and load the new receiver's mounting pattern when the profile has one. Turn off **Auto fit adapters when receivers change** to keep manual dimensions. If the receiver pair needs more width, **Use wider bench layout** applies a clearly marked custom envelope when the other fit checks pass. The dual UR7 bench model uses a 500 mm front panel and 470 mm usable width.

The **Integrated CNC brackets** option sizes the outer adapters without reserving space for separate ear screws. With the preliminary UR7 dimensions, auto fit can produce a nominal **448 mm** assembly in the **449 mm** rack envelope, with 5 mm outer brackets and an 8 mm centre. The [thin CNC example](examples/samson-449-cnc) still needs physical verification. Generated ears at least 60 mm wide default to separate screw-on flanges. Override either side under **Connector and rack ears**. **Rack envelope** controls the horizontal slot travel, and **Show screws** lets you inspect those openings in the preview.

Choose **Sheet metal outer ears** to generate two single-bend ears with horizontal rack slots. Each side leg bolts directly to its receiver using a known or custom chassis pattern. Blank mode leaves the leg drillable. The width budget includes sheet thickness and chassis screw projection. Recessed coax channels are disabled throughout this mode, and antenna jumpers route externally. See the [dual UR7 sheet study](examples/samson-sheet) and [fabrication notes](CNC_MACHINING.md#sheet-metal-ears).

Open **Joining screws** to choose M3, M4 or M5 metric threads, or #4-40, #6-32 or #8-32 UNC threads. Start with M3 and the automatic stock length for each joint. A beveled countersunk head is optional for separate ears when the flange has enough material. Centre locks and rear plate screws use socket heads with washers and nuts. The hardware list records the selected lengths.

In **Rack envelope → Rack size**, choose 19-inch (the default), 10-inch compact, or Custom. Both presets assume 1U. The compact preset starts with a nominal 254 mm panel, estimated 236.5 mm rail centres and 220 mm usable width. Measure your enclosure before relying on the compact dimensions. See the [Digitus 10-inch hardware reference](https://www.assmann.com/product-pdf/4016032474265?PL=en).

The browser depicts planning envelopes. Open the standalone `assembly.scad` for the shaped model and a component SCAD for manufacturing. Render the component with F6 in OpenSCAD, then export STL. For command line workflows, see [DEVELOPMENT.md](DEVELOPMENT.md).

Use **Bill of materials** to review quantities or download the live CSV. The fit-proof and metal review ZIPs also include `bom.csv`. Formed sheet parts show a flat-blank estimate for quoting. The fabricator confirms the alloy, gauge and developed flat size. Chassis and rack screws still require hardware measurements when their thread or length is unknown.

## Publish with GitHub Pages

In **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**. The `github-pages` environment must allow version tags matching `v*`. Publish a GitHub release for a version tag such as `v0.2.2` to deploy that tagged commit. The workflow publishes the generated `dist/` folder and reports the site URL in its deployment job. Pushes and pull requests continue to run verification.

See the [CNC preset fit review](docs/CNC_PRESET_REVIEW.md) for preset clearances, antenna routing and the checks that still need hardware measurements. The [rear BNC mounting guide](docs/REAR_BNC_MOUNT.md) covers connector selection and the removable plate.

## From fit proof to CNC

Use plastic parts to check fit with the receiver independently supported. For the metal version, choose **Download CNC review package**. It includes machining notes and a local STEP exporter for individual parts. Review the design and drawings with the shop before ordering. See [CNC_MACHINING.md](CNC_MACHINING.md).

## First prototype

- Print the RF-DT1 male and female coupons from [the STL folder](prototypes/stl) or render [their SCAD sources](prototypes/coupons). Start with 0.25, 0.35 and 0.45 mm. Keep each pair marked.
- The [449 mm Samson study](examples/samson-449-study) records why 5/9/5 mm fails with the selected printed ears.
- The [Samson bench example](examples/samson-bench) contains four drillable side adapters with no invented receiver mounting coordinates. It is laid out in a custom 500 mm front panel reference so it can be used to study the parts on a bench. Its rack ears have that custom hole spacing.
- The [dual SLXD4 example](examples/shure-slxd4-dual) uses the 19 inch rack preset. The [synthetic mixed example](examples/synthetic-mixed) includes an antenna and rear joining bracket. Its mounting holes belong to virtual test fixtures.

Use [MEASUREMENT_GUIDE.md](MEASUREMENT_GUIDE.md) and [docs/PHYSICAL_VALIDATION.md](docs/PHYSICAL_VALIDATION.md) before attaching prototype parts to hardware. See [ROADMAP.md](ROADMAP.md) for unfinished work. Physical testing is pending.

## Repository map

| Area | Contents |
| --- | --- |
| `app/` | React controls and interactive assembly preview |
| `core/` | Project data, fit rules, component placement and packaging |
| `cad/` | Shared OpenSCAD solids |
| `profiles/`, `schemas/` | Versioned profile records and JSON contracts |
| `examples/`, `prototypes/` | Reproducible projects and coupon sources |
| `scripts/`, `tests/` | Generation, schema, fit and mesh checks |

Licensing is pending. See [PROJECT.md](PROJECT.md).
