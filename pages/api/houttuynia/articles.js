// Site administrator only; reads and writes exclusively the existing Notion blog data source.
import { timingSafeEqual, createHash } from 'node:crypto'
const ID=/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i
const digest=v=>createHash('sha256').update(v).digest()
const same=(a,b)=>timingSafeEqual(digest(a),digest(b))
const error=(status,msg)=>Object.assign(new Error(msg),{status})
const norm=id=>String(id).replace(/-/g,'').toLowerCase()
const richText=v=>[{type:'text',text:{content:v}}]
const plain=p=>(Array.isArray(p?.[p?.type])?p[p.type]:[]).map(x=>x.plain_text||x.text?.content||'').join('')
const selected=p=>p?.[p?.type]?.name||''
const text=(v,max,required=false)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw error(400,'请检查正文和文章设置的字数。');return v.trim()}
const allowedUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
async function request(path,method='GET',body){
 const r=await fetch('https://api.notion.com/v1/'+path,{method,headers:{Authorization:'Bearer '+process.env.HOUTTUYNIA_NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000),cache:'no-store'})
 if(!r.ok)throw error(r.status===401||r.status===403?503:r.status===429?429:502,r.status===403||r.status===401?'Notion 集成没有相应读写权限，请检查原有集成设置。':r.status===429?'Notion 请求过于频繁，稍后再试。':'Notion 请求未完成，请重新加载确认数据。')
 return r.json()
}
async function source(){
 const id=process.env.HOUTTUYNIA_NOTION_DATABASE_ID?.trim()
 if(!process.env.HOUTTUYNIA_NOTION_TOKEN||!ID.test(id||''))throw error(503,'文章数据库尚未配置。')
 const db=await request('databases/'+id)
 if(db.data_sources?.length!==1||!ID.test(db.data_sources[0].id))throw error(409,'检测到多个或没有数据源，请先确认文章数据源，避免写错数据库。')
 const src=await request('data_sources/'+db.data_sources[0].id)
 const p=src.properties||{}
 if(p.title?.type!=='title'||!['select','status'].includes(p.type?.type)||!['select','status'].includes(p.status?.type))throw error(409,'文章数据库字段与预期不符。未执行写入。')
 const options=k=>p[k]?.[p[k]?.type]?.options?.map(x=>x.name)||[]
 const states=options('status'),draft=states.find(x=>/^draft$/i.test(x))||states.find(x=>/^(invisible|unpublished|not started|草稿|未发布)$/i.test(x))
 if(!options('type').includes('Post')||!states.includes('Published')||!draft)throw error(409,'Notion 缺少 Post、Published 或草稿选项，未执行写入。')
 return {id:src.id,p,draft,options}
}
const state=(r,s)=>selected(r.properties.status)==='Published'?'published':selected(r.properties.status)===s.draft?'draft':'archived'
const item=(r,s)=>{const p=r.properties;return {id:r.id,title:plain(p.title),status:state(r,s),category:selected(p.category),tags:(p.tags?.multi_select||[]).map(x=>x.name).join(', '),summary:plain(p.summary),date:p.date?.date?.start?.slice(0,10)||r.created_time?.slice(0,10)||'',protected:!!plain(p.password).trim(),url:allowedUrl(r.url)||'https://www.notion.so/'+norm(r.id),revision:r.last_edited_time}}
async function getRows(s){
 let rows=[],cursor
 do{const d=await request('data_sources/'+s.id+'/query','POST',{page_size:100,filter:{property:'type',[s.p.type.type]:{equals:'Post'}},...(cursor?{start_cursor:cursor}:{})});rows.push(...d.results);cursor=d.has_more?d.next_cursor:null;if(rows.length>1000)throw error(409,'文章数量过多，请使用 Notion 管理。')}while(cursor)
 return rows.filter(r=>r.object==='page'&&!r.archived&&!r.in_trash)
}
async function page(s,id){
 if(!ID.test(id||''))throw error(400,'文章编号无效。')
 const r=await request('pages/'+id)
 if(r.object!=='page'||r.archived||r.in_trash||norm(r.parent?.data_source_id)!==norm(s.id)||selected(r.properties?.type)!=='Post')throw error(404,'文章不属于当前博客数据库。')
 if(plain(r.properties?.password).trim())throw error(403,'受密码保护的文章请在 Notion 管理，避免改变保护状态。')
 return r
}
const typeMap={paragraph:'p',heading_2:'h2',bulleted_list_item:'list',image:'image'}
function blockInfo(b){
 const type=typeMap[b.type],v=b[b.type]||{}
 if(!type||b.has_children||b.archived||b.in_trash)return null
 if(type==='image'){if(v.type!=='external'||!allowedUrl(v.external?.url)||(v.caption||[]).length)return null;return {id:b.id,type,text:v.external.url}}
 const rich=v.rich_text||[]
 if(v.color&&v.color!=='default'||rich.some(r=>r.type!=='text'||r.text?.link||r.href||Object.entries(r.annotations||{}).some(([k,x])=>k==='color'?x!=='default':x===true)))return null
 return {id:b.id,type,text:rich.map(r=>r.plain_text||r.text?.content||'').join('')}
}
async function blocks(id){
 let result=[],cursor
 do{const d=await request('blocks/'+id+'/children?page_size=100'+(cursor?'&start_cursor='+encodeURIComponent(cursor):''));result.push(...d.results);cursor=d.has_more?d.next_cursor:null;if(result.length>1000)throw error(409,'文章过长，请在 Notion 编辑。')}while(cursor)
 return result
}
function rev(r,bs){return digest(JSON.stringify([r.last_edited_time,bs.map(x=>[x.id,x.last_edited_time,x[x.type]])])).toString('hex')}
function formatted(b){
 const types={p:'paragraph',h2:'heading_2',list:'bulleted_list_item',image:'image'},t=types[b.type]
 if(!t)throw error(400,'段落格式无效。')
 const value=text(b.text,1800)
 if(t==='image'){const url=allowedUrl(value);if(!url)throw error(400,'图片请填写有效的 HTTPS 链接。');return {object:'block',type:t,[t]:{type:'external',external:{url}}}}
 return {object:'block',type:t,[t]:{rich_text:value?richText(value):[]}}
}
function properties(s,a,status,isNew){
 const p={title:{title:richText(text(a.title,180,true))},status:{[s.p.status.type]:{name:status==='published'?'Published':s.draft}}}
 if(isNew)p.type={[s.p.type.type]:{name:'Post'}}
 if(s.p.summary?.type==='rich_text')p.summary={rich_text:a.summary?.trim()?richText(text(a.summary,300)):[]}
 if(s.p.date?.type==='date'&&a.date){if(!/^\d{4}-\d{2}-\d{2}$/.test(a.date))throw error(400,'发布日期无效。');p.date={date:{start:a.date}}}
 if(s.p.category?.type==='select'){const v=text(a.category||'',80);if(v&&!s.options('category').includes(v))throw error(400,'请从已有分类中选择。');p.category={select:v?{name:v}:null}}
 if(s.p.tags?.type==='multi_select'){const tags=[...new Set(text(a.tags||'',300).split(/[,，]/).map(x=>x.trim()).filter(Boolean))];if(tags.some(x=>!s.options('tags').includes(x)))throw error(400,'标签请使用已有标签。');p.tags={multi_select:tags.map(name=>({name}))}}
 return p
}
export const config={api:{bodyParser:{sizeLimit:'256kb'}}}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Content-Type-Options','nosniff')
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'仅支持 POST。'})}
 try{
  const origin=req.headers.origin,host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim()
  if(!origin||new URL(origin).host!==host||req.headers['sec-fetch-site']==='cross-site'||(process.env.NODE_ENV==='production'&&new URL(origin).protocol!=='https:'))throw error(403,'禁止跨站请求。')
  const key=process.env.HOUTTUYNIA_ADMIN_KEY||'',auth=req.headers.authorization||''
  if(key.length<32||typeof auth!=='string'||!auth.startsWith('Bearer ')||!same(auth.slice(7),key))throw error(401,'管理密钥不正确。')
  const b=req.body||{},s=await source()
  if(b.action==='list'){const rows=await getRows(s);return res.status(200).json({articles:rows.map(r=>item(r,s)).sort((a,b)=>b.date.localeCompare(a.date)),categories:s.options('category'),tags:s.options('tags')})}
  if(b.action==='read'){const r=await page(s,b.id),bs=await blocks(r.id),simple=bs.map(blockInfo);return res.status(200).json({article:{...item(r,s),revision:rev(r,bs),editableBody:simple.every(Boolean),blocks:simple.every(Boolean)?simple:[]}})}
  if(b.action!=='save')throw error(400,'无效操作。')
  const a=b.article||{},status=b.status
  if(!['published','draft','archived'].includes(status))throw error(400,'文章状态无效。')
  const isNew=!a.id,props=properties(s,a,status,isNew)
  if(!Array.isArray(a.blocks)||a.blocks.length>60)throw error(400,'每次最多编辑 60 个段落。')
  if(isNew){
   if(status==='published'&&!a.blocks.some(x=>x.text?.trim()))throw error(400,'发布前请填写正文。')
   const children=a.blocks.filter(x=>x.text?.trim()).map(formatted)
   const r=await request('pages','POST',{parent:{type:'data_source_id',data_source_id:s.id},properties:props,children})
   return res.status(200).json({ok:true,id:r.id})
  }
  const r=await page(s,a.id),bs=await blocks(r.id),infos=bs.map(blockInfo)
  if(a.revision!==rev(r,bs))throw error(409,'文章已被其他设备修改，请重新打开后再保存。')
  if(!a.metadataOnly){
   if(!infos.every(Boolean))throw error(409,'现有复杂排版请在 Notion 中编辑，后台不会覆盖。')
   if(a.blocks.length<infos.length||infos.some((v,i)=>a.blocks[i]?.id!==v.id||a.blocks[i]?.type!==v.type)||a.blocks.slice(infos.length).some(v=>v.id))throw error(409,'为保护原文，已有段落不能删除、重新排序或改变类型；可以修改文字或在末尾添加内容。')
   const changed=infos.map((v,i)=>({v,b:a.blocks[i]})).filter(x=>x.v.text!==x.b.text)
   if(changed.length>12)throw error(409,'一次最多修改 12 个原有段落，请分批保存。')
   const appended=a.blocks.slice(infos.length).filter(v=>v.text?.trim()).map(formatted)
   const updates=changed.map(x=>({id:x.v.id,block:formatted(x.b)}))
   if(status==='published'&&!a.blocks.some(v=>v.text?.trim()))throw error(400,'发布前请填写正文。')
   for(const x of updates){await request('blocks/'+x.id,'PATCH',{[x.block.type]:x.block[x.block.type]});await new Promise(r=>setTimeout(r,350))}
   if(appended.length)await request('blocks/'+r.id+'/children','PATCH',{children:appended})
  }
  await request('pages/'+r.id,'PATCH',{properties:props})
  return res.status(200).json({ok:true,id:r.id})
 }catch(ex){return res.status(ex.status||502).json({error:ex.status?ex.message:'服务暂时不可用，请稍后重试。'})}
}
