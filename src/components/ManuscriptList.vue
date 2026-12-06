<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace, workspace } from '../store'
import { rowTime } from '../core/workspace'
import { displayValue, fieldLabel, proposalStatusMeta } from '../core/manuscripts'
import type { ReceivedManuscript } from '../core/types'

const props = defineProps<{ manuscripts: ReceivedManuscript[] }>()
const store = useWorkspace()
const open = ref<Record<string, boolean>>({})
const retryNotice = ref<Record<string, string>>({})

const rowsByManuscript = computed(() => {
  const map = new Map<string, typeof store.state.proposals>()
  for (const manuscript of props.manuscripts) {
    map.set(manuscript.file.manuscriptId, store.state.proposals.filter(p => p.manuscriptId === manuscript.file.manuscriptId))
  }
  return map
})

function isOpen(id: string) {
  return open.value[id] ?? true
}
function toggle(id: string) {
  open.value[id] = !isOpen(id)
}
function statusCounts(manuscript: ReceivedManuscript) {
  const rows = rowsByManuscript.value.get(manuscript.file.manuscriptId) ?? []
  return {
    total: rows.length,
    applied: rows.filter(row => row.status === 'applied').length,
    conflict: rows.filter(row => row.status === 'conflict').length,
    kept: rows.filter(row => row.status === 'kept' || row.status === 'sticky').length,
  }
}
function retry(manuscript: ReceivedManuscript) {
  const outcome = workspace.importManuscript(manuscript.file)
  retryNotice.value[manuscript.file.manuscriptId] = outcome.message
}
function recordName(recordId: string) {
  return store.state.items.find(item => item.id === recordId)?.name ?? recordId
}
</script>

