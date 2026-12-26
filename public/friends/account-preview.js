// Local interaction demo only. NO backend calls, permission changes or stored passwords.
(()=>{"use strict";
const $=id=>document.getElementById(id), root=$('account-preview');
if(!root)return;
const demo={username:'lab_demo',name:'研究所成员',color:'purple'}, password='demo12345', invite='LAB-DEMO';
let registered=null, current=null, pendingColor='purple';
const colors=['purple','rose','sage','blue'];
const status=t=>{$('account-status').textContent=t};
function showView(view){$('account-login').hidden=view!=='login';$('account-register').hidden=view!=='register';for(const b of root.querySelectorAll('[data-account-view]'))b.setAttribute('aria-pressed',String(b.dataset.accountView===view));$('login-error').textContent='';$('register-error').textContent='';status('')}
function showProfile(){const signed=!!current;$('account-guest').hidden=signed;$('account-signed').hidden=!signed;$('account-edit').hidden=true;$('edit-profile').hidden=false;
 if(signed){$('account-name').textContent=current.name;$('account-username').textContent='@'+current.username;const av=$('account-avatar');av.textContent=Array.from(current.name)[0]||'研';av.className='account-avatar '+(colors.includes(current.color)?current.color:'purple')}}
function clearPasswords(){for(const id of ['login-pass','register-pass']){$(id).value='';$(id).type='password';root.querySelector('[data-show-pass="'+id+'"]').textContent='显示'}}
root.addEventListener('click',e=>{const tab=e.target.closest('[data-account-view]');if(tab){clearPasswords();showView(tab.dataset.accountView)}
const show=e.target.closest('[data-show-pass]');if(show){const input=$(show.dataset.showPass);input.type=input.type==='password'?'text':'password';show.textContent=input.type==='password'?'显示':'隐藏'}
const avatar=e.target.closest('[data-avatar]');if(avatar){pendingColor=avatar.dataset.avatar;renderChoices()}});
function renderChoices(){for(const b of root.querySelectorAll('[data-avatar]'))b.setAttribute('aria-pressed',String(b.dataset.avatar===pendingColor))}
$('fill-login').addEventListener('click',()=>{$('login-user').value=registered?.username||demo.username;$('login-pass').value=password;$('login-error').textContent=''});
$('fill-register').addEventListener('click',()=>{$('register-invite').value=invite;$('register-user').value='friend_demo';$('register-name').value='新朋友';$('register-pass').value=password;$('register-error').textContent=''});
$('account-login').addEventListener('submit',e=>{e.preventDefault();const username=$('login-user').value.trim().toLowerCase();const user=registered?.username===username?registered:username===demo.username?demo:null;
if(!user||$('login-pass').value!==password){$('login-error').textContent='演示用户名或密码不正确，请使用演示账号。';clearPasswords();return}
current={...user};clearPasswords();showProfile();status('已登录演示账户。')});
$('account-register').addEventListener('submit',e=>{e.preventDefault();const username=$('register-user').value.trim().toLowerCase(),name=$('register-name').value.trim(),error=$('register-error');
if($('register-invite').value.trim().toUpperCase()!==invite){error.textContent='演示邀请码无效，请使用 LAB-DEMO。';return}
if(!/^[a-z0-9_]{3,24}$/.test(username)){error.textContent='用户名需为 3–24 位字母、数字或下划线。';return}
if(username===demo.username||username===registered?.username){error.textContent='该演示用户名已存在，请更换。';return}
if(!name||Array.from(name).length>16){error.textContent='请输入 1–16 字的昵称。';return}
if($('register-pass').value!==password){error.textContent='仅可使用固定演示密码 demo12345。';clearPasswords();return}
registered={username,name,color:'purple'};current={...registered};$('account-register').reset();clearPasswords();showProfile();status('演示注册成功。')});
$('edit-profile').addEventListener('click',()=>{pendingColor=current.color;renderChoices();$('edit-name').value=current.name;$('account-edit').hidden=false;$('edit-profile').hidden=true;status('')});
$('cancel-edit').addEventListener('click',()=>{showProfile();status('')});
$('account-edit').addEventListener('submit',e=>{e.preventDefault();if(!current)return;const name=$('edit-name').value.trim();if(!name||Array.from(name).length>16){status('请输入 1–16 字的昵称。');return}
current={...current,name,color:pendingColor};if(registered?.username===current.username)registered={...current};showProfile();status('演示资料已保存。')});
$('account-logout').addEventListener('click',()=>{current=null;$('account-login').reset();clearPasswords();showView('login');showProfile();status('已退出演示账户。')});
showProfile();showView('login');
})();
