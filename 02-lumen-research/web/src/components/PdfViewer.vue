<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { LoaderCircle, Minus, MoveHorizontal, Plus, Sparkles } from '@lucide/vue'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { loadPdf, pdfjs } from '@/lib/pdf'
import { highlightPassage } from '@/lib/highlight'

export interface PdfTarget {
  page: number
  text?: string | null
  nonce?: number
}

const props = defineProps<{ url: string; target?: PdfTarget | null; compact?: boolean }>()
const emit = defineEmits<{
  loaded: [pages: number]
  page: [n: number]
  selection: [s: { text: string; page: number } | null]
  explain: [s: { text: string; page: number }]
}>()

const scroller = ref<HTMLDivElement | null>(null)
const doc = shallowRef<PDFDocumentProxy | null>(null)
const numPages = ref(0)
const base = ref({ w: 612, h: 792 })
const fit = ref(1)
const zoom = ref(1)
const loading = ref(true)
const error = ref<string | null>(null)
const current = ref(1)
const floating = ref<{ x: number; y: number; text: string; page: number } | null>(null)
const highlighted = ref<number | null>(null)

const scale = computed(() => fit.value * zoom.value)
const pageEls = new Map<number, HTMLElement>()
const rendered = new Map<number, number>() // page -> scale it was rendered at
const rendering = new Map<number, Promise<void>>()
let generation = 0
let io: IntersectionObserver | null = null
let ro: ResizeObserver | null = null
let pending: { page: number; text: string } | null = null

function setPageRef(n: number, el: unknown) {
  if (el instanceof HTMLElement) {
    pageEls.set(n, el)
    io?.observe(el)
  } else {
    pageEls.delete(n)
  }
}

async function open(url: string) {
  generation++
  loading.value = true
  error.value = null
  rendered.clear()
  rendering.clear()
  floating.value = null
  try {
    const d = await loadPdf(url)
    const first = await d.getPage(1)
    const vp = first.getViewport({ scale: 1 })
    base.value = { w: vp.width, h: vp.height }
    doc.value = d
    numPages.value = d.numPages
    computeFit()
    emit('loaded', d.numPages)
    await nextTick()
    observeAll()
    if (props.target) void goTo(props.target)
  } catch (e) {
    error.value = (e as Error).message || 'PDF 加载失败'
  } finally {
    loading.value = false
  }
}

function computeFit() {
  const el = scroller.value
  if (!el) return
  const avail = el.clientWidth - (props.compact ? 28 : 56)
  fit.value = Math.max(0.4, Math.min(2.2, avail / base.value.w))
}

function observeAll() {
  io?.disconnect()
  io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const n = Number((e.target as HTMLElement).dataset.page)
        if (e.isIntersecting) void renderPage(n)
        else unrender(n)
      }
    },
    { root: scroller.value, rootMargin: '900px 0px' },
  )
  pageEls.forEach((el) => io!.observe(el))
}

function unrender(n: number) {
  const el = pageEls.get(n)
  if (!el || !rendered.has(n)) return
  el.querySelector('.pdf-layers')?.replaceChildren()
  rendered.delete(n)
}

function renderPage(n: number): Promise<void> {
  const d = doc.value
  if (!d) return Promise.resolve()
  const s = scale.value
  if (rendered.get(n) === s) return Promise.resolve()
  const inflight = rendering.get(n)
  if (inflight) return inflight
  const gen = generation
  const task = (async () => {
    const page = await d.getPage(n)
    const viewport = page.getViewport({ scale: s })
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width * dpr)
    canvas.height = Math.floor(viewport.height * dpr)
    canvas.style.width = `${Math.floor(viewport.width)}px`
    canvas.style.height = `${Math.floor(viewport.height)}px`
    await page.render({ canvas, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise
    const layer = document.createElement('div')
    layer.className = 'textLayer'
    const text = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: layer, viewport })
    await text.render()
    if (gen !== generation || s !== scale.value) return
    const host = pageEls.get(n)?.querySelector('.pdf-layers')
    if (!host) return
    host.replaceChildren(canvas, layer)
    rendered.set(n, s)
    if (pending && pending.page === n) applyHighlight(n, pending.text)
  })()
    .catch((e) => console.warn('render page failed', n, e))
    .finally(() => rendering.delete(n))
  rendering.set(n, task)
  return task
}

