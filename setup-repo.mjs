import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

function run(cmd) {
  console.log(`> ${cmd}`);
  try {
    const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    if (out.trim()) console.log(out.trim());
    return true;
  } catch (err) {
    console.error(`Hata (${cmd}):`, err.stderr || err.message);
    return false;
  }
}

console.log('=== Git Deposu ve LFS Kurulumu Başlatılıyor ===');

// 1. Git init
if (!existsSync('.git')) {
  run('git init -b main');
}

// 2. Git LFS kurulumu ve dosya tipleri
run('git lfs install');
run('git lfs track "*.glb"');
run('git lfs track "*.zip"');
run('git lfs track "*.blend"');
run('git lfs track "*.fbx"');

// 3. Dosyaları ekle
run('git add .gitattributes');
run('git add .gitignore');
run('git add .');

// 4. İlk commit
run('git commit -m "feat: Kepsut 3D modelleri, FiveM/Three.js surus prototipi ve ortak varliklar"');

// 5. GitHub reposu oluştur ve push et
console.log('=== GitHub Deposu Oluşturuluyor (Private) ===');
const created = run('gh repo create Kerem-3d-modeller --private --source=. --remote=origin --push');
if (!created) {
  console.log('gh repo create alternatif denemesi (remote kontrolü)...');
  run('git branch -M main');
  run('git push -u origin main');
}

console.log('=== Tamamlandı ===');
