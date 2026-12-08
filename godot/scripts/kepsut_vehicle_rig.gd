@tool
extends RigidBody3D
## Hazır Blender (.glb) araç modellerine Jolt RigidBody3D, 4 köşe RayCast3D süspansiyon,
## fabrika tork/şanzıman simülasyonu (DrivetrainSim), dönen direksiyon simidi ve yerleşik
## kapı/bagaj/sürgülü kapı animasyonlarını sıfır model üretimiyle bağlayan ana sınıf.

const GlbAssetLoaderRef = preload("res://scripts/glb_asset_loader.gd")
const VehicleSpecsDbRef = preload("res://scripts/vehicle_specs_db.gd")
const DrivetrainSimRef = preload("res://scripts/drivetrain_sim.gd")
const VehicleAudioSynthRef = preload("res://scripts/vehicle_audio_synth.gd")

@export_enum("rvr", "crafter", "r34", "kodiak") var vehicle_id := "rvr"
@export var player_controlled := true

var spec: Dictionary = {}
var drivetrain = DrivetrainSimRef.new()
var model_root: Node3D = null
var anim_player: AnimationPlayer = null

# Süspansiyon ve tekerlek düğümleri
var _rays: Array[RayCast3D] = []
var _wheel_mounts: Array[Vector3] = []
var _rest_length := 0.22
var _max_travel := 0.16
var _prev_compression: Array[float] = [0.0, 0.0, 0.0, 0.0]
var suspension_compression: Array[float] = [0.0, 0.0, 0.0, 0.0]

# Görsel tekerlek ve direksiyon pivotları (tümü GLB içindeki gerçek düğümleri taşır)
var _corner_pivots: Array[Dictionary] = [] # [{steer_node, spin_node, base_y, front}]
var _axle_pivots: Array[Dictionary] = []   # [{spin_node, base_y, front}]
var _steering_pivot: Node3D = null
var _steering_base_basis: Basis = Basis.IDENTITY
var _steering_axis_local := Vector3(0.0, 0.39, -0.92).normalized()

# Kapı / bagaj / sürgülü kapı durumları ve eşzamanlı GLB klip sürücüleri
var doors_open := false
var right_door_open := false
var hatch_open := false
var sliding_door_open := false
var last_interaction_text := ""
var _hood_pivot: Node3D = null
var _hood_angle := 0.0
var _door_channels: Dictionary = {} # channel_key -> {clip: Animation, tracks: Array[int], pos: float, target: float, speed: float}

# Kamera, ışık, ses ve G-kuvveti telemetrisi
var forward_speed_mps := 0.0
var local_accel_smoothed := Vector3.ZERO
var _prev_local_vel := Vector3.ZERO
var inside_cabin := false
var headlights_on := false
var signal_mode := 0 # 0=Kapalı, 1=Sol, 2=Sağ, 3=Dörtlü
var _signal_timer := 0.0
var _signal_blink_on := false
var _was_braking := false
var _misfire_timer := 0.0

var audio_synth: Node3D = null
var _headlights: Array[SpotLight3D] = []
var _turn_mats: Array[Dictionary] = [] # [{mat: BaseMaterial3D, left: bool}]

# Dışarıdan test / AI sürüş girdisi (boş değilse klavye yerine kullanılır)
var external_inputs: Dictionary = {}

func _ready() -> void:
	_setup_vehicle()

func _setup_vehicle() -> void:
	spec = VehicleSpecsDbRef.get_spec(vehicle_id)
	drivetrain.configure(spec)

	# Jolt RigidBody3D temel fizik özellikleri
	mass = float(spec.get("mass_kg", 1290.0))
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0.0, float(spec.get("cg_height", 0.58)), 0.0)
	continuous_cd = true
	can_sleep = false
	collision_layer = 2 # vehicles
	collision_mask = 1 | 2 | 3 # world_static + vehicles + characters
	linear_damp = 0.05
	angular_damp = 1.4

	# Duvar boyunca kayma (wall-sliding): gövde yan sürtünmesi düşük tutulur
	var body_mat := PhysicsMaterial.new()
	body_mat.friction = 0.12
	body_mat.bounce = 0.08
	physics_material_override = body_mat

	if model_root == null:
		model_root = GlbAssetLoaderRef.load_glb_scene(String(spec.get("glb_path", "")))
		if model_root == null:
			return
		model_root.name = "VisualGlbModel"
		var s := float(spec.get("scale", 1.0))
		model_root.scale = Vector3(s, s, s)
		model_root.rotation = Vector3(
			float(spec.get("rot_x_rad", 0.0)),
			float(spec.get("yaw_rad", 0.0)),
			0.0
		)
		add_child(model_root)

	_prepare_materials_and_glass()
	_find_animation_player()

	if Engine.is_editor_hint():
		return

	_build_chassis_collider()
	_build_suspension_rays()
	_bind_wheel_nodes()
	_bind_steering_wheel()
	_bind_fallback_hood()
	_build_headlights()
	_setup_audio()

