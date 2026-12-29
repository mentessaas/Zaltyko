// The sample club of the web (/demo), in one file for the app: with it the app can be tried with no account and no
// server. It is made, never edited:
//   node tools/sync-demo.mjs          writes it again (the packages of the web have to be installed)
// A test of the web fails when it is out of date (tests/app-demo.test.ts).
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const web = createRequire(join(root, 'package.json'));
const FILE = join(root, 'mobile', 'lib', 'demo', 'sample-club.js');

export async function sampleClub() {
  // It comes with tsx, that the web already has.
  const { build } = createRequire(web.resolve('tsx/package.json'))('esbuild');
  const { outputFiles } = await build({
    absWorkingDir: root,
    entryPoints: ['src/modules/demo/app-demo.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2020',
    charset: 'utf8',
    legalComments: 'none',
    alias: { '@': join(root, 'src') },
    define: { 'process.env': '{}' },
    banner: { js: '/* Made by tools/sync-demo.mjs from src/modules/demo of the web. Never edited here. */' },
    plugins: [
      {
        // The schemas of the server check nothing here, and zod is not in the app.
        name: 'no-zod',
        setup({ onResolve, onLoad }) {
          onResolve({ filter: /^zod$/ }, () => ({ path: 'zod', namespace: 'none' }));
          onLoad({ filter: /.*/, namespace: 'none' }, () => ({
            contents: 'const any = new Proxy(() => {}, { get: () => any, apply: () => any }); export const z = any;',
          }));
        },
      },
    ],
  });
  return outputFiles[0].text;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(FILE, await sampleClub());
  console.log('written', FILE);
}
