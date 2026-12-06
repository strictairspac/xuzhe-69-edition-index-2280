<script setup lang="ts">
import { computed } from 'vue'
import { useWorkspace } from '../store'
import { mergeStats, selectGroups } from '../core/manuscripts'
import MergeImportBar from './MergeImportBar.vue'
import ConflictCards from './ConflictCards.vue'
import ManuscriptList from './ManuscriptList.vue'

const app = useWorkspace()
const groups = computed(() => selectGroups(app.state, app.state.items))
const stats = computed(() => mergeStats(app.state, app.state.items))

const statCards = computed(() => [
  { label: '已入稿来稿', value: String(stats.value.manuscripts), hint: '按整份去重，重试不重复入稿', tone: 'neutral' as const },
  { label: '来稿改动', value: String(stats.value.changes), hint: '含改号正条的连带词头更新', tone: 'neutral' as const },
  { label: '可排字改动', value: String(stats.value.applied), hint: '无分歧订正已写入条目页面', tone: 'good' as const },
  { label: '分歧待选', value: String(stats.value.conflictGroups), hint: '两份目标改法保留等人选', tone: 'warn' as const },
  { label: '已选定分歧', value: String(stats.value.resolvedGroups), hint: '选定包内正条与词头一起生效', tone: 'good' as const },
])
</script>

<template>
  <div class="merge-center">
    <section class="merge-stats" aria-label="来稿合并进度" data-testid="merge-stats">
      <div v-for="card in statCards" :key="card.label" class="merge-stat" :data-tone="card.tone">
        <span class="merge-stat-value">{{ card.value }}</span>
        <span class="merge-stat-label">{{ card.label }}</span>
        <small>{{ card.hint }}</small>
      </div>
    </section>

    <MergeImportBar />

    <ConflictCards :groups="groups" />

    <ManuscriptList :manuscripts="app.state.manuscripts" />

    <section class="panel merge-flow-note">
      <h2>合并与排字口径</h2>
      <ol class="inline-list">
        <li>来稿以 <code>manuscriptId</code> 与内容指纹双重去重；同一份来稿再次上传或点“按原文件重试入稿”只记重试，不新增改动。</li>
        <li>页码等互不冲突的订正入稿即生效，条目页面显示“来稿已生效·可排字”，排字组可提前使用。</li>
        <li>同一字段出现不同改后值即为分歧；未选定前双方改法都保留，争议槽位与改号包整体不生效、回到底稿值。</li>
        <li>选定某一替代方案后，若包含正条编号变更，引擎会把所有引用旧编号的词头在同一提交中一并改写。</li>
        <li>选定结果持久化在浏览器存储中；之后再收到同一份来稿不会覆盖选定目标，人工改选仍可在上方操作。</li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.merge-center { display: grid; gap: 20px; }
.merge-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.merge-stat { display: grid; gap: 3px; padding: 16px 18px; border: 1px solid var(--line); background: var(--panel); border-top: 4px solid var(--line); min-width: 0; }
.merge-stat[data-tone=good] { border-top-color: var(--good); }
.merge-stat[data-tone=warn] { border-top-color: var(--warn); }
.merge-stat-value { font: 600 30px var(--code); line-height: 1.1; }
.merge-stat-label { font-weight: 600; font-size: 14px; }
.merge-stat small { color: var(--muted); font-size: 12px; line-height: 1.45; }
.merge-flow-note code { font-family: var(--code); font-size: 12px; background: var(--panel-strong); padding: 1px 5px; border-radius: 2px; }
@media (max-width: 1080px) { .merge-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 620px) { .merge-stats { grid-template-columns: 1fr 1fr; } .merge-stat-value { font-size: 24px; } }
</style>
