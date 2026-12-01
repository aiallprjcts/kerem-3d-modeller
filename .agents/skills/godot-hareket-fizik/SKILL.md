---
name: godot-hareket-fizik
description: Use when the user mentions Godot (or speech-to-text variants like gold, godos, gods, godaddy), GDScript, .tscn, project.godot, Jolt physics, or asks to work on movement, physics, suspension, aerodynamics, rigging, IK, joints, animations, or collisions for existing Blender 3D models.
---

# Godot 3B Hareket, Kinematik ve Fizik Disiplini (Godot 4.7.2 + Jolt)

## Genel İlke

Bu projede **Godot (v4.7.2-stable, Jolt Physics varsayılan)** bir modelleme veya görsel üretim aracı **değildir**. Godot'nun tek görevi; **Blender ile üretilmiş hazır 3B modellere (`.glb`, `.blend`) fiziksel gerçeklik, hareket kabiliyeti, eklem/iskelet kontrolü ve oyun içi mekanik derinlik kazandırmaktır.**

Her görevde şu iki referans dosyayı birlikte oku:
- [godot-3d-hareket-katalogu.md](./references/godot-3d-hareket-katalogu.md) — Godot'nun En İyi / Ortalama / Sınırlı yaptığı tüm hareket kabiliyetleri.
- [kepsut-glb-rig-haritasi.md](./references/kepsut-glb-rig-haritasi.md) — Depodaki 10 `.glb` dosyasının gerçek ikili tarama sonuçları (hazır animasyonlar, düğüm adları, ölçek/yön ve Blender ayırma ihtiyaçları).

---

## Kırmızı Çizgiler (İhlal Edilemez)

1. **Sıfır Model ve Görsel Üretim:**
   - `CSGBox3D`, `CSGCylinder3D`, `BoxMesh`, `CapsuleMesh` (görünür mesh olarak), `SurfaceTool`, `ArrayMesh` ile araç, kamyon kasası, bina, aksesuar, tekerlek veya çevre nesnesi **üretme**.
   - Görsel tasarım, UV, materyal/doku çizimi veya 3B modelleme **yapma**. (Çarpışma için görünmez `CollisionShape3D` kapsül/kutu/dışbükey kabuk tanımlamak fizik kurulumudur ve serbesttir.)
   - Bir `.glb` modelinde dönmesi/açılması gereken parça gövdeyle tek mesh olarak birleşikse (bkz. [kepsut-glb-rig-haritasi.md](./references/kepsut-glb-rig-haritasi.md): `vaz-2101` tekerlekleri veya `bmw-e30`), Godot'da yamalı mesh üretme; **Blender hazırlık ihtiyacı** olarak bildir.

2. **Mevcut Oyun Matematiğini Koru ve Geliştir:**
   - Kök dizindeki çalışan Three.js dosyalarını bozma; içlerindeki mühendislik verilerini doğrudan Godot fizik motoruna taşı ve geliştir:
     - Araç fabrika tork eğrileri, vites oranları, ağırlık merkezi, koltuk/kamera noktaları: `vehicle-specs.mjs`, `drivetrain-sim.mjs`, `vehicle-catalog.mjs`
     - TUSAŞ MMU KAAN 6-DOF uçuş dinamiği, AoA, Mach, art yakıcı ve FBW limitleri: `flight-fdm.mjs`
     - İnsan eklem oranları, araca binme/iniş (`boarding`) ve direksiyon tutuşu: `human-rig.mjs`

3. **Ortak GitHub (İki Bilgisayar: Baba & Oğul) Çalışma Düzeni:**
   - Depo: `aiallprjcts/kerem-3d-modeller`. Her iki bilgisayarda da **Godot 4.7.2-stable** kuruludur ve her iki taraf da aynı "üretimsiz, salt fizik ve hareket" kuralına tabidir.
   - **Git LFS Kontrolü:** `.glb` ve `.blend` dosyaları ~130 byte görünüyorsa `git lfs pull` çalıştır.
   - **Sahne Çakışmasını Önleme:** Kaynak `.glb` / `.blend` dosyalarının üzerine asla yazma. Her aracı/uçağı/karakteri `godot/` altında ayrı bir **Inherited Scene (`.tscn`)** ve ayrı `.gd` betiği olarak tut; iki bilgisayar aynı anda aynı `.tscn` dosyasını düzenlemesin.

4. **Varsayma, Sor — Onaysız Koda Başlama:**
   - Fizik yaklaşımı, sahne kapsamı veya kabul kriterinde belirsizlik varsa **varsayım yapma, kullanıcıya sor**.
   - Kullanıcı onaylamadan ve `KALITE.md` görev etiketi sunulmadan hiçbir `.gd` / `.tscn` / `project.godot` yazımına başlama.

---

## "Godot" Duyulduğunda Çalışacak Kontrol Listesi

1. **İsteği Sınıflandır:** İstenen iş [godot-3d-hareket-katalogu.md](./references/godot-3d-hareket-katalogu.md) içinde hangi kategoriye giriyor?
2. **Model Düğümlerini Kontrol Et:** [kepsut-glb-rig-haritasi.md](./references/kepsut-glb-rig-haritasi.md) üzerinden hedef `.glb` dosyasının ölçek, yön (`yaw`), yerleşik `AnimationPlayer` klipleri ve hareketli alt düğümlerini doğrula.
3. **Mevcut Matematiği Eşle:** `vehicle-specs.mjs`, `drivetrain-sim.mjs`, `flight-fdm.mjs` veya `human-rig.mjs` içindeki hazır parametreleri çıkar.
4. **Onay Kapısı:** Belirsizliği sor; netleşince `KALITE.md` görev etiketi sunup onay bekle.
