# 🏛️ KEPSUT AÇIK DÜNYA — KALİTE OFİSİ, GÖREV ETİKET SİSTEMİ VE İLK TARAMA RAPORU

> **Durum:** Aktif Kalite Denetim Sözleşmesi  
> **Genel Vizyon İlerlemesi:** `████████████████░░░░ %82` *(Faz A–F tamamlandı & kanıtlandı; sıradaki Faz G: Tamir Atölyesi & Usta Sesli Arıza Teşhis Oynanışı + Gerçek DEM Eğim)*  
> **Temel Kural:** *Gözle (ekran görüntüsüyle) ve sayısal ölçümle kanıtlanmamış hiçbir özellik "tamamlandı" sayılamaz. Uygulama koduna geçmeden önce kullanıcıya Görev Etiketi sunulur ve onay alınır.*

---

## 1. ZORUNLU GÖREV ÖNCESİ ETİKET SİSTEMİ (HER ADIMDAN ÖNCE VERİLECEK)

Bundan sonra herhangi bir kodlama veya veri üretim görevine başlamadan önce sohbette **zorunlu olarak** aşağıdaki etiket kartı paylaşılacak ve onay beklenecektir:

```markdown
🏷️ **GÖREV ETİKETİ — [Faz Kodu: Görev Adı]**
- 🧠 **Önerilen Model:** [Gemini 4 Carbon / Claude Opus 5.5 / Gemini 3.8 Flash]
- ⚙️ **Önerilen Efor Seviyesi:** [Low / Medium / High] — *(Gerekçe: ...)*
- ⏱️ **Tahmini Süre:** ~[X–Y] dakika
- 🪙 **Tahmini Token Maliyeti:** ~[X–Y] bin token *(bağlam + doğrulama turları dahil kaba tahmin)*
- 🛠️ **Yapılacak İyileştirmeler:**
  1. ...
  2. ...
- 📸 **Kanıt & Kabul Kriteri:** [Hangi açıdan ekran görüntüsü + hangi otomatik test]
- 📊 **Genel İlerleme:** `%Mevcut` ➔ `%Hedef`
```

### Model & Efor Seçim Rehberi (Token Tasarrufu İçin)
| İş Türü | Önerilen Model | Efor | Neden? |
|---|---|---|---|
| **3B Çarpışma Matematiği, Kamera/Rig Kalibrasyonu, DEM Topoğrafya, Çoklu Araç Mimarisi, Ses Sentez/Teşhis Motoru** | **Gemini 4 Carbon** veya **Claude Opus 5.5** | **High** (veya net planda **Medium**) | Uzamsal vektör matematiği, OBB kesişimleri ve WebAudio DSP sentezinde küçük modeller kör noktalar bırakır. |
| **Tanımlı Bina/Tabela Yerleşimi, Ağaç Varyasyonları, Görev Metinleri, UI Düzenlemeleri** | **Gemini 3.8 Flash** | **Medium** | Şablon ve koordinatlar belli olduğunda çok hızlı ve düşük token maliyetlidir. |
| ** Basit Metin/Renk Ayarı, Sunucu Başlatma, Test Koşturma** | **Gemini 3.8 Flash** | **Low** | Minimum maliyet ve anlık yanıt sağlar. |

---

## 2. KALİTE OFİSİ (QA MOTORU) — 10 DENETİM DİSİPLİNİ

Kalite Ofisi yalnızca kullanıcının söylediklerini değil, oyuncunun fark etmeden rahatsız olacağı gizli kusurları da yakalamak için her teslimde şu **10 ekseni** tarar:

