# Removable rear BNC mount

The rear BNC assembly consists of two parts. The narrow carrier attaches to the centre tails using their existing cross bolts. The separate flat plate holds the bulkheads. Use the STEP exports for metal parts or the STL exports for a supported fit proof.

| Dual UR7 bench example | Width × depth × height |
| --- | --- |
| Compact carrier | 17.3 × 47 × 17.9 mm |
| Removable four-port plate | 117.3 × 2.5 × 20.5 mm |

The plate has room for four ports and their tools. Keeping it thin and separate lets it lie flat for a print or be cut from metal sheet. The long dimension is along the row of connectors.

## Select and mount the hardware

1. Choose **50-ohm BNC female-to-female bulkhead adapters** with panel nuts. Set the cutout diameter, flat offset (from the hole centre), and maximum panel thickness from the selected drawing. For an opposing-flat pattern, enter half the specified flat-to-flat opening and enable **Two opposing flats on rear BNC cutouts**. Rotate the connector to match the opening.
2. Under **Rear bracket and RF clearances**, set the plate thickness, wrench envelope diameter and mated plug projection. The starting values are 2.5 mm thickness, 24 mm wrench diameter and 20 mm plug projection per face. These are editable design allowances. Check your connector, nuts, tool and installed plugs.
3. With the plate detached, insert each bulkhead through its cutout and secure it with its own washer and nut. The jack faces remain accessible from both sides. Verify the nut can tighten before bottoming out.
4. Bolt the plate onto the carrier using two M3 through screws with washers and separate nuts. Tighten them with the carrier off the equipment if access is limited. The carrier and plate can then be attached to the supported centre joint. Connect the coax with the specified cable bend room.

For comparison, the [Amphenol RF 031-4803 drawing](https://www.amphenolrf.com/assets/file/4065788053#page=1) calls out a nominal 12.83 mm mounting hole, a 12.01 mm keyed opening dimension and a maximum 4.83 mm panel. Use the complete drawing to choose the profile for your actual part. A nominal 13 mm round opening alone does not ensure fit or prevent rotation.

The [dual UR7 routing project](../examples/cnc-routing/samson-rear.json) exports the carrier as `rear-bracket` and the flat plate as `rear-bnc-panel`. The example uses the wider bench envelope. Verify bulkhead seating, plug and wrench access, and the rack envelope on a supported physical prototype before ordering.
