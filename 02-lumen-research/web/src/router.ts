import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('./views/HomeView.vue'), meta: { title: '首页' } },
    { path: '/library', name: 'library', component: () => import('./views/LibraryView.vue'), meta: { title: '文献库' } },
    { path: '/agent/:id?', name: 'agent', component: () => import('./views/AgentView.vue'), meta: { title: '研究助理' } },
    { path: '/reader/:id?', name: 'reader', component: () => import('./views/ReaderView.vue'), meta: { title: '论文阅读器' } },
    { path: '/review', name: 'review', component: () => import('./views/ReviewView.vue'), meta: { title: '综述生成' } },
    { path: '/graph', name: 'graph', component: () => import('./views/GraphView.vue'), meta: { title: '知识图谱' } },
    { path: '/notes/:id?', name: 'notes', component: () => import('./views/NotesView.vue'), meta: { title: '研究笔记' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.afterEach((to) => {
  const title = to.meta.title as string | undefined
  document.title = title ? `${title} · 求索 Lumen` : '求索 Lumen · AI 科研助手'
})
