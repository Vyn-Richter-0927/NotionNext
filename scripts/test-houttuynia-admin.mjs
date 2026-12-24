import assert from 'node:assert/strict'
import {sessionCookie} from '../lib/houttuynia/admin-session.js'
import articles from '../pages/api/houttuynia/articles.js'
import site,{normalizeConfig} from '../pages/api/houttuynia/site.js'
process.env.HOUTTUYNIA_ADMIN_KEY='mock-admin-key-0123456789-0123456789'
process.env.HOUTTUYNIA_NOTION_TOKEN='test'
const db='00000000-0000-4000-8000-000000000001',src='00000000-0000-4000-8000-000000000002',pid='00000000-0000-4000-8000-000000000003',bid='00000000-0000-4000-8000-000000000004';
process.env.HOUTTUYNIA_NOTION_DATABASE_ID=db
process.env.HOUTTUYNIA_SITE_CONFIG_BLOCK_ID=bid
const rich=v=>[{type:'text',text:{content:v}}],opt=(...names)=>({options:names.map(name=>({name}))});
const schema={title:{type:'title'},type:{type:'select',select:opt('Post','Page')},status:{type:'select',select:opt('Draft','Published')},category:{type:'select',select:opt('生活')},tags:{type:'multi_select',multi_select:opt('日常')},summary:{type:'rich_text'},date:{type:'date'}};
let row=null,bs=[],mutations=0,siteCfg=JSON.stringify({slogans:['旧标语'],images:[],notices:[{title:'公开',body:'',date:'2026-12-25'},{title:'隐藏',published:false,date:'2026-12-25'}]});
let seq=0;const propTypes={title:'title',type:'select',status:'select',category:'select',tags:'multi_select',summary:'rich_text',date:'date'}
global.fetch=async (url,opts)=>{
 const path=new URL(url).pathname.slice(4),body=opts.body?JSON.parse(opts.body):null,m=opts.method
 const ret=x=>new Response(JSON.stringify(x),{status:200})
 if(path==='databases/'+db)return ret({data_sources:[{id:src}]})
 if(path==='data_sources/'+src)return ret({id:src,properties:schema})
 if(path==='data_sources/'+src+'/query')return ret({results:row?[row]:[],has_more:false})
 if(path==='pages'&&m==='POST'){mutations++;row={id:pid,object:'page',parent:{data_source_id:src},properties:{},created_time:'2026-12-25',last_edited_time:'v1',url:'https://notion.so/test'};for(let [k,v] of Object.entries(body.properties))row.properties[k]={type:propTypes[k],...v};bs=body.children.map(x=>({...x,id:bid,last_edited_time:'1'}));return ret(row)}
 if(path==='pages/'+pid){if(m==='PATCH'){mutations++;for(let [k,v] of Object.entries(body.properties))row.properties[k]={type:propTypes[k],...v};row.last_edited_time='v'+(++seq+1)}return ret(row)}
 if(path==='blocks/'+pid+'/children'){if(m==='PATCH'){mutations++;bs.push(...body.children.map(x=>({...x,id:'00000000-0000-4000-8000-000000000005',last_edited_time:'2'})))}return ret({results:bs,has_more:false})}
 if(path==='blocks/'+bid){if(m==='PATCH'&&body.paragraph){mutations++;bs[0].paragraph=body.paragraph;bs[0].last_edited_time='2';return ret(bs[0])}if(m==='PATCH'){siteCfg=body.code.rich_text.map(x=>x.text.content).join('')}return ret({type:'code',code:{rich_text:rich(siteCfg)}})}
 throw Error('unexpected '+path)
}
async function invoke(handler,body,key=process.env.HOUTTUYNIA_ADMIN_KEY,method='POST',origin='https://example.org',cookie=''){
 let status,data;const req={method,body,headers:{origin,host:'example.org',cookie,authorization:'Bearer '+key,'sec-fetch-site':'same-origin'}}
 await handler(req,{setHeader(){},status(s){status=s;return this},json(v){data=v;return this},end(){}})
 return {status,data}
}
assert.equal((await invoke(articles,{action:'list'},'wrong')).status,401)
assert.equal((await invoke(articles,{action:'list'},undefined,'POST','https://evil.org')).status,403)
assert.equal(mutations,0)
assert.equal((await invoke(articles,{action:'list'})).status,200)
let a={title:'测试',category:'生活',tags:'日常',summary:'',date:'2026-12-25',blocks:[{type:'p',text:'段落'}]}
assert.equal((await invoke(articles,{action:'save',article:a,status:'draft'})).status,200)
assert.equal(row.properties.status.select.name,'Draft')
let read=await invoke(articles,{action:'read',id:pid});assert.equal(read.status,200)
a=read.data.article;a.blocks[0].text='改后正文';assert.equal((await invoke(articles,{action:'save',article:a,status:'published'})).status,200);assert.equal(row.properties.status.select.name,'Published');assert.equal(bs[0].paragraph.rich_text[0].text.content,'改后正文')
assert.equal((await invoke(articles,{action:'save',article:a,status:'draft'})).status,409)
let fresh=(await invoke(articles,{action:'read',id:pid})).data.article;fresh.blocks=[];assert.equal((await invoke(articles,{action:'save',article:fresh,status:'draft'})).status,409)
row.properties.password={type:'rich_text',rich_text:rich('secret')};assert.equal((await invoke(articles,{action:'read',id:pid})).status,403)
let r=await invoke(site,{},undefined,'GET');assert.equal(r.status,200);assert.deepEqual(r.data.config.notices.map(x=>x.title),['公开']);assert.equal(normalizeConfig({notices:[{title:'旧'}]}).notices[0].published,true)
let sr=await invoke(site,{action:'read'});assert.equal(sr.data.config.notices.length,2)
let next=sr.data.config;next.modules.tools=false;r=await invoke(site,{action:'save',revision:sr.data.revision,config:next});assert.equal(r.status,200);assert.equal(r.data.config.modules.tools,false)
console.log('PASS authentication, origin, Notion draft/publish, edit, conflict, protected page, draft notice remains private, settings compatibility')

const cookie=sessionCookie(true).header.split(';')[0]
assert.equal((await invoke(articles,{action:'list'},'', 'POST','https://example.org',cookie)).status,200)
assert.equal((await invoke(site,{action:'read'},'', 'POST','https://example.org',cookie)).status,200)
assert.equal((await invoke(site,{action:'read'},'', 'POST','https://evil.org',cookie)).status,403)
console.log('PASS signed session for article and site management')
