# Ortak çalışma ve oyun açma

Bu belge Codex, OpenCode, Google Antigravity ve Claude tarafından aynı şekilde uygulanır. `AGENTS.md` içindeki proje kuralları ayrıca geçerlidir.

## Oynanabilir sürüm

Kök dizindeki Three.js oyunu oynanabilir prototiptir. İlk kurulumda `git lfs install`, `git lfs pull`, `npm ci` çalıştır. Sonra depo kökünde `npm start` çalıştır ve terminalin yazdırdığı `http://127.0.0.1:<port>/` adresini bilgisayarın tarayıcısında aç. Yüklenmeyi `#mission` içindeki paralel park görevi ve etkin Garaj düğmesiyle doğrula. Antigravity dahil her ajan bu akışı uygulayabilir. Sunucu çalışıyorsa ikinci bir sunucu başlatmadan mevcut adrese git. `README.md` oyun kontrollerini açıklar.

## Güncel çalışmayı alma

İşe başlamadan önce `npm run sync` çalıştır. Komut GitHub'daki `main` dalını getirir ve yerel `main` temizse yalnızca hızlı ileri günceller. Yerel değişiklik veya farklı dal varsa durur. Böyle bir durumda kullanıcının değişikliklerini sakla, silme ve üzerine yazma. Ağ bağlantısı yoksa yerel sürümle çalıştığını açıkça belirt.

## Aynı anda geliştirme

Her bilgisayar ve ajan görevi ayrı bir Git çalışma klasöründe ve ayrı dalda geliştirir. Dal adı `codex/<gorev>`, `antigravity/<gorev>`, `opencode/<gorev>` veya `claude/<gorev>` biçiminde olsun. Mevcut çalışma klasöründe başka bir ajan veya insanın kaydedilmemiş dosyaları varsa yeni `git worktree` kullan. Aynı `.tscn` veya kaynak dosyayı iki dalda eşzamanlı düzenlememek için görev sahibini paylaş. Oyun varlıkları Git LFS üzerinden gelir.

İş bitince ilgili testleri çalıştır, görev dalını `origin` üzerine gönder ve GitHub değişiklik isteği aç. Değişiklikleri `main` dalına yalnızca güncel dal üzerinde testler geçtikten ve GitHub çakışma göstermedikten sonra birleştir. İki ajan aynı anda `main` dalına doğrudan push yapmaz. Başarısız `push`, `pull` veya birleştirmede `--force`, `reset --hard` ve otomatik dosya silme kullanma. Durumu kullanıcıya bildir.

## Yedekleme doğrulaması

Yerel commit tek başına GitHub yedeği değildir. Push sonrasında `git ls-remote origin refs/heads/<dal>` çıktısındaki commit kimliğini `git rev-parse HEAD` ile karşılaştır. Git LFS nesnelerinin push sırasında yüklendiğini doğrula. GitHub'a gitmemiş iş için “yedeklendi” deme.
