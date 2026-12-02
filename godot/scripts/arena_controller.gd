extends Node3D
## Kepsut Koop Avlusu (Park-Sokak.glb) içinde RVR ve Crafter araçlarını yönetir,
## araç değiştirme (V), kamera geçişi (C), kapı/sürgülü kapı etkileşimleri (G/J/H/B)
## ve canlı fizik telemetri ekranını günceller.

@onready var rvr_vehicle: RigidBody3D = $Vehicles/MitsubishiRVR
@onready var crafter_vehicle: RigidBody3D = $Vehicles/VWCrafter
@onready var camera_rig: Node3D = $VehicleCameraRig
@onready var hud_label: Label = $HUD/TelemetryPanel/TelemetryLabel

var vehicles: Array[RigidBody3D] = []
var active_index := 0
var _initial_transforms: Array[Transform3D] = []

func _ready() -> void:
	vehicles = [rvr_vehicle, crafter_vehicle]
	for v in vehicles:
		_initial_transforms.append(v.global_transform)
	_activate_vehicle(0)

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
	var abs_str := " · [ABS AKTİF]" if bool(dt.abs_active) else ""
	var inter_str := ("\nSon Etkileşim: " + inter_txt) if not inter_txt.is_empty() else ""

	hud_label.text = (
		"KEPSUT 3D — GODOT 4.7.2 + JOLT PHYSICS (Sıfır Model Üretimi)\n"
		+ "Aktif Araç: %s  |  Kamera: %s\n" % [v_spec.get("name", v.get("vehicle_id")), String(camera_rig.call("get_mode_label"))]
		+ "Hız: %5.1f km/s  |  Devir: %4.0f d/d  |  Vites: %s (%s)%s%s\n" % [kmh, float(dt.rpm), gear_str, trans_str, boost_str, abs_str]
		+ "Süspansiyon Sıkışması (mm): ÖS %+4.0f | ÖSa %+4.0f | AS %+4.0f | ASa %+4.0f\n" % [
			float(susp[0]) * 1000.0,
			float(susp[1]) * 1000.0,
			float(susp[2]) * 1000.0,
			float(susp[3]) * 1000.0,
		]
		+ "[WASD/Oklar] Sürüş · [Space] El Freni · [C] Kamera · [V] Araç Değiştir (RVR/Crafter) · [G/J/H] Kapı/Bagaj · [B] Crafter Sürgülü Kapı · [M] Şanzıman · [E/Q] Vites · [R] Sıfırla"
		+ inter_str
	)
