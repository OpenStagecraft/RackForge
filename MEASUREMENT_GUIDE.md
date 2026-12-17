# Measure the Samson UR7 and your rack

Use a caliper and a straight edge or square. Photograph the datum and hole locations with scale if possible. Record dimensions for both receivers and note the serial or hardware revision if fit differs.

1. Measure each bare enclosure's width and height near the front and rear, with and without any removable feet. Record the widest points, upper or lower lips and chassis recesses. Measure the separate fascia size and its X/Y/Z projections. These checks resolve the rounded 45 mm height.
2. Measure the actual clear rack width through the rails, behind the flanges and at the intended rear support. Record rail hole spacing, panel mounting depth, actual vertical clearance in the intended slot and side screw head clearance.
3. For both left and right sides, locate each existing threaded hole from the front chassis plane and chassis bottom. Record thread, pitch, washer and head diameter, head height, accessible recess and maximum screw insertion. Confirm depth from documentation or the original hardware before trying a longer screw.
4. Measure receiver depth to the chassis rear, rear control and plug projections, cable gland or strain relief, vent positions, rear holes and clearance needed for hands or a tool. Check service access for both M3 centre tail bolts.
5. Measure offset, barrel diameter, flange dimensions, flat, clearance nut and maximum panel thickness for your actual BNC bulkhead connectors. Check the right angle BNC jumper length and plug orientation at the front. Record the cable maker's static and repeated bend radius.
6. Measure any candidate metal ears including flange dimensions, material thickness, attachment offsets and both screw patterns. Check whether spare original ear and kit screws are available as references.
7. Record rail and rear support spacing. Measure how far a powered receiver can project before connectors meet the lid, rails or the equipment immediately above and below.

Use the [template](docs/device-profile-template.json). Keep results for separate receivers if hardware differs. For a blank adapter, transfer the hole pattern to a paper or sacrificial template off the receiver. Use the existing threads in the device.

Once the side screw heights are recorded, choose cable centre heights in separate clear bands. Measure from the chassis bottom on each side. Check clearance under the front rail ear, behind the chassis and around the centre lock bolts before adding these heights as `cableChannelZ.left` or `cableChannelZ.right`. Record the cable outer diameter and any zones that must remain open for ventilation.
