<script setup lang="ts">
import SectionHead from '../components/SectionHead.vue'
import MergeCenter from '../components/MergeCenter.vue'
import { meta } from '../core/workspace'
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[4]"
      hint="两位录入员的离线来稿在这里合并：按整份核对改动，无分歧页码订正提前供排字，北闸目标分歧保留双改法等人选，选定后改号正条与引用词头一起生效。">
      <RouterLink class="app-link" to="/records">回到{{ meta.modules[1] }}条目页面 →</RouterLink>
    </SectionHead>
    <MergeCenter />
  </main>
</template>
