// Only send public listing metadata to the launcher; never pass Notion config,
// private page contents, password hashes or the Notion fetch error placeholder.
function safeLink (value) {
  if (typeof value !== 'string') return ''
  if (/^\/(?!\/)/.test(value) && !/[\\\u0000-\u001f]/.test(value)) return value
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch { return '' }
}
const clean = (v, limit) => typeof v === 'string' ? v.slice(0, limit) : ''
export function buildLauncherData (pages, notionUnavailable = false) {
  const list = Array.isArray(pages) ? pages : []
  const unavailable = notionUnavailable || !Array.isArray(pages) || list.some(p => p?.id === 1 && p?.slug === 'oops')
  const publicPages = list.filter(p => p && typeof p.id === 'string' && p.status === 'Published')
  const posts = publicPages.filter(p => p.type === 'Post' && safeLink(p.href) && !p.password).map(p => ({
    title: clean(p.title, 200) || '未命名文章',
    href: safeLink(p.href),
    category: clean(p.category, 100),
    tags: Array.isArray(p.tags) ? p.tags.filter(x => typeof x === 'string').slice(0, 30) : [],
    date: clean(p.publishDay, 40),
    summary: clean(p.summary, 300),
    cover: safeLink(p.pageCoverThumbnail || p.pageCover)
  }))
  const board = publicPages.find(p => p.type === 'Page' && !p.password &&
    /^(留言板|留言|访客留言|guestbook|guest-book)$/i.test(p.title || ''))
  return { posts, board: board ? safeLink(board.href) : '', unavailable }
}
