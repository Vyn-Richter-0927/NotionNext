// Server-only Notion API adapter. Never serialize credentials or raw page properties.
import { adjustPageProperties } from './getPageProperties'

export const officialConfigured = () => Boolean(process.env.HOUTTUYNIA_NOTION_TOKEN || process.env.HOUTTUYNIA_NOTION_DATABASE_ID)
const idPattern = /^[a-f0-9]{8}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{12}$/i
const textOf = items => (Array.isArray(items) ? items : []).map(t => t.plain_text || t.text?.content || '').join('')
const plain = p => textOf(p?.[p?.type])
const selection = p => p?.[p?.type]?.name || ''
const safeUrl = value => {
  try { const u = new URL(value); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '' } catch { return '' }
}
const dateOf = value => { const d = new Date(value); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10) }
let nextRequest = 0
async function request(path, body) {
  const token = process.env.HOUTTUYNIA_NOTION_TOKEN
  if (!token) throw new Error('Notion integration token missing')
  for (let i = 0; i < 4; i++) {
    const start = Math.max(Date.now(), nextRequest)
    nextRequest = start + 350
    await new Promise(resolve => setTimeout(resolve, Math.max(0, start - Date.now())))
    const res = await fetch('https://api.notion.com/v1/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000)
    })
    if (res.ok) return res.json()
    if (res.status === 429 && i < 3) { await new Promise(resolve => setTimeout(resolve, Math.min(10000, 1000 * (Number(res.headers.get('retry-after')) || 2)))); continue }
    throw new Error('Official Notion API HTTP ' + res.status)
  }
  throw new Error('Official Notion API retry limit')
}
async function list(path, body) {
  const results = []
  let cursor
  do {
    const data = body ? await request(path, { ...body, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }) : await request(path + '?page_size=100' + (cursor ? '&start_cursor=' + encodeURIComponent(cursor) : ''))
    if (!Array.isArray(data.results)) throw new Error('Invalid Notion list')
    results.push(...data.results)
    cursor = data.has_more ? data.next_cursor : null
    if (data.has_more && !cursor) throw new Error('Invalid Notion cursor')
  } while (cursor)
  return results
}
export function publicPost(row) {
  const p = row.properties || {}
  const type = selection(p.type), status = selection(p.status)
  if (row.object !== 'page' || row.archived || row.in_trash || !idPattern.test(row.id) || !['Post', 'Page'].includes(type) || status !== 'Published' || plain(p.password).trim()) return null
  const rawSlug = plain(p.slug).trim()
  // Only allow internal routes. Keep Notion's original UUID when slug is blank.
  const slug = rawSlug && /^[\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*(?:\.html)?$/u.test(rawSlug) ? rawSlug : row.id
  const publishDay = dateOf(p.date?.date?.start || row.created_time)
  const lastEditedDay = dateOf(row.last_edited_time)
  const tags = (p.tags?.multi_select || []).map(t => t.name).filter(Boolean)
  const post = { id: row.id, slug, type, status, title: plain(p.title) || '未命名文章', summary: plain(p.summary), password: '', category: selection(p.category), tags, tagItems: tags.map(name => ({ name, color: 'gray' })), publishDay, publishDate: Date.parse(publishDay) || 0, lastEditedDay, lastEditedDate: Date.parse(lastEditedDay) || 0, date: { start_date: publishDay }, pageIcon: '', pageCover: row.cover?.type === 'external' ? safeUrl(row.cover.external?.url) : '', pageCoverThumbnail: '', ext: {}, fullWidth: false, comment: selection(p.comment), icon: '' }
  adjustPageProperties(post, {})
  return post
}
let memo = null, expires = 0, pending = null
export async function getOfficialPosts() {
  if (memo && Date.now() < expires) return memo
  if (pending) return pending
  pending = (async () => {
    const id = process.env.HOUTTUYNIA_NOTION_DATABASE_ID?.trim()
    if (!idPattern.test(id || '')) throw new Error('Notion database ID missing or invalid')
    const db = await request('databases/' + id)
    if (!Array.isArray(db.data_sources) || !db.data_sources.length) throw new Error('Notion database has no data source')
    const rows = []
    for (const source of db.data_sources) {
      if (!idPattern.test(source.id)) throw new Error('Invalid data source')
      rows.push(...await list('data_sources/' + source.id + '/query', {}))
    }
    memo = rows.map(publicPost).filter(Boolean).sort((a,b) => b.publishDate - a.publishDate)
    expires = Date.now() + 45000
    return memo
  })()
  try { return await pending } finally { pending = null }
}
const rich = items => (Array.isArray(items) ? items : []).map(t => ({ text: t.plain_text || t.text?.content || '', href: safeUrl(t.href || t.text?.link?.url), bold: !!t.annotations?.bold, italic: !!t.annotations?.italic, underline: !!t.annotations?.underline, strike: !!t.annotations?.strikethrough, code: !!t.annotations?.code }))
const allowed = new Set(['paragraph','heading_1','heading_2','heading_3','bulleted_list_item','numbered_list_item','to_do','toggle','quote','callout','code','divider','image','bookmark','link_preview','table','table_row','column_list','column','equation'])
async function getBlocks(id, depth = 0) {
  if (depth > 12) return []
  const blocks = await list('blocks/' + id + '/children')
  const result = []
  for (const block of blocks) {
    if (!allowed.has(block.type) || !idPattern.test(block.id)) continue
    const b = block[block.type] || {}
    result.push({ id: block.id, type: block.type, rich: rich(b.rich_text), caption: rich(b.caption), checked: !!b.checked, url: safeUrl(b[b.type]?.url || b.url), cells: (b.cells || []).map(rich), expression: b.expression || '', children: block.has_children ? await getBlocks(block.id, depth + 1) : [] })
  }
  return result
}
export async function officialArticleProps(data, requested) {
  const normalize = x => String(x || '').replace(/^\//, '').replace(/\.html$/, '')
  const slug = normalize(requested)
  const post = data.allPages.find(p => normalize(p.slug) === slug || normalize(p.href) === slug || (idPattern.test(slug) && p.id.replace(/-/g, '') === slug.replace(/-/g, '')))
  if (data.notionUnavailable) throw new Error('Official Notion data unavailable')
  if (!post) return { notFound: true, revalidate: 60 }
  return { props: { houttuyniaArticle: { post, blocks: await getBlocks(post.id) } }, revalidate: 60 }
}