1. **Fizik ve Çarpışma Bütünlüğü:** Araç–bina (OBB vs çokgen kenarı), araç–araç, araç–yaya, yaya–bina çarpışmaları; duvara sürtünerek kayma (wall-sliding); tünel etkisi (yüksek hızda duvar delme) kontrolü.
2. **Araç Mühendisliği ve Kokpit Ergonomisi:** Her araçta sürücü göz hizası, ön cam şeffaflığı, dönen direksiyon simidi, çalışan göstergeler, doğru ölçekli tekerlek dönüş/dümenleme eksenleri, kapı/kaput/bagaj menteşe noktaları.
3. **Harita, Topoğrafya ve GPS Sadakati:** Uydu ortofotosu ile OSM yol/bina hizası, gerçek rakım/yokuş (DEM) geçişleri, yol–bina çakışmalarının giderilmesi, OSM `node` + `way` + `relation` tam okunması.
4. **Sokak Görünümü (Street View) Atmosferi:** Fotogerçekçi cephe dokuları (tuğla, sıva, doğrama, vitrin, kepenk), gerçek güneş gölgeleri (`shadowMap`), ortam kapanımı, ufukta Çataldağ/Alaçam silüeti, sodyum sarı gece sokak aydınlatması.
5. **Ekolojik ve Yerel Kimlik Doğruluğu:** Kepsut iklimine uygun ağaçlar (çınar, kızılçam/karaçam, selvi, zeytin), kiremit çatılar, güneş enerjisi depoları, gerçek kurum/eczane/esnaf tabelaları.
6. **Akustik Birebirlik ve Usta Teşhis Altyapısı:** Her motor tipine özgü ses sentezi/örneklemesi (benzinli SUV, turbo dizel minibüs, ağır dizel kamyon, karbüratörlü klasik), vites geçişi, balata/havalı fren, asfalt vs kilit parke lastik sesi ve **tamirhane arıza teşhis katmanları**.
7. **GTA Açık Dünya Etkileşimi:** Sahnedeki tüm araçlara yürüyüp binme/inme (`F`), bırakılan aracın yerinde kalması, akan yerel trafik.
8. **Yaya Hareket Kabiliyeti:** Yürüme, `Shift` koşma, `Space` zıplama + yerçekimi, `C` eğilme/çömelme, bank/tabureye `E` oturma/kalkma, kaldırım kotu (`y`) uyumu.
9. **Performans ve Bellek Sağlığı:** Draw call sayısı (geometri birleştirme / `InstancedMesh`), doku boyutu bütçesi, 60 FPS akıcılık, araç değiştirirken GPU bellek sızıntısı olmaması.
10. **Görsel Kanıt Doğrulaması:** Eklenen her parça (bullbar, logo, tabela, ekran, kokpit) tam o açıdan çekilmiş ekran görüntüsüyle doğrulanmadan raporlanamaz.

---

## 3. GELİŞTİRİLMİŞ ANA ÜRETİM PROMPTU (v2.0 — Tam Vizyon)

> *"Kepsut Sürüşü projesini; Balıkesir Kepsut ilçesinin (Kasapzade Mahallesi, Çarşı/Genişyol Caddesi, Kepsut Koop Avlusu ve Kütahya–Balıkesir Yolu) sokaklarında gezerken gerçek bir harita/sokak simülasyonundaymış hissi veren, GTA tarzı özgür araç değiştirme ve zengin yaya hareketlerine sahip, yaşayan bir açık dünya ve araç ustalığı oyununa dönüştür.*
> *Coğrafyada gerçek DEM rakım/yokuş verisini, uydu ortofotosunu, Mapillary açık sokak referanslarını ve Kepsut bitki örtüsünü (çınar, çam, selvi, zeytin) kullan; cepheleri düz renk yerine fotogerçekçi Türk ilçe dokuları, gerçek gölgeler ve tüm OSM kurum/eczane/esnaf tabelalarıyla inşa et.*
> *Sahnedeki tüm araçları (Mitsubishi RVR/ASX 17 KR 263 donanımlı, VW Crafter Kepsut Koop minibüsü, Skoda Yeti, VAZ-2101, Chevrolet Kodiak kasalı kamyon, E30) fiziksel olarak dünyada bulundur ve hepsine inip binilebilir yap; tüm kokpit kameralarını, cam şeffaflıklarını ve dönen direksiyonları modele özgü kalibre et.*
> *Yaya moduna koşma, zıplama, eğilme ve oturma ekle. Ses motorunu her aracın motor karakteristiğine (atmosferik benzinli, TDI dizel, ağır kamyon dizeli, klasik karbüratörlü), vites geçişlerine, fren/lastik/parke taşı zemin seslerine ve ileride kurulacak Tamir Atölyesi'nde ustanın sesten arıza teşhis edebileceği parametrik arıza ses katmanlarına göre baştan kurgula. Her adımı Kalite Ofisi kanıt protokolüyle doğrula."*

---

## 4. KALİTE OFİSİ İLK TAM TARAMA RAPORU (KANITLI MEVCUT DURUM)

Kod tabanı, `kasapzade.osm`, `kasapzade-mapillary.json` ve `shots/` altındaki 15 ekran görüntüsü salt-okunur denetim betikleriyle taranmış ve aşağıdaki **kanıtlı bulgular** tespit edilmiştir:

### 🔴 P0 — Kritik Fizik, Çarpışma ve Kamera Hataları (Oyunu Kıranlar)

