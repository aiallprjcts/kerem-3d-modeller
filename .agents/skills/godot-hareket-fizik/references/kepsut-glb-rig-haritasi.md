# Kepsut 3D Modelleri — Gerçek `.glb` Düğüm, Ölçek ve Hareket Hazırlık Haritası

Bu tablo, depodaki 10 `.glb` dosyasının ikili glTF başlıkları ve `vehicle-catalog.mjs` / `vehicle-specs.mjs` verileri taranarak üretilmiştir. Godot'da sahne kurarken düğüm adları tahmin edilmez, bu harita esas alınır.

---

## 1. Özet Hazırlık Matrisi

| Dosya | Boyut | Düğüm / Mesh | Yerleşik GLB Animasyonu | Ölçek & Yön Düzeltmesi | Godot Hareket Durumu |
|---|---:|---:|---|---|---|
| `source/Mitsubishi_RVR_2026_ES_FWD.glb` | 29.07 MB | 564 / 550 | **7 adet** (`DoorOpen`, `DoorClose`, `BootOpen`, `BootClose` vb.) | Ölçek `1.0` | **TAM HAZIR** (Kapı, bagaj, direksiyon, tekerlek ayrı) |
| `yeni araçlar/volkswagen-crafter/source/crafter_custom.glb` | 38.41 MB | 190 / 176 | **7 adet** (`Sliding side door`, ön/arka kapılar, `Open all doors`) | Ölçek `1.0` | **TAM HAZIR** (Sürgülü kapı dahil tüm kapılar, direksiyon, tekerlekler ayrı) |
| `yeni araçlar/chevrolet-kodiak-c70/source/Chevrolet_Kodiak_C70_HQ.glb` | 39.05 MB | 27 / 27 | Yok | `yaw: +90°` (`PI/2`) | **ŞASİ & KABİN HAZIR** (`truck_Cabin`/`hp_cab` ve 4 lastik+jant ayrı; arka kasa modeli yok) |
| `yeni araçlar/nissan-r34-brians-fast-furious-wwwvecarzcom (1)/source/brians_r34_from_2_fast_2_furious.glb` | 15.50 MB | 3566 / 766 | Yok | `scale: 12.2` (RHD sağdan direksiyon) | **SÜRÜŞE HAZIR** (`3DWheel Front/Rear L/R` grupları ayrı; çok parçalı gövde statik grupta tutulmalı) |
| `yeni araçlar/source/TUSAS_MMU_KAAN_V5_Nete.glb` | 66.77 MB | 39 / 39 | Yok | `scale: 0.82`, `yaw: +90°` (`-X` burun → `+Z`) | **GÖVDE 6-DOF UÇUŞA HAZIR** (`ROKET_*` / `Cylinder002` gizlenmeli; 39 parça `Circle.*` / `Plane.*` isimli) |
| `yeni araçlar/skoda_yeti_2010.glb` | 43.06 MB | 120 / 118 | Yok | `scale: 0.01`, `rotX: -90°` | **KISMİ HAZIR** (`Object_111..117` tekerlek parçaları ayrı; kapılar gövdeyle birleşik, `interior` materyali koyulaştırılmalı) |
| `yeni araçlar/vaz-2101_1970-1980.glb` | 12.77 MB | 104 / 63 | Yok | Ölçek `1.0` (`Number_27` gizle) | **KAPI/KAPUT HAZIR, TEKERLEK BİRLEŞİK** (`Hood_19`, `Trunk_31`, `Door_*` ayrı; fakat 4 tekerlek `Wheel.001_34` içinde tek mesh!) |
| `yeni araçlar/just_a_truck.glb` | 27.19 MB | 20 / 9 | Yok | Ölçek `1.0` | **AKS GRUPLARI MEVCUT** (`Tire001_0`, `Tire_1`, `Tire002_2`) |
| `yeni araçlar/abandoned_car_-_bmw_e30_sedan.glb` | 47.87 MB | 4 / 2 | Yok | `scale: 0.001`, `yaw: +90°` | **BİRLEŞİK KABUK** (`Object_2`, `Object_3` — tekerlek ve kapılar gövdeyle tek parça) |
| `source/Park-Sokak.glb` | 0.33 MB | 204 / 204 | Yok | Ölçek `1.0` | **STATİK ÇEVRE SAHNESİ** (`StaticBody3D` çarpışma ve zemin sürtünme bölgeleri için hazır) |

