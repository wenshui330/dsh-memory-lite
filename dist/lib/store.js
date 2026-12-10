/**
 * 记忆的持久化：进程内缓存 + 原子写盘的单个 JSON 文件。
 *
 * 位置：$DSH_HOME/dsh-memory-lite/memories.json（默认 ~/.dsh/dsh-memory-lite/memories.json）。
 * 只有 Host 进程写它；Client 通过 HTTP API 读写，因此这里不需要文件监听。
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

/** DSH 的数据根目录；与 profile 无关，属于整机共享。 */
export function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (fromEnv && fromEnv.trim()) return fromEnv.trim()
  return join(homedir(), '.dsh')
}

/** 默认记忆库文件。 */
export function defaultStorePath() {
  return join(dshHome(), 'dsh-memory-lite', 'memories.json')
}

/** 记忆库默认的附加状态（不是记忆本身）。 */
function emptyMeta() {
  return { lastSeenAt: 0 }
}

function emptyState() {
  return { v: 1, items: [], meta: emptyMeta() }
}

function normalizeMeta(raw) {
  const meta = emptyMeta()
  if (raw && typeof raw === 'object') {
    const seen = Number(raw.lastSeenAt)
    if (Number.isFinite(seen) && seen > 0) meta.lastSeenAt = seen
  }
  return meta
}

/**
 * 打开（或新建）记忆库。
 * @param {string} [file] 记忆库文件路径
 * @returns 读、写、增删查改所需的全部操作
 */
export function createStore(file = defaultStorePath()) {
  let state = emptyState()
  let readError = ''

  function read() {
    readError = ''
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'))
      if (raw && Array.isArray(raw.items)) {
        state = { v: 1, items: raw.items, meta: normalizeMeta(raw.meta) }
      } else {
        state = emptyState()
        readError = '记忆库格式无法识别，已按空库启动'
      }
    } catch (error) {
      state = emptyState()
      if (error && error.code !== 'ENOENT') readError = String(error.message || error)
    }
    return state
  }

  function flush() {
    const dir = dirname(file)
    mkdirSync(dir, { recursive: true })
    const tmp = file + '.' + process.pid + '.tmp'
    writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8')
    renameSync(tmp, file)
  }

  read()

  return {
    /** 记忆库文件路径。 */
    path: file,
    /** 当前内存中的条目数组（只读使用，写入请走下面的方法）。 */
    get items() {
      return state.items
    },
    /** 记忆库的附加状态（例如上次「已读」的时间戳）。 */
    get meta() {
      return state.meta
    },
    /** 合并写入附加状态并落盘。 */
    setMeta(patch) {
      state.meta = { ...state.meta, ...(patch ?? {}) }
      flush()
      return state.meta
    },
    /** 最近一次读取的问题说明，空串表示正常。 */
    lastError() {
      return readError
    },
    /** 把当前内存状态落盘（批量修改后调用一次）。 */
    save() {
      flush()
      return state.items
    },
    /** 从磁盘重新读取。 */
    reload() {
      read()
      return state.items
    },
    /** 按 id 查一条。 */
    find(id) {
      return state.items.find(item => item.id === id)
    },
    /** 追加一条并落盘。 */
    insert(item) {
      state.items.push(item)
      flush()
      return item
    },
    /** 整条替换并落盘；找不到返回 null。 */
    replace(id, next) {
      const index = state.items.findIndex(item => item.id === id)
      if (index < 0) return null
      state.items[index] = next
      flush()
      return next
    },
    /** 删除一条并落盘。 */
    remove(id) {
      const index = state.items.findIndex(item => item.id === id)
      if (index < 0) return false
      state.items.splice(index, 1)
      flush()
      return true
    },
    /** 整体替换（导入 / 整理用）并落盘；保留附加状态。 */
    replaceAll(items) {
      state = { v: 1, items, meta: state.meta }
      flush()
    },
  }
}
