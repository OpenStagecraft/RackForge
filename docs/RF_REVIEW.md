# Rendered RF example review

![Rendered rear bracket and centre adapter](rf-review.png)

The [synthetic RF project](../examples/synthetic-mixed/project.json) has two RG316 channels in each centre adapter and one in each outer adapter. The profiles specify 4 and 34 mm from the chassis bottom. Those offsets belong only to the synthetic fixtures. Real receiver profiles have unknown cable heights.

The [centre adapter STL](../examples/synthetic-mixed/stl/innerRight.stl) has grooves from the front through the entire 185 mm body, including the rear locking tail. The outer adapter paths include matching reliefs in both printed ear flanges. Cable exits clear the lock screws and the rear bracket wings leave open bands above and below the fasteners.

The [rear bracket STL](../examples/synthetic-mixed/stl/rear-bracket.stl) is 110.9 mm wide. Its four BNC centres are 10.6, 34.8, 76.1 and 100.3 mm from the left edge. The wings sit between the inner two connectors. In the assembly SCAD, the BNC bodies and nuts sit outside the plate faces and the shanks occupy the cutouts.

OpenSCAD checks confirm six continuous cable passages, four unobstructed example bends with the 25 mm radius, four through bores and clearance for the four BNC bodies. Every exported example STL was checked for a connected, closed mesh with positive enclosed volume. Ends, screw projection, cable tension and connector wrench access still need a physical check with the intended hardware.
