/**
 * 确定性的 ZIP 写盘器：只用 store（不压缩），固定时间戳为 1980-01-01，
 * 条目顺序由调用方给定（按路径排序）。同样的输入在任何平台、任何时间
 * 都会产出同一个字节序列，所以压缩包的 sha256 可以写进发布清单里。
 */
import { crc32 as zlibCrc32 } from 'node:zlib'

const TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    table[index] = value >>> 0
  }
  return table
})()

function crcFallback(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function crc32Of(buffer) {
  try {
    if (typeof zlibCrc32 === 'function') return zlibCrc32(buffer) >>> 0
  } catch {
    /* 回退到手写实现 */
  }
  return crcFallback(buffer)
}

const DOS_DATE = 0x0021 // 1980-01-01
const DOS_TIME = 0x0000
const UTF8_FLAG = 0x0800
const VERSION = 20

/**
 * @param {{path: string, data: Buffer}[]} entries 已排序、路径用 / 分隔
 * @returns {Buffer}
 */
export function makeZip(entries) {
  const chunks = []
  const central = []
  let offset = 0

  for (const entry of entries) {
    const name = Buffer.from(entry.path, 'utf8')
    const data = entry.data
    const crc = crc32Of(data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(VERSION, 4)
    local.writeUInt16LE(UTF8_FLAG, 6)
    local.writeUInt16LE(0, 8) // store
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)

    const cen = Buffer.alloc(46)
    cen.writeUInt32LE(0x02014b50, 0)
    cen.writeUInt16LE(VERSION, 4)
    cen.writeUInt16LE(VERSION, 6)
    cen.writeUInt16LE(UTF8_FLAG, 8)
    cen.writeUInt16LE(0, 10)
    cen.writeUInt16LE(DOS_TIME, 12)
    cen.writeUInt16LE(DOS_DATE, 14)
    cen.writeUInt32LE(crc, 16)
    cen.writeUInt32LE(data.length, 20)
    cen.writeUInt32LE(data.length, 24)
    cen.writeUInt16LE(name.length, 28)
    cen.writeUInt16LE(0, 30)
    cen.writeUInt16LE(0, 32)
    cen.writeUInt16LE(0, 34)
    cen.writeUInt16LE(0, 36)
    cen.writeUInt32LE(0, 38)
    cen.writeUInt32LE(offset, 42)

    chunks.push(local, name, data)
    central.push(cen, name)
    offset += local.length + name.length + data.length
  }

  const directory = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(directory.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...chunks, directory, eocd])
}