func _prepare_materials_and_glass() -> void:
	var glass_keys: Array = spec.get("glass_keywords", [])
	var hide_mats: Array = spec.get("hide_materials", [])
	var turn_mats: Array = spec.get("turn_materials", [])
	_turn_mats.clear()
	for item in model_root.find_children("*", "MeshInstance3D", true, false):
		var mi := item as MeshInstance3D
		if mi.mesh == null:
			continue
		var n_name := String(mi.name)
		var node_is_glass := false
		for gk in glass_keys:
			if n_name.containsn(String(gk)):
				node_is_glass = true
				break

		for s_idx in range(mi.mesh.get_surface_count()):
			var mat := mi.get_active_material(s_idx)
			var m_name := mat.resource_name if mat != null else ""
			for hm in hide_mats:
				if m_name.containsn(String(hm)):
					mi.visible = false
					break
			var mat_is_turn := false
			for tm in turn_mats:
				if m_name.containsn(String(tm)):
					mat_is_turn = true
					break
			if mat_is_turn and mat is BaseMaterial3D:
				var t_mat := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
				t_mat.emission_enabled = true
				t_mat.emission = Color(1.0, 0.52, 0.02)
				t_mat.emission_energy_multiplier = 0.0
				mi.set_surface_override_material(s_idx, t_mat)
				var center_x := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, mi).get_center().x
				_turn_mats.append({"mat": t_mat, "left": center_x > 0.0})
			var mat_is_glass := node_is_glass
			if not mat_is_glass and not m_name.is_empty():
				for gk in glass_keys:
					if m_name.containsn(String(gk)):
						mat_is_glass = true
						break
			if mat_is_glass and mat is BaseMaterial3D:
				var gm := (mat as BaseMaterial3D).duplicate() as BaseMaterial3D
				gm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				gm.albedo_color = Color(0.78, 0.86, 0.92, 0.14)
				gm.roughness = 0.08
				gm.cull_mode = BaseMaterial3D.CULL_DISABLED
				mi.set_surface_override_material(s_idx, gm)

