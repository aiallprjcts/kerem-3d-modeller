# Kepsut Açık Dünya Oyunu — Vizyon Analizi ve Alt Model Uygulama Planı

> [!IMPORTANT]
> Bu belge, daha ekonomik/hızlı bir alt modele geçildiğinde modelin kod tabanını baştan keşfetmekle token harcamaması ve hiçbir mevcut testi kırmadan doğrudan nokta atışı geliştirme yapabilmesi için hazırlanmış **teknik uygulama spesifikasyonudur**.

---

## 1. Oyunda Yapılmak İstenen Asıl Vizyon (Büyük Resim)

Projedeki üretim notları ([Kepsut-uretim-promptu.md](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/Kepsut-uretim-promptu.md)), gerçek saha fotoğrafları (`Oyun Görselleri/`), Blender sahne betikleri ([build_park_sokak.py](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/build_park_sokak.py)) ve mevcut modüller incelendiğinde hedeflenen ürün şudur:

1. **Sokaktan Tanınabilir Kepsut Deneyimi:** Devasa ama jenerik bir harita yerine; **Kasapzade Mahallesi**, **Genişyol Caddesi**, **Zübeyde Hanım Caddesi**, **Kütahya–Balıkesir Yolu** ve **Kepsut Koop Avlusu** ekseninde oyuncunun sokağa baktığında *"Burası gerçekten Balıkesir Kepsut"* diyebileceği yaşayan bir ilçe simülasyonu.
2. **GTA Vice City Akıcılığı + Yerel Simülasyon Ruhu:** Araçla sürüş, durup araçtan inme (`F`), yaya olarak çevrede yürüme, kapı/kaput/bagaj etkileşimi (`G`/`H`/`B`), iç/dış ses katmanları ve anlamlı yerel görev döngüleri (Paralel Park, **Aras Kargo** esnaf/apartman dağıtımı, **Kepsut Koop** minibüs hattı, garaj modifiye).
3. **Kişisel ve Yerel Kimlik Referansları:**
   - **Ana Araç Referansı (`asx dış.jpg`, `asx iç dizaynı.jpg`):** Kullanıcının gerçek fotoğrafındaki beyaz **Mitsubishi ASX** (`17 KR 263` plaka, ön krom koruma demiri/bullbar, yan basamaklar, kokpitte sonradan takılmış mavi arayüzlü Android multimedya ekranı). Mevcut 3B model `Mitsubishi_RVR_2026_ES_FWD.glb` (ASX'in Kuzey Amerika ikizi RVR) olduğu için model farkı bilinçli yönetilmeli ve ASX aksesuarları/ekranı eklenti olarak sunulmalıdır.
   - **Kepsut Koop Kültürü (`20230814_165340.jpg`, `IMG_20260123_141504.jpg`):** Kırmızı daire içinde **K** logolu `KEPSUT KOOP.` minibüsleri (`10 R 7337`), trapez sac sundurma, inşaat iskeleli 3 katlı betonarme bina ve su birikintili/aşınmış kilit parke avlu.
   - **Çarşı Dokusu (`IMG_20250125_231114.jpg`, `IMG_20240929_143955.jpg`):** Çarşı caddesindeki **yelpaze/kemer desenli parke taşı + orta taş su oluğu**, sodyum sarı gece sokak aydınlatması, üst kat çıkmalı (cumba) apartmanlar, esnaf vitrinleri (*Kepsut Gayrimenkul*, *Poyraz Büfe + sarı meşrubat dolabı*, 7 gerçek *Eczane*, *Simel Kafe*) ve parktaki kırmızı tuğla pergolalar.

```mermaid
flowchart LR
  subgraph Harita["Kepsut Gerçek Harita Katmanı"]
    OSM["kasapzade.osm\n(Yollar, Binalar, 22 POI)"]
    SAT["kepsut-satellite.jpg\n(Zoom 18 GPS-Hizalı Ortofoto)"]
    ROADS["roads-realism.mjs\n(Asfalt, Kilit Parke, Yelpaze Taş, Kaldırım)"]
  end
  subgraph Araclar["Araç & Garaj Katmanı (vehicle-catalog.mjs)"]
    RVR["Mitsubishi RVR / ASX Donanımı"]
    CRAFTER["VW Crafter (Kepsut Koop Kaplaması)"]
    KODIAK["Kodiak C70 (Açık Kasa Kamyon)"]
    YETI["Skoda Yeti & VAZ-2101"]
  end
  subgraph Yasam["Yaşayan Kasaba & Görevler"]
    PARK["Paralel Park"]
    KARGO["Aras Kargo Adresli Teslimat"]
    KOOP["Kepsut Koop Hat Seferi & Kesintisiz Avlu"]
    NPC["Yayalar, Temizlik İşçisi, Yerel Trafik"]
  end
  Harita --> Yasam
  Araclar --> Yasam
```

---

## 2. Kırılmaz Test Sözleşmesi (Alt Model İçin Kırmızı Çizgiler)

> [!CAUTION]
> [check-drive.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/check-drive.mjs) ve [check-vehicles.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/check-vehicles.mjs) aşağıdaki DOM seçicilerini ve metin kalıplarını doğrudan `assert` eder. Bu ID'leri veya metin kalıplarını **değiştirme / silme**:

| Seçici / Özellik | Beklenen Değer / Kalıp | Test Dosyası |
|---|---|---|
| `#mission` (Kasapzade açılış) | `/paralel/` içermeli (`Altın çizgili alana paralel park et.`) | `check-drive.mjs:100` |
| `#mission` (Park bitişi) | `Park tamamlandı. R ile yeniden başla.` | `check-drive.mjs` |
| `#mission` (`/?alan=koop`) | `Avluda serbest sürüş` | `check-drive.mjs:217` |
| `#destination` (Serbest) | `/Kepsut Koop.*m/` ve yaklaşınca `E · Kepsut Koop avlusuna gir` | `check-drive.mjs:101, 259` |
| `#interaction` (`G` / `H` tuşu) | `Kapı açıldı` / `Kapı kapandı` ve `Kaput açıldı` / `Kaput kapandı` | `check-drive.mjs:238-249` |
| `#camera` | `Takip kamerası`, `Kokpit`, `Geri görüş`, `Yaya kamerası` | `check-drive.mjs:232, 251` |
| `#delivery` (`K` tuşu) | `/Koliler yüklendi/` | `check-drive.mjs:114` |
| `#vehicle` seçenekleri | `rvr`, `yeti`, `vaz`, `crafter`, `kodiak` ID'leri korunmalı | `check-vehicles.mjs:88` |
| `#minimap.hidden` | Kasapzade modunda `false` | `check-drive.mjs:102` |

---

## 3. Mevcut Ekran Görüntülerinde Tespit Edilen Acil Hatalar (Faz 1 — Bug Fix)

`shots/` klasöründeki gerçek tarayıcı çıktılarından ve kod incelemesinden tespit edilen 6 somut hata:

### Görev 1.1 — RVR Kokpit Ön Camının Sisli/Buzlu Kalması (`shots/rvr-cockpit.png`)
- **Dosya:** [vehicle-catalog.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/vehicle-catalog.mjs#L412-L416)
- **Kök Neden:** `rvrGlass = /^(Glass_F\d*|windshield_glass_f)$/i` deseni **mesh adına** göre yazılmış ama satır 414'te `materialMatches(material, config.glass)` yalnızca `material.name` kontrol ediyor. Bu yüzden kokpit modunda ön cam gizlenmiyor ve sahne gri bir sis perdesi arkasında kalıyor.
- **Kesin Çözüm:** Satır 414'ü hem `mesh.name` hem `material.name` eşleşecek şekilde güncelle:
  ```js
  const nameMatches = (text, pattern) => {
    if (!text) return false;
    pattern.lastIndex = 0;
    return pattern.test(text);
  };
  if (config.glass && (nameMatches(mesh.name, config.glass) ||
      materialsOf(mesh).some(material => nameMatches(material?.name, config.glass)))) {
    glass.push(mesh);
  }
  ```

### Görev 1.2 — Crafter ve Kodiak Kokpit Kameralarının Aracın Dışında Kalması (`shots/crafter-cockpit.png`, `shots/kodiak-cockpit.png`)
- **Dosya:** [vehicle-catalog.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/vehicle-catalog.mjs#L88-L106)
- **Kök Neden:** `normalize()` model merkezini (`center.z`) sıfırladığı için:
  - Crafter'da direksiyon (`i_SteeringWheel1_BAZA_2ZA`) normalize sonrası `d = 1.05`'in gerisinde kalıyor; kamera ön camın önüne çıkıyor. Ayrıca Crafter'ın ön cam materyali `glass` regex'ine tam girmeli.
  - Kodiak'ta (`yaw: Math.PI / 2`) göstergeler (`hp_cab_gauges`) normalize sonrası `z ≈ +1.9..2.2` civarındayken `cockpit: [4.20, 2.15, 0.50]` yazıldığı için kamera kamyon burnunun ~1.5 m önünde boşlukta duruyor.
- **Kesin Çözüm:**
  1. `prepareVehicle()` içinde kokpit referans düğümü varsa (`steeringNode` / `gaugeNode`), normalize sonrasında `boxCenter(refNode)` ölçülerek sürücü göz konumunu otomatik hesapla (ör. Crafter referans `i_SteeringWheel_DarkLeather` merkezinden `z - 0.42, y + 0.34`; Kodiak referans `hp_cab_gauges` merkezinden `z - 0.55, y + 0.22`).
  2. Sabit yedek değerleri de düzelt (`crafter` yaklaşık `[0.62, 1.56, 0.33]`, `kodiak` yaklaşık `[1.45, 2.14, 0.54]`) ve `check-vehicles.mjs` ile `shots/*-cockpit.png` alarak direksiyon + ön konsolun kadrajda olduğunu doğrula.

### Görev 1.3 — Skoda Yeti Bembeyaz Konsol / Direksiyon Parlaması (`shots/yeti-cockpit.png`)
- **Dosya:** [vehicle-catalog.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/vehicle-catalog.mjs#L31-L46)
- **Kök Neden:** `skoda_yeti_2010.glb` içindeki `Object_97..Object_102` parçalarının kullandığı `interior` materyali düz beyaz renkte geliyor ve `HemisphereLight` altında tamamen patlıyor.
- **Kesin Çözüm:** `VEHICLES` içindeki `yeti` tanımına `darkInterior: ['interior']` özelliği ekle; `prepareVehicle` içinde bu materyali klonlayıp rengini `#2b2f35`, `roughness: 0.82` yap.
- **Ek İyileştirme (Yeti Tekerlek Dönüşü):** `skoda-parts.txt`'de `Object_111..Object_117` (`tire` materyalli) ön (`y ≈ -119.9` ham → `+z`) ve arka (`y ≈ +136.7` ham → `-z`) aks gruplarına ayrılıyor; aks merkezlerinden pivotlayarak tekerlek dönüşünü etkinleştir.

### Görev 1.4 — Kodiak Çıplak Arka Şasi + Havada Plaka ve VAZ-2101 Çift Plaka (`shots/kodiak-out.png`, `shots/vaz-out.png`)
- **Dosya:** [vehicle-catalog.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/vehicle-catalog.mjs#L48-L108)
- **Kök Neden & Çözüm:**
  1. **Kodiak C70:** Şasi arkasında kasa olmadığı için hem çıplak görünüyor hem arka plaka boşlukta yüzüyor. `decorations` grubuna şasi üstüne oturan **ahşap tabanlı + metal yan kapaklı açık kamyon kasası** (`BoxGeometry` birleşimi, ~`2.35m × 0.65m × 4.1m`) ekle; arka plakayı kasa alt traversine sabitle ve `cargo` kolilerini bu kasanın içine yerleştir.
  2. **VAZ-2101:** Modelin kendi Sovyet plakası `Number_27` düğümünde (`Object_81`, materyal `Number`). `hideNodes: ['Number_27']` desteği ekleyerek orijinal plakayı gizle ve TR plakasını `plateY: 0.42` ile tampon üstü yuvaya hizala.
  - **Uyarı:** `vaz-parts.txt`'de `Wheel.001_34` 4 tekerleği tek birleşik mesh olarak tutuyor (`boyut 1.584m`). VAZ tekerleklerini tek pivot etrafında döndürmeye çalışma (aracın tamamı takla atar); `wheels: { mode: 'none' }` bırak veya yalnızca dikey zıplama efekti ver.

### Görev 1.5 — Yaya Ayaklarının Kaldırım İçine Gömülmesi ve Gövde Oranları (`shots/crafter-cockpit.png`)
- **Dosya:** [town-life.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/town-life.mjs#L136-L217) ve [drive.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/drive.mjs#L1017)
- **Kök Neden:** 3B kaldırımlar `0.10 m` yüksekliğinde üretildiği halde yayalar `y = 0.03` kotunda yürüyor; bacakların alt yarısı kaldırım kutusunun içinde kalıyor ve ten rengine yakın ceket rengi (`0x947057`) uzaktan şekilsiz kapsül gibi duruyor.
- **Kesin Çözüm:** Kaldırım rotalarındaki yayaların taban kotunu `y = 0.105` yap (karşıdan karşıya geçen yaya sokağa indiğinde yumuşakça yol kotuna `0.025` insin). `person()` kıyafet paletini ten renginden ayrışan net Anadolu sokak tonlarına (`lacivert, bordo, haki, koyu gri, kiremit`) çek ve omuz/yaka detayı ekle.

---

## 4. Kepsut Sokak ve Uydu Realizmi İyileştirmeleri (Faz 2 — Çevre ve Atmosfer)

### Görev 2.1 — Sürekli Şerit Kaldırım ve Bina Önü Tretuvar Dolgusu
- **Dosya:** [roads-realism.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/roads-realism.mjs#L418-L445)
- **Sorun:** Eğimli sokaklarda 4.2 metrelik ayrı `BoxGeometry` kaldırım parçaları testere dişi gibi köşeli çıkıntı yapıyor ve kaldırım ile bina duvarı arasında dar, bulanık uydu pikseli boşlukları kalıyor.
- **Çözüm:**
  1. Kaldırım ve bordürleri `makeRoadStrip` mantığıyla köşe noktaları birleştirilmiş **sürekli ekstrüde şerit (continuous mitered strip)** olarak üret.
  2. Merkeze yakın binaların (`center.length() < 240`) yola bakan cephelerinde bina tabanı ile kaldırım arasındaki `0.3m – 2.5m` boşluğu kapatan ince beton/taş **bina tretuvarı (`y = 0.04`)** oluştur.

### Görev 2.2 — Kepsut Çarşı Yelpaze Parke Taşı + Orta Su Oluğu (`IMG_20250125_231114.jpg`)
- **Dosya:** [roads-realism.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/roads-realism.mjs)
- **Çözüm:** `createRoadMaterials()` içine 3. bir kaplama olarak **Kepsut Çarşı Yelpaze Parke (`fanCobble`)** ekle:
  - Canvas üzerinde ortada açık gri boyuna su oluğu şeridi (`u = 0.47..0.53`), iki yanında iç içe yarım daire kemer yayları (`arc`) ve taş derzleri çiz.
  - `Genişyol Caddesi` / `Zübeyde Hanım Caddesi` (`tertiary` / çarşı içi `secondary` kolları) bu dokuyu kullansın; kaldırım kenarlarına aralıklı siyah-sarı taş mantar babalar (`bollard`) eklensin.

### Görev 2.3 — Türk İlçe Binaları, Kiremit Çatılar ve Gerçek OSM Kurum/Esnaf Tabelaları
- **Dosya:** Yeni modül `buildings-realism.mjs` (ve [drive.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/drive.mjs#L158-L228) içinden çağrı, [start-game.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/start-game.mjs) rotası)
- **Çözüm:**
  1. **Kiremit Çatı & Saçak Dokusu:** Düz tek renk üçgen çatılar yerine oluklu kızıl-kahve Marsilya kiremidi Canvas dokusu (`#8d4a38`..`#6e3729`), `0.35m` çatı saçağı çıkıntısı, tuğla bacalar ve bazı çatılarda Türkiye'ye özgü **güneş enerjili su ısıtma kollektörü + beyaz su deposu**!
  2. **Üst Kat Çıkmaları (Cumba) ve Dükkan Zemin Katları:** 2+ katlı binaların bir kısmında 1. kattan itibaren yola bakan cephede `0.45m` konsol çıkma, balkon korkuluğu ve zemin katta koyu alüminyum doğramalı esnaf vitrini + tente.
  3. **OSM'deki Gerçek 22 Kepsut Noktasının (POI) Otomatik Tabelalandırılması:** `kasapzade.osm` içindeki düğüm ve bina etiketlerini okuyarak gerçek konumlarına yerleştir:
     - **7 Eczane** (*Kepsut, Şifa, Filiz, Avcı, Kara, Esra, Elif Eczanesi*): Parlayan kırmızı-beyaz kare **E** panosu + cephe tabelası.
     - **Kamu & Eğitim:** *Kepsut Kaymakamlığı*, *Kepsut Devlet Hastanesi* (kırmızı H / Acil tabelası), *Oktay Koçman İlköğretim Okulu*, *Kepsut Anaokulu*, *Kepsut MYO*, *İlçe Emniyet Müdürlüğü*, *İlçe Jandarma Komutanlığı*, *İlçe Milli Eğitim*, *Kadastro* (önlerinde Türk bayrağı direği + kurumsal tabela).
     - **Esnaf & Sosyal:** *Simel Kafe*, fotoğraf referanslı *Kepsut Gayrimenkul* ve *Poyraz Market* (önünde sarı meşrubat dolabı), `amenity=place_of_worship` için **Cami kubbesi + ince minare**, `leisure=park` alanında `IMG_20240929_143955.jpg` referanslı **kırmızı tuğla pergolalar ve çam ağaçları**.

### Görev 2.4 — Gece Sodyum Sokak Aydınlatması ve Farlar
- **Dosya:** [roads-realism.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/roads-realism.mjs) ve [drive.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/drive.mjs)
- **Çözüm:**
  1. Sokak lambalarının altına zemine yapışık (`y = 0.032`) sıcak kehribar (`0xffb347`) additive/transparent dairesel **ışık havuzu (light pool decal)** koy; gece (`sunlight < 0.35`) opaklığını artır (SpotLight maliyeti olmadan 60 FPS gerçekçi gece sokağı verir!).
  2. Oyuncu aracına gece otomatik yanan (veya `L` tuşuyla açılan) ileri bakan `SpotLight` far çifti + kırmızı arka stop lambası parlaması ekle.

---

## 5. Araç Kimliği ve Oynanış Derinliği (Faz 3 — Görevler ve Yaşam)

### Görev 3.1 — Kullanıcının Fotoğrafındaki ASX Paketini RVR'ye Ekleme & Crafter Kepsut Koop Giydirmesi
- **Dosya:** [vehicle-catalog.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/vehicle-catalog.mjs) ve [drive.html](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/drive.html)
- **Çözüm:**
  1. **RVR / ASX Notu ve Donanımı:** Garajda araç açıklamasına *"Model: RVR 2026 (Fotoğraf referansı: 2014 ASX · 17 KR 263)"* bilgisini ekle. RVR için garaja **"ASX Koruma Demiri & Yan Basamak"** seçeneği (`bullbar` krom boru + yan basamak mesh'leri) ve kokpit orta konsoluna `asx iç dizaynı.jpg`'deki mavi arayüzlü **Android müzik ekranı** Canvas kaplaması ekle.
  2. **VW Crafter → Kepsut Koop Minibüsü:** Crafter'ın yan ve arka üst gövdesine `20230814_165340.jpg`'deki kırmızı daireli **KEPSUT KOOP.** ve Balıkesir Büyükşehir şeridi decal'lerini ekle.

### Görev 3.2 — Kepsut Koop Avlusunun Ana Haritaya Kesintisiz Gömülmesi
- **Dosya:** [drive.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/drive.mjs#L255-L273)
- **Çözüm:** `/?alan=koop` ayrı sayfasını test uyumluluğu için aynen koru; **ek olarak** Kasapzade ana sahnesinde `koopPin` çevresindeki uygun boşluğa `Park-Sokak.glb` modelini (gişe, trapez sac sundurma, iskeleli bina ve su birikintili parke zemin) doğrudan yükleyip yerleştir. Böylece oyuncu sayfa yenilemeden de sokaktan avluya girip park edebilir.

### Görev 3.3 — Adresli Aras Kargo & Kepsut Koop Durak Görevi + Park Etmiş Araçlar
- **Dosya:** [drive.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/drive.mjs#L737-L765)
- **Çözüm:**
  1. Aras Kargo teslimat noktalarını (`stops`) rastgele yol düğümü yerine gerçek isimlendirilmiş Kepsut POI'lerine bağla (ör. *"Teslimat: Şifa Eczanesi · 140 m"*, *"Teslimat: Simel Kafe · 95 m"* — `#delivery` içindeki `Koliler yüklendi` metnini koruyarak!).
  2. Crafter seçildiğinde isteğe bağlı **"Hat Seferi Başlat"** düğmesiyle 3 duraklı (*Kepsut Koop → Gençlik Merkezi → Devlet Hastanesi*) yolcu indirme-bindirme döngüsü sun.
  3. Çarşı caddesi kenarlarına düşük poligonlu 4–6 adet park etmiş yerli sedan/minibüs yerleştirerek `IMG_20250125_231114.jpg`'deki dolu cadde hissini ver.

---

## 6. Performans, Isınma ve Şarj Tüketimi (Faz 7 — Ölçümlü)

### Görev 7.0 — "Oyun dizüstü bilgisayarı aşırı ısıtıyor ve şarjı hızlı bitiriyor" teşhisi
- **Ölçüm aracı:** [check-perf.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/check-perf.mjs) — gerçek Chrome penceresinde (headless değil) 4 sn'lik pencerelerle FPS, `renderer.info.render.calls`, üçgen sayısı, piksel ölçeği ve gölge durumunu ölçer; sahne gruplarını mesh/üçgen bazında döker. `node check-perf.mjs`.
- **Ölçülen makine:** AMD Radeon tümleşik GPU (ANGLE/D3D11), `devicePixelRatio = 1.5`, 1680×1120 ekran.
- **Teşhis (optimizasyon öncesi):**

| Ölçüt | Değer | Yorum |
|---|---|---|
| Kare/sn | **23** | Oyun 60 FPS hedefinin çok altında, GPU sürekli tam yükte → yüksek ısı ve şarj tüketimi |
| Çizim çağrısı (kare başına) | **2006** | Sürücü/CPU darboğazı; hedef < 300 |
| Sahnedeki mesh | 1477 | Tek başına R34 aracı **781 mesh** getiriyordu |
| İç çözünürlük | 2520×1680 (ölçek 1.5) | Kare başına 4.2 MP PBR + gölge gölgelendirme |
| Gölge geçişi | açık, 1024², 23 gölge nesnesi | Etkisi ~%5–10 (kapatmak tek başına çare değil) |
| `?olcek=1` denemesi | 37 FPS | Piksel yükü en büyük tek etken |

- **Kök neden:** (1) kare hızının sınırsız üretilmesi, (2) 1.5 piksel ölçeğinde 4.2 MP doldurma, (3) ayrıntılı GLB aracın her parçasının ayrı çizim çağrısı olması (781 çağrı).
- **Çözüm:**
  1. **Sabit parça birleştirme** — [vehicle-catalog.mjs](file:///c:/Users/abkfa/OneDrive/Belgeler/Kerem%203d%20modeller/vehicle-catalog.mjs) içine `mergeStaticMeshes()`: animasyonlu düğümler (kapı, kaput, bagaj, tekerlek pivotu, direksiyon, ibre, camlar) `userData.dynamic` ile korunur; kalan tüm parçalar en yakın dinamik ataya göre malzeme başına tek mesh'te birleşir. R34 **781 → 52** mesh.
  2. **Çözünürlük ölçeği 1.0 + uyarlanabilir düşürme** — `drive.mjs`: varsayılan piksel oranı `min(devicePixelRatio, 1)`, kare süresi 90 karelik pencerede 26 ms'yi aşarsa sırayla 0.85 → 0.75 → 0.62'ye inilir, en altta hâlâ yavaşsa gölgeler kapanır. Açılıştaki yükleme takılmaları sayılmaz.
  3. **Kare hızı sınırı** — varsayılan 60 kare/sn (`?fps=0` sınırsız, `?fps=30/45/…` ile ayarlanabilir). `paintAt` sayacı birikimli ilerlediği için 144 Hz panelde de ortalama 60 kare/sn tutar; 120/144 Hz panellerde boşa üretilen kareler kesilir.
  4. **Mini harita ayırma temizliği** — `drawMap()` içindeki kare başına `subtract/dot/clone` nesne üretimi yerine sabit `mapScratch` vektörleri kullanılır (GC duraklamaları azalır).
  5. **HUD göstergesi** — `#performance` satırı `"60 kare/sn · ölçek 1.00"` biçiminde canlı durum basar.
- **Sonuç (aynı makine, aynı sahne, `node check-perf.mjs`):**

| Ölçüt | Önce | Sonra |
|---|---|---|
| Kare/sn | 23 (sınırsız üretim) | **46–54** (60 kare/sn sınırı içinde; GPU'ya bağlı) |
| Kare süresi | 43 ms | **19–21 ms** (gölge kapalı 18,5 ms) |
| Çizim çağrısı | 2006 | **521** |
| Sahnedeki mesh | 1477 | **748** (R34: 781 → 52) |
| İç çözünürlük | 2520×1680 (4,2 MP) | 1680×1120 (1,9 MP), gerekirse 0,85× |
| Gölge | açık | açık (yalnızca en düşük kademede kapanır) |

- **Kalan darboğaz:** kare başına ~1,2 M üçgen (R34 266 k, gerisi kasaba) tümleşik GPU'yu 19–21 ms'de tutuyor; bu yüzden 60 kare/sn sınırına her sahnede ulaşılamıyor. Daha da serin çalışması için `?olcek=0.75` (0,75× piksel) veya `?fps=30` kullanılabilir; çizim çağrısı sayısı artık sorun değil (521).

- **Doğrulama:** `node check-perf.mjs` (yukarıdaki tablo), `node check-drive.mjs` (park/avlu/kapı-kaput testleri, sıfır konsol hatası), `node check-rig.mjs` (194 grup, 49 hareketli grup — tekerlek/kapı pivotları birleştirmeden sonra da dönüyor), `node check-vehicles.mjs` (`shots/r34*.png` görsel kontrolü).
- **Kullanıcı ayarları:** `/?olcek=1.5&fps=0` → en yüksek kalite/sınırsız kare (eski davranış); `/?olcek=0.75&fps=30` → en serin ve en uzun pil ömrü.

---

## 7. Alt Model İçin Uygulama Sırası ve Doğrulama Komutları

Alt model her fazı **tek tek** bitirip doğrulamalı, hepsini tek seferde yazmamalıdır:

1. **Faz 1'i uygula** (`vehicle-catalog.mjs`, `town-life.mjs`, `drive.mjs` içindeki 5 görsel/kamera hatası).
   - **Doğrulama:**
     - `node --check vehicle-catalog.mjs; node --check town-life.mjs; node --check drive.mjs`
     - `node check-drive.mjs` (Sıfır hata ile geçmeli)
     - `node check-vehicles.mjs` çalıştırıp `shots/rvr-cockpit.png`, `shots/crafter-cockpit.png`, `shots/kodiak-cockpit.png`, `shots/yeti-cockpit.png`, `shots/kodiak-out.png`, `shots/vaz-out.png` görsellerini `read_file` ile bizzat gözle kontrol et!
2. **Faz 2'yi uygula** (`roads-realism.mjs` sürekli kaldırım + yelpaze taş + gece ışık havuzları, yeni `buildings-realism.mjs` kiremit çatılar + 22 gerçek Kepsut POI tabelası + park pergolaları).
   - **Doğrulama:** `node check-drive.mjs` + yeni oyun içi ekran görüntüsü kontrolü.
3. **Faz 3'ü uygula** (ASX bullbar & Android ekran, Crafter Kepsut Koop giydirmesi, kesintisiz Koop avlusu, adresli Aras Kargo teslimatları).
   - **Doğrulama:** `KEPSUT_DELIVERY_TEST=1 node check-drive.mjs` ve `node check-drive.mjs`.
