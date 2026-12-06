import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'key', label: '条目编号', type: 'text' },
  { key: 'kind', label: '索引类型', type: 'select', options: ['正条', '互见'] },
  { key: 'edition', label: '排印卷次', type: 'select', options: ['沿水Ⅰ', '沿水Ⅱ'] },
  { key: 'page', label: '正文页码（互见填 0）', type: 'number', min: 0, max: 1800, unit: '页' },
  { key: 'link', label: '互见编号（正条填无）', type: 'text' },
]

const index = (key: string, kind: string, edition: string, page: number, link: string): Item['values'] =>
  ({ key, kind, edition, page, link })

export const seedRecords: Item[] = [
  { id:'IDX-01', name:'Écluse du Nord', group:'法语词头', values:index('FR14', '正条', '沿水Ⅱ', 116, '无'), note:'北面水闸的法文底本词头。' },
  { id:'IDX-02', name:'北闸', group:'中文词头', values:index('ZH05', '互见', '沿水Ⅱ', 0, 'FR14'), note:'第一译本术语，指向法文正条。' },
  { id:'IDX-03', name:'北汊闸口', group:'中文词头', values:index('ZH08', '互见', '沿水Ⅱ', 0, 'ZH05'), note:'新版导览中的别名，通过北闸条找到正条。' },
  { id:'IDX-04', name:'Côté du Port', group:'法语词头', values:index('FR21', '正条', '沿水Ⅱ', 183, '无'), note:'底本索引以带重音词头刊印。' },
  { id:'IDX-05', name:'Cote du Port', group:'法语词头', values:index('FR31', '正条', '沿水Ⅱ', 224, '无'), note:'港口测线，“Cote”在此指测量标高。' },
  { id:'IDX-06', name:'L’Escale', group:'法语词头', values:index('FR38', '正条', '沿水Ⅰ', 66, '无'), note:'卷一的短泊术语。' },
  { id:'IDX-07', name:'港前短停', group:'中文词头', values:index('ZH33', '互见', '沿水Ⅰ', 0, 'FR38'), note:'供读者按中文译名检索。' },
  { id:'IDX-08', name:'LEscala', group:'西语词头', values:index('ES22', '正条', '沿水Ⅰ', 159, '无'), note:'旧西语馆藏手册使用的词头拼写。' },
  { id:'IDX-09', name:'L Escale', group:'法语词头', values:index('FR40', '正条', '沿水Ⅰ', 66, '无'), note:'从旧表抄入的空格写法，简化折叠时会重合。' },
  { id:'IDX-10', name:'Le Quai Dormant', group:'法语词头', values:index('FR45', '正条', '沿水Ⅰ', 274, '无'), note:'旧清样编到了本卷复核边界之外。' },
]
