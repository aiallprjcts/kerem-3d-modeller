class_name DrivetrainSim
extends RefCounted
## Kök dizindeki drivetrain-sim.mjs modülünün birebir fiziksel aktarma ve Pacejka lastik çözücüsü.
## Motor tork eğrisi, turbo basıncı, debriyaj kavraması, 5/6 ileri vites kesmesi, ABS ve
## yarı-örtük (semi-implicit) tekerlek açısal hız integrasyonunu Jolt 3B tekerlek temaslarıyla çözer.

const GRAVITY := 9.81
const RPM_PER_RAD := 30.0 / PI

var mass_kg := 1290.0
var wheel_radius := 0.348
var idle_rpm := 750.0
var redline_rpm := 6500.0
var gear_ratios: Array = [3.583, 1.947, 1.343, 1.024, 0.820]
var reverse_ratio := 3.363
var final_drive := 4.235
var torque_curve: Array = []
var turbo_boost_bar := 0.0
var tire_grip := 1.0
var shares: Array[float] = [0.5, 0.5, 0.0, 0.0]

# Canlı telemetri durumu
var rpm := 750.0
var gear := 1
var manual_mode := false
var throttle_load := 0.0
var boost_bar := 0.0
var steer_angle := 0.0
var max_steer_rad := 0.54
var wheel_omega: Array[float] = [0.0, 0.0, 0.0, 0.0]
var wheel_spin_angle: Array[float] = [0.0, 0.0, 0.0, 0.0]
var slip_ratio_peak := 0.0
var slip_angle_rad := 0.0
var abs_active := false
var brake_lights := false
var reverse_lights := false

var _engine_omega := 750.0 / RPM_PER_RAD
var _shift_cut := 0.0
var _shift_cooldown := 0.0
var _prev_up := false
var _prev_down := false
var _shift_up_factor := 0.74
var _shift_up_gas := 0.18
var _shift_cut_dur := 0.14
var _shift_cd_dur := 0.45

func configure(spec: Dictionary) -> void:
	mass_kg = float(spec.get("mass_kg", 1290.0))
	wheel_radius = float(spec.get("wheel_radius", 0.348))
	idle_rpm = float(spec.get("idle_rpm", 750.0))
	redline_rpm = float(spec.get("redline_rpm", 6500.0))
	gear_ratios = spec.get("gear_ratios", [3.583, 1.947, 1.343, 1.024, 0.820]).duplicate()
	reverse_ratio = float(spec.get("reverse_ratio", 3.363))
	final_drive = float(spec.get("final_drive", 4.235))
	torque_curve = spec.get("torque_curve", [[750.0, 108.0], [4000.0, 154.0], [6500.0, 108.0]]).duplicate()
	turbo_boost_bar = float(spec.get("turbo_boost_bar", 0.0))
	tire_grip = float(spec.get("tire_grip", 1.0))
	var vid := String(spec.get("id", "rvr")).to_lower()
	match vid:
		"kodiak":
			_shift_up_factor = 0.62; _shift_up_gas = 0.16; _shift_cut_dur = 0.24; _shift_cd_dur = 0.60
		"crafter":
			_shift_up_factor = 0.64; _shift_up_gas = 0.18; _shift_cut_dur = 0.18; _shift_cd_dur = 0.50
		"r34":
			_shift_up_factor = 0.78; _shift_up_gas = 0.16; _shift_cut_dur = 0.11; _shift_cd_dur = 0.36
		_:
			_shift_up_factor = 0.74; _shift_up_gas = 0.18; _shift_cut_dur = 0.14; _shift_cd_dur = 0.45

	var drive := String(spec.get("drive_type", "FWD")).to_upper()
	var front_share := 0.0 if drive == "RWD" else (1.0 if drive == "FWD" else 0.5)
	shares = [front_share * 0.5, front_share * 0.5, (1.0 - front_share) * 0.5, (1.0 - front_share) * 0.5]
	reset_state()