function layerOf(n: number): HTMLElement | null {
  return pageEls.get(n)?.querySelector<HTMLElement>('.textLayer') ?? null
}

function applyHighlight(n: number, text: string): HTMLElement | null {
  const layer = layerOf(n)
  if (!layer) return null
  const span = highlightPassage(layer, text)
  if (span) {
    pending = null
    highlighted.value = n
    centerOn(span)
  }
  return span
}

function centerOn(el: HTMLElement, smooth = true) {
  const sc = scroller.value
  if (!sc) return
  const top = sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight * 0.32
  sc.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' })
}

function scrollToPage(n: number, smooth = false) {
  const el = pageEls.get(n)
  const sc = scroller.value
  if (!el || !sc) return
  sc.scrollTo({ top: el.offsetTop - 18, behavior: smooth ? 'smooth' : 'auto' })
}

async function goTo(t: PdfTarget) {
  if (!doc.value) return
  const n = Math.min(Math.max(1, t.page), numPages.value)
  pageEls.forEach((el) => el.querySelectorAll('.hl').forEach((s) => s.classList.remove('hl')))
  highlighted.value = null
  scrollToPage(n)
  if (!t.text) {
    pending = null
    return
  }
  pending = { page: n, text: t.text }
  await renderPage(n)
  if (applyHighlight(n, t.text)) return
  // A chunk can start at the bottom of a page and continue on the next one.
  if (n < numPages.value) {
    await renderPage(n + 1)
    if (applyHighlight(n + 1, t.text)) return
  }
  pending = null
}

function onScroll() {
  const sc = scroller.value
  if (!sc) return
  const probe = sc.scrollTop + sc.clientHeight * 0.35
  let best = 1
  pageEls.forEach((el, n) => {
    if (el.offsetTop <= probe) best = Math.max(best, n)
  })
  if (best !== current.value) {
    current.value = best
    emit('page', best)
  }
  floating.value = null
}

function readSelection() {
  const sel = window.getSelection()
  const sc = scroller.value
  if (!sel || sel.isCollapsed || !sc || !sel.anchorNode || !sc.contains(sel.anchorNode)) {
    if (floating.value) {
      floating.value = null
      emit('selection', null)
    }
    return
  }
  const text = sel.toString().replace(/\s+/g, ' ').trim()
  if (text.length < 4) return
  const pageEl = (sel.anchorNode.parentElement as HTMLElement | null)?.closest<HTMLElement>('[data-page]')
  const page = Number(pageEl?.dataset.page ?? current.value)
  const rect = sel.getRangeAt(0).getBoundingClientRect()
  const host = sc.getBoundingClientRect()
  floating.value = {
    x: Math.min(Math.max(rect.left + rect.width / 2 - host.left, 90), host.width - 90),
    y: Math.max(rect.top - host.top - 46, 8),
    text,
    page,
  }
  emit('selection', { text, page })
}

function explain() {
  if (!floating.value) return
  emit('explain', { text: floating.value.text, page: floating.value.page })
  floating.value = null
}

function setZoom(z: number) {
  zoom.value = Math.round(Math.min(3, Math.max(0.5, z)) * 100) / 100
}

let resizeTimer: number | undefined
let lastWidth = 0
onMounted(() => {
  ro = new ResizeObserver(() => {
    const w = scroller.value?.clientWidth ?? 0
    if (Math.abs(w - lastWidth) < 4) return
    lastWidth = w
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(computeFit, 120)
  })
  if (scroller.value) ro.observe(scroller.value)
  document.addEventListener('selectionchange', onSelectionChange)
  void open(props.url)
})

let selTimer: number | undefined
function onSelectionChange() {
  window.clearTimeout(selTimer)
  selTimer = window.setTimeout(readSelection, 180)
}