func _find_animation_player() -> void:
	var list := model_root.find_children("*", "AnimationPlayer", true, false)
	if list.is_empty():
		return
	anim_player = list[0] as AnimationPlayer
	anim_player.active = false # Kanalları bağımsız ve eşzamanlı sürmek için doğrudan örnekliyoruz
	_door_channels.clear()

	var channel_defs := {}
	if vehicle_id == "rvr":
		channel_defs = {
			"left_door": String(spec.get("anim_door_open", "DoorOpen")),
			"hatch": String(spec.get("anim_boot_open", "BootOpen")),
		}
	elif vehicle_id == "crafter":
		channel_defs = {
			"left_door": String(spec.get("anim_front_left", "Front left door")),
			"right_door": String(spec.get("anim_front_right", "Front right door")),
			"hatch": String(spec.get("anim_rear_left", "Rear left door")),
			"sliding": String(spec.get("anim_sliding", "Sliding side door")),
		}

	var anim_root := anim_player.get_node_or_null(anim_player.root_node)
	if anim_root == null:
		anim_root = model_root

	for ch_key in channel_defs.keys():
		var clip_name := String(channel_defs[ch_key])
		if not anim_player.has_animation(clip_name):
			continue
		var anim := anim_player.get_animation(clip_name)
		if anim == null or anim.length <= 0.001:
			continue
		var moving_tracks: Array[int] = []
		for ti in range(anim.get_track_count()):
			if anim.track_get_key_count(ti) < 2:
				continue
			var t_type := anim.track_get_type(ti)
			if t_type == Animation.TYPE_POSITION_3D:
				var p0 := anim.position_track_interpolate(ti, 0.0)
				var p1 := anim.position_track_interpolate(ti, anim.length)
				var p_mid := anim.position_track_interpolate(ti, anim.length * 0.5)
				if p0.distance_to(p1) > 0.002 or p0.distance_to(p_mid) > 0.002:
					moving_tracks.append(ti)
			elif t_type == Animation.TYPE_ROTATION_3D:
				var q0 := anim.rotation_track_interpolate(ti, 0.0)
				var q1 := anim.rotation_track_interpolate(ti, anim.length)
				var q_mid := anim.rotation_track_interpolate(ti, anim.length * 0.5)
				if q0.angle_to(q1) > 0.01 or q0.angle_to(q_mid) > 0.01:
					moving_tracks.append(ti)
		# Bazı RVR DoorOpen klipleri 0 -> 1 aralığında açılıp bekleyebilir; son anahtar kapalıysa tepe noktasını bul
		var open_time := anim.length
		if not moving_tracks.is_empty():
			var ti0 := moving_tracks[0]
			if anim.track_get_type(ti0) == Animation.TYPE_ROTATION_3D:
				var q_start := anim.rotation_track_interpolate(ti0, 0.0)
				var best_ang := 0.0
				for step_i in range(1, 21):
					var sample_t := anim.length * (float(step_i) / 20.0)
					var ang := q_start.angle_to(anim.rotation_track_interpolate(ti0, sample_t))
					if ang > best_ang:
						best_ang = ang
						open_time = sample_t
			elif anim.track_get_type(ti0) == Animation.TYPE_POSITION_3D:
				var p_start := anim.position_track_interpolate(ti0, 0.0)
				var best_dist := 0.0
				for step_i in range(1, 21):
					var sample_t := anim.length * (float(step_i) / 20.0)
					var dist := p_start.distance_to(anim.position_track_interpolate(ti0, sample_t))
					if dist > best_dist:
						best_dist = dist
						open_time = sample_t

		if not moving_tracks.is_empty():
			_door_channels[ch_key] = {
				"anim": anim,
				"root": anim_root,
				"tracks": moving_tracks,
				"open_time": open_time,
				"progress": 0.0,
				"target": 0.0,
			}

func _build_chassis_collider() -> void:
	var aabb := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, model_root)
	if aabb.size == Vector3.ZERO:
		aabb = AABB(Vector3(-0.95, 0.0, -2.2), Vector3(1.9, 1.6, 4.4))
	var wheel_r := float(spec.get("wheel_radius", 0.34))
	var ground_clearance := maxf(0.24, wheel_r * 0.85)
	var box_size := Vector3(
		maxf(1.4, aabb.size.x * 0.90),
		maxf(0.6, aabb.size.y - ground_clearance),
		maxf(3.0, aabb.size.z * 0.94)
	)
	var col := CollisionShape3D.new()
	col.name = "ChassisCollider"
	var box_shape := BoxShape3D.new()
	box_shape.size = box_size
	col.shape = box_shape
	col.position = Vector3(
		aabb.get_center().x,
		ground_clearance + box_size.y * 0.5,
		aabb.get_center().z
	)
	add_child(col)

func _build_suspension_rays() -> void:
	var wb := float(spec.get("wheelbase", 2.67))
	var tw := float(spec.get("track_width", 1.53))
	var wr := float(spec.get("wheel_radius", 0.348))
	var spring_k := float(spec.get("spring_rate", 33000.0))
	_rest_length = clampf((mass * 9.81) / (4.0 * spring_k) + 0.12, 0.16, 0.34)
	_max_travel = 0.16

	# Sıra: 0 = Ön Sol (+X,+Z), 1 = Ön Sağ (-X,+Z), 2 = Arka Sol (+X,-Z), 3 = Arka Sağ (-X,-Z)
	_wheel_mounts = [
		Vector3(+tw * 0.5, wr + _rest_length, +wb * 0.5),
		Vector3(-tw * 0.5, wr + _rest_length, +wb * 0.5),
		Vector3(+tw * 0.5, wr + _rest_length, -wb * 0.5),
		Vector3(-tw * 0.5, wr + _rest_length, -wb * 0.5),
	]
	_rays.clear()
	for i in range(4):
		var ray := RayCast3D.new()
		ray.name = "SuspRay_%d" % i
		ray.position = _wheel_mounts[i]
		ray.target_position = Vector3(0.0, -(wr + _rest_length + _max_travel), 0.0)
		ray.collision_mask = 1 # world_static
		ray.enabled = true
		add_child(ray)
		_rays.append(ray)

