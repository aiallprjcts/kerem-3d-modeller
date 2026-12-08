extends Node3D
## Dış takip (SpringArm3D duvar çarpışma korumalı), Kokpit (G-kuvveti kafa salınımı + dinamik FOV)
## ve Geri Görüş kameralarını yönetir.

enum Mode { CHASE, COCKPIT, REAR }

var target_vehicle: RigidBody3D = null
var mode: int = Mode.CHASE

var _spring_arm: SpringArm3D = null
var _chase_cam: Camera3D = null
var _cockpit_cam: Camera3D = null
var _rear_cam: Camera3D = null

var _orbit_yaw := 0.0
var _orbit_pitch := -0.16
var _head_offset := Vector3.ZERO
var _head_roll := 0.0
var _head_pitch := 0.0

func _ready() -> void:
	_spring_arm = SpringArm3D.new()
	_spring_arm.name = "ChaseSpringArm"
	_spring_arm.collision_mask = 1 # world_static duvar çarpışması
	_spring_arm.spring_length = 6.8
	_spring_arm.margin = 0.25
	add_child(_spring_arm)

	_chase_cam = Camera3D.new()
	_chase_cam.name = "ChaseCamera"
	_chase_cam.fov = 62.0
	_chase_cam.near = 0.06
	_spring_arm.add_child(_chase_cam)

	_cockpit_cam = Camera3D.new()
	_cockpit_cam.name = "CockpitCamera"
	_cockpit_cam.fov = 68.0
	_cockpit_cam.near = 0.04
	add_child(_cockpit_cam)

	_rear_cam = Camera3D.new()
	_rear_cam.name = "RearCamera"
	_rear_cam.fov = 74.0
	_rear_cam.near = 0.06
	add_child(_rear_cam)

	set_mode(Mode.CHASE)

func set_target(vehicle: RigidBody3D) -> void:
	target_vehicle = vehicle
	_orbit_yaw = 0.0
	_head_offset = Vector3.ZERO
	if target_vehicle != null:
		target_vehicle.set("inside_cabin", mode == Mode.COCKPIT)
		var v_spec: Dictionary = target_vehicle.get("spec")
		if v_spec != null and not v_spec.is_empty():
			var chase_vec: Vector3 = v_spec.get("camera_chase", Vector3(0.0, 2.35, -6.8))
			_spring_arm.spring_length = chase_vec.length()

func cycle_mode() -> int:
	match mode:
		Mode.CHASE:
			set_mode(Mode.COCKPIT)
		Mode.COCKPIT:
			set_mode(Mode.REAR)
		Mode.REAR:
			set_mode(Mode.CHASE)
	return mode

func set_mode(next_mode: int) -> void:
	mode = next_mode
	if _chase_cam == null:
		return
	_chase_cam.current = (mode == Mode.CHASE)
	_cockpit_cam.current = (mode == Mode.COCKPIT)
	_rear_cam.current = (mode == Mode.REAR)
	if target_vehicle != null and is_instance_valid(target_vehicle):
		target_vehicle.set("inside_cabin", mode == Mode.COCKPIT)

func get_mode_label() -> String:
	match mode:
		Mode.CHASE:
			return "Takip kamerası"
		Mode.COCKPIT:
			return "Kokpit (G-kuvveti)"
		Mode.REAR:
			return "Geri görüş"
	return "Takip kamerası"

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
		var mm := event as InputEventMouseMotion
		_orbit_yaw -= mm.relative.x * 0.005
		_orbit_pitch = clampf(_orbit_pitch - mm.relative.y * 0.004, -0.55, 0.25)

func _process(delta: float) -> void:
	if target_vehicle == null or not is_instance_valid(target_vehicle):
		return

	var v_spec: Dictionary = target_vehicle.get("spec")
	var fwd_mps := float(target_vehicle.get("forward_speed_mps"))
	var acc: Vector3 = target_vehicle.get("local_accel_smoothed")
	var dt_sim: Variant = target_vehicle.get("drivetrain")
	var steer_val := float(dt_sim.steer_angle) if dt_sim != null else 0.0

	var v_tf := target_vehicle.global_transform
	var b := v_tf.basis
	var target_h := float(v_spec.get("camera_target_height", 1.1))
	var speed_kmh := absf(fwd_mps) * 3.6

	# 1. Takip kamerası
	var pivot_target := v_tf.origin + b.y * target_h
	global_position = global_position.lerp(pivot_target, 1.0 - exp(-12.0 * delta))
	var veh_yaw := atan2(b.z.x, b.z.z)
	var desired_yaw := veh_yaw + PI + _orbit_yaw
	_spring_arm.global_rotation = Vector3(_orbit_pitch, desired_yaw, 0.0)
	_chase_cam.fov = lerpf(_chase_cam.fov, 60.0 + clampf(speed_kmh * 0.09, 0.0, 14.0), 1.0 - exp(-6.0 * delta))

	# 2. Kokpit kamerası (G-kuvveti kafa salınımı)
	var eye_local: Vector3 = v_spec.get("camera_eye", Vector3(0.35, 1.24, 0.02))
	var target_head := Vector3(
		clampf(-acc.x * 0.0045, -0.045, 0.045),
		clampf(acc.y * 0.0020, -0.025, 0.025),
		clampf(-acc.z * 0.0055, -0.055, 0.055)
	)
	_head_offset = _head_offset.lerp(target_head, 1.0 - exp(-9.0 * delta))
	_head_pitch = lerpf(_head_pitch, clampf(acc.z * 0.008, -0.09, 0.09), 1.0 - exp(-8.0 * delta))
	_head_roll = lerpf(_head_roll, clampf(-acc.x * 0.010, -0.08, 0.08), 1.0 - exp(-8.0 * delta))

	var cobble_jitter := sin(Time.get_ticks_msec() * 0.045) * clampf(speed_kmh / 60.0, 0.0, 1.0) * 0.0022
	var eye_world := v_tf * (eye_local + _head_offset + Vector3(0.0, cobble_jitter, 0.0))
	_cockpit_cam.global_position = eye_world
	var look_ahead := eye_world + b.z * 12.0 - b.y * (0.65 - _head_pitch * 8.0) + b.x * (-steer_val * 1.1)
	_cockpit_cam.look_at(look_ahead, (b.y + b.x * _head_roll).normalized())

	# 3. Geri görüş kamerası
	var rear_local: Vector3 = v_spec.get("camera_rear", Vector3(0.0, 1.05, -2.35))
	var rear_world := v_tf * rear_local
	_rear_cam.global_position = rear_world
	_rear_cam.look_at(rear_world - b.z * 10.0 - b.y * 1.2, b.y)
