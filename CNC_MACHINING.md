# From a plastic fit proof to CNC machining

RackForge uses printed parts to check the shape of a mount with the receivers supported on a bench or shelf. The intended mounting parts are machined metal, subject to shop review and physical testing of the complete assembly.

## Prepare and export

1. Measure the rack and receivers. Enter actual mounting holes, screw sizes and maximum insertion depth. Verify that the fit checks pass for the intended rack.
2. Print a fit proof, including a centre coupon if applicable. Check holes, screw and tool access, cable routing and disassembly while the receivers are independently supported.
3. Select **Download CNC review package** in the app. The ZIP includes project JSON, assembly SCAD for the fit proof, dimensions, a part list, machining notes and the STEP exporter.
4. Unzip the package and run the following from that directory with Python 3.12 and CadQuery.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-cnc.txt
python cnc-step.py cnc-manifest.json step
```

From the repository you can generate the review package and STEP files in one command after installing the same dependencies.

```sh
RACKFORGE_CAD_PYTHON=.venv/bin/python npm run generate:cnc -- project.json out/cnc
```

The exporter builds one native solid per machined component. Generated ears 60 mm wide or more default to a separate part with two attachment screws, so a wide flange can come from plate stock. Narrow ears default to an integral flange. Override either side in **Connector and rack ears**. The assembly SCAD and its dimension sheet describe the separate parts used for the plastic fit proof. Existing metal reference ears, electronics, fasteners and drilling templates are excluded. The CLI reloads each STEP and checks that it is still one valid solid with the expected bounds and volume. Use a fresh output folder when replacing a package with a different set of STEP parts.

Under **Rack envelope**, adjust **Rack slot left/right travel**. The default adds 2 mm across the horizontal opening (±1 mm around the centre). For the default 7.2 mm clearance diameter, each slot is 9.2 × 7.2 mm. Use screw heads or washers that bridge the opening and fit your actual rail hardware. Screw models appear in the assembly preview and assembly SCAD for reference. STEP part files contain the cut material and no reference screws.

## Review with your shop

- **Integral outer brackets.** The rack flange and chassis adapter share one solid. The rack uses clearance slots and the chassis uses clearance holes. Chassis screws use the receiver's existing threads and rack screws use the rails or separate nuts. Confirm the inside corner radius, chassis screw access and the stock needed for the flange with the shop.
- **Screwed ears.** Generated wide ears export as their own STEP file, with outer rack slots and two attachment clearance holes. The adapter has pilots and separate thread callouts. Quote the ear from plate stock where suitable.
- **Reused metal ears.** The separate outer adapter retains pilot bores for the ear screws. The drawing needs the thread callout, usable thread depth, required screw engagement and bottom clearance. Check that the chassis screws clear this hardware.
- **Centre pair.** The RF-DT1 socket is an undercut with a stop. The locks and optional rear bracket use through bolts and separate nuts. Ask the machinist to confirm tool approach, internal corner radius, end relief and finish allowances for both halves. Get an agreed tolerance stack for clearance and movement before purchasing. A shop that cannot reach the undercut may need an open ended socket or a separately bolted centre design.
- **RF paths.** The STEP uses straight U-shaped grooves with the fit proof's nominal section. Specify deburring, end relief and surface treatment where cable and chassis make contact. Printed flares and lightening recesses are omitted.
- **Mounting and support.** Request a first article, then check the assembled mount with the intended fasteners, rack and rear support. Machining the parts does not establish a load rating.

Under **Joining screws**, choose a thread and use the automatic length as a starting point. It checks the selected stack, including the modeled blind hole for a separate ear or the washer and nut allowance for a through screw. Confirm available full thread depth, screw length tolerance and bottom clearance with the shop. A socket head has a flat bearing face and its length is measured from under the head. The optional flush ear head uses a tapered seat and its length includes the head. RackForge uses 90° for the metric flat-head option and 82° for UNC. Confirm head diameter and angle on the exact screw drawing. [Unbrako metric head guide](https://www.westfieldfasteners.co.uk/Datasheets/Unbrako_Eng_Guide.pdf#page=42), [Unbrako inch head guide](https://www.unbrako.com.au/images/downloads/engg_guide.pdf#page=16).

6061-T6 aluminum is a starting point for a quote. Agree on alloy, temper, finish, tolerances, quantity, thread treatment and all critical datums with the shop. The generated dimension sheet is a reference for preparing the final engineering drawing. Vendor review and a first article are still needed. The legacy UR7 study still exceeds the width budget. The separate [thin CNC review example](examples/samson-449-cnc) uses 5 mm integral outer brackets and an 8 mm centre. The chassis and hardware consume 448 mm of the 449 mm envelope, leaving 1 mm for installation. Measure the actual chassis and rack before relying on that margin. The wider bench fixture uses custom rail hole spacing.

Both services accept STEP and a companion technical drawing. Upload individual parts through the shop's quote portal after approving the drawings. [PCBWay CNC quote requirements](https://www.pcbway.com/rapid-prototyping/manufacture/?type=2) · [JLCCNC ordering guide](https://jlccnc.com/help/article/how-to-place-cnc-orders)

## Sheet metal ears

Choose **Sheet metal outer ears** and set the gauge thickness, inside bend radius and maximum side screw projection in **Connector and rack ears**. Each ear uses one 90° bend between its rack flange and chassis leg. For a single receiver, the right blanking panel also has a bent leg that mounts to the receiver’s right side. The planner checks rack clearance, horizontal slots, side hole placement, and recorded chassis keepouts. The 9.5 mm flange floor is an initial screening value. Check the shop's actual minimum flange and hole-to-bend distance for the selected stock and tooling.

Download the sheet metal review package and use the included STEP exporter. Each formed ear exports as one solid, alongside separate machining solids for the existing centre joint. Ask the sheet-metal shop to develop the flat pattern with its bend allowance. [Ready Set Cut bending guidelines](https://www.readysetcut.ca/bending-guidelines-3/) · [SendCutSend bending specifications](https://sendcutsend.com/materials/processing-min-max/)

The UR7 example reserves 3.5 mm per side for 1.5 mm sheet and 2 mm screw-head projection. It budgets an 11 mm centre and 1 mm installation clearance. Its legs have no measured UR7 chassis hole pattern. Verify geometry with both receivers supported before committing to material, gauge or an installation. Route relocated coax externally.

The included BOM estimates each 90° ear blank using the straight lengths between the bend tangencies plus the neutral-axis bend allowance. It uses K = 0.4 for planning. Confirm the actual K-factor and flat pattern with the shop for the chosen stock and tooling. [SendCutSend bend allowance calculator](https://sendcutsend.com/bending-calculator/)

### Countersunk chassis screws

In an adapter’s settings, enable **Countersink chassis screw holes** and enter the purchased screw’s head diameter and included angle. RackForge generates the tapered seat from the exposed face in both STEP and OpenSCAD. The BOM specifies flat-head hardware and measures its length including the head. A drillable blank has no seats until you provide the hole pattern.

The sheet design check reserves at least 0.4 mm of straight bore below the seat. For example, a 6.72 mm head with a 90° included angle and 3.4 mm clearance hole requires 1.66 mm of countersink depth. Use thicker stock or a documented smaller head if the selected gauge is insufficient. Confirm the countersinking operation with the fabricator. Rack slots use flat-bearing hardware with adequate washer or head coverage.
