<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force'
import type { Simulation, SimulationLinkDatum, SimulationNodeDatum } from 'd3-force'
import { select } from 'd3-selection'
import type { Selection } from 'd3-selection'
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom'
import type { ZoomBehavior } from 'd3-zoom'
import { drag as d3drag } from 'd3-drag'
import 'd3-transition'
import type { GraphEdge, GraphNode } from '@/lib/types'

type N = GraphNode & SimulationNodeDatum
type L = SimulationLinkDatum<N> & { type: GraphEdge['type']; weight: number }

const props = defineProps<{ nodes: GraphNode[]; edges: GraphEdge[]; showConcepts: boolean; showSimilar: boolean; selectedId: string | null }>()
const emit = defineEmits<{ select: [node: GraphNode | null] }>()

const host = ref<HTMLDivElement | null>(null)
const svgEl = ref<SVGSVGElement | null>(null)
let sim: Simulation<N, L> | null = null
let zoomer: ZoomBehavior<SVGSVGElement, unknown> | null = null
let root: Selection<SVGGElement, unknown, null, undefined> | null = null
let nodeSel: Selection<SVGGElement, N, SVGGElement, unknown> | null = null
let linkSel: Selection<SVGLineElement, L, SVGGElement, unknown> | null = null
let data: { nodes: N[]; links: L[] } = { nodes: [], links: [] }
const neighbors = new Map<string, Set<string>>()
let hoverId: string | null = null

const PAPER_COLORS = ['#0F5C4D', '#2F7A69', '#1F4E5F', '#5B6B2E', '#7A4A1F', '#3E5C76', '#6B3F5A', '#0A4439']

function radius(n: N) {
  return n.type === 'paper' ? n.size + 6 : Math.max(4, n.size * 0.9)
}

function idOf(x: string | number | N | undefined): string {
  return typeof x === 'object' && x ? x.id : String(x)
}

