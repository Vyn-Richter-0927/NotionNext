import { timingSafeEqual, createHash } from 'node:crypto'

const defaultConfig = () => ({ slogans: ['人一到期末周就什么都想干~'], images: [], notices: [] })
const idPattern = /^[a-f0-9]{8}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{12}$/i
const digest = value => createHash('sha256').update(value).digest()
const same = (a,b) => timingSafeEqual(digest(a),digest(b))
const text = (v,max) => typeof v === 'string' ? Array.from(v.trim()).slice(0,max).join('') : ''
function httpsUrl(value) {
  if (typeof value !== 'string' || value.length > 1500) return ''
  if (/^\/(?!\/)/.test(value) && !/[\\\u0000-\u0020]/.test(value)) return value
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : '' } catch { return '' }
}
export function normalizeConfig(value) {
  const c = value && typeof value === 'object' ? value : {}
  const slogans = Array.isArray(c.slogans) ? c.slogans.map(s=>text(s,80)).filter(Boolean).slice(0,12) : []
  const images = Array.isArray(c.images) ? c.images.map(httpsUrl).filter(Boolean).slice(0,8) : []
  const notices = Array.isArray(c.notices) ? c.notices.slice(0,20).map(n=>({
    title:text(n?.title,80), body:text(n?.body,300), date:/^\d{4}-\d{2}-\d{2}$/.test(n?.date||'')?n.date:'',
    pinned:n?.pinned===true, published:n?.published!==false, href:httpsUrl(n?.href)
  })).filter(n=>n.title) : []
  const modules=Object.fromEntries(['games','gallery','tools','life','board'].map(k=>[k,c.modules?.[k]!==false]));
  return { slogans:slogans.length?slogans:defaultConfig().slogans,images,notices,modules }
}
async function notion(id, method='GET', body) {
  const res = await fetch('https://api.notion.com/v1/blocks/'+id, {
    method, headers:{ Authorization:'Bearer '+process.env.HOUTTUYNIA_NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json' },
    ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)
  })
  if (!res.ok) throw Error('Notion request failed')
  return res.json()
}
async function read(id) {
  const block = await notion(id)
  if (block.type!=='code'||block.archived||block.in_trash) throw Error('Expected dedicated code block')
  const value=block.code.rich_text.map(t=>t.plain_text||t.text?.content||'').join('')
  const parsed=JSON.parse(value||'{}')
  if (!parsed || Array.isArray(parsed) || typeof parsed!=='object') throw Error('Invalid configuration')
  return {config:normalizeConfig(parsed),revision:digest(value).toString('hex')}
}
export const config = { api: { bodyParser: { sizeLimit:'64kb' } } }

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store, max-age=0')
  res.setHeader('X-Content-Type-Options','nosniff')
  const id=process.env.HOUTTUYNIA_SITE_CONFIG_BLOCK_ID?.trim()||''
  const configured=!!process.env.HOUTTUYNIA_NOTION_TOKEN&&idPattern.test(id)
  if (req.method==='GET') {
    if (!configured) return res.status(200).json({configured:false})
    try { const {config}=await read(id); return res.status(200).json({configured:true,config:{...config,notices:config.notices.filter(n=>n.published!==false)}}) } catch { return res.status(503).json({error:'暂时无法读取网站配置'}) }
  }
  if (req.method!=='POST') {res.setHeader('Allow','GET, POST');return res.status(405).end()}
  const key=process.env.HOUTTUYNIA_ADMIN_KEY||''
  if (!configured || key.length<32) return res.status(503).json({error:'管理后台尚未配置'})
  const origin=req.headers.origin
  try {
    if (origin && new URL(origin).host !== req.headers.host) return res.status(403).json({error:'禁止跨站请求'})
  } catch { return res.status(403).json({error:'禁止跨站请求'}) }
  const auth=req.headers.authorization||''
  if (typeof auth!=='string'||!auth.startsWith('Bearer ')||!same(auth.slice(7),key)) return res.status(401).json({error:'管理密钥不正确'})
  try {
    const existing=await read(id)
    if(req.body?.action==='read')return res.status(200).json(existing)
    if(req.body?.action!=='save')return res.status(400).json({error:'无效操作'})
    if(req.body.revision!==existing.revision)return res.status(409).json({error:'配置已被修改，请重新登录并加载最新内容'})
    const next=normalizeConfig({...existing.config,...req.body.config})
    const serialized=JSON.stringify(next,null,2)
    if(serialized.length>45000)return res.status(400).json({error:'配置超过长度限制'})
    const chars=Array.from(serialized),rich_text=[]
    for(let i=0;i<chars.length;i+=900)rich_text.push({type:'text',text:{content:chars.slice(i,i+900).join('')}})
    await notion(id,'PATCH',{code:{language:'json',rich_text}})
    return res.status(200).json(await read(id))
  } catch {return res.status(503).json({error:'无法读取或保存 Notion 配置，请检查专用代码块和集成权限'})}
}

