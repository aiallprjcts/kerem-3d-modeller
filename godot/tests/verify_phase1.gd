extends Node3D
## Faz Godot-1 Otomatik Sayısal + Görsel Kanıt Doğrulayıcısı.
## Sıfır .godot önbelleğiyle (taze git clone sonrası bile) doğrudan çalışır.

const MODE_CHASE := 0
const MODE_COCKPIT := 1

var arena: Node3D = null
var failures: Array[String] = []
var out_dir := ""

func _ready() -> void:
	out_dir = OS.get_environment("KEPSUT_SHOT_DIR")
	if out_dir.is_empty():
		out_dir = ProjectSettings.globalize_path("res://../shots")
	DirAccess.make_dir_recursive_absolute(out_dir)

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

func _save_shot(filename: String) -> void:
	if DisplayServer.get_name() == "headless":
		return
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var full_path := out_dir.path_join(filename)
	var err := img.save_png(full_path)
	_check(err == OK and img.get_width() >= 640, "Ekran görüntüsü kaydedildi: %s (%dx%d)" % [filename, img.get_width(), img.get_height()])

func _audit_zero_procedural_meshes(root_node: Node) -> int:
	var bad_count := 0
	for n in root_node.find_children("*", "Node3D", true, false):
		if ClassDB.is_parent_class(n.get_class(), "CSGShape3D"):
			print("  YASAK CSG DÜĞÜMÜ: ", n.get_path())
			bad_count += 1
		elif n is MeshInstance3D:
			var m := (n as MeshInstance3D).mesh
			if m is PrimitiveMesh:
				print("  YASAK PRIMITIVE MESH: ", n.get_path(), " -> ", m.get_class())
				bad_count += 1
	return bad_count

