const $=s=>document.querySelector(s);
const sections=[['home','⌂','首页'],['blog','▤','文章'],['tools','▦','工具箱'],['games','♧','游戏'],['life','◷','生活'],['gallery','▧','图库'],['board','◌','留言']];
const original=['人一到期末周就什么都想干~'];let slogans=[...original],current=0,tab='文章';
try{let s=JSON.parse(localStorage.getItem('houttuynia-slogans-v1'));if(s&&Array.isArray(s.slogans)&&s.slogans.length){slogans=s.slogans.filter(x=>typeof x==='string'&&x.trim()).slice(0,30);if(!slogans.length)slogans=[...original];current=Math.min(Math.max(Number(s.current)||0,0),slogans.length-1)}}catch{}
function save(){try{localStorage.setItem('houttuynia-slogans-v1',JSON.stringify({slogans,current}))}catch{}}
function esc(s){return String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))}
function nav(){const active=location.hash.slice(1)||'home';$('#nav').innerHTML=sections.map(([id,sym,label])=>'<a class="nav-item '+(active===id||(id==='tools'&&active==='farm')?'active':'')+'" href="#'+id+'"><span class="icon" aria-hidden="true">'+sym+'</span><span>'+label+'</span></a>').join('')}
function quick(id,sym,label,desc=''){return '<a class="quick-card" href="#'+id+'"><span class="quick-icon" aria-hidden="true">'+sym+'</span><span><b>'+label+'</b>'+(desc?'<small>'+desc+'</small>':'')+'</span></a>'}
let labData={posts:[],board:'',unavailable:false}, dataReceived=false;
let siteConfigured=false,siteNotices=[];
const isEmbedded=window.parent!==window;
function safeHref(value){if(typeof value!=='string')return '';try{if(/^\/(?!\/)/.test(value)&&!/[\\\u0000-\u001f]/.test(value))return value;const u=new URL(value);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}}
function linkAttrs(value){const href=safeHref(value);return 'href="'+esc(href||'#blog')+'"'+(/^https?:/.test(href)?' target="_blank" rel="noopener noreferrer"':isEmbedded?' target="_top"':'')}
function articleRows(posts,compact=false){return posts.map(p=>'<a class="update-row article-row" '+linkAttrs(p.href)+'><div><b>'+esc(p.title)+'</b>'+(!compact&&p.summary?'<p class="muted">'+esc(p.summary)+'</p>':'')+'</div><span class="article-meta">'+esc(p.date||p.category||'')+'</span></a>').join('')}
function articleState(){return !dataReceived?'正在读取 Notion 文章…':labData.unavailable?'暂时无法读取 Notion，请稍后重试。':'暂无已公开的文章。'}
function announcementRows(){if(!siteConfigured)return '<div class="update-row"><b>研究所新版测试中</b><span class="tag">预览</span></div>';if(!siteNotices.length)return '<div class="update-row muted">暂无公告</div>';return [...siteNotices].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||String(b.date).localeCompare(String(a.date))).map(n=>'<details class="notice-row"><summary><b>'+ (n.pinned?'<span class="tag">置顶</span> ':'')+esc(n.title)+'</b><small>'+esc(n.date||'')+'</small></summary>'+(n.body?'<p>'+esc(n.body)+'</p>':'')+(n.href?'<a class="quiet" '+linkAttrs(n.href)+'>查看详情</a>':'')+'</details>').join('')}
function renderTabs(){let el=$('#tabcontent');if(!el)return;document.querySelectorAll('.tab').forEach(b=>{b.classList.toggle('active',b.textContent===tab);b.setAttribute('aria-selected',b.textContent===tab)});el.innerHTML=tab==='文章'?(labData.posts.length?articleRows(labData.posts.slice(0,3),true):'<div class="update-row"><span class="muted">'+articleState()+'</span></div>')+'<a class="quiet" href="#blog">查看全部文章</a>':tab==='公告'?announcementRows():'<a class="update-row" href="#farm"><b>90 格动态种田规划器</b><span class="tag">可使用</span></a>'}
const imageKey='houttuynia-hero-images-v1';
let heroImages=[],heroIndex=0;
try{const saved=JSON.parse(localStorage.getItem(imageKey));if(saved&&Array.isArray(saved.images)){heroImages=saved.images.filter(x=>x&&typeof x.src==='string'&&/^data:image\/(webp|jpeg|png);base64,/.test(x.src)).slice(0,8);heroIndex=Math.max(0,Math.min(Number(saved.index)||0,heroImages.length))}}catch{}
const defaultArtwork='<div class="artwork" aria-hidden="true"><span class="orbit"></span><span class="orbit two"></span><span class="orbit three"></span><span class="dot"></span><span class="dot d2"></span><div class="mark"><span class="petal a"></span><span class="petal b"></span><span class="petal c"></span><span class="twig"></span></div></div>';
function heroArtwork(){const item=heroImages[heroIndex-1];return item?'<img class="hero-photo" src="'+esc(item.src)+'" alt="首页主视觉图片">':defaultArtwork}
function heroVisual(){return '<div class="visual"><div id="hero-art" class="hero-art">'+heroArtwork()+'</div>'+(siteConfigured?(heroImages.length>1?'<div class="visual-actions"><button data-action="next-image" aria-label="切换首页图片">↻</button></div>':''):'<div class="visual-actions"><button data-action="next-image" aria-label="切换首页图片" title="切换首页图片">↻</button><button data-action="manage-images" title="管理首页图片">更换图片</button></div>')+'</div>'}
function saveImages(){try{localStorage.setItem(imageKey,JSON.stringify({images:heroImages,index:heroIndex}));return true}catch{return false}}
function updateHero(){const art=$('#hero-art');if(art)art.innerHTML=heroArtwork()}
function imageList(message=''){const list=$('#image-list');list.innerHTML=[{name:'默认植物图案',src:null},...heroImages].map((item,i)=>'<div class="image-option '+(i===heroIndex?'selected':'')+'"><button class="image-choice" data-image-select="'+i+'" aria-pressed="'+(i===heroIndex)+'">'+(item.src?'<img src="'+esc(item.src)+'" alt="">':'<div class="default-thumb" aria-hidden="true">'+defaultArtwork+'</div>')+'<span>'+esc(item.name||'图片 '+i)+'</span>'+(i===heroIndex?'<small>当前使用</small>':'')+'</button>'+(i?'<button class="remove-image" data-image-delete="'+i+'" aria-label="删除图片 '+i+'">×</button>':'')+'</div>').join('');$('#image-message').textContent=message}
function manageImages(){imageList();if($('#settings').open)$('#settings').close();if(!$('#images').open)$('#images').showModal()}
function chooseImage(i){heroIndex=i;const ok=saveImages();updateHero();imageList(ok?'':'浏览器空间不足，本次更改不会永久保存。')}
async function convertImage(file){if(!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)||file.size>20*1024*1024)throw Error('请选择小于20MB的常见图片文件');const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error('无法读取图片');let scale=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));let canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));let ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);let src=canvas.toDataURL('image/webp',.84);if(src.length>490000)src=canvas.toDataURL('image/jpeg',.62);if(src.length>490000){let small=document.createElement('canvas');small.width=Math.max(1,Math.round(canvas.width*.65));small.height=Math.max(1,Math.round(canvas.height*.65));small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);src=small.toDataURL('image/jpeg',.65)}if(src.length>490000)throw Error('图片过大，请先缩小后尝试');return {name:file.name.slice(0,80),src}}finally{URL.revokeObjectURL(url)}}
function home(){return '<section class="hero"><div class="hero-copy"><div class="english">Houttuynia Lab</div><h1>鱼腥草研究所</h1><p class="slogan"><span id="slogan">'+esc(slogans[current])+'</span>'+(!siteConfigured||slogans.length>1?'<button data-action="next-slogan" title="切换标语" aria-label="切换标语">↻</button>':'')+'</p><div class="hero-buttons"><a class="primary" href="#tools">进入研究所</a>'+(!siteConfigured?'<button class="quiet" data-action="settings">编辑标语</button>':'')+'</div></div>'+heroVisual()+'</section><section class="lower"><div class="panel"><div class="panel-head"><h2>最新动态</h2></div><div class="tabs" role="tablist" aria-label="动态分类">'+['文章','公告','项目'].map(t=>'<button role="tab" class="tab" data-tab="'+t+'">'+t+'</button>').join('')+'</div><div id="tabcontent"></div></div><div class="panel"><h2>快捷入口</h2><div class="quick-grid">'+quick('farm','▦','种田规划','90格农场')+quick('games','♧','游戏专区')+quick('gallery','▧','摄影图库')+quick('board','◌','留言板')+'</div></div></section>'}
function contentPage(id){
 const titles={blog:'博客文章',life:'生活记录',gallery:'摄影图库',board:'留言板'};
 if(id==='board')return '<h1 class="page-title">留言板</h1><div class="panel empty"><span class="quick-icon">◌</span><h2>欢迎留言</h2><a class="primary" '+linkAttrs('/guestbook')+'>打开留言板</a></div>';
 const pattern=id==='life'?/生活|日常|随笔|life|daily/i:/摄影|照片|图库|photo|gallery/i;
 const posts=id==='blog'?labData.posts:labData.posts.filter(p=>pattern.test([p.category,...p.tags].join(' ')));
 const empty=id==='blog'?articleState():!dataReceived?'正在读取 Notion…':labData.unavailable?'Notion 暂时不可用。':id==='life'?'尚无生活类记录，可在 Notion 中为文章添加「生活」分类或标签。':'尚无摄影类记录，可在 Notion 中为文章添加「摄影」分类或标签。';
 const entries=posts.length?(id==='gallery'?'<div class="gallery-grid">'+posts.map(p=>'<a class="gallery-card" '+linkAttrs(p.href)+'>'+(safeHref(p.cover)?'<img src="'+esc(safeHref(p.cover))+'" alt="" loading="lazy">':'<div class="gallery-placeholder">▧</div>')+'<b>'+esc(p.title)+'</b></a>').join('')+'</div>':articleRows(posts)):'<div class="empty"><p class="muted">'+empty+'</p></div>';
 return '<h1 class="page-title">'+titles[id]+'</h1><div class="panel content-list">'+entries+(id==='blog'?'<a class="quiet" '+linkAttrs('/archive')+'>原有博客归档</a>':'')+'</div>';
}
function page(id){if(id==='home')return home();if(id==='tools'||id==='games')return '<h1 class="page-title">'+(id==='tools'?'工具箱':'游戏专区')+'</h1><p class="page-sub">'+(id==='tools'?'实用小工具与个人项目':'游戏辅助工具')+'</p><article class="panel tool-card"><div class="farm-mini" aria-hidden="true">'+Array(90).fill('<i></i>').join('')+'</div><div><h2>90 格动态种田规划器</h2><p class="muted">作物管理、丰硕与奇异排布、每日轮收模拟。</p><a class="primary" href="#farm">打开规划器</a></div></article>';if(id==='farm')return '<div class="back-row"><a class="plain" href="#tools">返回工具箱</a><b>种田规划器</b><a class="quiet" href="farm.html" target="_blank" rel="noopener">独立打开</a></div><iframe class="frame" title="90格动态种田规划器" src="farm.html"></iframe>';return contentPage(id)}
function render(){let id=location.hash.slice(1)||'home';if(!sections.some(s=>s[0]===id)&&id!=='farm')id='home';nav();$('#main').innerHTML=page(id);if(id==='home')renderTabs();window.scrollTo(0,0)}
function settings(){const el=$('#slogan-list');el.innerHTML=slogans.map((s,i)=>'<div class="slogan-option"><input type="radio" name="slogan" id="s'+i+'" '+(i===current?'checked':'')+' value="'+i+'"><label for="s'+i+'">'+esc(s)+'</label>'+(slogans.length>1?'<button type="button" data-delete="'+i+'" aria-label="删除该标语">×</button>':'')+'</div>').join('');if(!$('#settings').open)$('#settings').showModal()}
function updateSlogan(){if(!siteConfigured)save();let x=$('#slogan');if(x)x.textContent=slogans[current];if($('#settings').open)settings()}
document.addEventListener('click',e=>{let b=e.target.closest('[data-action]');if(b){let a=b.dataset.action;if(a==='settings')settings();if(a==='next-slogan'){if(slogans.length===1){if(!siteConfigured)settings();}else{current=(current+1)%slogans.length;updateSlogan()}}if(a==='more'){$('#more-menu').innerHTML=sections.map(([id,sym,label])=>quick(id,sym,label)).join('');$('#more').showModal()}}let t=e.target.closest('[data-tab]');if(t){tab=t.dataset.tab;renderTabs()}let d=e.target.closest('[data-delete]');if(d){let i=Number(d.dataset.delete);slogans.splice(i,1);if(i<current)current--;current=Math.min(current,slogans.length-1);updateSlogan()}if(e.target.closest('#more-menu a'))$('#more').close()});
$('#slogan-list').addEventListener('change',e=>{if(e.target.name==='slogan'){current=Number(e.target.value);updateSlogan()}});$('#add-slogan').addEventListener('submit',e=>{e.preventDefault();let input=$('#new-slogan'),s=input.value.trim();if(!s||slogans.length>=30)return;if(!slogans.includes(s))slogans.push(s);current=slogans.indexOf(s);input.value='';updateSlogan()});$('#reset-slogans').onclick=()=>{slogans=[...original];current=0;updateSlogan()};$('#settings-done').onclick=()=>$('#settings').close();window.addEventListener('hashchange',()=>{render();if(isEmbedded)window.parent.postMessage({type:'houttuynia-route',route:location.hash||'#home'},location.origin)});render();