onBeforeUnmount(() => {
  io?.disconnect()
  ro?.disconnect()
  document.removeEventListener('selectionchange', onSelectionChange)
  generation++
})

watch(
  () => props.url,
  (u) => void open(u),
)
watch(
  () => (props.target ? `${props.target.page}|${props.target.nonce ?? ''}|${props.target.text ?? ''}` : ''),
  () => {
    if (props.target) void goTo(props.target)
  },
)
watch(scale, async () => {
  generation++
  const keep = current.value
  rendered.clear()
  rendering.clear()
  await nextTick()
  scrollToPage(keep)
  observeAll()
})

defineExpose({ scrollToPage, goTo })
</script>

<template>
  <div class="relative flex h-full min-h-0 flex-col" data-demo="pdf-viewer">
    <div class="flex items-center gap-2 border-b border-rule-2 bg-paper/80 px-3 py-1.5 backdrop-blur">
      <span class="font-mono text-[11px] text-ink-3" data-demo="pdf-page-indicator">
        p. <span class="text-ink">{{ current }}</span> / {{ numPages || '–' }}
      </span>
      <span v-if="highlighted" class="chip chip-vermilion !py-0 !text-[10.5px]">已定位引用 · p.{{ highlighted }}</span>
      <div class="ml-auto flex items-center gap-0.5">
        <button class="icon-btn" title="缩小" data-demo="pdf-zoom-out" @click="setZoom(zoom - 0.15)"><Minus :size="13" /></button>
        <span class="w-11 text-center font-mono text-[11px] text-ink-2">{{ Math.round(scale * 100) }}%</span>
        <button class="icon-btn" title="放大" data-demo="pdf-zoom-in" @click="setZoom(zoom + 0.15)"><Plus :size="13" /></button>
        <button class="icon-btn" title="适合宽度" @click="setZoom(1)"><MoveHorizontal :size="13" /></button>
      </div>
    </div>

    <div ref="scroller" class="pdf-scroller relative min-h-0 flex-1 overflow-auto" :class="compact ? 'px-3.5 py-4' : 'px-7 py-6'" @scroll.passive="onScroll">
      <div v-if="loading" class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-3">
        <LoaderCircle :size="20" class="animate-spin text-viridian" />
        <span class="text-[12px]">正在载入 PDF…</span>
      </div>
      <div v-else-if="error" class="flex h-full items-center justify-center text-[13px] text-vermilion">{{ error }}</div>
      <div v-else class="flex flex-col items-center gap-5">
        <div
          v-for="n in numPages"
          :key="n"
          :ref="(el) => setPageRef(n, el)"
          class="pdf-page"
          :class="highlighted === n ? 'ring-2 ring-vermilion/25' : ''"
          :data-page="n"
          :style="{
            width: `${Math.floor(base.w * scale)}px`,
            height: `${Math.floor(base.h * scale)}px`,
            '--total-scale-factor': scale,
            '--scale-round-x': '1px',
            '--scale-round-y': '1px',
          }"
        >
          <div class="pdf-layers absolute inset-0" />
          <span class="pointer-events-none absolute -left-7 top-1 font-mono text-[10px] text-ink-4" :class="compact ? 'hidden' : ''">{{ n }}</span>
        </div>
      </div>

      <Transition name="fade">
        <button
          v-if="floating"
          class="absolute z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-medium text-paper shadow-[var(--shadow-lift)] hover:bg-viridian"
          :style="{ left: `${floating.x}px`, top: `${floating.y + (scroller?.scrollTop ?? 0)}px` }"
          data-demo="pdf-explain-float"
          @mousedown.prevent
          @click="explain"
        >
          <Sparkles :size="13" />解释选中内容
        </button>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.icon-btn {
  display: inline-flex;
  height: 26px;
  width: 26px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  color: var(--color-ink-2);
  transition: background 0.15s;
}
.icon-btn:hover {
  background: var(--color-paper-3);
}
.pdf-scroller {
  background:
    linear-gradient(90deg, rgba(27, 26, 23, 0.035) 1px, transparent 1px) 0 0 / 24px 24px,
    var(--color-paper-2);
}
</style>
