import react from '@vitejs/plugin-react'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** GitHub Pages 專案網址係 /repo/。本地開發唔設呢個變數，仍然用 /。 */
const pagesBase = process.env.VITE_PAGES_BASE?.trim() || '/'

function pagesAssetBase(base: string): Plugin {
  const prefix = base.endsWith('/') ? base : `${base}/`
  return {
    name: 'pages-asset-base',
    apply: 'build',
    transform(code, id) {
      if (prefix === '/' || id.includes('node_modules')) return null
      if (!/\.(tsx?|css)$/.test(id.split('?')[0] ?? id)) return null
      if (!code.includes('/game-art/')) return null
      return code.replace(/(['"`])\/game-art\//g, `$1${prefix}game-art/`)
    },
    writeBundle() {
      if (prefix === '/') return
      const file = resolve('dist/manifest.webmanifest')
      if (!existsSync(file)) return
      writeFileSync(file, readFileSync(file, 'utf8').replace(/"\//g, `"${prefix}`))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: pagesBase,
  plugins: [react(), pagesAssetBase(pagesBase)],
  // 寫字紀錄 appVersion (src/records/appInfo.ts)
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
})
