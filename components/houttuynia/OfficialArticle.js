import Head from 'next/head'
import { useEffect, useState } from 'react'
import Script from 'next/script'

function Rich({ items = [] }) {
  return items.map((t,i) => {
    let el = t.text
    if (t.code) el = <code>{el}</code>
    if (t.bold) el = <strong>{el}</strong>
    if (t.italic) el = <em>{el}</em>
    if (t.underline) el = <u>{el}</u>
    if (t.strike) el = <s>{el}</s>
    if (t.href) el = <a href={t.href} target='_blank' rel='noreferrer'>{el}</a>
    return <span key={i}>{el}</span>
  })
}
function Blocks({ blocks = [] }) {
  return blocks.map((b,i) => {
    const r = <Rich items={b.rich} />
    const c = b.children.length ? <Blocks blocks={b.children} /> : null
    switch (b.type) {
      case 'heading_1': return <h2 key={b.id}>{r}</h2>
      case 'heading_2': return <h3 key={b.id}>{r}</h3>
      case 'heading_3': return <h4 key={b.id}>{r}</h4>
      case 'paragraph': return <div key={b.id}><p>{r}</p>{c}</div>
      case 'bulleted_list_item': return <ul key={b.id}><li>{r}{c}</li></ul>
      case 'numbered_list_item': {
        let n=1; for (let j=i-1;j>=0 && blocks[j].type==='numbered_list_item';j--) n++
        return <ol key={b.id} start={n}><li>{r}{c}</li></ol>
      }
      case 'to_do': return <div key={b.id}>{b.checked ? '☑' : '☐'} {r}{c}</div>
      case 'toggle': return <details key={b.id}><summary>{r}</summary>{c}</details>
      case 'quote': case 'callout': return <blockquote key={b.id}>{r}{c}</blockquote>
      case 'code': return <pre key={b.id}><code>{b.rich.map(t=>t.text).join('')}</code></pre>
      case 'divider': return <hr key={b.id}/>
      case 'image': return b.url ? <figure key={b.id}><img src={b.url} alt={b.caption.map(t=>t.text).join('')} loading='lazy'/><figcaption><Rich items={b.caption}/></figcaption></figure> : null
      case 'bookmark': case 'link_preview': return b.url ? <p key={b.id}><a href={b.url} target='_blank' rel='noreferrer'>{b.url}</a></p> : null
      case 'table': return <div key={b.id} className='lab-table'><table><tbody>{b.children.filter(x=>x.type==='table_row').map(row=><tr key={row.id}>{row.cells.map((cell,j)=><td key={j}><Rich items={cell}/></td>)}</tr>)}</tbody></table></div>
      case 'equation': return <pre key={b.id}>{b.expression}</pre>
      default: return <div key={b.id}>{r}{c}</div>
    }
  })
}
// The backend URL is public; database and storage credentials remain server-side.
function Comments({ post }) {
  const configuredBackend = process.env.NEXT_PUBLIC_HOUTTUYNIA_TWIKOO_URL
  // Migrate the previous Vercel alias to our own domain; keep other configured endpoints intact.
  const backend = /^https:\/\/houttuynia-comments\.vercel\.app\/?$/i.test(configuredBackend || '')
    ? 'https://comments.adjudicator.top'
    : configuredBackend
  const version = process.env.NEXT_PUBLIC_HOUTTUYNIA_TWIKOO_VERSION || '2.0.20'
  const [status, setStatus] = useState('loading')
  const [ready, setReady] = useState(false)
  const valid = /^https:\/\/[^\s]+$/.test(backend || '') && /^\d+\.\d+\.\d+$/.test(version)
  // Use the original Notion UUID, not the mutable article slug or hostname.
  const commentPath = '/houttuynia/comments/' + post.id.toLowerCase().replace(/-/g, '')
  useEffect(() => {
    if (!valid || !ready) return
    let active = true
    const timer = setTimeout(() => { if (active) setStatus('service-error') }, 30000)
    setStatus('loading')
    Promise.resolve().then(() => window.twikoo.init({
      envId: backend,
      el: '#lab-twikoo',
      path: commentPath,
      lang: 'zh-CN',
      onCommentLoaded: () => { if (active) { clearTimeout(timer); setStatus('ready') } }
    })).catch(() => { if (active) { clearTimeout(timer); setStatus('service-error') } })
    return () => { active = false; clearTimeout(timer) }
  }, [backend, valid, ready, commentPath])
  return <section className='lab-comments'>
    <h2>{post.id === 'guestbook' ? '留言' : '评论'}</h2>
    {!valid ? <p role='status'>评论服务正在配置，暂时不能发表评论。</p> : <>
      <Script src={'/houttuynia/vendor/twikoo/' + version + '/twikoo.min.js'} strategy='afterInteractive' onReady={() => setReady(true)} onError={() => setStatus('script-error')} />
      {status === 'loading' && <p role='status'>正在加载评论…</p>}
      {(status === 'script-error' || status === 'service-error') && <p role='status'>{status === 'script-error' ? '评论组件加载失败' : '评论服务连接超时或失败'}，请稍后<a href={post.id === 'guestbook' ? '/guestbook' : post.href}>刷新页面</a>重试。</p>}
      <div id='lab-twikoo' key={commentPath} />
    </>}
  </section>
}
export default function OfficialArticle({ post, blocks }) {
  return <div className='lab-article'>
    <Head><title>{post.title} | 鱼腥草研究所</title><meta name='description' content={post.summary}/></Head>
    <nav><a href='/'>鱼腥草研究所 <span>HOUTTUYNIA LAB</span></a><a href={post.id === 'guestbook' ? '/#board' : '/#blog'}>{post.id === 'guestbook' ? '返回研究所' : '返回文章'} ↗</a></nav>
    <main><header>{post.publishDay && <p className='lab-date'>{post.publishDay}{post.category ? ' · '+post.category : ''}</p>}<h1>{post.title}</h1>{post.tags.length > 0 && <p className='lab-tags'>{post.tags.join('　·　')}</p>}</header>
    <article><Blocks blocks={blocks}/></article><Comments post={post}/></main>
    <style jsx global>{`
    .lab-article{min-height:100vh;background:#fff;color:#302c34;font-family:YouYuan,"幼圆","Microsoft YaHei",system-ui,sans-serif;font-size:16px}
    .lab-article nav{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:24px max(24px,calc((100vw - 920px)/2));border-bottom:1px solid #efedf2;color:#6d587d;font-weight:600}
    .lab-article nav span{font-size:10px;letter-spacing:.14em;margin-left:12px}
    .lab-article main{max-width:820px;margin:0 auto;padding:64px 24px 100px}
    .lab-article header{border-bottom:1px solid #eae6ef;padding-bottom:28px;margin-bottom:32px}
    .lab-article h1{font-size:clamp(28px,5vw,46px);line-height:1.35;letter-spacing:.045em;margin:12px 0}
    .lab-article .lab-date,.lab-article .lab-tags{color:#86768f;font-size:14px}
    .lab-article article{line-height:1.9;overflow-wrap:anywhere}
    .lab-article p{margin:0 0 .9em;white-space:pre-wrap}
    .lab-article article h2,.lab-article article h3,.lab-article article h4{font-weight:600;margin:1.6em 0 .65em}
    .lab-article article h2,.lab-article .lab-comments h2{font-size:25px}.lab-article article h3{font-size:21px}.lab-article article h4{font-size:18px}
    .lab-article article a{color:#765a97;text-decoration:underline}
    .lab-article ul,.lab-article ol{padding-left:1.6em;margin:.4em 0}.lab-article ul{list-style:disc}.lab-article ol{list-style:decimal}
    .lab-article blockquote{border-left:3px solid #bcaaca;background:#faf8fc;padding:12px 18px;margin:1em 0}
    .lab-article pre{background:#f6f3f8;padding:16px;border-radius:8px;overflow:auto;white-space:pre-wrap}
    .lab-article img{max-width:100%;height:auto;border-radius:8px}.lab-article figure{margin:1em 0}.lab-article figcaption{font-size:13px;color:#887b90;text-align:center}
    .lab-article .lab-table{overflow:auto}.lab-article td{border:1px solid #e9e5ee;padding:8px}
    /* Keep the comment UI consistent with the launcher, without changing stored comments. */
    .lab-article #lab-twikoo{
      --tk-color-primary:#77638f;--el-color-primary:#77638f;
      --el-color-primary-light-3:#9b8bab;--el-color-primary-light-5:#b6a8c2;
      --el-color-primary-light-7:#d4c9de;--el-color-primary-light-9:#f5f1f7;
      --el-color-primary-dark-2:#655171;overflow-wrap:anywhere;
    }
    /* Twikoo metadata can sit outside .tk-submit and may use an inline width. */
    .lab-article #lab-twikoo .tk-meta-input{
      display:flex!important;flex-wrap:wrap!important;justify-content:flex-start!important;
      align-items:center!important;align-self:flex-start!important;gap:8px;
      width:100%!important;max-width:250px!important;min-width:0!important;flex-grow:0!important;
    }
    .lab-article #lab-twikoo .tk-meta-input .el-input,
    .lab-article #lab-twikoo .tk-meta-input.el-input,
    .lab-article #lab-twikoo .tk-meta-input .el-input-group{
      flex:0 1 250px!important;width:100%!important;max-width:250px!important;min-width:0!important;margin:0!important;
    }
    .lab-article #lab-twikoo .tk-meta-input .el-input-group__prepend{white-space:nowrap}
    .lab-article #lab-twikoo .tk-row.actions .tk-preview,
    .lab-article #lab-twikoo .tk-preview,
    .lab-article #lab-twikoo .__markdown,
    .lab-article #lab-twikoo .tk-row.actions a[href*="markdown" i]{display:none!important}
    .lab-article #lab-twikoo .tk-submit .tk-input{width:100%;min-width:0}
    .lab-article #lab-twikoo .el-input__inner,.lab-article #lab-twikoo .el-textarea__inner,.lab-article #lab-twikoo .el-input__wrapper{border-color:#e4dce9;color:#302c34;background:#fff;font-family:inherit;box-shadow:none}
    .lab-article #lab-twikoo .el-input__wrapper{box-shadow:0 0 0 1px #e4dce9 inset}
    .lab-article #lab-twikoo .el-input-group__prepend{background:#f5f1f7;border-color:#e4dce9;color:#655171;box-shadow:none}
    .lab-article #lab-twikoo .el-input__inner:focus,.lab-article #lab-twikoo .el-textarea__inner:focus{border-color:#a996bd;outline:none}
    .lab-article #lab-twikoo .el-input__wrapper.is-focus{box-shadow:0 0 0 1px #a996bd inset}
    .lab-article #lab-twikoo .el-button--primary,.lab-article #lab-twikoo .tk-send{background:#77638f;border-color:#77638f;color:#fff}
    .lab-article #lab-twikoo .el-button--primary:not(:disabled):not(.is-disabled):hover,.lab-article #lab-twikoo .tk-send:not(:disabled):hover{background:#655171;border-color:#655171;color:#fff}
    .lab-article #lab-twikoo .el-button--primary:is(:disabled,.is-disabled),.lab-article #lab-twikoo .tk-send:disabled{background:#e4dce9;border-color:#e4dce9;color:#756582;cursor:not-allowed}
    .lab-article #lab-twikoo .el-button--default,.lab-article #lab-twikoo .tk-preview,.lab-article #lab-twikoo .tk-cancel{background:#fff;color:#77638f;border-color:#e4dce9}
    .lab-article #lab-twikoo .el-button--default:not(:disabled):hover{background:#f5f1f7;border-color:#b6a8c2;color:#655171}
    .lab-article #lab-twikoo .tk-icon,.lab-article #lab-twikoo .tk-action-icon,.lab-article #lab-twikoo .tk-action-count,.lab-article #lab-twikoo .tk-nick,.lab-article #lab-twikoo .tk-ruser{color:#77638f}
    .lab-article #lab-twikoo .tk-action-icon svg,.lab-article #lab-twikoo .tk-icon svg{fill:currentColor}
    .lab-article #lab-twikoo .tk-action-icon:hover,.lab-article #lab-twikoo .tk-action-icon-solid{color:#655171}
    .lab-article #lab-twikoo .tk-content a{color:#77638f}
    .lab-article #lab-twikoo .tk-send:focus-visible,.lab-article #lab-twikoo .el-button:focus-visible{outline:2px solid #77638f;outline-offset:2px}
    @media(max-width:600px){.lab-article #lab-twikoo .tk-meta-input{max-width:min(210px,100%)!important}.lab-article #lab-twikoo .tk-meta-input .el-input{max-width:100%!important}}.lab-article .lab-comments p[role=status]{color:#86768f;font-size:14px;margin-top:12px}.lab-article .lab-comments{border-top:1px solid #eae6ef;margin-top:56px;padding-top:28px}
    @media(max-width:600px){.lab-article nav{padding:18px 20px;font-size:14px}.lab-article nav span{display:none}.lab-article main{padding-top:36px}}
    `}</style>
  </div>
}