function build() {
  const svg = svgEl.value
  const box = host.value
  if (!svg || !box) return
  sim?.stop()
  const width = box.clientWidth
  const height = box.clientHeight

  const visible = props.nodes.filter((n) => props.showConcepts || n.type === 'paper')
  const ids = new Set(visible.map((n) => n.id))
  const prev = new Map(data.nodes.map((n) => [n.id, n]))
  const nodes: N[] = visible.map((n) => {
    const old = prev.get(n.id)
    return { ...n, x: old?.x, y: old?.y, vx: 0, vy: 0 }
  })
  const links: L[] = props.edges
    .filter((e) => ids.has(e.source) && ids.has(e.target) && (props.showSimilar || e.type !== 'similar'))
    .map((e) => ({ source: e.source, target: e.target, type: e.type, weight: e.weight }))
  data = { nodes, links }

  neighbors.clear()
  for (const l of links) {
    const a = idOf(l.source)
    const b = idOf(l.target)
    if (!neighbors.has(a)) neighbors.set(a, new Set())
    if (!neighbors.has(b)) neighbors.set(b, new Set())
    neighbors.get(a)!.add(b)
    neighbors.get(b)!.add(a)
  }
  const paperIndex = new Map(nodes.filter((n) => n.type === 'paper').map((n, i) => [n.id, i]))
  const colorOf = (n: N) => {
    if (n.type === 'paper') return PAPER_COLORS[(paperIndex.get(n.id) ?? 0) % PAPER_COLORS.length]
    return '#C2410C'
  }

  const s = select(svg)
  s.selectAll('*').remove()
  s.attr('viewBox', `0 0 ${width} ${height}`)

  const defs = s.append('defs')
  const grad = defs.append('radialGradient').attr('id', 'paperGlow')
  grad.append('stop').attr('offset', '0%').attr('stop-color', '#0F5C4D').attr('stop-opacity', 0.18)
  grad.append('stop').attr('offset', '100%').attr('stop-color', '#0F5C4D').attr('stop-opacity', 0)

  root = s.append('g')
  const linkLayer = root.append('g').attr('class', 'links')
  const nodeLayer = root.append('g').attr('class', 'nodes')

  linkSel = linkLayer
    .selectAll<SVGLineElement, L>('line')
    .data(links)
    .join('line')
    .attr('stroke', (l) => (l.type === 'similar' ? '#0F5C4D' : '#B9A98C'))
    .attr('stroke-opacity', (l) => (l.type === 'similar' ? 0.25 + l.weight * 0.5 : 0.55))
    .attr('stroke-width', (l) => (l.type === 'similar' ? 1 + l.weight * 2.2 : 0.9))
    .attr('stroke-dasharray', (l) => (l.type === 'similar' ? '5 4' : null))

  nodeSel = nodeLayer
    .selectAll<SVGGElement, N>('g')
    .data(nodes, (d) => d.id)
    .join('g')
    .attr('class', 'gnode')
    .attr('data-demo', 'graph-node')
    .attr('data-node-id', (d) => d.id)
    .attr('data-node-type', (d) => d.type)
    .style('cursor', 'pointer')

  nodeSel
    .filter((d) => d.type === 'paper')
    .append('circle')
    .attr('r', (d) => radius(d) * 2.1)
    .attr('fill', 'url(#paperGlow)')
    .attr('class', 'glow')

  nodeSel
    .append('circle')
    .attr('class', 'dot')
    .attr('r', radius)
    .attr('fill', (d) => (d.type === 'paper' ? colorOf(d) : '#FBF8F1'))
    .attr('stroke', (d) => (d.type === 'paper' ? '#FBF8F1' : colorOf(d)))
    .attr('stroke-width', (d) => (d.type === 'paper' ? 2.5 : 1.4))

  nodeSel
    .filter((d) => d.type === 'paper')
    .append('text')
    .attr('class', 'initial')
    .attr('text-anchor', 'middle')
    .attr('dy', '0.36em')
    .attr('fill', '#F5F0E6')
    .style('font-family', 'var(--font-display)')
    .style('font-style', 'italic')
    .style('font-size', (d) => `${Math.round(radius(d) * 0.78)}px`)
    .style('pointer-events', 'none')
    .text((d) => d.label.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || d.label.slice(0, 1))

  nodeSel
    .append('text')
    .attr('class', 'label')
    .attr('text-anchor', 'middle')
    .attr('dy', (d) => radius(d) + (d.type === 'paper' ? 16 : 12))
    .style('font-family', (d) => (d.type === 'paper' ? 'var(--font-display)' : 'var(--font-sans)'))
    .style('font-size', (d) => (d.type === 'paper' ? '14px' : '10.5px'))
    .style('font-weight', (d) => (d.type === 'paper' ? '600' : '500'))
    .attr('fill', (d) => (d.type === 'paper' ? '#1B1A17' : '#7B7468'))
    .style('paint-order', 'stroke')
    .attr('stroke', '#F5F0E6')
    .attr('stroke-width', 4)
    .attr('stroke-linejoin', 'round')
    .style('pointer-events', 'none')
    .text((d) => d.label)

  nodeSel
    .filter((d) => d.type === 'paper')
    .append('text')
    .attr('class', 'sub')
    .attr('text-anchor', 'middle')
    .attr('dy', (d) => radius(d) + 29)
    .style('font-family', 'var(--font-mono)')
    .style('font-size', '9.5px')
    .attr('fill', '#A59D8F')
    .style('paint-order', 'stroke')
    .attr('stroke', '#F5F0E6')
    .attr('stroke-width', 3)
    .style('pointer-events', 'none')
    .text((d) => d.sub)

  nodeSel
    .on('mouseenter', (_, d) => {
      hoverId = d.id
      paint()
    })
    .on('mouseleave', () => {
      hoverId = null
      paint()
    })
    .on('click', (ev: MouseEvent, d) => {
      ev.stopPropagation()
      emit('select', props.nodes.find((n) => n.id === d.id) ?? null)
    })

  s.on('click', () => emit('select', null))

  sim = forceSimulation<N, L>(nodes)
    .force(
      'link',
      forceLink<N, L>(links)
        .id((d) => d.id)
        .distance((l) => (l.type === 'similar' ? 230 - l.weight * 60 : 78))
        .strength((l) => (l.type === 'similar' ? 0.08 + l.weight * 0.1 : 0.7)),
    )
    .force('charge', forceManyBody<N>().strength((d) => (d.type === 'paper' ? -620 : -110)))
    .force('collide', forceCollide<N>().radius((d) => radius(d) + (d.type === 'paper' ? 30 : 10 + Math.min(d.label.length, 8) * 2.2)))
    .force('center', forceCenter(width / 2, height / 2))
    .force('x', forceX<N>(width / 2).strength(0.045))
    .force('y', forceY<N>(height / 2).strength(0.06))
    .stop()

  // Deterministic layout: d3-force uses a fixed-seed LCG, so pre-settling gives the same picture every time.
  const fresh = nodes.some((n) => n.x == null)
  for (let i = 0; i < (fresh ? 320 : 120); i++) sim.tick()
  sim.alpha(0.02).alphaDecay(0.05).on('tick', position).restart()

  nodeSel.call(
    d3drag<SVGGElement, N>()
      .on('start', (ev, d) => {
        if (!ev.active) sim?.alphaTarget(0.18).restart()
        d.fx = d.x
        d.fy = d.y
      })
      .on('drag', (ev, d) => {
        d.fx = ev.x
        d.fy = ev.y
      })
      .on('end', (ev, d) => {
        if (!ev.active) sim?.alphaTarget(0)
        d.fx = null
        d.fy = null
      }),
  )

  zoomer = d3zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.35, 3.2])
    .on('zoom', (ev) => root?.attr('transform', ev.transform.toString()))
  s.call(zoomer).on('dblclick.zoom', null)

  position()
  paint()
  if (fresh) fitView(false)

  // Calm entrance: nodes ink in one after another.
  nodeSel.style('opacity', 0).each(function (_, i) {
    const el = this as SVGGElement
    el.style.transition = 'opacity .6s ease'
    el.style.transitionDelay = `${Math.min(i * 18, 700)}ms`
    requestAnimationFrame(() => (el.style.opacity = '1'))
  })
  linkSel.style('opacity', 0).each(function () {
    const el = this as SVGLineElement
    el.style.transition = 'opacity .8s ease .3s'
    requestAnimationFrame(() => (el.style.opacity = '1'))
  })
}

