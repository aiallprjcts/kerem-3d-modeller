# Godot 4.x (4.4–4.6 + Jolt Physics) — Hazır Blender 3B Modellerinde Hareket ve Fizik Katalogu

Bu belge, **hiçbir modelleme, doku üretimi veya görsel tasarım yapmaksızın**, elinde yalnızca Godot ve Blender'dan çıkmış hazır 3B modeller (`.glb` / `.blend`) bulunan bir geliştiricinin o modellere kazandırabileceği **tüm hareket ve fizik yeteneklerini**; Godot'nun **En İyi**, **Ortalama** ve **Sınırlı/Kaçınılması Gereken** yönlerine göre sınıflandırır.

---

## A. GODOT'NUN EN İYİ YAPTIĞI ŞEYLER (Üst Düzey / AAA Güçlü Yönleri)

Godot 4.4 ile çekirdeğe giren ve Godot 4.6 itibarıyla varsayılan 3B fizik motoru olan **Jolt Physics** ile `SkeletonModifier3D` mimarisi sayesinde aşağıdaki alanlar en yüksek kararlılıkla çalışır:

### 1. Rijit Cisim Fiziği, Kütle Dağılımı ve Çarpışma Matrisi (`RigidBody3D`, `StaticBody3D`, `AnimatableBody3D`)
- **Gerçek Kütle ve Ağırlık Merkezi (`mass`, `center_of_mass`):** Aracın veya uçağın gerçek kilogram kütlesi ve yere yakın/yüksek ağırlık merkezi tanımlanarak virajda yatma (body roll), frende burun dalması (dive) ve kamyonlarda devrilme eşiği doğal fizikle oluşur.
- **Eylemsizlik Tensörü (`inertia`):** Uzun şasili araçların (Crafter, Kodiak) veya ağır jetlerin (KAAN) dönüş ataletinin binek araçtan (RVR, Yeti) farklı hissettirmesi.
- **Sürekli Çarpışma Tespiti (CCD — Continuous Collision Detection):** Yüksek hızda giden araçların veya uçağın ince bina duvarlarını delip geçmesini (tunneling) engeller.
- **32 Katmanlı `collision_layer` / `collision_mask`:** Araç gövdesi, tekerlek ışınları, yaya kapsülü, bina duvarları, kaldırım bordürleri ve etkileşim alanlarının birbirini seçici olarak görmesi.
- **Yüzey Fizik Materyalleri (`PhysicsMaterial`):** Asfalt, ıslak kilit parke, yelpaze çarşı taşı, toprak ve buz yüzeylerde farklı sürtünme (`friction`) ve darbe sönümleme (`absorbent` / `bounce`).
- **Blender İsim Ekleriyle Sıfır Kodlu Çarpışma Kurulumu:** Blender'da verilen `-col` (statik üçgen kafes), `-convcol` (dışbükey hızlı çarpışma), `-colonly` (görünmez çarpışma kabuğu) ve `-rigid` eklerini içe aktarımda otomatik fizik düğümüne çevirme.

### 2. Mekanik Eklemler, Menteşeler ve Kısıtlayıcılar (`Joint3D` Ailesi)
- **`HingeJoint3D` (Menteşe):** Araç kapıları, motor kaputu, bagaj kapağı, kamyon kasa kapakları, uçak iniş takımı kapakları ve kanatçıklar. Açı limitleri (`angular_limit`), açılma hızı ve yokuşta/çarpmada kendi ağırlığıyla sallanıp kapanma fiziği.
- **`SliderJoint3D` (Doğrusal Kızak):** VW Crafter sürgülü yan minibüs kapısı, hidrolik amortisör/oleo dikme sıkışması, teleskopik parçalar.
- **`Generic6DOFJoint3D` (6 Serbestlik Dereceli Yaylı Eklem):**
  - Kamyon kabin süspansiyonu (Kodiak C70 kabininin şasiden bağımsız yaylanması),
  - Motor bloğunun rölantide ve gaz verince takozlar üzerinde titremesi (tamirhane arıza teşhisi için görsel-fiziksel sarsıntı!),
  - Darbe eşiği aşıldığında (`breaking_threshold` mantığıyla eklemi çözerek) tampon, ayna veya kaputun yerinden çıkması/sarkması (model üretmeden, mevcut düğümü serbest bırakarak).
