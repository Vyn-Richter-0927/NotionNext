import assert from 'node:assert/strict'
import {test} from 'node:test'
import session from '../pages/api/houttuynia/session.js'
import {sessionInfo,authorizedAdmin,sessionCookie} from '../lib/houttuynia/admin-session.js'
const key='test-admin-only-1234567890abcdefghij'
process.env.HOUTTUYNIA_ADMIN_KEY=key
const headers={host:'example.org',origin:'https://example.org','sec-fetch-site':'same-origin'}
function req(cookie='',other={}){return {headers:{...headers,cookie,...other}}}
function invoke(body,cookie='',other={},method='POST'){
 let status,data,out={}
 session({...req(cookie,other),method,body},{setHeader(k,v){out[k]=v},status(s){status=s;return this},json(d){data=d;return this}})
 return {status,data,out}
}
test('login, status, correct flags, logout and expiry',()=>{
 assert.equal(invoke({action:'login',key:'wrong'}).status,401)
 assert.equal(invoke({action:'login',key},{},{origin:'https://evil.org'}).status,403)
 const s=invoke({action:'login',key,remember:true})
 assert.equal(s.status,200);assert.match(s.out['Set-Cookie'],/Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800$/)
 assert.ok(!s.out['Set-Cookie'].includes(key));assert.ok(!JSON.stringify(s.data).includes(key))
 const cookie=s.out['Set-Cookie'].split(';')[0]
 assert.equal(invoke({action:'status'},cookie).status,200)
 assert.ok(authorizedAdmin(req(cookie)))
 assert.ok(!authorizedAdmin(req(cookie,{origin:'https://evil.org'})))
 assert.ok(!authorizedAdmin(req(cookie,{origin:undefined})))
 assert.ok(!authorizedAdmin(req(cookie+'; '+cookie)))
 assert.ok(!authorizedAdmin(req(cookie.replace(/.$/,c=>c==='a'?'b':'a'))))
 assert.equal(sessionInfo(req(cookie),s.data.expiresAt/1000),null)
 assert.equal(invoke({action:'logout'},cookie).status,200)
 assert.match(invoke({action:'logout'},cookie).out['Set-Cookie'],/Max-Age=0$/)
 assert.equal(invoke({action:'status'}).status,401)
 const short=sessionCookie(false,100)
 assert.ok(!short.header.includes('Max-Age'))
 assert.equal(short.expiresAt,(100+8*3600)*1000)
 process.env.HOUTTUYNIA_ADMIN_KEY=key+'rotated'
 assert.equal(invoke({action:'status'},cookie).status,401)
 process.env.HOUTTUYNIA_ADMIN_KEY=key
})
