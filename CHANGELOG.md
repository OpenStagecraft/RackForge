# Changelog

## Unreleased

- Add 82° and 90° chassis screw countersinks to the CAD exports and list the matching flat-head hardware in the BOM.

- Add a live bill of materials and CSV export with sheet stock estimates, hardware counts and fastener measurements to verify.

## 0.2.1 (2026-12-17)

- The right sheet metal blanking panel now includes a bent leg that mounts to the receiver in single-receiver layouts. The preview, OpenSCAD and STEP exports all include the leg.
- The assembly preview shows BNC cutouts by default. Turn on **Show BNC connectors** to see the installed bulkheads. The rotation control now reaches the rear panel.

## 0.2.0 (2026-12-17)

### Manufacturing and fit

- New projects and built-in presets default to single-bend sheet metal outer ears. Formed STEP exports include horizontal rack slots and use the receiver's existing mounting pattern when known. Sheet metal mode uses externally routed coax jumpers.
- CNC review exports support integral or separate rack ears. Wide ears default to separate flanges that can be machined from plate. Each ear can be overridden.
- Joining screws support metric and UNC sizes with fit-based length suggestions. Separate ears can use optional countersunk screws.
- The rack planner offers 19-inch, nominal 10-inch, and custom envelopes. The dual UR7 sheet metal study budgets an 11 mm centre and 1 mm of installation clearance in the nominal 449 mm envelope.

### RF and preview

- Per-receiver antenna controls plan front or rear relocation. Builds with recessed channels can route one cable along each side of a diversity receiver.
- The compact rear carrier accepts a removable flat BNC plate with up to four bulkheads.
- The preview uses per-pixel depth testing for overlapping parts, slots and optional screw references. The welcome dialog introduces the workflow, explains prototype limits and links to GitHub.

### Prototype limits

- All-plastic assemblies need independent support that carries the receivers' full weight.
- The UR7 chassis mounting points and actual rack fit still require measurement. Formed STEP exports are for fabrication review. The shop prepares the flat pattern for its tooling.

## 0.1.1

- Initial prototype with receiver profiles, dimensional fit checks, the RF-DT1 sliding joint, printable test coupons and standalone OpenSCAD exports.
- Added receiver-driven adapter sizing, an exploded assembly preview and a GitHub Pages build.
