# CNC preset fit review

The menu offers only CNC review layouts. The failing legacy study and wider bench fixture remain importable examples. They have different mounting assumptions and are outside the main preset list.

| Preset | Rack usable width | Modeled assembly | Width left after the 1 mm installation allowance |
| --- | ---: | ---: | ---: |
| Custom starter | 449 mm | 217 mm | 231 mm |
| Dual Samson UR7 | 449 mm | 448 mm | 0 mm |
| Samson UR7 + Shure SLXD4 | 449 mm | 445.7 mm | 2.3 mm |
| Dual Shure SLXD4 | 449 mm | 427.7 mm | 20.3 mm |
| Single Shure SLXD4 | 449 mm | 217 mm | 231 mm |
| Single Shure SLXD4, compact rack | 220 mm | 217 mm | 2 mm |

The assembly width includes both chassis, the two outer brackets and the centre pair where present. The dual UR7 uses 5 mm outer brackets and an 8 mm centre pair. The other presets start with 10 mm outer brackets and, for two receivers, a 13.7 mm centre. The calculation also checks each side after applying horizontal offset. Both rack widths use the 1U height envelope. The compact rail dimensions are estimates.

## Antenna relocation

Front or Rear under each receiver is the desired connector location. The default comes from the profile. Keeping the native location adds no cuts. Setting a different location checks the number of profile connectors and searches the receiver's adapters for clear channels. It keeps manual settings in the project. Changing back to the native location removes the automatically added features.

- The [Samson manual](https://www.presence.qc.ca/Content/Images/uploaded/Samson_manuel_SynthSeven.pdf#page=8) shows one front BNC jack at each end of the UR7. For a pair with two antennas per receiver the planner assigns one outer and one centre channel. The 8 mm centre of the 449 mm preset is too narrow for the configured 3 mm grooves and 1.25 mm back wall. The planner needs at least an 8.8 mm centre away from the dovetail, which gives a nominal 448.8 mm assembly and requires 449.8 mm including the installation allowance. The wider bench option and [rear routing example](../examples/cnc-routing/samson-rear.json) use this wider centre and add a [four-port bolt-on rear plate](REAR_BNC_MOUNT.md).
- The single SLXD4 19-inch front relocation can use both integral flanges. The planner adjusts flange thickness to the configured bulkhead limit and checks the bodies and rack hardware.
- Two SLXD4 receivers requesting front relocation need a separate four port bulkhead panel. Only two flange locations are available, and each has to pass its own clearance check. The export carries the external panel note.

## Before ordering

- The UR7's published rounded height still needs a chassis measurement. At 449 mm the dual preset uses the full installation allowance. Any additional width from your actual rack, chassis or screw heads must be resolved before ordering.
- Enter measured hole coordinates, existing thread sizes, head geometry and usable insertion depths. The supplied receiver profiles still give drillable blank faces.
- Measure rail spacing, clear width and usable depth. Include installed connector projections, cable bends, ventilation and tool access. The planner checks entered envelopes and does not choose a cable length or route cable in 3D outside the grooves.
- Have the shop review cutter access in the female dovetail, the integral flange's inside radius, the fit tolerance and coating allowance. Perform a supported first article fit and mechanical validation before assigning any load rating.

The [preset projects](../examples/cnc-presets) and [routing projects](../examples/cnc-routing) use the same planner as the browser. CI renders and reloads each package's native STEP solids.
