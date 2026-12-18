#!/usr/bin/env python3
"""Build exact solid STEP review models from a RackForge CNC manifest."""
import argparse
import json
from math import radians, tan
import re
from pathlib import Path
from tempfile import TemporaryDirectory

import cadquery as cq

E = 0.025
X = cq.Vector(1, 0, 0)
Y = cq.Vector(0, 1, 0)


def box(w, d, h, x=0, y=0, z=0):
    return cq.Solid.makeBox(w, d, h, cq.Vector(x, y, z))


def bore(diameter, length, x, y, z, axis):
    return cq.Solid.makeCylinder(diameter / 2, length, cq.Vector(x, y, z), axis)


def xz_wire(points, y):
    return cq.Wire.makePolygon([cq.Vector(x, y, z) for x, z in points], close=True)


def xz_prism(points, y, length):
    return cq.Solid.extrudeLinear(xz_wire(points, y), [], Y * length)


def channel(length, z, width, depth):
    # Same nominal section as the fit proof. A machinist supplies end relief.
    inset = max(0, depth - width / 2)
    tool = bore(width, length + 2 * E, inset, -E, z, Y)
    tool = tool.fuse(box(inset + E, length + 2 * E, width, -E, -E, z - width / 2))
    return tool.intersect(box(depth + E, length + 2 * E, 2 * width, -E, -E, z - width))


def cut_bnc(shape, x, y, z, diameter, flat, length, double_flat=False):
    tool = bore(diameter, length, x, y, z, Y)
    if flat > 0:
        left = x - (flat if double_flat else diameter)
        tool = tool.intersect(box(x + flat - left, length + 2 * E, diameter * 2,
                                  left, y - E, z - diameter))
    return shape.cut(tool)


def device_holes(shape, thickness, holes):
    for hole in holes:
        y, z, diameter = hole[:3]
        shape = shape.cut(bore(diameter, thickness + 2 * E, -E, y, z, X))
        if len(hole) < 5 or not hole[4]:
            continue
        head, depth = hole[3:5]
        angle = hole[5] if len(hole) > 5 else 0
        if angle:
            radius = head / 2 + E * tan(radians(angle / 2))
            cutter = cq.Solid.makeCone(diameter / 2, radius, depth + E,
                                       cq.Vector(thickness - depth, y, z), X)
        else:
            cutter = bore(head, depth + E, thickness - depth, y, z, X)
        shape = shape.cut(cutter)
    return shape


def adapter(p, taps, *, cut_channels=True, overlap=0):
    w, d, h = p["width"], p["length"], p["height"]
    b, root_width, crown_width, first = p["dovetail"]
    fit, z = p["fit"], h / 2
    last = p["rail_end"]
    shape = box(w, d + overlap, h, 0, -overlap)
    if p["role"] == 1:
        root, tip = root_width / 2, crown_width / 2
        outline = [(w - E, z - root), (w + b, z - tip), (w + b, z + tip), (w - E, z + root)]
        shape = shape.fuse(xz_prism(outline, first, last - first))
    elif p["role"] == 2:
        root, tip = root_width / 2 + fit, crown_width / 2 + fit

        def outline(flare):
            return [(w - b, z - tip - flare), (w + fit + E, z - root - flare),
                    (w + fit + E, z + root + flare), (w - b, z + tip + flare)]

        shape = shape.cut(xz_prism(outline(0), -E, last + fit + E))
        lead = cq.Solid.makeLoft([xz_wire(outline(0.45), -E), xz_wire(outline(0), 2)], ruled=True)
        shape = shape.cut(lead)
    if taps:
        for z in p["ear_z"]:
            shape = shape.cut(bore(taps["drillDiameter"], taps["modelDepth"] + E, w / 2, -E, z, Y))
    elif p["role"] != 0:
        for z in p["lock_z"]:
            shape = shape.cut(bore(p["lock_diameter"], w + 2 * E, -E, p["lock_y"], z, X))
    shape = device_holes(shape, w, p["device_holes"])
    if cut_channels:
        for z in p["channel_z"]:
            shape = shape.cut(channel(d, z, p["channel_width"], p["channel_depth"]))
    return shape


