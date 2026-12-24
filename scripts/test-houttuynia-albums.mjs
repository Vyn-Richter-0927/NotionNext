// Mocked Supabase REST contract checks; no cloud credentials or real requests needed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handle,internals } from '../lib/houttuynia/album-server.js'
import crypto from 'node:crypto'
import {sessionCookie} from '../lib/houttuynia/admin-session.js'
process.env.SUPABASE_URL='https://test-project.supabase.co'
process.env.SUPABASE_SECRET_KEY='sb_secret_mock_not_real'
process.env.ALBUM_SESSION_SECRET='test-only-secret-not-used-in-production-123456789'
process.env.ALBUM_ADMIN_CODE='mock-admin-code-not-real-123456789'
const albums=[],members=[],photos=[],objects=new Map()
const json=(data,status=200)=>new Response(data===null?null:JSON.stringify(data),{status,headers:{'content-type':'application/json'}})
const no=message=>json({message},400)
const eq=(u,key)=>u.searchParams.get(key)?.replace(/^eq\./,'')
function match(u,row){for(let [key,v] of u.searchParams){if(v.startsWith('eq.')&&String(row[key])!==v.slice(3))return false}return true}
globalThis.fetch=async (url,opt)=>{
 const u=new URL(url),path=u.pathname,method=opt.method,body=opt.body===undefined?undefined:Buffer.isBuffer(opt.body)?opt.body:JSON.parse(opt.body)
 assert.equal(u.origin,'https://test-project.supabase.co')
 assert.equal(opt.headers.apikey,'sb_secret_mock_not_real')
 if(path.startsWith('/rest/v1/rpc/')){
  const fn=path.split('/').at(-1)
  if(fn==='ht_rate_limit')return json(true)
  if(fn==='ht_usage')return json(photos.reduce((sum,p)=>sum+p.bytes,0))
  if(fn==='ht_create_album'){albums.push({id:body.p_album,name:body.p_name,description:body.p_description,invite_nonce:body.p_nonce,invite_hash:body.p_hash,created_at:new Date().toISOString(),cover_id:null,deleting:false});members.push({album_id:body.p_album,device_id:body.p_device,role:'owner'});return json(null)}
  if(fn==='ht_list_albums')return json(members.filter(m=>m.device_id===body.p_device).map(m=>{const a=albums.find(a=>a.id===m.album_id),p=photos.filter(p=>p.album_id===a.id&&p.status==='ready');return {...a,role:m.role,photo_count:p.length,chosen_cover:a.cover_id||p[0]?.id||null}}))
  if(fn==='ht_join_album'){const a=albums.find(a=>a.invite_hash===body.p_hash&&!a.deleting);if(!a)return no('INVALID_INVITE');let m=members.find(m=>m.album_id===a.id&&m.device_id===body.p_device);if(!m)members.push({album_id:a.id,device_id:body.p_device,role:body.p_owner?'owner':'member'});else if(body.p_owner)m.role='owner';return json(a.id)}
  if(fn==='ht_reserve_photo'){if(!members.some(m=>m.album_id===body.p_album&&m.device_id===body.p_device))return no('NOT_ALLOWED');photos.push({id:body.p_photo,album_id:body.p_album,uploader_id:body.p_device,author:body.p_author,caption:'',bytes:body.p_bytes,status:'pending',created_at:new Date().toISOString()});return json(null)}
  if(fn==='ht_rotate_album'){const a=albums.find(a=>a.id===body.p_album);a.invite_nonce=body.p_nonce;a.invite_hash=body.p_hash;for(let i=members.length-1;i>=0;i--)if(members[i].album_id===a.id&&members[i].role==='member')members.splice(i,1);return json(null)}
  if(fn==='ht_begin_delete'){const a=albums.find(a=>a.id===body.p_album);a.deleting=true;return json(null)}
 }
 if(path.startsWith('/rest/v1/')){
  const t=path.split('/').at(-1), rows={ht_albums:albums,ht_members:members,ht_photos:photos}[t];assert.ok(rows,t)
  if(method==='GET'&&t==='ht_albums'&&u.searchParams.get('select')?.includes('ht_photos!inner')){
    const aid=eq(u,'id'),device=eq(u,'ht_members.device_id'),pid=eq(u,'ht_photos.id')
    const a=albums.find(a=>a.id===aid),ms=members.filter(m=>m.album_id===aid&&m.device_id===device),ps=photos.filter(p=>p.album_id===aid&&p.id===pid&&p.status==='ready')
    return json(a&&ms.length&&ps.length?[{id:a.id,deleting:a.deleting,ht_members:ms,ht_photos:ps}]:[])
  }
  if(method==='GET')return json(rows.filter(r=>match(u,r)))
  if(method==='PATCH'){const selected=rows.filter(r=>match(u,r));selected.forEach(r=>Object.assign(r,body));return json(selected)}
  if(method==='DELETE'){
    for(let i=rows.length-1;i>=0;i--)if(match(u,rows[i])){const r=rows[i];rows.splice(i,1);if(t==='ht_albums'){for(const child of [members,photos])for(let j=child.length-1;j>=0;j--)if(child[j].album_id===r.id)child.splice(j,1)}}
    return json(null)
  }
 }
 const base='/storage/v1/object/',bucket='houttuynia-private-albums'
 if(path.startsWith(base+'authenticated/'+bucket+'/')&&method==='GET'){const bytes=objects.get(path.slice((base+'authenticated/'+bucket+'/').length));return bytes?new Response(bytes,{headers:{'content-type':'image/jpeg','content-length':String(bytes.length)}}):no('missing')}
 if(path.startsWith(base+bucket+'/')&&method==='POST'){objects.set(path.slice((base+bucket+'/').length),body);return json({Key:'mock'})}
 if(path===base+bucket&&method==='DELETE'){body.prefixes.forEach(p=>objects.delete(p));return json([])}
 throw Error('unexpected mock '+method+' '+path)
}
function client(adminCookie=''){
 let cookie=''
 return {async image(url,site='same-origin'){
  let status,data,headers={}
  const query=Object.fromEntries(new URL(url,'http://localhost:4000').searchParams)
  await handle({method:'GET',headers:{host:'localhost:4000',cookie,'sec-fetch-site':site},query},{setHeader:(k,v)=>headers[k]=v,status(n){status=n;return this},json(v){data=v;return this},send(v){data=v;return this}})
  assert.match(headers['Cache-Control'],/no-store/)
  return {status,data,headers}
 },async call(action,fields={},origin='http://localhost:4000',auth=''){
  let status,data,headers={}
  const req={method:'POST',headers:{host:'localhost:4000',origin,cookie:[cookie,adminCookie].filter(Boolean).join('; '),'sec-fetch-site':'same-origin',authorization:auth},body:{action,...fields},socket:{remoteAddress:'127.0.0.1'}}
  const res={setHeader:(k,v)=>headers[k]=v,status(n){status=n;return this},json(v){data=v;return this}}
  await handle(req,res)
  if(headers['Set-Cookie'])cookie=headers['Set-Cookie'].split(';')[0]
  assert.match(headers['Cache-Control'],/no-store/)
  return {status,data,headers}
 },get cookie(){return cookie}}
}
// Minimal JPEG structure including EXIF-like APP1 bytes; server strips the APP segment and checks dimensions.
const jpeg=Buffer.from([0xff,0xd8,0xff,0xe1,0,8,69,88,73,70,0,0,0xff,0xc0,0,11,8,0,1,0,1,1,1,0x11,0,0xff,0xda,0,8,1,1,0,0,63,0,0,0xff,0xd9])
test('private invite flow, role checks, image normalization and revocation',async()=>{
 const owner=client(),friend=client(),outsider=client()
 const first=await outsider.call('list')
 assert.deepEqual(first.data.albums,[]);assert.match(first.headers['Set-Cookie'],/HttpOnly/);assert.match(first.headers['Set-Cookie'],/SameSite=Strict/)
 assert.equal((await outsider.call('list',{},'https://untrusted.example')).status,403)
 assert.equal((await owner.call('create',{name:'test',admin:'wrong'})).status,403)
 const c=await owner.call('create',{name:'test',description:'',admin:process.env.ALBUM_ADMIN_CODE})
 assert.equal(c.status,200);const aid=c.data.id,inv=c.data.code;assert.equal(inv.length,24)
 assert.equal((await outsider.call('detail',{albumId:aid})).status,404)
 assert.equal((await friend.call('join',{code:'wrong'})).status,409)
 assert.equal((await friend.call('join',{code:inv})).status,200)
 assert.equal((await friend.call('invite',{albumId:aid})).status,403)
 assert.equal((await friend.call('edit',{albumId:aid,name:'bad'})).status,403)
 assert.equal((await friend.call('delete-album',{albumId:aid})).status,403)
 const u=await friend.call('upload',{albumId:aid,author:'friend',original:jpeg.toString('base64'),thumb:jpeg.toString('base64')})
 assert.equal(u.status,200);let pid=u.data.id
 assert.equal(objects.size,2);for(const v of objects.values())assert.ok(!v.includes(Buffer.from('EXIF')))
 assert.equal((await outsider.call('photo',{albumId:aid,photoId:pid})).status,404)
 const other=client();assert.equal((await other.call('join',{code:inv})).status,200);assert.equal((await other.call('caption',{albumId:aid,photoId:pid,caption:'bad'})).status,403);assert.equal((await other.call('delete-photo',{albumId:aid,photoId:pid})).status,403)
 assert.equal((await friend.call('caption',{albumId:aid,photoId:pid,caption:'memo'})).status,200)
 const detail=await owner.call('detail',{albumId:aid});assert.equal(detail.data.photos[0].caption,'memo');assert.equal(detail.data.photos[0].editable,true);assert.ok(!('uploader_id' in detail.data.photos[0]))
 const img=(await friend.call('photo',{albumId:aid,photoId:pid})).data.url
 assert.match(img,/^\/api\/houttuynia\/albums\?/)
 assert.match(detail.data.photos[0].thumb,/^\/api\/houttuynia\/albums\?/);assert.equal(detail.data.photos[0].full,img);assert.equal((await outsider.image(detail.data.photos[0].thumb)).status,404)
 assert.equal((await outsider.image(img)).status,404)
 assert.equal((await friend.image(img,'cross-site')).status,403)
 const read=await friend.image(img);assert.equal(read.status,200);assert.equal(read.headers['Content-Type'],'image/jpeg');assert.ok(Buffer.isBuffer(read.data))
 assert.match((await friend.image(img+'&download=1')).headers['Content-Disposition'],/^attachment/)
 const rotation=await owner.call('rotate',{albumId:aid});assert.equal(rotation.status,200);assert.notEqual(rotation.data.code,inv)
 assert.equal((await friend.call('detail',{albumId:aid})).status,404)
 assert.equal((await friend.image(img)).status,404)
 assert.equal((await friend.call('join',{code:inv})).status,409)
 assert.equal((await friend.call('join',{code:rotation.data.code})).status,200)
 assert.equal((await owner.call('delete-album',{albumId:aid})).status,200);assert.equal(objects.size,0)
 assert.deepEqual((await friend.call('list')).data.albums,[])
})
test('JPEG metadata removes APP1, rejects invalid and over-limit size',()=>{
 const cleaned=internals.jpeg(jpeg.toString('base64'),2000000,2400)
 assert.ok(!cleaned.includes(Buffer.from('EXIF')))
 assert.throws(()=>internals.jpeg('abc',100,600))
 assert.throws(()=>internals.jpeg(jpeg.toString('base64'),4,600))
})

test('admin create uses site key but never grants access on other devices',async()=>{process.env.HOUTTUYNIA_ADMIN_KEY='mock-site-admin-key-01234567890123456789';const a=client(),outside=client();assert.equal((await a.call('admin-create',{name:'test'})).status,403);assert.equal((await a.call('admin-create',{name:'test'},'http://localhost:4000','Bearer wrong')).status,403);const c=await a.call('admin-create',{name:'test'},'http://localhost:4000','Bearer '+process.env.HOUTTUYNIA_ADMIN_KEY);assert.equal(c.status,200);assert.ok(c.data.code);assert.equal((await outside.call('detail',{albumId:c.data.id})).status,404);assert.equal((await a.call('detail',{albumId:c.data.id})).data.album.role,'owner')})

test('signed admin session grants creation, not friend album access',async()=>{
 const a=client(sessionCookie(true).header.split(';')[0]);const other=client()
 const c=await a.call('admin-create',{name:'session test'});assert.equal(c.status,200)
 assert.equal((await other.call('detail',{albumId:c.data.id})).status,404)
 assert.equal((await other.call('admin-create',{name:'no'})).status,403)
 assert.equal((await a.call('detail',{albumId:c.data.id})).data.album.role,'owner')
})
