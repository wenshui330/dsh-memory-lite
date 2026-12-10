#!/usr/bin/env node
/**
 * 校验「源码自编译」与「预编译包」完全一致。
 *
 * 步骤：用当前源码重新 build 一次 → 重新压一次 zip →
 * 与 release/manifest.json 里记录的 treeHash、逐文件哈希、压缩包哈希对比。
 * 任何一项对不上就以非零状态退出。
 */
import { readFileSync, rmSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildInto } from './build.mjs'
import { sha256 } from './util.mjs'
import { makeZip } from './zip.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const RELEASE = join(ROOT, 'release')
const VERIFY_DIR = join(ROOT, '.verify-dist')
const manifestPath = join(RELEASE, 'manifest.json')

const errors = []
const fail = message => errors.push(message)

if (!existsSync(manifestPath)) {
  console.error('release/manifest.json 不存在，先跑 npm run pack')
  process.exit(1)
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

const built = buildInto(VERIFY_DIR)

if (built.version !== manifest.version) fail(`版本不一致：源码 ${built.version} / 发布 ${manifest.version}`)
if (built.treeHash !== manifest.treeHash) fail(`treeHash 不一致：源码 ${built.treeHash} / 发布 ${manifest.treeHash}`)

const builtByPath = new Map(built.files.map(entry => [entry.path, entry]))
const releasedByPath = new Map(manifest.files.map(entry => [entry.path, entry]))

for (const released of manifest.files) {
  const current = builtByPath.get(released.path)
  if (!current) {
    fail(`源码里没有发布包中的文件：${released.path}`)
    continue
  }
  if (current.sha256 !== released.sha256) fail(`${released.path} 哈希不一致`)
  if (current.bytes !== released.bytes) fail(`${released.path} 大小不一致`)
}
for (const current of built.files) {
  if (!releasedByPath.has(current.path)) fail(`发布包里缺少源码文件：${current.path}`)
}

// 用当前源码重新压一次，压缩包的哈希也必须一样
const folder = `dsh-memory-lite-${built.version}`
const archive = makeZip(built.files.map(entry => ({ path: `${folder}/${entry.path}`, data: entry.data })))
const archiveHash = sha256(archive)
if (archiveHash !== manifest.archive.sha256) {
  fail(`压缩包哈希不一致：源码 ${archiveHash} / 发布 ${manifest.archive.sha256}`)
}

rmSync(VERIFY_DIR, { recursive: true, force: true })

if (errors.length > 0) {
  console.error('校验失败：')
  for (const message of errors) console.error('  - ' + message)
  process.exit(1)
}

console.log('校验通过：源码自编译 == 预编译包')
console.log(`  treeHash   ${built.treeHash}`)
console.log(`  压缩包哈希 ${archiveHash}`)
