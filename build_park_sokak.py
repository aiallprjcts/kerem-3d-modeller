"""Reconstruct the visible Kepsut Koop frontage from the supplied photos."""
import math
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene["Referans"] = "IMG_20260123_141504.jpg ve 20230814_165340.jpg"
scene["Ölçek ve yön"] = "Fotoğraf oranlarından geçici ölçek. Harita üzerinde ölçülmüş konum ve yön bekliyor."
scene["Kooperatif harita işareti"] = "39.687867 N, 28.157732 E (işletme konumu, giriş tespiti değil)"
scene["Konum kaynağı"] = "https://yandex.com.tr/maps/org/kepsut_birlik_minibus_otobus_motorlu_tasiyicilar_kooperatifi/4882237907/"
scene.render.resolution_x = 720
scene.render.resolution_y = 960
scene.render.resolution_percentage = 100


def material(name, color, roughness=0.7, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def block(name, xyz, size, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new("Kenar", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
    return obj


def tube(name, a, b, size, mat):
    start, end = Vector(a), Vector(b)
    part = block(name, (start + end) / 2, (size, size, (end - start).length), mat)
    part.rotation_mode = "QUATERNION"
    part.rotation_quaternion = (end - start).to_track_quat("Z", "Y")
    return part


def label(name, body, position, size, mat):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.size = size
    curve.align_x = "CENTER"
    obj = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler.x = math.pi / 2
    curve.materials.append(mat)


concrete = material("Sıvasız beton", (0.27, 0.28, 0.27))
frame = material("Beton kolon ve kiriş", (0.35, 0.35, 0.33))
interior = material("Açıklık içi", (0.024, 0.029, 0.030))
tiles = material("Koyu oluklu çatı", (0.079, 0.090, 0.096), 0.52)
metal = material("Galvaniz ve iskele", (0.34, 0.36, 0.35), 0.45, 0.55)
paint = material("Gişe duvarı", (0.44, 0.45, 0.42))
glass = material("Gişe camı", (0.075, 0.11, 0.117), 0.24, 0.30)
white = material("Tabela zemini", (0.83, 0.82, 0.75))
red = material("Kooperatif kırmızısı", (0.40, 0.028, 0.032))
paving = material("Islak kilit parke", (0.21, 0.215, 0.216), 0.44)
paving_tree = paving.node_tree
brick = paving_tree.nodes.new("ShaderNodeTexBrick")
brick.inputs["Scale"].default_value = 1
brick.inputs["Brick Width"].default_value = 0.21
brick.inputs["Row Height"].default_value = 0.105
brick.inputs["Mortar Size"].default_value = 0.004
brick.inputs["Color1"].default_value = (0.24, 0.25, 0.25, 1)
brick.inputs["Color2"].default_value = (0.15, 0.16, 0.165, 1)
brick.inputs["Mortar"].default_value = (0.05, 0.052, 0.052, 1)
coords = paving_tree.nodes.new("ShaderNodeTexCoord")
bump = paving_tree.nodes.new("ShaderNodeBump")
bump.invert = True
bump.inputs["Strength"].default_value = 0.25
bump.inputs["Distance"].default_value = 0.015
paving_tree.links.new(coords.outputs["Object"], brick.inputs["Vector"])
paving_tree.links.new(brick.outputs["Fac"], bump.inputs["Height"])
paving_tree.links.new(bump.outputs["Normal"], paving_tree.nodes.get("Principled BSDF").inputs["Normal"])
paving_tree.links.new(brick.outputs["Color"], paving_tree.nodes.get("Principled BSDF").inputs["Base Color"])
block("Koop avlusu | fotoğraftaki taş yüzey", (0, -6, -0.09), (23, 31, 0.18), paving)

# The visible frontage has three levels and five vertical bays.
xs = [-6.25, -3.9, -1.5, 1.0, 3.35, 6.25]
for level in range(3):
    base = level * 2.75
    for index, (left, right) in enumerate(zip(xs, xs[1:])):
        x = (left + right) / 2
        width = right - left
        sill = 0.56 if level else 0.31
        block("Cephe pencere altı", (x, 6.95, base + sill / 2), (width, 0.28, sill), concrete)
        block("Açıklık iç yüzeyi", (x, 7.45, base + 1.46), (width - 0.28, 0.08, 2.32), interior)
        block("Cephe üst lentosu", (x, 6.95, base + 2.46), (width, 0.28, 0.53), concrete)
    block("Kat döşemesi", (0, 9.48, base + 0.04), (12.55, 5, 0.17), frame)
for x in xs:
    block("Ön taşıyıcı kolon", (x, 6.85, 4.15), (0.25, 0.4, 8.3), frame)
block("Yan duvar", (6.25, 9.34, 4.15), (0.24, 5, 8.3), concrete)
block("Arka kapama", (0, 11.9, 4.15), (12.5, 0.24, 8.3), concrete)
for direction in [-1, 1]:
    panel = block("Koyu eğimli kiremit çatı", (0, 9.4 + direction * 1.4, 8.95), (13.1, 3.18, 0.16), tiles)
    panel.rotation_euler.x = -direction * 0.41
    for index in range(27):
        x = -6.4 + index * 0.49
        tube("Kiremit sırası", (x, 9.4, 9.61), (x, 9.4 + direction * 2.92, 8.36), 0.055, tiles)
for x in [-5.1, 0.72, 5.5]:
    block("Baca", (x, 9.65, 9.70), (0.42, 0.42, 0.77), concrete)
    block("Baca başlığı", (x, 9.65, 10.12), (0.55, 0.54, 0.12), tiles)
for index, x in enumerate(xs):
    tube("İskele dikmesi", (x, 6.16, 0.03), (x, 6.16, 7.87), 0.048, metal)
    if index == len(xs) - 1:
        continue
    for level in range(3):
        z = 0.64 + level * 2.48
        tube("İskele yatayı", (x, 6.16, z), (xs[index + 1], 6.16, z), 0.045, metal)
        tube("İskele çaprazı", (x, 6.16, z + 1.65), (xs[index + 1], 6.16, z), 0.04, metal)

block("Koop gişesi", (-4.2, 2.9, 1.28), (4.5, 2.55, 2.56), paint)
block("Gişe camı", (-4.2, 1.60, 1.31), (3.31, 0.07, 1.33), glass, 0.015)
for x in [-5.55, -4.19, -2.87]:
    block("Pencere düşey doğraması", (x, 1.55, 1.31), (0.05, 0.05, 1.29), metal)
block("Tabela panosu", (-4.2, 1.54, 2.24), (2.45, 0.09, 0.38), white)
label("Gişe tabelası", "KEPSUT", (-4.33, 1.49, 2.19), 0.28, interior)
label("Kooperatif ibaresi", "KOOP.", (-3.44, 1.49, 2.14), 0.12, red)
canopy = block("Saçak üzeri trapez sac", (-7.2, 0.25, 2.95), (10.6, 6.3, 0.11), metal)
canopy.rotation_euler.x = 0.055
for index in range(30):
    x = -12.35 + index * 0.35
    tube("Trapez sac çizgisi", (x, -2.90, 2.83), (x, 3.4, 3.17), 0.048, metal)
for x in [-11.2, -8.45, -2.2]:
    tube("Saçak direği", (x, -2.64, 0), (x, -2.64, 2.81), 0.11, metal)
    tube("Saçak kirişi", (x, -2.76, 2.76), (x, 3.14, 3.07), 0.10, metal)

references = []
for name in ("IMG_20260123_141504.jpg", "20230814_165340.jpg"):
    reference = bpy.data.images.load(str(ROOT / "Oyun Görselleri" / name))
    reference.pack()
    reference.use_fake_user = True
    references.append(reference)

bpy.ops.object.camera_add(location=(-0.4, -17.4, 1.63))
camera = bpy.context.object
camera.name = "Fotoğraf karşılaştırma kamerası"
camera.rotation_euler = (Vector((-0.7, 6.0, 1.43)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.lens = 43
background = camera.data.background_images.new()
background.image = references[0]
background.display_depth = "FRONT"
background.frame_method = "FIT"
background.alpha = 0.55
camera.data.show_background_images = False
scene.camera = camera
bpy.context.view_layer.update()

left = min(p.x for p in camera.data.view_frame(scene=scene))
right = max(p.x for p in camera.data.view_frame(scene=scene))
bottom = min(p.y for p in camera.data.view_frame(scene=scene))
top = max(p.y for p in camera.data.view_frame(scene=scene))
depth = camera.data.view_frame(scene=scene)[0].z


def ground_point(u, v, height):
    """Intersect a point marked in the reference framing with the courtyard."""
    direction = camera.matrix_world.to_3x3() @ Vector((
        left + (right - left) * u, top + (bottom - top) * v, depth,
    ))
    point = camera.location + direction * ((height - camera.location.z) / direction.z)
    return tuple(point)


def patch(name, contour, height, surface):
    vertices = [ground_point(u, v, height) for u, v in contour]
    model = bpy.data.meshes.new(name)
    model.from_pydata(vertices, [], [tuple(reversed(range(len(vertices))))])
    model.update()
    obj = bpy.data.objects.new(name, model)
    scene.collection.objects.link(obj)
    obj.data.materials.append(surface)


damaged = material("Parke kaybı | nemli dolgu", (0.095, 0.096, 0.092), 0.76)
water = material("Sığ yağmur birikintisi", (0.072, 0.081, 0.088), 0.09, 0.38)
# Trace the damaged strip and the largest pools from the front-yard photo.
patch("Parke kaybı | sol avlu hattı", [
    (0.014, 0.997), (0.230, 0.949), (0.217, 0.899), (0.290, 0.854),
    (0.299, 0.808), (0.361, 0.774), (0.358, 0.738), (0.424, 0.698),
    (0.420, 0.661), (0.512, 0.621), (0.570, 0.594), (0.631, 0.573),
    (0.629, 0.588), (0.571, 0.616), (0.537, 0.646), (0.502, 0.663),
    (0.507, 0.680), (0.465, 0.716), (0.470, 0.734), (0.398, 0.765),
    (0.427, 0.806), (0.390, 0.832), (0.365, 0.854), (0.342, 0.886),
    (0.294, 0.920), (0.251, 0.966), (0.221, 0.997),
], 0.004, damaged)
for index, contour in enumerate([
    [(0.283, 0.684), (0.340, 0.660), (0.406, 0.657), (0.446, 0.664),
     (0.465, 0.679), (0.410, 0.697), (0.355, 0.698), (0.326, 0.685)],
    [(0.266, 0.786), (0.285, 0.768), (0.333, 0.767), (0.351, 0.778),
     (0.404, 0.777), (0.386, 0.798), (0.347, 0.813), (0.316, 0.800)],
    [(0.760, 0.887), (0.808, 0.875), (0.892, 0.876), (0.936, 0.864),
     (0.999, 0.880), (0.999, 0.955), (0.941, 0.957), (0.912, 0.925),
     (0.845, 0.921), (0.824, 0.908), (0.771, 0.909)],
], start=1):
    patch(f"Fotoğraftaki su birikintisi {index}", contour, 0.007, water)

bpy.ops.object.light_add(type="AREA", location=(-3, -8, 15))
light = bpy.context.object
light.rotation_euler = (Vector((0, 5, 2)) - light.location).to_track_quat("-Z", "Y").to_euler()
light.data.energy = 2100
light.data.shape = "DISK"
light.data.size = 12
scene.world = bpy.data.worlds.new("Kapalı gökyüzü")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.57, 0.66, 0.78, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.5
scene.render.engine = "CYCLES"
scene.cycles.samples = 10
scene.cycles.use_denoising = True
scene.render.filepath = str(ROOT / "Park-Sokak-onizleme.png")
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "MATERIAL"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "Park-Sokak.blend"))
bpy.ops.export_scene.gltf(filepath=str(ROOT / "source" / "Park-Sokak.glb"),
                          export_format="GLB", export_cameras=False, export_lights=False)
bpy.ops.render.render(write_still=True)
