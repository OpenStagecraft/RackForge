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

The exporter builds one native solid per component from the project parameters. Existing metal reference ears, electronics, fasteners and drilling templates are excluded. The CLI reloads each STEP and checks that it is still one valid solid with the expected bounds and volume.

## Review with your shop

- **Outer adapters.** The STEP shows pilot bores for the specified tapped front holes. The drawing needs the thread callout, usable thread depth, required screw engagement and bottom clearance. Check that the chassis screws clear the tapped holes and associated hardware.
- **Centre pair.** The RF-DT1 socket is an undercut with a stop. Ask the machinist to confirm tool approach, the internal corner radius, end relief and finish allowances for both halves. Get an agreed tolerance stack for clearance and movement before purchasing. A shop that cannot reach the undercut may need an open ended socket or a separately bolted centre design.
- **RF paths.** The STEP uses straight U-shaped grooves with the fit proof's nominal section. Specify deburring, end relief and surface treatment where cable and chassis make contact. Printed flares and lightening recesses are omitted.
- **Mounting and support.** Request a first article, then check the assembled mount with the intended fasteners, rack and rear support. Machining the parts does not establish a load rating.

6061-T6 aluminum is a starting point for a quote. Agree on alloy, temper, finish, tolerances, quantity, thread treatment and all critical datums with the shop. The generated dimension sheet is a reference for preparing the final engineering drawing. Vendor review and a first article are still needed. In particular, the 449 mm UR7 study remains blocked and the wider bench case is unsuitable as a basis for standard rack hole spacing.

Both services accept STEP and a companion technical drawing. Upload individual parts through the shop's quote portal after approving the drawings. [PCBWay CNC quote requirements](https://www.pcbway.com/rapid-prototyping/manufacture/?type=2) · [JLCCNC ordering guide](https://jlccnc.com/help/article/how-to-place-cnc-orders)
