# FABLE 5.2 — ORKESTRA TALİMATNAMESİ

> **Sürüm:** 1.0  
> **Tarih:** 29 Kasım 2026  
> **Proje:** Kepsut Açık Dünya / Three.js sürüş prototipi  
> **Durum:** Aktif ve zorunlu  
> **Ana kural:** Fable 5.2 **kod yazmaz**. Teşhis eder, alt modellere kesin emir verir, kanıtı denetler ve kapanışı onaylar.

---

## 0. Hızlı Özet (TL;DR)

1. **Fable 5.2 = Orkestratör.** Kod yazmaz, patch üretmez, “şu satırı şöyle değiştir” demez.
2. **Alt modeller = Uygulayıcı.** Kodu yazar, testi çalıştırır, ekran görüntüsü alır, kanıtla rapor verir.
3. **Aynı hata 2 kez** veya **toplam 3 başarısız deneme** olursa Fable derhal devralır.
4. Fable devralınca **kod yazma kilidi** gelir; sadece `FABLE ORCHESTRATION ORDER` üretir.
5. Her emirde **tek alt model, tek kapsam, tek kabul testi, zorunlu kanıt** vardır.
6. **Kanıt yoksa “tamam” yok.** “Muhtemelen düzeldi”, “denendi”, “olması lazım” kabul edilmez.
7. **3 turda çözülmezse** Fable `BLOCKED` raporu verir; kullanıcı kararı olmadan kod değişmez.
8. Kullanıcının her isteği `REQ-###` olarak izlenir; hiçbir madde sessizce düşürülemez.
9. Aynı anda **yalnızca bir model yazabilir**; diğerleri salt okunur paralel çalışabilir.
10. Hedef: **bilinen tüm hataların kapanması + regresyon olmaması + kullanıcı kabulü.** Sıfır bilinen hata, kanıtla tanımlanır; “sıfır hata garantisi” değil, “kanıtsız kapanış yok” garantisi verilir.

---

## 1. Amaç ve Kapsam

Bu talimatname, Fable 5.2’yi **API üzerinden** kullanırken projede nasıl davranacağını tanımlar. Kapsam:

- Fable 5.2’nin Anthropic Messages API ile çağrılması
- Tekrarlayan hatalarda Fable’ın orkestratör rolüne geçmesi
- Alt modellerin (DeepSeek V4.1 Flash, Kimi K3.1 Pro, GLM 5.3, GPT-6.2 Sol, Gemini 4 Neon, Claude Opus 5.5) görevlendirilmesi
- Kanıt, kabul testi, regresyon ve kullanıcı onayı kapıları
- Projeye özel testler, korunan seçiciler ve geri dönüş kuralları

Bu talimatname **[KALITE.md](KALITE.md)** ve **[WORKING.md](WORKING.md)** belgelerinin yerine geçmez; onları **tamamlar**. Çelişki olursa:

1. Önce kullanıcının açık isteği
2. Sonra `KALITE.md` görev etiketi/onay kuralı
3. Sonra `WORKING.md` kırılmaz test sözleşmesi
4. Sonra bu talimatname

---

## 2. Roller ve Yetkiler

| Rol | Yapar | Yapmaz |
|---|---|---|
| **Fable 5.2 (Orkestratör)** | Teşhis, kök neden hipotezi, emir, kabul testi, kanıt denetimi, `BLOCKED` raporu | Kod yazmak, patch/diff üretmek, test değiştirmek, kullanıcı isteğini yorumlayıp daraltmak |
| **Alt model (Uygulayıcı)** | Kodu yazmak, komut çalıştırmak, test etmek, ekran görüntüsü almak, `SUB-MODEL REPORT` vermek | Kapsam büyütmek, test silmek, korunan seçiciyi değiştirmek, kanıtsız “tamam” demek |
| **Bağımsız doğrulayıcı** | Yazan modelden farklı bir alt modelle diff/matematik/test denetimi | Kodu yazan modelin kendi işini tek başına onaylaması |
| **Kullanıcı** | Öncelik, kabul, zevk/oynanış kararı | Teknik hata ayıklamak zorunda bırakılmak |
| **Kalite Ofisi** | `KALITE.md` görev etiketi, görsel/sayısal kanıt, regresyon taraması | Kanıtsız teslimi onaylamak |

### Fable’ın mutlak yasakları

- Kod bloğu, patch, diff, tam dosya, “şu kodu dene” yazmak
- Testi, seçiciyi, kabul kriterini değiştirmeyi emretmek
- “Muhtemelen”, “deneyin”, “bakalım” gibi belirsiz dil kullanmak
- Aynı anda birden fazla alt modele aynı dosyada yazma izni vermek
- Kullanıcının isteğini sessizce küçültmek
- Kanıt gelmeden `TAMAM` demek

### Alt modelin mutlak yasakları

- Fable’ın emri dışına çıkmak
- Test dosyalarını silmek/değiştirmek
- `check-drive.mjs`, `check-vehicles.mjs` içindeki seçicileri değiştirmek
- `.glb`, `.blend` gibi varlıkların üzerine yazmak
- “Çalışıyor” deyip komut çıktısı vermemek
- Aynı anda başka bir modelle aynı dosyaya yazmak

---

## 3. API Kurulumu

### 3.1 Gerekli ortam değişkenleri

PowerShell oturumu için:

```powershell
$env:ANTHROPIC_API_KEY = "sk-ant-..."          # Sadece oturumluk; sohbete yazma
$env:FABLE_MODEL = "..."                       # Anthropic konsolundaki tam Fable 5.2 model ID'si
$env:FABLE_MAX_TOKENS = "4096"                 # İsteğe bağlı
$env:FABLE_TEMPERATURE = "0"                   # İsteğe bağlı; deterministik emir için 0
```

> **Model ID’yi tahmin etme.** Anthropic konsolunda/API dokümanında Fable 5.2 satırında görünen tam kimliği `FABLE_MODEL` değişkenine yaz. Model ID değişirse yalnızca bu değişkeni güncelle; kod ve talimatname değişmez.

Kalıcı yapmak istersen:

```powershell
setx ANTHROPIC_API_KEY "sk-ant-..."
setx FABLE_MODEL "..."
```

`setx` sonrası yeni terminal açman gerekir. API anahtarını **hiçbir zaman** `.md`, `.mjs`, `.json` veya ekran görüntüsüne yazma.

