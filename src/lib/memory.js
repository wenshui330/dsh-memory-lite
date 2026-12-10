/**
 * 记忆的领域规则：作用域、注入级别、可见性、渲染成模型看得见的文本。
 *
 * 三档作用域
 *   global    所有会话共享
 *   workspace 只在指定工作区（目录）的会话里可见
 *   session   只在指定会话里可见
 *
 * 三档注入级别
 *   0 常驻   每一次请求的系统提示里都带全文
 *   1 索引   默认不注入任何条目，只留一句“有记忆、要不要查”的提示；
 *            模型需要时调 memory_index 取目录，再 memory_read 取原文
 *   2 私密   模型完全看不到；用户在管理页可临时放行一轮
 */

/** 允许的作用域。 */
export const SCOPES = ['global', 'workspace', 'session']
/** 允许的注入级别。 */
export const LEVELS = [0, 1, 2]
/** 级别的人类可读名。 */
export const LEVEL_NAMES = { 0: '常驻', 1: '索引', 2: '私密' }
/** 作用域的人类可读名。 */
export const SCOPE_NAMES = { global: '全局', workspace: '工作区', session: '会话' }
/** 索引里用的单字母作用域代号。 */
export const SCOPE_LETTERS = { global: 'G', workspace: 'W', session: 'S' }

const CASE_INSENSITIVE_PATHS = process.platform === 'win32'
const MAX_CONTENT = 20000
const MAX_TITLE = 120
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'
const MAX_CATEGORY_DEPTH = 4
const MAX_CATEGORY_SEGMENT = 40

/** 路径归一化：统一分隔符、去掉尾斜杠；Windows 下忽略大小写。 */
export function normPath(value) {
  let text = String(value ?? '').trim().replace(/\\/g, '/').replace(/\/+$/, '')
  if (CASE_INSENSITIVE_PATHS) text = text.toLowerCase()
  return text
}

/**
 * 生成一个短 id（含前缀共 6 位）。
 * 短 id 是为了让索引行足够省 token；调用方负责检查是否撞号。
 */
export function makeId() {
  let tail = ''
  for (let index = 0; index < 5; index += 1) {
    tail += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)]
  }
  return 'm' + tail
}

/** 分类路径：斜杠分隔、逐段去空白，最多 4 层；空串表示不分类。 */
export function normalizeCategory(value) {
  const parts = String(value ?? '')
    .split('/')
    .map(part => part.trim())
    .filter(Boolean)
    .slice(0, MAX_CATEGORY_DEPTH)
  return parts.map(part => part.slice(0, MAX_CATEGORY_SEGMENT)).join('/')
}

/** 索引里的日期：本年只写 月-日，跨年才带年。 */
export function dateLabel(ms) {
  const time = Number(ms)
  if (!time) return '--'
  const date = new Date(time)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = value => String(value).padStart(2, '0')
  const monthDay = pad(date.getMonth() + 1) + '-' + pad(date.getDate())
  return date.getFullYear() === new Date().getFullYear() ? monthDay : String(date.getFullYear()).slice(2) + '-' + monthDay
}

/** 界面与正文里用的完整时间。 */
export function timeLabel(ms) {
  const time = Number(ms)
  if (!time) return ''
  const date = new Date(time)
  if (Number.isNaN(date.getTime())) return ''
  const pad = value => String(value).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

/** 压成一行，超长截断。 */
export function oneLine(text, limit) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (flat.length <= limit) return flat
  return flat.slice(0, limit - 1) + '…'
}

