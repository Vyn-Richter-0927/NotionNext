const $=s=>document.querySelector(s);
const sections=[['overview','⌂','总览'],['games','♧','游戏'],['gallery','▧','相册'],['tools','▦','工具箱'],['life','◷','生活'],['board','◌','留言']];
const original=['人一到期末周就什么都想干~'];let slogans=[...original],current=0,tab='公告栏';
try{let s=JSON.parse(localStorage.getItem('houttuynia-slogans-v1'));if(s&&Array.isArray(s.slogans)&&s.slogans.length){slogans=s.slogans.filter(x=>typeof x==='string'&&x.trim()).slice(0,30);if(!slogans.length)slogans=[...original];current=Math.min(Math.max(Number(s.current)||0,0),slogans.length-1)}}catch{}
function save(){try{localStorage.setItem('houttuynia-slogans-v1',JSON.stringify({slogans,current}))}catch{}}
function esc(s){return String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))}
const navPaths={
 overview:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 games:'<path d="M7 7h10a4 4 0 0 1 3.9 3.2l1 5.7a2.3 2.3 0 0 1-4 2l-3-3H9l-3 3a2.3 2.3 0 0 1-4-2l1-5.7A4 4 0 0 1 7 7z"/><path d="M7.5 10v5m-2.5-2.5h5m5.5-1h.01m3 2h.01"/>',
 gallery:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 6"/>',
 tools:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M8 6V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1M3 12h18m-11 0v2h4v-2"/>',
 life:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18m3-12h5m-5 4h5m-5 4h3"/>',
 board:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.4-4A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11.5h.01m4 0h.01m4 0h.01"/>'
};
function navIcon(id){return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+navPaths[id]+'</svg>'}
function nav(){const active=(location.hash==='#blog'?'life':location.hash.slice(1))||'overview';$('#nav').style.setProperty('--nav-count',shownSections().length);$('#nav').innerHTML=shownSections().map(([id,sym,label])=>'<a class="nav-item '+(active===id||(id==='games'&&active==='farm')?'active':'')+'" href="#'+id+'"><span class="icon" aria-hidden="true">'+navIcon(id)+'</span><span>'+label+'</span></a>').join('')}
function quick(id,sym,label,desc=''){return '<a class="quick-card" href="#'+id+'"><span class="quick-icon" aria-hidden="true">'+sym+'</span><span><b>'+label+'</b>'+(desc?'<small>'+desc+'</small>':'')+'</span></a>'}
let labData={posts:[],board:'',unavailable:false}, dataReceived=false;
let siteConfigured=false,siteNotices=[],siteModules={};
function shownSections(){return sections.filter(s=>s[0]==='overview'||siteModules[s[0]]!==false)}
const isEmbedded=window.parent!==window;
// Public launchers never expose the local preview editor, even while the cloud config loads.
const localCustomization=!isEmbedded&&(location.protocol==='file:'||['localhost','127.0.0.1'].includes(location.hostname));
document.body.classList.toggle('local-customization',localCustomization);
document.querySelectorAll('[data-action="settings"]').forEach(b=>b.hidden=!localCustomization);
if(isEmbedded){
 try{const route=window.parent.location.hash;if(/^#(?:home|overview|blog|tools|games|life|gallery|board|farm)$/.test(route)&&location.hash!==route)history.replaceState(null,'',route)}catch{}
}
function safeHref(value){if(typeof value!=='string')return '';try{if(/^\/(?!\/)/.test(value)&&!/[\\\u0000-\u001f]/.test(value))return value;const u=new URL(value);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}}
function linkAttrs(value){const href=safeHref(value);return 'href="'+esc(href||'#life')+'"'+(/^https?:/.test(href)?' target="_blank" rel="noopener noreferrer"':isEmbedded?' target="_top"':'')}
function articleRows(posts,compact=false){return posts.map(p=>'<a class="update-row article-row" '+linkAttrs(p.href)+'><div><b>'+esc(p.title)+'</b>'+(!compact&&p.summary?'<p class="muted">'+esc(p.summary)+'</p>':'')+'</div><span class="article-meta">'+esc(p.date||p.category||'')+'</span></a>').join('')}
function articleState(){return !dataReceived?'正在读取 Notion 文章…':labData.unavailable?'暂时无法读取 Notion，请稍后重试。':'暂无已公开的文章。'}
function announcementRows(){if(!siteConfigured)return '<div class="update-row muted">'+(localCustomization?'研究所新版测试中':'暂无公告')+'</div>';if(!siteNotices.length)return '<div class="update-row muted">暂无公告</div>';return [...siteNotices].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||String(b.date).localeCompare(String(a.date))).map(n=>'<details class="notice-row"><summary><b>'+ (n.pinned?'<span class="tag">置顶</span> ':'')+esc(n.title)+'</b><small>'+esc(n.date||'')+'</small></summary>'+(n.body?'<p>'+esc(n.body)+'</p>':'')+(n.href?'<a class="quiet" '+linkAttrs(n.href)+'>查看详情</a>':'')+'</details>').join('')}
function renderTabs(){let el=$('#tabcontent');if(!el)return;document.querySelectorAll('.tab').forEach(b=>{b.classList.toggle('active',b.textContent===tab);b.setAttribute('aria-selected',b.textContent===tab)});el.innerHTML=tab==='生活记录'?(labData.posts.length?articleRows(labData.posts.slice(0,3),true):'<div class="update-row"><span class="muted">'+articleState()+'</span></div>')+'<a class="quiet" href="#life">查看全部生活记录</a>':tab==='公告栏'?announcementRows():'<a class="update-row" href="#games"><b>游戏专区 · 90 格动态种田规划器</b><span class="tag">可使用</span></a>'}
const imageKey='houttuynia-hero-images-v1';
let heroImages=[],heroIndex=0;
try{const saved=JSON.parse(localStorage.getItem(imageKey));if(saved&&Array.isArray(saved.images)){heroImages=saved.images.filter(x=>x&&typeof x.src==='string'&&/^data:image\/(webp|jpeg|png);base64,/.test(x.src)).slice(0,8);heroIndex=Math.max(0,Math.min(Number(saved.index)||0,heroImages.length))}}catch{}
if(!localCustomization){slogans=[...original];current=0;heroImages=[];heroIndex=0;}
const defaultArtwork='<div class="artwork" aria-hidden="true"><span class="orbit"></span><span class="orbit two"></span><span class="orbit three"></span><span class="dot"></span><span class="dot d2"></span><div class="mark"><span class="petal a"></span><span class="petal b"></span><span class="petal c"></span><span class="twig"></span></div></div>';
function heroArtwork(){const item=heroImages[heroIndex-1];return item?'<img class="hero-photo" src="'+esc(item.src)+'" alt="首页主视觉图片">':defaultArtwork}
function visualActions(){return localCustomization&&!siteConfigured?'<div class="visual-actions"><button data-action="next-image" aria-label="切换首页图片" title="切换首页图片">↻</button><button data-action="manage-images" title="管理首页图片">更换图片</button></div>':heroImages.length>1?'<div class="visual-actions"><button data-action="next-image" aria-label="切换首页图片">↻</button></div>':''}
function heroVisual(){return '<div class="visual"><div id="hero-art" class="hero-art">'+heroArtwork()+'</div>'+visualActions()+'</div>'}
function sloganMarkup(){return '<span id="slogan">'+esc(slogans[current])+'</span>'+((localCustomization&&!siteConfigured)||slogans.length>1?'<button data-action="next-slogan" title="切换标语" aria-label="切换标语">↻</button>':'')}
function refreshHome(){
 const slogan=$('.launch-hero .slogan'),visual=$('.launch-hero .visual');
 if(slogan)slogan.innerHTML=sloganMarkup();
 if(visual){updateHero();visual.querySelector('.visual-actions')?.remove();visual.insertAdjacentHTML('beforeend',visualActions())}
}

function saveImages(){try{localStorage.setItem(imageKey,JSON.stringify({images:heroImages,index:heroIndex}));return true}catch{return false}}
function updateHero(){const art=$('#hero-art');if(art)art.innerHTML=heroArtwork()}
function imageList(message=''){const list=$('#image-list');list.innerHTML=[{name:'默认植物图案',src:null},...heroImages].map((item,i)=>'<div class="image-option '+(i===heroIndex?'selected':'')+'"><button class="image-choice" data-image-select="'+i+'" aria-pressed="'+(i===heroIndex)+'">'+(item.src?'<img src="'+esc(item.src)+'" alt="">':'<div class="default-thumb" aria-hidden="true">'+defaultArtwork+'</div>')+'<span>'+esc(item.name||'图片 '+i)+'</span>'+(i===heroIndex?'<small>当前使用</small>':'')+'</button>'+(i?'<button class="remove-image" data-image-delete="'+i+'" aria-label="删除图片 '+i+'">×</button>':'')+'</div>').join('');$('#image-message').textContent=message}
function manageImages(){if(!localCustomization||siteConfigured)return;imageList();if($('#settings').open)$('#settings').close();if(!$('#images').open)$('#images').showModal()}
function chooseImage(i){heroIndex=i;const ok=saveImages();updateHero();imageList(ok?'':'浏览器空间不足，本次更改不会永久保存。')}
async function convertImage(file){if(!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)||file.size>20*1024*1024)throw Error('请选择小于20MB的常见图片文件');const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error('无法读取图片');let scale=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));let canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));let ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);let src=canvas.toDataURL('image/webp',.84);if(src.length>490000)src=canvas.toDataURL('image/jpeg',.62);if(src.length>490000){let small=document.createElement('canvas');small.width=Math.max(1,Math.round(canvas.width*.65));small.height=Math.max(1,Math.round(canvas.height*.65));small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);src=small.toDataURL('image/jpeg',.65)}if(src.length>490000)throw Error('图片过大，请先缩小后尝试');return {name:file.name.slice(0,80),src}}finally{URL.revokeObjectURL(url)}}
function home(){return '<div class="launch-top"><a class="launch-brand" href="#home"><span class="logo"><span class="leaf l1"></span><span class="leaf l2"></span><span class="leaf l3"></span><span class="stem"></span></span><span>鱼腥草的研究所</span></a>'+(localCustomization&&!siteConfigured?'<button class="icon-button" data-action="settings" aria-label="设置">⚙</button>':'')+'</div><section class="hero launch-hero"><div class="hero-copy"><div class="english">HOUTTUYNIA LAB</div><h1>鱼腥草的研究所</h1><p class="slogan">'+sloganMarkup()+'</p><div class="hero-buttons"><a class="primary launch-enter" href="#overview">进入研究所 <span class="enter-dot" aria-hidden="true"></span></a>'+(localCustomization&&!siteConfigured?'<button class="quiet" data-action="settings">个性化设置</button>':'')+'</div></div>'+heroVisual()+'</section><div class="launch-bottom"><span>© 2026 Houttuynia Lab</span><span>adjudicator.top</span></div>'}
const modules=[['games','♧','游戏专区','种田规划及游戏辅助工具','garden'],['gallery','▧','共享相册','与朋友收藏共同的回忆','photo'],['tools','▦','工具箱','轻量便利小工具','tools'],['life','◷','生活记录','文章、生活随笔与日常','life'],['board','◌','留言板','朋友之间的交流','board']];
function overview(){return '<div class="overview-intro"><div><div class="english">HOUTTUYNIA LAB</div><h1>欢迎来到研究所</h1></div></div><section class="overview-updates panel"><div class="panel-head"><h2>最新动态</h2></div><div class="tabs" role="tablist" aria-label="动态分类">'+['公告栏','生活记录','项目'].map(t=>'<button role="tab" class="tab" data-tab="'+t+'">'+t+'</button>').join('')+'</div><div id="tabcontent"></div></section><section class="module-grid" aria-label="研究所区域">'+modules.filter(m=>siteModules[m[0]]!==false).map(([id,icon,title,desc,theme])=>'<a href="#'+id+'" class="module-card '+theme+'"><div class="module-art" aria-hidden="true"><span>'+icon+'</span><i></i><i></i></div><div class="module-copy"><h2>'+title+'</h2><p>'+desc+'</p></div><span class="module-open" aria-hidden="true">›</span></a>').join('')+'</section>'}
function contentPage(id){
 const titles={life:'生活记录',gallery:'共享相册',board:'留言板'};
 if(id==='board')return '<h1 class="page-title">留言板</h1><div class="panel empty"><span class="quick-icon">◌</span><h2>欢迎留言</h2><a class="primary" '+linkAttrs('/guestbook')+'>打开留言板</a></div>';
 const pattern=/摄影|照片|图库|photo|gallery/i;
 const posts=id==='life'?labData.posts:labData.posts.filter(p=>pattern.test([p.category,...p.tags].join(' ')));
 const empty=id==='life'?articleState():!dataReceived?'正在读取 Notion…':labData.unavailable?'Notion 暂时不可用。':'尚无摄影类记录，可在 Notion 中为文章添加「摄影」分类或标签。';
 const entries=posts.length?(id==='gallery'?'<div class="gallery-grid">'+posts.map(p=>'<a class="gallery-card" '+linkAttrs(p.href)+'>'+(safeHref(p.cover)?'<img src="'+esc(safeHref(p.cover))+'" alt="" loading="lazy">':'<div class="gallery-placeholder">▧</div>')+'<b>'+esc(p.title)+'</b></a>').join('')+'</div>':articleRows(posts)):'<div class="empty"><p class="muted">'+empty+'</p></div>';
 return '<h1 class="page-title">'+titles[id]+'</h1><div class="panel content-list">'+entries+(id==='life'&&isEmbedded?'<a class="quiet" '+linkAttrs('/archive')+'>原有博客归档</a>':'')+'</div>';
}
function page(id){
 if(id==='home')return home();
 if(id==='overview')return overview();
 if(id==='tools')return '<h1 class="page-title">工具箱</h1><p class="page-sub">轻量便利小工具</p><article class="panel tool-card"><div class="artwork" style="position:relative;inset:auto;min-height:150px;aspect-ratio:1.16;background:var(--soft);border-radius:14px"><span style="width:84px;height:100px;border:2px solid #a993b9;border-radius:14px;background:white;display:flex;flex-direction:column;gap:12px;padding:17px 14px;box-shadow:5px 9px 0 #e7ddec"><i style="display:block;height:7px;width:28px;border-radius:8px;background:#c7b5d2"></i><i style="display:block;height:3px;background:#e0d5e6"></i><i style="display:block;height:3px;background:#e0d5e6"></i><b style="font-size:20px;color:var(--deep);line-height:1">¥</b></span></div><div><h2>小聚账本</h2><p class="muted">随手记账、照片凭证、按成员 AA，一键导出结算单。数据仅保存在当前设备。</p><a class="primary" href="/houttuynia/xiaoju.html" target="_top">打开小聚账本</a></div></article>';
 if(id==='games')return '<h1 class="page-title">游戏专区</h1><p class="page-sub">游戏辅助工具</p><article class="panel tool-card"><div class="farm-mini" aria-hidden="true">'+Array(90).fill('<i></i>').join('')+'</div><div><h2>90 格动态种田规划器</h2><p class="muted">作物管理、丰硕与奇异排布、每日轮收模拟。</p><a class="primary" href="#farm">打开规划器</a></div></article>';
 if(id==='farm')return '<div class="back-row"><a class="plain" href="#games">‹ 返回游戏专区</a><b>种田规划器</b></div><iframe class="frame" title="90格动态种田规划器" id="farm-frame" src="farm.html"></iframe>';
 if(id==='gallery')return ALBUM.root();
 return contentPage(id)
}
let renderedId=null, pendingId=null, renderSequence=0;
function routeId(){
 let id=location.hash.slice(1)||'home';
 if(id==='blog')id='life';
 return sections.some(s=>s[0]===id)||['farm','home'].includes(id)?id:'home';
}
function render(){
 const id=routeId(),main=$('#main');
 // Data refreshes and duplicate parent messages are not page navigations.
 if(pendingId===id)return;
 if(renderedId===id&&pendingId===null)return;
 const seq=++renderSequence;
 pendingId=id;
 const commit=()=>{
  if(seq!==renderSequence)return;
  pendingId=null;
  if(renderedId==='gallery'&&id!=='gallery')ALBUM.leavePage();
  document.body.classList.toggle('launch-mode',id==='home');
  nav();main.innerHTML=page(id);
  if(id==='gallery')ALBUM.render();
  if(id==='overview')renderTabs();
  main.classList.remove('page-leaving','page-entering','launch-entering','overview-entering');
  void main.offsetWidth;
  main.classList.add(id==='home'?'launch-entering':id==='overview'?'overview-entering':'page-entering');
  renderedId=id;window.scrollTo(0,0);
 };
 if(renderedId!==null&&renderedId!==id&&!matchMedia('(prefers-reduced-motion: reduce)').matches){main.classList.add('page-leaving');setTimeout(commit,145)}else commit();
}
function refreshContent(){
 if(pendingId!==null||renderedId!==routeId())return;
 if(renderedId==='overview')renderTabs();
 if(renderedId==='life')$('#main').innerHTML=page('life');
}

