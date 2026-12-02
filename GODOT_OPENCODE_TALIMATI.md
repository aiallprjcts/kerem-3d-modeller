# GÖREV VE KURAL KILAVUZU: Kepsut 3D — Godot 4.7.2 Hareket & Fizik Ortak Çalışma Protokolü

Bu depo (`aiallprjcts/kerem-3d-modeller`), **ana bilgisayar** ile **dışarıdan GitHub üzerinden bağlanan bilgisayarın** (baba ve oğul birlikte) **Godot 4.7.2-stable (Jolt Physics)** kullanarak ortak geliştirdiği 3B simülasyon projesidir.

> **MUTLAK KURAL (SIFIR ÜRETİM YASASI):**
> Godot içinde **kesinlikle** yeni 3B model, prosedürel geometri (`CSGBox3D`, `BoxMesh`, `CylinderMesh`, `SurfaceTool`, `ArrayMesh` ile araç/bina/kasa/parça çizimi), doku veya görsel tasarım **üretilmez**.
> Her iki bilgisayarda da Godot **yalnızca** Blender ile oluşturulmuş hazır 3B modellerin (`.glb`, `.blend`) **hareket kabiliyetleri, Jolt fizik motoru, süspansiyon, aktarma organları, aerodinamik, eklem/menteşe mekaniği, ters kinematik (IK), animasyon geçişleri ve çarpışmaları** için kullanılır.

Detaylı teknik referanslar (Godot kelimesi geçtiği anda okunması zorunludur):
1. [AGENTS.md](AGENTS.md) — Evrensel ajan kuralları
2. [.agents/skills/godot-hareket-fizik/SKILL.md](.agents/skills/godot-hareket-fizik/SKILL.md) — Çalışma disiplini ve ana sistem promptu
3. [.agents/skills/godot-hareket-fizik/references/godot-3d-hareket-katalogu.md](.agents/skills/godot-hareket-fizik/references/godot-3d-hareket-katalogu.md) — Godot'nun En İyi / Ortalama / Sınırlı yaptığı tüm hareket yetenekleri
4. [.agents/skills/godot-hareket-fizik/references/kepsut-glb-rig-haritasi.md](.agents/skills/godot-hareket-fizik/references/kepsut-glb-rig-haritasi.md) — Depodaki 10 `.glb` modelinin gerçek düğüm, animasyon ve ölçek haritası

---

## 1. İLK KURULUM VE ZORUNLU GİT LFS KONTROLÜ

1. **Godot Sürümü:** Her iki bilgisayarda da **Godot v4.7.2-stable (win64 Standard — Jolt Physics varsayılan)** kullanılır. İndirilen `.zip` dosyasını geçici klasörden çalıştırma; `C:\Godot\Godot_v4.7.2-stable_win64.exe` gibi kalıcı bir klasöre çıkar.
2. **Git LFS Doğrulaması:** `source/` ve `yeni araçlar/` altındaki `.glb` dosyalarının ~130 byte (pointer) olmadığından, gerçek boyutlarında (`12 MB – 67 MB`) indiğinden emin ol:
   ```bash
   git lfs install
   git lfs pull
   ```

---

## 2. İKİ BİLGİSAYARLI ÇAKIŞMASIZ GITHUB DÜZENİ

1. **Three.js Koruması:** Kök dizindeki çalışan web prototipini (`drive.mjs`, `check-*.mjs`, `vehicle-specs.mjs`, `drivetrain-sim.mjs`, `flight-fdm.mjs`, `human-rig.mjs`) mevcut Godot fizik görevi kapsamında değiştirme. Kullanıcı açıkça web prototipi görevi verdiğinde ilgili dosyalar düzenlenebilir. Bu dosyalar Godot'ya aktarılacak mühendislik ve fizik matematiğinin referansıdır.
2. **Modüler Sahne İzolasyonu (`godot/`):** İki bilgisayarın aynı `.tscn` dosyasında çakışmaması için her varlık ayrı bir **Inherited Scene (Miras Alınmış Sahne)** olarak tutulur:
   - `godot/vehicles/rvr.tscn`, `crafter.tscn`, `r34.tscn`, `kodiak.tscn`, `yeti.tscn`, `vaz.tscn`
   - `godot/aircraft/kaan.tscn`
   - `godot/characters/human.tscn`
   - `godot/world/kasapzade.tscn`, `park_sokak.tscn`