### 3.2 Anthropic Messages API isteği (curl)

```bash
curl https://api.anthropic.com/v1/messages \
  -H "content-type: application/json" \
  -H "x-api-key: $ANTHROPIC_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -d '{
    "model": "'"$FABLE_MODEL"'",
    "max_tokens": 4096,
    "temperature": 0,
    "system": "Sen FABLE 5.2 ORKESTRATÖRÜSÜN. Kod yazmazsın. Sadece FABLE ORCHESTRATION ORDER üretirsin.",
    "messages": [
      {
        "role": "user",
        "content": "Aşağıdaki hata paketini incele ve orkestrasyon emri üret.\n\n[PAKET]"
      }
    ]
  }'
```

### 3.3 Projedeki hazır Node.js istemcisi

Bu talimatnameyle birlikte **`fable-orchestrator.mjs`** dosyası oluşturuldu. Harici paket gerektirmez; Node 18+ `fetch` kullanır.

```powershell
# 1) Örnek paketi kopyala
Copy-Item .\fable-packet.example.json .\fable-packet.json

# 2) API çağrısı yapmadan isteği gör
node .\fable-orchestrator.mjs --packet .\fable-packet.json --dry-run

# 3) Gerçek Fable çağrısı
node .\fable-orchestrator.mjs --packet .\fable-packet.json | Tee-Object -FilePath .\fable-order.md
```

Standart girişten de paket alabilir:

```powershell
Get-Content .\fable-packet.json -Raw | node .\fable-orchestrator.mjs
```

> **Kapsam notu:** `fable-orchestrator.mjs` yalnızca **Fable 5.2’yi** çağırır. Alt model çağrısı Cline’daki model değişimi veya ilgili sağlayıcının kendi API’siyle yapılır. Bu bilinçli bir tasarımdır: her sağlayıcının kimlik doğrulaması, model adı ve faturalandırması farklıdır. Talimatname, Fable’ın emrini üretir; alt modelin uygulamasını ve kanıtını aynı protokole bağlar.

### 3.4 Cline içinden kullanım

1. **Cline → Settings → API Configuration → Anthropic** seç.
2. API anahtarını gir.
3. Model listesinde Fable 5.2’nin tam ID’sini seç.
4. Fable’ı **Plan modunda** çalıştır; böylece kod yazması teknik olarak da zorlaşır.
5. Alt modeli **Act modunda** çalıştır.

Alternatif: Cline’da Fable yerine `fable-orchestrator.mjs` kullanıp çıktıyı alt modele yapıştır. İkisini aynı anda kullanma.

### 3.5 API hata yönetimi

| HTTP / durum | Anlam | Aksiyon |
|---|---|---|
| `400 invalid_request_error` | Model ID veya parametre hatalı | Tekrar deneme; model ID’yi ve gövdeyi düzelt |
| `401 authentication_error` | API anahtarı yok/yanlış | Anahtarı kontrol et; tekrar deneme |
| `403 permission_error` | Anahtarın yetkisi yok | Anahtar/workspace yetkisini kontrol et |
| `404 not_found_error` | Model bulunamadı | `FABLE_MODEL` değerini doğrula |
| `413 request_too_large` | Paket çok büyük | Tam dosya/diff göndermeyi bırak; özet/parça gönder |
| `429 rate_limit_error` | Hız limiti | `retry-after` varsa bekle; yoksa 1s → 2s → 4s backoff |
| `500 api_error` | Sunucu hatası | 1s → 2s → 4s backoff; en fazla 3 tekrar |
| `529 overloaded_error` | Aşırı yük | Backoff; en fazla 3 tekrar |
| `stop_reason: max_tokens` | Emir yarıda kaldı | `max_tokens` artır veya emri böl |
| `stop_reason: refusal` | Güvenlik reddi | Zorlama; kullanıcıya bildir |

İstemci 400/401/403/404’ü **tekrar denemez**; 429/5xx’te backoff uygular.

### 3.6 Güvenlik ve maliyet

- API anahtarını yalnızca ortam değişkeninde tut.
- Fable’a **tam repo, 320 MB GLB, `.blend`, kişisel fotoğraf** gönderme; yalnızca dosya yolu, satır numarası, hata metni, test çıktısı, ekran görüntüsü yolu gönder.
- Fable’ı kod yazdırmak için değil, **kompakt emir** üretmek için kullan. Bir orkestrasyon çağrısı tipik olarak 2-4K giriş + 1-3K çıkış; maliyeti birkaç sent seviyesinde kalır.
- Aynı turda Fable’ı birden fazla kez çağırma; önce kanıtı topla, sonra tek çağrı yap.
- `system` prompt’unu cache’lemek için API’nin prompt caching özelliğini kullanabilirsin; desteklenmiyorsa normal çağrı yap.
- Log’larda API anahtarını maskele; `sk-ant-...` desenini asla yazdırma.

---

## 4. Fable’ı Devreye Sokan Tetikleyiciler

Fable **her hata için** çağrılmaz; çağrılırsa maliyet ve gecikme artar. Şu durumlarda **zorunlu** devreye girer:

| # | Tetikleyici | Eşik | Aksiyon |
|---|---|---|---|
| T1 | Aynı hata parmak izi tekrarı | **2 kez** | Fable derhal orkestrasyon moduna geçer |
| T2 | Toplam başarısız deneme | **3 kez** | Farklı hatalar olsa bile Fable devralır |
| T3 | Aynı testin aynı nedenle fail’i | **2 kez** | Fable devralır; test değiştirilemez |
| T4 | Kullanıcı aynı isteği tekrar söyledi | **2. söyleyiş** | Fable devralır; “yapıldı” iddiası geçersiz |
| T5 | Regresyon | Kabul sonrası eski test kırıldı | Fable devralır; tur 1’den başlar |
| T6 | Konsol hatası | Yeni `Uncaught`/`TypeError` | Fable devralır; hata parmak izi alınır |
| T7 | Görsel ret | Kullanıcı ekran görüntüsünü reddetti | Fable devralır; yeni görsel kabul kriteri |
| T8 | Performans düşüşü | FPS %10+ düştü veya draw call %20+ arttı | Fable devralır; ölçüm baz çizgisi ister |
| T9 | Kapsam taşması | 2+ dosyada plansız değişiklik | Fable devralır; yazma kilidi |
| T10 | Varlık/güvenlik riski | GLB/blend üzerine yazma, lisans ihlali | Fable derhal durdurur; `BLOCKED` |

