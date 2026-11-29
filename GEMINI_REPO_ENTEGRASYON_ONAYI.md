# Kepsut Oyunu — Harici Repo ve Araç Entegrasyonu İçin Gemini Onay Dosyası

> **Durum:** Yalnızca teknik değerlendirme ve karar belgesi  
> **Tarih:** 29 Kasım 2026  
> **Kural:** Bu belge hiçbir paket kurmaz, oyun kodunu değiştirmez ve mevcut varlıkları dönüştürmez. Uygulama ancak kullanıcı ile Gemini ayrı ayrı onay verdikten sonra başlamalıdır.

## 1. Gemini'den istenen karar

Bu projeye yeni kütüphane veya repo eklemeden önce aşağıdaki önerileri mevcut mimariye göre incele:

1. Her öneri için **ONAYLA / ERTELE / REDDET** kararı ver.
2. Onaylanan önerinin mevcut özel sistemlerle çakışıp çakışmadığını açıkla.
3. En küçük, geri alınabilir pilot kapsamı belirt.
4. Değiştirilecek ve kesinlikle değiştirilmeyecek dosyaları listele.
5. Paket sürümünü, lisansını, tarayıcı ES modül uyumluluğunu ve güncel resmî depo adresini yeniden doğrula.
6. Her pilot için otomatik test, performans ölçümü ve görsel kabul ölçütü yaz.
7. Aynı yararı mevcut kodla daha düşük riskle elde edebiliyorsak yeni bağımlılığı reddet.

## 2. Salt okunur proje taramasının sonucu

### Mevcut çalışma biçimi

- Proje tarayıcıda çalışan Three.js tabanlı bağımsız ES modüllerinden oluşuyor.
- `package.json` içinde yalnızca `three ^0.187.0` çalışma bağımlılığı bulunuyor.
- `start-game.mjs`, Three.js ve eklentilerini yerel HTTP yollarından sunuyor.
- `drive.mjs`, `T.WebGLRenderer` ve `renderer.setAnimationLoop()` kullanıyor.
- Ayarlar şimdilik `localStorage` ile tutuluyor; kapsamlı kariyer kayıt sistemi henüz görünmüyor.
- Proje klasöründe `.git` bulunmadı. Bu nedenle paket veya mimari değişiklikten önce geri dönüş noktası oluşturulması zorunlu.

### Ana entegrasyon haritası

`drive.mjs` şu sistemleri doğrudan içe aktarıyor ve çağırıyor:

- `drivetrain-sim.mjs`: araç simülasyonu ve araç–araç darbesi
- `flight-fdm.mjs`: KAAN uçuş modeli
- `audio-sim.mjs`: AudioWorklet tabanlı araç/jet sesi
- `traffic-lights-system.mjs`: kavşak ışıkları
- `ai-traffic-sim.mjs`: AI trafik ve araç fiziği bağlantısı
- `collision.mjs`: bina indeksi, OBB kontrolleri ve hareket çözümleme
- `roads-realism.mjs`: gerçekçi yol üretimi
- `buildings-realism.mjs`: bina ayrıntıları
- `cockpit-fx.mjs`, `human-rig.mjs`, `vehicle-catalog.mjs`, `vehicle-specs.mjs`

Dolayısıyla bu sistemleri “henüz bağlı değil” varsayımıyla değiştirecek bir öneri güncel koda uygun değildir.

### Mevcut test altyapısı

Proje Playwright veya Puppeteer kullanmadan Chrome DevTools Protocol üzerinden gerçek Chrome'u çalıştıran testlere sahip:

- `npm test` → `node check-drive.mjs`
- `check-drive.mjs`: açılış, sürüş, geri vites, fren, park, Koop avlusu, kapı/kaput, kamera, garaj, kayıt ve konsol hataları
- `check-perf.mjs`: FPS, kare süresi, draw call, üçgen ve piksel ölçeği
- `check-rig.mjs`: araç rig/pivot davranışları
- `check-vehicles.mjs`: araç ve kokpit görsel denetimi
- `check-kaan-flight.mjs`: KAAN seçim, taxi ve tırmanış akışı

