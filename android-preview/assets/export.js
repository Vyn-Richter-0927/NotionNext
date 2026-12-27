(() => {
  if (window.__htPreviewReady) return;
  window.__htPreviewReady = true;
  let port, pending, busy = false;
  function send(msg) {
    return new Promise((resolve,reject) => {
      const timer=setTimeout(()=>{pending=null;reject(new Error('保存超时'))},20000);
      pending = result => {clearTimeout(timer);result.ok?resolve():reject(new Error(result.error||'保存失败'))};
      port.postMessage(JSON.stringify(msg));
    });
  }
  window.addEventListener('message', e => {
    if (e.source !== null || e.data !== 'ht-preview-export-v1' || !e.ports.length || port) return;
    port = e.ports[0];
    port.onmessage = e => {const cb=pending;pending=null;if(cb)cb(JSON.parse(e.data));};
    port.start();
  });
  async function save(link, owner) {
    if (busy || !port) {alert('保存功能正在准备，请稍后再试。');return}
    busy = true;
    try {
      const u = new URL(link.href,owner.location.href);
      const response = await owner.fetch(u.href,{credentials:'same-origin'});
      if (!response.ok) throw new Error('无法读取文件，请重新打开后重试');
      const blob = await response.blob();
      const type = blob.type.split(';')[0];
      if (!['image/png','image/jpeg','application/json'].includes(type)) throw new Error('不支持保存该格式');
      if (blob.size > 105*1024*1024) throw new Error('文件太大，请精简后再试');
      let name=link.download || (type==='image/jpeg'?'鱼腥草相册.jpg':type==='image/png'?'小聚账本.png':'小聚账本备份.json');
      await send({op:'start',size:blob.size,type,name});
      for(let offset=0;offset<blob.size;offset+=16384){
        const bytes=new Uint8Array(await blob.slice(offset,offset+16384).arrayBuffer());
        let str='';for(const b of bytes)str+=String.fromCharCode(b);
        await send({op:'chunk',data:btoa(str)});
      }
      await send({op:'finish'});
    } catch(e) {try{port.postMessage(JSON.stringify({op:'abort'}))}catch(_){} alert(e.message||'保存失败，请重试')}
    finally {busy=false}
  }
  function matches(a,w) {
    if(!a||!port)return false;
    try{
      let u=new URL(a.href,w.location.href);
      return (u.protocol==='blob:' && u.origin===location.origin && a.hasAttribute('download')) ||
        (u.origin===location.origin && u.protocol==='https:' && u.searchParams.get('download')==='1');
    }catch(_){return false}
  }
  const installed=new WeakSet();
  function install(w) {
    try{
      if(w.location.origin!==location.origin||installed.has(w.document))return;
      installed.add(w.document);
      const old=w.HTMLAnchorElement.prototype.click;
      w.HTMLAnchorElement.prototype.click=function(){if(matches(this,w)){save(this,w);return}return old.call(this)};
      w.document.addEventListener('click',e=>{const a=e.target.closest?.('a');if(matches(a,w)){e.preventDefault();e.stopImmediatePropagation();save(a,w)}},true);
      function frames(){for(const f of w.document.querySelectorAll('iframe')){if(!f.__htListening){f.__htListening=true;f.addEventListener('load',()=>install(f.contentWindow))}install(f.contentWindow)}}
      new w.MutationObserver(frames).observe(w.document.documentElement,{childList:true,subtree:true});
      frames();
    }catch(_){}
  }
  install(window);
  const style=document.createElement("style");style.textContent="#install{display:none!important}";document.head.appendChild(style);
})();