def ear(p, _, *, separate=True, cut_channels=True):
    w, t, h, setback = p["width"], p["thickness"], p["height"], p["setback"]
    shape = box(w, t, h)
    if setback > t:
        shape = shape.fuse(box(p["adapter_width"], setback - t + E, h, 0, t - E))
    if separate:
        for z in p["bolt_z"]:
            shape = shape.cut(bore(p["ear_diameter"], setback + 2 * E, p["boss_x"], -E, z, Y))
            if p["head_depth"]:
                head_angle = p.get("head_angle", 0)
                if head_angle:
                    mouth = p["head_diameter"] / 2 + E * tan(radians(head_angle / 2))
                    cutter = cq.Solid.makeCone(mouth, p["ear_diameter"] / 2, p["head_depth"] + E,
                                               cq.Vector(p["boss_x"], -E, z), Y)
                else:
                    cutter = bore(p["head_diameter"], p["head_depth"] + E, p["boss_x"], -E, z, Y)
                shape = shape.cut(cutter)
    travel = p.get("rail_travel",0)
    for z in [h / 2 - p["rail_spacing"] / 2, h / 2 + p["rail_spacing"] / 2]:
        x = p["rail_x"]
        diameter = p["rail_diameter"]
        slot = bore(diameter, t + 2 * E, x - travel / 2, -E, z, Y)
        if travel:
            slot = slot.fuse(bore(diameter, t + 2 * E, x + travel / 2, -E, z, Y),
                             box(travel, t + 2 * E, diameter, x - travel / 2, -E, z - diameter / 2))
        shape = shape.cut(slot)
    if p["bnc_x"] is not None:
        shape = cut_bnc(shape, p["bnc_x"], -E, h / 2, p["bnc_diameter"], p["bnc_flat"], t + 2 * E)
    if cut_channels:
        for z in p["channel_z"]:
            shape = shape.cut(channel(setback, z, p["channel_width"], p["channel_depth"]))
    return shape


def rear(p, _):
    w, h, t, run = p["width"], p["height"], p["thickness"], p["run"]
    centre, wing = p["centre_width"], p["wing"]
    zlow, zhigh = p["wing_z"]
    shape = box(w, t, h, 0, run)
    for x in [(w - centre) / 2 - wing, (w + centre) / 2]:
        shape = shape.fuse(box(wing, run + E, zhigh - zlow, x, 0, zlow))
    for z in p["lock_z"]:
        shape = shape.cut(bore(p["lock_diameter"], w + 2 * E, -E, p["lock_y"], z, X))
    for z in p.get("panel_bolt_z", []):
        shape = shape.cut(bore(p.get("panel_bolt_diameter", p["lock_diameter"]), t + 2 * E, w / 2, run - E, z, Y))
    for x in p["port_x"]:
        shape = cut_bnc(shape, x, run - E, h / 2, p["bnc_diameter"], p["bnc_flat"], t + 2 * E)
    if p["strain_relief"]:
        for x in [w / 2 - 7, w / 2 + 7]:
            for z in [4, h - 4]:
                for dx in [-1.5, 1.5]:
                    shape = shape.cut(bore(2.8, t + 2 * E, x + dx, run - E, z, Y))
                shape = shape.cut(box(3, t + 2 * E, 2.8, x - 1.5, run - E, z - 1.4))
    return shape


def bnc_panel(p, _):
    w, h, t = p["width"], p["height"], p["thickness"]
    shape = box(w, t, h)
    for z in p["bolt_z"]:
        shape = shape.cut(bore(p["bolt_diameter"], t+2*E, w/2, -E, z, Y))
    for x in p["port_x"]:
        shape = cut_bnc(shape, x, -E, h/2, p["bnc_diameter"], p["bnc_flat"], t+2*E, p["double_flat"])
    if p["strain_relief"]:
        for x in [w/2-7, w/2+7]:
            for z in [4, h-4]:
                for dx in [-1.5, 1.5]:
                    shape = shape.cut(bore(2.8, t+2*E, x+dx, -E, z, Y))
                shape = shape.cut(box(3, t+2*E, 2.8, x-1.5, -E, z-1.4))
    return shape