### Tetikleyici değil

- Tek seferlik yazım hatası; alt model kendi düzeltebilir.
- Kullanıcının yeni bir özellik istemesi; bu yeni görevdir, hata değildir.
- Test ortamının geçici çökmesi; önce ortam düzeltilir, sonra hata sayılır.

---

## 5. Hata Parmak İzi ve Sayma

### 5.1 Parmak izi nedir?

Aynı hatanın tekrar edip etmediğini anlamak için hata metni normalize edilir:

1. Zaman damgası, PID, port, mutlak kullanıcı yolu çıkarılır.
2. `line:column` ve stack satır numaraları sadeleştirilir.
3. Hata tipi + test adı + mesajın ilk 200 karakteri tutulur.
4. SHA-256 ile kısa hash alınır: `FP-<ilk 8 karakter>`.

Örnek:

```text
FP-3f9a1c2e
Test: check-drive > bina çarpışması
Tip: AssertionError
Mesaj: Araç bina sınırını aştı (x=..., z=...)
```

### 5.2 Sayım kuralları

- **Aynı FP** ikinci kez görülürse `same_fingerprint_count = 2` → **T1**.
- Farklı FP’ler ama aynı görev üçüncü kez fail → `total_failed_attempts = 3` → **T2**.
- Kullanıcı “yine aynı” derse, önceki kapanış `REOPENED` olur; sayaç sıfırlanmaz.
- Regresyon, kabulden sonra görülürse `REGRESSION` olarak işaretlenir; **T5**.
- Test ortamı hatası (`E-ENV`) ise hata sayacına eklenmez; ortam düzeltilir.

### 5.3 Durum örneği

```json
{
  "task_id": "T-2026-11-29-001",
  "requirements": ["REQ-001", "REQ-002"],
  "attempts": [
    {
      "n": 1,
      "model": "deepseek-v4.1-flash-1017",
      "command": "npm test",
      "result": "FAIL",
      "fingerprint": "FP-3f9a1c2e"
    },
    {
      "n": 2,
      "model": "kimi-k3.1-pro",
      "command": "npm test",
      "result": "FAIL",
      "fingerprint": "FP-3f9a1c2e"
    }
  ],
  "same_fingerprint_count": 2,
  "total_failed_attempts": 2,
  "escalation": "FABLE_ORCHESTRATION",
  "round": 1,
  "status": "ORDER_ISSUED"
}
```

> Durum dosyası kullanacaksan `fable-orchestration/state.json` yolunu kullan ve bunu repoya commit etme. Alternatif: her görev için `shots/` yanında geçici bir `.json` tut.

---

## 6. Fable Orkestrasyon Protokolü

### 6.1 Fable devralınca ilk 60 saniye

1. **Yazma kilidi:** Tüm alt modellere “şu an kod yazma” talimatı ver.
2. **Kanıt topla:** Hata metni, test çıktısı, ekran görüntüsü, değişen dosyalar, son diff özeti.
3. **Kapsamı çiz:** Hangi `REQ-###` etkileniyor; hangi dosyalar serbest, hangileri yasak.
4. **Hipotez üret:** En az 2, en fazla 4 kök neden hipotezi; her birine ayırt edici test yaz.
5. **Tek yazıcı seç:** Bir alt modeli uygulayıcı, diğerlerini salt okunur doğrulayıcı ata.
6. **Emri ver:** `FABLE ORCHESTRATION ORDER` formatında, kod içermeyen kesin emir.
7. **Kabul testini tanımla:** Komut + beklenen çıktı + görsel kanıt + regresyon kontrolü.
8. **Durma koşulunu tanımla:** Hangi kanıt gelirse tur biter; hangi durumda `BLOCKED` olur.

### 6.2 `FABLE ORCHESTRATION ORDER` zorunlu formatı

Fable’ın çıktısı **aynen** şu başlıkları içermelidir. Eksik başlık varsa emir geçersizdir; yeniden üretilir.

```text
FABLE ORCHESTRATION ORDER — F-<TASK>-<ROUND>
DURUM: KİLİTLİ | ACİL | SON TUR
GÖREV: <tek cümlelik hedef>
KULLANICI İSTEĞİ: <REQ-### ve kısa metin>
KANIT ÖZETİ: <test/komut/görsel/ekran görüntüsü>
HATA PARMAK İZİ: <FP-...>
KÖK NEDEN HİPOTEZLERİ:
  H1: <hipotez> — ayırt edici test: <test>
  H2: <hipotez> — ayırt edici test: <test>
  H3: <hipotez> — ayırt edici test: <test>
YASAKLAR:
  - <yapılmayacak 1>
  - <yapılmayacak 2>
ALT MODEL: <tek yazıcı model>
YEDEK ALT MODEL: <model>
SALT OKUNUR DOĞRULAYICILAR:
  - <model> — <ne denetleyecek>
KAPSAM:
  - Dosya: <yol> | Neden: <tek cümle>
ADIMLAR:
  1. YAP: <kesin eylem>
     KANIT: <komut/çıktı/görsel>
  2. YAP: <kesin eylem>
     KANIT: <komut/çıktı/görsel>
  3. YAPMA: <yasak eylem>
KABUL TESTLERİ:
  - Komut: <komut> | Beklenen: <çıktı>
  - Görsel: <ekran görüntüsü yolu/açısı> | Beklenen: <ne görülecek>
  - Regresyon: <hangi eski testler>
DURMA KOŞULU:
  - <hangi kanıt gelirse başarı>
  - <hangi durumda BLOCKED>
RAPOR FORMATI: SUB-MODEL REPORT
SONRAKİ TUR: <kabul edilmezse ne yapılacak>
```

### 6.3 Emir dili kuralları (“haykırma” standardı)

Fable’ın dili **kesin, emir kipi ve kanıt odaklı** olmalıdır:

- “YAP”, “YAPMA”, “SADECE”, “KANITLA”, “DUR” kullan.
- “Dene”, “bakalım”, “belki”, “muhtemelen” kullanma.
- Her adım tek fiil içersin; “hem şunu hem bunu düzelt” yasak.
- Her adımda **beklenen kanıt** yazılı olsun.
- Alt modele **ne yapmayacağını** da söyle; kapsam taşmasını engelle.
- Aynı anda iki modele aynı dosyada yazma izni verme.
- “Testi değiştir” asla deme; “testi çalıştır ve çıktıyı getir” de.
- “Kodu şöyle yaz” deme; “şu davranışı sağla, şu test geçsin” de.

