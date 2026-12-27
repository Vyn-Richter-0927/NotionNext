(()=>{"use strict";
const $=s=>document.querySelector(s);
const icons={people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',life:'<path d="M12 21C8 18 3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-5 9-9 12z"/>',home:'<path d="m3 11 9-8 9 8M5 10v10h14V10M9 20v-6h6v6"/>',images:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 5 5 3-3 4 4"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 5h5"/>',game:'<path d="M7 7h10a4 4 0 0 1 4 3.5l1 5.5a2 2 0 0 1-3.4 1.8L15 15H9l-3.6 2.8A2 2 0 0 1 2 16l1-5.5A4 4 0 0 1 7 7zM7 9v5m-2.5-2.5h5m5.5-1h.01m3 2h.01"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'};
// A single catalog controls every category and feature listing.
const categories=[
 {id:'shared',name:'共享空间',icon:'people',description:'与朋友一起分享和记录',features:[{id:'albums',name:'共享相册',icon:'images',description:'共同保存照片与回忆'}]},
 {id:'life',name:'日常生活',icon:'life',description:'日常生活中的便利工具',features:[{id:'ledger',name:'小聚账本',icon:'wallet',description:'聚会消费记录与 AA 结算'}]},
 {id:'games',name:'游戏专区',icon:'game',description:'游戏规划与辅助工具',features:[{id:'farm',name:'动态种田规划',icon:'game',description:'种植、收获与轮作安排'}]}
];
function tile(item,kind){const b=document.createElement('button');b.type='button';b.className=kind==='category'?'category-card':'feature';b.dataset.route=item.id;
 const picture=document.createElement('span');picture.className='feature-icon '+item.id+'-icon';picture.dataset.icon=item.icon;
 const details=document.createElement('span');details.className='card-details';const name=document.createElement('strong');name.textContent=item.name;const description=document.createElement('small');description.textContent=item.description;details.append(name,description);
 const arrow=document.createElement('span');arrow.className='chevron';arrow.textContent='›';arrow.setAttribute('aria-hidden','true');b.append(picture,details,arrow);return b}
 $('#home-categories').replaceChildren();$('#home-categories').removeAttribute('aria-busy');
 for(const category of categories){$('#home-categories').append(tile(category,'category'));if(category.id!=='shared')$('#tools-categories').append(tile(category,'category'));for(const f of category.features)$('#'+category.id+'-features').append(tile(f,'feature'))}
document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[e.dataset.icon]+'</svg>'});
const screens=Array.from(document.querySelectorAll('[data-screen]'),e=>e.id);let active='',albumReady=false,installPrompt,albumLoad=null;
const parents={shared:'shared',albums:'shared',tools:'tools',life:'tools',games:'tools',ledger:'tools',farm:'tools'};
function loadAlbumScript(){
 if(typeof ALBUM!=='undefined')return Promise.resolve();
 if(!albumLoad)albumLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/houttuynia/album.js?v=20261227-photo-interactions';script.onload=()=>{if(typeof ALBUM!=='undefined')resolve();else{script.remove();albumLoad=null;reject(Error('相册组件未加载'))}};script.onerror=()=>{script.remove();albumLoad=null;reject(Error('相册组件加载失败'))};document.head.append(script)});
 return albumLoad
}
async function openAlbums(){
 const host=$('#album-host');host.innerHTML='<div class="info-card"><p role="status">正在打开相册…</p></div>';
 try{await loadAlbumScript();if(active!=='albums'||albumReady)return;host.innerHTML=ALBUM.root();ALBUM.render();albumReady=true}
 catch{if(active==='albums')host.innerHTML='<div class="info-card"><p>相册暂时无法加载，请检查网络。</p><button class="install-btn" type="button" data-retry-album>重试</button></div>'}
}