function settings(){if(!localCustomization||siteConfigured)return;const el=$('#slogan-list');el.innerHTML=slogans.map((s,i)=>'<div class="slogan-option"><input type="radio" name="slogan" id="s'+i+'" '+(i===current?'checked':'')+' value="'+i+'"><label for="s'+i+'">'+esc(s)+'</label>'+(slogans.length>1?'<button type="button" data-delete="'+i+'" aria-label="删除该标语">×</button>':'')+'</div>').join('');if(!$('#settings').open)$('#settings').showModal()}
function updateSlogan(){if(localCustomization&&!siteConfigured)save();let x=$('#slogan');if(x)x.textContent=slogans[current];if($('#settings').open)settings()}
document.addEventListener('click',e=>{let b=e.target.closest('[data-action]');if(b){let a=b.dataset.action;if(a==='settings')settings();if(a==='next-slogan'){if(slogans.length===1){if(localCustomization&&!siteConfigured)settings();}else{current=(current+1)%slogans.length;updateSlogan()}}if(a==='more'){$('#more-menu').innerHTML=shownSections().map(([id,sym,label])=>quick(id,sym,label)).join('')+quick('home','⌂','返回启动页');$('#more').showModal()}}let t=e.target.closest('[data-tab]');if(t){tab=t.dataset.tab;renderTabs()}let d=e.target.closest('[data-delete]');if(d){let i=Number(d.dataset.delete);slogans.splice(i,1);if(i<current)current--;current=Math.min(current,slogans.length-1);updateSlogan()}if(e.target.closest('#more-menu a'))$('#more').close()});
$('#slogan-list').addEventListener('change',e=>{if(e.target.name==='slogan'){current=Number(e.target.value);updateSlogan()}});$('#add-slogan').addEventListener('submit',e=>{e.preventDefault();let input=$('#new-slogan'),s=input.value.trim();if(!s||slogans.length>=30)return;if(!slogans.includes(s))slogans.push(s);current=slogans.indexOf(s);input.value='';updateSlogan()});$('#reset-slogans').onclick=()=>{slogans=[...original];current=0;updateSlogan()};$('#settings-done').onclick=()=>$('#settings').close();window.addEventListener('hashchange',()=>{render();if(isEmbedded)window.parent.postMessage({type:'houttuynia-route',route:location.hash||'#home'},location.origin)});render();