func reset_state() -> void:
	rpm = idle_rpm
	_engine_omega = idle_rpm / RPM_PER_RAD
	gear = 1
	boost_bar = 0.0
	steer_angle = 0.0
	_shift_cut = 0.0
	_shift_cooldown = 0.0
	wheel_omega = [0.0, 0.0, 0.0, 0.0]
	wheel_spin_angle = [0.0, 0.0, 0.0, 0.0]
	slip_ratio_peak = 0.0
	abs_active = false

func shift_to(next_gear: int) -> void:
	if next_gear == gear or next_gear < 1 or next_gear > gear_ratios.size() or _shift_cut > 0.0:
		return
	gear = next_gear
	_shift_cut = _shift_cut_dur
	_shift_cooldown = _shift_cd_dur

func _torque_at(query_rpm: float) -> float:
	if torque_curve.is_empty():
		return 150.0
	for i in range(1, torque_curve.size()):
		var r1 := float(torque_curve[i][0])
		var t1 := float(torque_curve[i][1])
		var r0 := float(torque_curve[i - 1][0])
		var t0 := float(torque_curve[i - 1][1])
		if query_rpm <= r1:
			var alpha := clampf((query_rpm - r0) / maxf(1.0, r1 - r0), 0.0, 1.0)
			return lerpf(t0, t1, alpha)
	return float(torque_curve[torque_curve.size() - 1][1])

static func _magic_formula(slip: float, b: float, c: float, e: float) -> float:
	var x := b * slip
	return sin(c * atan(x - e * (x - atan(x))))