function loadFrame(route){
 const frame=$('#'+route+' iframe');if(!frame||frame.hasAttribute('src'))return;
 const panel=frame.parentElement;let notice=panel.querySelector('.frame-offline');
 if(navigator.onLine===false){frame.hidden=true;if(!notice){notice=document.createElement('div');notice.className='info-card frame-offline';notice.innerHTML='<p>此工具暂时无法打开，请联网后重试。</p><button class="install-btn" type="button" data-retry-frame>重试</button>';panel.append(notice)}return}
 notice?.remove();frame.hidden=false;
 if(route==='ledger'&&!frame.dataset.bound){frame.dataset.bound='1';frame.addEventListener('load',()=>{try{const d=frame.contentDocument;if(d?.querySelector('#toolbox')){const style=d.createElement('style');style.textContent='#toolbox{display:none!important}';d.head.append(style);const brand=d.querySelector('.brand b');if(brand)brand.textContent='鱼腥草研究所';}}catch{}})}
 frame.src=frame.dataset.src;
}
function render(){let next=location.hash.slice(1);if(!screens.includes(next))next='home';
 if(active===next)return;if(active==='ledger'&&next!=='ledger'){$('#ledger iframe').removeAttribute('src')}if(active==='albums'&&next!=='albums'){if(typeof ALBUM!=='undefined'&&albumReady)ALBUM.leavePage();$('#album-host').replaceChildren();albumReady=false}active=next;
 for(const id of screens)document.getElementById(id).hidden=id!==next;
 const tab=parents[next]||next;
 document.querySelectorAll('[data-tab]').forEach(el=>{el.classList.toggle('active',el.dataset.tab===tab);if(el.dataset.tab===tab)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 if(next==='albums'&&!albumReady)openAlbums();
 loadFrame(next);
 window.scrollTo(0,0);requestAnimationFrame(()=>{if(active===next)window.scrollTo(0,0)});
}
document.addEventListener('click',e=>{if(e.target.closest('[data-retry-frame]')){loadFrame(active);return}if(e.target.closest('[data-retry-album]')){openAlbums();return}const b=e.target.closest('[data-route]');if(b){const route=b.dataset.route;if(!screens.includes(route))return;if(location.hash!=='#'+route)history.pushState(null,'','#'+route);render()}});
window.addEventListener('hashchange',render);window.addEventListener('popstate',render);render();
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ua=navigator.userAgent||'',wechat=/MicroMessenger/i.test(ua),ios=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1),android=/Android/i.test(ua);
const appURL=new URL('/friends/app',location.origin).href;
function installStatus(){const installed=standalone();$('#install').hidden=installed;document.querySelector('[data-install]').hidden=installed;$('#install-state').textContent=installed?'当前已从桌面打开。':'添加到桌面后可独立打开。'}
function guidance(){
 const area=$('#install-steps');
 if(wechat)area.innerHTML='<p>微信内可以继续浏览。安装请点右上角「···」，选择在浏览器打开，再按对应手机的安装步骤操作。</p><p>若没有浏览器打开选项，复制下方链接到手机浏览器。</p>';
 else if(ios)area.innerHTML='<ol><li>在 Safari 打开本应用。</li><li>通过分享菜单选择「添加到主屏幕」。</li><li>如果出现「作为网页 App 打开」选项，请保持开启，再点添加。</li></ol>';
 else if(android)area.innerHTML='<ol><li>使用支持 PWA 的浏览器打开应用。</li><li>在菜单中选择「安装应用」或「添加到主屏幕」（具体名称因浏览器而异）。</li></ol>';
 else area.innerHTML='<p>在支持安装的浏览器中，通过地址栏或菜单的安装入口添加到桌面。如果浏览器未提供安装选项，可直接使用网页。</p>';
 $('#install-feedback').textContent='';$('#app-link').hidden=true;$('#app-link').value=appURL;$('#install-dialog').showModal()
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
async function install(){
 if(standalone())return;
 if(installPrompt&&!wechat){const prompt=installPrompt;installPrompt=null;try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==='accepted')$('#install-state').textContent='已提交安装请求。';return}catch{}}
 guidance()
}
$('#install').addEventListener('click',install);document.querySelector('[data-install]').addEventListener('click',install);$('#close-install').addEventListener('click',()=>$('#install-dialog').close());
$('#copy-app-link').addEventListener('click',async()=>{const input=$('#app-link');try{await navigator.clipboard.writeText(appURL);$('#install-feedback').textContent='链接已复制。';return}catch{}input.hidden=false;input.focus();input.select();try{if(document.execCommand('copy')){$('#install-feedback').textContent='链接已复制。';return}}catch{}$('#install-feedback').textContent='请长按链接复制。'});
window.addEventListener('appinstalled',()=>{installPrompt=null;$('#install-state').textContent='安装完成，可从手机桌面打开。';$('#install').hidden=true;document.querySelector('[data-install]').hidden=true});
installStatus();try{matchMedia('(display-mode: standalone)').addEventListener('change',installStatus)}catch{}
const networkState=()=>{$('#offline-note').hidden=navigator.onLine!==false};
window.addEventListener('online',()=>{networkState();loadFrame(active)});window.addEventListener('offline',networkState);networkState();

// No automatic reload when users are editing a ledger or uploading photos.
let registration=null,updateRequested=false,checking=false;
const updateText=t=>{$('#update-state').textContent=t};
function waiting(){const ready=!!registration?.waiting;$('#apply-update').hidden=!ready;if(ready)updateText('有新版本可用。请先保存正在编辑的内容，再更新。');return ready}
function monitor(reg){registration=reg;waiting();const watch=w=>{if(!w)return;w.addEventListener('statechange',()=>{if(w.state==='installed')waiting();if(w.state==='redundant'&&checking)updateText('暂时无法获取完整更新，请稍后再试。')})};watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing))}
const swSupported='serviceWorker'in navigator&&window.isSecureContext;
const regPromise=swSupported?navigator.serviceWorker.register('/friends/sw.js',{scope:'/friends/',updateViaCache:'none'}).then(reg=>{monitor(reg);return reg}).catch(()=>null):Promise.resolve(null);
if(swSupported)navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updateRequested){updateRequested=false;location.reload()}else waiting()});
$('#check-update').addEventListener('click',async()=>{
 if(checking)return;if(navigator.onLine===false){updateText('当前离线，请联网后检查更新。');return}
 if(!swSupported){updateText('当前浏览器不支持后台更新，重新打开网页即可获取新版本。');return}
 checking=true;$('#check-update').disabled=true;updateText('正在检查更新…');
 try{const reg=registration||await regPromise;if(!reg){updateText('暂时无法启用后台更新，请重新打开应用。');return}
  await reg.update();if(!waiting()){const w=reg.installing;if(w){updateText('正在下载新版本…');await new Promise(resolve=>{let timer=setTimeout(resolve,12000);const check=()=>{if(['installed','activated','redundant'].includes(w.state)){clearTimeout(timer);w.removeEventListener('statechange',check);resolve()}};w.addEventListener('statechange',check);check()})}if(!waiting())updateText(reg.installing?'仍在下载，请稍后再检查。':'当前没有待安装更新。')}
 }catch{updateText('更新检查失败，请稍后重试。')}finally{checking=false;$('#check-update').disabled=false}
});
$('#apply-update').addEventListener('click',()=>{if(!registration?.waiting){waiting();return}if(!confirm('确认已经保存账单及其他编辑内容？更新后将重新打开应用。'))return;updateRequested=true;$('#apply-update').disabled=true;updateText('正在更新…');registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});setTimeout(()=>{if(updateRequested){updateRequested=false;$('#apply-update').disabled=false;updateText('更新暂未完成，可重新打开应用。')}},12000)});
})()
