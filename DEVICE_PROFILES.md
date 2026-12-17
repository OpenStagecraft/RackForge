# Device profiles

The [draft 7 schema](schemas/device-profile.schema.json) defines the required fields. Lengths are millimetres. Mass is kilograms. ID and revision identify a profile in packages. The JSON stores a complete profile snapshot, including source document links.

| Data | Origin and meaning |
| --- | --- |
| Chassis W × H × D | Bare installed envelope. Record feet, protrusions and front or rear hardware separately when possible. |
| Front panel | Size and signed X/Y/Z offset from the lower front left chassis corner. |
| Left and right mounting holes | `u` is Y from the chassis front. `z` is Z from the chassis bottom. Use this convention on both sides. |
| Rear mounting holes and rear/front zones | `u` is X from chassis left as viewed from the front. `z` is Z from the chassis bottom. |
| Side zones | `u` is Y from the chassis front. `z` is Z from the chassis bottom. |
| Zone projection | Required free depth perpendicular to the named face. For a recess, record the available depth in this field and clarify any taper in provenance. |
| Clearance and insertion | `diameter` is the adapter through bore. `head` optionally gives its head recess opening and depth. `thread` and `maxInsertion` come from the chassis specification or measurement. |
| Unknown values | `null` means unknown. An empty array means the feature was checked and none was recorded. |

Verification flags can be recorded independently. Record which print or test revision was used. CAD fit and printed fit are separate from mechanical testing. A published drawing is a source and does not establish physical fit. Synthetic profiles are explicitly marked and kept with their fixtures.

The data retains the supplied preliminary envelope where a specification uses different rounding. In particular, Sennheiser lists 44 mm for EW-D EM and this project starts from the supplied 44.2 mm. The Samson manual lists 45 mm and describes two receivers in one rack space. MEASUREMENT_GUIDE.md lists the checks needed to resolve the installed heights. See [Sennheiser receiver specification](https://assets.sennheiser.com/global-downloads/file/19628/EW-D_EM_Product_specification_v1.2_EN.pdf) and [Samson SynthSeven owner's manual](https://www.presence.qc.ca/Content/Images/uploaded/Samson_manuel_SynthSeven.pdf).

## Cable offsets

Optional `cableChannelZ.left` and `cableChannelZ.right` record up to two channel centre heights from the bottom of the chassis. For example, `{"left":[4,34],"right":null}` records two proposed paths on the left and an unknown path on the right. Select the channel count in the adapter controls, then choose **Use device profile offsets** to apply the first one or two entries. Select manual mode for project specific heights. The planner checks all enabled paths against mounting screws, ear hardware, lock bolts and the rear bracket. The supplied receiver profiles leave these heights unknown.
