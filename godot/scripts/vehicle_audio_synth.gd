extends Node3D
## Araca özel hafif DSP ses-fizik sentezi ve Usta Arıza Teşhis katmanı (22050 Hz).
## Motor tınısı, turbo ıslığı, korna (N), iki fazlı sinyal rölesi (Z/X/V),
## kapı/sürgülü kapı sesi, havalı fren ve F1-F4 arıza seslerini üretir.

enum FaultMode { NONE = 0, MISFIRE = 1, BELT_SQUEAL = 2, BEARING_HUM = 3 }

const SAMPLE_RATE := 22050.0
const TAU_VAL := PI * 2.0

var vehicle_id := "rvr"
var fault_mode: int = FaultMode.NONE
var inside_cabin := false
var active_audio := true

var _engine_player: AudioStreamPlayer3D = null
var _engine_pb: AudioStreamGeneratorPlayback = null
var _fx_player: AudioStreamPlayer = null
var _fx_pb: AudioStreamGeneratorPlayback = null

# Canlı motor telemetrisi
var _target_rpm := 800.0
var _rpm := 800.0
var _load := 0.0
var _boost := 0.0
var _speed_mps := 0.0
var _slip := 0.0

# Motor DSP durumu
var _phase := 0.0
var _firing_idx := 0
var _burn := 0.0
var _snap := 0.0
var _pipe := 0.0
var _lp_cabin := 0.0
var _turbo_phase := 0.0
var _fault_phase := 0.0
var _seed := 14739
var _delay_buf: PackedFloat32Array = PackedFloat32Array()
var _delay_idx := 0

# Tekil efekt kuyruğu (korna, sinyal rölesi, kapı, havalı fren)
var _fx_queue: Array[Dictionary] = []

func _ready() -> void:
	_delay_buf.resize(512)
	_delay_buf.fill(0.0)

	if DisplayServer.get_name() == "headless":
		return

	var gen := AudioStreamGenerator.new()
	gen.mix_rate = SAMPLE_RATE
	gen.buffer_length = 0.08

	_engine_player = AudioStreamPlayer3D.new()
	_engine_player.name = "EngineAudio3D"
	_engine_player.stream = gen
	_engine_player.unit_size = 6.0
	_engine_player.max_distance = 55.0
	_engine_player.volume_db = -6.0
	add_child(_engine_player)
	_engine_player.play()
	_engine_pb = _engine_player.get_stream_playback() as AudioStreamGeneratorPlayback

	var fx_gen := AudioStreamGenerator.new()
	fx_gen.mix_rate = SAMPLE_RATE
	fx_gen.buffer_length = 0.08
	_fx_player = AudioStreamPlayer.new()
	_fx_player.name = "VehicleFxAudio"
	_fx_player.stream = fx_gen
	_fx_player.volume_db = -4.0
	add_child(_fx_player)
	_fx_player.play()
	_fx_pb = _fx_player.get_stream_playback() as AudioStreamGeneratorPlayback

func set_vehicle(vid: String) -> void:
	vehicle_id = vid.strip_edges().to_lower()
	_firing_idx = 0
	_burn = 0.0
	_snap = 0.0
	_pipe = 0.0

func set_fault(mode: int) -> String:
	fault_mode = clampi(mode, FaultMode.NONE, FaultMode.BEARING_HUM)
	match fault_mode:
		FaultMode.NONE:
			return "Sağlıklı Motor"
		FaultMode.MISFIRE:
			return "Arıza: Kirli Buji / Tekleme (Sesi ve titremeyi dinle)"
		FaultMode.BELT_SQUEAL:
			return "Arıza: Gevşek Kayış Ciyaklaması"
		FaultMode.BEARING_HUM:
			return "Arıza: Tekerlek Bilyası Uğultusu"
	return "Sağlıklı"

func update_telemetry(rpm_val: float, load_val: float, boost_val: float, speed_val: float, slip_val: float, is_inside: bool) -> void:
	_target_rpm = clampf(rpm_val, 500.0, 9500.0)
	_load = clampf(load_val, 0.0, 1.0)
	_boost = clampf(boost_val, 0.0, 2.0)
	_speed_mps = absf(speed_val)
	_slip = absf(slip_val)
	inside_cabin = is_inside

func play_horn() -> void:
	var f1 := 410.0
	var f2 := 515.0
	var dur := 0.28
	var air := 0.0
	match vehicle_id:
		"r34":
			f1 = 440.0; f2 = 554.0; dur = 0.24
		"crafter":
			f1 = 392.0; f2 = 494.0; dur = 0.32
		"kodiak":
			f1 = 185.0; f2 = 233.0; dur = 0.50; air = 0.22
	_fx_queue.append({"kind": "horn", "f1": f1, "f2": f2, "dur": dur, "t": 0.0, "air": air, "gain": 0.26 if not inside_cabin else 0.14})

func play_signal_tick(on_phase: bool) -> void:
	var hz := 790.0 if on_phase else 660.0
	match vehicle_id:
		"kodiak":
			hz = 520.0 if on_phase else 410.0
		"crafter":
			hz = 680.0 if on_phase else 560.0
		"r34":
			hz = 840.0 if on_phase else 690.0
	_fx_queue.append({"kind": "tone", "f1": hz, "dur": 0.035, "t": 0.0, "gain": 0.16 if inside_cabin else 0.08})

