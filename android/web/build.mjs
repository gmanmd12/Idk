// Puts the page together for the phone app: a copy of ../../app plus the phone side.   node build.mjs <output folder>
import { build } from 'esbuild';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '../../app'), out = path.resolve(process.argv[2]);
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(app, out, { recursive: true });
await build({ entryPoints: [path.join(here, 'phone.js')], outfile: path.join(out, 'js/phone.js'), bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'chrome110', legalComments: 'none', logLevel: 'warning' });
fs.copyFileSync(path.join(here, 'node_modules/@anthropic-ai/sdk/LICENSE'), path.join(out, 'js/phone-licence.txt')); // the bundled Claude library asks for its notice to travel with it
const page = path.join(out, 'index.html'), html = fs.readFileSync(page, 'utf8');
// the page may only run its own files and only talk to Claude
const rules = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob: https://api.anthropic.com; base-uri 'none'; form-action 'none'";
const next = html.replace(/<meta name="claude:search"[^>]*>\n/, '').replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${rules}">`).replace('<link rel="icon"', '<script src="js/phone.js"></script>\n<link rel="icon"');
if (!next.includes('js/phone.js') || !next.includes('Content-Security-Policy')) throw new Error('index.html changed: the phone side was not added');
fs.writeFileSync(page, next);
