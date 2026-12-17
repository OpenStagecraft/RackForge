# Rendered RF example review

![Rendered removable BNC plate, carrier and centre adapter](rf-review.png)

The [synthetic RF project](../examples/synthetic-mixed/project.json) has two RG316 channels in each centre adapter and one in each outer adapter. The profiles specify 4 and 34 mm from the chassis bottom. Those offsets belong only to the synthetic fixtures. Real receiver profiles have unknown cable heights.

The [centre adapter STL](../examples/synthetic-mixed/stl/innerRight.stl) has grooves from the front through the entire 185 mm body, including the rear locking tail. The outer adapter paths include matching reliefs in both printed ear flanges. Cable exits clear the lock screws and the rear bracket wings leave open bands above and below the fasteners.

The [compact carrier STL](../examples/synthetic-mixed/stl/rear-bracket.stl) is 23.3 mm wide. The [removable BNC plate STL](../examples/synthetic-mixed/stl/rear-bnc-panel.stl) is 126.1 × 2.5 × 21.2 mm. Two M3 screws hold the plate to the carrier. The BNC connectors clamp onto the flat plate with their own panel nuts. The four openings have wrench clearance from the carrier and one another.

OpenSCAD checks confirm six continuous cable passages, four unobstructed example bends with the 25 mm radius, the two aligned plate fastener bores, and four clear BNC bores and tool envelopes. Every exported example STL was checked for a connected, closed mesh with positive enclosed volume. Check actual connectors, wrench access and plug projections on the bench. See [rear BNC mounting](REAR_BNC_MOUNT.md).