func _bind_wheel_nodes() -> void:
	var mode := String(spec.get("wheel_mode", "none"))
	if mode == "rvr_four_corner":
		var tires: Array[MeshInstance3D] = []
		var subparts: Array[MeshInstance3D] = []
		for item in model_root.find_children("*", "MeshInstance3D", true, false):
			var mi := item as MeshInstance3D
			if mi.name.contains("Wheel_Tire"):
				tires.append(mi)
			elif mi.name.contains("wheels_3_elements"):
				subparts.append(mi)

		# 4 köşeye eşle: Ön Sol (+X,+Z), Ön Sağ (-X,+Z), Arka Sol (+X,-Z), Arka Sağ (-X,-Z)
		var ordered_slots: Array[Dictionary] = [{}, {}, {}, {}]
		for tire in tires:
			var t_box := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, tire)
			var c := t_box.get_center()
			var group_nodes: Array[Node3D] = [tire]
			for sp in subparts:
				var sp_center := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, sp).get_center()
				if sp_center.distance_to(c) < 0.38:
					group_nodes.append(sp)

			var steer_pivot := Node3D.new()
			var spin_pivot := Node3D.new()
			var is_front := c.z > 0.0
			var is_left := c.x > 0.0
			var slot_idx := (0 if is_left else 1) if is_front else (2 if is_left else 3)
			steer_pivot.name = "WheelSteer_%d" % slot_idx
			spin_pivot.name = "WheelSpin_%d" % slot_idx
			add_child(steer_pivot)
			steer_pivot.global_position = to_global(c)
			steer_pivot.add_child(spin_pivot)
			for gn in group_nodes:
				gn.reparent(spin_pivot, true)
			# Ray bağlama noktasını gerçek tekerlek merkezine hizala
			var wr := float(spec.get("wheel_radius", 0.348))
			_wheel_mounts[slot_idx] = Vector3(c.x, wr + _rest_length, c.z)
			_rays[slot_idx].position = _wheel_mounts[slot_idx]
			ordered_slots[slot_idx] = {
				"steer_node": steer_pivot,
				"spin_node": spin_pivot,
				"base_y": c.y,
				"front": is_front,
			}
		_corner_pivots = ordered_slots

	elif mode == "crafter_axles":
		var front_parts: Array[Node3D] = []
		var rear_parts: Array[Node3D] = []
		for item in model_root.find_children("*", "MeshInstance3D", true, false):
			var mi := item as MeshInstance3D
			if mi.name.begins_with("wheel_front_"):
				front_parts.append(mi)
			elif mi.name == "wheel_1_back" or mi.name == "wheel_2_back":
				rear_parts.append(mi)

		if not front_parts.is_empty():
			var f_box := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, front_parts[0])
			var fc := f_box.get_center()
			var f_spin := Node3D.new()
			f_spin.name = "FrontAxleSpin"
			add_child(f_spin)
			f_spin.position = fc
			for fp in front_parts:
				fp.reparent(f_spin, true)
			_axle_pivots.append({"spin_node": f_spin, "base_y": fc.y, "front": true})

		if not rear_parts.is_empty():
			var r_box := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, rear_parts[0])
			var rc := r_box.get_center()
			var r_spin := Node3D.new()
			r_spin.name = "RearAxleSpin"
			add_child(r_spin)
			r_spin.position = rc
			for rp in rear_parts:
				rp.reparent(r_spin, true)
			_axle_pivots.append({"spin_node": r_spin, "base_y": rc.y, "front": false})

	elif mode == "r34_four_corner" or mode == "kodiak_four_corner":
		var candidates: Array[MeshInstance3D] = []
		for item in model_root.find_children("*", "MeshInstance3D", true, false):
			var mi := item as MeshInstance3D
			var nm := String(mi.name)
			if mode == "r34_four_corner" and (nm.begins_with("3DWheel ") or nm.contains("Wheel1A")):
				candidates.append(mi)
			elif mode == "kodiak_four_corner" and (nm.begins_with("tire_") or nm.begins_with("rim_")):
				candidates.append(mi)
		if candidates.is_empty():
			return
		var buckets := [[], [], [], []]
		for mi in candidates:
			var c := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, mi).get_center()
			var slot_idx := (0 if c.x > 0.0 else 1) if c.z > 0.0 else (2 if c.x > 0.0 else 3)
			buckets[slot_idx].append(mi)
		var ordered_slots: Array[Dictionary] = [{}, {}, {}, {}]
		var wr := float(spec.get("wheel_radius", 0.34))
		for slot_idx in range(4):
			var grp: Array = buckets[slot_idx]
			if grp.is_empty():
				continue
			var combined := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, grp[0])
			for k in range(1, grp.size()):
				combined = combined.merge(GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, grp[k]))
			var c := combined.get_center()
			var steer_pivot := Node3D.new()
			var spin_pivot := Node3D.new()
			steer_pivot.name = "WheelSteer_%d" % slot_idx
			spin_pivot.name = "WheelSpin_%d" % slot_idx
			add_child(steer_pivot)
			steer_pivot.global_position = to_global(c)
			steer_pivot.add_child(spin_pivot)
			for gn in grp:
				(gn as Node3D).reparent(spin_pivot, true)
			_wheel_mounts[slot_idx] = Vector3(c.x, wr + _rest_length, c.z)
			_rays[slot_idx].position = _wheel_mounts[slot_idx]
			ordered_slots[slot_idx] = {"steer_node": steer_pivot, "spin_node": spin_pivot, "base_y": c.y, "front": slot_idx < 2}
		_corner_pivots = ordered_slots

