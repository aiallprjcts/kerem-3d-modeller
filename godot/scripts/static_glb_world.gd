@tool
extends Node3D
## Hazır Blender çevre sahnesini (ör. Park-Sokak.glb) yükler ve görünür hiçbir yeni model
## üretmeden mevcut mesh yüzeylerinden Jolt StaticBody3D çarpışma kabuklarını kurar.

const GlbAssetLoaderRef = preload("res://scripts/glb_asset_loader.gd")

@export var repo_glb_path := "source/Park-Sokak.glb"
@export var add_infinite_ground_plane := true
@export var ground_plane_y := 0.0

var loaded_model: Node3D = null
var static_collider_count := 0

func _ready() -> void:
	build_world()

func build_world() -> void:
	if loaded_model != null and is_instance_valid(loaded_model):
		return

	loaded_model = GlbAssetLoaderRef.load_glb_scene(repo_glb_path)
	if loaded_model == null:
		return
	loaded_model.name = "BlenderWorldModel"
	add_child(loaded_model)

	# Park-Sokak.glb içindeki dokusuz saf beyaz taş zemin güneş altında patlamasın diye
	# yalnızca mevcut materyalin albedo tonunu doğal Kepsut parke taşı grisine dengeleriz (yeni mesh üretilmez).
	_balance_untextured_bright_materials(loaded_model)

	if Engine.is_editor_hint():
		return

	var world_phys_mat := PhysicsMaterial.new()
	world_phys_mat.friction = 0.92
	world_phys_mat.rough = true

	static_collider_count = 0
	for item in loaded_model.find_children("*", "MeshInstance3D", true, false):
		var mi := item as MeshInstance3D
		if mi.mesh == null or mi.mesh.get_surface_count() == 0:
			continue
		var shape := mi.mesh.create_trimesh_shape()
		if shape == null:
			continue
		var sb := StaticBody3D.new()
		sb.name = "Col_" + mi.name
		sb.collision_layer = 1 # world_static
		sb.collision_mask = 0
		sb.physics_material_override = world_phys_mat
		var cs := CollisionShape3D.new()
		cs.shape = shape
		sb.add_child(cs)
		mi.add_child(sb)
		static_collider_count += 1

	# Avlu dışına çıkıldığında aracın boşluğa düşmemesi için görünmez matematiksel düzlem (mesh değildir)
	if add_infinite_ground_plane:
		var safety_body := StaticBody3D.new()
		safety_body.name = "SafetyGroundBoundary"
		safety_body.collision_layer = 1
		safety_body.collision_mask = 0
		safety_body.physics_material_override = world_phys_mat
		safety_body.position = Vector3(0.0, ground_plane_y, 0.0)
		var boundary_col := CollisionShape3D.new()
		var plane_shape := WorldBoundaryShape3D.new()
		plane_shape.plane = Plane(Vector3.UP, 0.0)
		boundary_col.shape = plane_shape
		safety_body.add_child(boundary_col)
		add_child(safety_body)

func _balance_untextured_bright_materials(root_node: Node3D) -> void:
	for item in root_node.find_children("*", "MeshInstance3D", true, false):
		var mi := item as MeshInstance3D
		if mi.mesh == null:
			continue
		for s_idx in range(mi.mesh.get_surface_count()):
			var mat := mi.get_active_material(s_idx)
			if mat is BaseMaterial3D:
				var bm := mat as BaseMaterial3D
				if bm.albedo_texture == null and bm.albedo_color.r > 0.92 and bm.albedo_color.g > 0.92 and bm.albedo_color.b > 0.92:
					var dup := bm.duplicate() as BaseMaterial3D
					if mi.name.containsn("avlu") or mi.name.containsn("yüzey"):
						dup.albedo_color = Color(0.46, 0.47, 0.46, 1.0)
						dup.roughness = 0.88
					else:
						dup.albedo_color = Color(0.80, 0.81, 0.80, 1.0)
					mi.set_surface_override_material(s_idx, dup)
