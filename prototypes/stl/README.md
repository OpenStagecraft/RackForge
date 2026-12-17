# RackForge prototype meshes

These binary STL files were rendered with OpenSCAD 2021.01 using `RACKFORGE_STL_DIR=out/mesh npm run test:mesh`. The matching coupon SCAD sources are in [../coupons](../coupons). The four Samson blank adapters match the [bench project](../../examples/samson-bench). Dimensions are in millimetres.

The coupon files are paired by clearance. Begin with 0.25, 0.35 and 0.45 mm. The Samson parts are solid drillable blanks. Measure the receiver and choose fasteners before drilling. Use the bench project only for examining the adapter geometry and assembling supported test fixtures. The [449 mm study](../../examples/samson-449-study) records the standard rack fit issue.

The mesh checks cover enclosed volume, connectivity, bounds and paired triangle edges. Physical fit and load testing have yet to be performed. See [printing guidance](../../PRINTING.md).