## Tek bir fizik adımında aktarma organlarını günceller ve 4 tekerleğin yerel (sağ/sol, ileri)
## kuvvet vektörlerini hesaplar.
## wheel_contacts: [{grounded: bool, normal_load: float, local_vel: Vector3, surface_mu: float}, ...]
## Dönüş: Array[Vector2] -> her tekerlek için Vector2(lateral_left_force, longitudinal_forward_force)
func step_drivetrain(
	dt: float,
	inputs: Dictionary,
	forward_speed: float,
	wheel_contacts: Array
) -> Array[Vector2]:
	var h := clampf(dt, 0.0005, 0.05)
	var gas := clampf(float(inputs.get("throttle", 0.0)), 0.0, 1.0)
	var brake := clampf(float(inputs.get("brake", 0.0)), 0.0, 1.0)
	var handbrake := clampf(float(inputs.get("handbrake", 0.0)), 0.0, 1.0)
	var steer_in := clampf(float(inputs.get("steer", 0.0)), -1.0, 1.0)
	var want_reverse := bool(inputs.get("reverse", false))
	var shift_up := bool(inputs.get("shift_up", false))
	var shift_down := bool(inputs.get("shift_down", false))

	if shift_up and not _prev_up:
		if gear == -1 and absf(forward_speed) < 1.2:
			gear = 1
		else:
			shift_to(gear + 1)
	if shift_down and not _prev_down:
		if gear == 1 and absf(forward_speed) < 1.2 and want_reverse:
			gear = -1
		else:
			shift_to(gear - 1)
	_prev_up = shift_up
	_prev_down = shift_down

	# Otomatik geri vites / 1. vites geçişi (S tuşuna dururken basıldığında)
	if not manual_mode and absf(forward_speed) < 0.65:
		if want_reverse and gear > 0:
			gear = -1
		elif not want_reverse and gear < 0 and gas > 0.05:
			gear = 1

	# Otomatik şanzıman vites büyütme/küçültme mantığı (patinajda erken vites atmayı önler)
	if not manual_mode and _shift_cooldown <= 0.0 and gear > 0:
		var cur_total_ratio := float(gear_ratios[gear - 1]) * final_drive
		var road_equiv_rpm := (maxf(0.0, forward_speed) / maxf(0.15, wheel_radius)) * cur_total_ratio * RPM_PER_RAD
		if rpm > redline_rpm * (_shift_up_factor + _shift_up_gas * gas) and road_equiv_rpm > redline_rpm * 0.62:
			shift_to(gear + 1)
		elif gear > 1 and road_equiv_rpm < redline_rpm * 0.30:
			var prev_ratio := float(gear_ratios[gear - 2])
			var cur_ratio := float(gear_ratios[gear - 1])
			if road_equiv_rpm * (prev_ratio / maxf(0.1, cur_ratio)) < redline_rpm * 0.82:
				shift_to(gear - 1)

	var active_gear_ratio := -reverse_ratio if gear < 0 else float(gear_ratios[gear - 1])
	var total_ratio := active_gear_ratio * final_drive

	var driven_wheel_omega := 0.0
	for i in range(4):
		driven_wheel_omega += wheel_omega[i] * shares[i]

	var target_omega := maxf(idle_rpm / RPM_PER_RAD, driven_wheel_omega * total_ratio)
	var boost_target := turbo_boost_bar * gas * clampf((rpm - idle_rpm) / maxf(200.0, redline_rpm * 0.43), 0.0, 1.0)
	var tau := 0.48 if boost_target > boost_bar else 0.12
	boost_bar += (boost_target - boost_bar) * (1.0 - exp(-h / tau))

	var peak_torque := _torque_at(rpm)
	var rev_limiter := 1.0 if rpm < redline_rpm else 0.0
	var engine_torque := peak_torque * gas * (1.0 + 0.65 * boost_bar) * rev_limiter

	var clutch_bite := clampf((_engine_omega * RPM_PER_RAD - idle_rpm + 80.0) / 450.0, 0.0, 1.0)
	var clutch_torque := 0.0
	if _shift_cut <= 0.0:
		clutch_torque = clampf((_engine_omega - driven_wheel_omega * total_ratio) * 9.0, -peak_torque * 0.8, peak_torque * 2.2) * clutch_bite

	var engine_drag := (_engine_omega - idle_rpm / RPM_PER_RAD) * 0.085
	var shift_sync := (target_omega - _engine_omega) * 22.0 if _shift_cut > 0.0 else 0.0
	_engine_omega += h * ((engine_torque - engine_drag - clutch_torque) / 0.28 + shift_sync)
	_engine_omega = clampf(_engine_omega, idle_rpm / RPM_PER_RAD, redline_rpm * 1.025 / RPM_PER_RAD)
	rpm = _engine_omega * RPM_PER_RAD
	throttle_load = 0.0 if _shift_cut > 0.0 else gas
	_shift_cut = maxf(0.0, _shift_cut - h)
	_shift_cooldown -= h

	# Hıza duyarlı direksiyon açısı (yüksek hızda aşırı kırılmayı yumuşatır)
	var speed_factor := clampf(absf(forward_speed) / 38.0, 0.0, 1.0)
	var limit_rad := lerpf(max_steer_rad, max_steer_rad * 0.42, speed_factor)
	steer_angle += (steer_in * limit_rad - steer_angle) * (1.0 - exp(-9.5 * h))

	abs_active = false
	slip_ratio_peak = 0.0
	var tire_forces: Array[Vector2] = []
	var wheel_inertia := maxf(1.0, mass_kg * 0.0012)

	for i in range(4):
		var c_info: Dictionary = wheel_contacts[i]
		var grounded := bool(c_info.get("grounded", false))
		var normal_load := maxf(0.0, float(c_info.get("normal_load", 0.0)))
		var local_v: Vector3 = c_info.get("local_vel", Vector3.ZERO)
		var mu := float(c_info.get("surface_mu", 1.0)) * tire_grip

		var w_steer := steer_angle if i < 2 else 0.0
		var cs := cos(w_steer)
		var sn := sin(w_steer)
		# Araç yerel eksenleri: +X Sol, +Z İleri.
		# Tekerlek +w_steer kadar Y etrafında döndüğünde ileri yönü: (+sin, 0, +cos), sol yönü: (+cos, 0, -sin)
		var v_long := local_v.x * sn + local_v.z * cs
		var v_lat := local_v.x * cs - local_v.z * sn

		var abs_engaged := false
		if grounded and brake > 0.1 and absf(v_long) > 3.0:
			var pre_slip := (wheel_omega[i] * wheel_radius - v_long) / maxf(2.0, absf(v_long))
			if pre_slip * signf(v_long) < -0.17:
				abs_engaged = true
				abs_active = true

		var brake_share := 0.36 if i < 2 else 0.24
		var eff_brake := 0.035 if abs_engaged else brake
		var hb := handbrake * 0.85 if i >= 2 else 0.0
		var brake_torque := mass_kg * wheel_radius * GRAVITY * (eff_brake * brake_share + hb)
		var drive_torque := clutch_torque * total_ratio * 0.93 * shares[i]
		var w_free := wheel_omega[i] + h * drive_torque / wheel_inertia

		if not grounded or normal_load <= 1.0:
			var w_braked := signf(w_free) * maxf(0.0, absf(w_free) - h * brake_torque / wheel_inertia)
			wheel_omega[i] = w_braked
			wheel_spin_angle[i] += h * wheel_omega[i]
			tire_forces.append(Vector2.ZERO)
			continue

		var denom := maxf(2.0, absf(v_long))
		var grip := mu * normal_load
		var alpha := atan2(v_lat, denom)
		var f_lat_wheel := -grip * _magic_formula(alpha, 6.0, 1.35, 0.25)

		var low_unbraked := w_free - h * grip * wheel_radius / wheel_inertia
		var high_unbraked := w_free + h * grip * wheel_radius / wheel_inertia
		var low := signf(low_unbraked) * maxf(0.0, absf(low_unbraked) - h * brake_torque / wheel_inertia)
		var high := signf(high_unbraked) * maxf(0.0, absf(high_unbraked) - h * brake_torque / wheel_inertia)

		for _iter in range(12):
			var w_mid := 0.5 * (low + high)
			var k_mid := (w_mid * wheel_radius - v_long) / denom
			var f_raw := grip * _magic_formula(k_mid, 10.0, 1.62, 0.45)
			var comb_scale := 1.0 / maxf(1.0, Vector2(f_raw, f_lat_wheel).length() / maxf(0.001, grip))
			var f_long_try := f_raw * comb_scale
			var w_react := w_free - h * f_long_try * wheel_radius / wheel_inertia
			var w_cand := signf(w_react) * maxf(0.0, absf(w_react) - h * brake_torque / wheel_inertia)
			if w_mid > w_cand:
				high = w_mid
			else:
				low = w_mid

		if absf(w_free) + absf(v_long) < 1e-6:
			wheel_omega[i] = 0.0
		else:
			wheel_omega[i] = 0.5 * (low + high)

		var k_final := (wheel_omega[i] * wheel_radius - v_long) / denom
		var raw_long := grip * _magic_formula(k_final, 10.0, 1.62, 0.45)
		var f_scale := 1.0 / maxf(1.0, Vector2(raw_long, f_lat_wheel).length() / maxf(0.001, grip))
		var fl := raw_long * f_scale
		var ft := f_lat_wheel * f_scale

		# Tekerlek ekseninden araç gövde eksenine (+X Sol, +Z İleri) dönüşüm:
		var force_left := fl * sn + ft * cs
		var force_fwd := fl * cs - ft * sn
		tire_forces.append(Vector2(force_left, force_fwd))

		if absf(k_final) > absf(slip_ratio_peak):
			slip_ratio_peak = k_final
		wheel_spin_angle[i] += h * wheel_omega[i]

	brake_lights = brake > 0.04 or handbrake > 0.1
	reverse_lights = gear < 0
	return tire_forces
