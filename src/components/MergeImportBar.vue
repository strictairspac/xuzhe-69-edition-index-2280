<script setup lang="ts">
import { ref } from 'vue'
import { useWorkspace, workspace } from '../store'
import { demoManuscriptA, demoManuscriptB, demoManuscripts, manuscriptTemplate } from '../domain/manuscripts'

const app = useWorkspace()
const canOperate = () => app.state.role !== 'reader'

type Notice = { text: string; tone: 'good' | 'warn' | 'neutral' }
const notice = ref<Notice | null>(null)
const pasteText = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

function report(messages: string[], failed = false, tone?: Notice['tone']) {
  const text = messages.map(message => message.trim()).filter(Boolean).join('\n')
  if (text) notice.value = { text, tone: tone ?? (failed ? 'warn' : 'good') }
}

function ingestDemo(which: 'A' | 'B' | 'all') {
  if (!canOperate()) {
    notice.value = { text: '访客身份只能查看来稿合并结果，请切换到录入员或复核员后导入。', tone: 'warn' }
    return
  }
  const files = which === 'A' ? [demoManuscriptA] : which === 'B' ? [demoManuscriptB] : demoManuscripts
  const outcomes = files.map(file => workspace.importManuscript(file))
  report(outcomes.map(outcome => outcome.message), outcomes.some(outcome => !outcome.ok))
}

async function onFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length) return
  const messages: string[] = []
  let failed = false
  for (const file of files) {
    try {
      const text = await file.text()
      const outcomes = workspace.importManuscriptText(text)
      for (const outcome of outcomes) {
        messages.push(outcome.message.startsWith('来稿') || outcome.duplicate ? outcome.message : `《${file.name}》${outcome.message}`)
        if (!outcome.ok) failed = true
      }
    } catch {
      failed = true
      messages.push(`《${file.name}》读取失败，请重新选择文件。`)
    }
  }
  report(messages, failed)
  input.value = ''
}

function onPaste() {
  if (!canOperate()) {
    notice.value = { text: '访客身份不能导入来稿。', tone: 'warn' }
    return
  }
  if (!pasteText.value.trim()) {
    notice.value = { text: '请先粘贴来稿 JSON 内容。', tone: 'warn' }
    return
  }
  const outcomes = workspace.importManuscriptText(pasteText.value)
  report(outcomes.map(outcome => outcome.message), outcomes.some(outcome => !outcome.ok))
  if (outcomes.every(outcome => outcome.ok)) pasteText.value = ''
}

async function copyTemplate() {
  const text = JSON.stringify(manuscriptTemplate, null, 2)
  try {
    await navigator.clipboard.writeText(text)
    notice.value = { text: '来稿 JSON 模板已复制，可交给两位录入员按同一格式离线填写。', tone: 'neutral' }
  } catch {
    notice.value = { text: '当前浏览器未授权剪贴板，可展开下方“来稿格式”查看示例。', tone: 'warn' }
  }
}
</script>