function position() {
  linkSel
    ?.attr('x1', (l) => (l.source as N).x ?? 0)
    .attr('y1', (l) => (l.source as N).y ?? 0)
    .attr('x2', (l) => (l.target as N).x ?? 0)
    .attr('y2', (l) => (l.target as N).y ?? 0)
  nodeSel?.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`)
}

function paint() {
  const focus = hoverId ?? props.selectedId
  const near = focus ? neighbors.get(focus) ?? new Set<string>() : null
  nodeSel
    ?.classed('dim', (d) => !!near && d.id !== focus && !near.has(d.id))
    .classed('focus', (d) => d.id === props.selectedId)
  linkSel?.classed('dim', (l) => !!focus && idOf(l.source) !== focus && idOf(l.target) !== focus)
  linkSel?.classed('lit', (l) => !!focus && (idOf(l.source) === focus || idOf(l.target) === focus))
}

function fitView(smooth = true) {
  const svg = svgEl.value
  const box = host.value
  if (!svg || !box || !zoomer || !data.nodes.length) return
  const xs = data.nodes.map((n) => n.x ?? 0)
  const ys = data.nodes.map((n) => n.y ?? 0)
  const pad = 70
  const minX = Math.min(...xs) - pad
  const maxX = Math.max(...xs) + pad
  const minY = Math.min(...ys) - pad
  const maxY = Math.max(...ys) + pad + 20
  const w = box.clientWidth
  const h = box.clientHeight
  const k = Math.min(1.6, Math.min(w / (maxX - minX), h / (maxY - minY)))
  const t = zoomIdentity.translate(w / 2 - (k * (minX + maxX)) / 2, h / 2 - (k * (minY + maxY)) / 2).scale(k)
  const s = select(svg)
  if (smooth) s.transition().duration(600).call(zoomer.transform, t)
  else s.call(zoomer.transform, t)
}

function zoomBy(f: number) {
  if (svgEl.value && zoomer) select(svgEl.value).transition().duration(300).call(zoomer.scaleBy, f)
}

function focusNode(id: string, rightInset = 0) {
  const n = data.nodes.find((x) => x.id === id)
  const box = host.value
  if (!n || !box || !svgEl.value || !zoomer) return
  const k = 1.5
  const t = zoomIdentity.translate((box.clientWidth - rightInset) / 2 - k * (n.x ?? 0), box.clientHeight / 2 - k * (n.y ?? 0)).scale(k)
  select(svgEl.value).transition().duration(700).call(zoomer.transform, t)
}

let ro: ResizeObserver | null = null
let lastSize = ''
onMounted(() => {
  build()
  ro = new ResizeObserver(() => {
    const b = host.value
    if (!b) return
    const size = `${b.clientWidth}x${b.clientHeight}`
    if (size === lastSize) return
    const first = !lastSize
    lastSize = size
    if (!first) {
      select(svgEl.value!).attr('viewBox', `0 0 ${b.clientWidth} ${b.clientHeight}`)
      fitView(false)
    }
  })
  if (host.value) ro.observe(host.value)
})
onBeforeUnmount(() => {
  sim?.stop()
  ro?.disconnect()
})

watch(
  () => [props.nodes, props.edges, props.showConcepts, props.showSimilar],
  () => {
    build()
    fitView()
  },
)
watch(
  () => props.selectedId,
  () => paint(),
)

defineExpose({ fitView, zoomBy, focusNode })
</script>

<template>
  <div ref="host" class="graph-host relative h-full w-full overflow-hidden" data-demo="graph-canvas">
    <svg ref="svgEl" class="h-full w-full select-none" />
  </div>
</template>

<style scoped>
.graph-host {
  background:
    radial-gradient(circle at 1px 1px, rgba(27, 26, 23, 0.09) 1px, transparent 0) 0 0 / 22px 22px,
    radial-gradient(900px 500px at 50% 45%, rgba(251, 248, 241, 0.9), transparent 70%);
}
:deep(.gnode) {
  transition: opacity 0.25s ease;
}
:deep(.gnode.dim) {
  opacity: 0.16 !important;
}
:deep(.gnode .dot) {
  transition: r 0.2s ease, stroke-width 0.2s ease;
}
:deep(.gnode:hover .dot),
:deep(.gnode.focus .dot) {
  stroke-width: 4;
}
:deep(.gnode.focus .dot) {
  filter: drop-shadow(0 6px 12px rgba(15, 92, 77, 0.35));
}
:deep(.links line) {
  transition: opacity 0.25s ease, stroke-opacity 0.25s ease;
}
:deep(.links line.dim) {
  opacity: 0.08 !important;
}
:deep(.links line.lit) {
  stroke-opacity: 0.95 !important;
}
</style>
