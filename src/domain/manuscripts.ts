import type { ManuscriptFile } from '../core/types'

/**
 * 两位录入员从同一份底稿（src/domain/records.ts 的 10 条样例）离线改出的来稿。
 *
 * 甲稿：把北闸所指正条 Écluse du Nord 的编号 FR14 改为 FR17，北闸目标填新号
 * FR17（改号正条与引用词头同属一个生效单元）；同时订正另一条正条
 * Côté du Port（IDX-04）的页码 183 → 186，该订正无分歧，入稿即可供排字。
 *
 * 乙稿：北闸的目标编号仍填底稿旧号 FR14（未接到改号单），与甲稿形成目标分歧。
 */
export const demoManuscriptA: ManuscriptFile = {
  format: 'duye-manuscript/v1',
  manuscriptId: 'LY-20260915-JIA',
  code: 'LG-0915-甲',
  title: '沿水Ⅱ·北闸改号包与页码订正（甲稿）',
  author: '录入员甲',
  receivedAt: '2026-09-15T09:32:00+08:00',
  base: 'xuzhe-69 底稿 v1',
  changes: [
    {
      changeId: 'JIA-1',
      recordId: 'IDX-01',
      field: 'key',
      after: 'FR17',
      summary: 'Écluse du Nord 正条随沿水Ⅱ索引重排，条目编号 FR14 订正为 FR17。',
    },
    {
      changeId: 'JIA-2',
      recordId: 'IDX-02',
      field: 'link',
      after: 'FR17',
      summary: '北闸（ZH05）的目标编号按正条新号填 FR17。',
    },
    {
      changeId: 'JIA-3',
      recordId: 'IDX-04',
      field: 'page',
      after: 186,
      summary: '另一条正条 Côté du Port 的正文页码订正：183 页 → 186 页，排字可早用。',
    },
  ],
}

export const demoManuscriptB: ManuscriptFile = {
  format: 'duye-manuscript/v1',
  manuscriptId: 'LY-20260915-YI',
  code: 'LG-0915-乙',
  title: '沿水Ⅱ·北闸目标编号（乙稿）',
  author: '录入员乙',
  receivedAt: '2026-09-15T10:07:00+08:00',
  base: 'xuzhe-69 底稿 v1',
  changes: [
    {
      changeId: 'YI-1',
      recordId: 'IDX-02',
      field: 'link',
      after: 'FR14',
      summary: '北闸（ZH05）的目标编号沿用底稿 FR14；本人未收到正条改号单。',
    },
  ],
}

export const demoManuscripts: ManuscriptFile[] = [demoManuscriptA, demoManuscriptB]

/** 供“复制 JSON 模板”使用的单份来稿样例 */
export const manuscriptTemplate = {
  format: 'duye-manuscript/v1',
  manuscriptId: 'LY-XXXX-JIA',
  code: 'LG-XXXX-甲',
  author: '录入员甲',
  title: '某录入员交回的来稿',
  base: 'xuzhe-69 底稿 v1',
  changes: [
    { changeId: 'c1', recordId: 'IDX-02', field: 'link', after: 'FR14', summary: '北闸目标编号' },
    { changeId: 'c2', recordId: 'IDX-04', field: 'page', after: 186, summary: '订正正条页码' },
  ],
}