3. **Dal (Branch) Akışı:** `COLLABORATION.md` içindeki akışı uygula. Temiz `main` üzerinde `npm run sync` kullan, sonra göreve özel dal ve ayrı çalışma klasörü aç. Yerel değişiklikler varken `pull --rebase` veya otomatik birleştirme yapma. `godot/.godot/` önbellek klasörü `.gitignore` içindedir; repoya eklenmez.

---

## 3. HAZIR MODELLERDE ÖNCELİK SIRASI

Gerçek ikili `.glb` taramasına göre hareket parçaları hazır olan modellerle başlanır:
1. **Aşama 1 (Parçaları ve Animasyonları Tam Hazır Araçlar):**
   - **Mitsubishi RVR (`source/Mitsubishi_RVR_2026_ES_FWD.glb`):** 7 yerleşik kapı/bagaj animasyonu, ayrı direksiyon (`Rull_Hands*`) ve tekerlek düğümleri + `vehicle-specs.mjs` FWD 5MT aktarma.
   - **VW Crafter (`yeni araçlar/volkswagen-crafter/source/crafter_custom.glb`):** Sürgülü yan kapı (`Sliding side door`) dahil 7 yerleşik animasyon, ayrı direksiyon ve tekerlekler + TDI minibüs fiziği.
   - **Chevrolet Kodiak C70 (`Chevrolet_Kodiak_C70_HQ.glb`):** Ayrı kabin (`hp_cab` / `truck_Cabin` → `Generic6DOFJoint3D` kabin süspansiyonu) ve 4 ayrı lastik/jant düğümü. *(Not: Kasa modeli `.glb` içinde yoktur; Godot'da kodla kutu çizilmez, gerekirse Blender'da eklenir.)*
   - **Nissan Skyline GT-R R34 (`brians_r34_from_2_fast_2_furious.glb`):** Ayrı 3B tekerlek grupları + ATTESA AWD 6MT tork eğrisi + yüksek hız CCD çarpışması.
2. **Aşama 2 (6-DOF Uçuş Fiziği):**
   - **TUSAŞ MMU KAAN (`TUSAS_MMU_KAAN_V5_Nete.glb`):** `flight-fdm.mjs` içindeki 6-DOF quaternion aerodinamik, AoA, Mach ve art yakıcı modelinin `RigidBody3D` kuvvet döngüsüne aktarılması.
3. **Aşama 3 (Blender Parça Ayırma Sonrası Modeller):**
   - `vaz-2101` (kapı/kaput/bagaj ayrı; 4 tekerlek `Wheel.001_34` içinde birleşik) ve `bmw-e30` (tüm gövde/tekerlek 2 mesh halinde birleşik) için Godot'da sahte parça üretilmez; önce Blender'da tekerlek düğümleri ayrılır.

---

## 4. ÇALIŞMA KURALI: VARSAYMA, SOR VE ONAY AL

OpenCode bu dosyayı okuyup kendi başına yeni oyun içeriği yazmaya başlamaz:
1. Kullanıcının hangi araç veya hareket mekaniği üzerinde çalışmak istediğini netleştir; en ufak belirsizlik varsa **varsayma, sor**.
2. Uygulamaya geçmeden önce `KALITE.md` formatında **Görev Etiketi** sun ve açık onay al.

OpenCode'un varsayılan işi mevcut hazır modellerde Godot hareket ve fizik geliştirmesidir. Oğulun daha önce oluşturduğu atölye/temizlik çalışması korunur; kullanıcı isteyene kadar ana hikâyeye bağlanmaz. Atölyeyi ayrı `opencode/atolye` dalında paylaşma ve çakışmadan değerlendirme akışı `COLLABORATION.md` içindedir.
