# Godot 4.7.2 Hareket ve Fizik Zorunlu Kuralı

Kullanıcı **"Godot"** dediğinde (veya sesli dikte ile `gold`, `godos`, `gods`, `godaddy` vb. kastedildiğinde) derhal şu üç dosyayı oku:
- `.agents/skills/godot-hareket-fizik/SKILL.md`
- `.agents/skills/godot-hareket-fizik/references/godot-3d-hareket-katalogu.md`
- `.agents/skills/godot-hareket-fizik/references/kepsut-glb-rig-haritasi.md`

## Mutlak Sınırlar

1. **Yeni 3B Model veya Görsel Tasarım Üretme:** Godot'da `CSG*`, `PrimitiveMesh`, `SurfaceTool`, `ArrayMesh` veya kodla bina, araç, kamyon kasası, parça, doku ya da görsel tasarım üretmek yasaktır.
2. **Yalnızca Hazır Blender Modellerine Hareket ve Fizik Kazandır:** Tüm odak; depodaki hazır `.glb` / `.blend` modellerinin fizik motoru (**Godot 4.7.2-stable + Jolt Physics**), süspansiyon, aktarma organları (`vehicle-specs.mjs`, `drivetrain-sim.mjs`), aerodinamik (`flight-fdm.mjs`), eklemler (`Joint3D`), ters kinematik (`IKModifier3D` / `TwoBoneIK3D`), `AnimationTree`, çarpışma, ragdoll ve oyun içi mevcut mekaniklerin geliştirilmesidir.
3. **Ortak GitHub İki Bilgisayar Kuralı:** Hem yerel bilgisayar hem dışarıdan GitHub (`aiallprjcts/kerem-3d-modeller`) ile bağlanan bilgisayar Godot 4.7.2 üzerinde aynı "üretimsiz, salt fizik ve hareket" disipliniyle çalışır. Git LFS dosyaları tam inmeden (`git lfs pull`) sahne kurulmaz; `.glb`/`.blend` dosyalarının üzerine yazılmaz; her varlık `godot/` altında ayrı `Inherited Scene (.tscn)` olarak tutulur.
4. **Varsayma, Sor — Onaysız Koda Başlama:** Belirsiz noktaları tahmin etme; kullanıcıya sor ve `KALITE.md` onayı almadan hiçbir `.gd` / `.tscn` / `project.godot` kodlamasına başlama.