Sonuç: Playwright yararlı bir araç olsa da mevcut çalışan CDP testlerini yalnızca “daha popüler” olduğu için değiştirmek gereksiz risk ve ek indirme maliyetidir.

### Varlık yükü

- 10 adet GLB dosyası bulundu.
- Toplam GLB büyüklüğü yaklaşık **320 MB**.
- En büyük örnekler: KAAN yaklaşık 66,8 MB, BMW E30 47,9 MB, Skoda Yeti 43,1 MB, Kodiak 39 MB, Crafter 38,4 MB, RVR/ASX 29,1 MB.
- Önceki ölçüm notlarında sahne yaklaşık 1,2 milyon üçgen ve 521 draw call seviyesine kadar iyileştirilmiş olsa da tümleşik GPU'da 60 FPS her zaman korunamıyor.

Bu bulgu, ilk yatırımın yeni motor kurmaktan çok varlık optimizasyonuna yapılmasını destekliyor.

## 3. Repo bazında önerilen kararlar

| Repo / araç | Projedeki olası rol | İlk karar | Gerekçe |
|---|---|---:|---|
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | Mevcut renderer ve sahne temeli | **KORU** | Projenin tamamı bu API'ye bağlı; motor değişimi yüksek maliyetli. |
| [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | GLB inceleme, prune/dedup, Meshopt/Draco/KTX2 denemeleri | **PİLOTU ONAYLAMAYA ADAY** | 320 MB model yükü ve yüksek üçgen sayısı için en doğrudan yarar. Yalnızca kopya model üzerinde denenmeli. |
| [dimforge/rapier](https://github.com/dimforge/rapier) | Gevşek parçalar, çevre nesneleri ve genel rigid-body çarpışmaları | **ŞİMDİLİK ERTELE** | Özel aktarma, lastik, drift, uçuş ve araç çarpışma sistemleri ana döngüde çalışıyor. Rapier bunların yerine geçirilmemeli. İleride yalnızca bağımsız fizik nesneleri için pilot düşünülebilir. |
| [microsoft/playwright](https://github.com/microsoft/playwright) | Tarayıcı E2E ve ekran görüntüsü testleri | **ERTELE** | Aynı temel ihtiyaç çalışan CDP testleriyle karşılanıyor. Ancak test matrisi birden fazla tarayıcıya genişlerse yeniden değerlendirilebilir. |
| [isaac-mason/recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) | Yaya ve serbest alan navmesh/pathfinding | **SONRA PİLOT** | Trafik araçları yol grafiği + IDM kullanmalı; navmesh yol trafiğini değiştirmemeli. Atölye içi veya yaya hareketinde anlamlı olabilir. |
| [Mugen87/yuka](https://github.com/Mugen87/yuka) | Steering, kaçınma ve NPC davranışları | **ERTELE** | Mevcut AI trafik zaten ayrı modül. Önce somut davranış eksikleri ölçülmeli; aksi hâlde iki davranış sistemi çakışır. |
| [hmans/miniplex](https://github.com/hmans/miniplex) / [bitECS](https://github.com/NateTheGreatt/bitECS) | Çok sayıda entity'nin veri odaklı yönetimi | **ERTELE** | ECS, mevcut kod otomatik olarak hızlandırmaz. Önce dünya durumu ile render/physics döngüsünün sınırları çıkarılmalı. Büyük tek seferlik dönüşüm yapılmamalı. |
| [goldfire/howler.js](https://github.com/goldfire/howler.js) | Genel ses kanalları ve platform uyumluluğu | **REDDET / GEREKÇE BEKLE** | Projede özel AudioWorklet motor/jet sentezi ve `townAudio` uyumluluğu var. Howler bu fiziksel sentezin yerini tutmaz. |
| [nexu-io/opengame](https://github.com/nexu-io/opengame) | Ajan iş akışı, küçük şablonlar ve otomatik kalite fikirleri | **ANA PROJEYE KURMA** | Çok yeni; sürümü/etiketi yok. Şablonları küçük web oyunlarına odaklı. Kepsut'un mimarisini taşımak yerine test ve belge kalıpları dışarıdan incelenebilir. |
| [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) | Tam web oyun motoru alternatifi | **GEÇİŞ YAPMA** | Güçlü motor ama mevcut Three.js kodunun büyük bölümünü yeniden yazdırır. |
| [playcanvas/engine](https://github.com/playcanvas/engine) | Editörlü, web odaklı motor alternatifi | **GEÇİŞ YAPMA** | Sıfırdan proje için düşünülebilir; mevcut oyuna ek paket gibi kurulamaz. |
| [godotengine/godot](https://github.com/godotengine/godot) | Tam masaüstü oyun motoru alternatifi | **GEÇİŞ YAPMA** | Tarayıcı ES modül mimarisinden motor göçü anlamına gelir. |

## 4. Önerilen tek ilk pilot: glTF-Transform

Bu pilot bile Gemini ve kullanıcı onayı gelmeden yapılmamalıdır.

### Amaç

Bir adet büyük, ikincil modelin **kopyasında** kayıp yaratmadan dosya boyutu, yükleme süresi, GPU belleği ve üçgen/draw-call maliyetinin düşürülüp düşürülemeyeceğini ölçmek.

### Kesin sınırlar

- Orijinal `.glb` dosyasının üzerine yazma.
- İlk pilotta ana RVR/ASX, KAAN veya tüm araç filosunu topluca dönüştürme.
- `drive.mjs`, `vehicle-catalog.mjs`, fizik, rig veya ses kodunu değiştirme.
- Kaynak modelin lisans/attribution kaydını değiştirme veya kaybetme.
- Başarılı test olmadan optimize kopyayı katalogda aktif etme.

### Aşamalı pilot

1. Önce yalnızca `inspect` raporu üret; model değiştirilmesin.
2. Animasyonsuz ve daha az kritik tek bir araç kopyası seç.
3. Sırasıyla yalnızca güvenli dönüşümler denensin: `prune`, `dedup`; sıkıştırma ayrı deney olarak tutulsun.
4. Her deney farklı dosya adına yazılsın.
5. Model parça adları, node hiyerarşisi, kapı/tekerlek/direksiyon pivotları ve materyaller karşılaştırılsın.
6. Dosya boyutu, yükleme süresi, draw call, üçgen, FPS ve görsel fark kaydedilsin.
7. Kazanç anlamlı değilse araç projeden kaldırılarak paket bağımlılığı da geri alınsın.

### Kabul koşulları

- Mevcut bütün testler geçer.
- Tarayıcı konsolunda yeni hata/uyarı oluşmaz.
- Modelin node adları ve gerekli rig pivotları korunur.
- Görsel karşılaştırmada belirgin kalite kaybı olmaz.
- Boyut veya yükleme süresinde ölçülebilir kazanç vardır.
- Lisans ve kaynak bilgisi optimize türevin yanında korunur.

## 5. Rapier ancak şu koşulla yeniden değerlendirilsin

Rapier pilotu, araç fiziğini değiştirmek için değil; örneğin atölyede düşen aletler, sökülen parçalar veya bağımsız çevre nesneleri gibi mevcut sistemin henüz çözmediği tek bir durum için ele alınmalı.

Gemini aşağıdaki sorulara olumlu ve kanıtlı cevap vermeden kurulmasın:

- WASM ve ES modül yükleme biçimi mevcut yerel sunucuyla uyumlu mu?
- `@dimforge/rapier3d` mı, `@dimforge/rapier3d-compat` mı kullanılmalı?
- Paket sürümü sabitlenebilir mi?
- Fizik fixed timestep ve render interpolasyonu nasıl kurulacak?
- Mevcut `resolveVehicleStep()` ve `resolveRigidVehicleCollision()` ile görev sınırı açık mı?
- Yalnızca pilot nesnesini kaldırarak tamamen geri dönülebilir mi?

## 6. Güvenlik ve geri dönüş kapıları

Herhangi bir kurulumdan önce:

1. Kullanıcıdan görev/faz onayı alınmalı.
2. Projede Git bulunmadığı için Gemini, Git başlatma veya tarihli tam proje kopyası seçeneklerinden birini önermeli; uygulama ayrıca kullanıcı onayı beklemeli.
3. `package.json` ve `package-lock.json` için geri dönüş kopyası oluşturulmalı.
4. Başlangıç testleri çalıştırılıp sonuçları kaydedilmeli.
5. Bir pilot yalnızca bir bağımlılık veya bir araç içermeli.
6. Paket kurulumlarında sürüm sabitlenmeli; `latest` kullanılmamalı.
7. Üretim varlıkları üzerinde toplu veya yerinde dönüşüm yapılmamalı.
8. Başarısız pilotta eklenen paket, test dosyası ve üretilen kopyalar tam olarak kaldırılmalı.

## 7. Lisans kapısı

Kod deposunun MIT veya Apache-2.0 lisansı, oyundaki GLB modellerin ve dokuların lisans sorununu çözmez. Optimizasyon, bir varlığın kullanım hakkını değiştirmez. Her model için en az şu kayıt tutulmalı:

- Kaynak sayfası ve üretici/yükleyici
- İndirme tarihi
- Lisans adı ve lisans URL'si
- Ticari kullanıma izin
- Değişiklik yapma izni
- Atıf metni
- Orijinal dosya ile optimize türev arasındaki ilişki

Kaynağı veya lisansı kanıtlanamayan model, teknik olarak optimize edilse bile yayın paketine alınmamalı.

## 8. Gemini'ye kopyalanacak inceleme istemi

```text
Kepsut oyunu proje kökündeki GEMINI_REPO_ENTEGRASYON_ONAYI.md dosyasını ve belgede adı geçen mevcut dosyaları salt okunur incele.

Hiçbir paket kurma, hiçbir dosyayı değiştirme ve kod yazma. Önce belgedeki tespitlerin güncel kodla doğru olup olmadığını doğrula. Ardından her repo için ONAYLA / ERTELE / REDDET kararı ver.

Özellikle şunları denetle:
1. glTF-Transform gerçekten en düşük riskli ilk pilot mu?
2. Mevcut Chrome DevTools Protocol testleri nedeniyle Playwright şimdilik gereksiz mi?
3. Rapier mevcut özel drivetrain, collision, AI trafik ve uçuş modelleriyle hangi kesin sınırda kullanılabilir?
4. Recast/Yuka/ECS bugün gerçek bir darboğaz çözüyor mu, yoksa karmaşıklık mı ekliyor?
5. OpenGame'i ana projeye kurmama kararı doğru mu?
6. Lisans ve geri dönüş kapıları yeterli mi?

Yanıt biçimi:
- Önce tek paragraf yönetici kararı
- Sonra repo bazında karar tablosu
- Sonra yalnızca onayladığın ilk pilot için dosya bazlı, geri alınabilir uygulama planı
- Değiştirilmeyecek dosyalar
- Çalıştırılacak mevcut testler ve yeni kabul ölçütleri
- Riskler ve tam geri dönüş adımları

Eksik kanıt varsa kurulum önermek yerine “kanıt eksik” de. Kullanıcı ayrıca onay vermeden uygulamaya geçme.
```

## 9. Sonuç

Bugünkü mimari için öneri, yeni bir oyun motoru veya kapsamlı framework kurmak değildir. Öncelik sırası:

1. Three.js tabanını koru.
2. GLB yükünü tek model ve kopya dosya üzerinde ölçümlü optimize etmeyi değerlendir.
3. Mevcut testleri koru; Playwright'ı ihtiyaç doğmadan ekleme.
4. Rapier, Recast, Yuka ve ECS'yi ancak somut, ölçülmüş bir eksik için ayrı pilot olarak ele al.
5. OpenGame'i ana proje dışında incele; Kepsut mimarisini ona taşıma.

