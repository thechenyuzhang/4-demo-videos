<script setup lang="ts">
import { onMounted } from 'vue'
import AppSidebar from './components/AppSidebar.vue'
import ToastHost from './components/ToastHost.vue'
import StatusBanner from './components/StatusBanner.vue'
import { useHealth } from './stores/health'
import { useLibrary } from './stores/library'

const health = useHealth()
const library = useLibrary()

onMounted(() => {
  health.start()
  void library.load()
})
</script>

<template>
  <div class="flex min-h-screen">
    <AppSidebar />
    <main class="relative min-w-0 flex-1">
      <StatusBanner />
      <RouterView v-slot="{ Component, route }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="route.name" />
        </Transition>
      </RouterView>
    </main>
    <ToastHost />
  </div>
</template>