def sheet_ear(p, _):
    w, h, t = p["width"], p["height"], p["thickness"]
    r = p["bend_radius"]
    tangent = r + t
    face = ear(dict(p, setback=t), None, separate=False, cut_channels=False)
    face = face.intersect(box(w - tangent, t, h, tangent))
    center = cq.Vector(tangent, tangent, 0)
    bend = cq.Solid.makeCylinder(tangent, h, center).cut(cq.Solid.makeCylinder(r, h, center))
    bend = bend.intersect(box(tangent, tangent, h))
    side = box(t, p["leg_depth"] - tangent, h, 0, tangent)
    side = device_holes(side, t, p["side_holes"])
    return face.fuse(bend, side)


BUILD = {"rf_adapter": adapter, "rf_ear": ear, "rf_rear": rear, "rf_bnc_panel": bnc_panel, "rf_sheet_ear": sheet_ear}


def build_part(part):
    flange = part.get("integralEar")
    p = part["parameters"]
    if not flange:
        return BUILD[part["module"]](p, part["taps"]).clean()
    if part["module"] != "rf_adapter" or p["role"] != 0 or part["taps"]:
        raise ValueError("An integral ear requires an outer adapter without tap pilots")
    y, z = flange["adapterOffset"]
    # Join the stock before cutting the continuous groove so the cutter leaves one surface at the flange.
    body = adapter(p, None, cut_channels=False, overlap=E).translate(cq.Vector(0,y,z))
    body = body.fuse(ear(flange["parameters"], None, separate=False, cut_channels=False))
    for height in p["channel_z"]:
        body = body.cut(channel(y+p["length"], z+height, p["channel_width"], p["channel_depth"]))
    return body.clean()


def check_solid(solid, bounds, filename):
    if len(solid.Solids()) != 1 or not solid.isValid() or solid.Volume() <= 0:
        raise ValueError(f"{filename}: expected one valid, nonempty solid")
    bb = solid.BoundingBox()
    if any(abs(a - b) > 0.02 for a, b in zip((bb.xlen, bb.ylen, bb.zlen), bounds)):
        raise ValueError(f"{filename}: solid bounds differ from the layout")


def export_parts(data, output):
    if data.get("schemaVersion") not in (1, 2) or data.get("purpose") != "cnc-review" or data.get("units") != "mm":
        raise ValueError("Expected a RackForge CNC review manifest in millimetres")
    output.mkdir(parents=True, exist_ok=True)
    expected = {f"{part['id']}.step" for part in data["parts"]}
    obsolete = sorted(path.name for path in output.iterdir()
                      if path.suffix.lower() in {".step", ".stp"} and path.name not in expected)
    if obsolete:
        raise ValueError(f"Use a fresh STEP output directory. Existing files outside this design: {', '.join(obsolete)}")
    filenames = set()
    with TemporaryDirectory(dir=output) as scratch:
        for part in data["parts"]:
            if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9-]{0,79}", part["id"]) or part["handedness"] not in (1, -1):
                raise ValueError("Invalid component identifier or handedness")
            filename = f"{part['id']}.step"
            if filename in filenames:
                raise ValueError(f"Duplicate component {filename}")
            filenames.add(filename)
            solid = build_part(part)
            if part["handedness"] == -1:
                solid = solid.mirror("YZ")
            check_solid(solid, part["bounds"], filename)
            target = Path(scratch) / filename
            solid.exportStep(str(target))
            reloaded = cq.importers.importStep(str(target)).val()
            check_solid(reloaded, part["bounds"], filename)
            if abs(reloaded.Volume() - solid.Volume()) > max(0.001, 1e-6 * solid.Volume()):
                raise ValueError(f"{filename}: STEP round trip changed the volume")
        for filename in sorted(filenames):
            (Path(scratch) / filename).replace(output / filename)
            print(filename)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("manifest", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    export_parts(json.loads(args.manifest.read_text(encoding="utf-8")), args.output)
