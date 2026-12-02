import { execFileSync } from 'node:child_process';

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

try {
  if (git('status', '--porcelain')) {
    throw new Error('Yerel değişiklikler var. Önce kendi dalında commit et veya ayrı bir çalışma klasörü kullan.');
  }
  if (git('branch', '--show-current') !== 'main') {
    throw new Error('Bu komut yalnızca temiz main dalını günceller. Görev dalını kendi akışında güncelle.');
  }
  git('fetch', 'origin', 'main');
  git('merge', '--ff-only', 'origin/main');
  console.log('main güncel:', git('rev-parse', '--short', 'HEAD'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
