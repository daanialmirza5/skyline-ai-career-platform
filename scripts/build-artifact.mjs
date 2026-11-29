// Builds a single self-contained HTML page of Skyline (JS + three.js + CSS inlined)
// for hosting as a claude.ai artifact, where Claude AI runs via the viewer's account.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist', 'artifact');

const js = await build({
  entryPoints: [path.join(root, 'public/js/app.js')],
  bundle: true, format: 'esm', minify: true, write: false, target: 'es2020', legalComments: 'none',
});
const bundle = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await readFile(path.join(root, 'public/css/style.css'), 'utf8');
const html = await readFile(path.join(root, 'public/index.html'), 'utf8');
const body = html.split('<body>')[1].split('<script type="module"')[0].trim();

const page = `<title>Skyline</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
${css}
</style>
${body}
<script type="module">
${bundle}
</script>
`;
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'index.html'), page);
console.log(`Built ${path.relative(root, path.join(out, 'index.html'))} (${(page.length / 1024).toFixed(0)} KB)`);
