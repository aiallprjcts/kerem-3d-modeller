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
	return generated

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
