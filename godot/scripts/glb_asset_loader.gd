class_name GlbAssetLoader
extends RefCounted
## Hazır Blender .glb varlıklarını kopyalamadan ve sıfır prosedürel geometri üreterek
## doğrudan depo kökünden (../source, ../yeni araçlar) Godot 4.7.2 içine yükler.

const MIN_VALID_GLB_BYTES := 10240

static func resolve_repo_glb_path(repo_relative_path: String) -> String:
	var project_dir := ProjectSettings.globalize_path("res://")
	var joined := project_dir.path_join("..").path_join(repo_relative_path)
	return joined.simplify_path()

static func load_glb_scene(repo_relative_path: String) -> Node3D:
	var abs_path := resolve_repo_glb_path(repo_relative_path)
	if not FileAccess.file_exists(abs_path):
		push_error("[GlbAssetLoader] GLB dosyası bulunamadı: " + abs_path)
		return null

	var fa := FileAccess.open(abs_path, FileAccess.READ)
	if fa == null:
		push_error("[GlbAssetLoader] GLB dosyası açılamadı: " + abs_path)
		return null
	var byte_len := fa.get_length()
	fa.close()

	if byte_len < MIN_VALID_GLB_BYTES:
		push_error("[GlbAssetLoader] HATA: '%s' yalnızca %d bayt (Git LFS pointer)! Terminalde 'git lfs pull' çalıştırın." % [repo_relative_path, byte_len])
		return null

	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	state.handle_binary_image = GLTFState.HANDLE_BINARY_EMBED_AS_UNCOMPRESSED
	var err := doc.append_from_file(abs_path, state)
	if err != OK:
		push_error("[GlbAssetLoader] GLTFDocument yükleme hatası (%d): %s" % [err, abs_path])
		return null

	var generated := doc.generate_scene(state) as Node3D
	if generated == null:
		push_error("[GlbAssetLoader] GLTF sahnesi oluşturulamadı: " + abs_path)
		return null

	_convert_importer_meshes_inplace(generated)
	_optimize_loaded_scene(generated)
	return generated

## Yüklenen GLB sahnesinde pil/VRAM/ısınma optimizasyonu uygular (yeni mesh üretmez):
## - Küçük detay parçalarında gölge hesaplamasını kapatır (Cast Shadow = Off)
## - Uzaktaki nesneler için LOD ve görünürlük mesafesi sınırlar
## - 1024 px üstündeki dokuları VRAM dostu 1024x1024 sınırına indirger
static func _optimize_loaded_scene(root_node: Node3D) -> void:
	var resized_textures := {}
	for item in root_node.find_children("*", "MeshInstance3D", true, false):
		var mi := item as MeshInstance3D
		if mi.mesh == null:
			continue
		mi.lod_bias = 0.65
		mi.visibility_range_end = 160.0
		var box_size := mi.get_aabb().size
		var max_dim := maxf(box_size.x, maxf(box_size.y, box_size.z))
		if max_dim < 0.45:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for s_idx in range(mi.mesh.get_surface_count()):
			var mat := mi.get_active_material(s_idx)
			if not (mat is BaseMaterial3D):
				continue
			var bm := mat as BaseMaterial3D
			for prop in ["albedo_texture", "normal_texture", "roughness_texture", "metallic_texture", "emission_texture"]:
				var tex: Variant = bm.get(prop)
				if tex is Texture2D:
					var t2d := tex as Texture2D
					var rid_key := t2d.get_instance_id()
					if resized_textures.has(rid_key):
						continue
					var w := t2d.get_width()
					var h := t2d.get_height()
					if w > 1024 or h > 1024:
						var img := t2d.get_image()
						if img != null and not img.is_empty():
							var scale_f := 1024.0 / float(maxi(w, h))
							var nw := maxi(1, int(round(float(w) * scale_f)))
							var nh := maxi(1, int(round(float(h) * scale_f)))
							img.resize(nw, nh, Image.INTERPOLATE_BILINEAR)
							var new_tex := ImageTexture.create_from_image(img)
							bm.set(prop, new_tex)
							resized_textures[rid_key] = true

## Editör derlemelerinde GLTFDocument, ImporterMeshInstance3D döndürebilir.
## Düğüm adını ve hiyerarşi sırasını birebir koruyarak MeshInstance3D'ye çevirir;
## böylece yerleşik AnimationPlayer izleri (DoorOpen, Sliding side door vb.) kırılmaz.
static func _convert_importer_meshes_inplace(root_node: Node3D) -> void:
	if not ClassDB.class_exists("ImporterMeshInstance3D"):
		return
	var list := root_node.find_children("*", "ImporterMeshInstance3D", true, false)
	for item in list:
		var im := item as Node3D
		var parent := im.get_parent()
		if parent == null:
			continue
		var orig_name := String(im.name)
		var idx := im.get_index()
		var mi := MeshInstance3D.new()
		mi.transform = im.transform
		mi.visible = im.visible
		var imp_mesh: Variant = im.get("mesh")
		if imp_mesh != null and imp_mesh.has_method("get_mesh"):
			mi.mesh = imp_mesh.call("get_mesh")
		var children := im.get_children()
		for child in children:
			im.remove_child(child)
			mi.add_child(child)
		im.name = orig_name + "__imp_old"
		parent.add_child(mi)
		parent.move_child(mi, idx)
		mi.name = orig_name
		parent.remove_child(im)
		im.free()

static func compute_subtree_aabb_in_space(space_node: Node3D, target_node: Node3D) -> AABB:
	var inv := space_node.global_transform.affine_inverse()
	var has_box := false
	var result := AABB()
	if target_node is MeshInstance3D:
		var self_mi := target_node as MeshInstance3D
		if self_mi.mesh != null and self_mi.visible:
			result = (inv * self_mi.global_transform) * self_mi.get_aabb()
			has_box = true
	for child in target_node.find_children("*", "MeshInstance3D", true, false):
		var mi := child as MeshInstance3D
		if mi.mesh == null or not mi.visible:
			continue
		var child_box := (inv * mi.global_transform) * mi.get_aabb()
		result = child_box if not has_box else result.merge(child_box)
		has_box = true
	return result