<template>
  <section class="panel merge-import" aria-labelledby="merge-import-heading">
    <div class="merge-section-title">
      <div>
        <h2 id="merge-import-heading">导入离线来稿</h2>
        <p>每份来稿按整份入稿、只入一次；同一来稿重试不会重复入稿。无分歧的订正即时生效，目标分歧保留双方改法。</p>
      </div>
      <AppButton class="small-button" @click="copyTemplate">复制 JSON 模板</AppButton>
    </div>

    <div class="demo-row">
      <span class="demo-label">演示来稿</span>
      <AppButton primary :disabled="!canOperate()" data-testid="import-demo-a" @click="ingestDemo('A')">
        载入来稿甲 · 北闸改号 FR17＋页码订正
      </AppButton>
      <AppButton :disabled="!canOperate()" data-testid="import-demo-b" @click="ingestDemo('B')">
        载入来稿乙 · 北闸仍指 FR14
      </AppButton>
      <AppButton :disabled="!canOperate()" data-testid="import-demo-both" @click="ingestDemo('all')">
        一次载入甲乙两份
      </AppButton>
    </div>

    <div class="import-grid">
      <label class="file-pick">
        <span class="field"><span>选择来稿 JSON 文件（可多选）</span></span>
        <input ref="fileInput" class="file-input" type="file" accept=".json,application/json" multiple
          data-testid="manuscript-file-input" :disabled="!canOperate()" @change="onFiles" />
      </label>
      <label class="field paste-field">
        <span>或粘贴来稿 JSON</span>
        <textarea v-model="pasteText" rows="4" placeholder='{ "manuscriptId": "LY-0915-JIA", "code": "LG-0915-甲", "changes": [ { "changeId": "c1", "recordId": "IDX-02", "field": "link", "after": "FR17" } ] }'
          data-testid="manuscript-paste" :disabled="!canOperate()" />
        <AppButton primary class="paste-button" :disabled="!canOperate()" data-testid="import-paste-button" @click="onPaste">导入粘贴内容</AppButton>
      </label>
    </div>

    <details class="schema-hint">
      <summary>来稿 JSON 格式与字段说明</summary>
      <p>顶层为一份来稿对象（或 <code>{ "manuscripts": [...] }</code> 数组）。<code>manuscriptId</code> 是同一份来稿的去重标识；<code>changes</code> 中每条改动用 <code>recordId</code> 指向底稿记录（如 IDX-02 北闸），<code>field</code> 可取 <code>key</code>（条目编号）、<code>link</code>（互见目标编号）、<code>page</code>（页码）、<code>kind</code>、<code>edition</code>、<code>name</code>、<code>group</code>、<code>note</code>，<code>after</code> 为改后值。也兼容 <code>itemId/value</code>、中文“目标编号/页码”字段名与整份 <code>entries[].values</code> 写法。</p>
    </details>

    <p v-if="notice" class="merge-notice" :class="notice.tone" role="status" data-testid="import-notice">{{ notice.text }}</p>
    <p v-if="!canOperate()" class="feedback">访客身份仅可查看；请在右上角切换到录入员或复核员后导入与选定。</p>
  </section>
</template>

<style scoped>
.merge-section-title { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; }
.merge-section-title h2 { margin-bottom: 6px; }
.merge-section-title p { margin-bottom: 0; max-width: 70ch; }
.demo-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 16px 0; }
.demo-label { font-size: 13px; font-weight: 600; color: var(--muted); }
.demo-row .app-button { min-height: 36px; font-size: 13px; padding-inline: 13px !important; }
.import-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 18px; align-items: start; }
.file-pick { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
.file-input { width: 100%; min-height: 41px; padding: 8px; border: 1px dashed var(--line); background: var(--bg); color: var(--fg); border-radius: 2px; }
.file-input::file-selector-button { margin-right: 12px; min-height: 30px; padding: 4px 12px; border: 1px solid var(--line); background: var(--panel-strong); color: var(--fg); border-radius: 2px; cursor: pointer; font-weight: 600; }
.paste-field { position: relative; }
.paste-field textarea { font-family: var(--code); font-size: 12.5px; }
.paste-button { justify-self: start; margin-top: 2px; }
.schema-hint { margin-top: 14px; font-size: 13px; color: var(--muted); }
.schema-hint summary { cursor: pointer; font-weight: 600; color: var(--fg); }
.schema-hint p { margin: 8px 0 0; }
.schema-hint code { font-family: var(--code); font-size: 12px; background: var(--panel-strong); padding: 1px 5px; border-radius: 2px; }
.merge-notice { margin: 14px 0 0; padding: 10px 14px; border-left: 4px solid var(--good); background: var(--panel-strong); color: var(--fg); white-space: pre-line; font-size: 14px; }
.merge-notice.warn { border-left-color: var(--warn); }
.merge-notice.neutral { border-left-color: var(--line); }
@media (max-width: 860px) { .import-grid { grid-template-columns: 1fr; } }
</style>
