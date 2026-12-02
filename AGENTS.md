# Kepsut 3D Projesi — Ortak Ajan Kuralları (`AGENTS.md`)

Bu depo (`aiallprjcts/kerem-3d-modeller`), hem ana bilgisayardan hem de ortak GitHub üzerinden bağlanan dış bilgisayardan (baba ve oğul birlikte) geliştirilen ortak 3B simülasyon ve oyun projesidir.

---

## 1. "GODOT" KELİMESİ ZORUNLU TETİKLEYİCİSİ

Kullanıcı mesajında **`Godot`** kelimesi (veya sesli yazdırma kaynaklı `godos`, `gold`, `gods`, `godaddy` gibi bariz Godot referansları) geçtiği anda:

1. Derhal şu üç belgeyi oku ve tüm kararlarını bu çerçeveye göre kur:
   - [.agents/skills/godot-hareket-fizik/SKILL.md](.agents/skills/godot-hareket-fizik/SKILL.md)
   - [.agents/skills/godot-hareket-fizik/references/godot-3d-hareket-katalogu.md](.agents/skills/godot-hareket-fizik/references/godot-3d-hareket-katalogu.md)
   - [.agents/skills/godot-hareket-fizik/references/kepsut-glb-rig-haritasi.md](.agents/skills/godot-hareket-fizik/references/kepsut-glb-rig-haritasi.md)
2. **SIFIR MODEL / GÖRSEL ÜRETİM YASASI:**
   - Godot içinde **asla** sıfırdan 3B model, prosedürel geometri (`CSGBox3D`, `BoxMesh`, `CylinderMesh`, `PrismMesh`, `SurfaceTool`, `ArrayMesh` ile nesne/araç/kasa/bina çizimi), doku veya görsel tasarım üretme.
   - Godot yalnızca **Blender ile üretilmiş hazır 3B modellerin (`.glb`, `.blend`) hareket kabiliyetleri, Jolt fizik motoru, eklem/menteşe mekaniği, süspansiyon, aerodinamik, ters kinematik (IK), animasyon geçişleri, çarpışma ve etkileşimleri** için kullanılır; ayrıca projede daha önce kodla geliştirilmiş sürüş, uçuş, ses-fizik ve yaya mekaniklerini (`vehicle-specs.mjs`, `drivetrain-sim.mjs`, `flight-fdm.mjs`, `human-rig.mjs`) bu hazır modeller üzerinde geliştirir.
   - Eğer bir `.glb` modelinde hareket etmesi gereken parçalar tek mesh olarak birleşikse (ör. `vaz-2101` tekerlekleri veya `bmw-e30` gövdesi), Godot'da kodla sahte parça üretme; bunu **Blender hazırlık/ayırma görevi** olarak bildir.
