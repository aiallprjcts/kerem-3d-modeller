# GÖREV: Kepsut 3D Simülasyonu — Godot 4.x Motor Entegrasyonu ve Kurulumu

Sen bu projede **Godot Oyun Motoru (Godot 4.x) Baş Geliştiricisisin**.
Çalışma alanın `kerem-3d-modeller` deposudur. Bu depo ana bilgisayarda (Blender ve Antigravity AI) Three.js web prototipi ve 3B model optimizasyonu için geliştirilmektedir. İki bilgisayar GitHub (`aiallprjcts/kerem-3d-modeller`) üzerinden ortak çalışacaktır.

---

## 1. İLK KONTROL (Zorunlu Git LFS Doğrulaması)
Öncelikle 3B modellerin tam indiğinden emin ol:
1. `yeni araçlar/` klasöründeki `.glb` dosyalarını kontrol et (örneğin `skoda_yeti_2010.glb`, `vaz-2101_1970-1980.glb` veya `source/TUSAS_MMU_KAAN_V5_Nete.glb`).
2. Eğer bu dosyalar ~130 byte (LFS pointer) görünüyorsa terminalde şu komutları çalıştırarak asıl modelleri indir:
   ```bash
   git lfs install
   git lfs pull
   ```
3. Dosyaların boyutu Megabyte (10 MB – 70 MB) seviyesine geldiğinde hazırsın.

---

## 2. İŞBİRLİĞİ VE DALLANMA KURALI
* Ana makinenin çalışan kodlarını (`drive.mjs`, `check-drive.mjs`, Three.js testleri) kesinlikle silme ve değiştirme.
* Kendi çalışmalarını repo kökündeki **`godot/`** klasörü altında topla.
* Geliştirme için hemen bir dal oluştur:
  ```bash
  git checkout -b godot-dev
  ```
* Yaptığın değişiklikleri bu dala commit edip GitHub'a pushla:
  ```bash
  git push -u origin godot-dev
  ```

---

## 3. GODOT PROJESİ KURULUMU VE MİMARİ HEDEFLER
Proje kökünde `godot/` klasörünü aç ve Godot 4.x projesini başlat (`project.godot`):

1. **Varlık Bağlantısı (Asset Pipeline):**
   * `yeni araçlar/` ve `source/` içindeki `.glb` modellerini doğrudan Godot 4 sahnesine al.
   * Araçlar: Mitsubishi RVR, Nissan Skyline R34, Skoda Yeti, VAZ-2101, VW Crafter dolmuş, Kodiak kamyon ve TUSAŞ MMU KAAN savaş uçağı.

2. **Araç Fiziği (`VehicleBody3D` / Raycast Suspension):**
   * Kök dizindeki `vehicle-specs.mjs` ve `drivetrain-sim.mjs` dosyalarındaki tork eğrilerini, ağırlık dağılımlarını, vites oranlarını ve süspansiyon parametrelerini Godot'ya uyarla.
   * Direksiyon açısı, gaz/fren tepkileri ve tekerlek sürtünmelerini gerçekçi yap.

3. **MMU KAAN Uçuş Fiziği:**
   * Kök dizindeki `flight-fdm.mjs` dosyasında yer alan aerodinamik modeli (Lift/Drag, AoA, 6-DOF quaternion, art yakıcı/afterburner) Godot'nun `CharacterBody3D` veya `RigidBody3D` nesnesiyle canlandır.

4. **Kamera Sistemi (`Camera3D`):**
   * Aracı takip eden, hıza göre dinamik FOV genişlemesi yapan, yumuşak yaylanmalı (spring-arm lag) takip kamerası ve kabin içi kokpit kamerası kur.

5. **Harita & Zemin:**
   * `kasapzade.osm` ve `source/` altındaki uydu/yol verilerini zemin olarak tanımla.

---

## 4. İLK ADIM
Şimdi Git LFS kontrolünü yap, `godot/` klasörünü oluşturup ilk temel Godot 4 sahnesini (bir test aracı ve zemin ile) kur ve durumu raporla.