func play_door_sound(opening: bool, sliding: bool = false) -> void:
	var hz := 310.0 if opening else 135.0
	var dur := 0.12 if opening else 0.17
	if sliding:
		hz = 520.0 if opening else 160.0
		dur = 0.24
	elif vehicle_id == "kodiak":
		hz = 240.0 if opening else 105.0
		dur = 0.20
	_fx_queue.append({"kind": "noise", "f1": hz, "dur": dur, "t": 0.0, "gain": 0.28})

func play_air_brake() -> void:
	if vehicle_id == "kodiak":
		_fx_queue.append({"kind": "noise", "f1": 2400.0, "dur": 0.36, "t": 0.0, "gain": 0.24 if not inside_cabin else 0.13})

func _rand_signed() -> float:
	_seed = (_seed * 1664525 + 1013904223) & 0x7FFFFFFF
	return (float(_seed) / 1073741824.0) - 1.0

func _process(_delta: float) -> void:
	if not active_audio or DisplayServer.get_name() == "headless":
		return
	if _engine_pb != null:
		_fill_engine_buffer()
	if _fx_pb != null:
		_fill_fx_buffer()

func _fill_engine_buffer() -> void:
	var frames := _engine_pb.get_frames_available()
	if frames <= 0:
		return
	var is_six := (vehicle_id == "r34" or vehicle_id == "kodiak")
	var is_diesel := (vehicle_id == "crafter" or vehicle_id == "kodiak")
	var cyl_count := 6.0 if is_six else 4.0
	var delay_samples := 190 if vehicle_id == "kodiak" else (165 if is_diesel else (105 if is_six else 130))
	var cab_alpha := 0.22 if inside_cabin else 0.88

	for _i in range(frames):
		_rpm = lerpf(_rpm, _target_rpm, 0.004)
		var n := _rand_signed()
		_phase += (_rpm * cyl_count) / (120.0 * SAMPLE_RATE)
		if _phase >= 1.0:
			_phase -= 1.0
			_firing_idx = (_firing_idx + 1) % int(cyl_count)
			var misfire_drop := 0.12 if (fault_mode == FaultMode.MISFIRE and _firing_idx == 1) else 1.0
			var mivec := (1.0 + 0.18 * clampf((_rpm - 3800.0) / 2400.0, 0.0, 1.0)) if vehicle_id == "rvr" else 1.0
			var pulse := (0.26 + 0.84 * _load) * misfire_drop * mivec * (1.0 + 0.06 * n)
			_burn += pulse
			_snap += pulse

		_burn *= 0.988
		_snap *= 0.925
		var impulse := _burn - _snap
		var past_idx := (_delay_idx + _delay_buf.size() - delay_samples) % _delay_buf.size()
		_pipe += (_delay_buf[past_idx] - _pipe) * 0.35
		_delay_buf[_delay_idx] = impulse + 0.66 * _pipe
		_delay_idx = (_delay_idx + 1) % _delay_buf.size()

		var s := 0.65 * (impulse + 0.58 * _pipe)
		if is_diesel:
			s += _snap * (0.32 * n)
		if is_diesel or vehicle_id == "r34":
			_turbo_phase = fmod(_turbo_phase + (1100.0 + 1800.0 * _boost) / SAMPLE_RATE, 1.0)
			s += 0.05 * _boost * sin(TAU_VAL * _turbo_phase)

		if fault_mode == FaultMode.BELT_SQUEAL:
			_fault_phase = fmod(_fault_phase + (1720.0 + _rpm * 0.12) / SAMPLE_RATE, 1.0)
			s += 0.07 * sin(TAU_VAL * _fault_phase)
		elif fault_mode == FaultMode.BEARING_HUM and _speed_mps > 0.5:
			_fault_phase = fmod(_fault_phase + (65.0 + 9.0 * _speed_mps) / SAMPLE_RATE, 1.0)
			s += 0.09 * sin(TAU_VAL * _fault_phase) * clampf(_speed_mps / 10.0, 0.0, 1.0)

		s += n * clampf(_slip - 0.08, 0.0, 0.4) * 0.35
		_lp_cabin += (s - _lp_cabin) * cab_alpha
		var out_val := tanh(_lp_cabin * 0.55)
		_engine_pb.push_frame(Vector2(out_val, out_val))

func _fill_fx_buffer() -> void:
	var frames := _fx_pb.get_frames_available()
	if frames <= 0:
		return
	var dt_s := 1.0 / SAMPLE_RATE
	for _i in range(frames):
		var mix := 0.0
		for j in range(_fx_queue.size() - 1, -1, -1):
			var fx: Dictionary = _fx_queue[j]
			var t := float(fx["t"])
			var dur := float(fx["dur"])
			if t >= dur:
				_fx_queue.remove_at(j)
				continue
			var env := minf(t / 0.012, 1.0) * clampf((dur - t) / 0.03, 0.0, 1.0)
			var gain := float(fx["gain"])
			var kind := String(fx["kind"])
			if kind == "horn":
				var f1 := float(fx["f1"])
				var f2 := float(fx["f2"])
				var wave := sin(TAU_VAL * f1 * t) + 0.5 * sin(TAU_VAL * f1 * 2.0 * t) + sin(TAU_VAL * f2 * t)
				mix += (wave * 0.35 + _rand_signed() * float(fx["air"])) * env * gain
			elif kind == "tone":
				mix += sin(TAU_VAL * float(fx["f1"]) * t) * env * gain
			else:
				mix += _rand_signed() * env * gain
			fx["t"] = t + dt_s
		var out_s := tanh(mix)
		_fx_pb.push_frame(Vector2(out_s, out_s))