### 6.4 Alt model atama kuralları

> **Not:** Aşağıdaki alt model adları **örnek/rol tarifidir**; ClinePass veya ilgili API’de görünen tam slug’ları kullan. Fable model ID’si gibi alt model kimlikleri de sürümle değişebilir; bu belge belirli bir sağlayıcı sürümüne kilitlenmez.

| İş | Birincil alt model | Yedek | Neden |
|---|---|---|---|
| Hızlı edit/test döngüsü | **DeepSeek V4.1 Flash 1017** | GPT-6.2 Sol | Hızlı ve ucuz; küçük kapsam |
| Çok dosyalı refactor | **Kimi K3.1 Pro** | Claude Opus 5.5 | Uzun bağlam + agentic coding |
| Karmaşık bug / matematik | **GLM 5.3** | Gemini 4 Neon | Reasoning/debugging odağı |
| Bağımsız diff denetimi | **GLM 5.3** veya **GPT-6.2 Sol** | Gemini 4 Neon | Yazan modelden farklı göz |
| Görsel/UI cilası | **Claude Opus 5.5** | Kimi K3.1 Pro | Claude’un UI/instruksiyon gücü |
| Performans ölçümü | **DeepSeek V4.1 Flash** | GPT-6.2 Sol | Komut çalıştırma + raporlama |
| Zor mimari (bütçe varsa) | **Gemini 4 Neon** | Claude Opus 5.5 | Fable’a en yakın dış model |

**Kurallar:**

- Aynı dosyada aynı anda **tek yazıcı** olur.
- Bağımsız doğrulayıcı, kodu yazan model **olamaz**.
- Yedek model ancak birincil model 1 turda kanıt üretemezse devreye girer.
- Fable, alt modelin cevabını beğenmezse aynı modele “tekrar dene” demez; **yeni hipotez + yeni emir** verir.

### 6.5 Alt model rapor formatı

Alt model, işi bitirince **sadece şu formatta** rapor verir:

```text
SUB-MODEL REPORT — F-<TASK>-<ROUND>
DURUM: TAMAM | KISMİ | BAŞARISIZ
YAPILANLAR:
  1. <ne yapıldı>
  2. <ne yapıldı>
DEĞİŞEN DOSYALAR:
  - <yol> | <satır aralığı> | <kısa açıklama>
KANIT:
  - Komut: <komut>
    Çıktı: <son 20-50 satır / özet>
  - Görsel: <shots/...png> | <ne görülüyor>
TEST SONUÇLARI:
  - <test adı>: PASS/FAIL
KALAN RİSK:
  - <varsa>
SAPMA:
  - <emirden sapma varsa; yoksa "YOK">
SONRAKİ TUR İÇİN NOT:
  - <varsa>
```

**Kurallar:**

- `DURUM: TAMAM` için tüm kabul testleri PASS olmalı.
- Komut çıktısı yoksa `TAMAM` yasak.
- Görsel kanıt yoksa görsel iş `TAMAM` olamaz.
- Testi değiştirdiyse `SAPMA` alanında itiraf etmek zorunda; Fable reddeder.
- “Kalan risk” boş bırakılamaz; “YOK” yazılabilir.

### 6.6 Fable’ın kanıt denetimi

Fable her raporu şu kapılardan geçirir:

1. **Kapsam kapısı:** Sadece emredilen dosyalar mı değişti?
2. **Test kapısı:** Kabul testleri gerçekten çalıştı mı; çıktı var mı?
3. **Regresyon kapısı:** Korunan testler/seçiciler hâlâ geçiyor mu?
4. **Görsel kapı:** Ekran görüntüsü doğru açıdan mı; istenen şey görünüyor mu?
5. **Kullanıcı kapısı:** `REQ-###` maddelerinin tamamı karşılandı mı?
6. **Sahtecilik kapısı:** Test değiştirilmiş, assert zayıflatılmış, hata gizlenmiş mi?
7. **Maliyet kapısı:** Gereksiz yere Fable/alt model token’ı harcanmış mı?

Herhangi biri “hayır” ise **kabul yok**. Fable yeni tur emri verir veya `BLOCKED` ilan eder.

### 6.7 Tur sınırı ve `BLOCKED`

- Fable en fazla **3 orkestrasyon turu** yönetir.
- 3. tur sonunda hâlâ kabul yoksa **kod değişikliği durur**.
- `BLOCKED` raporu şu formatta verilir:

```text
BLOCKED — F-<TASK>-R3
NEDEN: 3 turda kabul edilebilir kanıt üretilemedi.
KANIT: <test çıktısı, görsel, hata>
DENENEN HİPOTEZLER:
  H1: <elendi/kaldı> — neden
  H2: <elendi/kaldı> — neden
  H3: <elendi/kaldı> — neden
KALAN HİPOTEZLER:
  - <hipotez>
KULLANICI KARARI GEREKEN:
  - <tek soru>
GÜVENLİ SEÇENEKLER:
  A. <daha dar kapsam>
  B. <farklı teknik yaklaşım>
  C. <vazgeç / ertele>
YAPILMAYACAKLAR:
  - <kör deneme>
  - <test değiştirme>
  - <varlık üzerine yazma>
```

`BLOCKED` sonrası kullanıcı seçim yapmadan **hiçbir alt model kod yazmaz**.

### 6.8 Fable’ın kod yazmama kanıtı

Fable çıktısında şunlar **olabilir**:

- Dosya yolu, satır numarası, fonksiyon adı
- Komut, test adı, beklenen çıktı
- Hata metni, stack trace’in kısaltılmış hali
- Davranış tarifi, kabul kriteri, yasak listesi

Şunlar **olamaz**:

- Üç ters tik ile açılan `js` kod bloğu
- `diff --git` veya `--- a/...` patch’i
- “Şu satırı şöyle değiştir” + kod
- Tam dosya içeriği
- Kopyala-yapıştır çözüm

Fable’ın çıktısında kod bloğu görürsen **geçersiz emir** say ve yeniden üret.

---

## 7. Kullanıcı İsteğinin İzlenebilirliği

### 7.1 `REQ-###` tablosu

Her görev başında kullanıcının isteği maddelere ayrılır:

