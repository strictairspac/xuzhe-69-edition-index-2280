<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useWorkspace, workspace } from '../store'
import { rowTime } from '../core/workspace'
import type { ConflictGroupView } from '../core/manuscripts'

defineProps<{ groups: ConflictGroupView[] }>()
const route = useRoute()
const store = useWorkspace()

const choice = ref<Record<string, string>>({})
const error = ref('')
const highlighted = ref('')

function selectedId(group: ConflictGroupView): string {
  return choice.value[group.key] ?? group.decision?.proposalId ?? group.alternatives[0]?.representativeId ?? ''
}

function choose(group: ConflictGroupView, proposalId: string) {
  choice.value[group.key] = proposalId
  error.value = ''
}

function confirm(group: ConflictGroupView) {
  error.value = workspace.resolveConflict(group.key, selectedId(group))
}

function chosenAlternative(group: ConflictGroupView) {
  const id = group.decision?.proposalId
  return group.alternatives.find(alt => alt.representativeId === id)
}

function scrollToGroup(key: string) {
  const element = document.querySelector<HTMLElement>(`[data-group-key="${CSS.escape(key)}"]`)
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    highlighted.value = key
    window.setTimeout(() => { if (highlighted.value === key) highlighted.value = '' }, 2600)
  }
}

onMounted(() => {
  const target = route.query.group
  if (typeof target === 'string' && target) scrollToGroup(target)
})
watch(() => route.query.group, value => {
  if (typeof value === 'string' && value) scrollToGroup(value)
})
</script>

<template>
  <section class="panel conflict-panel" aria-labelledby="conflict-heading">
    <div class="merge-section-title">
      <div>
        <h2 id="conflict-heading">目标分歧 · 双改法等人选</h2>
        <p>两份来稿对同一目标编号填了不同值时，两份改法都保留在这里；选定后，改编号的正条与引用它的词头在同一次提交中一起生效。</p>
      </div>
      <StatusPill :tone="groups.some(g => !g.resolved) ? 'warn' : 'good'">
        {{ groups.filter(g => !g.resolved).length }} 处待选 · {{ groups.filter(g => g.resolved).length }} 处已选
      </StatusPill>
    </div>

    <div v-if="!groups.length" class="empty">
      暂未发现目标分歧。导入两份来稿后，北闸的不同目标编号会出现在这里。
    </div>

    <article v-for="group in groups" :key="group.key" class="conflict-card"
      :class="{ resolved: group.resolved, highlight: highlighted === group.key }"
      :data-group-key="group.key" data-testid="conflict-card">
      <header class="conflict-head">
        <div>
          <h3>{{ group.recordName }} <code class="record-code">{{ group.recordKey || group.recordId }}</code></h3>
          <p>{{ group.fieldLabel }}槽位 · 底稿值 <code>{{ group.baseValue === '' ? '（空）' : group.baseValue }}</code> · 当前条目值
            <code>{{ group.currentValue === '' ? '（空）' : group.currentValue }}</code>
          </p>
        </div>
        <StatusPill :tone="group.resolved ? 'good' : 'warn'">
          {{ group.resolved ? '已选定' : '待人工选定' }}
        </StatusPill>
      </header>

      <div class="alt-grid" role="radiogroup" :aria-label="group.recordName + '的目标改法'">
        <label v-for="alt in group.alternatives" :key="alt.representativeId" class="alt-card"
          :class="{ active: selectedId(group) === alt.representativeId, won: group.decision?.proposalId === alt.representativeId }">
          <input type="radio" :name="`conflict-${group.key}`" :value="alt.representativeId"
            :checked="selectedId(group) === alt.representativeId"
            :disabled="store.state.role === 'reader'"
            :data-testid="`alt-${alt.representativeId}`"
            @change="choose(group, alt.representativeId)" />
          <span class="alt-body">
            <span class="alt-meta">
              <StatusPill tone="neutral">{{ alt.authors.join('、') || alt.manuscriptIds.join('、') }}</StatusPill>
              <small>来稿 {{ alt.manuscriptIds.join('、') }}</small>
            </span>
            <span class="alt-value" :data-testid="`alt-value-${group.key}`">{{ alt.label }}</span>
            <span v-if="alt.compound.length" class="alt-compound">
              <strong>同包连带生效：</strong>
              <ul><li v-for="line in alt.compound" :key="line">{{ line }}</li></ul>
            </span>
            <span v-else class="alt-compound plain">仅本槽位改动，无编号连带。</span>
            <span v-if="group.decision?.proposalId === alt.representativeId && group.decision" class="chosen-at">
              选定时间 {{ rowTime(group.decision.at) }}
            </span>
          </span>
        </label>
      </div>

      <div class="conflict-actions actions action-row">
        <AppButton primary :disabled="store.state.role === 'reader'"
          :data-testid="`resolve-${group.key}`" @click="confirm(group)">
          {{ group.resolved ? '按当前选择重新生效' : '选定此改法并一起生效' }}
        </AppButton>
        <span v-if="group.resolved && chosenAlternative(group)" class="resolved-note">
          当前采用：{{ chosenAlternative(group)?.label }}（{{ chosenAlternative(group)?.authors.join('、') }}）
        </span>
        <span v-if="store.state.role === 'reader'" class="muted">访客只读，不能选定。</span>
      </div>
      <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    </article>
  </section>
</template>

<style scoped>
.merge-section-title { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; }
.merge-section-title h2 { margin-bottom: 6px; }
.merge-section-title p { margin-bottom: 0; max-width: 72ch; }
.conflict-card { border: 1px solid var(--line); background: var(--bg); padding: 18px; margin-top: 16px; transition: box-shadow .2s ease, border-color .2s ease; }
.conflict-card.resolved { border-color: color-mix(in oklch, var(--good), var(--line) 45%); }
.conflict-card.highlight { box-shadow: 0 0 0 3px color-mix(in oklch, var(--accent), transparent 55%); border-color: var(--accent); }
.conflict-head { display: flex; justify-content: space-between; gap: 14px; align-items: flex-start; }
.conflict-head h3 { font-size: 17px; margin-bottom: 4px; }
.record-code { font-family: var(--code); font-size: 12px; background: var(--panel-strong); padding: 2px 6px; border-radius: 2px; }
.conflict-head p { font-size: 13px; margin: 0; }
.conflict-head code { font-family: var(--code); font-size: 12px; }
.alt-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-top: 14px; }
.alt-card { display: grid; grid-template-columns: auto 1fr; gap: 10px; border: 1px solid var(--line); background: var(--panel); padding: 13px 14px; cursor: pointer; align-items: start; }
.alt-card.active { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.alt-card.won { border-color: color-mix(in oklch, var(--good), var(--line) 40%); }
.alt-card input { margin-top: 4px; accent-color: var(--accent); }
.alt-body { display: grid; gap: 7px; min-width: 0; }
.alt-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.alt-value { font-family: var(--code); font-size: 22px; font-weight: 600; color: var(--accent); overflow-wrap: anywhere; }
.alt-compound { font-size: 12.5px; color: var(--muted); }
.alt-compound strong { color: var(--fg); }
.alt-compound ul { margin: 4px 0 0; padding-left: 18px; display: grid; gap: 2px; }
.alt-compound.plain { font-style: italic; }
.chosen-at { font-size: 12px; color: var(--good); }
.conflict-actions { margin-top: 14px; }
.resolved-note { font-size: 13px; color: var(--good); font-weight: 600; }
</style>
