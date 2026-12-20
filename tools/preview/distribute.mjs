// Preserve the host imports and the readable simulation/test seams verbatim.
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('.', import.meta.url))
const read = path => readFileSync(dir + path, 'utf8')
const result = await build({
  entryPoints: [dir + '../../src/render.js'], nodePaths: [dir + 'node_modules'],
  bundle: true, loader:{'.css':'text','.webp':'dataurl'}, format: 'iife', globalName: 'OfficeView', minify: true,
  target: 'es2022', write: false, legalComments: 'inline'
})
const source = '// Generated with node tools/preview/distribute.mjs from src/.\n' +
  read('../../src/office.js') + '\n/* Three.js\n' + read('node_modules/three/LICENSE') +
  '*/\n' + result.outputFiles[0].text.replace(/[ \t]+$/gm,'')
if (process.argv.includes('--check')) {
  if (source !== read('../../plugin.js')) throw Error('Stale plugin.js. Run node tools/preview/distribute.mjs')
} else writeFileSync(dir + '../../plugin.js',source)
