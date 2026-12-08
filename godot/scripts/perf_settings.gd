extends Node
## Pil, ısınma ve performans profilleri ile sahneler arası seçili araç durumu.
## 0 = Pil Tasarrufu (30 FPS, düşük ölçek, gölge kapalı)
## 1 = Dengeli (60 FPS, 1.0x ölçek, yumuşak gölge — varsayılan)
## 2 = Yüksek (VSync/akıcı, 1.0x ölçek, uzun gölge, 2x MSAA)

const SAVE_PATH := "user://kepsut_settings.cfg"

enum Profile { POWER_SAVER = 0, BALANCED = 1, HIGH = 2 }

var quality_profile: int = Profile.BALANCED
var selected_vehicle_id: String = "rvr"

func _ready() -> void:
	load_settings()
	apply_runtime_settings()

func get_profile_name(profile_id: int = quality_profile) -> String:
	match profile_id:
		Profile.POWER_SAVER:
			return "Pil Tasarrufu (30 FPS · Düşük Isınma)"
		Profile.BALANCED:
			return "Dengeli (60 FPS · Önerilen)"
		Profile.HIGH:
			return "Yüksek Kalite (Tam Gölge · 2x MSAA)"
	return "Dengeli"

func set_profile(profile_id: int) -> void:
	quality_profile = clampi(profile_id, Profile.POWER_SAVER, Profile.HIGH)
	apply_runtime_settings()
	save_settings()

func apply_runtime_settings(scene_root: Node = null) -> void:
	var vp := get_viewport()
	if DisplayServer.get_name() != "headless":
		match quality_profile:
			Profile.POWER_SAVER:
				Engine.max_fps = 30
				if vp != null:
					vp.scaling_3d_scale = 0.75
					vp.msaa_3d = Viewport.MSAA_DISABLED
			Profile.BALANCED:
				Engine.max_fps = 60
				if vp != null:
					vp.scaling_3d_scale = 1.0
					vp.msaa_3d = Viewport.MSAA_DISABLED
			Profile.HIGH:
				Engine.max_fps = 60
				if vp != null:
					vp.scaling_3d_scale = 1.0
					vp.msaa_3d = Viewport.MSAA_DISABLED

	if scene_root != null:
		var sun := scene_root.find_child("SunLight", true, false) as DirectionalLight3D
		if sun != null:
			match quality_profile:
				Profile.POWER_SAVER:
					sun.shadow_enabled = false
				Profile.BALANCED:
					sun.shadow_enabled = true
					sun.directional_shadow_max_distance = 65.0
				Profile.HIGH:
					sun.shadow_enabled = true
					sun.directional_shadow_max_distance = 110.0

func save_settings() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("perf", "quality_profile", quality_profile)
	cfg.set_value("game", "selected_vehicle_id", selected_vehicle_id)
	cfg.save(SAVE_PATH)

func load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SAVE_PATH) == OK:
		quality_profile = clampi(int(cfg.get_value("perf", "quality_profile", Profile.BALANCED)), 0, 2)
		selected_vehicle_id = String(cfg.get_value("game", "selected_vehicle_id", "rvr"))
