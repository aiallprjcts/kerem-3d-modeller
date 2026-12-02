# Kepsut 3D oynanabilir prototip

Bu depodaki hemen oynanabilen sürüm, kök dizindeki Three.js web oyunudur. Kasapzade sürüşü, Kepsut Koop avlusu, garaj ve araç etkileşimleri `drive.html` ile `drive.mjs` üzerinden açılır.

## Yeni bilgisayarda kurulum

Node.js, npm ve Git LFS kurulu olmalıdır. Depoyu klonladıktan sonra depo kökünde çalıştırın.

```powershell
git lfs install
git lfs pull
npm ci
```

`source/Mitsubishi_RVR_2026_ES_FWD.glb` dosyasının gerçek model olarak indiğini kontrol edin. Yaklaşık 30 MB olmalıdır. 133 baytlık Git LFS işaretçisiyle oyun açılmaz.

## Oyunu açma

Windows'ta depo kökündeki `OYUNU_AC.bat` dosyasını çalıştırın. Alternatif olarak:

```powershell
npm start
```

Sunucu açıldıktan sonra aynı bilgisayardaki tarayıcıda [http://127.0.0.1:4173/](http://127.0.0.1:4173/) adresini açın. `npm start` komutunu çalıştıran terminal açık kalmalıdır. 4173 kullanımda ise `KEPSUT_PORT` ortam değişkeniyle farklı bir port seçilebilir ve sunucunun yazdırdığı adres açılır.

OpenCode'a **“Oyunun oynanabilir prototipini aç”** dendiğinde önce `AGENTS.md` içindeki OpenCode başlatma akışını uygula. Web oyununu açma isteği için `godot/` sahneleri gerekli değildir.

## Kontroller ve doğrulama

WASD veya yön tuşlarıyla sür, Boşluk ile fren yap, C ile kamera değiştir, F ile araçtan in veya bin. Oyun alanında fareyle sürükleyerek kamerayı çevir. Sağ üstteki **Sesi aç** düğmesi sesleri etkinleştirir.

```powershell
npm test
```

Modeller, Blender kaynakları ve ek araçlar Git LFS ile taşınır. `node_modules/`, geçici tarayıcı profilleri ve üretilen önbellekler depoya eklenmez.
