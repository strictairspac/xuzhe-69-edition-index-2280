<script setup lang="ts">
import type { Field, Item } from '../core/types'
import type { RecordMergeState } from '../core/manuscripts'

defineProps<{
  items: Item[]
  fields: Field[]
  editable: boolean
  mergeStatus?: (item: Item) => RecordMergeState
}>()
const emit = defineEmits<{ edit: [item: Item]; 'show-merge': [item: Item] }>()
</script>

<template>
  <div v-if="!items.length" class="empty">没有符合条件的记录。请调整搜索或分组。</div>
  <div v-else class="table-scroll"><table aria-label="业务记录">
    <thead><tr><th scope="col">记录名称</th><th scope="col">分组</th>
      <th v-for="field in fields" :key="field.key" scope="col">{{ field.label }} <small v-if="field.unit">{{ field.unit }}</small></th>
      <th scope="col">备注</th><th scope="col">来稿校刊</th><th v-if="editable" scope="col">操作</th>
    </tr></thead>
    <tbody><tr v-for="item in items" :key="item.id"><th scope="row">{{ item.name }}</th><td>{{ item.group }}</td>
      <td v-for="field in fields" :key="field.key">{{ item.values[field.key] }}</td><td>{{ item.note || '—' }}</td>
      <td class="merge-status-cell">
        <button v-if="mergeStatus" type="button" class="merge-status-button"
          :data-group-key="mergeStatus(item).groupKey ?? ''"
          :title="mergeStatus(item).detail" :aria-label="`查看 ${item.name} 的来稿校刊情况：${mergeStatus(item).label}`"
          @click="emit('show-merge', item)">
          <StatusPill :tone="mergeStatus(item).tone" :data-testid="`record-merge-status-${item.id}`">{{ mergeStatus(item).label }}</StatusPill>
        </button>
        <span v-else>—</span>
      </td>
      <td v-if="editable"><AppButton class="small-button" :aria-label="'编辑 ' + item.name" @click="emit('edit', item)">编辑</AppButton></td>
    </tr></tbody>
  </table></div>
</template>

<style scoped>
.merge-status-cell { white-space: nowrap; }
.merge-status-button { display: inline-flex; padding: 0; border: 0; background: transparent; cursor: pointer; text-align: left; }
.merge-status-button:hover .pill { filter: brightness(.96); }
</style>