func _bind_steering_wheel() -> void:
	var prefixes: Array = spec.get("steering_prefixes", [])
	if prefixes.is_empty():
		return
	var parts: Array[Node3D] = []
	for item in model_root.find_children("*", "MeshInstance3D", true, false):
		var mi := item as MeshInstance3D
		for pf in prefixes:
			if String(mi.name).begins_with(String(pf)):
				parts.append(mi)
				break
	if parts.is_empty():
		return

	var combined := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, parts[0])
	for i in range(1, parts.size()):
		combined = combined.merge(GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, parts[i]))

	_steering_pivot = Node3D.new()
	_steering_pivot.name = "SteeringWheelPivot"
	add_child(_steering_pivot)
	_steering_pivot.position = combined.get_center()
	_steering_base_basis = _steering_pivot.basis
	for p in parts:
		p.reparent(_steering_pivot, true)

func _bind_fallback_hood() -> void:
	var hood_skin := model_root.find_child("Body_car_hood2", true, false) as Node3D
	if hood_skin == null:
		return
	var hood_lining := model_root.find_child("Car_hood_elements", true, false) as Node3D
	var hbox := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, hood_skin)
	var hinge_pos := Vector3(hbox.get_center().x, hbox.end.y - 0.03, hbox.position.z + 0.05)
	_hood_pivot = Node3D.new()
	_hood_pivot.name = "HoodHingePivot"
	add_child(_hood_pivot)
	_hood_pivot.position = hinge_pos
	hood_skin.reparent(_hood_pivot, true)
	if hood_lining != null:
		hood_lining.reparent(_hood_pivot, true)

func _build_headlights() -> void:
	_headlights.clear()
	var aabb := GlbAssetLoaderRef.compute_subtree_aabb_in_space(self, model_root)
	var half_w := maxf(0.45, aabb.size.x * 0.34)
	var front_z := aabb.end.z - 0.08
	var beam_y := aabb.position.y + aabb.size.y * 0.42
	for side_sign in [1.0, -1.0]:
		var spot := SpotLight3D.new()
		spot.name = "Headlight_%s" % ("L" if side_sign > 0.0 else "R")
		spot.position = Vector3(half_w * side_sign, beam_y, front_z)
		spot.rotation_degrees = Vector3(-5.0, 180.0, 0.0) # +Z ileri bakar
		spot.light_color = Color(1.0, 0.94, 0.80)
		spot.light_energy = 0.0
		spot.spot_range = 42.0
		spot.spot_angle = 32.0
		spot.shadow_enabled = false # Performans ve pil dostu
		add_child(spot)
		_headlights.append(spot)

func _setup_audio() -> void:
	audio_synth = VehicleAudioSynthRef.new()
	audio_synth.name = "VehicleAudioSynth"
	add_child(audio_synth)
	audio_synth.call("set_vehicle", vehicle_id)

func toggle_headlights() -> String:
	headlights_on = not headlights_on
	for spot in _headlights:
		spot.light_energy = 3.5 if headlights_on else 0.0
	last_interaction_text = "Farlar %s" % ("açıldı" if headlights_on else "kapandı")
	return last_interaction_text

