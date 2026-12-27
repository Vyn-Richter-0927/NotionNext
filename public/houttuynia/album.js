/* Shared album client. Photos and access permissions are served by the same-origin backend. */
const ALBUM=(()=>{
 const $=s=>document.querySelector(s)
 const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const dt=v=>new Date(v).toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'})
 let active=null,album=null,photos=[],sort='new',version=0,feedback='',busy=false,photoIndex=0,photoURL='',photoVersion=0,usage=null,limit=800000000,refreshedAt=0,knownAlbums=[],thumbObserver=null,account=null,migrationReady=false,legacy=[],settingsData=null
 let interaction=null,replyTarget=null,commentAttempt=null,socialBusy=false
 const inApp=()=>!!document.querySelector('.friends-app')
 const root=()=>'<div id="album-root" class="album-root">'+loadingShell(false)+'</div>'
 const host=()=>$('#album-root')
 const api=async(action,fields={})=>{
   const res=await fetch('/api/houttuynia/albums',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...(action==='list'?{v2:true}:migrationReady?{v2:true,expectedAccount:account?.id||null}:{}),...fields})})
   let data;try{data=await res.json()}catch{throw Error('云端相册暂时不可用。')}
   if(!res.ok)throw Error(data.error||'操作未完成，请重试。')
   return data
 }
 const say=t=>{feedback=t;let x=$('#album-feedback');if(x)x.textContent=t}
 const thumb=src=>src?'<img data-thumb="'+e(src)+'" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer">':'<div class="album-empty-art" aria-hidden="true"><span>▧</span></div>'
 const loadingShell=detail=>'<div class="album-head">'+(detail?'<div><button class="plain album-back" data-album="back">‹ 所有相册</button><h1>'+e(knownAlbums.find(a=>a.id===active)?.name||'共享相册')+'</h1></div>':'<div><h1>共享相册</h1><p class="muted">保存共同的回忆。</p></div><div class="album-actions"><button class="secondary" data-album="join">加入相册</button><button class="primary" data-album="new">＋ 创建相册</button></div>')+'</div><p class="muted" role="status">正在加载'+(detail?'照片':'相册')+'…</p><div class="album-list" aria-hidden="true">'+Array.from({length:3},()=>'<div class="album-skeleton"><div class="album-cover"></div><div class="sk-line"></div><div class="sk-line short"></div></div>').join('')+'</div>'
 function observeThumbs(){
  thumbObserver?.disconnect();thumbObserver=null;
  const images=Array.from(host()?.querySelectorAll('img[data-thumb]')||[]);
  const load=img=>{if(img.isConnected&&img.dataset.thumb){img.src=img.dataset.thumb;delete img.dataset.thumb}};
  if(!('IntersectionObserver' in window)){images.forEach(load);return}
  thumbObserver=new IntersectionObserver(entries=>{for(const ent of entries){if(ent.isIntersecting){thumbObserver?.unobserve(ent.target);load(ent.target)}}},{rootMargin:'180px 0px'});
  images.forEach(img=>thumbObserver.observe(img));
 }
 function sortPhotos(){photos.sort((x,y)=>sort==='old'?new Date(x.created)-new Date(y.created):new Date(y.created)-new Date(x.created))}
 function reorderPhotos(){
  sortPhotos();const grid=$('.photo-grid');if(!grid)return;
  const cards=new Map(Array.from(grid.children,c=>[c.dataset.pid,c]));
  const fragment=document.createDocumentFragment();
  photos.forEach((p,i)=>{const c=cards.get(p.id);if(c){c.dataset.index=i;c.setAttribute('aria-label','查看第 '+(i+1)+' 张照片');fragment.append(c)}});
  grid.append(fragment);
 }
 const bar=()=>'<div class="album-notice"><span>私密相册</span><p>'+(migrationReady?'仅相册成员可浏览和上传。':'仅加入相册的设备可浏览和上传。')+'照片上传时会去除定位等元数据并压缩。</p></div>'+(usage!==null?'<p class="muted" style="font-size:13px">照片存储占用约 '+(usage/1000000).toFixed(1)+' / '+(limit/1000000)+' MB（仅管理员可见）</p>':'')+'<div id="album-feedback" class="album-feedback" role="status" aria-live="polite">'+e(feedback)+'</div>'
 function dialog(title,body){
   let d=$('#album-modal');if(!d){d=document.createElement('dialog');d.id='album-modal';d.className='album-modal';document.body.append(d)}
   d.innerHTML='<div class="dialog-header"><h2>'+e(title)+'</h2><button class="icon-button" aria-label="关闭" data-album="close">×</button></div>'+body
   if(!d.open)d.showModal()
 }
 function close(){let d=$('#album-modal');if(d?.open)d.close();if(d&&!d.open)d.replaceChildren();++photoVersion;photoURL='';interaction=null;replyTarget=null;commentAttempt=null;socialBusy=false}
 async function render(){
   const token=++version;if(!host())return
   thumbObserver?.disconnect();thumbObserver=null;host().innerHTML=loadingShell(!!active);
   try{
     if(!active){
       const d=await api('list');if(token!==version||!host())return;const {albums,usage:used,limit:max}=d;account=d.account||null;migrationReady=!!d.migrationReady;legacy=d.legacy||[];usage=Number.isFinite(used)?used:null;limit=max||800000000;knownAlbums=albums
       host().innerHTML='<div class="album-head"><div><h1>共享相册</h1><p class="muted">保存共同的回忆。</p></div><div class="album-actions"><button class="secondary" data-album="join">加入相册</button><button class="primary" data-album="new">＋ 创建相册</button></div></div>'+bar()+(!migrationReady?'<p class="muted">账户相册即将开放，旧相册仍可正常使用。</p>':inApp()&&!account?'<p class="muted">登录后即可创建、加入并在不同设备同步相册。</p><button class="secondary" data-album="login">登录账户</button>':'')+'<div class="album-list">'+albums.map(a=>'<button class="album-card" data-album="open" data-id="'+e(a.id)+'"><div class="album-cover">'+thumb(a.thumb)+'<span class="album-count">'+a.count+' 张</span></div><div class="album-info"><h2>'+e(a.name)+'</h2><p>'+e(a.description)+'</p><small>'+dt(a.created)+(a.role==='owner'?' · 管理员':'')+'</small></div></button>').join('')+(albums.length?'':'<p class="muted">暂无相册，创建或加入一个相册吧。</p>')+'</div>'+legacySection()
     }else{
       const d=await api('detail',{albumId:active});if(token!==version||!host())return
       album=d.album;usage=Number.isFinite(d.usage)?d.usage:null;limit=d.limit||800000000;photos=d.photos;sortPhotos()
       let buttons=album.deleting?(album.role==='owner'?'<button class="secondary" data-album="delete-album">继续删除相册</button>':''):(album.role==='owner'?(migrationReady?'<button class="secondary" data-album="settings">相册设置</button>':'<button class="secondary" data-album="invite">邀请码</button><button class="secondary" data-album="edit">相册设置</button>'):'<button class="secondary" data-album="leave">退出相册</button>')+'<button class="primary" data-album="upload">＋ 上传照片</button>'
       host().innerHTML='<button class="plain album-back" data-album="back">‹ 所有相册</button><div class="album-head"><div><h1>'+e(album.name)+'</h1><p class="muted">'+e(album.description)+'</p><small class="muted">'+photos.length+' 张照片 · 创建于 '+dt(album.created)+'</small></div><div class="album-actions">'+buttons+'</div></div>'+bar()+(album.deleting?'<p class="muted">相册正在删除，请由管理员继续操作。</p>':'<input type="file" id="album-upload" accept="image/*,.heic,.heif" multiple hidden><div class="album-toolbar"><span>全部照片 <button class="plain" data-album="refresh">刷新</button></span><label>排序 <select id="album-sort"><option value="new" '+(sort==='new'?'selected':'')+'>最新上传</option><option value="old" '+(sort==='old'?'selected':'')+'>最早上传</option></select></label></div><div id="album-drop" class="album-drop">'+(photos.length?'<div class="photo-grid">'+photos.map((p,i)=>'<button class="photo-card" data-album="photo" data-pid="'+e(p.id)+'" data-index="'+i+'" aria-label="查看第 '+(i+1)+' 张照片">'+thumb(p.thumb)+'</button>').join('')+'</div>':'<button class="album-upload-empty" data-album="upload"><span>▧</span><b>上传第一张照片</b><small>'+(migrationReady&&account?'选择后自动上传':'点击选择，或拖入照片')+'</small></button>')+'</div>')
     }
     observeThumbs();
     if(!active&&account&&migrationReady&&inApp()){try{const intent=sessionStorage.getItem('ht_album_return');sessionStorage.removeItem('ht_album_return');if(intent==='join')join();if(intent==='create')newAlbum()}catch{}}
   }catch(ex){if(host()&&token===version)host().innerHTML='<div class="panel empty"><h2>暂时无法打开相册</h2><p class="muted">'+e(ex.message)+'</p><button class="secondary" data-album="back">返回相册列表 / 重试</button></div>'}
 }
 function legacySection(){
   if(!legacy.length)return '';
   return '<section class="panel" style="margin-top:18px"><h2>本机旧相册</h2><p class="muted">选择绑定后，这台设备的旧相册权限和自己上传的照片将转到当前账户；其他成员不受影响。</p>'+legacy.map(a=>'<div style="display:flex;align-items:center;gap:10px;justify-content:space-between;padding:10px 0;border-bottom:1px solid #ece8ef"><div><strong>'+e(a.name)+'</strong><p class="muted">'+(a.role==='owner'?'管理员':'成员')+' · '+a.count+' 张</p></div><button class="secondary" data-album="claim" data-id="'+e(a.id)+'">绑定到账户</button></div>').join('')+'</section>'
 }
 function login(intent='list'){if(inApp()){try{sessionStorage.setItem('ht_album_return',intent)}catch{}location.hash='profile'}else location.href='/friends/app#profile'}
 function needLogin(intent){if(migrationReady&&inApp()&&!account){login(intent);return true}return false}
 function newAlbum(edit=false){
   if(!edit&&needLogin('create'))return;
   dialog(edit?'相册设置':'创建相册','<form id="album-form" class="album-form" data-mode="'+(edit?'edit':'create')+'"><label>相册名称<input name="name" maxlength="40" required value="'+e(edit?album.name:'')+'" placeholder="例如：周末聚会"></label><label>简介（可选）<textarea name="description" maxlength="160" rows="3">'+e(edit?album.description:'')+'</textarea></label>'+(edit||migrationReady&&account?'':'<label>管理员口令<input name="admin" required type="password" autocomplete="off" maxlength="256" placeholder="仅管理员可以创建相册"></label>')+'<div class="album-form-actions">'+(edit?'<button type="button" class="danger-text" data-album="delete-album">删除相册</button>':'')+'<button class="primary" type="submit">'+(edit?'保存修改':'创建相册')+'</button></div><p class="danger-text form-error" role="alert"></p></form>')
 }
 function join(){
   if(needLogin('join'))return;
   dialog('加入相册','<form id="album-join" class="album-form"><label>相册邀请码<input name="code" required maxlength="40" autocomplete="off" placeholder="向相册管理员索取"></label>'+(migrationReady&&account?'':'<details><summary>旧相册管理员恢复（可选）</summary><label>管理员口令<input name="admin" type="password" maxlength="256" autocomplete="off"></label><p class="muted">仅适用于尚未升级的旧相册。</p></details>')+'<div class="album-form-actions"><button class="primary" type="submit">加入</button></div><p class="danger-text form-error" role="alert"></p></form>')
 }
 function inviteUI(code){
   dialog('邀请朋友','<div class="album-invite"><p class="muted">将专属邀请码私下发送给朋友，他们可浏览并上传照片。</p><code id="album-code">'+e(code)+'</code><button class="primary" data-album="copy">复制邀请码</button><button class="danger-text" data-album="rotate">重置邀请码并移除所有访客</button><p class="muted">请勿公开分享邀请码。</p></div>')
 }
 async function settings(){
   settingsData=await api('settings',{albumId:active})
   const rows=settingsData.members.map(m=>'<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid #ece8ef"><div><strong>'+e(m.nickname)+'</strong><small class="muted"> · '+(m.role==='owner'?'管理员':'成员')+(m.self?'（你）':'')+(m.enabled?'':' · 已暂停')+'</small></div>'+(m.role==='member'&&!m.self?'<button type="button" class="danger-text" data-album="remove-member" data-id="'+e(m.id)+'">移除</button>':'')+'</div>').join('')
   dialog('相册设置','<form id="album-form" class="album-form" data-mode="edit"><label>相册名称<input name="name" maxlength="40" required value="'+e(album.name)+'"></label><label>简介（可选）<textarea name="description" maxlength="160" rows="2">'+e(album.description)+'</textarea></label><button type="submit" class="primary">保存修改</button><p class="danger-text form-error" role="alert"></p></form><hr><h3>邀请朋友</h3><div class="album-invite"><code id="album-code">'+e(settingsData.code)+'</code><button class="secondary" data-album="copy-stay">复制邀请码</button><button class="danger-text" data-album="rotate-only">更换邀请码</button></div><h3>成员 · '+settingsData.members.length+'</h3>'+rows+'<p class="muted">移除单个成员会更新邀请码，不影响其他成员。已下载的照片无法收回。</p><button class="danger-text" data-album="delete-album">删除相册</button><p id="settings-feedback" role="status"></p>')
 }
 let targetMember=null,targetClaim=null
 function confirmAction(title,description,action){
   dialog(title,'<p class="muted">'+e(description)+'</p><div class="album-form-actions"><button class="secondary" data-album="close">取消</button><button class="delete-button" data-album="'+action+'">确认</button></div>')
 }
 const b64=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(blob)})
 const jpeg=(canvas,q)=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('照片转换失败。')),'image/jpeg',q))
 // Detect actual bytes, not the unreliable MIME value returned by some phone pickers.
 async function imageKind(file){
   const h=new Uint8Array(await file.slice(0,256).arrayBuffer()),ascii=(i,n)=>String.fromCharCode(...h.slice(i,i+n))
   if(h[0]===255&&h[1]===216&&h[2]===255)return 'image/jpeg'
   if(h[0]===137&&ascii(1,3)==='PNG'&&h[4]===13&&h[5]===10&&h[6]===26&&h[7]===10)return 'image/png'
   if(ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP')return 'image/webp'
   if(['GIF87a','GIF89a'].includes(ascii(0,6)))return 'image/gif'
   if(ascii(4,4)==='ftyp'){
     const size=new DataView(h.buffer).getUint32(0),brands=[ascii(8,4)]
     for(let i=16;i+4<=Math.min(size,h.length);i+=4)brands.push(ascii(i,4))
     if(brands.some(b=>['avif','avis'].includes(b)))return 'image/avif'
     if(brands.some(b=>['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1','miaf','heif'].includes(b)))return 'image/heic'
   }
   throw Error('无法识别图片格式，请选择 JPG、PNG、WebP、GIF、AVIF 或 HEIC/HEIF 原图。')
 }
 function decodeImage(blob){
   const url=URL.createObjectURL(blob),img=new Image()
   return new Promise((resolve,reject)=>{
     img.onload=()=>resolve({img,url})
     img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('当前浏览器无法解码这张图片。'))}
     img.src=url
   })
 }
 let heicLoader
 function withDeadline(promise,ms,message){
   let timer
   return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer))
 }
 async function normalize(file){
   if(file.size>20*1024*1024)throw Error('请选择 20 MB 以内的图片。')
   const kind=await imageKind(file),blob=file.type===kind?file:new Blob([file],{type:kind})
   let decoded
   try{decoded=await decodeImage(blob)}catch(ex){
     if(kind!=='image/heic')throw ex
     // Native support varies between iOS, Android and WeChat. Decode locally as a fallback.
     let heicTo
     try{
       if(!heicLoader)heicLoader=import('/houttuynia/vendor/heic-to/1.6.7/heic-to.min.js').catch(e=>{heicLoader=null;throw e})
       ;({heicTo}=await withDeadline(heicLoader,30000,'HEIC 解码组件加载超时。'))
     }catch{throw Error('HEIC 转换组件加载失败，请检查网络后重试。')}
     try{
       const converted=await withDeadline(heicTo({blob,type:'image/jpeg',quality:.98}),60000,'HEIC 转换超时。')
       decoded=await decodeImage(converted)
     }catch(ex){
       if(ex?.message==='HEIC 转换超时。')throw Error('HEIC 转换超时，请重新打开相册或另存为 JPG。')
       throw Error('HEIC/HEIF 图片解码失败。此照片可能采用特殊 HDR 编码；请用系统图库另存为 JPG 后重试。')
     }
   }
   const {img,url}=decoded
   try{
     if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>80000000)throw Error('图片尺寸过大。')
     const draw=side=>{let c=document.createElement('canvas'),scale=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c}
     // Exporting pixels rather than the input bytes removes GPS, camera and other EXIF metadata.
     let c=draw(2400),full=await jpeg(c,.88)
     for(const q of [.8,.7,.6,.5]){if(full.size<=2000000)break;full=await jpeg(c,q)}
     if(full.size>2000000)full=await jpeg(draw(1800),.68)
     if(full.size>2000000)throw Error('照片压缩后仍超过 2 MB。')
     let tn=await jpeg(draw(600),.78)
     if(tn.size>250000)tn=await jpeg(draw(480),.65)
     if(tn.size>250000)throw Error('缩略图过大。')
     return {original:await b64(full),thumb:await b64(tn)}
   }finally{URL.revokeObjectURL(url)}
 }
 async function upload(files){
   if(busy||!active||!files.length)return
   let aid=active,name='',identity=null;busy=true;
   if(migrationReady&&account){identity=account;return uploadSelected(files,aid,identity,null)}
   try{identity=(await api('upload-identity',{albumId:aid})).account}catch(ex){say(ex.message);return}finally{busy=false}
   if(active!==aid)return;
   if(!identity)try{name=localStorage.getItem('ht_album_author')||''}catch{}
   const authorField=identity?'<p>上传者：<strong>'+e(identity.nickname)+'</strong></p>':'<label>上传者昵称<input name="author" required maxlength="30" value="'+e(name)+'"></label>';
   dialog('上传 '+files.length+' 张照片','<form id="album-upload-form" class="album-form">'+authorField+'<p class="muted">支持常见图片及 HEIC/HEIF，本地转换并去除定位等元数据；HDR 色彩可能变化。每张处理后最多 2 MB。</p><div class="album-form-actions"><button class="primary" type="submit">确认上传</button></div><p id="album-upload-status" role="status"></p></form>')
   $('#album-upload-form').addEventListener('submit',async ev=>{
     ev.preventDefault();if(busy)return;busy=true
     let form=ev.target,author=identity?identity.nickname:String(new FormData(form).get('author')||'').trim()
     if(!author){busy=false;return}
     form.querySelector('button[type=submit]').disabled=true
     if(!identity)try{localStorage.setItem('ht_album_author',author)}catch{}
     await uploadSelected(files,aid,identity,author)
   },{once:true})
 }
 async function uploadSelected(files,aid,identity,author){
   busy=true
   if(identity){dialog('正在上传','<p id="album-upload-status" role="status" aria-live="polite">准备上传 '+files.length+' 张照片…</p><p class="muted">正在本地压缩并去除定位信息。</p>')}
   let added=0,errors=[]
   for(let i=0;i<files.length;i++){
     if(active!==aid){errors.push('已离开相册，停止后续上传。');break}
     const status=$('#album-upload-status');if(status)status.textContent='正在处理 '+(i+1)+' / '+files.length
     try{const image=await normalize(files[i]);await api('upload',{albumId:aid,...(identity?{accountId:identity.id}:{author}),...image});added++}catch(ex){errors.push('第 '+(i+1)+' 张：'+ex.message);if(/容量已满|操作过于频繁|访问权限|尚未加入|登录状态已变化|账户状态已变化/.test(ex.message))break}
   }
   busy=false;close();say('已上传 '+added+' 张。'+errors.join('；'));render()
 }
 const socialShell=()=>migrationReady&&account?'<section class="photo-interaction" id="photo-interaction" aria-label="照片互动"><p class="muted" id="interaction-status" role="status" aria-live="polite">正在加载互动…</p><div id="interaction-content" hidden><div class="interaction-toolbar"><button class="photo-like" type="button" data-album="like" aria-pressed="false"><span class="like-icon" aria-hidden="true">♡</span><span id="photo-like-count">0</span><span id="photo-like-label">点赞</span></button><h3 id="comment-count">评论</h3><button class="plain interaction-refresh" type="button" data-album="refresh-interactions">刷新</button></div><div id="photo-comments" class="photo-comments"></div><form id="photo-comment-form" class="comment-compose"><div id="comment-reply" class="comment-reply" hidden><span id="comment-reply-label"></span><button type="button" class="plain" data-album="cancel-reply" aria-label="取消回复">×</button></div><label class="interaction-sr" for="photo-comment-input">文字评论</label><div class="compose-row"><textarea id="photo-comment-input" name="body" rows="2" maxlength="300" placeholder="说点什么…" required></textarea><button type="submit" class="primary">发送</button></div></form></div></section>':'<p class="muted photo-interaction">使用账户加入或绑定相册后，即可点赞和评论。</p>'
 function currentInteraction(seq){return seq===photoVersion&&!!$('#album-modal')?.open&&!!$('#photo-interaction')}
 function interactionStatus(message){const el=$('#interaction-status');if(el)el.textContent=message}
 function setSocialBusy(value){socialBusy=value;for(const el of $('#interaction-content')?.querySelectorAll('button')||[])el.disabled=value;const input=$('#photo-comment-input');if(input)input.readOnly=value}
 function renderSocial(data,seq){
   if(!currentInteraction(seq))return
   interaction=data;const content=$('#interaction-content')
   if(!data?.available){content.hidden=true;interactionStatus('点赞和评论功能正在等待数据库升级。');return}
   content.hidden=false;interactionStatus('')
   const like=$('[data-album="like"]');like.setAttribute('aria-pressed',String(data.liked));like.querySelector('.like-icon').textContent=data.liked?'♥':'♡';$('#photo-like-count').textContent=String(data.likes);$('#photo-like-label').textContent=data.liked?'已赞':'点赞'
   $('#comment-count').textContent='评论 '+data.comments.length
   $('#photo-comments').innerHTML=data.comments.length?data.comments.map(c=>'<article class="photo-comment"><div class="comment-avatar" aria-hidden="true">'+e(Array.from(c.nickname||'友')[0]||'友')+'</div><div class="comment-detail"><div class="comment-meta"><strong>'+e(c.nickname)+'</strong><time datetime="'+e(c.createdAt)+'">'+dt(c.createdAt)+'</time></div><p class="comment-body">'+(c.replyTo?'<span class="reply-to">回复 '+e(c.replyTo)+'：</span>':'')+e(c.body)+'</p><div class="comment-actions"><button type="button" class="plain" data-album="reply-comment" data-id="'+e(c.id)+'">回复</button>'+(c.canDelete?'<button type="button" class="plain comment-delete" data-album="delete-comment" data-id="'+e(c.id)+'">删除</button>':'')+'</div></div></article>').join(''):'<p class="muted comment-empty">暂无评论，留下第一条吧。</p>'
   if(replyTarget&&!data.comments.some(c=>c.id===replyTarget.id))clearReply()
   setSocialBusy(socialBusy)
 }
 function clearReply(){replyTarget=null;commentAttempt=null;const el=$('#comment-reply');if(el)el.hidden=true;const input=$('#photo-comment-input');if(input)input.placeholder='说点什么…'}
 function chooseReply(id){const c=interaction?.comments?.find(x=>x.id===id);if(!c)return;replyTarget={id:c.id,nickname:c.nickname};commentAttempt=null;$('#comment-reply-label').textContent='回复 '+c.nickname;$('#comment-reply').hidden=false;$('#photo-comment-input').placeholder='写下回复…';$('#photo-comment-input').focus()}
 function makeCommentId(){
   if(crypto.randomUUID)return crypto.randomUUID()
   const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128
   const h=Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')
   return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-')
 }
 async function socialRequest(operation,extra={}){
   const seq=photoVersion,p=photos[photoIndex],aid=active
   if(!currentInteraction(seq)||!p||socialBusy)return
   setSocialBusy(true);interactionStatus(operation==='read'?'正在加载互动…':'')
   try{
    const data=await api('interaction',{albumId:aid,photoId:p.id,operation,...extra})
    if(!currentInteraction(seq))return
    renderSocial(data,seq)
    if(operation==='comment'){const input=$('#photo-comment-input');if(input)input.value='';clearReply()}
   }catch(ex){if(currentInteraction(seq)){interactionStatus(ex.message);if(!interaction){$('#interaction-status').insertAdjacentHTML('beforeend',' <button class="plain" type="button" data-album="refresh-interactions">重试</button>')}}}
   finally{if(currentInteraction(seq))setSocialBusy(false)}
 }
 async function showPhoto(n){
   if(!photos.length)return
   photoIndex=(n+photos.length)%photos.length;const p=photos[photoIndex],seq=++photoVersion
   photoURL='';interaction=null;replyTarget=null;commentAttempt=null;socialBusy=false
   dialog('照片 '+(photoIndex+1)+' / '+photos.length,'<div class="album-lightbox"><p class="album-photo-pending">正在加载高清照片…</p></div><div class="photo-nav"><button class="secondary" data-album="prev" '+(photos.length===1?'disabled':'')+'>‹ 上一张</button><span>'+e(p.author)+' · '+dt(p.created)+'</span><button class="secondary" data-album="next" '+(photos.length===1?'disabled':'')+'>下一张 ›</button></div><form id="album-caption" class="album-form"><label>备注'+(p.editable?'<input name="caption" maxlength="120" value="'+e(p.caption)+'" placeholder="添加这张照片的备注">':'<span class="muted">'+e(p.caption||'暂无备注')+'</span>')+'</label><div class="album-form-actions photo-buttons">'+(p.editable?'<button class="danger-text" type="button" data-album="delete-photo">删除</button>':'')+(album.role==='owner'?'<button class="secondary" type="button" data-album="cover">设为封面</button>':'')+'<button class="secondary" type="button" data-album="download" disabled>下载高清照片</button>'+(p.editable?'<button class="primary" type="submit">保存备注</button>':'')+'</div><p class="danger-text form-error" role="alert"></p></form>'+socialShell())
   if(migrationReady&&account)socialRequest('read')
   // Reuse the already decoded thumbnail pixels; do not re-fetch it from private storage.
   const loaded=Array.from(host()?.querySelectorAll('.photo-card')||[]).find(c=>c.dataset.pid===p.id)?.querySelector('img');
   if(loaded?.complete&&loaded.naturalWidth){try{
    const preview=document.createElement('canvas');preview.className='album-preview';preview.width=loaded.naturalWidth;preview.height=loaded.naturalHeight;preview.getContext('2d').drawImage(loaded,0,0);$('.album-lightbox').prepend(preview)
   }catch{}}
   try{
    const url=p.full||(await api('photo',{albumId:active,photoId:p.id})).url;
    if(seq!==photoVersion||!$('#album-modal')?.open)return;
    photoURL=url;
    const img=new Image();img.referrerPolicy='no-referrer';img.decoding='async';img.alt=p.caption||'相册照片';
    img.onload=()=>{if(seq!==photoVersion||!$('#album-modal')?.open)return;$('.album-lightbox').replaceChildren(img);$('[data-album="download"]').disabled=false};
    img.onerror=()=>{if(seq===photoVersion&&$('.album-photo-pending'))$('.album-photo-pending').textContent='高清照片加载失败，请重新打开'};
    img.src=url;
   }catch(ex){if(seq===photoVersion&&$('.album-photo-pending'))$('.album-photo-pending').textContent=ex.message}
 }
 async function download(){
   const p=photos[photoIndex];const url=p.full||photoURL||(await api('photo',{albumId:active,photoId:p.id})).url
   const u=new URL(url,location.origin);u.searchParams.set('download','1')
   const link=document.createElement('a');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';link.click()
 }
 document.addEventListener('click',async ev=>{
   let b=ev.target.closest('[data-album]');if(!b||busy)return
   const a=b.dataset.album,fields={albumId:active},p=photos[photoIndex]
   const mutation=a.startsWith('confirm-');if(mutation)busy=true;
   try{
    if(a==='login')login();else if(a==='new')newAlbum();else if(a==='join')join();
    else if(a==='claim'){targetClaim=b.dataset.id;const old=legacy.find(x=>x.id===targetClaim);if(!old)return;confirmAction('绑定旧相册','将「'+old.name+'」的本机'+(old.role==='owner'?'管理员':'成员')+'权限及自己上传的照片转到当前账户 '+account.nickname+'。绑定后旧设备权限将被移除。'+(old.role==='owner'?'首次升级时旧邀请码会失效，已加入成员仍可使用。':''),'confirm-claim')}
    else if(a==='confirm-claim'){const id=targetClaim;await api('claim',{albumId:id});close();active=null;feedback='已绑定到账户，可跨设备使用。';render()}else if(a==='open'){active=b.dataset.id;sort='new';feedback='';render()}
    else if(a==='refresh'){render()}else if(a==='back'){active=null;album=null;feedback='';render()}else if(a==='close')close();else if(a==='edit')newAlbum(true)
    else if(a==='settings')await settings()
    else if(a==='copy-stay'){const el=$('#album-code');try{await navigator.clipboard.writeText(el.textContent);$('#settings-feedback').textContent='邀请码已复制。'}catch{const r=document.createRange();r.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(r)}}
    else if(a==='rotate-only')confirmAction('更换邀请码','旧邀请码将立即失效，现有成员不受影响。','confirm-rotate-only')
    else if(a==='confirm-rotate-only'){await api('rotate',fields);await settings();$('#settings-feedback').textContent='邀请码已更新。'}
    else if(a==='remove-member'){targetMember=b.dataset.id;const m=settingsData?.members.find(x=>x.id===targetMember);if(m)confirmAction('移除成员','移除 '+m.nickname+' 后将无法继续查看或上传照片，旧邀请码同时失效。其他成员不受影响，已经下载的照片无法收回。','confirm-remove-member')}
    else if(a==='confirm-remove-member'){await api('remove-member',{...fields,memberId:targetMember});await settings();$('#settings-feedback').textContent='成员已移除，邀请码已更新。'}
    else if(a==='invite')inviteUI((await api('invite',fields)).code)
    else if(a==='copy'){const el=$('#album-code');try{await navigator.clipboard.writeText(el.textContent);close();say('邀请码已复制。')}catch{const r=document.createRange();r.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(r)}}
    else if(a==='rotate')confirmAction('重置邀请码','旧邀请码将失效，所有普通成员必须使用新邀请码重新加入。已加载到设备上的照片无法远程收回；之后的图片请求将重新验证权限。','confirm-rotate')
    else if(a==='confirm-rotate')inviteUI((await api('rotate',fields)).code)
    else if(a==='upload')$('#album-upload')?.click();else if(a==='photo')showPhoto(+b.dataset.index);else if(a==='prev')showPhoto(photoIndex-1);else if(a==='next')showPhoto(photoIndex+1)
    else if(a==='like'){if(interaction?.available)await socialRequest(interaction.liked?'unlike':'like')}
    else if(a==='refresh-interactions')await socialRequest('read')
    else if(a==='reply-comment')chooseReply(b.dataset.id)
    else if(a==='cancel-reply')clearReply()
    else if(a==='delete-comment'){if(confirm('删除这条评论？已有回复会继续保留。'))await socialRequest('delete-comment',{commentId:b.dataset.id})}
    else if(a==='download')await download()
    else if(a==='cover'){await api('cover',{...fields,photoId:p.id});close();say('已设为封面。');render()}
    else if(a==='delete-photo')confirmAction('删除照片','将从相册永久删除该照片。','confirm-delete-photo')
    else if(a==='confirm-delete-photo'){await api('delete-photo',{...fields,photoId:p.id});close();say('照片已删除。');render()}
    else if(a==='delete-album')confirmAction('删除整个相册','此操作将永久删除相册中的所有照片。','confirm-delete-album')
    else if(a==='confirm-delete-album'){await api('delete-album',fields);close();active=null;feedback='相册已删除。';render()}
    else if(a==='leave')confirmAction('退出相册','退出后可使用邀请码重新加入。','confirm-leave')
    else if(a==='confirm-leave'){await api('leave',fields);close();active=null;feedback='已退出相册。';render()}
   }catch(ex){close();say(ex.message)}finally{if(mutation)busy=false}
 })
 document.addEventListener('submit',async ev=>{
   const f=ev.target;
   if(f.id==='photo-comment-form'){
    ev.preventDefault();if(socialBusy||!interaction?.available)return
    const body=$('#photo-comment-input').value.trim(),replyTo=replyTarget?.id||null
    if(!body||Array.from(body).length>300){interactionStatus('请填写 1–300 字的评论。');return}
    try{if(!commentAttempt||commentAttempt.body!==body||commentAttempt.replyTo!==replyTo)commentAttempt={commentId:makeCommentId(),body,replyTo};await socialRequest('comment',commentAttempt)}catch(ex){interactionStatus(ex.message)}
    return
   }
   if(!['album-form','album-join','album-caption'].includes(f.id))return
   ev.preventDefault();const d=Object.fromEntries(new FormData(f)),submit=f.querySelector('[type=submit]');if(!submit)return;submit.disabled=true
   try{
    if(f.id==='album-form'){const r=await api(f.dataset.mode,{albumId:active,name:d.name,description:d.description,admin:d.admin});if(r.id)active=r.id;close();say('相册已保存。');render()}
    else if(f.id==='album-join'){const r=await api('join',d);active=r.id;close();say('已加入相册。');render()}
    else if(f.id==='album-caption'){await api('caption',{albumId:active,photoId:photos[photoIndex].id,caption:d.caption});close();say('备注已保存。');render()}
   }catch(ex){const x=f.querySelector('.form-error');if(x)x.textContent=ex.message}finally{submit.disabled=false}
 })
 document.addEventListener('change',ev=>{const x=ev.target;if(x.id==='album-upload'){let f=[...x.files];x.value='';upload(f)}else if(x.id==='album-sort'){sort=x.value;reorderPhotos()}})
 document.addEventListener('dragover',ev=>{const d=ev.target.closest('#album-drop');if(d){ev.preventDefault();d.classList.add('dragging')}})
 document.addEventListener('dragleave',ev=>{const d=ev.target.closest('#album-drop');if(d&&!d.contains(ev.relatedTarget))d.classList.remove('dragging')})
 document.addEventListener('drop',ev=>{const d=ev.target.closest('#album-drop');if(d){ev.preventDefault();d.classList.remove('dragging');upload([...ev.dataTransfer.files])}})
 document.addEventListener('keydown',ev=>{if($('#album-modal')?.open&&$('#album-caption')&&!ev.target.matches('input,textarea')&&!busy){if(ev.key==='ArrowLeft')showPhoto(photoIndex-1);if(ev.key==='ArrowRight')showPhoto(photoIndex+1)}})
 document.addEventListener('cancel',ev=>{if(ev.target.id==='album-modal'){if(busy)ev.preventDefault();else{ev.preventDefault();close()}}},true)
 function leavePage(){++version;thumbObserver?.disconnect();thumbObserver=null;if(!busy)close();active=null;album=null;photos=[];knownAlbums=[];feedback='';account=null;legacy=[];migrationReady=false;settingsData=null}
 return {root,render,leavePage}
})()