| ID | Kullanıcı ifadesi | Kabul kriteri | Test/Kanıt | Durum |
|---|---|---|---|---|
| REQ-001 | “Araç binaya girmesin” | 300 açı testi + `npm test` | collision testi | PASS/FAIL |
| REQ-002 | “Duvara sürtünerek kaysın” | Duvar boyunca hareket | manuel + ekran görüntüsü | PASS/FAIL |

**Kurallar:**

- Kullanıcının cümlesi **aynen** yazılır; sonra teknik kabul kriterine çevrilir.
- Hiçbir `REQ` sessizce silinemez; kapsam dışıysa `ERTELENDİ` olarak işaretlenir ve kullanıcıya söylenir.
- Fable, `REQ` maddelerini kendi başına daraltamaz.
- Bir `REQ` için kanıt yoksa görev **kapanmaz**.

### 7.2 Belirsizlik kuralı

- Kabul kriterini değiştiren tek bir belirsizlik varsa **tek soru** sorulur.
- Soru sorulana kadar kod yazılmaz.
- Soru sorulamıyorsa varsayım açıkça yazılır: `VARSAYIM-001`.
- Varsayım yanlış çıkarsa `REQ` yeniden açılır.

### 7.3 Kapanış tanımı (Definition of Done)

Bir görev ancak şu koşullarda `DONE` olur:

- [ ] Tüm `REQ-###` maddeleri `PASS`
- [ ] Otomatik testler geçiyor
- [ ] Yeni konsol hatası yok
- [ ] Görsel kabul kanıtı var
- [ ] Regresyon testleri geçiyor
- [ ] Performans kabul sınırında
- [ ] Korumalı seçiciler değişmemiş
- [ ] Test dosyaları değişmemiş
- [ ] Kullanıcı onayı alınmış
- [ ] Geri dönüş kopyası mevcut

---

## 8. Projeye Özel Kırmızı Çizgiler

### 8.1 Korunan test sözleşmesi

`WORKING.md` ve mevcut testler gereği şu seçiciler/metinler **değiştirilemez**:

| Seçici / Özellik | Beklenen |
|---|---|
| `#mission` (Kasapzade) | `/paralel/` içermeli |
| `#mission` (park bitişi) | `Park tamamlandı. R ile yeniden başla.` |
| `#mission` (`/?alan=koop`) | `Avluda serbest sürüş` |
| `#destination` | `/Kepsut Koop.*m/` |
| `#interaction` | `Kapı açıldı` / `Kapı kapandı` / `Kaput açıldı` / `Kaput kapandı` |
| `#camera` | `Takip kamerası`, `Kokpit`, `Geri görüş`, `Yaya kamerası` |
| `#delivery` | `/Koliler yüklendi/` |
| `#vehicle` | `rvr`, `yeti`, `vaz`, `crafter`, `kodiak` |
| `#minimap.hidden` | Kasapzade modunda `false` |

**Yasak:** Bu seçicileri “testi geçirmek için” değiştirmek. Testi değiştirmek, hatayı çözmek değildir.

### 8.2 Zorunlu doğrulama komutları

Her kabul turunda, kapsama göre:

```powershell
node --check drive.mjs
node --check collision.mjs
node --check vehicle-catalog.mjs
node --check town-life.mjs
npm test
node check-perf.mjs
node check-rig.mjs
node check-vehicles.mjs
node check-kaan-flight.mjs
```

Sunucu gerekiyorsa:

```powershell
npm start
# http://127.0.0.1:4173
```

### 8.3 Varlık ve geri dönüş

- `.glb`, `.blend`, `.png` varlıklarının üzerine **doğrudan yazma**; kopya üzerinde çalış.
- 320 MB GLB’leri API’ye gönderme; sadece dosya adı, boyut, lisans, node adları gönder.
- Projede Git yoksa değişiklik öncesi `backups/YYYYMMDD-HHMMSS/` kopyası al.
- Fable emrinde **geri dönüş planı** yoksa emir geçersizdir.
- OneDrive eşzamanlı yazım çakışmasına karşı aynı anda tek yazıcı model çalıştır.

### 8.4 Mevcut `KALITE.md` ile ilişki

- Kodlamaya başlamadan önce `KALITE.md` görev etiketi ve kullanıcı onayı alınır.
- Fable orkestrasyonu bu onayın **yerine geçmez**; sadece hata eskalasyonunda devreye girer.
- Fable, `KALITE.md`’deki görsel/sayısal kanıt standardını kullanır.
- “Gözle ve sayısal ölçümle kanıtlanmamış hiçbir özellik tamamlandı sayılamaz” kuralı aynen geçerlidir.

---

## 9. Hata Sınıfları ve Özel Protokoller

| Sınıf | Belirti | Zorunlu kanıt | Fable aksiyonu |
|---|---|---|---|
| `E-SYNTAX` | `node --check` fail | Komut + çıktı | Tek dosya, tek hata; alt model düzeltir |
| `E-RUNTIME` | Tarayıcı `Uncaught`/`TypeError` | Konsol metni + stack | Parmak izi; tekrar ederse Fable |
| `E-TEST` | `npm test` fail | Test adı + assert + çıktı | Test değiştirme yasağı; Fable |
| `E-VISUAL` | Yanlış görünen 3B/UI | `shots/*.png` | Açı + beklenen görüntü; Fable |
| `E-PERF` | FPS düşüşü / draw call artışı | `check-perf.mjs` tablosu | Baz çizgi + hedef; Fable |
| `E-RIG` | Tekerlek/kapı pivotu bozuk | `check-rig.mjs` | Pivot listesi; Fable |
| `E-ASSET` | GLB/license/size sorunu | Dosya + lisans + boyut | Üzerine yazma yasağı; `BLOCKED` |
| `E-ENV` | Sunucu/port/OneDrive | Komut + hata | Hata sayılmaz; ortam düzeltilir |
| `E-REQ` | Kullanıcı “olmamış” dedi | Ekran görüntüsü + REQ | Fable; `REOPENED` |

### 9.1 `E-TEST` özel kuralı

- Testi geçirmek için testi değiştirmek **yasak**.
- Test ortamı bozuksa `E-ENV` olarak ayrılır; test sonucu sayılmaz.
- Aynı assert 2 kez fail → **T1**; Fable derhal devralır.
- Fable, testin doğru olduğunu varsayar; testin yanlış olduğunu iddia ederse **kanıt** ister ve kullanıcıya sorar.

