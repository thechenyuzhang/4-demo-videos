import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '@/lib/api'
import type { Note } from '@/lib/types'
import { useToast } from './toast'

export const useNotes = defineStore('notes', () => {
  const notes = ref<Note[]>([])
  const loaded = ref(false)

  async function load(force = false) {
    if (loaded.value && !force) return
    try {
      notes.value = await api.notes()
      loaded.value = true
    } catch (e) {
      useToast().error('笔记加载失败', (e as Error).message)
    }
  }

  async function create(title: string, content: string, paperIds: string[] = []) {
    const note = await api.createNote({ title, content, paperIds })
    notes.value.unshift(note)
    return note
  }

  async function update(id: string, patch: Partial<{ title: string; content: string; pinned: boolean; paperIds: string[] }>) {
    const note = await api.updateNote(id, patch)
    const i = notes.value.findIndex((n) => n.id === id)
    if (i >= 0) notes.value[i] = note
    return note
  }

  async function remove(id: string) {
    await api.deleteNote(id)
    notes.value = notes.value.filter((n) => n.id !== id)
  }

  return { notes, loaded, load, create, update, remove }
})
