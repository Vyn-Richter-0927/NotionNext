(()=>{"use strict";
const $=id=>document.getElementById(id),root=$('account-preview');if(!root)return;
let current=null,busy=false,loaded=false;
const status=t=>{$('account-status').textContent=t};
async function api(action,data={}){const r=await fetch('/api/houttuynia/accounts',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});let d;try{d=await r.json()}catch{}if(!r.ok)throw Object.assign(Error(d?.error||'账户服务暂时不可用。'),{status:r.status});return d}
function returnToAlbum(){try{if(sessionStorage.getItem('ht_album_return')){location.hash='albums'}}catch{}}
 function clearPasswords(){for(const id of ['login-pass','register-pass','old-password','new-password']){$(id).value='';$(id).type='password'}for(const b of root.querySelectorAll('[data-show-pass]'))b.textContent='显示'}
function view(v){$('account-login').hidden=v!=='login';$('account-register').hidden=v!=='register';for(const b of root.querySelectorAll('[data-account-view]'))b.setAttribute('aria-pressed',String(b.dataset.accountView===v));$('login-error').textContent='';$('register-error').textContent='';clearPasswords()}
function render(){const signed=!!current;$('account-guest').hidden=!loaded||signed;$('account-signed').hidden=!loaded||!signed;$('account-retry').hidden=loaded;$('account-edit').hidden=true;$('account-password').hidden=true;$('edit-profile').hidden=false;$('edit-password').hidden=false;
 if(signed){$('account-name').textContent=current.nickname;$('account-username').textContent='@'+current.username;$('account-avatar').textContent=Array.from(current.nickname)[0]||'研'}}
async function job(fn,errorId){if(busy)return;busy=true;root.setAttribute('aria-busy','true');for(const b of root.querySelectorAll('button'))b.disabled=true;try{await fn()}catch(e){if(errorId)$(errorId).textContent=e.message;else status(e.message)}finally{busy=false;root.removeAttribute('aria-busy');for(const b of root.querySelectorAll('button'))b.disabled=false}}
function refresh(){return job(async()=>{loaded=false;current=null;render();status('正在连接账户服务…');try{const d=await api('status');current=d.account;loaded=true;render();status('')}catch(e){render();status(navigator.onLine===false?'当前离线，联网后重新连接。':e.message)}})}
root.addEventListener('click',e=>{const b=e.target.closest('[data-account-view]');if(b&&!busy){view(b.dataset.accountView);status('')}const sh=e.target.closest('[data-show-pass]');if(sh){const el=$(sh.dataset.showPass);el.type=el.type==='password'?'text':'password';sh.textContent=el.type==='password'?'显示':'隐藏'}});
$('account-login').addEventListener('submit',e=>{e.preventDefault();job(async()=>{$('login-error').textContent='';try{current=(await api('login',{username:$('login-user').value,password:$('login-pass').value})).account;render();status('登录成功。');returnToAlbum()}finally{clearPasswords()}},'login-error')});
$('account-register').addEventListener('submit',e=>{e.preventDefault();job(async()=>{$('register-error').textContent='';try{current=(await api('register',{username:$('register-user').value,nickname:$('register-name').value,password:$('register-pass').value,invite:$('register-invite').value})).account;$('account-register').reset();render();status('注册成功。');returnToAlbum()}finally{clearPasswords()}},'register-error')});
$('edit-profile').addEventListener('click',()=>{$('edit-name').value=current.nickname;$('account-edit').hidden=false;$('edit-profile').hidden=true;$('account-password').hidden=true;$('edit-password').hidden=false;status('')});
$('cancel-edit').addEventListener('click',()=>{render();status('')});
$('account-edit').addEventListener('submit',e=>{e.preventDefault();job(async()=>{current=(await api('profile',{nickname:$('edit-name').value})).account;render();status('资料已保存。')})});
$('edit-password').addEventListener('click',()=>{$('account-password').hidden=false;$('edit-password').hidden=true;$('account-edit').hidden=true;$('edit-profile').hidden=false;status('')});
$('cancel-password').addEventListener('click',()=>{clearPasswords();render();status('')});
$('account-password').addEventListener('submit',e=>{e.preventDefault();job(async()=>{try{await api('change-password',{oldPassword:$('old-password').value,newPassword:$('new-password').value});current=null;view('login');render();status('密码已修改，请重新登录。')}finally{clearPasswords()}})});
$('account-logout').addEventListener('click',()=>job(async()=>{await api('logout');current=null;$('account-login').reset();view('login');render();status('已退出账户。')}));
$('account-retry').addEventListener('click',refresh);
let wasProfile=false;function entering(){const onProfile=location.hash==='#profile';if(onProfile&&!wasProfile)refresh();wasProfile=onProfile}
document.addEventListener('click',e=>{if(e.target.closest('[data-route]'))queueMicrotask(entering)});window.addEventListener('hashchange',entering);window.addEventListener('popstate',entering);entering();
})();


