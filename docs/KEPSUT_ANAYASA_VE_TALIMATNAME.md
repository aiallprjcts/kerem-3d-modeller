# Kepsut — Tek Sayfalık Anayasa ve Güncellenmiş Talimatname

> **Durum:** Aktif Çalışma Sözleşmesi · **Sürüm:** 2.0  
> **Kapsam:** Three.js oynanabilir vitrin + Godot 4.7.2 (Jolt Physics) geçişi + Tüm ajanlar (üst ve alt modeller)

---

## BÖLÜM 1 — KEPSUT ANAYASASI (HER AJANIN İLK OKUYACAĞI TEK SAYFA)

1. **Oyunun Özü:** Büyükşehirlerde başkasının yanında çalışmış bir usta Kepsut'a döner, dedesinden kalan su almış eski atölyeyi temizleyip yeniden açar. Niş ve uygun fiyatlı araçları bulur, arızalarını sesten ve belirtiden teşhis eder, onarır ve piyasaya kazandırır.
2. **Sanat Yönü ("Sıcak Öğleden Sonra Gerçekçiliği"):** Saat 16:30 altın sarısı güneşi, uzun gölgeler, toz ve pamuk lifi parçacıkları, gerçek Kepsut fotoğraflarından (`Oyun Görselleri/`) gelen ham beton/tuğla/kiremit dokusu ve ufukta Çataldağ/Alaçam silueti. Oyuncak pastel görünüm yasaktır.
3. **Ses ve 5 Duyu Felsefesi:** *"Tekleme duyulduğunda doğrudan parça adı gösterilmez."* Cevap ekrana yazılmaz, oyuncunun kulağı eğitilir. Her sahnede Görme + Duyma üzerinden Dokunma, Koku ve Tat çağrışımı (sinestezi) kurulur; asla "şimdi benzin kokuyor" diye metin yazılmaz.
4. **Üç Kırmızı Çizgi:**
   - Godot içinde **asla** sıfırdan 3B model, `CSG*`, `BoxMesh`/`CylinderMesh`/`SurfaceTool`/`ArrayMesh` ile görünür geometri veya doku üretilmez; Godot yalnızca hazır Blender (`.glb`/`.blend`) modellerine hareket, Jolt fizik, eklem ve ses verir.
   - Kaynak `.glb` ve `.blend` dosyalarının üzerine **asla** yazılmaz.
   - Görev Kartı ve açık onay olmadan yeni mimariye veya korunan testlere (`check-drive.mjs`, `check-vehicles.mjs`, `WORKING.md`) dokunulmaz.
5. **Kart Yoksa Dur:** Önünde net Görev Kartı, Bilgi Kartı ve Altın Örnek yoksa tahmin/uydurma yapma; dur ve sor.

---

## BÖLÜM 2 — 7 KATMANLI MASTAR SİSTEMİ (ALT MODELLERİ ÜST SEVİYEYE ÇIKARMA)

