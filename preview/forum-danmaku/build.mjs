// Self-contained review only. No runtime entry points import this folder.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
export function preview({ smoke = false } = {}) {
  const scripts = ['demo', 'policy', 'forum', 'main']
  let page = read('index.html').replace('%%css%%', () => read('paper.css') + '\n')
  for (const script of scripts) page = page.replace('%%' + script + '%%', () => read(script + '.js') + '\n')
  page = page.replace(/@@([a-z0-9./-]+)@@/g, (_, path) => {
    const bytes = readFileSync(new URL('../../assets/' + path, import.meta.url))
    const mime = path.endsWith('.svg') ? 'svg+xml' : 'webp'
    return 'data:image/' + mime + ';base64,' + bytes.toString('base64')
  })
  if (smoke) page = page.replace('</body>', () => '<script>' + read('smoke.js') + '</script></body>')
  return page
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Specify an output HTML filename')
  writeFileSync(process.argv[2], preview({smoke:process.argv.includes('--smoke')}), {flag:'wx'})
}
