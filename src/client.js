/**
 * dsh-memory-lite — Client 半边。
 *
 * 侧边栏多一个「记忆」图标；点开是管理页：按 全部 / 全局 / 工作区 / 会话 分档，
 * 可搜索、新建、编辑、删除、临时放行、导入导出。所有读写都走 Host 的
 * /dsh-memory-lite/api，记忆本体仍然只有 Host 那一份 JSON。
 *
 * 样式全部用 --dsw-alias-* 主题令牌，所以跟随 DSH 的明暗主题，不写死颜色。
 */
window.__ModuleLoader__.load({
  id: 'dsh-memory-lite',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-memory-lite'
    const PANEL_ID = 'dsh-memory-lite'
    const API = '/dsh-memory-lite/api'

    /** 界面文案：默认中文，英文环境下退回 en。 */
    const DICT = {
      zh: {
        nav: '记忆',
        title: '记忆',
        subtitle: '跨会话的长期记忆。全局对所有会话可见，工作区只在指定目录可见，会话只在指定会话可见。',
        create: '新建记忆',
        edit: '编辑',
        del: '删除',
        save: '保存',
        cancel: '取消',
        imp: '导入',
        exp: '导出',
        search: '搜索标题、正文或标签',
        all: '全部',
        global: '全局',
        workspace: '工作区',
        session: '会话',
        level0: '常驻',
        level1: '索引',
        level2: '私密',
        level0hint: '每次请求都把全文放进系统提示。最稳，也最费 token。',
        level1hint: '只把标题与摘要放进索引，AI 需要时再读全文。默认。',
        level2hint: 'AI 完全看不到这条记忆。只有你能在管理页里看到；需要时可「本轮放行」一次。',
        scopeGlobal: '全局 —— 所有会话都能看到',
        scopeWorkspace: '工作区 —— 只在指定目录的会话里可见',
        scopeSession: '会话 —— 只在指定会话里可见',
        workspacePath: '工作区目录',
        sessionId: '会话 id',
        useCurrent: '用当前',
        tags: '标签（逗号分隔）',
        contentLabel: '正文',
        titleLabel: '标题',
        levelLabel: '注入级别',
        scopeLabel: '作用域',
        empty: '还没有记忆。点「新建记忆」，或者让 AI「把上面的结论整理成记忆」。',
        emptyFilter: '这个分类下没有记忆。',
        loading: '读取中…',
        failed: '读取记忆失败',
        deleted: '已删除',
        saved: '已保存',
        delConfirm: '删除这条记忆？不可撤销。',
        once: '本轮放行',
        onceOn: '取消放行',
        onceHint: '已放行：下一次请求会把全文给 AI 一次',
        disable: '停用',
        enable: '启用',
        disabled: '已停用',
        updated: '更新于',
        current: '当前上下文',
        noWorkspace: '（当前会话没有工作区）',
        count: '条',
        importFailed: '导入失败',
        imported: '已导入',
        levelAll: '全部级别',
        tagAll: '全部标签',
        timeAll: '全部时间',
        timeToday: '今天',
        timeWeek: '近 7 天',
        timeMonth: '近 30 天',
        sortLevel: '级别',
        sortCreated: '创建时间',
        sortUpdated: '更新时间',
        clear: '清空筛选',
        showing: '显示',
        created: '创建',
        pinnedCost: '常驻',
        notHere: '本会话不可见',
        tidy: '一键整理',
        refresh: '刷新',
        tidyConfirm: '整理会删除已过期的记忆、合并完全重复的条目、规整字段。继续？',
        tidyDone: '整理完成',
        tidyNone: '没有需要整理的记忆',
        refreshed: '已重新读取记忆库与配置',
        newBadge: '新',
        newBanner: 'AI 写入了',
        markSeen: '标记已读',
        expired: '已过期',
        statusAll: '全部状态',
        statusLive: '仅有效',
        statusExpired: '仅过期',
        expires: '有效期',
        never: '永不过期',
        d1: '1 天',
        d7: '7 天',
        d30: '30 天',
        custom: '指定日期',
        expireAt: '过期于',
        aiOptimize: 'AI 优化',
        aiOptimizing: '优化中…',
        aiDone: '已优化，请检查是否符合原意再保存',
        aiHint: '整理措辞与标签，不改原意',
        expireHint: '过期后不再注入、也不再出现在索引里。适合「这周先这么干」这类临时约定。',
        levelsTip: '0 常驻：每次请求都注入全文，最稳，也最费 token。\n1 索引：平时不注入，模型需要时自己查目录。\n2 私密：模型完全看不到，只有你能看到。',
        scopesTip: '全局：所有会话都能看到。\n工作区：只在指定目录的会话里可见。\n会话：只在指定会话里可见。',
        category: '分类',
        categoryHint: '斜杠分层的文件夹路径，如 本机配置/显卡。留空就是根目录的散记忆。',
        uncategorized: '未分类',
        preview: '预览',
        copy: '复制',
        copied: '已复制',
        copyFailed: '复制失败',
        close: '关闭',
        settings: '设置',
        indexMode: '索引展示方式',
        indexModeTree: '递归展开（省 token）',
        indexModeFlat: '全部展开',
        indexModeTreeHint: '默认只把根层分类和散记忆给 AI，它自己决定进哪一层。分类规范时最省 token。',
        indexModeFlatHint: '每次取索引都把整棵树给 AI。分类浅、记忆少时更直接，但也更占 token。',
        savedSettings: '设置已保存',
        aiClassify: 'AI 整理',
        aiClassifyTitle: '让 AI 给所有记忆分类',
        granularity: '分类粒度',
        gCoarse: '粗',
        gFine: '细',
        gUltra: '极细',
        gCoarseHint: '2-5 个一级分类，最多再分一层',
        gFineHint: '5-12 个一级分类，允许两层',
        gUltraHint: '10-25 个分类，允许三层',
        runClassify: '开始整理',
        classifying: 'AI 正在分类…',
        classifyDone: '分类完成',
        classifyNone: '分类没有变化',
        collapseAll: '全部收起',
        expandAll: '全部展开',
      },
      en: {
        nav: 'Memory',
        title: 'Memory',
        subtitle: 'Long-term memory. Global is visible everywhere, workspace only in that directory, session only in that session.',
        create: 'New memory',
        edit: 'Edit',
        del: 'Delete',
        save: 'Save',
        cancel: 'Cancel',
        imp: 'Import',
        exp: 'Export',
        search: 'Search title, body or tags',
        all: 'All',
        global: 'Global',
        workspace: 'Workspace',
        session: 'Session',
        level0: 'Pinned',
        level1: 'Index',
        level2: 'Private',
        level0hint: 'Full text goes into the system prompt on every request. Most reliable, most tokens.',
        level1hint: 'Only title and summary go into the index; the model reads the full text when needed. Default.',
        level2hint: 'The model never sees it. Release it for one turn when you want to hand it over.',
        scopeGlobal: 'Global — visible in every session',
        scopeWorkspace: 'Workspace — visible only in that directory',
        scopeSession: 'Session — visible only in that session',
        workspacePath: 'Workspace directory',
        sessionId: 'Session id',
        useCurrent: 'Current',
        tags: 'Tags (comma separated)',
        contentLabel: 'Body',
        titleLabel: 'Title',
        levelLabel: 'Injection level',
        scopeLabel: 'Scope',
        empty: 'No memories yet. Create one, or ask the agent to save what you just worked out.',
        emptyFilter: 'Nothing in this category.',
        loading: 'Loading…',
        failed: 'Failed to load memories',
        deleted: 'Deleted',
        saved: 'Saved',
        delConfirm: 'Delete this memory? This cannot be undone.',
        once: 'Release this turn',
        onceOn: 'Cancel release',
        onceHint: 'Released: the next request includes the full text once',
        disable: 'Disable',
        enable: 'Enable',
        disabled: 'Disabled',
        updated: 'updated',
        current: 'Context',
        noWorkspace: '(this session has no workspace)',
        count: '',
        importFailed: 'Import failed',
        imported: 'Imported',
        levelAll: 'All levels',
        tagAll: 'All tags',
        timeAll: 'Any time',
        timeToday: 'Today',
        timeWeek: 'Last 7 days',
        timeMonth: 'Last 30 days',
        sortLevel: 'Level',
        sortCreated: 'Created',
        sortUpdated: 'Updated',
        clear: 'Clear filters',
        showing: 'Showing',
        created: 'created',
        pinnedCost: 'pinned',
        notHere: 'not visible here',
        tidy: 'Tidy',
        refresh: 'Reload',
        tidyConfirm: 'Tidy removes expired memories, merges exact duplicates and normalizes fields. Continue?',
        tidyDone: 'Tidied',
        tidyNone: 'Nothing to tidy',
        refreshed: 'Reloaded store and config',
        newBadge: 'new',
        newBanner: 'The agent wrote',
        markSeen: 'Mark read',
        expired: 'expired',
        statusAll: 'All states',
        statusLive: 'Active only',
        statusExpired: 'Expired only',
        expires: 'Expires',
        never: 'Never',
        d1: '1 day',
        d7: '7 days',
        d30: '30 days',
        custom: 'Pick a date',
        expireAt: 'expires',
        aiOptimize: 'AI polish',
        aiOptimizing: 'Polishing…',
        aiDone: 'Polished — check it still means the same, then save',
        aiHint: 'Tidies wording and tags, keeps the meaning',
        expireHint: 'Once expired it is no longer injected or indexed. Good for temporary conventions.',
        levelsTip: '0 Pinned: the full text goes into every request. Most reliable, most tokens.\n1 Index: not injected; the model looks it up when needed.\n2 Private: the model never sees it.',
        scopesTip: 'Global: visible in every session.\nWorkspace: only sessions in that directory.\nSession: only that session.',
        category: 'Category',
        categoryHint: 'Folder-like path, e.g. machine/gpu. Leave empty to keep it at the root.',
        uncategorized: 'Uncategorized',
        preview: 'Preview',
        copy: 'Copy',
        copied: 'Copied',
        copyFailed: 'Copy failed',
        close: 'Close',
        settings: 'Settings',
        indexMode: 'Index layout',
        indexModeTree: 'Recursive (token friendly)',
        indexModeFlat: 'Expand everything',
        indexModeTreeHint: 'The root categories and loose memories are listed; the model drills down itself.',
        indexModeFlatHint: 'The whole tree is listed on every index call. Simpler but more tokens.',
        savedSettings: 'Settings saved',
        aiClassify: 'AI sort',
        aiClassifyTitle: 'Let the model categorize all memories',
        granularity: 'Granularity',
        gCoarse: 'Coarse',
        gFine: 'Fine',
        gUltra: 'Ultra',
        gCoarseHint: '2-5 top categories, one extra level at most',
        gFineHint: '5-12 top categories, up to two levels',
        gUltraHint: '10-25 categories, up to three levels',
        runClassify: 'Start',
        classifying: 'Categorizing…',
        classifyDone: 'Categorization done',
        classifyNone: 'Nothing changed',
        collapseAll: 'Collapse all',
        expandAll: 'Expand all',
      },
    }

    const LEVELS = [0, 1, 2]
    const SCOPES = ['global', 'workspace', 'session']

    function startsWithZh(locale) {
      return String(locale ?? '').toLowerCase().startsWith('zh')
    }

    /** 读取当前会话 id：三个来源依次退让，任一可用即可。 */
    function currentSessionId(ctx) {
      try {
        const ui = ctx.get?.('uiWorkspace') ?? ctx.uiWorkspace
        const fromMain = ui?.mainReference?.sessionId
        const fromSelection = ui?.selection?.getSnapshot?.()?.sessionId
        const sessions = ctx.get?.('sessions') ?? ctx.sessions
        const fromList = sessions?.list?.getSnapshot?.()?.current
        const id = fromMain || fromSelection || fromList
        return typeof id === 'string' ? id : ''
      } catch {
        return ''
      }
    }

    /** 尽力猜当前工作区；Host 会用 sessions 服务再确认一次。 */
    function guessWorkspace(ctx, sessionId) {
      try {
        const workspaces = ctx.get?.('workspaces') ?? ctx.workspaces
        const snapshot = workspaces?.list?.getSnapshot?.()
        const items = Array.isArray(snapshot?.items) ? snapshot.items : []
        const hit = items.find(item => {
          const ids = item?.sessionIds || item?.sessions || []
          return Array.isArray(ids) && sessionId && ids.includes(sessionId)
        })
        return String(hit?.path ?? '')
      } catch {
        return ''
      }
    }

    /** 与 Host 的可见性规则保持一致，只用于界面提示。 */
    function normPath(value) {
      return String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
    }

    function activeHere(item, context) {
      if (!item?.enabled) return false
      if (item.scope === 'global') return true
      if (item.scope === 'workspace') return Boolean(context.workspace) && normPath(item.workspace) === normPath(context.workspace)
      if (item.scope === 'session') return Boolean(context.sessionId) && item.sessionId === context.sessionId
      return false
    }

    function formatTime(ms) {
      if (!ms) return ''
      const date = new Date(ms)
      const pad = n => String(n).padStart(2, '0')
      return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    }

    /** 时间戳 → date input 的 YYYY-MM-DD。 */
    function toDateInput(ms) {
      const date = new Date(Number(ms) || Date.now())
      const pad = value => String(value).padStart(2, '0')
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    }

    /** 按分类路径把记忆拼成树；节点复用了 Host 的「斜杠分层」约定。 */
    function buildTree(items) {
      const root = { name: '', path: '', children: new Map(), items: [] }
      for (const item of items) {
        const parts = item.category ? String(item.category).split('/') : []
        let node = root
        let prefix = ''
        for (const part of parts) {
          prefix = prefix ? prefix + '/' + part : part
          if (!node.children.has(part)) {
            node.children.set(part, { name: part, path: prefix, children: new Map(), items: [] })
          }
          node = node.children.get(part)
        }
        node.items.push(item)
      }
      return root
    }

    function countTree(node) {
      let total = node.items.length
      for (const child of node.children.values()) total += countTree(child)
      return total
    }

    /** 复制到剪贴板；剪贴板 API 不可用时退回 execCommand。 */
    async function copyText(text) {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch {
        /* 继续尝试旧接口 */
      }
      try {
        if (typeof document === 'undefined') return false
        const area = document.createElement('textarea')
        area.value = text
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(area)
        return ok
      } catch {
        return false
      }
    }

    /** 大脑图标：侧边栏一行、页面空态都用它。 */
    function BrainIcon(props) {
      const size = props?.size ?? 16
      const active = Boolean(props?.active)
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: active ? 1.9 : 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'block', opacity: active ? 1 : 0.85 },
      },
        h('path', { d: 'M12 5.2a3.2 3.2 0 0 0-6.1-1.1A2.9 2.9 0 0 0 4 9.3a3 3 0 0 0 1.1 4.6A3.1 3.1 0 0 0 8.4 19a3 3 0 0 0 3.6-1.2' }),
        h('path', { d: 'M12 5.2a3.2 3.2 0 0 1 6.1-1.1A2.9 2.9 0 0 1 20 9.3a3 3 0 0 1-1.1 4.6A3.1 3.1 0 0 1 15.6 19a3 3 0 0 1-3.6-1.2' }),
        h('path', { d: 'M12 5.2v12.6' }),
        h('path', { d: 'M9.4 9.6h1.3M13.3 9.6h1.3M9.4 13.9h1.3M13.3 13.9h1.3' }),
      )
    }

    const styles = `
.dm-page { height: 100%; overflow: auto; padding: 22px 26px 40px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.55; }
.dm-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 14px; flex-wrap: wrap; }
.dm-head > div:first-child { min-width: 0; flex: 1 1 220px; }
.dm-title { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: .2px; }
.dm-sub { margin: 4px 0 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); max-width: 620px; }
.dm-title-row { display: flex; align-items: center; gap: 8px; }
.dm-label-row { display: inline-flex; align-items: center; gap: 6px; }
.dm-field .dm-label-row { margin-bottom: 5px; }
.dm-q { width: 15px; height: 15px; padding: 0; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l3); background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 10px; line-height: 13px; cursor: help; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.dm-q:hover, .dm-q:focus-visible { border-color: var(--dsw-alias-border-l4); color: var(--dsw-alias-label-secondary); outline: none; }
.dm-tip { position: fixed; z-index: 200; max-width: 280px; padding: 7px 10px; border-radius: 8px; background: var(--dsw-alias-tooltip-bg); color: var(--dsw-alias-tooltip-label); font-size: 12px; line-height: 1.55; white-space: pre-line; box-shadow: var(--dsw-elevation-prominent); pointer-events: none; }
.dm-head-actions { display: flex; align-items: center; gap: 8px; flex: 0 1 auto; flex-wrap: wrap; justify-content: flex-end; min-width: 0; }
.dm-btn { font: inherit; font-size: 12px; padding: 5px 11px; border-radius: 8px; white-space: nowrap; flex: none; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; transition: background .12s, color .12s, border-color .12s; }
.dm-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dm-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dm-btn-primary { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted); border-color: transparent; }
.dm-btn-primary:hover { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted); filter: brightness(1.06); }
.dm-btn-danger:hover { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dm-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
.dm-chips { display: inline-flex; gap: 2px; padding: 2px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); }
.dm-chip { font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 7px; border: none; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
.dm-chip[data-on="1"] { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0,0,0,.10); }
.dm-chip-n { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-search { flex: 1 1 200px; min-width: 160px; max-width: 320px; font: inherit; font-size: 12px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); }
.dm-search::placeholder { color: var(--dsw-alias-label-tertiary); }
.dm-search:focus { outline: none; border-color: var(--dsw-alias-border-l4); }
.dm-context { margin: 0 0 12px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-toolbar-2 { gap: 8px; }
.dm-dd { position: relative; display: inline-block; max-width: 100%; }
.dm-dd-trigger { display: flex; align-items: center; gap: 6px; width: 100%; box-sizing: border-box; padding: 6px 10px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; line-height: 18px; cursor: pointer; text-align: left; }
.dm-dd-trigger:hover { border-color: var(--dsw-alias-border-l3); }
.dm-dd-trigger:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dm-dd-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dm-dd-chev { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 12px; height: 12px; color: var(--dsw-alias-label-tertiary); }
.dm-dd-menu { position: fixed; z-index: 1000; overflow: auto; overscroll-behavior: contain; box-sizing: border-box; padding: 4px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-lg); background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-3)); -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%)); backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%)); box-shadow: var(--dsw-elevation-prominent); }
.dm-dd-item { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 30px; padding: 4px 8px; border: none; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; line-height: 18px; cursor: pointer; text-align: left; }
.dm-dd-item:hover, .dm-dd-item:focus-visible { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); outline: none; }
.dm-dd-item.is-on { color: var(--dsw-alias-label-primary); }
.dm-dd-check { flex: none; width: 14px; font-size: 11px; color: var(--dsw-alias-brand-primary); }
.dm-dd-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dm-setting-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l2); flex-wrap: wrap; min-width: 0; }
.dm-setting-label { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dm-setting-value { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; min-width: 0; }
.dm-sort { display: inline-flex; gap: 2px; padding: 2px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); }
.dm-sort button { font: inherit; font-size: 11.5px; padding: 3px 8px; border: none; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dm-sort button[data-on="1"] { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.dm-cat { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 8px; cursor: pointer; user-select: none; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.dm-cat:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dm-chev { width: 12px; font-size: 10px; color: var(--dsw-alias-label-tertiary); }
.dm-cat-name { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dm-cat-count { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-cat-actions { margin-left: auto; opacity: 0; }
.dm-cat:hover .dm-cat-actions { opacity: 1; }
.dm-preview-body { white-space: pre-wrap; word-break: break-word; font-size: 13px; line-height: 1.7; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; padding: 12px 14px; max-height: 52vh; overflow: auto; }
.dm-radio { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; cursor: pointer; margin-bottom: 8px; }
.dm-radio[data-on="1"] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-interactive-bg-hover); }
.dm-radio b { display: block; font-size: 12.5px; margin-bottom: 2px; }
.dm-radio span { display: block; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-count { margin-left: auto; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-clear { font: inherit; font-size: 11.5px; padding: 3px 8px; border-radius: 7px; border: 1px dashed var(--dsw-alias-border-l3); background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; }
.dm-clear:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l4); }
.dm-list { display: flex; flex-direction: column; gap: 8px; }
.dm-row { border: 1px solid var(--dsw-alias-border-l2); border-radius: 11px; padding: 11px 13px; background: var(--dsw-alias-bg-layer-1); transition: background .12s, border-color .12s; }
.dm-row:hover { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--dsw-alias-border-l3); }
.dm-row-off { opacity: .5; }
.dm-row-idle { border-style: dashed; }
.dm-row-expired { opacity: .55; }
.dm-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-brand-primary); flex-shrink: 0; }
.dm-banner { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; padding: 8px 12px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dm-banner button { font: inherit; font-size: 11.5px; padding: 2px 9px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; }
.dm-sheet-foot-left { margin-right: auto; display: flex; align-items: center; gap: 8px; }
.dm-note { font-size: 11px; color: var(--dsw-alias-state-success-primary); }
.dm-title { overflow-wrap: anywhere; }
.dm-inline > .dm-dd { align-self: stretch; }
.dm-dd-icon { width: 36px; height: 100%; min-height: 32px; padding: 0; flex: none; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; }
.dm-dd-icon:hover .dm-dd-chev { color: var(--dsw-alias-label-secondary); }
.dm-row-meta .dm-tag { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (hover: none) { .dm-row-actions { opacity: 1; } }
@media (max-width: 640px) {
  .dm-page { padding: 14px 12px 28px; }
  .dm-sheet { padding: 16px 14px; }
  .dm-search { max-width: none; }
}
.dm-badge-idle { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); border: 1px dashed var(--dsw-alias-border-l3); border-radius: 5px; padding: 0 5px; }
.dm-row-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.dm-row-title { font-weight: 600; font-size: 13px; flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dm-row-body { margin: 5px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dm-row-meta { margin: 7px 0 0; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); min-width: 0; }
.dm-row-meta > span { overflow-wrap: anywhere; min-width: 0; }
.dm-row-actions { display: flex; gap: 6px; opacity: 0; transition: opacity .12s; flex: none; flex-wrap: wrap; justify-content: flex-end; margin-left: auto; }
.dm-row:hover .dm-row-actions, .dm-row:focus-within .dm-row-actions { opacity: 1; }
.dm-pill { font-size: 10.5px; line-height: 17px; padding: 0 7px; border-radius: 999px; border: 1px solid currentColor; white-space: nowrap; }
.dm-pill-l0 { color: var(--dsw-alias-brand-primary); }
.dm-pill-l1 { color: var(--dsw-alias-label-secondary); }
.dm-pill-l2 { color: var(--dsw-alias-state-warn-primary); }
.dm-pill-scope { color: var(--dsw-alias-label-tertiary); border-color: var(--dsw-alias-border-l3); }
.dm-tag { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 5px; padding: 0 5px; }
.dm-none { padding: 46px 0; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 12px; }
.dm-error { padding: 12px; border-radius: 9px; border: 1px solid var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); font-size: 12px; margin-bottom: 12px; }
.dm-mask { position: fixed; inset: 0; background: var(--dsw-alias-bg-mask-1); display: grid; place-items: center; z-index: 60; padding: 24px; }
.dm-sheet { width: min(600px, 94vw); max-height: 88vh; overflow: auto; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; padding: 20px 22px; box-shadow: 0 18px 48px rgba(0,0,0,.28); }
.dm-sheet h2 { margin: 0 0 16px; font-size: 15px; font-weight: 600; }
.dm-field { margin-bottom: 14px; }
.dm-label { display: block; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); margin-bottom: 5px; }
.dm-input, .dm-area { width: 100%; box-sizing: border-box; font: inherit; font-size: 13px; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.dm-input:focus, .dm-area:focus { outline: none; border-color: var(--dsw-alias-brand-primary); }
.dm-area { min-height: 160px; resize: vertical; line-height: 1.6; }
.dm-opts { display: flex; gap: 8px; flex-wrap: wrap; }
.dm-opt { flex: 1 1 140px; min-width: 0; text-align: left; font: inherit; font-size: 12px; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dm-opt[data-on="1"] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.dm-opt b { display: block; font-size: 12.5px; color: var(--dsw-alias-label-primary); margin-bottom: 2px; }
.dm-opt span { display: block; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-hint { margin: 6px 0 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dm-sheet-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.dm-inline { display: flex; gap: 8px; align-items: center; min-width: 0; }
.dm-inline > .dm-input { flex: 1 1 auto; min-width: 0; }
.dm-inline > .dm-btn { flex: none; }
.dm-toast { position: sticky; bottom: 0; margin-top: 12px; font-size: 11.5px; color: var(--dsw-alias-state-success-primary); }
`

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, DICT), 'dsh-memory-lite: locale')

      let bound = null
      function t(key) {
        try {
          if (!bound && typeof ctx.locale?.bind === 'function') bound = ctx.locale.bind(NS)
          const value = typeof bound === 'function' ? bound(key) : undefined
          if (typeof value === 'string' && value && value !== key) return value
        } catch {
          /* 本地化服务不可用时用中文兜底 */
        }
        return DICT.zh[key] ?? key
      }

      let apiBase = API
      async function call(query, init) {
        const options = {
          ...init,
          headers: { ...(init?.headers ?? {}), 'x-dsh-memory-lite': '1' },
        }
        let response
        try {
          response = await fetch(apiBase + query, options)
        } catch (error) {
          if (apiBase === API) {
            apiBase = API.replace(/^\//, '')
            response = await fetch(apiBase + query, options)
          } else {
            throw error
          }
        }
        return response.json()
      }

      function loadState() {
        const sessionId = currentSessionId(ctx)
        const workspace = guessWorkspace(ctx, sessionId)
        const qs = new URLSearchParams({ sessionId, workspace })
        return call('?' + qs.toString())
      }

      function mutate(payload) {
        return call('', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-dsh-memory-lite': '1' },
          body: JSON.stringify(payload),
        })
      }

      function EmptyDraft(fallbackWorkspace, fallbackSession) {
        return {
          id: '',
          title: '',
          content: '',
          scope: fallbackWorkspace ? 'workspace' : 'global',
          workspace: fallbackWorkspace || '',
          sessionId: fallbackSession || '',
          level: 1,
          tags: '',
          category: '',
          expiresAt: null,
        }
      }

      function DraftSheet(props) {
        const { initial, context, onClose, onSaved } = props
        const [draft, setDraft] = useState(initial)
        const [busy, setBusy] = useState(false)
        const [error, setError] = useState('')
        const [polishing, setPolishing] = useState(false)
        const [aiNote, setAiNote] = useState('')
        const [expiryMode, setExpiryMode] = useState(() => (initial.expiresAt ? 'custom' : 'never'))
        const [expiryDate, setExpiryDate] = useState(() => (initial.expiresAt ? toDateInput(initial.expiresAt) : ''))
        const firstField = useRef(null)

        useEffect(() => {
          const timer = setTimeout(() => firstField.current?.focus?.(), 30)
          const onKey = event => {
            if (event.key === 'Escape') onClose()
          }
          window.addEventListener('keydown', onKey)
          return () => {
            clearTimeout(timer)
            window.removeEventListener('keydown', onKey)
          }
        }, [onClose])

        const patch = next => setDraft(current => ({ ...current, ...next }))

        function resolvedExpiry() {
          if (expiryMode === 'never') return null
          if (expiryMode === 'custom') {
            if (!expiryDate) return null
            const stamp = new Date(expiryDate + 'T23:59:59').getTime()
            return Number.isFinite(stamp) ? stamp : null
          }
          return Date.now() + Number(expiryMode) * 86400000
        }

        async function optimize() {
          setPolishing(true)
          setError('')
          setAiNote('')
          try {
            const result = await mutate({ op: 'polish', title: draft.title, content: draft.content, tags: draft.tags })
            if (!result.ok) {
              setError(result.error || t('aiOptimize'))
              return
            }
            const suggestion = result.suggestion || {}
            setDraft(current => ({
              ...current,
              title: suggestion.title || current.title,
              content: suggestion.content || current.content,
              tags: Array.isArray(suggestion.tags) && suggestion.tags.length ? suggestion.tags.join(', ') : current.tags,
            }))
            setAiNote(t('aiDone') + (suggestion.model ? ' · ' + suggestion.model : ''))
          } catch (cause) {
            setError(String(cause?.message ?? cause))
          } finally {
            setPolishing(false)
          }
        }

        async function save() {
          if (!String(draft.title).trim()) {
            setError(t('titleLabel'))
            return
          }
          setBusy(true)
          setError('')
          try {
            const payload = {
              op: initial.id ? 'update' : 'create',
              id: initial.id || undefined,
              title: draft.title,
              content: draft.content,
              scope: draft.scope,
              level: Number(draft.level),
              tags: draft.tags,
              workspace: draft.workspace,
              sessionId: draft.sessionId,
              category: draft.category || '',
              expiresAt: resolvedExpiry(),
            }
            const result = await mutate(payload)
            if (!result.ok) {
              setError(result.error || 'failed')
              return
            }
            onSaved()
          } catch (cause) {
            setError(String(cause?.message ?? cause))
          } finally {
            setBusy(false)
          }
        }

        return h('div', { className: 'dm-mask', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
          h('div', { className: 'dm-sheet', role: 'dialog', 'aria-modal': 'true' },
            h('h2', null, initial.id ? t('edit') : t('create')),
            error ? h('div', { className: 'dm-error' }, error) : null,
            h('div', { className: 'dm-field' },
              h('label', { className: 'dm-label' }, t('titleLabel')),
              h('input', {
                ref: firstField,
                className: 'dm-input',
                value: draft.title,
                placeholder: '',
                onChange: event => patch({ title: event.target.value }),
              }),
            ),
            h('div', { className: 'dm-field' },
              h('label', { className: 'dm-label' }, t('contentLabel')),
              h('textarea', {
                className: 'dm-area',
                value: draft.content,
                onChange: event => patch({ content: event.target.value }),
              }),
            ),
            h('div', { className: 'dm-field' },
              h('span', { className: 'dm-label-row' },
                h('span', { className: 'dm-label', style: { marginBottom: 0 } }, t('scopeLabel')),
                h(Hint, { text: t('scopesTip') }),
              ),
              h('div', { className: 'dm-opts' },
                SCOPES.map(scope => h('button', {
                  key: scope,
                  type: 'button',
                  className: 'dm-opt',
                  'data-on': draft.scope === scope ? '1' : '0',
                  onClick: () => patch({
                    scope,
                    workspace: scope === 'workspace' ? (draft.workspace || context.workspace) : draft.workspace,
                    sessionId: scope === 'session' ? (draft.sessionId || context.sessionId) : draft.sessionId,
                  }),
                }, h('b', null, t(scope)))),
              ),
              draft.scope === 'workspace'
                ? h('div', { className: 'dm-field', style: { marginTop: 10, marginBottom: 0 } },
                  h('label', { className: 'dm-label' }, t('workspacePath')),
                  h('div', { className: 'dm-inline' },
                    h('input', {
                      className: 'dm-input',
                      value: draft.workspace,
                      placeholder: context.workspace || '',
                      onChange: event => patch({ workspace: event.target.value }),
                    }),
                    context.workspace ? h('button', {
                      type: 'button',
                      className: 'dm-btn',
                      onClick: () => patch({ workspace: context.workspace }),
                    }, t('useCurrent')) : null,
                  ),
                )
                : null,
              draft.scope === 'session'
                ? h('div', { className: 'dm-field', style: { marginTop: 10, marginBottom: 0 } },
                  h('label', { className: 'dm-label' }, t('sessionId')),
                  h('div', { className: 'dm-inline' },
                    h('input', {
                      className: 'dm-input',
                      value: draft.sessionId,
                      placeholder: context.sessionId || '',
                      onChange: event => patch({ sessionId: event.target.value }),
                    }),
                    context.sessionId ? h('button', {
                      type: 'button',
                      className: 'dm-btn',
                      onClick: () => patch({ sessionId: context.sessionId }),
                    }, t('useCurrent')) : null,
                  ),
                )
                : null,
            ),
            h('div', { className: 'dm-field' },
              h('span', { className: 'dm-label-row' },
                h('span', { className: 'dm-label', style: { marginBottom: 0 } }, t('levelLabel')),
                h(Hint, { text: t('levelsTip') }),
              ),
              h('div', { className: 'dm-opts' },
                LEVELS.map(level => h('button', {
                  key: level,
                  type: 'button',
                  className: 'dm-opt',
                  'data-on': Number(draft.level) === level ? '1' : '0',
                  onClick: () => patch({ level }),
                },
                  h('b', null, level + ' · ' + t('level' + level)),
                )),
              ),
            ),
            h('div', { className: 'dm-field' },
              h('span', { className: 'dm-label-row' },
                h('span', { className: 'dm-label', style: { marginBottom: 0 } }, t('expires')),
                h(Hint, { text: t('expireHint') }),
              ),
              h('div', { className: 'dm-inline' },
                h(DmSelect, {
                  value: expiryMode,
                  onChange: setExpiryMode,
                  width: 160,
                  options: [
                    { value: 'never', label: t('never') },
                    { value: '1', label: t('d1') },
                    { value: '7', label: t('d7') },
                    { value: '30', label: t('d30') },
                    { value: 'custom', label: t('custom') },
                  ],
                }),
                expiryMode === 'custom'
                  ? h('input', {
                    className: 'dm-input',
                    type: 'date',
                    value: expiryDate,
                    onChange: event => setExpiryDate(event.target.value),
                  })
                  : null,
              ),
            ),
            h('div', { className: 'dm-field' },
              h('label', { className: 'dm-label' }, t('tags')),
              h('input', {
                className: 'dm-input',
                value: draft.tags,
                placeholder: 'convention, api, decision',
                onChange: event => patch({ tags: event.target.value }),
              }),
            ),
            h('div', { className: 'dm-field' },
              h('span', { className: 'dm-label-row' },
                h('span', { className: 'dm-label', style: { marginBottom: 0 } }, t('category')),
                h(Hint, { text: t('categoryHint') }),
              ),
              h(CategoryField, {
                value: draft.category || '',
                options: props.categories || [],
                onChange: path => patch({ category: path }),
              }),
            ),
            h('div', { className: 'dm-sheet-foot' },
              h('div', { className: 'dm-sheet-foot-left' },
                h('button', {
                  type: 'button',
                  className: 'dm-btn',
                  disabled: polishing,
                  title: t('aiHint'),
                  onClick: optimize,
                }, polishing ? t('aiOptimizing') : '✨ ' + t('aiOptimize')),
                aiNote ? h('span', { className: 'dm-note' }, aiNote) : null,
              ),
              h('button', { type: 'button', className: 'dm-btn', onClick: onClose }, t('cancel')),
              h('button', { type: 'button', className: 'dm-btn dm-btn-primary', disabled: busy, onClick: save }, busy ? '…' : t('save')),
            ),
          ),
        )
      }

      /** 下拉折角：用 SVG 而不是文本字符，保证居中和大小一致。 */
      function Chevron() {
        return h('svg', {
          width: 12,
          height: 12,
          viewBox: '0 0 12 12',
          fill: 'none',
          'aria-hidden': true,
          style: { display: 'block' },
        }, h('path', {
          d: 'M3 4.75 6 7.75 9 4.75',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
      }

      /** 分类输入：自由输入 + 后面独立的选择按钮，不依赖原生 datalist 的小箭头。 */
      function CategoryField({ value, options, onChange }) {
        const [open, setOpen] = useState(false)
        const [box, setBox] = useState(null)
        const rootRef = useRef(null)
        const triggerRef = useRef(null)
        const probeRef = useRef(null)

        useMenuDismiss(open, rootRef, () => setOpen(false))

        const list = options.filter(path => path !== value)

        function measure() {
          const el = triggerRef.current
          if (!el || typeof el.getBoundingClientRect !== 'function') return
          setBox(menuBox(el.getBoundingClientRect(), {
            origin: originOf(probeRef.current),
            minWidth: 200,
            maxWidth: 320,
            align: 'right',
          }))
        }

        useEffect(() => {
          if (!open || typeof requestAnimationFrame !== 'function') return undefined
          const id = requestAnimationFrame(measure)
          return () => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : undefined)
        }, [open])

        function toggle() {
          if (open) {
            setOpen(false)
            return
          }
          measure()
          setOpen(true)
        }

        return h('div', { className: 'dm-inline', ref: rootRef },
          h('input', {
            className: 'dm-input',
            value,
            placeholder: '本机配置/显卡',
            onChange: event => onChange(event.target.value),
          }),
          h('div', { className: 'dm-dd' },
            h('span', { ref: probeRef, 'aria-hidden': true, style: probeStyle() }),
            h('button', {
              ref: triggerRef,
              type: 'button',
              className: 'dm-dd-trigger dm-dd-icon',
              'aria-label': t('category'),
              'aria-haspopup': 'listbox',
              'aria-expanded': open ? 'true' : 'false',
              onClick: toggle,
            }, h(Chevron)),
            open ? h('div', { className: 'dm-dd-menu', role: 'listbox', style: box || undefined },
              h('button', {
                type: 'button',
                role: 'option',
                className: 'dm-dd-item',
                onClick: () => {
                  onChange('')
                  setOpen(false)
                },
              },
                h('span', { className: 'dm-dd-check' }, value ? '' : '✓'),
                h('span', { className: 'dm-dd-text' }, t('uncategorized')),
              ),
              list.map(path => h('button', {
                key: path,
                type: 'button',
                role: 'option',
                className: 'dm-dd-item',
                onClick: () => {
                  onChange(path)
                  setOpen(false)
                },
              },
                h('span', { className: 'dm-dd-check' }),
                h('span', { className: 'dm-dd-text' }, path),
              )),
            ) : null,
          ),
        )
      }

      /** 小问号：悬停/聚焦才出现说明，移开就消失，不占版面。 */
      function Hint({ text, label }) {
        const [pos, setPos] = useState(null)
        const ref = useRef(null)
        const probeRef = useRef(null)

        function show() {
          const el = ref.current
          if (!el || typeof el.getBoundingClientRect !== 'function') return
          const rect = el.getBoundingClientRect()
          const origin = originOf(probeRef.current)
          const width = 280
          const vw = (window.innerWidth || 1200) - origin.x
          const left = Math.max(8, Math.min(rect.left - origin.x, vw - width - 8))
          setPos({ left, top: rect.bottom - origin.y + 6 })
        }

        return h('span', { className: 'dm-hint-wrap' },
          h('span', { ref: probeRef, 'aria-hidden': true, style: probeStyle() }),
          h('button', {
            ref,
            type: 'button',
            className: 'dm-q',
            'aria-label': label || text,
            onMouseEnter: show,
            onMouseLeave: () => setPos(null),
            onFocus: show,
            onBlur: () => setPos(null),
          }, '?'),
          pos ? h('span', { className: 'dm-tip', role: 'tooltip', style: { left: pos.left, top: pos.top } }, text) : null,
        )
      }

      /**
       * 浮层定位：贴在触发器上下方，按剩余空间决定朝上还是朝下，
       * 高度限制在 4 行左右，这样菜单自己滚，不会把对话框撑出滚动条。
       */
      /**
       * 量出 fixed 定位的真实原点。
       *
       * `position: fixed` 只有在没有祖先创建包含块时才以视口为基准；
       * 一旦有祖先带 transform / filter / contain，坐标系就换成那个祖先。
       * 放一个 0×0 的探针在同一个子树里，它落在 (0,0) 的位置就是原点。
       */
      function probeStyle() {
        return {
          position: 'fixed',
          left: 0,
          top: 0,
          width: 0,
          height: 0,
          pointerEvents: 'none',
          visibility: 'hidden',
        }
      }

      function originOf(probe) {
        if (!probe || typeof probe.getBoundingClientRect !== 'function') return { x: 0, y: 0 }
        const rect = probe.getBoundingClientRect()
        return { x: rect.left, y: rect.top }
      }

      function menuBox(rect, options = {}) {
        const origin = options.origin ?? { x: 0, y: 0 }
        const rows = options.rows ?? 4
        const rowHeight = 30
        const maxHeight = rowHeight * rows + 8
        const minWidth = options.minWidth ?? 160
        const maxWidth = options.maxWidth ?? 320
        const vw = (((typeof window !== 'undefined' && window.innerWidth) || 1200)) - origin.x
        const vh = (((typeof window !== 'undefined' && window.innerHeight) || 800)) - origin.y
        // 换到包含块自己的坐标系里算
        const box = {
          left: rect.left - origin.x,
          right: rect.right - origin.x,
          top: rect.top - origin.y,
          bottom: rect.bottom - origin.y,
          width: rect.width,
        }
        const width = Math.min(maxWidth, Math.max(minWidth, box.width))
        const below = vh - box.bottom - 8
        const above = box.top - 8
        const openUp = below < Math.min(maxHeight, 96) && above > below
        const limit = Math.max(64, Math.min(openUp ? above : below, maxHeight))
        const rawLeft = options.align === 'right' ? box.right - width : box.left
        const left = Math.max(8, Math.min(rawLeft, vw - width - 8))
        const base = { position: 'fixed', left, width, maxHeight: limit }
        return openUp ? { ...base, bottom: vh - box.top + 4 } : { ...base, top: box.bottom + 4 }
      }

      /** 打开浮层时，点外面 / 按 Esc / 滚动 / 改窗口大小都关掉。 */
      function useMenuDismiss(open, rootRef, close) {
        useEffect(() => {
          if (!open || typeof document === 'undefined') return undefined
          const onDown = event => {
            const root = rootRef.current
            if (root && event.target && root.contains(event.target)) return
            close()
          }
          const onKey = event => {
            if (event.key === 'Escape') close()
          }
          const onScroll = event => {
            const root = rootRef.current
            const target = event && event.target
            // 浮层内部自己滚动时不要关掉自己
            if (target && target.nodeType === 1 && root && root.contains(target)) return
            close()
          }
          document.addEventListener('mousedown', onDown)
          document.addEventListener('keydown', onKey)
          window.addEventListener('scroll', onScroll, true)
          window.addEventListener('resize', onScroll)
          return () => {
            document.removeEventListener('mousedown', onDown)
            document.removeEventListener('keydown', onKey)
            window.removeEventListener('scroll', onScroll, true)
            window.removeEventListener('resize', onScroll)
          }
        }, [open])
      }

      /** 与 DSH 原生控件一致的下拉：触发器用输入框样式，菜单用浮层卡片样式。 */
      function DmSelect({ value, options, onChange, width, title }) {
        const [open, setOpen] = useState(false)
        const [box, setBox] = useState(null)
        const rootRef = useRef(null)
        const triggerRef = useRef(null)
        const probeRef = useRef(null)

        useMenuDismiss(open, rootRef, () => setOpen(false))

        const current = options.find(option => option.value === value) ?? options[0]

        function measure() {
          const el = triggerRef.current
          if (!el || typeof el.getBoundingClientRect !== 'function') return
          setBox(menuBox(el.getBoundingClientRect(), {
            origin: originOf(probeRef.current),
            minWidth: Math.max(160, width || 0),
          }))
        }

        // 打开后再量一次：第一次可能在滚动或布局未落定时取样。
        useEffect(() => {
          if (!open || typeof requestAnimationFrame !== 'function') return undefined
          const id = requestAnimationFrame(measure)
          return () => {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id)
          }
        }, [open])

        function toggle() {
          if (open) {
            setOpen(false)
            return
          }
          measure()
          setOpen(true)
        }

        return h('div', { className: 'dm-dd', ref: rootRef, style: width ? { width } : undefined },
          h('span', { ref: probeRef, 'aria-hidden': true, style: probeStyle() }),
          h('button', {
            ref: triggerRef,
            type: 'button',
            className: 'dm-dd-trigger',
            'aria-haspopup': 'listbox',
            'aria-expanded': open ? 'true' : 'false',
            title,
            onClick: toggle,
          },
            h('span', { className: 'dm-dd-label' }, current ? current.label : ''),
            h('span', { className: 'dm-dd-chev', 'aria-hidden': true }, h(Chevron)),
          ),
          open ? h('div', { className: 'dm-dd-menu', role: 'listbox', style: box || undefined },
            options.map(option => h('button', {
              key: option.value,
              type: 'button',
              role: 'option',
              'aria-selected': option.value === value ? 'true' : 'false',
              className: 'dm-dd-item' + (option.value === value ? ' is-on' : ''),
              onClick: () => {
                onChange(option.value)
                setOpen(false)
              },
            },
              h('span', { className: 'dm-dd-check', 'aria-hidden': true }, option.value === value ? '✓' : ''),
              h('span', { className: 'dm-dd-text' }, option.label),
            )),
          ) : null,
        )
      }

      function PreviewSheet({ item, onClose, onEdit }) {
        const [copied, setCopied] = useState('')
        useEffect(() => {
          const onKey = event => {
            if (event.key === 'Escape') onClose()
          }
          window.addEventListener('keydown', onKey)
          return () => window.removeEventListener('keydown', onKey)
        }, [onClose])

        async function copy() {
          const ok = await copyText(item.title + '\n\n' + (item.content || ''))
          setCopied(ok ? t('copied') : t('copyFailed'))
          setTimeout(() => setCopied(''), 1800)
        }

        return h('div', { className: 'dm-mask', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
          h('div', { className: 'dm-sheet', role: 'dialog', 'aria-modal': 'true' },
            h('h2', { style: { marginBottom: 10 } }, item.title),
            h('div', { className: 'dm-row-meta', style: { marginBottom: 12 } },
              h('span', { className: 'dm-pill dm-pill-l' + item.level }, 'L' + item.level + ' ' + t('level' + item.level)),
              h('span', { className: 'dm-pill dm-pill-scope' }, t(item.scope)),
              item.category ? h('span', { className: 'dm-tag' }, '📁 ' + item.category) : null,
              (item.tags || []).map(tag => h('span', { key: tag, className: 'dm-tag' }, tag)),
              h('span', null, t('created') + ' ' + formatTime(item.createdAt)
                + (item.updatedAt - item.createdAt > 60000 ? ' · ' + t('updated') + ' ' + formatTime(item.updatedAt) : '')),
              item.expiresAt ? h('span', null, '⏳ ' + t('expireAt') + ' ' + formatTime(item.expiresAt)) : null,
            ),
            h('div', { className: 'dm-preview-body' }, item.content || '—'),
            h('div', { className: 'dm-sheet-foot' },
              h('div', { className: 'dm-sheet-foot-left' },
                h('button', { type: 'button', className: 'dm-btn', onClick: copy }, t('copy')),
                copied ? h('span', { className: 'dm-note' }, copied) : null,
              ),
              h('button', { type: 'button', className: 'dm-btn', onClick: onClose }, t('close')),
              h('button', {
                type: 'button',
                className: 'dm-btn dm-btn-primary',
                onClick: () => {
                  onClose()
                  onEdit(item)
                },
              }, t('edit')),
            ),
          ),
        )
      }

      function SettingsSheet({ config, onClose, onSaved, onImport, onExport }) {
        const [mode, setMode] = useState(config?.indexMode === 'flat' ? 'flat' : 'tree')
        const [busy, setBusy] = useState(false)
        const [error, setError] = useState('')

        async function save() {
          setBusy(true)
          setError('')
          try {
            const result = await mutate({ op: 'config', patch: { indexMode: mode } })
            if (!result.ok) {
              setError(result.error || 'failed')
              return
            }
            onSaved(result.config)
          } catch (cause) {
            setError(String(cause?.message ?? cause))
          } finally {
            setBusy(false)
          }
        }

        return h('div', { className: 'dm-mask', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
          h('div', { className: 'dm-sheet', role: 'dialog', 'aria-modal': 'true', style: { width: 'min(520px, 94vw)' } },
            h('h2', null, t('settings')),
            h('div', { className: 'dm-setting-row' },
              h('span', { className: 'dm-label-row' },
                h('span', { className: 'dm-setting-label' }, t('indexMode')),
                h(Hint, { text: mode === 'flat' ? t('indexModeFlatHint') : t('indexModeTreeHint') }),
              ),
              h('div', { className: 'dm-setting-value' },
                h(DmSelect, {
                  value: mode,
                  onChange: setMode,
                  width: 190,
                  options: [
                    { value: 'tree', label: t('indexModeTree') },
                    { value: 'flat', label: t('indexModeFlat') },
                  ],
                }),
              ),
            ),
            h('div', { className: 'dm-setting-row' },
              h('span', { className: 'dm-setting-label' }, t('imp') + ' / ' + t('exp')),
              h('div', { className: 'dm-setting-value' },
                h('button', { type: 'button', className: 'dm-btn', onClick: onImport }, t('imp')),
                h('button', { type: 'button', className: 'dm-btn', onClick: onExport }, t('exp')),
              ),
            ),
            error ? h('div', { className: 'dm-error' }, error) : null,
            h('div', { className: 'dm-sheet-foot' },
              h('button', { type: 'button', className: 'dm-btn', onClick: onClose }, t('cancel')),
              h('button', { type: 'button', className: 'dm-btn dm-btn-primary', disabled: busy, onClick: save }, busy ? '…' : t('save')),
            ),
          ),
        )
      }

      function ClassifySheet({ onClose, onDone }) {
        const [granularity, setGranularity] = useState('fine')
        const [busy, setBusy] = useState(false)
        const [error, setError] = useState('')

        async function run() {
          setBusy(true)
          setError('')
          try {
            const result = await mutate({ op: 'classify', granularity })
            if (!result.ok) {
              setError(result.error || 'failed')
              return
            }
            onDone(result.report)
          } catch (cause) {
            setError(String(cause?.message ?? cause))
          } finally {
            setBusy(false)
          }
        }

        const options = [
          ['coarse', t('gCoarse'), t('gCoarseHint')],
          ['fine', t('gFine'), t('gFineHint')],
          ['ultra', t('gUltra'), t('gUltraHint')],
        ]

        return h('div', { className: 'dm-mask', onMouseDown: event => { if (event.target === event.currentTarget && !busy) onClose() } },
          h('div', { className: 'dm-sheet', role: 'dialog', 'aria-modal': 'true', style: { width: 'min(520px, 94vw)' } },
            h('h2', null, t('aiClassifyTitle')),
            h('div', { className: 'dm-field' },
              h('span', { className: 'dm-label' }, t('granularity')),
              options.map(([value, label, hint]) => h('div', {
                key: value,
                className: 'dm-radio',
                'data-on': granularity === value ? '1' : '0',
                role: 'radio',
                'aria-checked': granularity === value,
                tabIndex: 0,
                onClick: () => { if (!busy) setGranularity(value) },
                onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') setGranularity(value) },
              },
                h('div', null, h('b', null, label), h('span', null, hint)),
              )),
            ),
            error ? h('div', { className: 'dm-error' }, error) : null,
            h('div', { className: 'dm-sheet-foot' },
              h('div', { className: 'dm-sheet-foot-left' },
                busy ? h('span', { className: 'dm-hint', style: { margin: 0 } }, t('classifying')) : null,
              ),
              h('button', { type: 'button', className: 'dm-btn', disabled: busy, onClick: onClose }, t('cancel')),
              h('button', { type: 'button', className: 'dm-btn dm-btn-primary', disabled: busy, onClick: run }, busy ? '…' : t('runClassify')),
            ),
          ),
        )
      }

      function MemoryPage() {
        const [state, setState] = useState({ loading: true, items: [], context: { sessionId: '', workspace: '' }, config: { indexMode: 'tree' }, error: '' })
        const [filter, setFilter] = useState('all')
        const [levelFilter, setLevelFilter] = useState('all')
        const [tagFilter, setTagFilter] = useState('all')
        const [range, setRange] = useState('all')
        const [statusFilter, setStatusFilter] = useState('all')
        const [sort, setSort] = useState('level')
        const [busyAction, setBusyAction] = useState('')
        const [query, setQuery] = useState('')
        const [draft, setDraft] = useState(null)
        const [notice, setNotice] = useState('')
        const [collapsed, setCollapsed] = useState(() => new Set())
        const [preview, setPreview] = useState(null)
        const [settingsOpen, setSettingsOpen] = useState(false)
        const [classifyOpen, setClassifyOpen] = useState(false)
        const fileRef = useRef(null)

        const refresh = useCallback(async () => {
          try {
            const result = await loadState()
            if (!result || result.ok === false) {
              setState(current => ({ ...current, loading: false, error: result?.error || t('failed') }))
              return
            }
            setState(current => ({
              loading: false,
              items: Array.isArray(result.items) ? result.items : [],
              context: result.context || { sessionId: '', workspace: '' },
              config: result.config || current.config,
              error: '',
            }))
          } catch (cause) {
            setState(current => ({ ...current, loading: false, error: String(cause?.message ?? cause) }))
          }
        }, [])

        useEffect(() => { refresh() }, [refresh])

        const items = state.items
        const counts = useMemo(() => {
          const out = { all: items.length, global: 0, workspace: 0, session: 0 }
          for (const item of items) {
            if (out[item.scope] !== undefined) out[item.scope] += 1
          }
          return out
        }, [items])

        const allTags = useMemo(() => {
          const set = new Set()
          for (const item of items) for (const tag of item.tags || []) set.add(tag)
          return [...set].sort()
        }, [items])

        const pinnedStats = useMemo(() => {
          const pinned = items.filter(item => item.level === 0 && item.enabled)
          return { count: pinned.length, chars: pinned.reduce((sum, item) => sum + String(item.content || '').length, 0) }
        }, [items])

        const filtering = filter !== 'all' || levelFilter !== 'all' || tagFilter !== 'all'
          || range !== 'all' || statusFilter !== 'all' || query.trim() !== '' || sort !== 'level'

        const newCount = useMemo(() => items.filter(item => item.isNew).length, [items])

        const shown = useMemo(() => {
          const needle = query.trim().toLowerCase()
          const now = Date.now()
          const from = range === 'today'
            ? new Date(new Date().setHours(0, 0, 0, 0)).getTime()
            : range === '7' ? now - 7 * 86400000
              : range === '30' ? now - 30 * 86400000
                : 0
          const rank = { 0: 0, 1: 1, 2: 2 }
          const compare = (a, b) => {
            if (sort === 'created') return b.createdAt - a.createdAt
            if (sort === 'updated') return b.updatedAt - a.updatedAt
            return (rank[a.level] ?? 9) - (rank[b.level] ?? 9) || b.createdAt - a.createdAt
          }
          return items
            .filter(item => (filter === 'all' ? true : item.scope === filter))
            .filter(item => (levelFilter === 'all' ? true : String(item.level) === levelFilter))
            .filter(item => (tagFilter === 'all' ? true : (item.tags || []).includes(tagFilter)))
            .filter(item => (statusFilter === 'all' ? true : statusFilter === 'expired' ? Boolean(item.expired) : !item.expired))
            .filter(item => (from ? item.createdAt >= from : true))
            .filter(item => {
              if (!needle) return true
              const hay = (item.title + ' ' + item.content + ' ' + (item.tags || []).join(' ')).toLowerCase()
              return hay.includes(needle)
            })
            .sort(compare)
        }, [items, filter, levelFilter, tagFilter, range, statusFilter, sort, query])

        const categoryOptions = useMemo(() => {
          const set = new Set()
          for (const item of items) {
            if (!item.category) continue
            let prefix = ''
            for (const part of String(item.category).split('/')) {
              prefix = prefix ? prefix + '/' + part : part
              set.add(prefix)
            }
          }
          return [...set].sort()
        }, [items])

        const hasCategories = useMemo(() => shown.some(item => Boolean(item.category)), [shown])

        function toggleAllCategories() {
          if (collapsed.size > 0) {
            setCollapsed(new Set())
            return
          }
          const all = new Set()
          const walk = node => {
            for (const child of node.children.values()) {
              all.add(child.path)
              walk(child)
            }
          }
          walk(buildTree(shown))
          setCollapsed(all)
        }


        function clearFilters() {
          setFilter('all')
          setLevelFilter('all')
          setTagFilter('all')
          setRange('all')
          setStatusFilter('all')
          setSort('level')
          setQuery('')
        }

        async function markSeen() {
          await mutate({ op: 'seen' })
          refresh()
        }

        async function tidyAll() {
          if (!window.confirm(t('tidyConfirm'))) return
          setBusyAction('tidy')
          try {
            const result = await mutate({ op: 'tidy' })
            if (!result.ok) {
              setState(current => ({ ...current, error: result.error || 'tidy failed' }))
              return
            }
            const report = result.report || {}
            const removed = report.removed || []
            const parts = []
            const countBy = reason => removed.filter(entry => entry.reason === reason).length
            if (countBy('expired')) parts.push('过期 ' + countBy('expired'))
            if (countBy('duplicate')) parts.push('重复 ' + countBy('duplicate'))
            if (countBy('empty')) parts.push('空壳 ' + countBy('empty'))
            if (!removed.length && !report.normalized) {
              flash(t('tidyNone'))
            } else {
              flash(t('tidyDone') + '：' + (parts.length ? '删除 ' + parts.join(' / ') + '，' : '')
                + '规整 ' + (report.normalized || 0) + ' 条，剩余 ' + (report.remaining ?? 0) + ' 条')
            }
            refresh()
          } finally {
            setBusyAction('')
          }
        }

        async function reloadFromHost() {
          setBusyAction('refresh')
          try {
            const sessionId = currentSessionId(ctx)
            const result = await mutate({
              op: 'refresh',
              sessionId,
              workspace: guessWorkspace(ctx, sessionId),
            })
            if (!result.ok) {
              setState(current => ({ ...current, error: result.error || 'refresh failed' }))
              return
            }
            setState(current => ({
              loading: false,
              items: Array.isArray(result.items) ? result.items : [],
              context: result.context || { sessionId: '', workspace: '' },
              config: result.config || current.config,
              error: '',
            }))
            flash(t('refreshed'))
          } catch (cause) {
            setState(current => ({ ...current, error: String(cause?.message ?? cause) }))
          } finally {
            setBusyAction('')
          }
        }

        function flash(message) {
          setNotice(message)
          setTimeout(() => setNotice(''), 2200)
        }

        async function remove(item) {
          if (!window.confirm(t('delConfirm'))) return
          const result = await mutate({ op: 'delete', id: item.id })
          if (result.ok) {
            flash(t('deleted'))
            refresh()
          }
        }

        async function toggleOnce(item) {
          await mutate({ op: 'once', id: item.id, value: !item.once })
          refresh()
        }

        async function toggleEnabled(item) {
          await mutate({ op: 'toggle', id: item.id, value: !item.enabled })
          refresh()
        }

        function startCreate() {
          setDraft(EmptyDraft(state.context.workspace, state.context.sessionId))
        }

        function startEdit(item) {
          setDraft({
            id: item.id,
            title: item.title,
            content: item.content,
            scope: item.scope,
            workspace: item.workspace || state.context.workspace,
            sessionId: item.sessionId || state.context.sessionId,
            level: item.level,
            tags: (item.tags || []).join(', '),
            category: item.category || '',
            expiresAt: item.expiresAt || null,
          })
        }

        async function exportAll() {
          try {
            const response = await fetch(apiBase + '?op=export', { headers: { 'x-dsh-memory-lite': '1' } })
            if (!response.ok) return
            const blob = await response.blob()
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = 'dsh-memory-lite.json'
            document.body.appendChild(link)
            link.click()
            link.remove()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          } catch {
            // 导出失败就保持原样
          }
        }

        async function importFile(event) {
          const file = event.target.files?.[0]
          if (!file) return
          try {
            const parsed = JSON.parse(await file.text())
            const payload = Array.isArray(parsed) ? parsed : parsed.items
            const result = await mutate({ op: 'import', items: Array.isArray(payload) ? payload : [] })
            if (!result.ok) {
              setState(current => ({ ...current, error: result.error || t('importFailed') }))
              return
            }
            flash(t('imported') + ' ' + (result.count ?? ''))
            refresh()
          } catch (cause) {
            setState(current => ({ ...current, error: String(cause?.message ?? cause) }))
          } finally {
            event.target.value = ''
          }
        }

        function toggleCollapse(path) {
          setCollapsed(current => {
            const next = new Set(current)
            if (next.has(path)) next.delete(path)
            else next.add(path)
            return next
          })
        }

        function card(item, depth) {
          return h('div', {
            key: item.id,
            className: 'dm-row' + (item.enabled ? '' : ' dm-row-off')
              + (activeHere(item, state.context) ? '' : ' dm-row-idle')
              + (item.expired ? ' dm-row-expired' : ''),
            style: depth ? { marginLeft: depth * 16 } : undefined,
            role: 'button',
            tabIndex: 0,
            onClick: () => setPreview(item),
            onKeyDown: event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                setPreview(item)
              }
            },
          },
            h('div', { className: 'dm-row-top' },
              item.isNew ? h('span', { className: 'dm-dot', title: t('newBadge') }) : null,
              h('span', { className: 'dm-pill dm-pill-l' + item.level }, 'L' + item.level + ' ' + t('level' + item.level)),
              h('span', { className: 'dm-pill dm-pill-scope' }, t(item.scope)),
              h('span', { className: 'dm-row-title' }, item.title),
              h('div', {
                className: 'dm-row-actions',
                onClick: event => event.stopPropagation(),
              },
                item.level === 2 ? h('button', {
                  type: 'button',
                  className: 'dm-btn',
                  onClick: () => toggleOnce(item),
                }, item.once ? t('onceOn') : t('once')) : null,
                h('button', { type: 'button', className: 'dm-btn', onClick: () => toggleEnabled(item) }, item.enabled ? t('disable') : t('enable')),
                h('button', { type: 'button', className: 'dm-btn', onClick: () => startEdit(item) }, t('edit')),
                h('button', { type: 'button', className: 'dm-btn dm-btn-danger', onClick: () => remove(item) }, t('del')),
              ),
            ),
            h('p', { className: 'dm-row-body' }, item.content),
            h('div', { className: 'dm-row-meta' },
              activeHere(item, state.context) ? null : h('span', { className: 'dm-badge-idle' }, t('notHere')),
              item.scope === 'workspace' ? h('span', null, '📁 ' + (item.workspace || '—')) : null,
              item.scope === 'session' ? h('span', null, '💬 ' + (item.sessionId || '—')) : null,
              item.once ? h('span', null, '· ' + t('onceHint')) : null,
              item.expired
                ? h('span', { className: 'dm-badge-idle' }, t('expired'))
                : item.expiresAt ? h('span', null, '⏳ ' + t('expireAt') + ' ' + formatTime(item.expiresAt)) : null,
              h('span', null, t('created') + ' ' + formatTime(item.createdAt)
                + (item.updatedAt - item.createdAt > 60000 ? ' · ' + t('updated') + ' ' + formatTime(item.updatedAt) : '')),
              (item.tags || []).map(tag => h('span', { key: tag, className: 'dm-tag' }, tag)),
            ),
          )
        }

        function renderTree() {
          const tree = buildTree(shown)
          const rows = []
          const walk = (node, depth) => {
            const children = [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
            for (const child of children) {
              const total = countTree(child)
              const isCollapsed = collapsed.has(child.path)
              rows.push(h('div', {
                key: 'cat:' + child.path,
                className: 'dm-cat',
                style: { paddingLeft: 2 + depth * 16 },
                onClick: () => toggleCollapse(child.path),
              },
                h('span', { className: 'dm-chev' }, isCollapsed ? '▸' : '▾'),
                h('span', { className: 'dm-cat-name' }, '📁 ' + child.name),
                h('span', { className: 'dm-cat-count' }, String(total)),
              ))
              if (!isCollapsed) walk(child, depth + 1)
            }
            for (const item of node.items) rows.push(card(item, depth))
          }
          walk(tree, 0)
          return rows
        }

        return h('div', { className: 'dm-page' },
          h('style', null, styles),
          h('div', { className: 'dm-head' },
            h('div', { className: 'dm-title-row' },
              h('h1', { className: 'dm-title' }, t('title')),
              h(Hint, { text: t('subtitle') }),
            ),
            h('div', { className: 'dm-head-actions' },
              h('input', {
                ref: fileRef,
                type: 'file',
                accept: 'application/json',
                style: { display: 'none' },
                onChange: importFile,
              }),
              h('button', { type: 'button', className: 'dm-btn', onClick: () => setSettingsOpen(true) }, '⚙ ' + t('settings')),
              h('button', { type: 'button', className: 'dm-btn', onClick: () => setClassifyOpen(true) }, '✨ ' + t('aiClassify')),
              h('button', { type: 'button', className: 'dm-btn', disabled: busyAction === 'tidy', onClick: tidyAll }, busyAction === 'tidy' ? '…' : t('tidy')),
              h('button', { type: 'button', className: 'dm-btn', disabled: busyAction === 'refresh', onClick: reloadFromHost }, busyAction === 'refresh' ? '…' : t('refresh')),
              h('button', { type: 'button', className: 'dm-btn dm-btn-primary', onClick: startCreate }, t('create')),
            ),
          ),
          state.error ? h('div', { className: 'dm-error' }, t('failed') + '：' + state.error) : null,
          newCount > 0
            ? h('div', { className: 'dm-banner' },
              h('span', { className: 'dm-dot' }),
              h('span', null, t('newBanner') + ' ' + newCount + ' 条'),
              h('button', { type: 'button', onClick: markSeen }, t('markSeen')),
            )
            : null,
          h('p', { className: 'dm-context' },
            t('current') + '：' + (state.context.workspace || t('noWorkspace')) + (state.context.sessionId ? ' · ' + state.context.sessionId : '')
              + ' · ' + t('pinnedCost') + ' ' + pinnedStats.count + ' 条 ' + pinnedStats.chars + ' 字',
          ),
          h('div', { className: 'dm-toolbar' },
            h('div', { className: 'dm-chips', role: 'tablist' },
              ['all', 'global', 'workspace', 'session'].map(key => h('button', {
                key,
                type: 'button',
                role: 'tab',
                'aria-selected': filter === key,
                className: 'dm-chip',
                'data-on': filter === key ? '1' : '0',
                onClick: () => setFilter(key),
              }, t(key), h('span', { className: 'dm-chip-n' }, String(counts[key] ?? 0)))),
            ),
            h('input', {
              className: 'dm-search',
              value: query,
              placeholder: t('search'),
              onChange: event => setQuery(event.target.value),
            }),
          ),
          h('div', { className: 'dm-toolbar dm-toolbar-2' },
            h(DmSelect, {
              value: levelFilter,
              onChange: setLevelFilter,
              width: 112,
              options: [{ value: 'all', label: t('levelAll') }]
                .concat(LEVELS.map(level => ({ value: String(level), label: 'L' + level + ' ' + t('level' + level) }))),
            }),
            h(DmSelect, {
              value: tagFilter,
              onChange: setTagFilter,
              width: 118,
              options: [{ value: 'all', label: t('tagAll') }]
                .concat(allTags.map(tag => ({ value: tag, label: '#' + tag }))),
            }),
            h(DmSelect, {
              value: range,
              onChange: setRange,
              width: 104,
              options: [
                { value: 'all', label: t('timeAll') },
                { value: 'today', label: t('timeToday') },
                { value: '7', label: t('timeWeek') },
                { value: '30', label: t('timeMonth') },
              ],
            }),
            h(DmSelect, {
              value: statusFilter,
              onChange: setStatusFilter,
              width: 104,
              options: [
                { value: 'all', label: t('statusAll') },
                { value: 'live', label: t('statusLive') },
                { value: 'expired', label: t('statusExpired') },
              ],
            }),
            h('div', { className: 'dm-sort', role: 'group' },
              [['level', t('sortLevel')], ['created', t('sortCreated')], ['updated', t('sortUpdated')]].map(([key, label]) => h('button', {
                key,
                type: 'button',
                'data-on': sort === key ? '1' : '0',
                onClick: () => setSort(key),
              }, label)),
            ),
            hasCategories
              ? h('button', { type: 'button', className: 'dm-clear', onClick: toggleAllCategories }, collapsed.size ? t('expandAll') : t('collapseAll'))
              : null,
            filtering ? h('button', { type: 'button', className: 'dm-clear', onClick: clearFilters }, t('clear')) : null,
            h('span', { className: 'dm-count' }, t('showing') + ' ' + shown.length + ' / ' + items.length),
          ),
          state.loading
            ? h('div', { className: 'dm-none' }, t('loading'))
            : shown.length === 0
              ? h('div', { className: 'dm-none' }, items.length === 0 ? t('empty') : t('emptyFilter'))
              : h('div', { className: 'dm-list' }, renderTree()),
          notice ? h('div', { className: 'dm-toast' }, notice) : null,
          draft ? h(DraftSheet, {
            initial: draft,
            context: state.context,
            categories: categoryOptions,
            onClose: () => setDraft(null),
            onSaved: () => {
              setDraft(null)
              flash(t('saved'))
              refresh()
            },
          }) : null,
          preview ? h(PreviewSheet, {
            item: preview,
            onClose: () => setPreview(null),
            onEdit: item => startEdit(item),
          }) : null,
          settingsOpen ? h(SettingsSheet, {
            config: state.config,
            onClose: () => setSettingsOpen(false),
            onSaved: next => {
              setSettingsOpen(false)
              setState(current => ({ ...current, config: next || current.config }))
              flash(t('savedSettings'))
            },
            onImport: () => fileRef.current?.click?.(),
            onExport: exportAll,
          }) : null,
          classifyOpen ? h(ClassifySheet, {
            onClose: () => setClassifyOpen(false),
            onDone: report => {
              setClassifyOpen(false)
              const changed = report?.changed ?? 0
              flash(changed
                ? t('classifyDone') + '：' + changed + ' 条归类，共 ' + (report?.categories || []).length + ' 个分类'
                : t('classifyNone'))
              refresh()
            },
          }) : null,
        )
      }

      // 两个槽位都由别的插件声明（main 属于 layout，sidebar.panellist 属于 sidebar）。
      // 用 slots.inject 等声明出现再注册：声明折叠时自动摘掉，回来时自动重装。
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, MemoryPage))

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 30,
        label: () => t('nav'),
        locale: NS,
      }, BrainIcon))
    }

    const inject = ['slots', 'locale']
    return { inject, apply }
  },
})
