// GitHub Pages'e yayın: dist-pages klasörünü gh-pages dalına gönderir.
// Kullanım: npm run deploy:pages
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const run = (cmd, cwd) => execSync(cmd, { stdio: 'inherit', cwd });
const remote = execSync('git remote get-url origin').toString().trim();

run('npm run build:pages');
writeFileSync('dist-pages/.nojekyll', '');
run('git init -q -b gh-pages', 'dist-pages');
run('git add -A', 'dist-pages');
run('git -c user.name="My Little Finance" -c user.email="deploy@users.noreply.github.com" commit -q -m "Yayın"', 'dist-pages');
run(`git push -q -f ${remote} gh-pages`, 'dist-pages');
console.log('Yayınlandı: https://sudee20g-lgtm.github.io/my-little-finance/');
