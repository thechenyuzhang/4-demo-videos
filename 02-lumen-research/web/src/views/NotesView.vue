<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bot, Check, Columns2, Eye, Link2, NotebookPen, PenLine, Pin, Plus, Save, Search, Trash } from '@lucide/vue'
import MarkdownView from '@/components/MarkdownView.vue'
import EmptyState from '@/components/EmptyState.vue'
import Modal from '@/components/Modal.vue'
import { useNotes } from '@/stores/notes'
import { useLibrary } from '@/stores/library'
import { useToast } from '@/stores/toast'
import type { Note } from '@/lib/types'
import { plainText } from '@/lib/markdown'
import { timeAgo } from '@/lib/format'

const notes = useNotes()
const library = useLibrary()
const toast = useToast()
const route = useRoute()
const router = useRouter()

const query = ref('')
const mode = ref<'edit' | 'split' | 'preview'>('preview')
const title = ref('')
const content = ref('')
const paperIds = ref<string[]>([])
const saving = ref(false)
const linkOpen = ref(false)
const confirmDelete = ref(false)

const currentId = computed(() => (route.params.id as string | undefined) ?? null)
const current = computed<Note | null>(() => notes.notes.find((n) => n.id === currentId.value) ?? null)
const dirty = computed(
  () =>
    !!current.value &&
    (title.value !== current.value.title ||
      content.value !== current.value.content ||
      paperIds.value.join() !== current.value.papers.map((p) => p.id).join()),
)