func _run_suite() -> void:
	print("\n=== KEPSUT GODOT 4.7.2 + JOLT FAZ-1 DOĞRULAMA BAŞLADI ===")

	var phys_engine := String(ProjectSettings.get_setting("physics/3d/physics_engine"))
	_check(phys_engine == "Jolt Physics", "Fizik motoru Jolt Physics olarak aktif (%s)" % phys_engine)

	var bad_meshes := _audit_zero_procedural_meshes(arena)
	_check(bad_meshes == 0, "Sıfır Model/Görsel Üretim Yasası doğrulandı (yasaklı mesh sayısı = %d)" % bad_meshes)

	var world := arena.get_node("ParkSokakWorld")
	var col_count := int(world.get("static_collider_count")) if world != null else 0
	_check(col_count >= 200, "Park-Sokak.glb statik çarpışma kabukları kuruldu (%d adet)" % col_count)

	var rvr := arena.get_node("Vehicles/MitsubishiRVR") as RigidBody3D
	var crafter := arena.get_node("Vehicles/VWCrafter") as RigidBody3D
	var cam_rig := arena.get_node("VehicleCameraRig") as Node3D

	# 1. Süspansiyon oturma testi
	await _wait_seconds(0.65)
	_check(rvr.global_position.y > -0.15 and rvr.global_position.y < 0.35, "RVR Jolt süspansiyon dengede oturdu (y=%.3f m)" % rvr.global_position.y)
	_check(crafter.global_position.y > -0.15 and crafter.global_position.y < 0.35, "Crafter Jolt süspansiyon dengede oturdu (y=%.3f m)" % crafter.global_position.y)

	# 2. RVR Gaz + Direksiyon + Tekerlek Dönüşü + Kapı/Bagaj Animasyonu
	rvr.call("toggle_left_doors")
	rvr.call("toggle_hatch_or_hood")
	rvr.set("external_inputs", {"throttle": 1.0, "brake": 0.0, "handbrake": 0.0, "steer": 0.65, "reverse": false})
	await _wait_seconds(1.15)

	var rvr_dt: Variant = rvr.get("drivetrain")
	var rvr_kmh := float(rvr.get("forward_speed_mps")) * 3.6
	_check(rvr_kmh > 10.0, "RVR 1.6 MIVEC aktarma ile hızlandı (%.1f km/s, %.0f d/d, Vites %d)" % [rvr_kmh, float(rvr_dt.rpm), int(rvr_dt.gear)])
	var spin0 := absf((rvr.get_node("WheelSteer_0/WheelSpin_0") as Node3D).rotation.x)
	var steer0 := absf((rvr.get_node("WheelSteer_0") as Node3D).rotation.y)
	_check(spin0 > 3.0 and steer0 > 0.20, "RVR ön tekerlek hem dönüyor (%.2f rad) hem dümen kırıyor (%.2f rad)" % [spin0, steer0])

	var rvr_sw := rvr.get_node_or_null("SteeringWheelPivot") as Node3D
	_check(rvr_sw != null and rvr_sw.basis.get_rotation_quaternion().get_angle() > 0.45, "RVR direksiyon simidi (Rull_Hands) açıyla döndü")

	cam_rig.call("set_mode", MODE_CHASE)
	await _wait_seconds(0.15)
	await _save_shot("godot_rvr_chase.png")

	cam_rig.call("set_mode", MODE_COCKPIT)
	await _wait_seconds(0.15)
	await _save_shot("godot_rvr_cockpit.png")

	# RVR frenleme
	rvr.set("external_inputs", {"throttle": 0.0, "brake": 1.0, "handbrake": 1.0, "steer": 0.0, "reverse": false})
	await _wait_seconds(0.75)
	var rvr_after_brake := float(rvr.get("forward_speed_mps")) * 3.6
	_check(rvr_after_brake < rvr_kmh * 0.55, "RVR frenleme ile yavaşladı (%.1f -> %.1f km/s)" % [rvr_kmh, rvr_after_brake])
	rvr.set("external_inputs", {})

	# 3. VW Crafter 2.0 TDI Turbo + Sürgülü Kapı (Sliding side door) + Sürüş Testi
	arena.call("_activate_vehicle", 1)
	var crafter_model := crafter.get("model_root") as Node3D
	var side_door_node := crafter_model.find_child("SideRightDoorAction", true, false) as Node3D
	var side_before := side_door_node.transform if side_door_node != null else Transform3D.IDENTITY
	crafter.call("toggle_sliding_door")
	crafter.call("toggle_left_doors")
	crafter.set("external_inputs", {"throttle": 1.0, "brake": 0.0, "handbrake": 0.0, "steer": -0.55, "reverse": false})
	await _wait_seconds(1.15)

	var crafter_dt: Variant = crafter.get("drivetrain")
	var crafter_kmh := float(crafter.get("forward_speed_mps")) * 3.6
	_check(crafter_kmh > 8.0 and float(crafter_dt.boost_bar) > 0.30, "Crafter 2.0 TDI hızlandı (%.1f km/s, %.0f d/d, Turbo %.2f bar)" % [crafter_kmh, float(crafter_dt.rpm), float(crafter_dt.boost_bar)])
	if side_door_node != null:
		var door_delta := side_door_node.transform.origin.distance_to(side_before.origin) + side_door_node.transform.basis.get_rotation_quaternion().angle_to(side_before.basis.get_rotation_quaternion())
		_check(door_delta > 0.05, "Crafter yerleşik 'Sliding side door' GLB animasyonu çalıştı (hareket=%.3f)" % door_delta)

	cam_rig.call("set_mode", MODE_CHASE)
	cam_rig.set("_orbit_yaw", -0.65)
	await _wait_seconds(0.15)
	await _save_shot("godot_crafter_chase.png")

	cam_rig.call("set_mode", MODE_COCKPIT)
	await _wait_seconds(0.15)
	await _save_shot("godot_crafter_cockpit.png")

	print("=== DOĞRULAMA TAMAMLANDI: %d HATA ===" % failures.size())
	get_tree().quit(0 if failures.is_empty() else 1)