func cycle_signal(target_mode: int) -> String:
	signal_mode = 0 if signal_mode == target_mode else target_mode
	_signal_timer = 0.0
	_signal_blink_on = signal_mode != 0
	if signal_mode != 0 and audio_synth != null:
		audio_synth.call("play_signal_tick", true)
	_apply_signal_visuals()
	var labels := ["Sinyaller kapalı", "Sol sinyal açık", "Sağ sinyal açık", "Dörtlüler açık"]
	last_interaction_text = labels[signal_mode]
	return last_interaction_text

func trigger_horn() -> void:
	if audio_synth != null:
		audio_synth.call("play_horn")

func set_fault_mode(mode: int) -> String:
	if audio_synth == null:
		return "Ses motoru hazır değil"
	last_interaction_text = String(audio_synth.call("set_fault", mode))
	return last_interaction_text

func _apply_signal_visuals() -> void:
	var left_on := _signal_blink_on and (signal_mode == 1 or signal_mode == 3)
	var right_on := _signal_blink_on and (signal_mode == 2 or signal_mode == 3)
	for entry in _turn_mats:
		var mat := entry["mat"] as BaseMaterial3D
		var is_left := bool(entry["left"])
		var active := left_on if is_left else right_on
		mat.emission_energy_multiplier = 4.2 if active else 0.0

func _set_channel_target(ch_key: String, open_state: bool) -> void:
	if _door_channels.has(ch_key):
		_door_channels[ch_key]["target"] = 1.0 if open_state else 0.0

func _step_door_channels(delta: float) -> void:
	for ch_key in _door_channels.keys():
		var ch: Dictionary = _door_channels[ch_key]
		var cur := float(ch["progress"])
		var tgt := float(ch["target"])
		if is_equal_approx(cur, tgt):
			continue
		cur = move_toward(cur, tgt, delta * 1.45)
		ch["progress"] = cur
		var anim := ch["anim"] as Animation
		var anim_root := ch["root"] as Node
		var sample_t := cur * float(ch["open_time"])
		var tracks: Array = ch["tracks"]
		for ti_var in tracks:
			var ti := int(ti_var)
			var np := anim.track_get_path(ti)
			var node_path := NodePath(String(np.get_concatenated_names()))
			var target_node := anim_root.get_node_or_null(node_path) as Node3D
			if target_node == null:
				continue
			var t_type := anim.track_get_type(ti)
			if t_type == Animation.TYPE_POSITION_3D:
				target_node.position = anim.position_track_interpolate(ti, sample_t)
			elif t_type == Animation.TYPE_ROTATION_3D:
				target_node.quaternion = anim.rotation_track_interpolate(ti, sample_t)

func toggle_left_doors() -> String:
	doors_open = not doors_open
	_set_channel_target("left_door", doors_open)
	if audio_synth != null:
		audio_synth.call("play_door_sound", doors_open, false)
	last_interaction_text = "Sol kapı %s" % ("açıldı" if doors_open else "kapandı")
	return last_interaction_text

func toggle_right_door() -> String:
	right_door_open = not right_door_open
	_set_channel_target("right_door", right_door_open)
	if audio_synth != null:
		audio_synth.call("play_door_sound", right_door_open, false)
	last_interaction_text = "Sağ kapı %s" % ("açıldı" if right_door_open else "kapandı")
	return last_interaction_text

func toggle_hatch_or_hood() -> String:
	hatch_open = not hatch_open
	_set_channel_target("hatch", hatch_open)
	if audio_synth != null:
		audio_synth.call("play_door_sound", hatch_open, false)
	last_interaction_text = "Bagaj/Kaput %s" % ("açıldı" if hatch_open else "kapandı")
	return last_interaction_text

func toggle_sliding_door() -> String:
	if vehicle_id != "crafter":
		last_interaction_text = "Sürgülü kapı yalnızca Crafter minibüste mevcut"
		return last_interaction_text
	sliding_door_open = not sliding_door_open
	_set_channel_target("sliding", sliding_door_open)
	if audio_synth != null:
		audio_synth.call("play_door_sound", sliding_door_open, true)
	last_interaction_text = "Sürgülü yolcu kapısı %s" % ("açıldı" if sliding_door_open else "kapandı")
	return last_interaction_text