document.addEventListener('click',e=>{let action=e.target.closest('[data-action]')?.dataset.action;if(action==='manage-images')manageImages();if(action==='next-image'){if(!heroImages.length){if(!siteConfigured)manageImages()}else{heroIndex=siteConfigured?(heroIndex%heroImages.length)+1:(heroIndex+1)%(heroImages.length+1);if(!siteConfigured)saveImages();updateHero()}}const select=e.target.closest('[data-image-select]');if(select)chooseImage(Number(select.dataset.imageSelect));const remove=e.target.closest('[data-image-delete]');if(remove){let i=Number(remove.dataset.imageDelete);heroImages.splice(i-1,1);if(heroIndex===i)heroIndex=0;else if(heroIndex>i)heroIndex--;const ok=saveImages();updateHero();imageList(ok?'已移除图片。':'浏览器空间不足，本次操作仅临时生效。')}});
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
  if(/^#(?:home|blog|tools|games|life|gallery|board|farm)$/.test(route)&&location.hash!==route){history.replaceState(null,'',route)}
  render();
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
  siteConfigured=true;siteNotices=Array.isArray(c.notices)?c.notices:[];
  slogans=Array.isArray(c.slogans)&&c.slogans.length?c.slogans:[...original];current=0;
  heroImages=(Array.isArray(c.images)?c.images:[]).filter(v=>safeHref(v)).map(src=>({src:safeHref(src)}));heroIndex=heroImages.length?1:0;
  document.querySelectorAll('[data-action="settings"]').forEach(b=>b.hidden=true);
  if($('#settings').open)$('#settings').close();
  if($('#images').open)$('#images').close();
  render();
 }catch{}
}
loadSiteConfig();
