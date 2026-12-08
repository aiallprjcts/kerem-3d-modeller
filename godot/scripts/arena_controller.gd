extends Node3D
## Kepsut Koop Avlusu (Park-Sokak.glb) içinde RVR, Crafter, R34 ve Kodiak araçlarını yönetir.
## Pil/performans profili, sıcak öğleden sonra ışığı, araca özel ses/arıza teşhisi (F1-F4),
## sıfır-mesh GLB ışıklar (L/Z/X/T) ve duraklatma menüsü (ESC) akışını sağlar.

@onready var rvr_vehicle: RigidBody3D = $Vehicles/MitsubishiRVR
@onready var crafter_vehicle: RigidBody3D = $Vehicles/VWCrafter
@onready var r34_vehicle: RigidBody3D = $Vehicles/NissanR34
@onready var kodiak_vehicle: RigidBody3D = $Vehicles/ChevroletKodiak
@onready var camera_rig: Node3D = $VehicleCameraRig
@onready var hud_label: Label = $HUD/TelemetryPanel/TelemetryLabel
@onready var pause_layer: CanvasLayer = $PauseLayer
@onready var perf_select: OptionButton = $PauseLayer/Center/Panel/Margin/VBox/PerfSelect
@onready var resume_btn: Button = $PauseLayer/Center/Panel/Margin/VBox/ResumeBtn
@onready var menu_btn: Button = $PauseLayer/Center/Panel/Margin/VBox/MenuBtn

var vehicles: Array[RigidBody3D] = []
var active_index := 0
var _initial_transforms: Array[Transform3D] = []

func _ready() -> void:
	vehicles = [rvr_vehicle, crafter_vehicle, r34_vehicle, kodiak_vehicle]
	for v in vehicles:
		_initial_transforms.append(v.global_transform)

	var start_idx := 0
	var perf := get_node_or_null("/root/PerfSettings")
	if perf != null:
		perf.call("apply_runtime_settings", self)
		var wanted_id := String(perf.get("selected_vehicle_id"))
		for i in range(vehicles.size()):
			if String(vehicles[i].get("vehicle_id")) == wanted_id:
				start_idx = i
				break
		if perf_select != null:
			perf_select.clear()
			for pid in range(3):
				perf_select.add_item(String(perf.call("get_profile_name", pid)), pid)
			perf_select.selected = int(perf.get("quality_profile"))
			perf_select.item_selected.connect(_on_perf_changed)

	if resume_btn != null:
		resume_btn.pressed.connect(_toggle_pause)
	if menu_btn != null:
		menu_btn.pressed.connect(_return_to_menu)

	_activate_vehicle(start_idx)

func _on_perf_changed(idx: int) -> void:
	var perf := get_node_or_null("/root/PerfSettings")
	if perf != null:
		perf.call("set_profile", idx)
		perf.call("apply_runtime_settings", self)

func _toggle_pause() -> void:
	if pause_layer == null:
		return
	var next_paused := not get_tree().paused
	get_tree().paused = next_paused
	pause_layer.visible = next_paused

func _return_to_menu() -> void:
	get_tree().paused = false
	get_tree().change_scene_to_file("res://scenes/main_menu.tscn")

func _activate_vehicle(index: int) -> void:
	active_index = posmod(index, vehicles.size())
	for i in range(vehicles.size()):
		vehicles[i].set("player_controlled", i == active_index)
	camera_rig.call("set_target", vehicles[active_index])

func get_active_vehicle() -> RigidBody3D:
	return vehicles[active_index]

func _unhandled_key_input(event: InputEvent) -> void:
	if not (event is InputEventKey):
		return
	var ke := event as InputEventKey
	if not ke.pressed or ke.echo:
		return

	if ke.physical_keycode == KEY_ESCAPE:
		_toggle_pause()
		return
	if get_tree().paused:
		return

	var active := get_active_vehicle()
	var dt_sim: Variant = active.get("drivetrain")
	match ke.physical_keycode:
		KEY_C:
			camera_rig.call("cycle_mode")
		KEY_V:
			_activate_vehicle(active_index + 1)
		KEY_M:
			dt_sim.manual_mode = not dt_sim.manual_mode
		KEY_G:
			active.call("toggle_left_doors")
		KEY_J:
			active.call("toggle_right_door")
		KEY_H:
			active.call("toggle_hatch_or_hood")
		KEY_B:
			active.call("toggle_sliding_door")
		KEY_L:
			active.call("toggle_headlights")
		KEY_Z:
			active.call("cycle_signal", 1)
		KEY_X:
			active.call("cycle_signal", 2)
		KEY_T:
			active.call("cycle_signal", 3)
		KEY_N:
			active.call("trigger_horn")
		KEY_F1:
			active.call("set_fault_mode", 0)
		KEY_F2:
			active.call("set_fault_mode", 1)
		KEY_F3:
			active.call("set_fault_mode", 2)
		KEY_F4:
			active.call("set_fault_mode", 3)
		KEY_R:
			active.linear_velocity = Vector3.ZERO
			active.angular_velocity = Vector3.ZERO
			active.global_transform = _initial_transforms[active_index]
			dt_sim.call("reset_state")

func _process(_delta: float) -> void:
	if hud_label == null or vehicles.is_empty():
		return
	var v := get_active_vehicle()
	var v_spec: Dictionary = v.get("spec")
	var dt: Variant = v.get("drivetrain")
	var susp: Array = v.get("suspension_compression")
	var inter_txt := String(v.get("last_interaction_text"))
	var kmh := float(v.get("forward_speed_mps")) * 3.6
	var gear_str := "R" if int(dt.gear) < 0 else str(dt.gear)
	var trans_str := "MANUEL" if bool(dt.manual_mode) else "OTOMATİK"
	var boost_str := " · Turbo: %.2f bar" % float(dt.boost_bar) if float(dt.turbo_boost_bar) > 0.0 else ""
	var abs_str := " · [ABS]" if bool(dt.abs_active) else ""
	var fps_str := " · %d FPS" % Engine.get_frames_per_second()
	var inter_str := ("\nSon Etkileşim: " + inter_txt) if not inter_txt.is_empty() else ""

	hud_label.text = (
		"KEPSUT 3D — GODOT 4.7.2 + JOLT PHYSICS (60 Hz Pil Dostu%s)\n" % fps_str
		+ "Aktif Araç: %s  |  Kamera: %s\n" % [v_spec.get("name", v.get("vehicle_id")), String(camera_rig.call("get_mode_label"))]
		+ "Hız: %5.1f km/s  |  Devir: %4.0f d/d  |  Vites: %s (%s)%s%s\n" % [kmh, float(dt.rpm), gear_str, trans_str, boost_str, abs_str]
		+ "Süspansiyon (mm): ÖS %+4.0f | ÖSa %+4.0f | AS %+4.0f | ASa %+4.0f\n" % [
			float(susp[0]) * 1000.0, float(susp[1]) * 1000.0, float(susp[2]) * 1000.0, float(susp[3]) * 1000.0,
		]
		+ "[WASD] Sürüş · [C] Kamera · [V] Araç (RVR/Crafter/R34/Kodiak) · [L] Far · [Z/X/T] Sinyal · [N] Korna · [F1-F4] Arıza Teşhisi · [ESC] Menü"
		+ inter_str
	)