function parseTags(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map(tag => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 12)
  }
  return [...new Set(String(value ?? '').split(/[,，\s]+/).map(tag => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 12)
}

function clampLevel(value) {
  const level = Number(value)
  return level === 0 || level === 2 ? level : 1
}

function clampScope(value, fallback) {
  return SCOPES.includes(value) ? value : fallback
}

/** 过期时间：天数为正就按“现在 + N 天”算；显式 null 表示永不过期。 */
function resolveExpiry(input, prev) {
  if (input.expiresInDays !== undefined) {
    const days = Number(input.expiresInDays)
    return Number.isFinite(days) && days > 0 ? Date.now() + days * 86400000 : null
  }
  if (input.expiresAt !== undefined) {
    if (input.expiresAt === null || input.expiresAt === '') return null
    const stamp = Number(input.expiresAt)
    return Number.isFinite(stamp) && stamp > 0 ? stamp : null
  }
  return prev?.expiresAt ?? null
}

/** 这条记忆是否已经过期。 */
export function isExpired(item, now = Date.now()) {
  const stamp = Number(item?.expiresAt)
  return Number.isFinite(stamp) && stamp > 0 && stamp <= now
}

/**
 * 把任意输入规整成一条完整记忆。
 * @param {object} input 新值
 * @param {object|null} [prev] 已存在的条目（编辑时）
 */
export function normalizeItem(input = {}, prev = null) {
  const now = Date.now()
  const scope = clampScope(input.scope, prev?.scope ?? 'workspace')
  const level = clampLevel(input.level ?? prev?.level ?? 1)
  return {
    id: prev?.id ?? (typeof input.id === 'string' && input.id ? input.id : makeId()),
    title: oneLine(input.title ?? prev?.title ?? '', MAX_TITLE) || '未命名记忆',
    content: String(input.content ?? prev?.content ?? '').slice(0, MAX_CONTENT),
    scope,
    workspace: scope === 'workspace' ? String(input.workspace ?? prev?.workspace ?? '').trim() : '',
    sessionId: scope === 'session' ? String(input.sessionId ?? prev?.sessionId ?? '').trim() : '',
    level,
    tags: parseTags(input.tags ?? prev?.tags),
    category: input.category !== undefined ? normalizeCategory(input.category) : (prev?.category ?? ''),
    expiresAt: resolveExpiry(input, prev),
    enabled: input.enabled === undefined ? (prev?.enabled ?? true) : Boolean(input.enabled),
    once: input.once === undefined ? (prev?.once ?? false) : Boolean(input.once),
    source: input.source === 'agent' ? 'agent' : (prev?.source ?? 'user'),
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    hits: prev?.hits ?? 0,
    lastHitAt: prev?.lastHitAt ?? 0,
  }
}

/** 读取某条记忆对当前上下文是否可见。 */
export function visibleTo(item, context) {
  if (!item || !item.enabled) return false
  if (isExpired(item)) return false
  if (item.scope === 'global') return true
  if (item.scope === 'workspace') {
    if (!context.workspace) return false
    return normPath(item.workspace) !== '' && normPath(item.workspace) === normPath(context.workspace)
  }
  if (item.scope === 'session') {
    return Boolean(context.sessionId) && item.sessionId !== '' && item.sessionId === context.sessionId
  }
  return false
}

/** 从 Agent 上取会话身份与工作区目录。 */
export function contextOfAgent(agent) {
  const context = { sessionId: '', workspace: '' }
  if (!agent) return context
  try {
    const session = agent.session
    context.sessionId = String(session?.id ?? '')
    context.workspace = String(session?.header?.cwd ?? '')
  } catch {
    /* 会话信息不可用时按“无上下文”处理：只有全局记忆可见 */
  }
  return context
}

/** 一条记忆在索引里的那一行：id + 创建日 + 作用域 + 标题 + 标签。 */
export function indexLine(item, options = {}) {
  const tags = (item.tags || []).slice(0, 2).map(tag => ' #' + tag).join('')
  const expiry = item.expiresAt ? ' →' + dateLabel(item.expiresAt) : ''
  const category = options.showCategory && item.category ? ' [' + item.category + ']' : ''
  return `${item.id} ${dateLabel(item.createdAt)} ${SCOPE_LETTERS[item.scope] ?? '?'}${category} ${item.title}${tags}${expiry}`
}

/**
 * 渲染注入到系统提示里的常驻块与那句“要不要查记忆”的提示。
 *
 * 注意：级别 1 的条目一个字都不进提示词，只有模型主动调 memory_index 才拿得到目录。
 * @param {object[]} items 全部记忆
 * @param {{sessionId: string, workspace: string}} context 当前上下文
 * @param {object} [options] 预算
 * @returns {{text: string, onceConsumed: string[]}}
 */
export function renderMemory(items, context, options = {}) {
  const maxPinnedChars = options.maxPinnedChars ?? 4000
  const maxOneChars = options.maxOneChars ?? 2000

  const visible = items.filter(item => visibleTo(item, context))
  const pinned = visible.filter(item => item.level === 0)
  const onceItems = visible.filter(item => item.level === 2 && item.once).slice(0, 5)
  const readable = visible.filter(item => item.level !== 2)

  const lines = []
  const onceConsumed = []

  if (pinned.length) {
    lines.push('## 记忆 · 常驻（每轮必读）')
    let used = 0
    let injectedCount = 0
    for (const item of pinned) {
      if (used >= maxPinnedChars) {
        lines.push(`（常驻记忆超出预算，其余 ${pinned.length - injectedCount} 条未注入，可用 memory_read 取）`)
        break
      }
      const room = Math.max(200, maxPinnedChars - used)
      let body = String(item.content ?? '').trim() || '（无正文）'
      if (body.length > room) body = body.slice(0, room - 1) + '…'
      lines.push(`### ${item.title}（${item.id}）`)
      lines.push(body)
      used += body.length
      injectedCount += 1
    }
  }

  for (const item of onceItems) {
    let body = String(item.content ?? '').trim() || '（无正文）'
    if (body.length > maxOneChars) body = body.slice(0, maxOneChars - 1) + '…'
    lines.push(`### [用户放行·仅本轮] ${item.title}（${item.id}）`)
    lines.push(body)
    onceConsumed.push(item.id)
  }

  if (readable.length) {
    const counts = { global: 0, workspace: 0, session: 0 }
    for (const item of readable) counts[item.scope] = (counts[item.scope] ?? 0) + 1
    const detail = []
    if (counts.global) detail.push(`全局${counts.global}`)
    if (counts.workspace) detail.push(`工作区${counts.workspace}`)
    if (counts.session) detail.push(`会话${counts.session}`)
    lines.push('## 记忆')
    lines.push(`当前会话有 ${readable.length} 条可用记忆（${detail.join(' · ')}）。任务涉及项目历史、既有约定或以前的决定时，先 memory_index 看目录、memory_read 取原文；与任务无关就别查。用户要求记住某事时用 memory_write。`)
  }

  return { text: lines.join('\n'), onceConsumed }
}

/**
 * 按分类把记忆组织成树。分类是路径（`a/b`），节点按需创建。
 * @param {object[]} items 已过滤的记忆
 */
export function buildCategoryTree(items) {
  const root = { name: '', path: '', children: new Map(), items: [] }
  for (const item of items) {
    const parts = item.category ? item.category.split('/') : []
    let node = root
    let prefix = ''
    for (const part of parts) {
      prefix = prefix ? prefix + '/' + part : part
      let child = node.children.get(part)
      if (!child) {
        child = { name: part, path: prefix, children: new Map(), items: [] }
        node.children.set(part, child)
      }
      node = child
    }
    node.items.push(item)
  }
  return root
}

function countSubtree(node) {
  let total = node.items.length
  for (const child of node.children.values()) total += countSubtree(child)
  return total
}

/** 某个分类路径下的全部记忆。 */
export function itemsUnderCategory(items, category) {
  const base = normalizeCategory(category)
  if (!base) return items
  const prefix = base + '/'
  return items.filter(item => item.category === base || item.category.startsWith(prefix))
}

/** 所有出现过的分类路径（含中间层），排序去重。 */
export function collectCategories(items) {
  const set = new Set()
  for (const item of items) {
    const path = String(item.category ?? '')
    if (!path) continue
    const parts = path.split('/')
    let prefix = ''
    for (const part of parts) {
      prefix = prefix ? prefix + '/' + part : part
      set.add(prefix)
    }
  }
  return [...set].sort()
}

function sortItems(items, count) {
  const rank = { 0: 0, 1: 1, 2: 2 }
  return [...items].sort((a, b) => (rank[a.level] ?? 9) - (rank[b.level] ?? 9) || b.createdAt - a.createdAt).slice(0, count)
}

function renderCategoryLines(node, depth, limit, lines, withItems) {
  const pad = '  '.repeat(depth)
  const children = [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  for (const child of children) {
    lines.push(`${pad}📁 ${child.name} ${countSubtree(child)}`)
    if (withItems) renderCategoryLines(child, depth + 1, limit, lines, true)
  }
  if (!withItems) return
  for (const item of sortItems(node.items, limit)) {
    lines.push(`${pad}${indexLine(item)}`)
  }
}

/**
 * 渲染记忆目录。三种形态：
 *   root  —— 只列根层分类（带条数）和没归类的记忆，模型自己决定进哪一层
 *   level —— 列出某个分类下的子分类与该层的记忆
 *   all   —— 整棵树一次给全
 *
 * 三种形态都受 query / scope / tag / sinceDays / limit 过滤。
 * @param {object[]} items 全部记忆
 * @param {{sessionId: string, workspace: string}} context 当前上下文
 * @param {object} filter category / all / query / scope / tag / sinceDays / limit
 * @param {{indexMode?: 'tree'|'flat', indexExpandDepth?: number}} [config]
 */
export function renderIndex(items, context, filter = {}, config = {}) {
  const limit = Math.min(Math.max(Number(filter.limit) || 40, 1), 200)
  const since = Number(filter.sinceDays) > 0 ? Date.now() - Number(filter.sinceDays) * 86400000 : 0
  const tag = String(filter.tag ?? '').trim().toLowerCase()

  const matched = items
    .filter(item => visibleTo(item, context) && item.level !== 2)
    .filter(item => (SCOPES.includes(filter.scope) ? item.scope === filter.scope : true))
    .filter(item => (tag ? (item.tags || []).includes(tag) : true))
    .filter(item => (since ? item.createdAt >= since : true))
    .filter(item => matchesQuery(item, filter.query))

  if (!matched.length) return { count: 0, text: '没有匹配的记忆。' }

  const tree = buildCategoryTree(matched)
  const hasCategory = String(filter.category ?? '').trim() !== ''
  const expandAll = filter.all === true
    || (!hasCategory && filter.all === undefined && config.indexMode === 'flat')

  const lines = []

  if (expandAll) {
    lines.push(`记忆索引 · 全部（${matched.length} 条）`)
    renderCategoryLines(tree, 0, limit, lines, true)
    return { count: matched.length, text: lines.join('\n') }
  }

  if (hasCategory) {
    const base = normalizeCategory(filter.category)
    const node = (() => {
      let current = tree
      for (const part of base.split('/')) {
        const next = current.children.get(part)
        if (!next) return null
        current = next
      }
      return current
    })()
    if (!node) return { count: 0, text: `没有分类「${base}」下的匹配记忆。` }

    const ownCount = node.items.length
    const childCount = countSubtree(node) - ownCount
    lines.push(`📂 ${base}（本层 ${ownCount} 条 · 子分类 ${childCount} 条）`)
    renderCategoryLines(node, 0, limit, lines, true)
    if (!lines.length) return { count: 0, text: `没有分类「${base}」下的匹配记忆。` }
    lines.push('（进子分类：memory_index(category:"路径")；看全部：memory_index(all:true)）')
    return { count: countSubtree(node), text: lines.join('\n') }
  }

  // 根层：只给一层，模型自己往下走
  lines.push(`记忆索引 · 根目录（共 ${matched.length} 条）`)
  const roots = [...tree.children.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  for (const child of roots) lines.push(`📁 ${child.name} ${countSubtree(child)}`)
  for (const item of sortItems(tree.items, limit)) lines.push(indexLine(item))
  if (roots.length) {
    lines.push('（进分类：memory_index(category:"名字")；看全部：memory_index(all:true)）')
  }
  return { count: matched.length, text: lines.join('\n') }
}

/**
 * 规整一条已有记忆：不改时间戳、不改语义，只修字段形态。
 * @returns 有变化时返回新对象，没变化返回 null
 */
function repairItem(item, now) {
  const title = oneLine(String(item.title ?? '').trim(), MAX_TITLE) || '未命名记忆'
  const content = String(item.content ?? '').replace(/\r\n/g, '\n').trim().slice(0, MAX_CONTENT)
  const tags = parseTags(item.tags)
  const scope = clampScope(item.scope, 'global')
  const level = clampLevel(item.level)
  const created = Number(item.createdAt) > 0 ? Number(item.createdAt) : now
  const next = {
    ...item,
    id: typeof item.id === 'string' && item.id ? item.id : makeId(),
    title,
    content,
    scope,
    level,
    tags,
    workspace: scope === 'workspace' ? String(item.workspace ?? '').trim() : '',
    sessionId: scope === 'session' ? String(item.sessionId ?? '').trim() : '',
    expiresAt: Number(item.expiresAt) > 0 ? Number(item.expiresAt) : null,
    enabled: item.enabled !== false,
    once: Boolean(item.once),
    source: item.source === 'agent' ? 'agent' : 'user',
    createdAt: created,
    updatedAt: Number(item.updatedAt) > 0 ? Number(item.updatedAt) : created,
    hits: Number(item.hits) || 0,
    lastHitAt: Number(item.lastHitAt) || 0,
  }
  const changed = next.title !== item.title
    || next.content !== item.content
    || next.scope !== item.scope
    || next.level !== item.level
    || next.tags.join(',') !== (item.tags || []).join(',')
    || (next.workspace || '') !== (item.workspace || '')
    || (next.sessionId || '') !== (item.sessionId || '')
    || (next.expiresAt ?? 0) !== (Number(item.expiresAt) || 0)
  return changed ? next : null
}

/**
 * 一键整理：删过期、删空壳、合并完全重复的条目、规整字段。
 * 只做可解释的动作，不改任何一条记忆的意思。
 * @returns {{items: object[], removed: object[], merged: number, normalized: number}}
 */
export function tidy(items, now = Date.now()) {
  const removed = []
  const normalized = []
  let repairedCount = 0
  for (const item of items) {
    if (isExpired(item, now)) {
      removed.push({ id: item.id, title: item.title, reason: 'expired' })
      continue
    }
    const hasBody = String(item.content ?? '').trim().length > 0
    const hasTitle = String(item.title ?? '').trim() && item.title !== '未命名记忆'
    if (!hasBody && !hasTitle) {
      removed.push({ id: item.id, title: item.title, reason: 'empty' })
      continue
    }
    const repaired = repairItem(item, now)
    if (repaired) {
      repairedCount += 1
      normalized.push(repaired)
    } else {
      normalized.push(item)
    }
  }

  const merged = []
  const byKey = new Map()
  let mergedCount = 0
  for (const item of normalized) {
    const key = [item.scope, item.workspace || '', item.sessionId || '', item.title, item.content].join('\u0000')
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, item)
      continue
    }
    mergedCount += 1
    const keep = existing.createdAt <= item.createdAt ? existing : item
    const drop = keep === existing ? item : existing
    const next = {
      ...keep,
      tags: [...new Set([...(keep.tags || []), ...(drop.tags || [])])].slice(0, 12),
      hits: (Number(keep.hits) || 0) + (Number(drop.hits) || 0),
      enabled: keep.enabled || drop.enabled,
      level: Math.min(keep.level, drop.level),
    }
    byKey.set(key, next)
    removed.push({ id: drop.id, title: drop.title, reason: 'duplicate' })
  }
  for (const item of byKey.values()) merged.push(item)

  return { items: merged, removed, merged: mergedCount, normalized: repairedCount }
}

/** 供工具与界面使用的轻量视图（不含正文）。 */
export function summaryRow(item) {
  return {
    id: item.id,
    title: item.title,
    scope: item.scope,
    workspace: item.workspace,
    sessionId: item.sessionId,
    level: item.level,
    tags: item.tags,
    enabled: item.enabled,
    source: item.source,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    snippet: oneLine(item.content, 160),
  }
}

/** 简单模糊匹配：所有词都要命中（标题 / 正文 / 标签）。 */
export function matchesQuery(item, query) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = (item.title + ' ' + item.content + ' ' + item.tags.join(' ')).toLowerCase()
  return words.every(word => hay.includes(word))
}