1. **[P0-ÇARPIŞMA] Araçların Binaların İçine Geçmesi (3 Ayrı Kök Neden Kanıtlandı):**
   - **Kanıt 1 (`drive.mjs:920`):** Çarpışma kontrolü yalnızca 9 ayrık noktayı (`[-halfLength, 0, halfLength] × [-halfWidth, 0, halfWidth]`) test ediyor. Yapılan matematiksel simülasyonda bir bina köşesinin bu noktaların arasına girdiği **300 farklı açı/konumda** bina duvarının aracı boydan boya deldiği kanıtlandı.
   - **Kanıt 2 (`kasapzade.osm`):** OSM yol orta çizgileri sabit genişlikle (`5.4m–9.6m`) büyütüldüğü için **707 binanın 78'i** doğrudan yol kaplamasının içine taşıyor.
   - **Kanıt 3 (`drive.mjs:925`):** Çarpışma anında `speed = 0` yapılarak araç duvara yapıştırılıyor; teğet kayma (wall-sliding) olmadığı için oyuncu köşede kilitleniyor veya dönüş açısıyla içeri sızıyor.
   - **Çözüm:** 2B Yönlü Kutu – Çokgen Kenarı (OBB vs Segment) kesişim testi + duvar normali boyunca kayma tepkisi (sliding response).

2. **[P0-KOKPİT] 5 Araçta Direksiyon, Kabin ve Ön Cam Hataları:**
   - **Sabit Direksiyonlar:** Hiçbir araçta direksiyon simidi `steering` açısıyla dönmüyor!
   - **Kodiak C70 (`shots/kodiak-cockpit.png`):** Kokpitte kamyonun kendi kabini (`hp_cab`) kayboluyor; havada asılı siyah bir ayna ve sonradan konulmuş gri kutu konsol sokağın ortasında yüzüyor. Ayrıca dış görünümde (`kodiak-out.png`) arka şasi çıplak ve arka plaka havada asılı.
   - **VW Crafter (`shots/crafter-cockpit.png`):** Kamera `[0.38, 1.48, 0.34]` koltuğun arkasında kaldığı için sürücü koltuğunun siyah başlığı direksiyonu tamamen kapatıyor.
   - **Skoda Yeti (`shots/yeti-cockpit.png`):** `interior` materyali boyanmadığı için direksiyon ve konsol bembeyaz parlıyor.
   - **Mitsubishi RVR (`shots/rvr-cockpit.png`):** Ön camdaki gri sis/buğu hâlâ duruyor (ikincil cam/tavan materyali gizlenmiyor). Ayrıca eklenen Android ekran konsolun arkasında gömülü kaldığı için kokpitte hiç görünmüyor.
   - **VAZ-2101 (`shots/vaz-out.png`):** Orijinal Sovyet plakası (`Number_27`) gizlenmediği için TR plakasıyla üst üste çift plaka görünüyor.

### 🟠 P1 — Açık Dünya Oynanış, GTA Araç Değiştirme ve Yaya Hareketleri

3. **[P1-GTA-ARAÇLAR] Dünyada Çoklu Binilebilir Araç Olmaması:**
   - **Kanıt (`drive.mjs:417, 702`):** Sahnede yalnızca tek bir oyuncu aracı (`car`) var; diğer araçlara sadece Garaj menüsünden geçilebiliyor. `SCENERY` araçları (`bmw-e30`, `coffee-truck`) ve çöp kamyonu ise statik/scriptli dekor; yanına gidip `F` ile binilemiyor. Araç–araç çarpışması da yok.
   - **Çözüm:** Tüm araç tiplerini dünyada gerçek park/durak noktalarında bağımsız `VehicleInstance` nesneleri olarak spawn etmek; yaya modunda en yakın araca (< 3.5m) `F` ile binip kontrolü devralmak ve araç–araç OBB çarpışması eklemek.

4. **[P1-YAYA] Yaya Koşma, Zıplama, Eğilme, Oturma ve Kaldırım Kotu Eksikliği:**
   - **Kanıt (`drive.mjs:935-956`, `shots/crafter-out.png`):** Yaya yalnızca `2.75 m/s` sabit hızla ve `y = 0.025` sabit yüksekliğinde yürüyor; NPC yayaların bacakları `0.10m` kaldırımın içine gömülüyor.
   - **Çözüm:** `Shift` koşma (`5.6 m/s`), `Space` zıplama (`vy` + yerçekimi + kaldırım/basamak kotu `groundHeightAt(x,z)`), `C` eğilme/çömelme, bank/dükkan önü noktalarında `E` oturma/kalkma durumu.

### 🟡 P2 — Ses Karakteristiği, Tamirhane Teşhis Altyapısı, Topoğrafya ve Street View Hissi

