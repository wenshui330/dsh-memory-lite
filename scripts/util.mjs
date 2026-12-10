/** 构建脚本共用的小工具。 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix, sep } from 'node:path'

/** 递归列出目录下的所有文件，返回按路径排序的相对路径（统一成 / 分隔）。 */
export function walkFiles(dir, prefix = '') {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const rel = prefix ? `${prefix}/${name}` : name
    const info = statSync(full)
    if (info.isDirectory()) out.push(...walkFiles(full, rel))
    else if (info.isFile()) out.push(rel)
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** 文本统一成 LF；二进制原样返回。 */
export function normalizeBytes(buffer) {
  if (buffer.includes(0)) return buffer
  return Buffer.from(buffer.toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8')
}

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

/** 读一个目录树，返回 [{ path, sha256, bytes, data }]，路径排序。 */
export function readTree(dir) {
  return walkFiles(dir).map(rel => {
    const data = readFileSync(join(dir, rel.split(posix.sep).join(sep)))
    return { path: rel, data, bytes: data.length, sha256: sha256(data) }
  })
}

/** 目录树指纹：对「hash + 路径」排序后的清单再取一次 sha256。 */
export function treeHash(entries) {
  const lines = entries
    .map(entry => `${entry.sha256}  ${entry.path}`)
    .sort()
    .join('\n')
  return sha256(Buffer.from(lines + '\n', 'utf8'))
}
