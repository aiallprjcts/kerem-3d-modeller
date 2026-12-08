extends Control
## Hafif ana ekran akışı: başlangıç aracını ve pil/performans profilini seçtirir.

const ARENA_SCENE := "res://scenes/courtyard_test_arena.tscn"
const VEHICLE_IDS := ["rvr", "crafter", "r34", "kodiak"]
const VEHICLE_LABELS := [
	"Mitsubishi RVR 2026 (1.6 MIVEC · FWD · 5MT)",
	"VW Crafter Kepsut Koop (2.0 TDI · Sürgülü Kapı)",
	"Nissan Skyline GT-R R34 (RB26 Çift Turbo · AWD)",
	"Chevrolet Kodiak C70 (7.2L I6 Dizel · 6500 kg)",
]

@onready var vehicle_select: OptionButton = $CenterContainer/Card/Margin/VBox/VehicleRow/VehicleOption
@onready var perf_select: OptionButton = $CenterContainer/Card/Margin/VBox/PerfRow/PerfOption
@onready var info_label: Label = $CenterContainer/Card/Margin/VBox/InfoLabel
@onready var start_button: Button = $CenterContainer/Card/Margin/VBox/Buttons/StartButton
@onready var quit_button: Button = $CenterContainer/Card/Margin/VBox/Buttons/QuitButton

func _ready() -> void:
	var perf := get_node_or_null("/root/PerfSettings")
	if perf != null:
		perf.call("apply_runtime_settings", null)

	vehicle_select.clear()
	for i in range(VEHICLE_LABELS.size()):
		vehicle_select.add_item(VEHICLE_LABELS[i], i)
	if perf != null:
		var saved_idx := VEHICLE_IDS.find(String(perf.get("selected_vehicle_id")))
		vehicle_select.selected = maxi(0, saved_idx)

	perf_select.clear()
	for pid in range(3):
		var label := String(perf.call("get_profile_name", pid)) if perf != null else str(pid)
		perf_select.add_item(label, pid)
	if perf != null:
		perf_select.selected = int(perf.get("quality_profile"))

	vehicle_select.item_selected.connect(_on_vehicle_selected)
	perf_select.item_selected.connect(_on_perf_selected)
	start_button.pressed.connect(_on_start_pressed)
	quit_button.pressed.connect(_on_quit_pressed)
	_refresh_info()

func _on_vehicle_selected(index: int) -> void:
	var perf := get_node_or_null("/root/PerfSettings")
	if perf != null and index >= 0 and index < VEHICLE_IDS.size():
		perf.set("selected_vehicle_id", VEHICLE_IDS[index])
		perf.call("save_settings")
	_refresh_info()

func _on_perf_selected(index: int) -> void:
	var perf := get_node_or_null("/root/PerfSettings")
	if perf != null:
		perf.call("set_profile", index)
	_refresh_info()

func _refresh_info() -> void:
	var vid: String = String(VEHICLE_IDS[clampi(vehicle_select.selected, 0, VEHICLE_IDS.size() - 1)])
	var desc := ""
	match vid:
		"rvr":
			desc = "Atmosferik benzinli; 3800–5500 d/d arasında canlanır, şehirde hafif ve dengeli."
		"crafter":
			desc = "1500–2250 d/d arası 410 Nm dizel torku; sürgülü yolcu kapısı ve uzun şasi."
		"r34":
			desc = "3000 d/d altı turbo gecikmesi, üst devirde AWD patlama; sağdan direksiyon (RHD)."
		"kodiak":
			desc = "2800 d/d kırmızı çizgi, ağır kamyon ataleti, havalı fren tahliyesi."
	info_label.text = desc

func _on_start_pressed() -> void:
	start_button.disabled = true
	start_button.text = "Yükleniyor..."
	get_tree().change_scene_to_file(ARENA_SCENE)

func _on_quit_pressed() -> void:
	get_tree().quit(0)