func _gather_inputs() -> Dictionary:
	if not external_inputs.is_empty():
		return external_inputs
	if not player_controlled:
		return {"throttle": 0.0, "brake": 0.25, "handbrake": 1.0, "steer": 0.0}

	var w_pressed := Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)
	var s_pressed := Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN)
	var a_pressed := Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT)
	var d_pressed := Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT)
	var space_pressed := Input.is_physical_key_pressed(KEY_SPACE)

	var steer_val := (1.0 if a_pressed else 0.0) - (1.0 if d_pressed else 0.0)
	var throttle_val := 0.0
	var brake_val := 0.0
	var want_rev := false

	if drivetrain.manual_mode:
		throttle_val = 1.0 if w_pressed else 0.0
		brake_val = 1.0 if s_pressed else 0.0
	else:
		if drivetrain.gear < 0:
			want_rev = true
			if s_pressed:
				throttle_val = 1.0
			elif w_pressed:
				brake_val = 1.0
				if absf(forward_speed_mps) < 0.65:
					want_rev = false
		else:
			if w_pressed:
				throttle_val = 1.0
			elif s_pressed:
				if forward_speed_mps > 0.65:
					brake_val = 1.0
				else:
					want_rev = true
					throttle_val = 0.85

	return {
		"throttle": throttle_val,
		"brake": brake_val,
		"handbrake": 1.0 if space_pressed else 0.0,
		"steer": steer_val,
		"reverse": want_rev,
		"shift_up": Input.is_physical_key_pressed(KEY_E),
		"shift_down": Input.is_physical_key_pressed(KEY_Q),
	}

func _physics_process(delta: float) -> void:
	if Engine.is_editor_hint() or _rays.size() < 4:
		return

	var b := global_transform.basis
	var right_left_axis := b.x.normalized() # +X = Araç Solu
	var up_axis := b.y.normalized()         # +Y = Yukarı
	var fwd_axis := b.z.normalized()        # +Z = İleri

	var local_vel := Vector3(
		linear_velocity.dot(right_left_axis),
		linear_velocity.dot(up_axis),
		linear_velocity.dot(fwd_axis)
	)
	forward_speed_mps = local_vel.z
	var raw_local_accel := (local_vel - _prev_local_vel) / maxf(0.001, delta)
	_prev_local_vel = local_vel
	local_accel_smoothed = local_accel_smoothed.lerp(raw_local_accel, 1.0 - exp(-10.0 * delta))

	var spring_k := float(spec.get("spring_rate", 33000.0))
	var damp_c := float(spec.get("damping", 3400.0))
	var wr := float(spec.get("wheel_radius", 0.348))

	var contacts: Array = []
	var susp_world_forces: Array[Vector3] = []
	var contact_offsets: Array[Vector3] = []

	for i in range(4):
		var ray := _rays[i]
		ray.force_raycast_update()
		if ray.is_colliding():
			var hit_pt := ray.get_collision_point()
			var hit_n := ray.get_collision_normal()
			var mount_world := ray.global_position
			var dist := mount_world.distance_to(hit_pt)
			var tire_center_dist := dist - wr
			var compression := clampf(_rest_length - tire_center_dist, -_max_travel, _max_travel)
			var comp_vel := (compression - _prev_compression[i]) / maxf(0.0005, delta)
			_prev_compression[i] = compression
			suspension_compression[i] = compression

			var normal_force := maxf(0.0, spring_k * (compression + 0.04) + damp_c * comp_vel)
			var r_offset := hit_pt - global_position
			var point_vel := linear_velocity + angular_velocity.cross(r_offset)
			var local_pt_vel := Vector3(
				point_vel.dot(right_left_axis),
				point_vel.dot(up_axis),
				point_vel.dot(fwd_axis)
			)
			contacts.append({
				"grounded": true,
				"normal_load": normal_force,
				"local_vel": local_pt_vel,
				"surface_mu": 1.0,
			})
			susp_world_forces.append(hit_n * normal_force)
			contact_offsets.append(r_offset)
		else:
			_prev_compression[i] = 0.0
			suspension_compression[i] = -_max_travel * 0.5
			contacts.append({
				"grounded": false,
				"normal_load": 0.0,
				"local_vel": local_vel,
				"surface_mu": 1.0,
			})
			susp_world_forces.append(Vector3.ZERO)
			contact_offsets.append(_wheel_mounts[i])

	var inputs := _gather_inputs()
	var tire_forces: Array = drivetrain.step_drivetrain(delta, inputs, forward_speed_mps, contacts)

	# Süspansiyon normal kuvveti + Pacejka lastik kuvvetlerini Jolt RigidBody3D üzerine uygula
	var force_height_offset := up_axis * (center_of_mass.y * 0.45)
	for i in range(4):
		if not bool(contacts[i]["grounded"]):
			continue
		var f_susp := susp_world_forces[i]
		var tf: Vector2 = tire_forces[i]
		var f_tire := right_left_axis * tf.x + fwd_axis * tf.y
		apply_force(f_susp, contact_offsets[i])
		# Devrilme abartısını önlemek için yanal/boyuna lastik kuvveti şasi yuvarlanma merkezine yakın uygulanır
		apply_force(f_tire, contact_offsets[i] + force_height_offset)

	# Aerodinamik sürükleme (hava direnci)
	var speed_len := linear_velocity.length()
	if speed_len > 0.1:
		apply_central_force(-linear_velocity.normalized() * (0.44 * speed_len * speed_len))

	# Kodiak havalı fren tahliyesi + Tekleme arızası şasi titreşimi + Ses/Sinyal güncellemesi
	var is_braking := bool(drivetrain.brake_lights)
	if _was_braking and not is_braking and vehicle_id == "kodiak" and audio_synth != null:
		audio_synth.call("play_air_brake")
	_was_braking = is_braking

	if audio_synth != null:
		audio_synth.set("active_audio", player_controlled)
		audio_synth.call("update_telemetry", drivetrain.rpm, drivetrain.throttle_load, drivetrain.boost_bar, forward_speed_mps, drivetrain.slip_ratio_peak, inside_cabin)
		if player_controlled and int(audio_synth.get("fault_mode")) == 1:
			_misfire_timer += delta
			if _misfire_timer >= 0.14:
				_misfire_timer = 0.0
				apply_torque(fwd_axis * (mass * 1.45))

	if signal_mode != 0:
		_signal_timer += delta
		if _signal_timer >= 0.41:
			_signal_timer -= 0.41
			_signal_blink_on = not _signal_blink_on
			_apply_signal_visuals()
			if player_controlled and audio_synth != null:
				audio_synth.call("play_signal_tick", _signal_blink_on)

	_update_visual_articulation(delta)

