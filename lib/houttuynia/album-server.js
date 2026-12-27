import crypto from 'node:crypto'
import { authorizedAdmin } from './admin-session.js'
import { memberIdentity } from './account-server.js'

const BUCKET='houttuynia-private-albums'
const LIMIT=800000000
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COOKIE='ht_album_device'
const err=(status,message)=>Object.assign(new Error(message),{status})
const text=(v,max,required=false)=>{
  if(typeof v!=='string'||v.length>max||(required&&!v.trim())) throw err(400,'请检查输入内容。')
  return v.trim()
}
const uuid=v=>{if(typeof v!=='string'||!UUID.test(v))throw err(400,'无效的编号。');return v.toLowerCase()}
const hash=v=>crypto.createHash('sha256').update(v).digest('hex')
const ct=(a,b)=>{if(typeof a!=='string'||typeof b!=='string')return false;return crypto.timingSafeEqual(Buffer.from(hash(a),'hex'),Buffer.from(hash(b),'hex'))}
function config(){
 const url=(process.env.SUPABASE_URL||'').trim(), key=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim(), secret=process.env.ALBUM_SESSION_SECRET||'', admin=process.env.ALBUM_ADMIN_CODE||''
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)||!key||secret.length<32||admin.length<24)throw err(503,'共享相册尚未完成云端配置。')
 return {url:url.replace(/\/$/,''),key,secret,admin}
}
const hmac=(c,scope,value)=>crypto.createHmac('sha256',c.secret).update(scope+'\0'+value).digest('base64url')
const code=(c,a)=>hmac(c,'invite',a.id+':'+a.invite_nonce).slice(0,24)
const eq=(key,val)=>key+'=eq.'+encodeURIComponent(val)
function apiError(data,status){
 const m=String(data?.message||data?.error||'')
 for(const [k,v] of Object.entries({ALBUM_LIMIT:'相册数量已达上限。',PHOTO_LIMIT:'这个相册已达到 1000 张照片的上限。',STORAGE_LIMIT:'免费相册容量已满，请先删除一些照片。',PHOTO_SIZE:'照片处理后超过大小限制。',NOT_ALLOWED:'你没有此相册的访问权限。',INVALID_INVITE:'邀请码无效。',UPLOAD_IN_PROGRESS:'相册内仍有照片上传中，请稍后重试。'}))if(m.includes(k))return err(k==='NOT_ALLOWED'?403:409,v)
 const diagnostic=typeof data?.code==='string'&&/^(PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(data.code)?' / '+data.code:''
 console.warn('[album-cloud] upstream status:',Number(status)||0,diagnostic)
 return Object.assign(err(502,'云端存储暂时不可用，请稍后重试。'+(process.env.VERCEL_ENV==='preview'?'（连接诊断：HTTP '+(Number(status)||0)+diagnostic+'）':'')),{upstreamCode:data?.code})
}
async function call(c,path,method='GET',body,extra={}){
 const headers={apikey:c.key,'User-Agent':'HouttuyniaLabServer/1.0',...extra}
 if(!c.key.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.key
 if(body!==undefined&&!Buffer.isBuffer(body))headers['Content-Type']='application/json'
 const resp=await fetch(c.url+path,{method,headers,body:body===undefined?undefined:Buffer.isBuffer(body)?body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(25000)})
 let data=null;const raw=await resp.text();if(raw){try{data=JSON.parse(raw)}catch{data=null}}
 if(!resp.ok)throw apiError(data,resp.status)
 return data
}
const db=(c,table,query='',method='GET',body,extra={})=>call(c,'/rest/v1/'+table+(query?'?'+query:''),method,body,extra)
const rpc=(c,fn,args)=>call(c,'/rest/v1/rpc/'+fn,'POST',args)
const first=async p=>(await p)?.[0]
const add=(c,t,b)=>db(c,t,'','POST',b,{Prefer:'return=representation'})
const patch=(c,t,q,b)=>db(c,t,q,'PATCH',b,{Prefer:'return=representation'})
const del=(c,t,q)=>db(c,t,q,'DELETE')
const photoPath=(p,kind)=>p.album_id+'/'+p.id+(kind==='thumb'?'-thumb.jpg':'.jpg')
const storage=(c,p,m,b,headers)=>call(c,'/storage/v1'+p,m,b,headers)
const imgPath=p=>p.split('/').map(encodeURIComponent).join('/')
async function uploadObject(c,p,buf){await storage(c,'/object/'+BUCKET+'/'+imgPath(p),'POST',buf,{'Content-Type':'image/jpeg','Cache-Control':'max-age=300','x-upsert':'false'})}
async function removeObjects(c,paths){if(paths.length)await storage(c,'/object/'+BUCKET,'DELETE',{prefixes:paths})}
const imageURL=(p,kind)=>'/api/houttuynia/albums?albumId='+encodeURIComponent(p.album_id)+'&photoId='+encodeURIComponent(p.id)+'&kind='+kind
async function serveImage(c,req,res){
 if(['cross-site','same-site'].includes(req.headers['sec-fetch-site']))throw err(403,'仅允许本站操作。')
 const device=readDevice(c,req,res),q=req.query||{}
 if(!['thumb','full'].includes(q.kind))throw err(400,'无效的照片类型。')
 const aid=uuid(q.albumId),pid=uuid(q.photoId)
 // One private PostgREST join instead of three sequential authorization queries.
 // Explicitly verify the returned membership, album state and ready photo again.
 let p
 try{
  const a=await first(db(c,'ht_albums',eq('id',aid)+'&'+eq('ht_members.device_id',device)+'&'+eq('ht_photos.id',pid)+'&ht_photos.status=eq.ready&select=id,deleting,ht_members!inner(device_id),ht_photos!inner(id,album_id,status)'))
  if(!a||a.id!==aid||!Array.isArray(a.ht_members)||!a.ht_members.some(m=>m.device_id===device))throw err(404,'相册不存在或你尚未加入。')
  requireActive(a)
  p=Array.isArray(a.ht_photos)?a.ht_photos.find(v=>v.id===pid&&v.album_id===aid&&v.status==='ready'):null
  if(!p)throw err(404,'照片不存在。')
 }catch(ex){
  // Schema-cache mismatch only: fall back to the original strict authorization flow.
  if(!['PGRST200','PGRST201','PGRST204'].includes(ex.upstreamCode))throw ex
  const a=await membership(c,aid,device);requireActive(a);p=await getPhoto(c,a,pid)
 }
 const headers={apikey:c.key,'User-Agent':'HouttuyniaLabServer/1.0'}
 if(!c.key.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.key
 const response=await fetch(c.url+'/storage/v1/object/authenticated/'+BUCKET+'/'+imgPath(photoPath(p,q.kind)),{method:'GET',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})
 if(!response.ok)throw err(502,'照片暂时无法加载，请稍后重试。')
 const max=q.kind==='thumb'?250000:2000000
 const size=Number(response.headers.get('content-length'))
 if(size>max)throw err(502,'照片大小异常。')
 const bytes=Buffer.from(await response.arrayBuffer())
 if(bytes.length>max||bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw err(502,'照片文件异常。')
 res.setHeader('Content-Type','image/jpeg')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 res.setHeader('Content-Length',bytes.length)
 if(q.download==='1')res.setHeader('Content-Disposition','attachment; filename="photo-'+p.id.slice(0,8)+'.jpg"')
 return res.status(200).send(bytes)
}
function readDevice(c,req,res){
 let raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||''
 const [device,sig]=raw.split('.')
 if(UUID.test(device||'')&&ct(sig,hmac(c,'device',device)))return device
 const fresh=crypto.randomUUID()
 const https=process.env.NODE_ENV==='production'||req.headers['x-forwarded-proto']==='https'
 res.setHeader('Set-Cookie',COOKIE+'='+fresh+'.'+hmac(c,'device',fresh)+'; Path=/api/houttuynia/albums; HttpOnly; SameSite=Strict; Max-Age=31536000'+(https?'; Secure':''))
 return fresh
}
async function membership(c,aid,device){
 const m=await first(db(c,'ht_members',eq('album_id',aid)+'&'+eq('device_id',device)+'&select=role'))
 if(!m)throw err(404,'相册不存在或你尚未加入。')
 const a=await first(db(c,'ht_albums',eq('id',aid)+'&select=*'))
 if(!a)throw err(404,'相册不存在或你尚未加入。')
 return {...a,role:m.role}
}
function requireOwner(a){if(a.role!=='owner')throw err(403,'只有相册管理员可以执行此操作。')}
function requireActive(a){if(a.deleting)throw err(409,'相册正在删除，请联系管理员完成操作。')}
const publicAlbum=a=>({id:a.id,name:a.name,description:a.description,created:a.created_at,cover:a.cover_id,role:a.role,deleting:a.deleting})
async function listPhotos(c,aid){return await db(c,'ht_photos',eq('album_id',aid)+'&status=eq.ready&order=created_at.desc&select=id,album_id,uploader_id,author,caption,created_at,bytes')||[]}
async function getPhoto(c,a,pid){const p=await first(db(c,'ht_photos',eq('album_id',a.id)+'&'+eq('id',pid)+'&status=eq.ready&select=*'));if(!p)throw err(404,'照片不存在。');return p}
const editable=(a,p,device)=>a.role==='owner'||p.uploader_id===device
const clientPhoto=(p,th,a,device)=>({id:p.id,albumId:p.album_id,author:p.author,caption:p.caption,created:p.created_at,thumb:th||'',full:imageURL(p,'full'),editable:editable(a,p,device)})
async function list(c,device){
 const as=await rpc(c,'ht_list_albums',{p_device:device})||[]
 return {albums:as.map(a=>({...publicAlbum(a),count:Number(a.photo_count),thumb:!a.deleting&&a.chosen_cover?imageURL({album_id:a.id,id:a.chosen_cover},'thumb'):''})),...(as.some(a=>a.role==='owner')?{usage:Number(await rpc(c,'ht_usage',{})),limit:LIMIT}:{})}
}
function jpeg(input,maxBytes,maxSide){
 if(typeof input!=='string'||input.length>Math.ceil(maxBytes/3)*4+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(input))throw err(400,'照片编码不正确。')
 const b=Buffer.from(input,'base64')
 if(b.length<10||b.length>maxBytes||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)throw err(400,'仅接受处理后的 JPEG 照片。')
 // Strip APP metadata and comment segments before the image scan; do not keep filenames or EXIF.
 const parts=[b.subarray(0,2)];let i=2, found=false
 while(i<b.length-2){
  const start=i;if(b[i++]!==255)throw err(400,'JPEG 文件无效。')
  while(b[i]===255)i++
  const marker=b[i++]
  if(i+2>b.length)throw err(400,'JPEG 文件不完整。')
  const len=b.readUInt16BE(i)
  if(len<2||i+len>b.length)throw err(400,'JPEG 文件不完整。')
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(len<8)throw err(400,'JPEG 尺寸无效。')
   const height=b.readUInt16BE(i+3),width=b.readUInt16BE(i+5)
   if(!width||!height||Math.max(width,height)>maxSide)throw err(400,'照片尺寸超过限制。')
   found=true
  }
  if(marker===0xda){if(!found)throw err(400,'JPEG 尺寸无效。');parts.push(b.subarray(start));return Buffer.concat(parts)}
  if(!(marker>=0xe0&&marker<=0xef)&&marker!==0xfe)parts.push(b.subarray(start,i+len))
  i+=len
 }
 throw err(400,'JPEG 文件无效。')
}
function verifyOrigin(req){
 const origin=req.headers.origin
 const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim()
 if(!origin||req.headers['sec-fetch-site']==='cross-site')throw err(403,'仅允许本站操作。')
 try{const u=new URL(origin);if(u.host!==host||!['https:','http:'].includes(u.protocol))throw Error();if(process.env.NODE_ENV==='production'&&u.protocol!=='https:')throw Error()}catch{throw err(403,'仅允许本站操作。')}
}
async function rate(c,req,action,device){
 const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim()
 const ok=await rpc(c,'ht_rate_limit',{p_key:hmac(c,'rate',action+':'+ip),p_max:action==='join'?20:action==='create'?10:80})
 if(!ok)throw err(429,'操作过于频繁，请十分钟后再试。')
}
export async function handle(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 try{
  if(req.method==='GET')return await serveImage(config(),req,res)
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');throw err(405,'请求方式无效。')}
  verifyOrigin(req)
  const c=config(),device=readDevice(c,req,res),b=req.body
  if(!b||typeof b!=='object'||Array.isArray(b))throw err(400,'请求格式无效。')
  const action=b.action
  if(action==='list')return res.status(200).json(await list(c,device))
  if(action==='create'||action==='admin-create'){
   await rate(c,req,'create',device)
   if(action==='admin-create'){
    if(!authorizedAdmin(req))throw err(403,'管理后台登录已失效，请重新登录。')
   }else if(!ct(b.admin,c.admin))throw err(403,'管理员口令不正确。')
   const aid=crypto.randomUUID(),nonce=crypto.randomBytes(16).toString('hex'),inv=code(c,{id:aid,invite_nonce:nonce})
   await rpc(c,'ht_create_album',{p_album:aid,p_device:device,p_name:text(b.name,40,true),p_description:text(b.description||'',160),p_nonce:nonce,p_hash:hash(inv)})
   return res.status(200).json({id:aid,code:inv})
  }
  if(action==='join'){
   await rate(c,req,action,device)
   const inv=text(b.code,40,true)
   const owner=b.admin?ct(b.admin,c.admin):false
   if(b.admin&&!owner)throw err(403,'管理员口令不正确。')
   const aid=await rpc(c,'ht_join_album',{p_hash:hash(inv),p_device:device,p_owner:owner})
   return res.status(200).json({id:aid})
  }
  const a=await membership(c,uuid(b.albumId),device)
  const aq=eq('id',a.id)
  if(action==='detail'){
   const [photos,used]=await Promise.all([a.deleting?[]:listPhotos(c,a.id),a.role==='owner'?rpc(c,'ht_usage',{}):null])
   return res.status(200).json({album:publicAlbum(a),photos:photos.map(p=>clientPhoto(p,imageURL(p,'thumb'),a,device)),...(a.role==='owner'?{usage:Number(used),limit:LIMIT}:{})})
  }
  if(action==='delete-album'){
   requireOwner(a)
   await rpc(c,'ht_begin_delete',{p_album:a.id,p_device:device})
   const ps=await db(c,'ht_photos',eq('album_id',a.id)+'&select=id,album_id')||[]
   for(let i=0;i<ps.length;i+=40)await removeObjects(c,ps.slice(i,i+40).flatMap(p=>[photoPath(p,'full'),photoPath(p,'thumb')]))
   await del(c,'ht_albums',aq)
   return res.status(200).json({ok:true})
  }
  requireActive(a)
  if(action==='invite'){requireOwner(a);return res.status(200).json({code:code(c,a)})}
  if(action==='rotate'){
   requireOwner(a);const nonce=crypto.randomBytes(16).toString('hex'),inv=code(c,{id:a.id,invite_nonce:nonce})
   await rpc(c,'ht_rotate_album',{p_album:a.id,p_device:device,p_nonce:nonce,p_hash:hash(inv)})
   return res.status(200).json({code:inv})
  }
  if(action==='edit'){requireOwner(a);await patch(c,'ht_albums',aq,{name:text(b.name,40,true),description:text(b.description||'',160)});return res.status(200).json({ok:true})}
  if(action==='leave'){await del(c,'ht_members',eq('album_id',a.id)+'&'+eq('device_id',device));return res.status(200).json({ok:true})}
  if(action==='upload-identity'){return res.status(200).json({account:await memberIdentity(req)})}
  if(action==='upload'){
   await rate(c,req,'upload',device)
   const account=await memberIdentity(req)
   if(b.accountId!==undefined&&(!account||b.accountId!==account.id))throw err(401,'账户登录状态已变化，请重新打开上传窗口。')
   const author=account?account.nickname:text(b.author,30,true)
   const original=jpeg(b.original,2000000,2400),thumb=jpeg(b.thumb,250000,600),pid=crypto.randomUUID(),p={id:pid,album_id:a.id}
   await rpc(c,'ht_reserve_photo',{p_album:a.id,p_device:device,p_photo:pid,p_author:author,p_bytes:original.length+thumb.length})
   try{
    await uploadObject(c,photoPath(p,'full'),original)
    await uploadObject(c,photoPath(p,'thumb'),thumb)
    await patch(c,'ht_photos',eq('id',pid),{status:'ready'})
   }catch(ex){try{await removeObjects(c,[photoPath(p,'full'),photoPath(p,'thumb')]);await del(c,'ht_photos',eq('id',pid))}catch{}throw ex}
   return res.status(200).json({ok:true,id:pid})
  }
  const p=await getPhoto(c,a,uuid(b.photoId)),pq=eq('id',p.id)+'&'+eq('album_id',a.id)
  if(action==='photo')return res.status(200).json({url:imageURL(p,'full')})
  if(action==='caption'){if(!editable(a,p,device))throw err(403,'只能修改自己上传的照片。');await patch(c,'ht_photos',pq,{caption:text(b.caption||'',120)});return res.status(200).json({ok:true})}
  if(action==='cover'){requireOwner(a);await patch(c,'ht_albums',aq,{cover_id:p.id});return res.status(200).json({ok:true})}
  if(action==='delete-photo'){if(!editable(a,p,device))throw err(403,'只能删除自己上传的照片。');await removeObjects(c,[photoPath(p,'full'),photoPath(p,'thumb')]);await del(c,'ht_photos',pq);if(a.cover_id===p.id)await patch(c,'ht_albums',aq,{cover_id:null});return res.status(200).json({ok:true})}
  throw err(400,'未知操作。')
 }catch(ex){if(!ex.status)console.warn('[album-cloud] request failed:',ex.name==='TimeoutError'?'timeout':'connection or runtime error');return res.status(ex.status||502).json({error:ex.status?ex.message:'云端相册暂时不可用，请稍后重试。'})}
}
export const internals={jpeg,code,verifyOrigin,readDevice,ct,hash,LIMIT}


