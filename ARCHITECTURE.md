# Architecture

A project JSON stores rack dimensions, receiver profile snapshots, component options and print assumptions. The TypeScript layout calculates positions, checks feature clearances and produces a component plan. The browser draws planning envelopes from the same plan. The exported OpenSCAD assembly calls the same solid modules as each standalone part. The CLI can render those files independently.

Assembly axes are X across the rack, Y rearward from the rails and Z up. The local adapter frame uses positive X away from the chassis, Y rearward and Z up. The generator mirrors parts from this frame. Dimensions that affect mating live in the versioned interface, separate from the device profiles.

The initial plan has two slots, with the second optionally a panel. A layout pass emits a list of placed parts so preview and export do not depend on the number of devices. Future layouts can add other placement strategies.
