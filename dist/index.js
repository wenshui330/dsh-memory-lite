/**
 * dsh-memory-lite — Host 半边。
 *
 * 三件事：
 *   1. 把当前会话可见的记忆渲染成系统提示里的一段（0 级常驻给全文，1 级只给索引）；
 *   2. 注册 5 个 memory_* 工具，让 agent 能读取也能按用户嘱咐写入；
 *   3. 开一个只监听本机的 HTTP 接口，供侧边栏管理页读写同一个记忆库。
 *
 * 记忆库是 $DSH_HOME/dsh-memory-lite/memories.json 里的一个 JSON 文件，
 * 与 profile、与具体 agent 都无关，所以换会话、换 agent 仍然读得到。
 */
import { defineTool } from '@deepseek-ai/dsh-tools'

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { createStore, defaultStorePath, dshHome } from './lib/store.js'
import { polishMemory } from './lib/polish.js'
import { classifyMemories } from './lib/classify.js'
import {
  LEVEL_NAMES,
  SCOPE_NAMES,
  SCOPES,
  collectCategories,
  contextOfAgent,
  isExpired,
  makeId,
  normalizeCategory,
  normalizeItem,
  renderIndex,
  renderMemory,
  tidy,
  timeLabel,
  visibleTo,
} from './lib/memory.js'

export const name = 'dsh-memory-lite'

/** `tools` 是硬依赖：没有它整个插件没有意义。 */
export const inject = ['tools']

/** 管理接口路径（管理页与它同源）。 */
const API_PATH = '/dsh-memory-lite/api'
const API_HEADER = 'x-dsh-memory-lite'
const MAX_BODY_BYTES = 2 * 1024 * 1024
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

function text(content) {
  return [{ type: 'text', text: String(content ?? '') }]
}

function jsonOutput(render) {
  return { schema: { type: 'json' }, render }
}

/**
 * 读取运行配置：先是 patch 行里的 config，再让
 * $DSH_HOME/dsh-memory-lite/config.json 覆盖它。
 * 这个文件在「刷新」时会被重新读取，所以不必重启 dsh 就能改预算。
 */
function loadConfig(patchConfig) {
  const merged = { ...(patchConfig && typeof patchConfig === 'object' ? patchConfig : {}) }
  try {
    const fromFile = JSON.parse(readFileSync(join(dshHome(), 'dsh-memory-lite', 'config.json'), 'utf8'))
    if (fromFile && typeof fromFile === 'object') Object.assign(merged, fromFile)
  } catch {
    /* 没有配置文件：用 patch 或默认值 */
  }
  return defaultConfig(merged)
}

function defaultConfig(config) {
  const input = config && typeof config === 'object' ? config : {}
  return {
    maxPinnedChars: Number(input.maxPinnedChars) > 0 ? Number(input.maxPinnedChars) : 4000,
    maxIndexEntries: Number(input.maxIndexEntries) > 0 ? Number(input.maxIndexEntries) : 60,
    maxIndexChars: Number(input.maxIndexChars) > 0 ? Number(input.maxIndexChars) : 3000,
    maxOneChars: Number(input.maxOneChars) > 0 ? Number(input.maxOneChars) : 2000,
    indexMode: input.indexMode === 'flat' ? 'flat' : 'tree',
  }
}

/**
 * 只接受本机、且带自有标记头的请求。
 *
 * 标记头必须出现在每一个请求上：自定义头会触发 CORS 预检，而这里不应答预检，
 * 所以浏览器里任何一个跨站页面（<img>、<form>、fetch 都算）都拿不到响应，
 * 写操作更到不了这里。Sec-Fetch-Site 是第二道锁：老浏览器不发这个头，发了就必须是
 * same-origin / none。
 */
