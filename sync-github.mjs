import { execSync } from 'node:child_process';
import { existsSync, cpSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const cwd = process.cwd();
const repoUrl = 'https://github.com/aiallprjcts/agent-skills.git';
const repoDir = join(cwd, '.agents', 'agent-skills-repo');
const targetSkillsDir = join(cwd, '.agents', 'skills');

console.log('GitHub deposu senkronize ediliyor: ' + repoUrl);
if (existsSync(repoDir)) {
  execSync('git pull', { cwd: repoDir, stdio: 'inherit' });
} else {
  execSync(`git clone ${repoUrl} "${repoDir}"`, { stdio: 'inherit' });
}

const sourceSkillsDir = join(repoDir, 'skills');
if (existsSync(sourceSkillsDir)) {
  console.log('Skill dosyaları .agents/skills içine kopyalanıyor...');
  cpSync(sourceSkillsDir, targetSkillsDir, { recursive: true, force: true });
}

console.log('Senkronize edilen güncel skiller:');
for (const entry of readdirSync(targetSkillsDir)) {
  console.log(' - ' + entry);
}
