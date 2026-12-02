# AGENT MCP GUIDE — Ek çalışma notları
Tarih: 29 Kasım 2026
Statü: Kullanıcı tarafından aktarılan önceki görüşme notları. Ana proje mimarisi veya bağlayıcı ajan talimatı değildir; mevcut kararların üzerine yazmaz. Teknik iddialar, model adları, fiyatlar ve kotalar bağımsız doğrulanmamıştır.

## 2. Donanım envanteri ve görev dağılımı
### 2.1 Baba — ana 3D üretim istasyonu
Huawei MateBook 14/16, AMD Ryzen, 16 GB RAM, dahili GPU; harici GPU yok. Blender + Blender MCP ile modelleme, sahne/harita, mesh separation, pivot/origin ve dokulama; temiz GLB varlıklarını GitHub'a aktar.
Isınmayı azaltmak için mümkünse blender -b (MCP uyumluluğu test edilmeli); arayüz gerekirse Solid görünüm, Rendered/Material Preview değil; dengeli güç planı.

### 2.2 Oğul — oyun motoru, fizik ve kodlama
Eski Lenovo, Dual Core, 6 GB RAM, dahili GPU. Godot + Godot MCP + Google Antigravity ile araç fiziği, süspansiyon, çarpışma, sahne ve kod; GitHub'dan GLB modellerini çekip entegre et.
Alternatifler: Spline, PlayCanvas, Tinkercad; Antigravity + HTML5/Three.js; Parsec veya RustDesk ile ana bilgisayara uzak erişim.

### 2.3 Ortak GitHub akışı
GitHub iki bilgisayarın ortak köprüsü. Önceki tercih Unity yerine ücretsiz/açık kaynak Blender + Godot; Unity'nin donanım yükü ve eksen/materyal uyumu kaygıları.
- raw_models/: ham .blend; Godot proje ağacı içindeyse .gdignore ile taramayı engelle. Bu dosya Git indirmesini engellemez.
- godot_project/assets/models/: yalnızca optimize edilmiş .glb.
Bu klasörler öneridir; mevcut depo yapısını değiştirmez.

## 3. Teknik soru ve cevap notları
### 3.1 MCP kalite farkı
Hem model yeteneği hem araç uzmanlığı etkiler. Blender MCP geometri, sahne ve doku; Godot/Unity MCP oyun fiziği, kamera, UI ve sahne hiyerarşisi. Blender Python ve Unity C# eğitim verisi avantajı olabileceği, Godot 4 ile Godot 3 API karışabileceği konuşuldu. Godot Node yapısı ajanlar için elverişli.
### 3.2 Lokal ve bulut
RunPod, Paperspace, AWS gibi uzak GPU seçenekleri. Önceki görüşmede eşdeğer koşullarda aynı ürün kalitesi, saatlik 0.40–1.50 USD tahmini, uzak görüntü sıkıştırması/gecikmesi ve lokal çevrimdışı çalışma/dosya erişimi avantajı belirtildi. Bunlar garanti veya güncel fiyat değildir; lokal gecikme de sıfır değildir.
### 3.3 AI araçları ve MCP
Claude Code Web ve Codex Cloud geçici Linux çalışma ortamları; Antigravity ve Gemini CLI lokal kullanım. Önceki görüşmede bulut ortamlarının GPU sınırlaması vurgulandı. MCP sahne, ışık, çakışma, arayüz ve konsol geri bildirimi açısından faydalı. MCP zorunlu değildir; CLI, betikler, ekran görüntüsü ve testlerle de kaliteli oyun geliştirilebilir. Araçların güncel bulut/GPU hakları doğrulanmalı.
### 3.4 Logo
Önce 2D SVG tasarımı, ardından Blender'da extrude, bevel ve materyal. Sıfırdan 2D logo için Blender MCP tercih edilmez.
### 3.5 Fotoğraftan 3D
Meshy AI, Hyper3D Rodin, Tripo3D ayrı üretim modelleri/servisleridir; Blender MCP entegrasyonları bunların API'lerini kullanabilir. Hugging Face TripoSR ve InstantMesh Spaces seçenekleri; önceki görüşmede ZeroGPU için hesaplı 5 dk/gün, hesapsız 2 dk, 10–15 sn/model ve 15–25 model/gün tahminleri verildi. Bunlar doğrulanmamış ve değişken kota tahminleridir. Alternatifler Meshy AI, Sloyd AI, SupaVoxel. GLB dışa aktarımı ve Blender temizliği.
### 3.6 Blender + Godot / Unity
Önceki görüşmede indie ve orta ölçekli oyunların %95'inde benzer kalite iddiası; Hollow Knight, Cuphead, Among Us, Fall Guys, Subnautica, Cities: Skylines örnekleri; büyük ölçekli Escape from Tarkov ve Genshin Impact için AAA ekosistem/optimizasyon zorlukları belirtildi. Yüzdeler ve birebir kalite eşitliği doğrulanmış ölçümler değildir. Kalite ekip, kapsam, donanım, motor ve optimizasyona bağlıdır.
### 3.7 Direksiyon ve sinyal kolu
Blender: SteeringWheel objesini sinyal kollarından ayır, origin/pivot'u göbeğe hizala, scale/rotation uygula ve GLB dışa aktar. Godot: SteeringWheel düğümünü lokal ekseninde ön tekerlek açısıyla orantılı döndür. Sinyal kolları sabit kalmalı. VehicleBody3D/VehicleWheel3D ile süspansiyon, hızlanma/fren ağırlık transferi, viraj yatması, asfalt/toprak/buz sürtünmesi ve drift hedeflenir; gerçekçilik otomatik garanti edilmez, test ve ayar gerekir.

## 4. Model seçimi ve kota
Önceki görüşmenin 29 Kasım 2026 tarihli kademeli model tercihi:
- Rutin kod/sahne: Gemini 4 Neon veya yeterliyse Gemini 2.5 Pro / Claude Sonnet 4.5–5.5.
- İki başarısız deneme sonrası zor geometri, pivot, eksen ve fizik: Claude Fable 5.2 veya Gemini 4 Carbon.
- Önceki notta Claude 3.7 Sonnet, Claude 4 ve Gemini 2.5 Pro'nun yeni nesillerle yer değiştirdiği ifade edildi.
Model isimleri, sürümler, erişim ve kotalar doğrulanmamıştır; kullanmadan önce sağlayıcı kataloğunu kontrol et. Esas strateji rutin işte ekonomik model, zor işte daha güçlü modele yükseltmedir.

Bu belge yalnızca ek referanstır. Ana iskelet, mevcut kod, diğer repolar ve ajan ayarları değiştirilmemiştir.