- **`ConeTwistJoint3D` / `PinJoint3D`:** Çeki demiri – römork/dorse bağlantısı, rüzgarda veya darbede sallanan tabelalar ve zincirler.

### 3. Yaya Hareket Kabiliyeti ve Basamak/Duvar Kayması (`CharacterBody3D`)
- **Duvar Boyunca Kayma (Wall-Sliding):** `move_and_slide()` ve `wall_min_slide_angle` ile bina köşelerine veya araçlara çapraz çarpan karakterin takılmadan yüzey boyunca kayması.
- **Yokuş ve Kaldırım Uyumu:** `floor_snap_length`, `floor_max_angle` ve basamak çıkma (`step-up`) mantığıyla 10 cm kaldırımlara gömülmeden çıkıp inme, eğimli Kepsut sokaklarında havada sekmeden yürüme/koşma.
- **Hareketli Araç Üstünde Durma:** Kamyon kasası gibi hareket eden nesnelerin üstünde dururken kamyonun hızını devralma (`platform_on_leave`).

### 4. İskelet Modifikasyonları ve Ters Kinematik (`Skeleton3D` + `SkeletonModifier3D` Yığını)
Godot 4.5–4.6+ modern modüler iskelet yığını sayesinde animasyon bozulmadan çalışma zamanında kemikler fiziksel hedeflere kilitlenir:
- **`TwoBoneIK3D` / `IKModifier3D` (El ve Ayak Ters Kinematiği):**
  - **Foot IK:** Yaya kaldırım kenarında dururken bir ayağın kaldırımda, diğerinin asfaltta kalması ve dizin buna göre kırılması.
  - **Direksiyon & Kokpit IK:** Sürücünün iki elinin dönen direksiyon simidini gerçek zamanlı takip etmesi (`Marker3D` tutuş noktaları), sağ elin vites koluna veya el frenine gitmesi, ayakların gaz/fren pedallarına basması.
- **`LookAtModifier3D`:** Sürücünün veya yayanın başını viraj içine, aynaya, yaklaşan araca veya dükkan tabelasına doğal boyun açısı sınırlarıyla çevirmesi.
- **`SpringBoneSimulator3D` (İkincil Sallanma/Atalet Fiziği):** Araç anteni, dikiz aynası süsü, paçalık lastiği, karakterin ceketi veya saçının hızlanma, fren ve viraj G-kuvvetiyle doğal sallanıp eski formuna dönmesi.
- **`BoneAttachment3D`:** Mevcut hazır bir nesneyi (kargo kolisi, kask, İngiliz anahtarı) karakterin el/baş kemiğine kilitleme ve yere bırakma.
- **`RetargetModifier3D`:** Tek bir animasyon kütüphanesini farklı boydaki tüm Blender karakter iskeletlerinde ortak kullanma.

### 5. Animasyon Durum Makinesi, Katmanlama ve Kök Hareketi (`AnimationPlayer` + `AnimationTree`)
- **Durum Geçişleri (`StateMachine`):** Bekleme ↔ Yürüme ↔ Koşma ↔ Zıplama ↔ Çömelme ↔ Banka Oturma ↔ Kapıyı Açıp Koltuğa Binme (`boarding`) ↔ İniş geçişleri.
- **`BlendSpace2D`:** Hız ve yön açısına göre pürüzsüz adım geçişleri.
- **Üst/Alt Vücut Katmanlama (`Blend2` + Kemik Filtresi):** Alt gövde yürürken üst gövdenin kargo kolisi taşıması.
- **Root Motion:** Yürüme hızını doğrudan kemik yer değiştirmesinden alarak ayakların zeminde kaymasını (ice-skating) tamamen bitirme.

