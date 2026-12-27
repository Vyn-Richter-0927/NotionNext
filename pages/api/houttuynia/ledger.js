import {memberIdentity} from '../../../lib/houttuynia/account-server.js'
import {sameOrigin} from '../../../lib/houttuynia/admin-session.js'
export const config={api:{bodyParser:{sizeLimit:'1mb'},responseLimit:'2mb'}}
const error=(status,message)=>Object.assign(new Error(message),{status})
const assert=(v)=>{if(!v)throw error(400,'账单格式无效或超过限制。')}
const string=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max
const ident=v=>string(v,100)&&/^[a-zA-Z0-9-]+$/.test(v)
const date=v=>string(v,40)&&Number.isFinite(Date.parse(v))
const distinct=a=>new Set(a).size===a.length
const tags=['餐饮','交通','娱乐','购物','住宿','其他']
function clean(x){
 assert(x?.version===1&&Array.isArray(x.bills)&&x.bills.length<=200)
 const bills=x.bills.map(b=>{
  assert(b&&ident(b.id)&&string(b.name,60)&&b.name.trim()&&date(b.created)&&typeof b.closed==='boolean'&&Array.isArray(b.members)&&b.members.length>=2&&b.members.length<=30&&Array.isArray(b.expenses)&&b.expenses.length<=500)
  const members=b.members.map(m=>{assert(m&&ident(m.id)&&string(m.name,30)&&m.name.trim());return {id:m.id,name:m.name}})
  const ids=members.map(m=>m.id);assert(distinct(ids)&&distinct(members.map(m=>m.name)))
  const expenses=b.expenses.map(e=>{
   assert(e&&ident(e.id)&&typeof e.title==='string'&&e.title.length<=80&&tags.includes(e.cat)&&Number.isInteger(e.cents)&&e.cents>0&&e.cents<=100000000&&date(e.at)&&ids.includes(e.payer)&&Array.isArray(e.split)&&e.split.length>0&&distinct(e.split)&&e.split.every(k=>ids.includes(k))&&(e.photoId==null||ident(e.photoId)))
   return {id:e.id,title:e.title,cat:e.cat,cents:e.cents,payer:e.payer,split:e.split,at:e.at,...(e.photoId?{photoId:e.photoId}:{})}
  })
  assert(distinct(expenses.map(e=>e.id)))
  return {id:b.id,name:b.name,created:b.created,closed:b.closed,members,expenses,...(ids.includes(b.selfId)?{selfId:b.selfId}:{}),...(ids.includes(b.lastPayer)?{lastPayer:b.lastPayer}:{})}
 })
 assert(distinct(bills.map(b=>b.id)))
 const p={version:1,bills};assert(Buffer.byteLength(JSON.stringify(p))<=800000);return p
}
async function rpc(name,body){
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim()
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)||!key)throw error(503,'账本服务尚未配置。')
 const headers={apikey:key,'Content-Type':'application/json'}
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
 const r=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)})
 const d=await r.json().catch(()=>null)
 if(!r.ok){
  if(String(d?.message).includes('LEDGER_CONFLICT'))throw error(409,'其他设备已更新，请先备份当前修改。')
  if(String(d?.message).includes('ACCOUNT_DENIED'))throw error(401,'登录状态已失效。')
  if(String(d?.message).includes('INVALID_LEDGER')||d?.code==='23514')throw error(400,'账本容量已达上限，请备份整理。')
  if(['PGRST202','PGRST205','42P01','42883'].includes(d?.code))throw error(503,'账本数据库尚未初始化。')
  throw error(502,'账本服务暂时不可用。')
 }
 return d
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff')
 try{
  if(req.method!=='POST')throw error(405,'仅支持 POST。')
  if(!sameOrigin(req))throw error(403,'仅允许本站操作。')
  const u=await memberIdentity(req),b=req.body
  if(b?.action==='status'){
   if(!u)return res.status(200).json({account:null})
   return res.status(200).json({account:u,...await rpc('ht_ledger_read',{p_account:u.id})})
  }
  if(b?.action==='save'){
   if(!u||u.id!==b.accountId)throw error(401,'账户已变更，请重新登录。')
   assert(Number.isInteger(b.revision)&&b.revision>=0&&b.revision<2147483647)
   return res.status(200).json({revision:await rpc('ht_ledger_save',{p_account:u.id,p_expected:b.revision,p_payload:clean(b.payload)})})
  }
  throw error(400,'未知操作。')
 }catch(e){return res.status(e.status||502).json({error:e.status?e.message:'账本服务暂时不可用。'})}
}