document.addEventListener('click',e=>{let action=e.target.closest('[data-action]')?.dataset.action;if(action==='manage-images')manageImages();if(action==='next-image'){if(!heroImages.length){if(localCustomization&&!siteConfigured)manageImages()}else{heroIndex=siteConfigured?(heroIndex%heroImages.length)+1:(heroIndex+1)%(heroImages.length+1);if(localCustomization&&!siteConfigured)saveImages();updateHero()}}const select=e.target.closest('[data-image-select]');if(select)chooseImage(Number(select.dataset.imageSelect));const remove=e.target.closest('[data-image-delete]');if(remove){let i=Number(remove.dataset.imageDelete);heroImages.splice(i-1,1);if(heroIndex===i)heroIndex=0;else if(heroIndex>i)heroIndex--;const ok=saveImages();updateHero();imageList(ok?'已移除图片。':'浏览器空间不足，本次操作仅临时生效。')}});
$('#open-images').onclick=manageImages;
$('#restore-image').onclick=()=>chooseImage(0);
$('#images-done').onclick=()=>$('#images').close();
$('#image-upload').addEventListener('change',async e=>{const input=e.target,files=Array.from(input.files);if(!files.length)return;input.disabled=true;$('#image-message').textContent='正在读取图片…';let added=0,errors=[];try{for(const f of files){if(heroImages.length>=8){errors.push('最多保存8张自定义图片');break}try{const image=await convertImage(f);const before=heroIndex;heroImages.push(image);heroIndex=heroImages.length;if(!saveImages()){heroImages.pop();heroIndex=before;throw Error('浏览器存储空间不足')}added++}catch(err){errors.push(err.message)}}updateHero();imageList((added?'已添加 '+added+' 张图片。':'')+errors.join('；'))}finally{input.value='';input.disabled=false}});