<template>
  <section class="panel manuscript-panel" aria-labelledby="manuscript-list-heading">
    <div class="merge-section-title">
      <div>
        <h2 id="manuscript-list-heading">按整份来稿核对改动</h2>
        <p>每一份来稿的全部改动、连带更新与当前校刊状态都列在同一张单子里；可按原文件重试，系统会识别同一份来稿而不重复入稿。</p>
      </div>
      <small>{{ manuscripts.length }} 份来稿</small>
    </div>

    <div v-if="!manuscripts.length" class="empty">还没有入稿的来稿。请先在上方导入甲乙两份演示来稿或选择 JSON 文件。</div>

    <article v-for="manuscript in manuscripts" :key="manuscript.file.manuscriptId" class="manuscript-card"
      :data-manuscript-id="manuscript.file.manuscriptId" data-testid="manuscript-card">
      <header class="manuscript-head">
        <div class="manuscript-id">
          <h3>{{ manuscript.file.title || manuscript.file.code || manuscript.file.manuscriptId }}</h3>
          <p>
            <code>{{ manuscript.file.code || manuscript.file.manuscriptId }}</code>
            <span v-if="manuscript.file.author"> · {{ manuscript.file.author }}</span>
            <span v-if="manuscript.file.receivedAt"> · 收到于 {{ rowTime(manuscript.file.receivedAt) }}</span>
            <span> · 入稿 {{ rowTime(manuscript.importedAt) }}</span>
            <span v-if="manuscript.file.base"> · 底稿 {{ manuscript.file.base }}</span>
            <span> · 指纹 {{ manuscript.fingerprint }}</span>
          </p>
        </div>
        <div class="manuscript-actions">
          <StatusPill :tone="statusCounts(manuscript).conflict ? 'warn' : 'good'">
            {{ statusCounts(manuscript).applied }} 项可排字
            <template v-if="statusCounts(manuscript).conflict"> · {{ statusCounts(manuscript).conflict }} 项待选</template>
            <template v-if="statusCounts(manuscript).kept"> · {{ statusCounts(manuscript).kept }} 项未采用</template>
          </StatusPill>
          <AppButton class="small-button" :aria-expanded="isOpen(manuscript.file.manuscriptId)"
            @click="toggle(manuscript.file.manuscriptId)">{{ isOpen(manuscript.file.manuscriptId) ? '收起核对' : '核对整份改动' }}</AppButton>
          <AppButton class="small-button" :disabled="store.state.role === 'reader'"
            :data-testid="`retry-${manuscript.file.manuscriptId}`" @click="retry(manuscript)">按原文件重试入稿</AppButton>
        </div>
      </header>

      <p v-if="manuscript.retryCount > 0" class="retry-badge" role="status">
        同一来稿已重试 {{ manuscript.retryCount }} 次，均未重复入稿。
      </p>
      <p v-if="retryNotice[manuscript.file.manuscriptId]" class="merge-notice neutral" role="status"
        data-testid="retry-notice">{{ retryNotice[manuscript.file.manuscriptId] }}</p>

      <div v-show="isOpen(manuscript.file.manuscriptId)" class="table-scroll manuscript-table-scroll">
        <table aria-label="整份来稿改动清单">
          <thead><tr>
            <th scope="col">改动号</th><th scope="col">条目</th><th scope="col">字段</th>
            <th scope="col">底稿值</th><th scope="col">来稿改后</th><th scope="col">校刊状态</th><th scope="col">说明</th>
          </tr></thead>
          <tbody>
            <tr v-for="row in rowsByManuscript.get(manuscript.file.manuscriptId) ?? []" :key="row.id"
              :class="{ 'cascade-row': row.cascade }" :data-proposal-id="row.id">
              <td><code>{{ row.changeId }}</code><small v-if="row.cascade" class="cascade-tag">连带</small></td>
              <td>{{ recordName(row.recordId) }}<br /><small>{{ row.recordId }}</small></td>
              <td>{{ fieldLabel(row.field) }}</td>
              <td class="mono">{{ displayValue(row.field, row.before) }}</td>
              <td class="mono strong">{{ displayValue(row.field, row.after) }}</td>
              <td><StatusPill :tone="proposalStatusMeta(row.status).tone"
                :data-testid="`proposal-status-${row.id}`">{{ proposalStatusMeta(row.status).label }}</StatusPill></td>
              <td class="summary-cell">{{ row.summary || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
  </section>
</template>

<style scoped>
.merge-section-title { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; }
.merge-section-title h2 { margin-bottom: 6px; }
.merge-section-title p { margin-bottom: 0; max-width: 72ch; }
.manuscript-card { border: 1px solid var(--line); background: var(--bg); padding: 16px 18px; margin-top: 16px; }
.manuscript-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
.manuscript-id h3 { font-size: 17px; margin-bottom: 5px; }
.manuscript-id p { font-size: 12.5px; margin: 0; overflow-wrap: anywhere; }
.manuscript-id code { font-family: var(--code); font-size: 12px; }
.manuscript-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.manuscript-actions .small-button { min-height: 31px; padding-inline: 10px !important; font-size: 12px !important; }
.retry-badge { margin: 10px 0 0; padding: 7px 12px; background: var(--panel-strong); font-size: 13px; color: var(--warn); border-left: 3px solid var(--warn); }
.merge-notice { margin: 10px 0 0; padding: 9px 12px; border-left: 4px solid var(--line); background: var(--panel); color: var(--fg); font-size: 13px; white-space: pre-line; }
.manuscript-table-scroll { margin-top: 12px; }
.manuscript-table-scroll table { white-space: normal; min-width: 860px; }
.manuscript-table-scroll th, .manuscript-table-scroll td { vertical-align: top; }
.mono { font-family: var(--code); font-size: 13px; white-space: nowrap; }
.strong { font-weight: 600; color: var(--accent); }
.summary-cell { min-width: 220px; color: var(--muted); font-size: 13px; line-height: 1.55; }
.cascade-row td { background: color-mix(in oklch, var(--accent-soft), var(--bg) 55%); }
.cascade-tag { display: inline-block; margin-left: 6px; padding: 0 6px; font-size: 11px; color: var(--accent); border: 1px solid currentColor; border-radius: 2px; }
</style>