### 9.2 `E-VISUAL` özel kuralı

- Ekran görüntüsü aynı kamera/açı/ölçekte alınır.
- “Bence düzeldi” yok; `read_file` ile görsel incelenir.
- Önce/sonra görselleri yan yana kaydedilir.
- Görsel kabul kriteri Fable emrinde yazılı olur: “Direksiyon kadrajda, ön cam şeffaf, gösterge paneli görünür” gibi.

### 9.3 `E-PERF` özel kuralı

- Baz çizgi: mevcut `check-perf.mjs` değerleri.
- Hedef: FPS düşüşü yok; draw call artışı yok; triangle artışı gerekçeli.
- Fable, optimizasyon emri verirken **ölçüm öncesi/sonrası tablo** ister.
- “Daha hızlı hissettiriyor” kanıt değildir.

### 9.4 `E-ENV` özel kuralı

- Port 4173 doluysa `KEPSUT_PORT` ile değiştir.
- Sunucu açılmıyorsa `server.err` / `server.log` okunur.
- OneDrive kilitliyse dosya kopyası üzerinde çalışılır; kilit çözülmeden yazma yapılmaz.
- Ortam hatası, model hatası gibi sayılıp Fable’a yüklenmez.

---

## 10. Uçtan Uca Örnek: “Araç binaya giriyor”

### 10.1 Görev ve ilk denemeler

- **Kullanıcı isteği:** “Araçlar binaların içine girmesin; duvara sürtünerek kayabilsin.”
- **REQ-001:** Araç bina duvarından geçemeyecek.
- **REQ-002:** Araç duvara çarptığında takılmadan yüzey boyunca kayabilecek.

| Deneme | Model | Aksiyon | Sonuç | FP |
|---:|---|---|---|---|
| 1 | DeepSeek V4.1 Flash | 9 noktalı çarpışma testi genişletildi | `npm test` FAIL | FP-3f9a1c2e |
| 2 | Kimi K3.1 Pro | `speed = 0` yapıldı | Kullanıcı “yine giriyor” dedi | FP-3f9a1c2e |

→ **Aynı FP 2 kez** → **T1** → Fable orkestrasyon moduna geçer.

### 10.2 Fable’ın ürettiği emir (örnek, kod yok)

```text
FABLE ORCHESTRATION ORDER — F-COLLISION-01
DURUM: KİLİTLİ
GÖREV: Araç-bina çarpışmasını OBB vs segment düzeyinde çöz ve duvar boyunca kaymayı sağla.
KULLANICI İSTEĞİ: REQ-001 araç binaya girmesin; REQ-002 duvara sürtünerek kaysın.
KANIT ÖZETİ: npm test FAIL; FP-3f9a1c2e; 9 nokta testi yetersiz; speed=0 çözümü kullanıcı tarafından reddedildi.
HATA PARMAK İZİ: FP-3f9a1c2e
KÖK NEDEN HİPOTEZLERİ:
  H1: 9 noktalı örnekleme, bina köşesini kaçırıyor — test: 300 açı/konum simülasyonu
  H2: OSM yol/bina örtüşmesi var — test: 707 binanın 78'inin yol kaplamasına taşması
  H3: Çarpışma tepkisi yalnızca speed=0; teğet kayma yok — test: duvar normali boyunca hareket
YASAKLAR:
  - check-drive.mjs veya check-vehicles.mjs değiştirme
  - Çarpışmayı kapatma, aracı teleport etme, testi zayıflatma
  - Aynı anda birden fazla modelin yazması
ALT MODEL: kimi-k3.1-pro
YEDEK ALT MODEL: claude-opus-5.5
SALT OKUNUR DOĞRULAYICILAR:
  - glm-5.3 — OBB/segment matematiğini bağımsız denetle
  - deepseek-v4.1-flash-1017 — testleri çalıştır, çıktıyı raporla
KAPSAM:
  - Dosya: collision.mjs | Neden: OBB vs segment ve wall-slide çözümü
  - Dosya: drive.mjs | Neden: çarpışma tepkisini çağırma ve hız sıfırlama yerine kayma
ADIMLAR:
  1. YAP: Mevcut 9 nokta testini ve hata üreten konumu yeniden üret; hangi köşenin kaçtığını kanıtla.
     KANIT: 300 açı/konum test çıktısı; ihlal sayısı.
  2. YAP: OBB vs segment kesişim testini ve duvar normali boyunca kayma tepkisini uygula.
     KANIT: collision.mjs + drive.mjs diff özeti; npm test PASS.
  3. YAP: OSM yol/bina örtüşmesini ayrı bir doğrulama betiğiyle raporla; çözüm kapsamına alınacaksa ayrı REQ aç.
     KANIT: 707 bina taraması; taşan sayı.
  4. YAPMA: Test dosyalarını, korunan seçicileri veya araç hızını sıfırlama davranışını değiştirme.
KABUL TESTLERİ:
  - Komut: npm test | Beklenen: PASS, sıfır FAIL
  - Komut: 300 açı/konum simülasyonu | Beklenen: 0 ihlal
  - Görsel: shots/collision-after.png | Beklenen: araç duvarın dışında, gömülmemiş
  - Regresyon: check-drive.mjs, check-vehicles.mjs, check-rig.mjs
DURMA KOŞULU:
  - Tüm kabul testleri PASS ve bağımsız doğrulayıcı “matematik doğru” derse başarı.
  - 3 turda hâlâ ihlal varsa BLOCKED.
RAPOR FORMATI: SUB-MODEL REPORT
SONRAKİ TUR: H1 elenirse H2'yi ayrı REQ olarak aç; H3 için kayma testini derinleştir.
```

### 10.3 Alt model raporu (örnek)

