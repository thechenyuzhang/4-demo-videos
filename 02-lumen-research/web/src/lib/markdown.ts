import MarkdownIt from 'markdown-it'
import type { StateBlock, StateInline } from 'markdown-it'
import katex from 'katex'

function tex(src: string, displayMode: boolean): string {
  try {
    return katex.renderToString(src, { throwOnError: false, displayMode, output: 'html', strict: 'ignore' })
  } catch {
    return `<code>${src.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</code>`
  }
}

/** Inline math: $…$, $$…$$ inside a paragraph, \( … \) and \[ … \]. */
function mathInline(state: StateInline, silent: boolean): boolean {
  const src = state.src
  const start = state.pos
  let open = ''
  let close = ''
  if (src.startsWith('$$', start)) [open, close] = ['$$', '$$']
  else if (src[start] === '$') [open, close] = ['$', '$']
  else if (src.startsWith('\\(', start)) [open, close] = ['\\(', '\\)']
  else if (src.startsWith('\\[', start)) [open, close] = ['\\[', '\\]']
  else return false

  const from = start + open.length
  let end = from
  for (;;) {
    end = src.indexOf(close, end)
    if (end < 0) return false
    if (src[end - 1] === '\\' && open === '$') {
      end += 1
      continue
    }
    break
  }
  const content = src.slice(from, end)
  if (!content.trim()) return false
  if (open === '$') {
    const padded = /^\s/.test(content) || /\s$/.test(content)
    // Pandoc rule ($ x $ is not math) — relaxed for LLM output like "$ \Delta W = BA $" that clearly is TeX.
    const texLike = content.length <= 120 && !content.includes('\n\n') && /[\\^_=]/.test(content)
    if ((padded && !texLike) || /^\d/.test(src.slice(end + 1, end + 2))) return false
  }
  if (!silent) {
    const token = state.push(open === '$' || open === '\\(' ? 'math_inline' : 'math_inline_block', 'math', 0)
    token.content = content
  }
  state.pos = end + close.length
  return true
}

/** Display math blocks: lines fenced by $$ … $$ or \[ … \]. */
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const lineText = (n: number) => state.src.slice(state.bMarks[n] + state.tShift[n], state.eMarks[n])
  const first = lineText(startLine).trim()
  let open = ''
  let close = ''
  if (first.startsWith('$$')) [open, close] = ['$$', '$$']
  else if (first.startsWith('\\[')) [open, close] = ['\\[', '\\]']
  else return false
  if (silent) return true

  let content = first.slice(open.length)
  let line = startLine
  let found = false
  if (content.trim().endsWith(close)) {
    content = content.trim().slice(0, -close.length)
    found = true
  } else {
    const parts = [content]
    while (++line < endLine) {
      const t = lineText(line)
      if (t.trim().endsWith(close)) {
        parts.push(t.trim().slice(0, -close.length))
        found = true
        break
      }
      parts.push(t)
    }
    content = parts.join('\n')
  }
  if (!found) return false
  state.line = line + 1
  const token = state.push('math_block', 'math', 0)
  token.block = true
  token.content = content
  token.map = [startLine, state.line]
  return true
}

/** [1] / [1, 2] / [1][3] → citation chips (never a link: not followed by "("). */
function citation(state: StateInline, silent: boolean): boolean {
  if (state.src[state.pos] !== '[') return false
  const m = /^\[(\d{1,2}(?:\s*[,，、]\s*\d{1,2})*)\](?!\()/.exec(state.src.slice(state.pos))
  if (!m) return false
  if (!silent) {
    const token = state.push('citation', 'span', 0)
    token.meta = { ns: m[1].split(/[,，、]/).map((s) => parseInt(s.trim(), 10)) }
  }
  state.pos += m[0].length
  return true
}

export function createMarkdown() {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: false, typographer: false })
  md.inline.ruler.before('escape', 'math_inline', mathInline)
  md.inline.ruler.before('link', 'citation', citation)
  md.block.ruler.before('fence', 'math_block', mathBlock, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.renderer.rules.math_inline = (tokens, idx) => tex(tokens[idx].content, false)
  md.renderer.rules.math_inline_block = (tokens, idx) => tex(tokens[idx].content, true)
  md.renderer.rules.math_block = (tokens, idx) => `<div class="math-block">${tex(tokens[idx].content, true)}</div>\n`
  md.renderer.rules.citation = (tokens, idx) =>
    ((tokens[idx].meta?.ns ?? []) as number[]).map((n) => `<span class="cite" data-cite="${n}">${n}</span>`).join('')
  const defaultLink = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrSet('target', '_blank')
    tokens[idx].attrSet('rel', 'noopener noreferrer')
    return defaultLink(tokens, idx, options, env, self)
  }
  return md
}

const shared = createMarkdown()

export function renderMarkdown(src: string): string {
  return shared.render(src ?? '')
}

/** Strips markdown for one-line previews. */
export function plainText(src: string, max = 140): string {
  const t = (src ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' [公式] ')
    .replace(/\$[^$]*\$/g, ' [公式] ')
    .replace(/[#>*_`|-]+/g, ' ')
    .replace(/\[(\d+)\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}
