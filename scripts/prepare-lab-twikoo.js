// Bundle the same pinned Twikoo frontend served by the official npm package.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const version = process.env.NEXT_PUBLIC_HOUTTUYNIA_TWIKOO_VERSION || '2.0.20'
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid Twikoo frontend version')
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-twikoo-'))
try {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  execFileSync(npm, ['pack', 'twikoo@' + version, '--ignore-scripts', '--pack-destination', temp], { stdio: 'inherit', shell: process.platform === 'win32' })
  execFileSync('tar', ['-xzf', path.join(temp, 'twikoo-' + version + '.tgz'), '-C', temp], { stdio: 'inherit' })
  const source = path.join(temp, 'package', 'dist')
  if (!fs.statSync(path.join(source, 'twikoo.min.js')).size) throw new Error('Missing Twikoo bundle')
  const target = path.resolve(__dirname, '../public/houttuynia/vendor/twikoo', version)
  fs.mkdirSync(target, { recursive: true })
  fs.copyFileSync(path.join(source, 'twikoo.min.js'), path.join(target, 'twikoo.min.js'))
  const locales = path.join(source, 'locales')
  if (fs.existsSync(locales)) fs.cpSync(locales, path.join(target, 'locales'), { recursive: true })
  for (const name of ['LICENSE', 'LICENSE.md', 'LICENSE.txt']) {
    const license = path.join(temp, 'package', name)
    if (fs.existsSync(license)) fs.copyFileSync(license, path.join(target, name))
  }
  console.log('Prepared local Twikoo frontend', version)
} finally {
  fs.rmSync(temp, { recursive: true, force: true })
}

require('./prepare-lab-heic.js')