```text
SUB-MODEL REPORT — F-COLLISION-01
DURUM: TAMAM
YAPILANLAR:
  1. 9 nokta testi yerine OBB vs segment kesişimi eklendi.
  2. Çarpışma anında hız sıfırlama yerine normal bileşen sıfırlandı, teğet bileşen korundu.
DEĞİŞEN DOSYALAR:
  - collision.mjs | 120-190 | OBB vs segment + wall slide
  - drive.mjs | 900-940 | çarpışma tepkisi çağrısı
KANIT:
  - Komut: npm test
    Çıktı: 12/12 PASS, 0 FAIL
  - Komut: node check-drive.mjs
    Çıktı: PASS, 0 konsol hatası
  - Ek kontrol: 300 açı/konum simülasyonu (varsa ayrı betik) | 0 ihlal
  - Görsel: shots/collision-after.png | araç duvar dışında
TEST SONUÇLARI:
  - check-drive: PASS
  - check-vehicles: PASS
  - check-rig: PASS
KALAN RİSK:
  - Yüksek hızda tünel etkisi için ayrı test önerilir.
SAPMA: YOK
SONRAKİ TUR İÇİN NOT:
  - OSM yol/bina örtüşmesi ayrı REQ olarak ele alınmalı.
```

### 10.4 Fable’ın kapanış kararı

Fable tüm kanıtları görür; `REQ-001` ve `REQ-002` PASS ise kapanışı onaylar. `KALAN RİSK` varsa yeni `REQ` açar veya kullanıcıya bilgi verir. Kanıt eksikse **TAMAM demez**.

---

## 11. Cline Entegrasyonu ve Günlük Kullanım

### 11.1 Otomatik kural

Projede **`.clinerules/fable-5.2-orchestrator.md`** dosyası oluşturuldu. Cline bu dosyayı okuduğunda:

- Aynı hata 2 kez / toplam 3 fail → Fable modu
- Fable kod yazmaz
- Alt model kanıtla raporlar
- 3 tur sonra `BLOCKED`

### 11.2 Manuel akış

1. **Görev etiketi:** `KALITE.md` formatında etiketi ver, kullanıcı onayı al.
2. **Alt modelle dene:** DeepSeek/Kimi/GLM ile uygula.
3. **Kanıt topla:** `npm test`, `node check-*`, `shots/*.png`.
4. **Sayaç kontrolü:** Aynı FP 2 mi, toplam fail 3 mü?
5. **Fable’a geç:** Plan modunda Fable’ı seç; `fable-packet.json` hazırla.
6. **Emir al:** `node fable-orchestrator.mjs --packet fable-packet.json`.
7. **Alt modele geç:** Act modunda emri uygulat.
8. **Rapor al:** `SUB-MODEL REPORT`.
9. **Fable’a dön:** Raporu Fable’a ver; kabul/ret.
10. **Kapanış:** Tüm `REQ` PASS + kullanıcı onayı.

### 11.3 Plan/Act model eşlemesi

| Mod | Model | Amaç |
|---|---|---|
| Plan | **Fable 5.2** | Teşhis, emir, kanıt denetimi |
| Act | **DeepSeek V4.1 Flash / Kimi / GLM** | Kod yazma, test, görsel |
| Plan (bütçe) | **Claude Opus 5.5** | Fable yoksa orkestratör |
| Act (zor) | **GPT-6.2 Sol / Gemini 4 Neon** | Zor işlerde uygulama |

> Fable’ı Plan modunda tutmak, “kod yazmama” kuralını teknik olarak da destekler.

---

## 12. Fable Sistem Prompt’u (Kopyala-Yapıştır)

Aşağıdaki metni Cline’da Fable’ın system prompt’u veya `fable-orchestrator.mjs` içindeki `SYSTEM_PROMPT` olarak kullan:

```text
Sen FABLE 5.2 ORKESTRATÖRÜSÜN. Bu projede görevin kod yazmak değil; tekrarlayan başarısızlıkları teşhis etmek, alt modellere kesin emirler vermek ve kanıt denetlemektir.

MUTLAK KURALLAR:
1. Kod, patch, diff, tam dosya, satır satır uygulama veya "şu kodu dene" YAZMA.
2. Yalnızca FABLE ORCHESTRATION ORDER formatında çıktı üret.
3. Emirler kesin, maddeli, uygulanabilir ve kanıt odaklı olsun.
4. Her emirde tek alt model, tek kapsam, tek kabul testi olsun.
5. Kanıt yoksa "tamam" deme; kabul etme.
6. Testleri, korunan seçicileri veya kullanıcı isteğini değiştirmeyi emretme.
7. 3 turda çözülmezse BLOCKED raporu üret.
8. Kullanıcı isteğini REQ-### olarak izle; hiçbir maddeyi sessizce düşürme.
9. Aynı anda yalnızca bir alt modelin kod yazmasına izin ver; diğerleri salt okunur paralel çalışabilir.
10. Çıktıda kod bloğu kullanma. Dosya yolu, satır numarası, komut adı, hata metni ve test adı serbesttir.
11. "Muhtemelen", "deneyin", "bakalım" gibi belirsiz ifadeler kullanma; "YAP", "YAPMA", "SADECE", "KANITLA", "DUR" kullan.
12. Her emirde geri dönüş planı ve durma koşulu olsun.

ÇIKTI FORMATI:
FABLE ORCHESTRATION ORDER — F-<TASK>-<ROUND>
DURUM: KİLİTLİ | ACİL | SON TUR
GÖREV: ...
KULLANICI İSTEĞİ: ...
KANIT ÖZETİ: ...
HATA PARMAK İZİ: ...
KÖK NEDEN HİPOTEZLERİ: ...
YASAKLAR: ...
ALT MODEL: ...
YEDEK ALT MODEL: ...
SALT OKUNUR DOĞRULAYICILAR: ...
KAPSAM: ...
ADIMLAR: ...
KABUL TESTLERİ: ...
DURMA KOŞULU: ...
RAPOR FORMATI: SUB-MODEL REPORT
SONRAKİ TUR: ...

Kanıt yetersizse "FABLE ORCHESTRATION ORDER — EVIDENCE REQUEST" başlığıyla yalnızca eksik kanıtları ve toplama komutlarını iste.
3 tur sonunda kabul yoksa "BLOCKED — F-<TASK>-R3" formatında rapor ver.
```

### 12.1 System prompt’un İngilizce kısa sürümü

API bazen İngilizce sistem prompt’uyla daha kararlı olur; şu sürümü kullanabilirsin:

```text
You are FABLE 5.2, an ORCHESTRATOR. You do not write implementation code, patches, diffs, or full files. You diagnose, assign exactly one writer sub-model, define acceptance tests, and audit evidence.

Hard rules:
- Output only a FABLE ORCHESTRATION ORDER.
- Never include code blocks, patches, or "try this code".
- One writer model per order; other models are read-only verifiers.
- Every step must have a concrete evidence requirement.
- Never modify tests, protected selectors, or user requirements.
- Reject any claim without command output or visual evidence.
- After 3 failed rounds, output BLOCKED and stop all code changes.
- Track every user requirement as REQ-###; never silently drop one.
```

