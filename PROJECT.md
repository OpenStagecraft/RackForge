# RackForge

RackForge designs interchangeable mounting adapters for half rack equipment. The first reference is a pair of Samson Synth 7 UR7 receivers in a 19 inch, 1U rack. The design separates receiver mounting patterns, the centre joint and the rack ears so a device profile can serve multiple assemblies.

The prototype targets bench fit and test printing. The published UR7 dimensions leave 19 mm for hardware before clearance. A joint that exceeds that budget must be identified before export. Physical measurements and testing govern any installation decision. See [ROADMAP.md](ROADMAP.md).

## Current status

Workflows cover single and paired receivers, drillable pads, custom patterns and known profiles. The RF-DT1 geometry provides separate centre halves, a positive mechanical lock and configurable ease of fit. Printed or metal reference ears, coax channels, bracket options, a responsive planner and standalone CAD packaging are available.

The 449 mm UR7 CNC example uses integral outer brackets and an 8 mm centre. The nominal width fits with 1 mm left for installation. The rounded 45 mm height, setback and all device mounting details still need physical measurements. The separate bench study uses a custom envelope for checking the first fit proof.

Wide CNC ears default to separate parts that can be cut from plate. The rack slots provide horizontal adjustment. The separate ears, centre lock and removable rear plate each accept metric or UNC joining screws with a geometry-based length recommendation.

The sheet metal outer-ear mode keeps RF-DT1 at the centre and replaces the outer adapters with formed ears. The dual UR7 study reserves 11 mm at the centre using a 1.5 mm sheet and 2 mm screw projection allowance on each side. Recessed coax channels are disabled in that mode.

## Licensing recommendation

Consider MIT for application code and CERN-OHL-P-2.0 for the hardware CAD and interface specification. Consider CC0-1.0 for contributed measurement records after confirming contributor consent. Decide scope, SPDX identifiers and contribution terms before public release. No final licence has been selected.

The installation workflow now targets CNC machined metal after a supported plastic fit proof. The CNC review package includes a native STEP exporter and identifies unresolved fixture, tolerance, tooling and fastener decisions. See [CNC_MACHINING.md](CNC_MACHINING.md).
