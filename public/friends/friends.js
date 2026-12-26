(()=>{"use strict";
const $=s=>document.querySelector(s);
const icons={home:'<path d="m3 11 9-8 9 8M5 10v10h14V10M9 20v-6h6v6"/>',images:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 5 5 3-3 4 4"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 5h5"/>',game:'<path d="M7 7h10a4 4 0 0 1 4 3.5l1 5.5a2 2 0 0 1-3.4 1.8L15 15H9l-3.6 2.8A2 2 0 0 1 2 16l1-5.5A4 4 0 0 1 7 7zM7 9v5m-2.5-2.5h5m5.5-1h.01m3 2h.01"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'};
document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[e.dataset.icon]+'</svg>'});
const screens=['home','albums','tools','ledger','farm','profile'];let active='',albumReady=false,installPrompt;
function render(){let next=location.hash.slice(1);if(!screens.includes(next))next='home';
 if(active===next)return;active=next;
 for(const id of screens)document.getElementById(id).hidden=id!==next;
 const tab=['ledger','farm'].includes(next)?'tools':next;
 document.querySelectorAll('[data-tab]').forEach(el=>{el.classList.toggle('active',el.dataset.tab===tab);if(el.dataset.tab===tab)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 if(next==='albums'&&!albumReady){if(typeof ALBUM!=='undefined'){$('#albums').innerHTML=ALBUM.root();ALBUM.render();albumReady=true}else $('#albums').textContent='相册需要联网后重新打开。'}
 const frame=$('#'+next+' iframe');if(frame&&!frame.hasAttribute('src')){
 if(next==='ledger')frame.addEventListener('load',()=>{try{const d=frame.contentDocument;if(d?.querySelector('#toolbox')){const style=d.createElement('style');style.textContent='#toolbox{display:none!important}';d.head.append(style);const brand=d.querySelector('.brand b');if(brand)brand.textContent='朋友空间';}}catch{}});
 frame.src=frame.dataset.src;
 }
 window.scrollTo(0,0);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-route]');if(b){location.hash=b.dataset.route;render()}});
window.addEventListener('hashchange',render);render();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
async function install(){if(installPrompt){const p=installPrompt;installPrompt=null;await p.prompt()}else $('#install-dialog').showModal()}
$('#install').addEventListener('click',install);document.querySelector('[data-install]').addEventListener('click',install);$('#close-install').addEventListener('click',()=>$('#install-dialog').close());
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)$('#install').hidden=true;
if('serviceWorker'in navigator&&window.isSecureContext){const dir=new URL('./',location.href);navigator.serviceWorker.register(new URL('sw.js',dir),{scope:dir.pathname,updateViaCache:'none'}).catch(()=>{})}
})()
