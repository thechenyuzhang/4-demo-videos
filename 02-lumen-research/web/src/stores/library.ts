import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/lib/api'
import { streamSse } from '@/lib/sse'
import type { ImportJob, Paper } from '@/lib/types'
import { useToast } from './toast'

export const useLibrary = defineStore('library', () => {
  const papers = ref<Paper[]>([])
  const loaded = ref(false)
  const loading = ref(false)
  const jobs = ref<ImportJob[]>([])

  const byId = computed(() => new Map(papers.value.map((p) => [p.id, p])))
  const activeJobs = computed(() => jobs.value.filter((j) => j.status === 'running'))

  async function load(force = false) {
    if (loading.value || (loaded.value && !force)) return
    loading.value = true
    try {
      papers.value = await api.papers()
      loaded.value = true
    } catch (e) {
      useToast().error('文献库加载失败', (e as Error).message)
    } finally {
      loading.value = false
    }
  }

  function upsertJob(job: ImportJob) {
    const i = jobs.value.findIndex((j) => j.id === job.id)
    if (i >= 0) jobs.value[i] = job
    else jobs.value.unshift(job)
  }

  async function follow(job: ImportJob) {
    upsertJob(job)
    const toast = useToast()
    try {
      await streamSse(`/api/imports/${job.id}/events`, { job: (j: ImportJob) => upsertJob(j) }, { method: 'GET' })
    } catch (e) {
      toast.error('导入进度连接中断', (e as Error).message)
    }
    const final = jobs.value.find((j) => j.id === job.id)
    if (final?.status === 'done') {
      await load(true)
      toast.success('导入完成', final.title ?? undefined)
      window.setTimeout(() => {
        jobs.value = jobs.value.filter((j) => j.id !== job.id)
      }, 6000)
    } else if (final?.status === 'error') {
      toast.error('导入失败', final.error ?? undefined)
    }
  }

  async function importArxiv(ref: string) {
    const job = await api.importArxiv(ref)
    void follow(job)
    return job
  }

  async function upload(file: File) {
    const job = await api.uploadPdf(file)
    void follow(job)
    return job
  }

  async function remove(id: string) {
    await api.deletePaper(id)
    papers.value = papers.value.filter((p) => p.id !== id)
  }

  function dismissJob(id: string) {
    jobs.value = jobs.value.filter((j) => j.id !== id)
  }

  return { papers, loaded, loading, jobs, activeJobs, byId, load, importArxiv, upload, remove, dismissJob }
})
