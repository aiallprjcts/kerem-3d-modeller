import { execSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';

const repoUrl = 'https://github.com/aiallprjcts/kerem-3d-modeller.git';

function exec(cmd) {
  console.log(`> ${cmd}`);
  try {
    execSync(cmd, { stdio: 'inherit' });
    return true;
  } catch (err) {
    console.error(`Komut hatası: ${cmd}`);
    return false;
  }
}

console.log('=== Kepsut 3D Modeller GitHub Aktarımı Başlatılıyor ===');

// 1. Kilit kontrolü
if (existsSync('.git/index.lock')) {
  try {
    unlinkSync('.git/index.lock');
    console.log('index.lock kaldırıldı.');
  } catch (e) {
    console.log('Kilit uyarısı:', e.message);
  }
}

// 2. Git ve Kimlik Yapılandırması
if (!existsSync('.git')) {
  exec('git init -b main');
}
exec('git config user.name "aiallprjcts"');
exec('git config user.email "aiallprjcts@gmail.com"');

// 3. Git LFS (Büyük 3B Modeller için)
exec('git lfs install');
exec('git lfs track "*.glb"');
exec('git lfs track "*.zip"');
exec('git lfs track "*.blend"');
exec('git lfs track "*.fbx"');

// 4. Dosyaları Ekle ve Commit Et
exec('git add .gitattributes');
exec('git add .gitignore');
exec('git add .');
exec('git commit -m "feat: Kepsut 3D modelleri, FiveM/Three.js surus prototipi ve ortak varliklar"');

// 5. Remote ve Push
try { execSync('git remote remove origin', { stdio: 'ignore' }); } catch {}
exec(`git remote add origin ${repoUrl}`);
exec('git branch -M main');

console.log(`=== ${repoUrl} Adresine Yükleniyor ===`);
exec('git push -u origin main');

console.log('=== İşlem Tamamlandı ===');
