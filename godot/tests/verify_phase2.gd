extends Node3D
## Faz Godot-2A Doğrulama:
## - 60 Hz Jolt + Pil Profili (PerfSettings)
## - Ana Menü sahnesinin hatasız yüklenmesi
## - Sıfır Model Üretimi Yasası (0 CSG / 0 PrimitiveMesh)
## - RVR, Crafter, R34 ve Kodiak süspansiyon, sürüş, far (L), sinyal (Z), arıza teşhis (F2)

var arena: Node3D = null
var failures: Array[String] = []
var out_dir := ""

func _ready() -> void:
	out_dir = ProjectSettings.globalize_path("res://../shots")
	DirAccess.make_dir_recursive_absolute(out_dir)

	var menu_packed := load("res://scenes/main_menu.tscn") as PackedScene
	_check(menu_packed != null, "Ana Menü sahnesi (main_menu.tscn) yüklendi")
	if menu_packed != null:
		var menu_inst := menu_packed.instantiate()
		_check(menu_inst != null, "Ana Menü sahnesi örneklenebildi")
		if menu_inst != null:
			menu_inst.free()

	var arena_packed := load("res://scenes/courtyard_test_arena.tscn") as PackedScene
	arena = arena_packed.instantiate()
	add_child(arena)
	await get_tree().process_frame
	await get_tree().physics_frame
	await _run_suite()

func _check(cond: bool, msg: String) -> void:
	if cond:
		print("[PASS] ", msg)
	else:
		print("[FAIL] ", msg)
		failures.append(msg)

func _wait_seconds(sec: float) -> void:
	await get_tree().create_timer(sec).timeout
	await get_tree().physics_frame

func _audit_zero_procedural_meshes(root_node: Node) -> int:
	var bad_count := 0
	for n in root_node.find_children("*", "Node3D", true, false):
		if ClassDB.is_parent_class(n.get_class(), "CSGShape3D"):
			bad_count += 1
		elif n is MeshInstance3D and (n as MeshInstance3D).mesh is PrimitiveMesh:
			bad_count += 1
	return bad_count

func _run_suite() -> void:
	print("\n=== KEPSUT GODOT 4.7.2 + JOLT FAZ-2A DOĞRULAMA BAŞLADI ===")

	var tick_rate := int(ProjectSettings.get_setting("physics/common/physics_ticks_per_second"))
	_check(tick_rate == 60, "Pil dostu 60 Hz fizik adımı aktif (%d Hz)" % tick_rate)

	var bad_meshes := _audit_zero_procedural_meshes(arena)
	_check(bad_meshes == 0, "Sıfır Model/Görsel Üretim Yasası doğrulandı (yasaklı mesh = %d)" % bad_meshes)

	var rvr := arena.get_node("Vehicles/MitsubishiRVR") as RigidBody3D
	var crafter := arena.get_node("Vehicles/VWCrafter") as RigidBody3D
	var r34 := arena.get_node("Vehicles/NissanR34") as RigidBody3D
	var kodiak := arena.get_node("Vehicles/ChevroletKodiak") as RigidBody3D

	await _wait_seconds(0.75)
	_check(rvr.global_position.y > -0.25 and rvr.global_position.y < 0.45, "RVR süspansiyon dengede (y=%.3f m)" % rvr.global_position.y)
	_check(crafter.global_position.y > -0.25 and crafter.global_position.y < 0.45, "Crafter süspansiyon dengede (y=%.3f m)" % crafter.global_position.y)
	_check(r34.global_position.y > -0.25 and r34.global_position.y < 0.45, "R34 süspansiyon dengede (y=%.3f m)" % r34.global_position.y)
	_check(kodiak.global_position.y > -0.25 and kodiak.global_position.y < 0.45, "Kodiak süspansiyon dengede (y=%.3f m)" % kodiak.global_position.y)

	# RVR Far + Sinyal + Arıza Teşhisi kontrolü
	var hl_txt := String(rvr.call("toggle_headlights"))
	var sig_txt := String(rvr.call("cycle_signal", 1))
	var fault_txt := String(rvr.call("set_fault_mode", 1))
	rvr.call("trigger_horn")
	_check(hl_txt.contains("açıldı") and sig_txt.contains("Sol sinyal") and fault_txt.contains("Kirli Buji"), "Far, sinyal ve arıza teşhisi tepki verdi")

	# R34 AWD sürüş testi
	arena.call("_activate_vehicle", 2)
	r34.set("external_inputs", {"throttle": 1.0, "brake": 0.0, "handbrake": 0.0, "steer": 0.2, "reverse": false})
	await _wait_seconds(1.1)
	var r34_kmh := float(r34.get("forward_speed_mps")) * 3.6
	_check(r34_kmh > 12.0, "Nissan R34 RB26 AWD ile hızlandı (%.1f km/s)" % r34_kmh)
	r34.set("external_inputs", {})

	# Kodiak C70 ağır kamyon sürüş testi
	arena.call("_activate_vehicle", 3)
	kodiak.set("external_inputs", {"throttle": 1.0, "brake": 0.0, "handbrake": 0.0, "steer": 0.0, "reverse": false})
	await _wait_seconds(1.2)
	var kodiak_kmh := float(kodiak.get("forward_speed_mps")) * 3.6
	_check(kodiak_kmh > 4.0, "Chevrolet Kodiak C70 6500 kg ile hareket etti (%.1f km/s)" % kodiak_kmh)
	kodiak.set("external_inputs", {})

	print("=== FAZ-2A DOĞRULAMA TAMAMLANDI: %d HATA ===" % failures.size())
	get_tree().quit(0 if failures.is_empty() else 1)
