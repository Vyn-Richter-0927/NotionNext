// Pinned, same-origin HEIF decoder; no client CDN or external conversion service.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const version = '1.6.7'
const integrity = 'GCPYNl86u6eZ7mr2aa+uQB+PrQOVKSBYfH8esovr8kh2c6EYQSDYIJ6uhXSmM2hPC8PdBVJ/Trn0jnfM9H9gvg=='
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-heic-'))
try {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  execFileSync(npm, ['pack', 'heic-to@' + version, '--ignore-scripts', '--pack-destination', temp], { stdio: 'inherit', shell: process.platform === 'win32' })
  const archive = path.join(temp, 'heic-to-' + version + '.tgz')
  if (createHash('sha512').update(fs.readFileSync(archive)).digest('base64') !== integrity) throw new Error('HEIF decoder integrity check failed')
  execFileSync('tar', ['-xzf', archive, '-C', temp], { stdio: 'inherit' })
  const source = path.join(temp, 'package')
  const target = path.resolve(__dirname, '../public/houttuynia/vendor/heic-to', version)
  fs.mkdirSync(target, { recursive: true })
  fs.copyFileSync(path.join(source, 'dist/csp/heic-to.min.js'), path.join(target, 'heic-to.min.js'))
  fs.copyFileSync(path.join(source, 'LICENSE'), path.join(target, 'LICENSE'))
  fs.copyFileSync(path.join(source, 'README.md'), path.join(target, 'README.md'))
  fs.copyFileSync(archive, path.join(target, 'heic-to-source-package.tgz'))
  console.log('Prepared local HEIF decoder', version)
} finally {
  fs.rmSync(temp, { recursive: true, force: true })
}
