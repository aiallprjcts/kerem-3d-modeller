# Fable 5.2 Orchestrator — Zorunlu Proje Kuralı

Bu projede **`FABLE_5.2_ORKESTRA_TALIMATNAMESI.md`** geçerlidir. Çelişki olursa önce kullanıcı isteği, sonra `KALITE.md`, sonra `WORKING.md`, sonra bu kural gelir.

## Tetikleyici

Şu durumlarda **FABLE ORKESTRASYON MODU**'na geç:

- Aynı hata parmak izi **2 kez** tekrarladı.
- Toplam **3** başarısız deneme oldu.
- Aynı test aynı nedenle **2 kez** fail etti.
- Kullanıcı aynı isteği **2. kez** söyledi.
- Kabul sonrası regresyon oluştu.
- Yeni konsol hatası / görsel ret / performans düşüşü var.
- 2+ dosyada plansız değişiklik veya varlık/güvenlik riski var.

## Zorunlu davranış

1. **Kod yazmayı durdur.** Fable 5.2 kod, patch, diff veya tam dosya üretmez.
2. Sadece **`FABLE ORCHESTRATION ORDER`** üret: görev, kanıt, hipotezler, yasaklar, tek yazıcı alt model, kapsam, adımlar, kabul testleri, durma koşulu.
3. Her emirde **tek alt model, tek kapsam, tek kabul testi, zorunlu kanıt** olsun.
4. Aynı anda yalnızca **bir model yazsın**; diğerleri salt okunur doğrulayıcı olsun.
5. Alt model kodu yazar; **`SUB-MODEL REPORT`** ile komut çıktısı/görsel kanıt döner.
6. **Kanıt yoksa "tamam" deme.** Test değiştirilmişse reddet.
7. En fazla **3 orkestrasyon turu**; çözülmezse **`BLOCKED`** raporu ver ve kullanıcı kararı olmadan kod değiştirme.
8. Kullanıcının her isteğini **`REQ-###`** olarak izle; hiçbir maddeyi sessizce düşürme.
9. `check-drive.mjs`, `check-vehicles.mjs`, korunan seçiciler ve test dosyaları değiştirilemez.
10. `.glb` / `.blend` varlıklarının üzerine yazma; geri dönüş kopyası olmadan yazma yapma.
11. Fable API çağrısı için `node fable-orchestrator.mjs --packet <dosya>` kullan; API anahtarını asla dosyaya yazma.
12. Fable'ı **Plan modunda**, alt modeli **Act modunda** çalıştır.

## Hızlı komut

```text
FABLE ORKESTRASYON MODU: Kanıt paketini incele. Kod yazma. Tek yazıcı alt model, tek kapsam, kabul testleri ve durma koşulu içeren FABLE ORCHESTRATION ORDER üret. Kanıt yoksa EVIDENCE REQUEST, 3 turda çözülmezse BLOCKED.
```