func _update_visual_articulation(delta: float) -> void:
	# 1. 4 köşe bağımsız tekerlekler (RVR)
	if _corner_pivots.size() == 4:
		for i in range(4):
			var slot := _corner_pivots[i]
			if slot.is_empty():
				continue
			var st_node := slot["steer_node"] as Node3D
			var sp_node := slot["spin_node"] as Node3D
			var base_y := float(slot["base_y"])
			var is_front := bool(slot["front"])
			st_node.position.y = base_y + suspension_compression[i] * 0.65
			st_node.rotation.y = float(drivetrain.steer_angle) if is_front else 0.0
			sp_node.rotation.x = float(drivetrain.wheel_spin_angle[i])

	# 2. Ön/Arka aks grupları (Crafter)
	for ax in _axle_pivots:
		var sp := ax["spin_node"] as Node3D
		var base_y := float(ax["base_y"])
		var is_front := bool(ax["front"])
		var avg_comp := 0.5 * (suspension_compression[0] + suspension_compression[1]) if is_front else 0.5 * (suspension_compression[2] + suspension_compression[3])
		var avg_spin: float = 0.5 * (float(drivetrain.wheel_spin_angle[0]) + float(drivetrain.wheel_spin_angle[1])) if is_front else 0.5 * (float(drivetrain.wheel_spin_angle[2]) + float(drivetrain.wheel_spin_angle[3]))
		sp.position.y = base_y + avg_comp * 0.65
		sp.rotation.x = avg_spin

	# 3. Direksiyon simidi dönüşü
	if _steering_pivot != null:
		var ratio := float(spec.get("steering_ratio", 2.6))
		var wheel_turn: float = float(drivetrain.steer_angle) * ratio
		_steering_pivot.basis = _steering_base_basis.rotated(_steering_axis_local, wheel_turn)

	# 4. Eşzamanlı GLB kapı/bagaj/sürgülü kapı kanalları
	_step_door_channels(delta)

	# 5. Doğrudan kaput menteşesi (GLB klip yoksa yedek)
	if _hood_pivot != null:
		var target_h := -0.78 if (hatch_open and not _door_channels.has("hatch")) else 0.0
		_hood_angle = lerpf(_hood_angle, target_h, 1.0 - exp(-8.0 * delta))
		_hood_pivot.rotation.x = _hood_angle
