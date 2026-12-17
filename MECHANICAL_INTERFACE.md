# RF-DT1 mechanical interface

RF-DT1 pairs a male rail and female socket along Y. Each adapter attaches to its own receiver. The chassis facing surface is the local X=0 datum. The outward face lies at X=`(centreWidth - tolerance)/2`. The two outward faces are separated by the tolerance at final assembly.

| Feature | Prototype dimension |
| --- | --- |
| Rail projection from male face | 2.5 mm |
| Rail height at root and tip | 5 mm and 10 mm |
| Rail start from the front | 3 mm |
| Rail end | 4 mm before the shortest chassis end, capped at 105 mm before the 4 mm allowance |
| Minimum engagement | 30 mm |
| Nominal tolerance in project | 0.30 mm. Pocket expansion is applied in Z and the assembly gap is applied in X. |
| Rear lock | Two 3.4 mm bores along X, 8 mm behind the deeper chassis, at midpoint Z ±6 mm |
| Rear tail | 16 mm beyond the deeper chassis |
| Height datum | Common chassis bottom, dovetail centred in the configured adapter height |
| Gap floor | Twice the sum of 2.5 mm groove depth and minimum wall, plus tolerance. Extra material may be needed for channels and receivers. |

The undercut captures vertical and lateral motion along the engagement. The rear through bolts resist axial separation and help constrain twist. They use metal washers and locking nuts at accessible end faces. Axial sliding clearance depends on installation space and the equipment surrounds. The rear locking tail is an experimental extension from the mounting plate. Strength and failure modes require bench measurement. The default is M3. When changing the centre thread, regenerate both adapter halves and the optional carrier to match the new clearance bore. The RF-DT1 sliding geometry and lock datums stay the same. Test coupons keep their M3 lock hole.

1. Fit each adapter to its receiver using the existing threads. Set all centre screw heads flush or recessed from the outward face.
2. Align the rail with the open front end of the socket. Slide the male side rearward until the tail bolt holes align. Do this with both chassis supported at the same height.
3. Insert the two through bolts, washers and locking nuts. If using the rear joining bracket, slide its wings over the tail and use longer bolts through the bracket and tail. Verify usable thread engagement, torque and tool clearance.
4. To service, support both receivers, remove the two screws and slide the male half toward the front. Remove rack ears and withdraw the assembly first if there is insufficient room in the rack.

## Design choices

| Connection | Trade-off |
| --- | --- |
| Sliding dovetail | Provides a captured joint with one continuous engagement. Requires predictable clearances and access along Y. |
| Plain tongue and groove | Easier to print and measure. Requires additional constraint against lateral pullout. |
| I-beam style interlock | Can offer several engagement surfaces. Thin return lips compete for the same width and are sensitive to print quality. |
| Bolted connection | Gives a positive stop and uses standard metal hardware. Access between the chassis is restricted, so the first design places through bolts behind both devices. |

The first design preserves a solid section around the centre joint. Outer web recesses can preserve a solid perimeter and pads near a measured screw pattern. Top and bottom wraparound lips are absent. Compare the bare section and recessed section using the same fixture and material.

## Ear interface

The printed example uses two bolts along Y per ear at the rack faceplate midpoint ±9 mm. Their X position is the center of the corresponding outer adapter. A side loaded hex slot and a heat set bore are alternate baseline variants. A custom metal retention selection gives pilot holes for a separate hardware detail. Check the complete hardware geometry and retention before using any bolt. Metal reference ears describe a layout envelope and can be used to compare candidate hardware. The current interface does not presume any manufacturer's existing ear matches.

## RF routing through the module

Chassis-facing coax grooves open at both ends of each adapter, including the centre tail. A printed outer ear extends each groove forward through the flange. Supply matching reliefs in a metal ear if using this route. The chassis covers the groove until its rear plane. A coax strap can support the exposed run after the chassis.

The rear bracket wings occupy the band around the two locking bolts. Place centre channels above or below that band when using the rear bracket. The BNC centres are outboard of both wings, with clearance for the configured bodies. The planner reserves space after the tail for the bend radius before the rear plate. The sample project tests clearance for the straight passages, the approach to the plate and typical bends in CAD. Confirm the actual cable routing and connector dimensions on the bench.
