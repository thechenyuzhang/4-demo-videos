// 求索 Lumen · 演示脚本（tools/demo-recorder）
//   ./dev.sh            # 先启动服务
//   node demo/demo.mjs  # → videos/02-lumen-research.mp4
import { record } from '../../tools/demo-recorder/index.mjs'

const WEB = 'http://localhost:4200'
const API = 'http://localhost:4201'
const sel = (name) => `[data-demo="${name}"]`
// The PDF text layer is what the next steps interact with; if it has not appeared (slow machine / stalled
// module load), reload the route once instead of failing the whole recording.
const pdfReady = async (demo, page) => {
  const textLayer = `${sel('pdf-viewer')} .textLayer span`
  try {
    await demo.waitFor(textLayer, { timeout: 25_000 })
  } catch {
    console.warn('[demo] PDF text layer not ready — reloading the reader once')
    await demo.goto(page.url())
    await demo.waitFor(textLayer, { timeout: 45_000 })
  }
}
// Scroll a target to the centre of its scroll pane, then wait (per animation frame) until it has stopped moving,
// so the recorder never measures it mid-scroll. Needed for the thread / AI panel (inner scrollers) and long pages.
const reveal = async (demo, target) => {
  const locator = typeof target === 'string' ? demo.page.locator(target).first() : target
  // Always centre it: elements inside inner scroll panes can be clipped while still inside the window.
  await locator.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  await locator.evaluate((el) => new Promise((resolve) => {
    let last = el.getBoundingClientRect().top
    let still = 0
    let frames = 0
    const tick = () => {
      const top = el.getBoundingClientRect().top
      still = Math.abs(top - last) < 0.5 ? still + 1 : 0
      last = top
      frames += 1
      if ((still >= 8 && frames >= 12) || frames > 240) resolve()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  await demo.wait(200)
}

await record(
  {
    name: '02-lumen-research',
    url: `${WEB}/`,
    accent: '#0F5C4D',
    accent2: '#C2410C',
    intro: {
      kicker: 'Project 02 · Demo',
      title: '求索 Lumen',
      subtitle: 'AI 科研助手智能体 · 大模型应用 · RAG 检索增强 · 工具调用',
      chips: ['Spring Boot 4', 'Spring AI 2', 'Java 17', 'Vue 3 + Vite', 'pdf.js', 'Ollama · Qwen3'],
    },
  },
  async (demo) => {
    const { page } = demo

    // Deterministic start: restore the seeded snapshot (8 papers, 6 notes, 1 conversation).
    await page.request.post(`${API}/api/admin/reset`)
    await demo.goto(`${WEB}/`)
    await demo.waitFor(sel('home-stats'))

    /* ------------------------------------------------------------ 首页 */
    await demo.chapter('研究台首页', '文献统计 · 研究动态 · 快速入口', { kicker: 'Ⅰ · Overview' })
    await demo.caption('所有推理都在本地 Ollama 上完成：qwen3:4b-instruct-8k + qwen3-embedding', { sub: '成本 $0 · 数据不出本机' })
    await demo.highlight(sel('home-stats'), 1800)
    await demo.hover(sel('home-activity'), { holdMs: 1200 })

    /* ------------------------------------------------------------ 文献库 */
    await demo.chapter('文献库', 'arXiv 检索 → 下载 → 解析 → 切块 → 向量化 → 入库', { kicker: 'Ⅱ · Library' })
    await demo.click(sel('nav-library'))
    await demo.waitFor(sel('paper-card'))
    await demo.caption('8 篇种子论文：大模型自动生成简称、一句话 TL;DR、标签与关键概念', { sub: 'Spring AI · Ollama JSON Schema 结构化输出' })
    await demo.wait(1500)
    await demo.click(sel('import-open'))
    await demo.type(sel('arxiv-query'), 'tree of thoughts deliberate problem solving', { enter: true })
    await demo.caption('实时调用 arXiv API（全局 3 秒限速 + 缓存）', { sub: 'export.arxiv.org/api/query' })
    await demo.waitFor(sel('arxiv-result'), { timeout: 30_000 })
    await demo.wait(1200)
    await demo.click(page.locator(`${sel('arxiv-result')}:has-text("Tree of Thoughts")`).first().locator(sel('arxiv-import')))
    await demo.waitFor(sel('pipeline'))
    await demo.caption('导入流水线实时可视化：PDFBox 逐页解析 → TokenTextSplitter 切块 → 批量向量化', { sub: 'SSE 推送每个阶段的进度' })
    await demo.highlight(sel('pipeline'), 2000)
    await demo.waitFor(`${sel('pipeline')}[data-status="done"]`, { timeout: 150_000 })
    await demo.wait(1200)
    await demo.waitFor(`${sel('paper-card')}[data-paper-id="ax-2305.10601"]`, { timeout: 20_000 })
    await demo.highlight(`${sel('paper-card')}[data-paper-id="ax-2305.10601"]`, 2200)

    /* ------------------------------------------------------------ 研究助理 */
    await demo.chapter('研究助理 Agent', 'ReAct：思考 → 调用工具 → 观察 → 带引用作答', { kicker: 'Ⅲ · Agent' })
    await demo.click(sel('nav-agent'))
    await demo.click(sel('new-chat'))
    await demo.waitFor(sel('starter'))
    await demo.caption('7 个 Spring AI @Tool：检索文献库、搜索 arXiv、导入论文、对比、写笔记、BibTeX…', { position: 'top' })
    await demo.click(page.locator(`${sel('starter')}:has-text("ReAct 和 Toolformer")`))
    await demo.waitFor(sel('trace-step'), { timeout: 60_000 })
    await demo.caption('研究日志实时记录每一步：工具名、参数、耗时与返回结果', { sub: 'SSE 事件：thinking · tool_call · tool_result · token · citation', position: 'top' })
    await demo.waitFor(sel('answer-done'), { timeout: 180_000 })
    await demo.wait(1500)
    const traceBtn = page.locator(`${sel('answer-done')} ${sel('trace-step')} button`).first()
    await reveal(demo, traceBtn)
    await demo.click(traceBtn)
    await demo.wait(1800)
    await demo.caption('回答中的每个 [n] 都对应一段原文：悬停预览，点击定位 PDF', { position: 'top' })
    const cite = page.locator(`${sel('answer-done')} ${sel('answer')} .cite:not(.missing)`).first()
    await reveal(demo, cite)
    await demo.hover(cite, { holdMs: 2200 })
    await demo.click(cite)
    await demo.waitFor(`${sel('reader-pane')} .textLayer span.hl`, { timeout: 30_000 })
    await demo.wait(2500)

    /* ------------------------------------------------------------ 阅读器 */
    await demo.chapter('论文阅读器', 'pdf.js + AI 面板：结构化摘要 · 划词解释 · 单篇问答', { kicker: 'Ⅳ · Reader' })
    await demo.click(sel('nav-reader'))
    const lora = page.locator(`${sel('paper-select')}[data-paper-id="ax-2106.09685"]`)
    await demo.waitFor(lora, { timeout: 30_000 })
    await reveal(demo, lora)
    await demo.click(lora)
    await pdfReady(demo, page)
    await demo.click(sel('reader-summary-btn'))
    await demo.caption('结构化摘要：TL;DR / 贡献 / 方法 / 实验 / 局限，流式生成', { sub: '先检索关键段落，再由本地模型撰写' })
    await demo.waitFor(sel('summary-section'), { timeout: 60_000 })
    await demo.waitFor(sel('reader-save-note'), { timeout: 120_000 })
    await demo.wait(1500)
    // 划词：选中第 1 页摘要中的一句
    await page.evaluate(() => {
      const spans = [...document.querySelectorAll('[data-page="1"] .textLayer span')].filter((s) => s.textContent.length > 20)
      const from = spans[8] ?? spans[0]
      const to = spans[11] ?? from
      const range = document.createRange()
      range.setStart(from.firstChild, 0)
      range.setEnd(to.firstChild, to.textContent.length)
      const s = window.getSelection()
      s.removeAllRanges()
      s.addRange(range)
    })
    await demo.waitFor(sel('pdf-explain-float'))
    await demo.caption('在 PDF 中划选任意段落，一键“解释选中内容”')
    await demo.click(sel('pdf-explain-float'))
    await demo.waitFor(`${sel('explain-output')} p`, { timeout: 60_000 })
    await demo.wait(5000)
    await demo.click(sel('reader-tab-ask'))
    await demo.type(sel('reader-ask-input'), 'LoRA 的秩 r 取多大合适？实验结论是什么？', { enter: true })
    await demo.caption('单篇问答：只在本论文片段中检索，引用可回跳页码并高亮', { sub: 'Retriever · Filter.Expression paperId == …' })
    await demo.waitFor(sel('reader-cite-chip'), { timeout: 90_000 })
    await demo.wait(1200)
    await reveal(demo, page.locator(sel('reader-cite-chip')).first())
    await demo.click(page.locator(sel('reader-cite-chip')).first())
    await demo.wait(2500)

    /* ------------------------------------------------------------ 综述 */
    await demo.chapter('文献综述', '逐篇检索证据 → 流式撰写 Related Work', { kicker: 'Ⅴ · Review' })
    await demo.click(sel('nav-review'))
    await demo.waitFor(sel('review-generate'))
    await demo.highlight(sel('review-paper'), 1200)
    await reveal(demo, sel('review-generate'))
    await demo.click(sel('review-generate'))
    await demo.caption('每篇论文先检索最相关证据，引用编号与参考文献一一对应')
    await demo.waitFor(`${sel('review-doc')} h2`, { timeout: 90_000 })
    await demo.wait(4000)
    await demo.scroll(500, { target: sel('review-doc') })
    await demo.waitFor(sel('export-md'), { timeout: 180_000 })
    await demo.scroll(1400, { target: sel('review-doc') })
    await demo.caption('一键导出 Markdown / BibTeX，或存入研究笔记')
    await reveal(demo, sel('export-bib'))
    await demo.highlight(sel('export-bib'), 1600)

    /* ------------------------------------------------------------ 图谱 */
    await demo.chapter('知识图谱', '论文 × 大模型抽取的概念 × 向量相似度', { kicker: 'Ⅵ · Graph' })
    await demo.click(sel('nav-graph'))
    await demo.waitFor(sel('graph-node'))
    await demo.wait(2000)
    await demo.caption('虚线：论文向量余弦相似；细线：论文—概念；共享概念把不同论文连在一起')
    await demo.click(`${sel('graph-node')}[data-node-id="ax-2210.03629"]`)
    await demo.waitFor(sel('graph-details'))
    await demo.wait(2500)
    await demo.click(sel('graph-toggle-concepts'))
    await demo.wait(1800)
    await demo.click(sel('graph-toggle-concepts'))
    await demo.wait(1500)
    await demo.caption('点击共享概念：查看哪些论文都涉及它', { sub: '概念由大模型从标题与摘要中抽取，并复用文献库已有名称' })
    await demo.click(page.locator(sel('graph-concept-chip')).first())
    await demo.waitFor(`${sel('graph-details')}:has-text("涉及该概念的论文")`, { timeout: 10_000 })
    await demo.wait(2800)

    /* ------------------------------------------------------------ 笔记 */
    await demo.chapter('研究笔记', 'Markdown + KaTeX · 关联论文 · 助理可自动写入', { kicker: 'Ⅶ · Notebook' })
    await demo.click(sel('nav-notes'))
    await demo.click(page.locator(`${sel('note-item')}:has-text("DDPM")`))
    await demo.wait(1800)
    await demo.click(sel('note-mode-split'))
    await demo.click(sel('note-editor'))
    await page.evaluate(() => {
      const t = document.querySelector('[data-demo="note-editor"]')
      t.selectionStart = t.selectionEnd = t.value.length
    })
    await page.keyboard.type('\n\n> 复现备注：$\\beta_t$ 采用线性调度，$T = 1000$。', { delay: 45 })
    await demo.wait(1200)
    await demo.click(sel('note-save'))
    await demo.wait(1500)
    await demo.click(sel('note-preview-toggle'))
    await demo.wait(2200)

    await demo.finish({
      outro: {
        title: '求索 Lumen',
        subtitle: 'Spring AI 驱动的本地科研助手智能体',
        lines: ['RAG 检索增强 · ReAct 工具调用 · 可追溯引用', 'Spring Boot 4 · Spring AI 2 · Vue 3 · Ollama'],
      },
    })
  },
)