5. **[P2-SES] Tek Tip Sentez Ses ve Eksik Fiziksel Ses Katmanları:**
   - **Kanıt (`town-life.mjs:251-360`):** Tüm araçlar aynı osilatör dizisini kullanıyor. Vites geçiş sesi, fren balata/ABS/havalı fren sesi, kilit parke derz tıkırtısı ve lastik kayma sesi hiç yok.
   - **Çözüm (`vehicle-audio.mjs`):**
     - Araç bazlı motor profilleri: `rvr` (4 silindir benzinli SUV), `yeti` (turbo benzinli), `vaz` (karbüratörlü klasik 4 silindir), `crafter` (2.0 TDI dizel vuruntusu + turbo ıslığı), `kodiak` (ağır hacimli dizel + havalı fren tahliyesi `psshh`).
     - Fiziksel olay sesleri: Vites değişiminde devir kesme + şanzıman sesi, frende balata sürtmesi + sert frende lastik kızaklama, zemin tipine göre (`asphalt` / `cobble` / `fanCobble` / `dirt`) ayrı lastik yuvarlanma filtresi, kapı/kaput/el freni mekanik sesleri.
     - **Tamir Atölyesi Usta Teşhis Kancaları (`faultProfile`):** Kayış ciyaklaması, enjektör/subap vuruntusu, tekerlek bilyası uğultusu, egzoz kaçağı ve rölanti dalgalanması üreticileri.

6. **[P2-HARİTA-DOĞA] Sıfır Eğim (`y=0`), Lolipop Ağaçlar ve Eksik OSM Nokta Tabelaları:**
   - **Kanıt:** Python taramasında OSM'deki **7 Eczanenin 0'ının** ve **2 Akaryakıt İstasyonunun 0'ının** sahneye eklendiği (`node` etiketleri okunmadığı için) kanıtlandı. Ağaçlar tek küre (`IcosahedronGeometry`), zemin tamamen düz (`y=0`) ve gerçek gölge (`shadowMap`) kapalı.
   - **Çözüm:**
     - Gerçek Kepsut rakım verisiyle (`~70m` Simav Çayı ovası – `~88m+` merkez/yamaç geçişi) yumuşak 3B arazi eğimi ve yokuşta motor yükü/geri kayma fiziği.
     - Kepsut iklimine özgü çok katmanlı ağaç modelleri (Çınar, Kızılçam/Karaçam, Selvi, Zeytin).
     - OSM `node` POI'lerinin tamamının (7 Eczane, 2 Benzinlik) en yakın bina cephesine/yol kenarına yerleştirilmesi.
     - Fotogerçekçi bina cephe dokuları + `shadowMap` güneş gölgeleri + Çataldağ/Alaçam ufuk silüeti + `kasapzade-mapillary.json` (53 gerçek Kepsut sokak karesi) ile ana cadde kalibrasyonu.

---

## 5. ÖNERİLEN UYGULAMA YOL HARİTASI (FAZLAR VE TAHMİNİ MALİYET)

| Faz | Kapsam | Önerilen Model & Efor | Tahmini Süre | Tahmini Token | İlerleme Etkisi |
|---|---|---|---|---|---|
| **Faz A** | **Bina Çarpışma Motoru (OBB + Wall-Slide) & Yol-Bina Çakışma Temizliği** | Gemini 4 Carbon · High | 25–35 dk | ~220–350K | `%16 ➔ %28` |
| **Faz B** | **5 Araç Kokpit, Dönen Direksiyon, Ön Cam, Kasa/Plaka/ASX Görsel Kanıtlı Tamir** | Gemini 4 Carbon · Medium/High | 30–40 dk | ~250–400K | `%28 ➔ %42` |
| **Faz C** | **GTA Çoklu Binilebilir Araç Sistemi + Yaya Koşma/Zıplama/Eğilme/Oturma** | Gemini 4 Carbon · High | 35–45 dk | ~280–450K | `%42 ➔ %58` |
| **Faz D** | **Araçlara Özel Ses Motoru (Vites, Fren, Parke Lastik) + Tamirhane Arıza Ses Altyapısı** | Gemini 4 Carbon · Medium/High | 30–40 dk | ~220–350K | `%58 ➔ %72` |
| **Faz E** | **Gerçek Kepsut Topoğrafyası (Yokuş/Rampa DEM) + Çınar/Çam/Selvi/Zeytin Ağaçları** | Gemini 4 Carbon / Flash · Medium | 25–35 dk | ~200–320K | `%72 ➔ %85` |
| **Faz F** | **Street View Atmosferi: Fotogerçekçi Cephe Atlasları, Gerçek Gölgeler, 7 Eczane + Benzinlik + Mapillary Kalibrasyonu** | Gemini 3.8 Flash / Carbon · Medium | 30–45 dk | ~250–380K | `%85 ➔ %95` |
| **Faz G** | **Tamir Atölyesi & Usta Sesli Arıza Teşhis Oynanışı (Faz 2 Vizyon Bağlantısı)** | Gemini 4 Carbon · High | 40–60 dk | ~300–500K | `%95 ➔ %100` |