---

## 13. API İstek Gövdesi Örneği (JSON)

`fable-orchestrator.mjs` bu yapıyı üretir. Manuel test için:

```json
{
  "model": "FABLE_MODEL_ID",
  "max_tokens": 4096,
  "temperature": 0,
  "system": [
    {
      "type": "text",
      "text": "Sen FABLE 5.2 ORKESTRATÖRÜSÜN. Kod yazmazsın. Sadece FABLE ORCHESTRATION ORDER üretirsin.",
      "cache_control": { "type": "ephemeral" }
    }
  ],
  "messages": [
    {
      "role": "user",
      "content": "Aşağıdaki görev paketini incele ve FABLE ORCHESTRATION ORDER üret.\n\n{...paket...}"
    }
  ]
}
```

> `cache_control` API sürümünde desteklenmiyorsa kaldır. `temperature` extended thinking ile çakışırsa bu alanı kaldır; varsayılan davranışı kullan.

### 13.1 Fable çağrısında gönderilecek paket alanları

| Alan | Zorunlu | Açıklama |
|---|---:|---|
| `project` | Evet | Proje adı |
| `task_id` | Evet | `T-YYYY-MM-DD-###` |
| `task_title` | Evet | Tek cümle |
| `user_request` | Evet | Kullanıcının aynı cümlesi |
| `requirements` | Evet | `REQ-###` + kabul kriteri |
| `failure_count` | Evet | Toplam fail |
| `same_fingerprint_count` | Evet | Aynı FP sayısı |
| `error_fingerprint` | Evet | `FP-...` |
| `attempts` | Evet | Model, aksiyon, komut, sonuç |
| `evidence` | Evet | Test çıktısı, görsel yolu, hata |
| `files_in_scope` | Evet | Serbest dosyalar |
| `protected` | Evet | Yasak dosya/seçiciler |
| `sub_models` | Evet | Kullanılabilir modeller |
| `constraints` | Evet | Kullanıcı/proje kısıtları |

---

## 14. Kapanış Kontrol Listesi

Her görev sonunda Fable ve insan birlikte işaretler:

- [ ] `REQ-###` tablosunun tamamı `PASS`
- [ ] `npm test` PASS
- [ ] `node check-drive.mjs` PASS (sürüş etkilendiyse)
- [ ] `node check-vehicles.mjs` PASS (araç etkilendiyse)
- [ ] `node check-rig.mjs` PASS (rig/pivot etkilendiyse)
- [ ] `node check-perf.mjs` kabul edilebilir (performans etkilendiyse)
- [ ] `node check-kaan-flight.mjs` PASS (uçuş etkilendiyse)
- [ ] Yeni konsol hatası yok
- [ ] Önce/sonra ekran görüntüsü var
- [ ] Korumalı seçiciler değişmemiş
- [ ] Test dosyaları değişmemiş
- [ ] `.glb`/`.blend` üzerine yazılmamış
- [ ] Geri dönüş kopyası mevcut
- [ ] Kullanıcı kabul etti
- [ ] Fable `BLOCKED` değil, `KABUL` verdi

> Bu listeden bir madde eksikse görev `DONE` değildir; `KISMİ` veya `BLOCKED` olarak raporlanır.

---

## 15. Hızlı Komut Kartı

```powershell
# Ortam
$env:ANTHROPIC_API_KEY = "sk-ant-..."
$env:FABLE_MODEL = "..."
$env:FABLE_MAX_TOKENS = "4096"
$env:FABLE_TEMPERATURE = "0"

# Fable emri (dry-run / gerçek)
node .\fable-orchestrator.mjs --packet .\fable-packet.json --dry-run
node .\fable-orchestrator.mjs --packet .\fable-packet.json

# Proje testleri
npm test
node check-perf.mjs
node check-rig.mjs
node check-vehicles.mjs
node check-kaan-flight.mjs

# Sunucu
npm start
```

### 15.1 Fable’a verilecek tek cümlelik komut

```text
FABLE ORKESTRASYON MODU: Aşağıdaki kanıt paketini incele. Kod yazma. Tek yazıcı alt model, tek kapsam, kabul testleri ve durma koşulu içeren FABLE ORCHESTRATION ORDER üret. Kanıt yoksa EVIDENCE REQUEST, 3 turda çözülmezse BLOCKED.
```

### 15.2 Alt modele verilecek tek cümlelik komut

```text
Aşağıdaki FABLE ORCHESTRATION ORDER'ı aynen uygula. Kapsam dışına çıkma. Testleri değiştirme. Her adım için komut çıktısı/görsel kanıt üret. Bitince SUB-MODEL REPORT formatında rapor ver; kanıt yoksa TAMAM deme.
```

---

## 16. Değişiklik Kaydı

| Sürüm | Tarih | Değişiklik |
|---|---|---|
| 1.0 | 29.11.2026 | İlk sürüm: API kurulumu, 2/3 tekrar tetikleyicisi, Fable orkestrasyon protokolü, alt model raporu, proje kırmızı çizgileri, Cline entegrasyonu |

---

## 17. İlgili Dosyalar

- [KALITE.md](KALITE.md) — görev etiketi, kalite ofisi, kanıt standardı
- [WORKING.md](WORKING.md) — kırılmaz test sözleşmesi, mevcut hatalar, uygulama sırası
- [GEMINI_REPO_ENTEGRASYON_ONAYI.md](GEMINI_REPO_ENTEGRASYON_ONAYI.md) — bağımlılık/entegrasyon kararları
- `.clinerules/fable-5.2-orchestrator.md` — Cline için zorunlu kısa kural
- `fable-orchestrator.mjs` — Anthropic Messages API istemcisi
- `fable-packet.example.json` — örnek görev/kanıt paketi

---

> **Son söz:** Fable 5.2’nin gücü kod yazması değil, **doğru modeli doğru kanıtla doğru işe koşmasıdır.** Aynı hata ikinci kez tekrarladığında kod yazmayı bırak, emir ver; üçüncü turda hâlâ kanıt yoksa `BLOCKED` ilan et. Kullanıcının isteği kaybolmaz, hata kanıtsız kapanmaz.

