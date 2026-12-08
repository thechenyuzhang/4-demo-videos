/**
 * Finds a passage (extracted server-side by PDFBox) inside a pdf.js text layer and
 * marks the spans it covers. Both sides are normalized to letters+digits so line
 * breaks, hyphenation, ligatures and spacing differences do not matter.
 */
function norm(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

export function highlightPassage(layer: HTMLElement, passage: string): HTMLElement | null {
  const spans = Array.from(layer.querySelectorAll<HTMLElement>('span:not(.markedContent)')).filter(
    (s) => s.childElementCount === 0,
  )
  layer.querySelectorAll('.hl').forEach((el) => el.classList.remove('hl'))
  if (!spans.length || !passage) return null

  let text = ''
  const owner: number[] = []
  spans.forEach((s, i) => {
    const n = norm(s.textContent ?? '')
    text += n
    for (let k = 0; k < n.length; k++) owner.push(i)
  })
  const target = norm(passage)
  if (target.length < 12) return null

  const findAnchor = (fromStart: boolean): number => {
    const len = Math.min(40, target.length)
    for (let offset = 0; offset + len <= target.length && offset < 400; offset += 20) {
      const piece = fromStart ? target.slice(offset, offset + len) : target.slice(target.length - offset - len, target.length - offset)
      const at = text.indexOf(piece)
      if (at >= 0) return fromStart ? at : at + len - 1
    }
    return -1
  }

  const start = findAnchor(true)
  if (start < 0) return null
  let end = findAnchor(false)
  if (end < start || end - start > target.length * 1.6) {
    end = Math.min(text.length - 1, start + target.length - 1)
  }
  const first = owner[start]
  const last = owner[Math.min(end, owner.length - 1)]
  for (let i = first; i <= last; i++) spans[i].classList.add('hl')
  return spans[first]
}
