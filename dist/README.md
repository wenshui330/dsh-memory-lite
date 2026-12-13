# dsh-memory-lite

给 DeepSeek Harness 用的长期记忆插件。

**轻量**：记忆就是一个本地 JSON 文件，不跑向量库、不起服务、不要账号。
**省 token**：索引默认不进提示词，模型需要时自己查目录、按需取原文。
**可控**：作用域、注入级别、过期、预算，逐条可设。

---

## 适用版本

| 项目版本 | 适配 DSH 内核 | 验证环境 |
| --- | --- | --- |
| 0.1.2 | 0.2.2-rc.5 | Windows 11 x64 / DSH Desktop 0.2.2-rc.5 |

##### 更新时间：2026-12-13 12:40:00 UTC+8

---

## 特点

| | |
| --- | --- |
| **轻量** | 单文件本地存储。没有向量库、没有后台服务、没有账号，不跑 embedding |
| **省 token** | 索引默认不进提示词，只留一句指针；用不上记忆的任务零开销，10 条和 500 条常驻成本一样 |
| **按需下钻** | `memory_index` 像 `ls`：先看根层分类，`category` 进一层，`all:true` 才全展开 |
| **可配置** | 三档作用域 × 三档注入级别，每条记忆独立设置；常驻字数、索引条数、展开方式都能改 |
| **可控过期** | 每条可设到期时间，过期后既不注入也不进索引 |
| **好管理** | 折叠分类树、按作用域/级别/标签/时间筛选、搜索、点卡片只读预览并一键复制 |
| **AI 写入可见** | agent 写入的记忆带蓝点，看完一键已读 |
| **整理** | 一键整理（删过期 / 合并重复 / 规整字段）、AI 整理（粒度 粗·细·极细） |
| **可迁移** | 导入导出 JSON，单文件搬到哪都能用 |

---

## 界面

<p align="center">
  <a href="docs/screenshots/main.png"><img src="docs/screenshots/main-thumb.png" alt="记忆管理页" width="48%"></a> <a href="docs/screenshots/create.png"><img src="docs/screenshots/create-thumb.png" alt="新建记忆" width="48%"></a>
</p>

<p align="center"><sub>记忆管理页 · 分类树 / 筛选 / 只读预览　　新建记忆 · 作用域 / 级别 / 有效期 / 分类</sub></p>

---

## 安装

```text
npm：     dsh plugin --profile web add dsh-memory-lite

GitHub：  dsh plugin --profile web add https://github.com/wenshui330/dsh-memory-lite

离线包：  从 Releases 下载 dsh-memory-lite-0.1.2.zip，解压后
          DSH → 设置 → 插件 → 添加插件 → 选该目录
```

## 使用

侧边栏「记忆」入口。对 agent 说「把上面的结论整理成记忆，放到全局记忆里」，它会调用 `memory_write`；
需要历史、约定、踩坑记录时它会自己 `memory_index` → `memory_read`。

数据在 `~/.dsh/dsh-memory-lite/`：`memories.json`（记忆本体）、`config.json`（可选，改完在管理页点「刷新」即生效）。

```json
{
  "indexMode": "tree",
  "maxPinnedChars": 4000,
  "maxOneChars": 2000,
  "maxIndexEntries": 60,
  "maxIndexChars": 3000
}
```

## 构建与哈希

```bash
npm run build    # src/ -> dist/
npm run pack     # 重新出 release/*.zip 与 manifest.json
npm run verify   # 校验「源码自编译」与「预编译包」逐字节一致
```

README 本身也打进包里，所以这里不写死哈希——否则哈希会自我引用、永远对不上。
实际值看 `release/manifest.json`（`treeHash` + 逐文件 `sha256` + `archive.sha256`），
`npm run verify` 会把这次构建的结果与它逐字对照后打印出来。

构建是确定性的（LF 归一、路径排序、ZIP 固定时间戳），任何人都能复现同一个哈希。

---

## 本地接口

管理页有个只在回环地址上监听的 HTTP 路由（`/dsh-memory-lite/api`）。它不接受网页的跨站调用：

- 每个请求都必须带 `x-dsh-memory-lite` 标记头。自定义头会触发 CORS 预检，而路由不应答预检，
  所以浏览器里的 `<img>`、`<form>`、`fetch` 都拿不到响应，写操作也到不了；
- `Sec-Fetch-Site` 存在时必须是 `same-origin` 或 `none`；
- 来源必须是回环地址，`Host` 也必须是回环（挡 DNS rebinding）；
- 导出走同源 `fetch` 取 blob，不再用 `window.open`。

命令行调试时带上标记头即可：

```bash
curl -H 'x-dsh-memory-lite: 1' http://127.0.0.1:<端口>/dsh-memory-lite/api
```

## 注意

- 不要与本仓库之外的任何 `dsh-memory` 包同时安装，两者注册的 `memory_*` 工具同名。
- 记忆是本地明文文件；`2` 级只表示「不发给模型」，不是磁盘加密。

## 许可证

以 [MIT License](LICENSE) 发布，版权所有 (c) 2026 `wenshui330`。
