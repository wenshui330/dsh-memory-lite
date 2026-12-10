#!/usr/bin/env node
/**
 * src/ -> dist/：生成可以直接装进 DSH profile 的插件包。
 *
 * 这一步是确定性的：不写时间戳、不依赖平台、文本统一 LF、文件按路径排序。
 * 任何人跑 `npm run build`，得到的字节与发布出去的包完全一致。
 *
 *   node scripts/build.mjs            生成 dist/
 *   node scripts/build.mjs --out <dir>  生成到别处（verify 用）
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { normalizeBytes, readTree, treeHash, walkFiles } from './util.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const SRC = join(ROOT, 'src')
const LICENSE = join(ROOT, 'LICENSE')

/** dist 的 package.json：字段与顺序固定，版本号取自仓库根 package.json。 */
function distManifest(rootPackage) {
  return {
    name: rootPackage.name,
    version: rootPackage.version,
    description: rootPackage.description,
    license: rootPackage.license,
    author: rootPackage.author,
    repository: rootPackage.repository,
    keywords: rootPackage.keywords,
    type: 'module',
    exports: {
      '.': './index.js',
      './client': './client.js',
      './locale/*.json': './locale/*.json',
      './icon': './icon.svg',
      './package.json': './package.json',
    },
    files: ['index.js', 'client.js', 'lib', 'locale', 'docs', 'cordis.patch.yml', 'icon.svg', 'LICENSE', 'README.md'],
    dsh: {
      bundle: { patch: './cordis.patch.yml' },
      client: { platform: 'web', inject: ['@deepseek-ai/dsh-client-ui-slots'] },
    },
  }
}

/**
 * 把 src/ 复制成 dist/ 并写出清单。
 * @param {string} outDir 输出目录
 * @returns {{files: object[], treeHash: string, version: string}}
 */
export function buildInto(outDir) {
  const rootPackage = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })

  for (const rel of walkFiles(SRC)) {
    const target = join(outDir, rel)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, normalizeBytes(readFileSync(join(SRC, rel))))
  }

  // LICENSE 与 README 也进包（分发要求 + npm 页面需要 README）
  writeFileSync(join(outDir, 'LICENSE'), normalizeBytes(readFileSync(LICENSE)))
  writeFileSync(join(outDir, 'README.md'), normalizeBytes(readFileSync(join(ROOT, 'README.md'))))

  writeFileSync(
    join(outDir, 'package.json'),
    Buffer.from(JSON.stringify(distManifest(rootPackage), null, 2) + '\n', 'utf8'),
  )

  const entries = readTree(outDir)
  return { files: entries, treeHash: treeHash(entries), version: rootPackage.version }
}

const invokedDirectly = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  const flagIndex = process.argv.indexOf('--out')
  const outDir = flagIndex > -1 && process.argv[flagIndex + 1]
    ? join(process.cwd(), process.argv[flagIndex + 1])
    : join(ROOT, 'dist')
  const result = buildInto(outDir)
  console.log(`dist 已生成：${outDir}`)
  console.log(`  文件 ${result.files.length} 个`)
  console.log(`  treeHash ${result.treeHash}`)
}
