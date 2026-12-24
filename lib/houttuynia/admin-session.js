import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
const COOKIE='__Host-ht_admin_session'
const WEEK=7*24*60*60, SHORT=8*60*60
const digest=v=>createHash('sha256').update(v).digest()
const key=()=>process.env.HOUTTUYNIA_ADMIN_KEY||''
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(digest(a),digest(b))
export function sameOrigin(req){
 try{
  const u=new URL(req.headers.origin),host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim()
  return u.host===host&&req.headers['sec-fetch-site']!=='cross-site'&&['https:','http:'].includes(u.protocol)&&(process.env.NODE_ENV!=='production'||u.protocol==='https:')
 }catch{return false}
}
const sign=(v,k)=>createHmac('sha256',k).update('houttuynia-admin-session-v1\0'+v).digest('base64url')
export function validAdminKey(value){const k=key();return k.length>=32&&same(value,k)}
export function sessionInfo(req,now=Math.floor(Date.now()/1000)){
 if(!sameOrigin(req))return null
 const k=key();if(k.length<32)return null
 const matches=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='))
 if(matches.length!==1)return null
 const token=matches[0].slice(COOKIE.length+1)
 if(!/^v1\.[0-9]{1,12}\.[a-f0-9]{32}\.[A-Za-z0-9_-]{43}$/.test(token))return null
 const [v,exp,nonce,sig]=token.split('.'),expiry=Number(exp)
 if(expiry<=now||expiry>now+WEEK||!same(sig,sign([v,exp,nonce].join('.'),k)))return null
 return {expiresAt:expiry*1000}
}
export function authorizedAdmin(req){
 if(!sameOrigin(req))return false
 const auth=req.headers.authorization
 return (typeof auth==='string'&&auth.startsWith('Bearer ')&&validAdminKey(auth.slice(7)))||!!sessionInfo(req)
}
export function sessionCookie(remember, now=Math.floor(Date.now()/1000)){
 const k=key();if(k.length<32)throw Error('Admin key is not configured')
 const age=remember?WEEK:SHORT,body='v1.'+(now+age)+'.'+randomBytes(16).toString('hex')
 return {header:COOKIE+'='+body+'.'+sign(body,k)+'; Path=/; Secure; HttpOnly; SameSite=Strict'+(remember?'; Max-Age='+age:''),expiresAt:(now+age)*1000}
}
export const clearCookie=()=>COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'
