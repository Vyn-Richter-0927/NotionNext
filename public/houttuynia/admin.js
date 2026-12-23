const $=s=>document.querySelector(s)
let secret='',revision='',notices=[],busy=false
const message=s=>$('#status').textContent=s
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
async function request(action,extra={}) {
 const res=await fetch('/api/houttuynia/site',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret},body:JSON.stringify({action,...extra}),cache:'no-store',credentials:'same-origin'})
 let data;try{data=await res.json()}catch{throw Error('服务暂时不可用，请稍后重试')}
 if(!res.ok)throw Error(data.error||'请求失败')
 return data
}
function render(){
 $('#notices').innerHTML=notices.length?notices.map((n,i)=>'<div class="notice" data-index="'+i+'"><div class="row"><div><label>标题<input data-field="title" maxlength="80" value="'+esc(n.title)+'" required></label></div><div><label>日期<input data-field="date" type="date" value="'+esc(n.date)+'"></label></div></div><label>简短内容<textarea data-field="body" maxlength="300" rows="2">'+esc(n.body)+'</textarea></label><label>详情链接（可不填）<input maxlength="1500" data-field="href" value="'+esc(n.href)+'" placeholder="HTTPS 或 /article/…"></label><div class="toolbar"><label class="check"><input type="checkbox" data-field="pinned" '+(n.pinned?'checked':'')+'>置顶</label><button type="button" class="delete" data-remove="'+i+'">删除</button></div></div>').join(''):'<p class="hint">暂时没有公告。</p>'
 $('#add').disabled=notices.length>=20
}
function load(data){revision=data.revision;$('#slogans').value=data.config.slogans.join('\n');$('#images').value=data.config.images.join('\n');notices=data.config.notices;render()}
function setBusy(value){busy=value;$('#save').disabled=value;$('#logout').disabled=value;$('#login-form button').disabled=value}
$('#login-form').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;secret=$('#key').value;setBusy(true);message('正在验证…')
 try{load(await request('read'));$('#key').value='';$('#login').hidden=true;$('#editor').hidden=false;message('已登录。')}catch(err){secret='';message(err.message)}finally{setBusy(false)}
})
$('#logout').onclick=()=>{secret='';revision='';notices=[];$('#slogans').value='';$('#images').value='';$('#notices').innerHTML='';$('#editor').hidden=true;$('#login').hidden=false;message('已退出登录。')}
$('#add').onclick=()=>{if(notices.length>=20)return;notices.unshift({title:'',body:'',date:today(),pinned:false,href:''});render();$('#notices input')?.focus()}
$('#notices').addEventListener('input',e=>{const field=e.target.dataset.field,index=Number(e.target.closest('[data-index]')?.dataset.index);if(field&&notices[index])notices[index][field]=e.target.type==='checkbox'?e.target.checked:e.target.value})
$('#notices').addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(!b)return;if(confirm('从草稿中删除这条公告？保存后才会正式生效。')){notices.splice(Number(b.dataset.remove),1);render()}})
const lines=id=>$(id).value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
function validUrl(v){if(/^\/(?!\/)/.test(v)&&!/[\\\u0000-\u0020]/.test(v))return true;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
$('#save').onclick=async()=>{
 if(busy)return
 const slogans=lines('#slogans'),images=lines('#images')
 if(slogans.length>12||slogans.some(s=>Array.from(s).length>80))return message('标语最多 12 条，每条 80 字。')
 if(images.length>8||images.some(v=>v.length>1500||!validUrl(v)))return message('图片必须是有效 HTTPS 链接或本站路径，最多 8 张。')
 if(notices.some(n=>!n.title.trim()||(n.href&&!validUrl(n.href))))return message('请填写每条公告标题，并检查链接格式。')
 setBusy(true);message('正在保存…');$('#editor').inert=true
 try{load(await request('save',{revision,config:{slogans,images,notices}}));message('已保存并发布。访客重新加载首页即可看到。')}catch(err){message(err.message)}finally{$('#editor').inert=false;setBusy(false)}
}
