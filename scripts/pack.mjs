#!/usr/bin/env node
/**
 * 生成发布物：
 *   release/dsh-memory-lite-<version>.zip   预编译包（内容 = dist/）
 *   release/manifest.json                   文件哈希 + treeHash + 压缩包哈希
 *   release/SHA256SUMS                      给人用的校验清单
 *
 * 全程确定性：同样的源码总是得到同样的字节和同样的哈希。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildInto } from './build.mjs'
import { sha256 } from './util.mjs'
import { makeZip } from './zip.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(ROOT, 'dist')
const RELEASE = join(ROOT, 'release')

const { files, treeHash, version } = buildInto(DIST)
const folder = `dsh-memory-lite-${version}`
const archive = makeZip(files.map(entry => ({ path: `${folder}/${entry.path}`, data: entry.data })))
const archiveName = `dsh-memory-lite-${version}.zip`

mkdirSync(RELEASE, { recursive: true })
writeFileSync(join(RELEASE, archiveName), archive)

const manifest = {
  name: 'dsh-memory-lite',
  version,
  algorithm: 'sha256',
  treeHash,
  archive: {
    path: `release/${archiveName}`,
    sha256: sha256(archive),
    bytes: archive.length,
  },
  files: files.map(entry => ({ path: entry.path, sha256: entry.sha256, bytes: entry.bytes })),
}
writeFileSync(join(RELEASE, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')

const sums = [
  ...manifest.files.map(entry => `${entry.sha256}  dist/${entry.path}`),
  `${manifest.archive.sha256}  ${manifest.archive.path}`,
].join('\n') + '\n'
writeFileSync(join(RELEASE, 'SHA256SUMS'), sums)

console.log('release/ 已生成')
console.log(`  版本      ${version}`)
console.log(`  文件      ${files.length} 个`)
console.log(`  treeHash  ${treeHash}`)
console.log(`  压缩包    ${archiveName} (${archive.length} 字节)`)
console.log(`  压缩包哈希 ${manifest.archive.sha256}`)
