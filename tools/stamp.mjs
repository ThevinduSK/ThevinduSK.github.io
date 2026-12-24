// Writes one version number, made from the contents of the CSS and JavaScript, into every page.
// Browsers then fetch all of them fresh together after a change. Usage: npm run stamp
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGES = fs.readdirSync(root).filter(f => f.endsWith('.html')).map(f => path.join(root, f));
const files = ['js'].flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js')).sort().map(f => `${d}/${f}`));

export function stamped(page) {
  const h = createHash('sha256');
  for (const f of ['styles.css', ...files]) h.update(f).update(fs.readFileSync(path.join(root, f)));
  const v = h.digest('hex').slice(0, 8);
  const map = JSON.stringify({ imports: Object.fromEntries(files.filter(f => f !== 'js/app.js').map(f => [`./${f}`, `./${f}?v=${v}`])) });
  return fs.readFileSync(page, 'utf8')
    .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${map}</script>`)
    .replace(/(styles\.css|js\/app\.js)\?v=\w+/g, `$1?v=${v}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) { for (const p of PAGES) fs.writeFileSync(p, stamped(p)); console.log(`${PAGES.length} pages stamped`); }