1. **Tek Sayfalık Anayasa:** Alt model uzun kuralları baştan sona okumaz; yalnızca Bölüm 1'i ve kartının Bağlam Paketini okur.
2. **Görev Kartı:** Her iş tek cümlelik hedef, en fazla 1–3 dosya, bütçe (≤ 2 deneme, ≤ ~150 satır değişiklik), kabul ölçütü ve dur koşulu içerir.
3. **Bağlam Paketi:** Anayasa + 1–3 kısa Bilgi Kartı + 1 Altın Örnek + yalnızca değiştirilecek satır aralıkları.
4. **Altın Örnekler ve Anti-Örnekler:** Üst model her tekrarlayan deseni (GLB inherited scene, kapı menteşesi, yaylı kabin/motor, arıza ses profili) bir kez kurar; alt modeller onu taklit eder.
5. **Doğrulanmış Bilgi Bankası:** Godot 4.7.2 API kartları, Model Kartları, Fizik Veri Kartları, Ses Kartları. **"Kartta yoksa uydurma, dur ve sor."**
6. **Mekanik Kapılar (`K-1`–`K-7`):**
   - `K-1` Test Kapısı (`npm test`, `check-*.mjs`, Godot `verify_*`)
   - `K-2` Yasak Desen Taraması (Godot'da mesh üretimi / `.glb` değişikliği yok)
   - `K-3` Kapsam ve Bütçe Kapısı
   - `K-4` Performans Kapısı (kokpit dahil kare hızı ve draw call kontrolü)
   - `K-5` Görsel Kanıt Kapısı
   - `K-6` Hijyen Kapısı (UTF-8, artık dosya yok, gizli anahtar yok)
   - `K-7` Hissiyat Kapısı (oynanış kartlarında kullanıcı 1–5 puanlaması)
7. **Çapraz Denetim ve Tırmanma:** Yazan model kendi işini onaylamaz; farklı bir model kart + kanıt karşılaştırması yapar. 2 denemede geçmezse durulur; üst model kodu değil **kartı/bilgi eksiğini** onarır. 3 turda çözülemezse `ENGELLENDİ` raporu verilir.

---

## BÖLÜM 3 — ANALİZ SONRASI EKLENEN 4 ZORUNLU KURAL

### Kural 1: `K-5B` — 4 Açı Işık ve Sürücü Oturma Kapısı (Zorunlu)
Her araç tesliminde şu 4 ekran görüntüsü gözle doğrulanmadan kart kapanamaz:
1. **Ön açı:** Farlar + sol sinyal açıkken (kaporta dışına taşan küre/lens yok).
2. **Arka açı:** Stop + geri vites + sağ sinyal açıkken (gündüz fren basılmadan arka stop gereksiz yanmıyor, çift plaka yok).
3. **Yan / Dış açı:** Şoförün kafası, kolları ve gövdesi **tamamen kabin içinde** (tavandan, kapıdan veya yan camdan dışarı taşma yok).
4. **Kokpit içi açı:** Direksiyon hizalı, ön cam şeffaf, gösterge okunur, FPS kabul edilebilir.

*Herhangi bir lamba kaporta dışına taşıyorsa, eksen tersse veya şoför uzvu dışarı çıkıyorsa kart otomatik **RED** alır.*

### Kural 2: Araç Karakter Kartı (Her Araç İçin 6 Zorunlu Alan)
Hiçbir araç tek tip sentez veya varsayılan bip ile bırakılamaz. Her aracın kartında şu 6 alan net tanımlanır:
- **Tork & Devir Karakteri:** (örn. atmosferik devirli, erken torklu küçük turbo, yüksek devir turbo lag, ağır düşük devir dizel)
- **Vites & Debriyaj Davranışı:** (otomatik vites geçiş eşikleri, kesinti süresi, havalı fren / ABS varlığı)
- **Motor & Egzoz Profili:** (silindir/ateşleme sırası, turbo/karbüratör/dizel vuruntu karakteri)
- **Korna Sesi:** (araca özgü frekans/harmonik veya örnek dosya)
- **Sinyal Rölesi Sesi:** (iki fazlı tık-tak karakteri: modern elektronik / ağır mekanik / termal bimetal)
- **Kapı & Kabin Sesi:** (modern fitilli / çerçevesiz spor / raylı sürgülü kapı / ağır sac / ince sac)

### Kural 3: 5 Duyu & Duyu Transferi Kontrol Listesi (Her Sahne Kartında)
Her sahne ve oynanış kartında şu 3 madde cevaplanır:
1. **Görme:** Işık sıcaklığı, gölge, toz/duman/buhar parçacığı ne anlatıyor?
2. **Duyma:** Kabin içi/dışı ses filtresi, zemin sesi ve mekanik foley ne duyuruyor?
3. **Dokunma / Koku / Tat Transferi:** Kamera titreşimi, direksiyon ağırlığı, görsel+ses birleşimi hangi fiziksel veya duyusal çağrışımı tetikliyor?

### Kural 4: Tek Saat & Tek Kaynak Kuralı
Sinyal yanıp sönme fazı, far/stop durumu, araç ön ekseni (`+Z`/`-Z`) ve sürücü koltuk koordinatı **asla iki ayrı dosyada bağımsız hesaplanmaz.** Tek kaynak üretir, ışık ve ses aynı fazdan beslenir.