function isTrustedRequest(request) {
  if (!String(request?.headers?.[API_HEADER] ?? '')) return false
  const site = String(request?.headers?.['sec-fetch-site'] ?? '')
  if (site && site !== 'same-origin' && site !== 'none') return false
  const address = request?.socket?.remoteAddress ?? ''
  if (!LOOPBACK.has(address)) return false
  const host = String(request?.headers?.host ?? '')
  const hostname = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '')
  if (hostname && !LOOPBACK.has(hostname) && hostname !== 'localhost') return false
  return true
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', chunk => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('请求体过大'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function sendJson(response, payload, status = 200) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(body)
}

export function apply(ctx, rawConfig) {
  let config = loadConfig(rawConfig)
  const store = createStore(defaultStorePath())

  /** 会话 id 来自管理页时，向 sessions 服务确认它真实的工作区目录。 */
  function workspaceOfSession(sessionId) {
    if (!sessionId) return ''
    try {
      const session = ctx.get('sessions')?.get?.(sessionId)
      return String(session?.header?.cwd ?? '')
    } catch {
      return ''
    }
  }

  /** 某些服务在别的 profile 里可能不存在，读不到就当没有。 */
  function optionalService(name) {
    try {
      return ctx.get(name)
    } catch {
      return undefined
    }
  }

  /** 界面视图：补上「新」与「已过期」两个派生标记，不写回磁盘。 */
  function itemView(item, meta) {
    return {
      ...item,
      isNew: item.source === 'agent' && item.createdAt > Number(meta?.lastSeenAt || 0),
      expired: isExpired(item),
    }
  }

  /** 生成一个不撞号的短 id。 */
  function nextId() {
    let id = makeId()
    let guard = 0
    while (store.find(id) && guard < 50) {
      id = makeId()
      guard += 1
    }
    return id
  }

  function contextFor(sessionId, fallbackWorkspace = '') {
    const resolved = workspaceOfSession(sessionId)
    return { sessionId: String(sessionId ?? ''), workspace: resolved || String(fallbackWorkspace ?? '') }
  }

  // ── 1. 系统提示注入 ───────────────────────────────────────────────────────
  ctx.inject(['systemPrompt'], scoped => {
    scoped.effect(() => scoped.systemPrompt.section({
      name: 'dsh-memory-lite:recall',
      order: 400,
      interpolate: false,
      text: assembly => {
        const context = contextOfAgent(assembly?.agent)
        if (!context.sessionId && !context.workspace) {
          // 没有会话上下文的装配（例如纯工具探测）：只给全局记忆。
          return renderMemory(store.items, { sessionId: '', workspace: '' }, config).text
        }
        const rendered = renderMemory(store.items, context, config)
        if (rendered.onceConsumed.length) {
          // 临时放行只生效一轮：这一轮渲染完就把标记清掉。
          setImmediate(() => {
            try {
              for (const item of store.items) {
                if (rendered.onceConsumed.includes(item.id)) item.once = false
              }
              store.save()
            } catch {
              /* 落盘失败不影响本轮注入 */
            }
          })
        }
        return rendered.text
      },
    }), 'dsh-memory-lite: recall section')
  })

  // ── 2. memory_* 工具 ────────────────────────────────────────────────────
  function readableByAgent(id, agent) {
    const item = store.find(id)
    if (!item) return { error: `没有 id 为 ${id} 的记忆` }
    const context = contextOfAgent(agent)
    if (!visibleTo(item, context)) return { error: `记忆 ${id} 不在当前会话的可见范围内` }
    if (item.level === 2) return { error: `记忆 ${id} 是私密级别（2），模型不可访问` }
    return { item }
  }

  ctx.tools.register(defineTool({
    name: 'memory_write',
    description:
      '把一件事写进用户的长期记忆库。只在用户明确要求记住（"记一下""存到记忆里""放到全局记忆里面"）时调用；' +
      '用户没要求时不要自作主张写。写之前把内容整理成一句标题 + 完整正文，不要只丢一句摘要。\n' +
      'scope：global=所有会话都能看到；workspace=只在当前工作区（目录）可见；session=只在当前会话可见。用户说"全局"就用 global，"这个项目"用 workspace。\n' +
      'level：0=每轮请求都注入全文（慎用，很占 token）；1=默认，平时不进提示词，需要时靠 memory_index 查到；2=只有用户自己能看到，模型完全不可见。',
    parameters: {
      title: { type: 'string', required: true, description: '一句话标题，不超过 60 字' },
      content: { type: 'string', required: true, description: '完整正文，保留关键结论、数值、路径与结论的理由' },
      scope: { type: 'string', description: 'global | workspace | session，默认 workspace（没有工作区时退化为 global）' },
      level: { type: 'number', description: '0 | 1 | 2，默认 1' },
      tags: { type: 'string', description: '可选，逗号分隔的关键词' },
      expiresInDays: { type: 'number', description: '可选，几天后自动失效（过期后不再注入、也不再出现在索引里）' },
      category: { type: 'string', description: '可选，分类路径，斜杠分层，如 "本机配置/显卡"；先 memory_index 看已有分类，能复用就复用' },
      workspace: { type: 'string', description: '可选，scope=workspace 时指定目录；默认当前工作区' },
      sessionId: { type: 'string', description: '可选，scope=session 时指定会话；默认当前会话' },
    },
    output: jsonOutput((_args, value) => text(value.message ?? JSON.stringify(value))),
    async execute(args, exec) {
      const context = contextOfAgent(exec.agent)
      const hasScope = SCOPES.includes(args.scope)
      const scope = hasScope ? args.scope : (context.workspace ? 'workspace' : 'global')
      if (scope === 'workspace' && !String(args.workspace ?? context.workspace ?? '').trim()) {
        return { ok: false, message: 'scope=workspace 需要一个工作区目录，但当前会话没有工作区信息；请改用 global 或显式传 workspace。' }
      }
      if (scope === 'session' && !String(args.sessionId ?? context.sessionId ?? '').trim()) {
        return { ok: false, message: 'scope=session 需要一个会话 id，但当前会话没有 id；请改用 global 或 workspace。' }
      }
      const item = normalizeItem({
        id: nextId(),
        title: args.title,
        content: args.content,
        scope,
        workspace: String(args.workspace ?? context.workspace ?? '').trim(),
        sessionId: String(args.sessionId ?? context.sessionId ?? '').trim(),
        level: args.level,
        tags: args.tags,
        expiresInDays: args.expiresInDays,
        category: args.category,
        source: 'agent',
      })
      store.insert(item)
      const where = item.scope === 'global'
        ? '全局'
        : item.scope === 'workspace'
          ? `工作区 ${item.workspace}`
          : `会话 ${item.sessionId}`
      return {
        ok: true,
        id: item.id,
        scope: item.scope,
        level: item.level,
        message: `已记住：${item.title}（${where}，${LEVEL_NAMES[item.level]}）。id=${item.id}`,
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_index',
    description:
      '查看记忆目录。不带参数时只列出根层分类（带条数）和没归类的记忆，像 ls 一样；' +
      '要深入就再传 category（例如 "本机配置/显卡"），一层一层往下看。' +
      '任务涉及项目历史、既有约定、本机配置、踩过的坑时先调它；与任务无关（纯计算、闲聊）就别调。' +
      '每条记忆一行：id 创建日期 作用域 标题 标签，不含正文，很省 token；定位到了再 memory_read 取原文。',
    parameters: {
      category: { type: 'string', description: '可选，进入某个分类看这一层；不传则只列根层' },
      all: { type: 'boolean', description: '可选，true 表示一次性展开全部分类（成本最高，通常不必）' },
      query: { type: 'string', description: '可选，关键词；标题、正文、标签都会匹配' },
      scope: { type: 'string', description: '可选，只看某一档作用域：global | workspace | session' },
      tag: { type: 'string', description: '可选，只看带某个标签的记忆' },
      sinceDays: { type: 'number', description: '可选，只看最近 N 天创建的' },
      limit: { type: 'number', description: '可选，每一层最多列几条，默认 40，最多 200' },
    },
    output: jsonOutput((_args, value) => text(value.message ?? JSON.stringify(value))),
    async execute(args, exec) {
      const context = contextOfAgent(exec.agent)
      const result = renderIndex(store.items, context, args, config)
      return { ok: true, count: result.count, message: result.text }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_read',
    description: '按 id 读取记忆全文。id 来自系统提示里的常驻块，或 memory_index 返回的目录。一次可以读多条。',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: '要读取的记忆 id 列表' },
    },
    output: jsonOutput((_args, value) => text(value.message ?? JSON.stringify(value))),
    async execute(args, exec) {
      const ids = Array.isArray(args.ids) ? args.ids : String(args.ids ?? '').split(/[,，\s]+/)
      const wanted = [...new Set(ids.map(id => String(id).trim()).filter(Boolean))].slice(0, 20)
      if (!wanted.length) return { ok: false, message: '没有给 id。' }
      const blocks = []
      const missing = []
      for (const id of wanted) {
        const found = readableByAgent(id, exec.agent)
        if (found.error) {
          missing.push(found.error)
          continue
        }
        const item = found.item
        store.replace(item.id, { ...item, hits: item.hits + 1, lastHitAt: Date.now() })
        const stamp = '创建于 ' + timeLabel(item.createdAt)
          + (item.updatedAt - item.createdAt > 60000 ? ' · 更新于 ' + timeLabel(item.updatedAt) : '')
        blocks.push(`### ${item.title}（${item.id} · ${SCOPE_NAMES[item.scope]} · L${item.level} · ${stamp}）\n${item.content}`)
      }
      if (!blocks.length) return { ok: false, message: missing.join('；') }
      return {
        ok: true,
        count: blocks.length,
        message: blocks.join('\n\n') + (missing.length ? `\n\n（跳过：${missing.join('；')}）` : ''),
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_update',
    description:
      '修改一条已有记忆（标题、正文、作用域、级别、标签）。只在用户要求修正或更新时使用；' +
      '发现记忆内容已经过时，也应主动改掉而不是视而不见。',
    parameters: {
      id: { type: 'string', required: true, description: '记忆 id' },
      title: { type: 'string', description: '新标题' },
      content: { type: 'string', description: '新正文' },
      scope: { type: 'string', description: '新作用域：global | workspace | session' },
      level: { type: 'number', description: '新级别：0 | 1 | 2' },
      tags: { type: 'string', description: '新关键词，逗号分隔' },
      workspace: { type: 'string', description: 'scope=workspace 时的新目录' },
      sessionId: { type: 'string', description: 'scope=session 时的新会话 id' },
    },
    output: jsonOutput((_args, value) => text(value.message ?? JSON.stringify(value))),
    async execute(args, exec) {
      const found = readableByAgent(args.id, exec.agent)
      if (found.error) return { ok: false, message: found.error }
      const next = normalizeItem({
        title: args.title,
        content: args.content,
        scope: args.scope,
        level: args.level,
        tags: args.tags,
        workspace: args.workspace,
        sessionId: args.sessionId,
      }, found.item)
      store.replace(next.id, next)
      return { ok: true, id: next.id, message: `已更新记忆：${next.title}（${SCOPE_NAMES[next.scope]} · ${LEVEL_NAMES[next.level]}）` }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_delete',
    description: '删除一条记忆。只在用户明确要求删除时使用。',
    parameters: {
      id: { type: 'string', required: true, description: '记忆 id' },
    },
    output: jsonOutput((_args, value) => text(value.message ?? JSON.stringify(value))),
    async execute(args, exec) {
      const found = readableByAgent(args.id, exec.agent)
      if (found.error) return { ok: false, message: found.error }
      store.remove(found.item.id)
      return { ok: true, id: found.item.id, message: `已删除记忆：${found.item.title}` }
    },
  }))

  // ── 3. 管理页 API ───────────────────────────────────────────────────────
  ctx.inject(['webServer'], scoped => {
    scoped.effect(() => scoped.webServer.register({
      kind: 'exact',
      path: API_PATH,
      handler: async (request, response) => {
        if (!isTrustedRequest(request)) {
          sendJson(response, { ok: false, error: '只接受本机请求' }, 403)
          return
        }
        const url = new URL(request.url ?? '/', 'http://127.0.0.1')
        try {
          if (request.method === 'GET' && url.searchParams.get('op') === 'export') {
            const body = JSON.stringify({ v: 1, items: store.items }, null, 2)
            response.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Disposition': 'attachment; filename="dsh-memory-lite.json"',
              'Cache-Control': 'no-store',
            })
            response.end(body)
            return
          }
          if (request.method === 'GET') {
            const sessionId = url.searchParams.get('sessionId') ?? ''
            const workspace = url.searchParams.get('workspace') ?? ''
            sendJson(response, {
              ok: true,
              items: store.items.map(item => itemView(item, store.meta)),
              meta: store.meta,
              config,
              context: contextFor(sessionId, workspace),
              store: { path: store.path, error: store.lastError() },
            })
            return
          }
          if (request.method !== 'POST') {
            sendJson(response, { ok: false, error: '只支持 GET / POST' }, 405)
            return
          }
          const raw = await readBody(request)
          let payload = {}
          try {
            payload = raw ? JSON.parse(raw) : {}
          } catch {
            sendJson(response, { ok: false, error: '请求体不是合法 JSON' }, 400)
            return
          }
          const op = String(payload.op ?? '')
          if (op === 'create') {
            const item = normalizeItem({
              id: nextId(),
              title: payload.title,
              content: payload.content,
              scope: payload.scope,
              workspace: payload.workspace,
              sessionId: payload.sessionId,
              level: payload.level,
              tags: payload.tags,
              category: payload.category,
              expiresAt: payload.expiresAt,
              source: 'user',
            })
            if (item.scope === 'workspace' && !item.workspace) {
              sendJson(response, { ok: false, error: '工作区记忆需要一个目录' }, 400)
              return
            }
            if (item.scope === 'session' && !item.sessionId) {
              sendJson(response, { ok: false, error: '会话记忆需要一个会话 id' }, 400)
              return
            }
            store.insert(item)
            sendJson(response, { ok: true, item })
            return
          }
          if (op === 'update') {
            const prev = store.find(String(payload.id ?? ''))
            if (!prev) {
              sendJson(response, { ok: false, error: '没有这条记忆' }, 404)
              return
            }
            const next = normalizeItem({
              title: payload.title,
              content: payload.content,
              scope: payload.scope,
              workspace: payload.workspace,
              sessionId: payload.sessionId,
              level: payload.level,
              tags: payload.tags,
              category: payload.category,
              expiresAt: payload.expiresAt,
              enabled: payload.enabled,
              once: payload.once,
            }, prev)
            store.replace(next.id, next)
            sendJson(response, { ok: true, item: next })
            return
          }
          if (op === 'delete') {
            const removed = store.remove(String(payload.id ?? ''))
            sendJson(response, removed ? { ok: true } : { ok: false, error: '没有这条记忆' }, removed ? 200 : 404)
            return
          }
          if (op === 'once') {
            const prev = store.find(String(payload.id ?? ''))
            if (!prev) {
              sendJson(response, { ok: false, error: '没有这条记忆' }, 404)
              return
            }
            const next = { ...prev, once: Boolean(payload.value), updatedAt: Date.now() }
            store.replace(next.id, next)
            sendJson(response, { ok: true, item: next })
            return
          }
          if (op === 'toggle') {
            const prev = store.find(String(payload.id ?? ''))
            if (!prev) {
              sendJson(response, { ok: false, error: '没有这条记忆' }, 404)
              return
            }
            const next = { ...prev, enabled: Boolean(payload.value), updatedAt: Date.now() }
            store.replace(next.id, next)
            sendJson(response, { ok: true, item: next })
            return
          }
          if (op === 'seen') {
            const meta = store.setMeta({ lastSeenAt: Date.now() })
            sendJson(response, { ok: true, meta })
            return
          }
          if (op === 'tidy') {
            const result = tidy(store.items)
            store.replaceAll(result.items)
            sendJson(response, {
              ok: true,
              report: {
                removed: result.removed,
                merged: result.merged,
                normalized: result.normalized,
                remaining: result.items.length,
              },
            })
            return
          }
          if (op === 'refresh') {
            store.reload()
            config = loadConfig(rawConfig)
            const sessionId = String(payload.sessionId ?? '')
            const workspace = String(payload.workspace ?? '')
            sendJson(response, {
              ok: true,
              items: store.items.map(item => itemView(item, store.meta)),
              meta: store.meta,
              config,
              context: contextFor(sessionId, workspace),
              store: { path: store.path, error: store.lastError() },
            })
            return
          }
          if (op === 'polish') {
            const defaults = optionalService('agentDefaultModel')
            const selection = defaults && typeof defaults.currentSelection === 'function' ? defaults.currentSelection() : null
            try {
              const suggestion = await polishMemory({
                llm: optionalService('llm'),
                selection,
                input: { title: payload.title, content: payload.content, tags: payload.tags },
              })
              sendJson(response, { ok: true, suggestion })
            } catch (error) {
              sendJson(response, { ok: false, error: String(error?.message ?? error) })
            }
            return
          }
          if (op === 'config') {
            const patch = payload.patch && typeof payload.patch === 'object' ? payload.patch : {}
            const allowed = {}
            if (patch.indexMode === 'tree' || patch.indexMode === 'flat') allowed.indexMode = patch.indexMode
            for (const key of ['maxPinnedChars', 'maxOneChars', 'maxIndexEntries', 'maxIndexChars']) {
              const value = Number(patch[key])
              if (Number.isFinite(value) && value > 0) allowed[key] = value
            }
            const file = join(dshHome(), 'dsh-memory-lite', 'config.json')
            let existing = {}
            try {
              const parsed = JSON.parse(readFileSync(file, 'utf8'))
              if (parsed && typeof parsed === 'object') existing = parsed
            } catch {
              /* 还没有配置文件 */
            }
            mkdirSync(dirname(file), { recursive: true })
            writeFileSync(file, JSON.stringify({ ...existing, ...allowed }, null, 2) + '\n', 'utf8')
            config = loadConfig(rawConfig)
            sendJson(response, { ok: true, config })
            return
          }
          if (op === 'classify') {
            const defaults = optionalService('agentDefaultModel')
            const selection = defaults && typeof defaults.currentSelection === 'function' ? defaults.currentSelection() : null
            try {
              // 2 级（私密）记忆里可能有用户不让模型看的内容，分类时不发给模型。
              const target = store.items.filter(item => item.level !== 2)
              const result = await classifyMemories({
                llm: optionalService('llm'),
                selection,
                items: target,
                granularity: payload.granularity,
                categories: collectCategories(store.items),
              })
              let changed = 0
              const next = store.items.map(item => {
                if (!Object.hasOwn(result.assignments, item.id)) return item
                const category = normalizeCategory(result.assignments[item.id])
                if (category === item.category) return item
                changed += 1
                return { ...item, category, updatedAt: Date.now() }
              })
              if (changed) store.replaceAll(next)
              sendJson(response, {
                ok: true,
                report: {
                  changed,
                  considered: result.considered,
                  truncated: result.truncated,
                  categories: collectCategories(next),
                  model: result.model,
                },
              })
            } catch (error) {
              sendJson(response, { ok: false, error: String(error?.message ?? error) })
            }
            return
          }
          if (op === 'import') {
            const incoming = Array.isArray(payload.items) ? payload.items : []
            const merged = new Map(store.items.map(item => [item.id, item]))
            for (const raw of incoming) {
              const item = normalizeItem(raw, merged.get(raw?.id) ?? null)
              merged.set(item.id, item)
            }
            store.replaceAll([...merged.values()])
            sendJson(response, { ok: true, count: merged.size })
            return
          }
          sendJson(response, { ok: false, error: `未知操作 ${op}` }, 400)
        } catch (error) {
          sendJson(response, { ok: false, error: String(error?.message ?? error) }, 500)
        }
      },
    }), 'dsh-memory-lite: 管理 API')
  })
}