### 6. Fiziksel Algılayıcılar ve Ses–Fizik Köprüsü (`RayCast3D`, `ShapeCast3D`, `Area3D`)
- **`ShapeCast3D` / `RayCast3D`:** Lastik temas noktası, zemin türü tespiti, yaya baş üstü engel kontrolü (eğilme kilidi: aracın veya alçak sundurmanın altındayken ayağa kalkamama).
- **`Area3D`:** Araca binme menzili, paralel park doğrulama hacmi, kargo teslim noktası, yerel yerçekimi/direnç bölgeleri (su birikintisi hidrodinamik yavaşlatması, rüzgar koridoru).
- **Fizik Verisinden Canlı Akustik ve Arıza Sinyali:** Motor devri (RPM), yük (throttle load), lastik kayma oranı (slip), süspansiyon vurma şiddeti ve çarpışma darbesini (`impulse`) doğrudan `AudioStreamPlayer3D` (3B konumsal ses + Doppler kayması) ve tamirhane arıza teşhis sistemine besleme.

### 7. Fiziksel Kamera ve G-Kuvveti Tepkisi (`Camera3D` + `SpringArm3D`)
- **`SpringArm3D`:** Dış takip kamerasının bina duvarlarına çarptığında içeri girmek yerine araca yumuşakça yaklaşması.
- **Kokpit Kafa Fiziği:** Aracın doğrusal ve açısal ivmesinden (`dv/dt`) beslenen sürücü gözü yay-sönümleme sistemi (frende öne eğilme, virajda yatma, parke taşında şasi titreşimi, yüksek hızda dinamik FOV).

### 8. 3B Yön Bulma ve Çarpışmasız Akış (`NavigationServer3D` + `NavigationAgent3D`)
- Hazır sokak/kaldırım geometrisinden yürünebilir ağ (`NavMesh`) üretimi ve RVO yerel kaçınma ile yayaların birbirine/araçlara çarpmadan yürümesi.

### 9. Aktif/Pasif Ragdoll (`PhysicalBoneSimulator3D` + `PhysicalBone3D`)
- Sert kaza veya darbe anında iskeletin animasyondan gerçek eklem-kütle fiziğine geçmesi ya da kısmi darbe tepkisi (hit reaction) vermesi.

### 10. Özel Mühendislik Matematiği Entegrasyonu (`_physics_process`, `_integrate_forces`, Fizik İnterpolasyonu)
- Sabit fizik adımı + `physics_interpolation` ile yüksek yenileme hızlı ekranlarda bile sıfır titreme.
- Projedeki mevcut gerçekçi JavaScript simülasyonlarının (`drivetrain-sim.mjs`, `flight-fdm.mjs`) doğrudan `PhysicsDirectBodyState3D` kuvvet/tork vektörlerine uygulanabilmesi.

---

## B. GODOT'NUN ORTALAMA YAPTIĞI ŞEYLER (Özel Kod veya İnce Kalibrasyon Gerektirenler)