const listed = computed(() => {
  const q = query.value.trim().toLowerCase()
  return [...notes.notes]
    .filter((n) => !q || `${n.title} ${n.content}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
})

function load(n: Note | null) {
  title.value = n?.title ?? ''
  content.value = n?.content ?? ''
  paperIds.value = n?.papers.map((p) => p.id) ?? []
}

watch(current, (n, old) => {
  if (n?.id !== old?.id) {
    load(n)
    mode.value = 'preview'
  }
})

onMounted(async () => {
  await notes.load(true)
  if (!currentId.value && listed.value.length) void router.replace(`/notes/${listed.value[0].id}`)
  else load(current.value)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function onKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault()
    void save()
  }
}

async function create() {
  const n = await notes.create('未命名笔记', '## 研究问题\n\n\n## 关键发现\n\n- \n\n## 待办\n\n- [ ] ', [])
  await router.push(`/notes/${n.id}`)
  load(n)
  mode.value = 'split'
}

async function save() {
  if (!current.value || saving.value) return
  saving.value = true
  try {
    await notes.update(current.value.id, { title: title.value.trim() || '未命名笔记', content: content.value, paperIds: paperIds.value })
    toast.success('笔记已保存')
  } catch (e) {
    toast.error('保存失败', (e as Error).message)
  } finally {
    saving.value = false
  }
}

async function togglePin() {
  if (!current.value) return
  await notes.update(current.value.id, { pinned: !current.value.pinned })
}

async function remove() {
  if (!current.value) return
  const id = current.value.id
  await notes.remove(id)
  confirmDelete.value = false
  toast.success('笔记已删除')
  const next = listed.value[0]
  void router.replace(next ? `/notes/${next.id}` : '/notes')
}

function toggleLink(id: string) {
  paperIds.value = paperIds.value.includes(id) ? paperIds.value.filter((x) => x !== id) : [...paperIds.value, id]
}

const linkedPapers = computed(() => paperIds.value.map((id) => library.byId.get(id)).filter((p) => !!p))
</script>

<template>
  <div class="flex h-[calc(100vh-var(--banner-h,0px))] min-h-0">
    <!-- list -->
    <aside class="flex w-[320px] shrink-0 flex-col border-r border-rule bg-paper-2/30">
      <div class="px-5 pb-3 pt-7">
        <div class="flex items-center justify-between">
          <div>
            <div class="label-caps">Notebook · 研究笔记</div>
            <div class="mt-1 font-display text-[22px] font-[540]">{{ notes.notes.length }} 篇笔记</div>
          </div>
          <button class="btn btn-primary !px-2.5 !py-1.5 text-[12.5px]" data-demo="note-new" @click="create"><Plus :size="14" />新建</button>
        </div>
        <label class="relative mt-4 flex items-center">
          <Search :size="13" class="pointer-events-none absolute left-2.5 text-ink-4" />
          <input v-model="query" class="field !py-1.5 !pl-8 !text-[12.5px]" placeholder="搜索笔记…" />
        </label>
      </div>
      <TransitionGroup name="list" tag="ul" class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <li v-for="n in listed" :key="n.id">
          <RouterLink
            :to="`/notes/${n.id}`"
            class="block rounded-xl border px-3.5 py-3 transition-colors"
            :class="n.id === currentId ? 'border-rule bg-card shadow-[0_1px_0_rgba(27,26,23,0.04)]' : 'border-transparent hover:bg-card/60'"
            data-demo="note-item"
            :data-note-id="n.id"
          >
            <div class="flex items-center gap-1.5">
              <Pin v-if="n.pinned" :size="12" class="shrink-0 text-vermilion" />
              <span class="truncate font-display text-[15.5px] font-[540] text-ink">{{ n.title }}</span>
            </div>
            <p class="mt-1 line-clamp-2 text-[12px] leading-relaxed text-ink-3">{{ plainText(n.content, 90) }}</p>
            <div class="mt-2 flex items-center gap-1.5">
              <span v-if="n.origin === 'agent'" class="chip chip-vermilion !py-0 !text-[10px]"><Bot :size="10" />助理</span>
              <span v-for="p in n.papers.slice(0, 2)" :key="p.id" class="chip !py-0 !text-[10px]">{{ p.shortName ?? p.title }}</span>
              <span class="ml-auto font-mono text-[10px] text-ink-4">{{ timeAgo(n.updatedAt) }}</span>
            </div>
          </RouterLink>
        </li>
      </TransitionGroup>
    </aside>

    <!-- editor -->
    <section v-if="current" class="flex min-w-0 flex-1 flex-col">
      <div class="flex items-center gap-2 border-b border-rule px-8 py-3">
        <span class="font-mono text-[11px] text-ink-4">更新于 {{ timeAgo(current.updatedAt) }}</span>
        <span v-if="current.origin === 'agent'" class="chip chip-vermilion !text-[10.5px]"><Bot :size="11" />由研究助理写入</span>
        <RouterLink v-if="current.conversationId" :to="`/agent/${current.conversationId}`" class="text-[11.5px] text-ink-3 underline decoration-rule underline-offset-2 hover:text-viridian">查看来源对话</RouterLink>
        <span v-if="dirty" class="flex items-center gap-1 text-[11.5px] text-ochre"><span class="h-1.5 w-1.5 rounded-full bg-ochre" />未保存</span>
        <div class="ml-auto flex items-center gap-1">
          <div class="mr-2 flex rounded-full border border-rule bg-paper-2/70 p-0.5">
            <button class="mode-btn" :class="mode === 'edit' ? 'on' : ''" title="编辑" data-demo="note-mode-edit" @click="mode = 'edit'"><PenLine :size="13" /></button>
            <button class="mode-btn" :class="mode === 'split' ? 'on' : ''" title="分栏" data-demo="note-mode-split" @click="mode = 'split'"><Columns2 :size="13" /></button>
            <button class="mode-btn" :class="mode === 'preview' ? 'on' : ''" title="预览" data-demo="note-preview-toggle" @click="mode = 'preview'"><Eye :size="13" /></button>
          </div>
          <button class="btn btn-quiet !px-2 !py-1.5" :class="current.pinned ? '!text-vermilion' : ''" title="置顶" data-demo="note-pin" @click="togglePin"><Pin :size="14" /></button>
          <button class="btn btn-quiet !px-2 !py-1.5" title="关联论文" data-demo="note-link" @click="linkOpen = true"><Link2 :size="14" /></button>
          <button class="btn btn-quiet !px-2 !py-1.5 hover:!text-vermilion" title="删除" data-demo="note-delete" @click="confirmDelete = true"><Trash :size="14" /></button>
          <button class="btn btn-primary ml-1 !py-1.5" :disabled="!dirty || saving" data-demo="note-save" @click="save"><Save :size="14" />保存</button>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <div class="mx-auto px-10 pb-16 pt-8" :class="mode === 'split' ? 'max-w-[1240px]' : 'max-w-[820px]'">
          <input
            v-model="title"
            class="w-full bg-transparent font-display text-[36px] font-[520] leading-tight tracking-[-0.01em] text-ink outline-none placeholder:text-ink-4"
            placeholder="笔记标题"
            data-demo="note-title"
          />
          <div class="mt-3 flex flex-wrap items-center gap-1.5">
            <RouterLink
              v-for="p in linkedPapers"
              :key="p!.id"
              :to="`/reader/${p!.id}`"
              class="chip chip-viridian hover:opacity-80"
              data-demo="note-paper-link"
            >
              {{ p!.shortName ?? p!.title }}
            </RouterLink>
            <button class="chip !border-dashed hover:text-ink" @click="linkOpen = true"><Plus :size="11" />关联论文</button>
          </div>
          <div class="mt-6 border-t border-rule pt-6" :class="mode === 'split' ? 'grid grid-cols-2 gap-8' : ''">
            <textarea
              v-if="mode !== 'preview'"
              v-model="content"
              class="min-h-[60vh] w-full resize-none rounded-xl border border-rule-2 bg-card/70 p-5 font-mono text-[13px] leading-[1.75] text-ink-2 outline-none focus:border-viridian-3/50"
              spellcheck="false"
              placeholder="用 Markdown 记录，支持 $\LaTeX$ 公式…"
              data-demo="note-editor"
            />
            <MarkdownView v-if="mode !== 'edit'" :source="content || '*（空白笔记）*'" class="min-w-0" data-demo="note-preview" />
          </div>
        </div>
      </div>
    </section>

    <div v-else class="flex flex-1 items-center justify-center">
      <EmptyState :icon="NotebookPen" title="选择或新建一篇笔记" body="笔记支持 Markdown 与 KaTeX 公式，可关联论文；研究助理也会把结论写到这里。">
        <button class="btn btn-primary" @click="create"><Plus :size="14" />新建笔记</button>
      </EmptyState>
    </div>

    <Modal :open="linkOpen" kicker="Link · 关联论文" title="这篇笔记与哪些论文有关？" width="560px" @close="linkOpen = false">
      <ul class="space-y-1">
        <li v-for="p in library.papers" :key="p.id">
          <button class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-paper-2" :class="paperIds.includes(p.id) ? 'bg-viridian-soft/60' : ''" @click="toggleLink(p.id)">
            <span class="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border" :class="paperIds.includes(p.id) ? 'border-viridian bg-viridian text-paper' : 'border-rule bg-card'">
              <Check v-if="paperIds.includes(p.id)" :size="12" :stroke-width="3" />
            </span>
            <span class="text-[13px] font-semibold">{{ p.shortName }}</span>
            <span class="truncate font-display text-[13px] text-ink-3">{{ p.title }}</span>
          </button>
        </li>
      </ul>
      <div class="mt-5 flex justify-end gap-2">
        <button class="btn btn-primary" @click="(linkOpen = false), save()">完成并保存</button>
      </div>
    </Modal>

    <Modal :open="confirmDelete" kicker="Delete · 删除笔记" title="确认删除这篇笔记？" width="480px" @close="confirmDelete = false">
      <p class="text-[14px] text-ink-2">《{{ current?.title }}》将被永久删除，无法恢复。</p>
      <div class="mt-6 flex justify-end gap-2">
        <button class="btn btn-ghost" @click="confirmDelete = false">取消</button>
        <button class="btn !bg-vermilion !text-paper hover:!bg-vermilion-2" data-demo="note-confirm-delete" @click="remove"><Trash :size="14" />删除</button>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 26px;
  border-radius: 999px;
  color: var(--color-ink-3);
  transition: all 0.15s;
}
.mode-btn.on {
  background: var(--color-card);
  color: var(--color-ink);
  box-shadow: 0 1px 2px rgba(27, 26, 23, 0.08);
}
</style>
