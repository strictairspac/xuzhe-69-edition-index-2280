<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { meta } from '../core/workspace'
import { groupNames, matchingRecords } from '../core/records'
import { emptyRecord } from '../core/validation'
import { selectGroups, summarizeRecord } from '../core/manuscripts'
import type { Item } from '../core/types'
import { fields } from '../domain/records'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'
import RecordTable from '../components/RecordTable.vue'
import RecordEditor from '../components/RecordEditor.vue'

const app = useWorkspace()
const router = useRouter()
const query = ref('')
const group = ref('')
const readiness = ref('')
const edited = ref<Item>()
const editable = computed(() => app.state.role === 'operator')

const groups = computed(() => selectGroups(app.state, app.state.items))
const statusOf = (item: Item) => summarizeRecord(app.state, groups.value, item)

const visible = computed(() => matchingRecords(app.state.items, query.value, group.value).filter(item => {
  if (!readiness.value) return true
  const state = statusOf(item)
  if (readiness.value === 'ready') return state.ready
  if (readiness.value === 'conflict') return state.tone === 'warn' && Boolean(state.groupKey)
  if (readiness.value === 'merged') return app.state.proposals.some(p => p.recordId === item.id)
  return true
}))

const openConflicts = computed(() => groups.value.filter(group => !group.resolved).length)
const appliedCount = computed(() => app.state.proposals.filter(p => p.status === 'applied').length)

function showMerge(item: Item) {
  const state = statusOf(item)
  router.push({ path: '/merge', query: state.groupKey ? { group: state.groupKey } : {} })
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[1]" hint="筛选本批资料。每条记录的“来稿校刊”列标明改动是否已经能拿去排字。">
      <RouterLink class="app-button secondary merge-head-link" to="/merge" data-testid="open-merge">来稿合并</RouterLink>
      <AppButton v-if="editable" primary @click="edited = emptyRecord(fields)">新增记录</AppButton>
    </SectionHead>

    <section v-if="app.state.manuscripts.length" class="panel merge-banner" data-testid="records-merge-banner">
      <div class="merge-banner-text">
        <strong>来稿合并进行中</strong>
        <span>已入稿 {{ app.state.manuscripts.length }} 份 · {{ appliedCount }} 项改动已生效可排字
          <template v-if="openConflicts"> · <em>{{ openConflicts }} 处目标分歧等待选定</em></template>
        </span>
      </div>
      <RouterLink class="app-link" to="/merge">按整份来稿核对与选定 →</RouterLink>
    </section>

    <section class="panel">
      <div class="filters merge-filters">
        <label class="field"><span>搜索记录</span><input v-model="query" type="search" placeholder="名称、分组、备注或字段值" /></label>
        <label class="field"><span>分组</span><select v-model="group"><option value="">全部分组</option>
          <option v-for="name in groupNames(app.state.items)" :key="name">{{ name }}</option></select>
        </label>
        <label class="field"><span>来稿校刊</span>
          <select v-model="readiness" data-testid="readiness-filter">
            <option value="">全部状态</option>
            <option value="ready">可排字</option>
            <option value="conflict">目标分歧待选</option>
            <option value="merged">收到过来稿改动</option>
          </select>
        </label>
        <small>{{ visible.length }} / {{ app.state.items.length }} 条</small>
      </div>
      <RecordTable :items="visible" :fields="fields" :editable="editable" :merge-status="statusOf"
        @edit="edited = $event" @show-merge="showMerge" />
    </section>
    <RecordEditor v-if="edited && editable" :source="edited" :on-save="workspace.save" :on-remove="workspace.remove" @close="edited = undefined" />
  </main>
</template>

<style scoped>
.merge-head-link { display: inline-flex; align-items: center; }
.merge-banner { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; padding: 14px 20px; border-left: 5px solid var(--accent); }
.merge-banner-text { display: grid; gap: 2px; }
.merge-banner-text strong { font-size: 15px; }
.merge-banner-text span { font-size: 13.5px; color: var(--muted); }
.merge-banner-text em { color: var(--warn); font-style: normal; font-weight: 600; }
.merge-filters { grid-template-columns: 2fr minmax(130px, .8fr) minmax(160px, .9fr) auto; }
@media (max-width: 720px) { .merge-filters { grid-template-columns: 1fr 1fr; } }
</style>