if(isEmbedded){
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=='houttuynia-data')return;
  const d=event.data.data;
  if(d&&Array.isArray(d.posts)){
   labData={posts:d.posts.filter(p=>p&&safeHref(p.href)&&typeof p.title==='string').map(p=>({...p,tags:Array.isArray(p.tags)?p.tags:[]})),board:safeHref(d.board),unavailable:!!d.unavailable};dataReceived=true;
  }
  const route=event.data.route;
  if(/^#(?:home|overview|blog|tools|games|life|gallery|board|farm)$/.test(route)&&location.hash!==route){history.replaceState(null,'',route)}
  render();refreshContent();
 });
 window.parent.postMessage({type:'houttuynia-ready'},location.origin);
}else{
 dataReceived=true;render();
}
async function loadSiteConfig(){
 try{
  const response=await fetch('/api/houttuynia/site',{cache:'no-store'});
  if(!response.ok)return;
  const data=await response.json();
  if(!data.configured||!data.config)return;
  const c=data.config;
  siteConfigured=true;siteNotices=Array.isArray(c.notices)?c.notices.filter(n=>n.published!==false):[];siteModules=c.modules||{};nav();
  slogans=Array.isArray(c.slogans)&&c.slogans.length?c.slogans:[...original];current=0;
  heroImages=(Array.isArray(c.images)?c.images:[]).filter(v=>safeHref(v)).map(src=>({src:safeHref(src)}));heroIndex=heroImages.length?1:0;
  document.querySelectorAll('[data-action="settings"]').forEach(b=>b.hidden=true);
  if($('#settings').open)$('#settings').close();
  if($('#images').open)$('#images').close();
  if(renderedId==='home')refreshHome();
  if(renderedId==='overview'){document.querySelectorAll('.module-card').forEach(card=>{if(siteModules[card.getAttribute('href').slice(1)]===false)card.remove()});renderTabs()}
 }catch{}
}
loadSiteConfig();