| Alan | Neden Ortalama? | Bu Projedeki Doğru Çözüm |
|---|---|---|
| **1. Yerleşik `VehicleBody3D` / `VehicleWheel3D`** | Jolt ile çok daha kararlı olsa da yerleşik düğüm tek başına gerçek debriyaj kavramasını, vites kutusu oranlarını, diferansiyel tiplerini (AWD/FWD/RWD) ve hassas lastik kayma eğrilerini simüle etmez; yanlış ayarda zıplama veya aşırı kayma yapar. | `VehicleBody3D` üstüne `vehicle-specs.mjs` + `drivetrain-sim.mjs` aktarma organı matematiğini giydirmek **veya** `RigidBody3D` + 4× `ShapeCast3D`/`RayCast3D` özel süspansiyon kurmak. |
| **2. Sabit Kanatlı Jet / Uçuş Fiziği** | Godot'da yerleşik bir aerodinamik uçak düğümü yoktur; kaldırma, sürükleme, stall, Mach ve Fly-By-Wire kanunlarını motor hazır vermez. | Projedeki hazır `flight-fdm.mjs` (MMU KAAN 6-DOF quaternion modeli) doğrudan `RigidBody3D` / özel fizik döngüsüne taşınır; iniş takımı ve kontrol yüzeyleri model düğümlerine bağlanır. |
| **3. `SoftBody3D` (Kumaş / Branda)** | Yüksek poligonlu modellerde pahalıdır ve kendi içinden geçme (self-collision) kalitesi sınırlıdır. | Yalnızca düşük poligonlu bayrak/branda için kullan; anten, paçalık, kıyafet ucu için çok daha hızlı olan `SpringBoneSimulator3D` tercih et. |
| **4. Uzun Çok Halkalı Fizik Zincirleri** | Çok büyük kütle farklarında (10 ton kamyon + hafif halka) eklem esnemesi olabilir. | Jolt çözücü iterasyonlarını ayarla veya matematiksel mesafe kısıtı (`Generic6DOFJoint3D`) kullan. |
| **5. Yüzlerce Tam Fizikli Trafik Aracı** | Uzaktaki yüzlerce aracı tam raycast süspansiyon + `AnimationTree` ile çalıştırmak CPU'yu yorar. | Fizik LOD uygula: Oyuncuya yakın (`< 120 m`) araçlar tam fizik, uzaktakiler yol grafiği üzerinde hafif kinematik hareket. |
| **6. Alt Parçaları Birleşik (Merged) GLB Modeller** | Blender'dan tekerlekleri veya kapıları gövdeyle tek mesh halinde çıkmış modellerde Godot alt parçayı bağımsız döndüremez. | Godot'da sahte mesh üretme! Modeli Blender'da parçalara/kemiklere ayırma listesine ekle. |

---

## C. DİĞER / SINIRLI YAPTIĞI VEYA KAÇINILMASI GEREKEN ŞEYLER

1. **Gerçek Zamanlı Kaporta/Şasi Metal Ezilmesi (BeamNG Tarzı Mesh Deformasyonu):** Yerleşik FEM metal bükülme fiziği yoktur. Kaza/hasar tepkisi; eklem gevşemesi, menteşe kırılması, parça sarkması/kopması ve mekanik arıza (direksiyon çekmesi, motor teklemesi, süspansiyon çökmesi) olarak kurgulanmalıdır.
2. **Hareketli Cisimlerde `ConcavePolygonShape3D` (İçbükey Üçgen Kafes Çarpışması):** Yalnızca sabit zemin ve binalarda (`StaticBody3D`) kullanılmalıdır. Hareket eden tüm araç, uçak ve eşyalarda bileşik `ConvexPolygonShape3D`, `BoxShape3D` veya `CapsuleShape3D` zorunludur.
3. **Gerçek Akışkanlar Dinamiği (CFD Hava/Su):** Su birikintileri ve rüzgar etkileri parçacık akışkanıyla değil, `Area3D` kaldırma/sürükleme kuvvet denklemleriyle çözülmelidir.
4. **Fiziksel Tambura Halat Sarma:** Vinç/çekici halatını fiziksel çarpışmayla makaraya sarmak kararsızdır; eklem uzunluğunu kodla kısaltıp uzatmak gerekir.
5. **BU PROJEDE MUTLAK YASAK: Kodla Model / Geometri / Görsel Tasarım Üretimi:** Godot'nun `CSG*`, `PrimitiveMesh` veya `ArrayMesh` yetenekleriyle yeni varlık üretmek bu projenin temel yasasına aykırıdır.

---

## D. KEPSUT PROJESİNDEKİ MEVCUT MODELLERE DOĞRUDAN HAREKET EŞLEMESİ

