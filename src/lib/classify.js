/**
 * 「AI 整理」：借宿主默认模型把已有记忆归到分类树里。
 *
 * 只输出「记忆 id → 分类路径」，不动标题和正文，所以这一步永远不会改变记忆内容。
 */

const MAX_ITEMS = 100
const MAX_LINE = 90

const GRANULARITY = {
  coarse: '2-5 个一级分类，最多再分一层；相近的合并，宁少不多。',
  fine: '5-12 个一级分类，允许两层；按主题分清楚，不要什么都塞进一个分类。',
  ultra: '10-25 个分类，允许三层；按具体主题细分，同类工具的不同配置、不同项目的坑都要分开。',
}

/** 把 granularity 收敛到三个合法值。 */
export function normalizeGranularity(value) {
  const text = String(value ?? '').trim().toLowerCase()
  return Object.hasOwn(GRANULARITY, text) ? text : 'fine'
}

function buildPrompt(items, granularity, categories) {
  const existing = categories.slice(0, 40).join('\n') || '（还没有分类，你可以自己造）'
  const rows = items.map(item => {
    const snippet = String(item.content ?? '').replace(/\s+/g, ' ').slice(0, MAX_LINE)
    return `${item.id} | ${item.title} | ${snippet}`
  })
  return [
    '你是记忆分类助手：把每条记忆归入一个分类路径，像文件夹一样，斜杠分隔，最多 3 层。',
    '',
    '粒度要求：' + GRANULARITY[granularity],
    '',
    '规则：',
    '1. 分类名用中文、2-8 个字，说清「这类东西是什么」（例如 本机配置/显卡、踩坑/构建、项目约定）。',
    '2. 已有分类能复用就复用，不要为同一种东西另造近义分类；确实需要更细才新建子分类。',
    '3. 不要用「其他」「杂项」「未分类」这类兜底名字。无法归类的记忆给空字符串，留在根目录。',
    '4. 不要为一个只有 1-2 条记忆的分类再开子分类——那只会让目录变深、变空。',
    '5. 只决定分类，不要改写标题或内容。',
    '',
    '已有分类：',
    existing,
    '',
    '只输出 JSON，不要解释。键是记忆 id，值是分类路径（空字符串表示留在根目录）：',
    '{"m1a2b":"本机配置/显卡","m3c4d":""}',
    '',
    '记忆列表（id | 标题 | 摘要）：',
    ...rows,
  ].join('\n')
}

function parseJson(text) {
  const matched = /\{[\s\S]*\}/.exec(text || '')
  if (!matched) return null
  try {
    const parsed = JSON.parse(matched[0])
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function withTimeout(promise, ms, message) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/**
 * 让模型给每一条记忆一个分类路径。
 * @param {object} options
 * @param {object} options.llm `ctx.get('llm')`
 * @param {{provider: string, model: string}|null} options.selection 默认模型
 * @param {object[]} options.items 要分类的记忆
 * @param {'coarse'|'fine'|'ultra'} [options.granularity]
 * @param {string[]} [options.categories] 已有分类，避免造近义词
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{assignments: Record<string,string>, model: string, considered: number, truncated: number}>}
 */
export async function classifyMemories({ llm, selection, items, granularity = 'fine', categories = [], timeoutMs = 120000 }) {
  if (!llm || typeof llm.resolveCallConfig !== 'function') throw new Error('LLM 服务不可用，无法整理分类')
  const provider = selection?.provider
  const model = selection?.model
  if (!provider || !model) throw new Error('没有可用的默认模型，请先在「设置 → 模型」里选一个')
  if (!items.length) throw new Error('没有需要分类的记忆')

  const considered = items.slice(0, MAX_ITEMS)
  const prompt = buildPrompt(considered, normalizeGranularity(granularity), categories)

  const run = (async () => {
    const base = await llm.resolveCallConfig({ provider, model, maxTokens: 3000 })
    const prepared = await llm.prepareCall(base)
    let text = ''
    let reasoning = ''
    for await (const chunk of prepared.stream({
      ...base,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    })) {
      if (typeof chunk.text === 'string') {
        if (chunk.type === 'text-delta' || chunk.type === 'text') text += chunk.text
        else if (chunk.type === 'reasoning-delta' || chunk.type === 'reasoning') reasoning += chunk.text
      }
      if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'error') {
        const failure = chunk.reason.failure
        throw new Error('模型调用失败：' + ((failure && failure.message) || JSON.stringify(failure)))
      }
      if (text.length > 20000) break
    }
    return { text, reasoning }
  })()

  const { text, reasoning } = await withTimeout(run, timeoutMs, '模型响应超时（记忆太多时可以先分类一部分）')
  const parsed = parseJson(text) || parseJson(reasoning)
  if (!parsed) {
    const preview = String(text || reasoning || '').replace(/\s+/g, ' ').slice(0, 160)
    throw new Error('模型没有返回可解析的 JSON' + (preview ? '：' + preview : '（模型返回为空）'))
  }

  const assignments = {}
  for (const [id, value] of Object.entries(parsed)) {
    if (typeof value !== 'string') continue
    assignments[id] = value
  }
  return {
    assignments,
    model: provider + '/' + model,
    considered: considered.length,
    truncated: items.length - considered.length,
  }
}
