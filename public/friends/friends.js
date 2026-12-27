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
 for(const category of categories){$('#home-categories').append(tile(category,'category'));if(category.id!=='shared')$('#tools-categories').append(tile(category,'category'));for(const f of category.features)$('#'+category.id+'-features').append(tile(f,'feature'))}
document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[e.dataset.icon]+'</svg>'});
const screens=Array.from(document.querySelectorAll('[data-screen]'),e=>e.id);let active='',albumReady=false,installPrompt;
const parents={shared:'shared',albums:'shared',tools:'tools',life:'tools',games:'tools',ledger:'tools',farm:'tools'};
function render(){let next=location.hash.slice(1);if(!screens.includes(next))next='home';
 if(active===next)return;if(active==='ledger'&&next!=='ledger'){$('#ledger iframe').removeAttribute('src')}if(active==='albums'&&next!=='albums'&&typeof ALBUM!=='undefined'){ALBUM.leavePage();$('#album-host').replaceChildren();albumReady=false}active=next;
 for(const id of screens)document.getElementById(id).hidden=id!==next;
 const tab=parents[next]||next;
 document.querySelectorAll('[data-tab]').forEach(el=>{el.classList.toggle('active',el.dataset.tab===tab);if(el.dataset.tab===tab)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 if(next==='albums'&&!albumReady){if(typeof ALBUM!=='undefined'){$('#album-host').innerHTML=ALBUM.root();ALBUM.render();albumReady=true}else $('#album-host').textContent='相册需要联网后重新打开。'}
 const frame=$('#'+next+' iframe');if(frame&&!frame.hasAttribute('src')){
 if(next==='ledger'&&!frame.dataset.bound){frame.dataset.bound='1';frame.addEventListener('load',()=>{try{const d=frame.contentDocument;if(d?.querySelector('#toolbox')){const style=d.createElement('style');style.textContent='#toolbox{display:none!important}';d.head.append(style);const brand=d.querySelector('.brand b');if(brand)brand.textContent='鱼腥草研究所';}}catch{}})}
 frame.src=frame.dataset.src;
 }
 window.scrollTo(0,0);requestAnimationFrame(()=>{if(active===next)window.scrollTo(0,0)});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-route]');if(b){const route=b.dataset.route;if(!screens.includes(route))return;if(location.hash!=='#'+route)history.pushState(null,'','#'+route);render()}});
window.addEventListener('hashchange',render);window.addEventListener('popstate',render);render();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
async function install(){if(installPrompt){const p=installPrompt;installPrompt=null;await p.prompt()}else $('#install-dialog').showModal()}
$('#install').addEventListener('click',install);document.querySelector('[data-install]').addEventListener('click',install);$('#close-install').addEventListener('click',()=>$('#install-dialog').close());
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)$('#install').hidden=true;
if('serviceWorker'in navigator&&window.isSecureContext){const dir=new URL('./',location.href);navigator.serviceWorker.register(new URL('sw.js',dir),{scope:dir.pathname,updateViaCache:'none'}).catch(()=>{})}
})()



