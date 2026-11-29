"""Build the editable Kasapzade block with Blender's Python runtime."""
import json
import math
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon


ROOT = Path(__file__).resolve().parent
LATITUDE, LONGITUDE = 39.68605, 28.15718
LON_SCALE = 111320 * math.cos(math.radians(LATITUDE))


def material(name, color):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    return result


def mesh(name, vertices, faces, surface):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(vertices, [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(surface)
    return obj


def run():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = ET.parse(ROOT / "kasapzade.osm").getroot()
    positions = {
        node.attrib["id"]: (
            (float(node.attrib["lon"]) - LONGITUDE) * LON_SCALE,
            (float(node.attrib["lat"]) - LATITUDE) * 111320,
        )
        for node in source.findall("node")
    }
    asphalt = material("Asfalt", (0.12, 0.13, 0.15))
    ground = material("Zemin", (0.32, 0.39, 0.23))
    plaster = material("Sıva", (0.70, 0.62, 0.50))
    roof = material("Kiremit", (0.37, 0.16, 0.10))
    mesh("Model alanı", [(-500, -470, 0), (420, -470, 0),
                         (420, 450, 0), (-500, 450, 0)], [(0, 1, 2, 3)], ground)
    roads = buildings = 0
    candidates = []
    for way in source.findall("way"):
        tags = {tag.attrib["k"]: tag.attrib["v"] for tag in way.findall("tag")}
        refs = [nd.attrib["ref"] for nd in way.findall("nd")]
        if len(refs) < 2 or any(ref not in positions for ref in refs):
            continue
        points = [Vector(positions[ref]) for ref in refs]
        if "highway" in tags and tags["highway"] in {
            "primary", "secondary", "tertiary", "unclassified", "residential",
            "living_street", "service", "track",
        }:
            width = {"primary": 8, "secondary": 7, "tertiary": 7,
                     "residential": 5.5, "track": 3}.get(tags["highway"], 4)
            vertices, faces = [], []
            for start, end in zip(points, points[1:]):
                delta = end - start
                if delta.length < 0.01:
                    continue
                side = Vector((-delta.y, delta.x)).normalized() * width / 2
                index = len(vertices)
                vertices.extend((p.x, p.y, 0.025) for p in (
                    start + side, start - side, end - side, end + side
                ))
                faces.append(tuple(range(index, index + 4)))
                if tags["highway"] == "residential" and delta.length > 8:
                    candidates.append(((start + end).length, start, end))
            if faces:
                mesh(tags.get("name", f"OSM yol {way.attrib['id']}"), vertices, faces, asphalt)
                roads += 1
        if "building" in tags and refs[0] == refs[-1] and len(refs) >= 4:
            points.pop()
            signed_area = sum(a.x * b.y - b.x * a.y for a, b in zip(points, points[1:] + points[:1]))
            if abs(signed_area) < 0.5:
                continue
            if signed_area < 0:
                points.reverse()
            count = len(points)
            try:
                height = max(2.8, float(tags.get("building:levels", "2")) * 3)
            except ValueError:
                height = 6
            top = [Vector((point.x, point.y, height)) for point in points]
            faces = [(i, (i + 1) % count, (i + 1) % count + count, i + count)
                     for i in range(count)]
            faces.extend(tuple(index + count for index in triangle)
                         for triangle in tessellate_polygon([top]))
            obj = mesh(f"OSM bina {way.attrib['id']}",
                       [(p.x, p.y, 0) for p in points] + top, faces, plaster)
            obj.data.materials.append(roof)
            for polygon in list(obj.data.polygons)[count:]:
                polygon.material_index = 1
            buildings += 1

    if not candidates:
        raise RuntimeError("Kasapzade çevresinde yerleşim yolu bulunamadı.")
    _, start, end = min(candidates, key=lambda candidate: candidate[0])
    spawn = (start + end) / 2
    anchor = bpy.data.objects.new("RVR | örnek araç konumu", None)
    bpy.context.collection.objects.link(anchor)
    before = set(bpy.data.objects)
    with tempfile.TemporaryDirectory() as temp:
        asset = "source/Mitsubishi_RVR_2026_ES_FWD.glb"
        with zipfile.ZipFile(ROOT / "mitsubishi-rvr-2026.zip") as archive:
            model = archive.extract(asset, temp)
        bpy.ops.import_scene.gltf(filepath=model)
        bpy.ops.file.pack_all()
    imported = set(bpy.data.objects) - before
    vehicle_meshes = sorted((obj for obj in imported if obj.type == "MESH"), key=lambda obj: obj.name)
    bounds = [obj.matrix_world @ Vector(corner) for obj in vehicle_meshes for corner in obj.bound_box]
    dimensions = [round(max(p[i] for p in bounds) - min(p[i] for p in bounds), 3) for i in range(3)]
    for obj in imported:
        if obj.parent is None:
            obj.parent = anchor
    anchor.location = (spawn.x, spawn.y, 0.025 - min(p.z for p in bounds))
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene["Harita verisi"] = "© OpenStreetMap contributors | https://www.openstreetmap.org/copyright"
    bpy.ops.object.select_all(action="DESELECT")
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.shading.color_type = "MATERIAL"
                area.spaces.active.region_3d.view_location = (spawn.x, spawn.y, 0)
                area.spaces.active.region_3d.view_distance = 170
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Kasapzade.blend"))
    print(json.dumps({
        "roads": roads, "buildings": buildings, "vehicle_dimensions_m": dimensions,
        "vehicle_meshes": [obj.name for obj in vehicle_meshes],
    }, ensure_ascii=False))


if __name__ == "__main__":
    run()
