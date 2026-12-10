/**
 * 「AI 优化」：借宿主默认模型把一条记忆整理得更规范。
 *
 * 硬约束：只做规范化，不改原意。不增删事实、不改结论、不动专有名词和命令，
 * 所以提示词里把这条放在第一条，并且交给模型的是原文本身。
 */

const MAX_OUTPUT_CHARS = 8000

/** 给模型的要求。故意写得克制：宁可不改，也不要发挥。 */
function buildPrompt(input) {
  return [
    '你是记忆整理助手。把下面这条记忆整理得更规范，但绝对不能改变原意：',
    '不增删任何事实、不改结论、不改数字/路径/命令/专有名词，也不补用户没写的信息。',
    '',
    '要求：',
    '1. title：不超过 30 字的中文标题，说清这条记忆讲什么。原标题已经准确就保留。',
    '2. content：信息一个不少，只去掉口语和重复（如「那个」「就是说」），可以分行列点，把结论放在最前面。',
    '3. tags：2-4 个英文小写关键词，反映主题或类型（如 api、build、convention、decision、bug、deploy、config）。',
    '',
    '只输出 JSON，不要任何解释：',
    '{"title":"…","content":"…","tags":["…"]}',
    '',
    '待整理的记忆：',
    '标题：' + String(input.title ?? '').trim(),
    '正文：' + String(input.content ?? '').trim(),
    '现有标签：' + (Array.isArray(input.tags) ? input.tags.join(' ') : String(input.tags ?? '')),
  ].join('\n')
}

function parseJson(text) {
  const matched = /\{[\s\S]*\}/.exec(text || '')
  if (!matched) return null
  try {
    const parsed = JSON.parse(matched[0])
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function cleanTags(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(/[,，\s]+/)
  return [...new Set(list
    .map(tag => String(tag).trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''))
    .filter(Boolean))].slice(0, 8)
}

/** 给整次调用一个上限：模型不说话时不要无限等。 */
function withTimeout(promise, ms, message) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/**
 * 调用宿主默认模型优化一条记忆。
 * @param {object} options
 * @param {object} options.llm `ctx.get('llm')`
 * @param {{provider: string, model: string}|null} options.selection 默认模型
 * @param {{title?: string, content?: string, tags?: string[]|string}} options.input 待整理的内容
 * @param {number} [options.timeoutMs]
 */
export async function polishMemory({ llm, selection, input, timeoutMs = 45000 }) {
  if (!llm || typeof llm.resolveCallConfig !== 'function') throw new Error('LLM 服务不可用，无法优化')
  const provider = selection?.provider
  const model = selection?.model
  if (!provider || !model) throw new Error('没有可用的默认模型，请先在「设置 → 模型」里选一个')

  const run = (async () => {
    const base = await llm.resolveCallConfig({ provider, model, maxTokens: 1500 })
    const prepared = await llm.prepareCall(base)
    let text = ''
    let reasoning = ''
    for await (const chunk of prepared.stream({
      ...base,
      messages: [{ role: 'user', content: [{ type: 'text', text: buildPrompt(input) }] }],
    })) {
      if (typeof chunk.text === 'string') {
        if (chunk.type === 'text-delta' || chunk.type === 'text') text += chunk.text
        else if (chunk.type === 'reasoning-delta' || chunk.type === 'reasoning') reasoning += chunk.text
      }
      else if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'error') {
        const failure = chunk.reason.failure
        throw new Error('模型调用失败：' + ((failure && failure.message) || JSON.stringify(failure)))
      }
      if (text.length > MAX_OUTPUT_CHARS) break
    }
    return { text, reasoning }
  })()

  const { text, reasoning } = await withTimeout(run, timeoutMs, '模型响应超时')

  // 思考型模型有时把 JSON 写进 reasoning，正文为空时兜底。
  const parsed = parseJson(text) || parseJson(reasoning)
  if (!parsed) {
    const preview = String(text || reasoning || '').replace(/\s+/g, ' ').slice(0, 160)
    throw new Error('模型没有返回可解析的 JSON' + (preview ? '：' + preview : '（模型返回为空）'))
  }

  const title = String(parsed.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
  const content = String(parsed.content ?? '').trim().slice(0, 20000)
  const tags = cleanTags(parsed.tags)

  if (!title && !content) throw new Error('模型返回为空，未做修改')
  return {
    title: title || String(input.title ?? '').trim(),
    content: content || String(input.content ?? '').trim(),
    tags,
    model: provider + '/' + model,
  }
}
