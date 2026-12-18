# Hardware and assembly notes

RackForge 0.2.1, RF-DT1, PETG, 0.4 mm nozzle.

- Four rack screws and matching washers or cage nuts for your rails. Rack slots add 2 mm total left/right travel around each 7.2 mm clearance opening. Use washers or heads that fully bridge the slots.
- Four ear screws, M3 × 0.5 by 12 mm (socket-head, length under head). Check installed ear setback, recess, thread reach and protrusion.
- Four metal M3 nuts. Check actual across flats and thickness against the pockets.
- Two M3 × 0.5 by 30 mm socket-head centre through screws (length under head), four washers and two matching locking nuts. Check service clearance at the rear tail.
- Two M3 × 0.5 by 12 mm socket-head rear plate screws (length under head), four washers and two matching nuts. Verify the stack with the selected hardware.
- Secure the BNC bulkheads with their own panel nuts before fastening the plate to the carrier. Keep the inboard plugs and both tool paths accessible.
- 4 50 ohm BNC bulkhead connectors. Confirm flats, nut wrench access, maximum panel thickness and cable projections against the datasheet.
- 6 RG316 cables in the selected channels. Choose cable and connector lengths after checking routes and bend radii.

Use bom.csv for flat-head angle, head diameter and length convention. Match the purchased screw to the modeled countersink. Rack slots use flat-bearing heads or washers.

- Left outer adapter: 2 modeled holes. Confirm receiver thread and maximum safe insertion before selecting screws.
- Left centre adapter: 2 modeled holes. Confirm receiver thread and maximum safe insertion before selecting screws.
- Right centre adapter: 2 modeled holes. Confirm receiver thread and maximum safe insertion before selecting screws.
- Right outer adapter: 2 modeled holes. Confirm receiver thread and maximum safe insertion before selecting screws.

Attach each adapter independently using existing receiver holes. Recess centre screw heads flush.
Slide the assembled receivers together from the front of the female track. Install both rear through bolts.
Slide the assembly into the rack with rear support in place. Reverse these steps for service.

**All-plastic builds require separate support.** Use a rack shelf or other independent support that carries the receivers’ full weight. Printed adapters can bend, creep or break under load. Validate the final assembly before putting it into service.

- **unverified**: Bench fixture: Synthetic holes for automated CAD checks. No relationship to any receiver.
- **unverified**: Bench fixture: Synthetic holes for automated CAD checks. No relationship to any receiver.
- **warning**: Left outer adapter: keeping solid material around the unmeasured drill area, the joint or cable paths.
- **unverified**: Verify the selected 50-ohm BNC jack-to-jack bulkhead cutout, flats, thread length and nut tool against its drawing. Mount the bulkheads on the removable plate before installing the carrier.
- **unverified**: This project contains a synthetic test fixture.