---

## 2. Modele Özel Kritik Hareket ve Fizik Notları

1. **Mitsubishi RVR (`rvr`):**
   - Yerleşik GLB animasyonları Godot `AnimationPlayer` içinde doğrudan gelir; `AnimationTree` ile kapı/bagaj açma-kapama ve sürücü biniş (`boarding`) sekansına bağlanabilir.
   - Direksiyon düğümü: `^Rull_Hands` (`z` ekseni, oran `2.6`). Bagaj düğümü: `Trunk_door`.
   - Fabrika verisi (`vehicle-specs.mjs`): `1290 kg`, FWD, 5 ileri manuel, `154 Nm @ 4000 rpm`, aks mesafesi `2.67 m`, ağırlık merkezi yüksekliği `0.64 m`.

2. **VW Crafter Kepsut Koop (`crafter`):**
   - `Sliding side door` animasyonu minibüs duraklarında yolcu indirme-bindirme mekaniği için doğrudan `AnimationPlayer` üzerinden tetiklenebilir.
   - Menteşeli kapı aksiyon düğümleri: `frontLeftDoorAction`, `frontRightDoorAction`, `backLeftDoorAction`, `backRightDoorAction`.
   - Direksiyon: `^i_SteeringWheel`. Tekerlekler: `^wheel_front_(tyre|rim|plastic)|^wheel_[12]_back$`.

3. **Chevrolet Kodiak C70 (`kodiak`):**
   - `truck_Cabin` / `hp_cab` düğümleri ayrı olduğu için şasi ile kabin arasına `Generic6DOFJoint3D` yay-sönümleme eklenerek gerçek kamyon kabin salınımı verilebilir.
   - Tekerlek düğümleri (`tire_front`, `tire_front.001`, `tire_back.002`, `tire_back.003` + eşleşen `rim_*`) ayrıdır.
   - **Sıfır Üretim Uyarısı:** Three.js prototipinde kodla üretilen ahşap/metal arka kasa (`BoxGeometry`) Godot'da kodla üretilmez. Kamyon şasi olarak kullanılır veya kasa Blender'da modellenip dışa aktarılır.

4. **TUSAŞ MMU KAAN (`kaan`):**
   - İçe aktarımda hatalı sınır kutusu oluşturan `ROKET_GOVDE`, `ROKET_CAM`, `ROKET_ALEV` materyalli parçalar ve `Cylinder002` görünmez/devre dışı bırakılmalıdır.
   - `flight-fdm.mjs` verisi: `21.000 kg` kütle, `62 m²` kanat alanı, `152 kN` kuru itki + `110 kN` art yakıcı, 6-DOF quaternion gövde oranları ve Fly-By-Wire AoA sınırlayıcısı (`16°` yerde/düşük hızda, `23°` uçuşta).
   - İniş takımı kapakları, dikmeler ve kanatçıklar `Circle.001..024` / `Plane.002..010` düğümlerindedir; bağımsız mekanik eklem verilmeden önce ya Godot sahnesinde hangi düğümün hangi kanatçık/dikme olduğu etiketlenmeli ya da Blender'da anlamlı isimlendirilmelidir.

---

## 3. Blender Hazırlık / Parça Ayırma İhtiyaç Listesi

Godot'da uydurma geometri yazmak yasak olduğundan, aşağıdaki hareketler istendiğinde işlem **yalnızca Blender'da** yapılacaktır:

1. **`vaz-2101_1970-1980.glb`:** `Wheel.001_34` tek mesh'inin `wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr` olarak 4 ayrı düğüme ve kendi aks merkezlerine (Origin to Geometry) ayrılması.
2. **`abandoned_car_-_bmw_e30_sedan.glb`:** Trafikte sürüş aracı olacaksa 4 tekerleğin `Object_2`/`Object_3` kabuğundan ayrılması (ayrılana kadar yalnızca park/dekor fiziği alabilir).
3. **`Chevrolet_Kodiak_C70_HQ.glb`:** Arka şasi üstüne açık kargo kasası isteniyorsa Blender'da modellenip eklenmesi.
4. **`TUSAS_MMU_KAAN_V5_Nete.glb`:** İniş takımları ve kontrol yüzeylerinin (`elevon`, `rudder`, `flap`, `gear_nose`, `gear_left`, `gear_right`) Blender'da doğru menteşe eksenleriyle (local origin/axis) isimlendirilmesi.
