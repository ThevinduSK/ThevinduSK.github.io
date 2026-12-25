// Lists what is left before this site goes public: sections someone must approve (data-clear) and gaps to fill (data-todo).
import fs from 'node:fs';
import path from 'node:path';
import { PAGES } from './stamp.mjs';
const by = {};
for (const f of PAGES) for (const [, who, inner] of fs.readFileSync(f, 'utf8').matchAll(/<section[^>]*data-clear="([^"]+)"[^>]*>(.*?)<\/section>/gs)) ((by[who] ||= {})[path.basename(f)] ||= []).push(...[...inner.matchAll(/<h[12][^>]*>(.*?)<\/h[12]>/gs)].map(m => m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()));
for (const [who, pages] of Object.entries(by)) { console.log(`\nNeeds approval from: ${who}`); for (const [p, t] of Object.entries(pages)) console.log(`  ${p}: ${t.join('; ')}`); }
console.log('\nStill to fill in');
for (const f of PAGES) for (const [, what] of fs.readFileSync(f, 'utf8').matchAll(/data-todo="([^"]+)"/g)) console.log(`  ${path.basename(f)}: ${what}`);