| Mevcut Blender / GLB Varlığı | Godot'da Kazandırılacak Hareket ve Fizik Kabiliyetleri | Dikkat / Hazırlık Notu |
|---|---|---|
| **Mitsubishi RVR / ASX** (`Mitsubishi_RVR_2026_ES_FWD.glb`) | FWD 5 ileri manuel aktarma (`1290 kg`), raycast/Jolt süspansiyon, dönen direksiyon simidi, açılan kapı/kaput menteşeleri, kokpit G-kuvveti kamerası. | Aksesuar/ekran düğümleri yalnızca mevcut model/sahne referanslarıyla hizalanır. |
| **Nissan Skyline GT-R R34** | ATTESA AWD tork dağılımı (`1560 kg`, 6 ileri), yüksek hız CCD çarpışma koruması, turbo basınç-tork tepkisi, sağdan direksiyon (RHD) el IK hedefi. | Yüksek poligonlu olduğu için çarpışma kabuğu sade `ConvexPolygonShape3D` olmalıdır. |
| **VW Crafter (Kepsut Koop)** (`crafter_custom.glb`) | 2.0 TDI yüksek torklu minibüs dinamiği, **sürgülü yan kapı (`SliderJoint3D`)** durak yolcu iniş-biniş mekaniği, yüksek ağırlık merkezi yatma fiziği. | Duraklarda kapı açılma kilidi hız `~0` iken çalışmalı. |
| **Chevrolet Kodiak C70** (`Chevrolet_Kodiak_C70_HQ.glb`) | Ağır kamyon şasi fiziği, **`Generic6DOFJoint3D` ile yaylanan kabin**, havalı fren gecikmesi, açık kasada taşınan fiziksel kargo kolilerinin (`RigidBody3D`) sarsıntıda kayması/devrilmesi. | Kasa içi yüklerin ağırlığı kamyonun toplam ağırlık merkezini dinamik etkilemeli! |
| **Škoda Yeti & BMW E30** | 1.2 TSI FWD (Yeti) ve klasik RWD arkadan kayma/drift dinamiği (E30), bağımsız park ve trafikte binilebilir araç (`VehicleInstance`) davranışı. | Yeti ön/arka aks gruplarının tekerlek pivot merkezleri doğrulanmalı. |
| **VAZ-2101** (`vaz-2101_1970-1980.glb`) | Klasik karbüratörlü RWD yumuşak süspansiyon gövde salınımı, kapı/kaput etkileşimi. | **ÖNEMLİ BULGU:** Mevcut `.glb` içinde 4 tekerlek `Wheel.001_34` adıyla tek mesh halindedir! Tekerleklerin bağımsız dönmesi için Godot'da sahte tekerlek yapılmaz; Blender'da 4 ayrı düğüme ayrılması gerekir. |
| **TUSAŞ MMU KAAN** (`TUSAS_MMU_KAAN_V5_Nete.glb`) | `flight-fdm.mjs` 6-DOF aerodinamik (Lift/Drag, AoA, Mach, art yakıcı, FBW AoA sınırlayıcı), açılır-kapanır iniş takımları + oleo amortisör esnemesi, tekerlek freni/taksi ve kontrol yüzeylerinin (elevon/rudder) kumandayla oynaması. | Yüksek hız nedeniyle CCD (Continuous Collision Detection) ve geniş zemin algılama zorunludur. |
| **İnsan / Yaya / Sürücü** | `CharacterBody3D` yürüme, koşma, zıplama, çömelme, kaldırım kotu + **Foot IK**, araca yürüp kapıyı açarak koltuğa oturma (`AnimationTree` + `TwoBoneIK3D` direksiyon tutma). | Mevcut `human-rig.mjs` oranları ve binme durum makinesi doğrudan referans alınır; yeni model çizilmez, Blender insan modeli/rig'i kullanılır. |
| **Kasapzade & Park-Sokak** (`Kasapzade.blend`, `Park-Sokak.glb`) | Statik bina/yol/kaldırım çarpışma kabukları (`StaticBody3D`), yüzey tipine göre lastik sürtünme/ses bölgeleri (asfalt, kilit parke, su birikintisi), yaya ve trafik `NavigationRegion3D` rotaları. | OSM yol–bina taşmaları fizik çarpışma katmanında temizlenmeli; araç duvara sürtünerek kayabilmeli. |