3. **İKİ BİLGİSAYARLI ORTAK GITHUB PROTOKOLÜ (GODOT 4.7.2 + JOLT):**
   - **Sürüm Sabiti:** Her iki bilgisayarda da **Godot 4.7.2-stable (Standard, Jolt Physics varsayılan)** kullanılır (`C:\Godot\` gibi kalıcı bir klasöre çıkarılarak çalıştırılır, `.zip` geçici klasöründen çalıştırılmaz).
   - **Klasör ve Miras Kuralı:** Tüm Godot dosyaları `godot/` altında tutulur. `.glb` ve `.blend` kaynak varlıklarının üzerine **asla** yazılmaz; her model Godot'da **Inherited Scene (`.tscn`)** olarak sarmalanır.
   - **Çakışmasız Modüler Yapı:** İki bilgisayar aynı anda aynı `.tscn` sahnesini düzenlemez. Her araç (`godot/vehicles/*.tscn`), uçak (`godot/aircraft/*.tscn`) ve karakter (`godot/characters/*.tscn`) ayrı sahne ve betik olarak geliştirilir; kısa ömürlü görev dalları (`godot-baba/...`, `godot-kerem/...` veya `godot-dev`) üzerinden `main` dalına birleştirilir.
   - **Git LFS Kontrolü:** Çalışmaya başlamadan önce `.glb` ve `.blend` dosyalarının ~130 byte LFS pointer kalmadığını doğrula (`git lfs pull`).
   - **Mevcut Web Prototipini Koru:** Kök dizindeki çalışan Three.js prototipi ve test sözleşmeleri (`KALITE.md`, `WORKING.md`, `FABLE_5.2_ORKESTRA_TALIMATNAMESI.md`) dondurulmuş mühendislik referansıdır; silinmez ve bozulmaz.
4. **VARSAYMA, SOR VE ONAYSIZ KODA BAŞLAMA:**
   - Mimari, sahne paylaşımı, fizik yaklaşımı veya kabul kriterinde belirsizlik varsa **varsayım yapma, önce kullanıcıya sor**.
   - Kullanıcı açıkça onay vermeden (ve `KALITE.md` görev etiketi onaylanmadan) yeni kod/sahne yazmaya başlama.

---

## 2. ÖNCELİK SIRASI

Çelişki durumunda geçerli hiyerarşi:
1. Kullanıcının güncel açık talimatı
2. Bu dosyadaki Godot Sıfır-Üretim / Sadece-Hareket & Fizik kuralı
3. `KALITE.md` (Görev etiketi + görsel/sayısal kanıt zorunluluğu)
4. `WORKING.md` (Kırılmaz test sözleşmesi)
5. `FABLE_5.2_ORKESTRA_TALIMATNAMESI.md` (Tekrarlayan hatalarda kod kilidi ve orkestrasyon)

---

## 3. OpenCode ile oynanabilir prototipi açma

Kullanıcı “oynanabilir prototipi aç” dediğinde kökteki mevcut Three.js oyununu başlat. Önce `README.md` dosyasındaki kurulum adımlarını izle. İlk klonda `git lfs pull` ve `npm ci` çalıştır. `source/Mitsubishi_RVR_2026_ES_FWD.glb` dosyasının Git LFS işaretçisi yerine gerçek model olduğunu doğrula.

Depo kökünden `npm start` çalıştır. Sunucunun yazdırdığı yerel adresi tarayıcıda aç ve `#mission` alanında “Altın çizgili alana paralel park et.” metni ile etkin **Garaj** düğmesini görerek yüklenmeyi doğrula. Kullanıcıya açık oyun bağlantısını ve temel sürüş tuşlarını bildir. Sunucuyu oyun açık kaldığı sürece çalışır durumda tut. 4173 doluysa `KEPSUT_PORT` ile boş bir port seç ve yazdırılan adresi kullan. Bu açma işlemi mevcut oyunu çalıştırır, kaynak kodda değişiklik gerektirmez.

Codex, OpenCode, Google Antigravity ve Claude ile ortak GitHub çalışma düzeni için `COLLABORATION.md` dosyasını oku. Oyun açma isteğinde tüm ajanlar aynı web prototipini başlatır.

## 4. OpenCode görev sınırı ve atölye çalışması

OpenCode'un bu projedeki varsayılan geliştirme görevi, mevcut Blender modellerinin Godot içindeki hareketi, fiziği, animasyonu ve etkileşimidir. Kullanıcının açıkça verdiği görev dışında yeni hikâye, görev, bina, atölye, temizlik sistemi veya oyun içeriği tasarlayıp uygulamaz. Bir istek kapsamı belirsizse önce önerisini ve etkilenecek dosyaları sunar, onaydan sonra uygular. Kullanıcı OpenCode'a açıkça başka bir iş verirse o işi yapabilir.

Oğul tarafından yapılmış atölye/temizlik çalışması kullanıcı tarafından korunmaya değer bulunmuştur. Çalışma GitHub'a geldiğinde dosyaları kendi dalında sakla; ana oyuna otomatik bağlama veya mevcut hikâyenin yerine koyma. Kullanıcı atölyeyi oyuna ekleme kararı verdiğinde mevcut hikâyeye uyumunu ve testlerini değerlendir. Codex, Antigravity ve Claude kullanıcıdan gelen açık oyun geliştirme görevlerini üstlenebilir. Ortak dosya sahipliği ve dal kuralları `COLLABORATION.md` içindedir.
