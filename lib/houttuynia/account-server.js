import {createHash,createHmac,randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {authorizedAdmin,sameOrigin} from './admin-session.js'
const derive=promisify(scrypt), COOKIE='__Host-ht_member_session', AGE=30*86400
const err=(status,message)=>Object.assign(Error(message),{status})
const sha=v=>createHash('sha256').update(v).digest('hex')
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const userFields='id,username,nickname,avatar_id,enabled,created_at'
const eq=(k,v)=>k+'=eq.'+encodeURIComponent(v)
function cfg(){const url=(process.env.SUPABASE_URL||'').trim(),key=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim(),secret=process.env.ALBUM_SESSION_SECRET||''
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)||!key||secret.length<32)throw err(503,'账户服务尚未配置。')
 return {url:url.replace(/\/$/,''),key,secret}}
async function request(c,path,method='GET',body){
 const headers={apikey:c.key,'User-Agent':'HouttuyniaAccountServer/1.0'}
 if(!c.key.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.key
 if(body!==undefined)headers['Content-Type']='application/json'
 const r=await fetch(c.url+'/rest/v1/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)})
 let d;try{d=await r.json()}catch{}
 if(!r.ok){const msg=String(d?.message||'')
  if(['PGRST205','PGRST202','42P01','42883'].includes(d?.code))throw err(503,'账户数据库尚未初始化，请联系管理员。')
  if(d?.code==='23505')throw err(409,'该用户名已被使用。')
  for(const [tag,status,notice] of [['ACCOUNT_LIMIT',409,'注册人数已达上限。'],['INVALID_INVITE',400,'注册邀请码无效、已用完或已过期。'],['ACCOUNT_DENIED',401,'登录状态已失效，请重新登录。'],['ACCOUNT_MISSING',404,'账户不存在。'],['INVITE_LIMIT',409,'有效邀请码已达上限。']])if(msg.includes(tag))throw err(status,notice)
  throw err(502,'账户服务暂时不可用，请稍后重试。')
 }
 return d
}
const rpc=(c,n,body)=>request(c,'rpc/'+n,'POST',body)
const table=(c,n,q='',method='GET',body)=>request(c,n+(q?'?'+q:''),method,body)
const first=async p=>(await p)?.[0]||null
const publicProfile=u=>({id:u.id,username:u.username,nickname:u.nickname,avatarId:u.avatar_id,createdAt:u.created_at,enabled:u.enabled})
function username(v){if(typeof v!=='string'||!/^[a-z0-9_]{3,24}$/.test(v.trim().toLowerCase()))throw err(400,'用户名需为 3–24 位字母、数字或下划线。');return v.trim().toLowerCase()}
function nickname(v){if(typeof v!=='string'||Array.from(v.trim()).length<1||Array.from(v.trim()).length>16)throw err(400,'昵称需为 1–16 字。');return v.trim()}
function pass(v,create=false){if(typeof v!=='string'||Buffer.byteLength(v)>256||(create&&v.length>128)||Array.from(v).length<(create?6:1))throw err(400,create?'密码至少 6 位，最多 128 位且不能超过 256 字节。':'请输入正确的密码。');if(create&&(/^(.)\1{5,}$/u.test(v)||/^(123456|654321|1234567|12345678|123456789|1234567890|password|qwerty|abc123|112233|111222|000000|123123|666666|888888|5201314)$/i.test(v)))throw err(400,'密码过于简单，请换一个不容易猜到的密码。');return v}
const params={N:131072,r:8,p:1,maxmem:192*1024*1024}
async function makeHash(p){const salt=randomBytes(16);const h=await derive(p,salt,32,params);return 'scrypt1$'+salt.toString('hex')+'$'+h.toString('hex')}
const fakeHash='scrypt1$'+'0'.repeat(32)+'$'+'0'.repeat(64)
async function checkHash(p,h){if(typeof h!=='string'||!/^scrypt1\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(h))h=fakeHash;const [,salt,expected]=h.split('$');const actual=await derive(p,Buffer.from(salt,'hex'),32,params);return timingSafeEqual(actual,Buffer.from(expected,'hex'))}
function token(req){const cookies=String(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(COOKIE+'='));if(cookies.length!==1)return null;const v=cookies[0].slice(COOKIE.length+1);return /^[A-Za-z0-9_-]{43}$/.test(v)?v:null}
function cookie(res,v,age=AGE){res.setHeader('Set-Cookie',COOKIE+'='+v+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age)}
async function signed(c,req){const t=token(req);if(!t)return null
 const s=await first(table(c,'ht_account_sessions',eq('token_hash',sha(t))+'&expires_at=gt.'+encodeURIComponent(new Date().toISOString())+'&select=account_id,ht_accounts!inner('+userFields+',password_hash)'))
 return s?.ht_accounts?.enabled?s.ht_accounts:null
}
// A read-only identity bridge for legacy tools; never exposes credentials or session tokens.
export async function memberIdentity(req){if(!token(req))return null;const u=await signed(cfg(),req);return u?{id:u.id,nickname:u.nickname}:null}
async function issue(c,res,u){const t=randomBytes(32).toString('base64url');await rpc(c,'ht_account_issue_session',{p_account:u.id,p_hash:sha(t),p_password_hash:u.password_hash});cookie(res,t);return {account:publicProfile(u)}}
async function rate(c,req,kind,name){
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim().slice(0,100)
 const h=v=>createHmac('sha256',c.secret).update('account-rate\0'+v).digest('hex')
 for(const [key,limit] of [['global:'+kind,120],[kind+':ip:'+h(ip),12],[kind+':user:'+h(name),kind==='login'?5:8]])if(!await rpc(c,'ht_account_rate_check',{p_bucket:key,p_limit:limit}))throw err(429,'操作过于频繁，请稍后重试。')
}
async function requireMember(c,req){const u=await signed(c,req);if(!u)throw err(401,'请先登录。');return u}
function id(v){if(typeof v!=='string'||!UUID.test(v))throw err(400,'编号无效。');return v}
function inviteHash(v){if(typeof v!=='string'||!/^LAB-[A-F0-9]{32}$/.test(v.trim().toUpperCase()))throw err(400,'请输入有效的注册邀请码。');return sha(v.trim().toUpperCase())}
async function admin(c,req,b){
 if(!authorizedAdmin(req))throw err(403,'需要管理员权限。')
 if(b.action==='admin-list'){const [users,invites]=await Promise.all([table(c,'ht_accounts','select='+userFields+'&order=created_at.desc&limit=100'),table(c,'ht_account_invites','select=id,label,max_uses,used_count,expires_at,revoked,created_at&order=created_at.desc&limit=100')]);return {accounts:users.map(publicProfile),invites,limit:100}}
 if(b.action==='admin-create-invite'){const uses=Number(b.uses),days=Number(b.days);if(!Number.isInteger(uses)||uses<1||uses>20||!Number.isInteger(days)||days<1||days>30||typeof b.label!=='string'||Array.from(b.label).length>40)throw err(400,'请输入有效的次数、期限和备注。')
 const code='LAB-'+randomBytes(16).toString('hex').toUpperCase();await rpc(c,'ht_account_create_invite',{p_id:randomUUID(),p_hash:sha(code),p_label:b.label.trim(),p_uses:uses,p_days:days});return {code}}
 if(b.action==='admin-revoke-invite'){await table(c,'ht_account_invites',eq('id',id(b.id)),'PATCH',{revoked:true});return {ok:true}}
 if(b.action==='admin-set-enabled'){if(typeof b.enabled!=='boolean')throw err(400,'状态无效。');await rpc(c,'ht_account_set_enabled',{p_account:id(b.id),p_enabled:b.enabled});return {ok:true}}
 throw err(400,'未知操作。')
}
export async function handle(req,res){
 res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff')
 try{
 if(req.method!=='POST')throw err(405,'仅支持 POST。')
 if(!sameOrigin(req))throw err(403,'仅允许本站操作。')
 const b=req.body;if(!b||typeof b.action!=='string')throw err(400,'请求无效。');const c=cfg()
 if(b.action.startsWith('admin-'))return res.status(200).json(await admin(c,req,b))
 if(b.action==='status'){await table(c,'ht_accounts','select=id&limit=1');const u=await signed(c,req);return res.status(200).json({account:u?publicProfile(u):null})}
 if(b.action==='register'){
 const name=username(b.username),nick=nickname(b.nickname),p=pass(b.password,true);await rate(c,req,'register',name);const ih=inviteHash(b.invite),hash=await makeHash(p),accountId=randomUUID()
 await rpc(c,'ht_account_register',{p_id:accountId,p_username:name,p_nickname:nick,p_password_hash:hash,p_invite_hash:ih})
 const u=await first(table(c,'ht_accounts',eq('id',accountId)+'&select='+userFields+',password_hash'));if(!u)throw err(502,'注册已提交，请尝试登录。')
 return res.status(200).json(await issue(c,res,u))}
 if(b.action==='login'){const name=username(b.username),p=pass(b.password);await rate(c,req,'login',name);const u=await first(table(c,'ht_accounts',eq('username',name)+'&select='+userFields+',password_hash'));const valid=await checkHash(p,u?.password_hash||fakeHash)
 if(!u||!valid||!u.enabled)throw err(401,'用户名或密码不正确，或账户不可用。')
 return res.status(200).json(await issue(c,res,u))}
 if(b.action==='logout'){const t=token(req);if(t)await table(c,'ht_account_sessions',eq('token_hash',sha(t)),'DELETE');cookie(res,'',0);return res.status(200).json({ok:true})}
 const u=await requireMember(c,req)
 if(b.action==='profile'){const nick=nickname(b.nickname);if(b.avatarId!==undefined&&b.avatarId!=='default')throw err(400,'头像暂不可用。');await table(c,'ht_accounts',eq('id',u.id)+'&enabled=eq.true','PATCH',{nickname:nick});return res.status(200).json({account:publicProfile({...u,nickname:nick})})}
 if(b.action==='change-password'){await rate(c,req,'password',u.username);const old=pass(b.oldPassword),next=pass(b.newPassword,true);if(!await checkHash(old,u.password_hash))throw err(401,'原密码不正确。');const hash=await makeHash(next);await rpc(c,'ht_account_change_password',{p_account:u.id,p_old_hash:u.password_hash,p_new_hash:hash});cookie(res,'',0);return res.status(200).json({ok:true})}
 throw err(400,'未知操作。')
 }catch(e){return res.status(e.status||502).json({error:e.status?e.message:'账户服务暂时不可用，请稍后重试。'})}
}
