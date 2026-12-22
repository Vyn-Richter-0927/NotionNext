import Head from 'next/head'
import { useEffect } from 'react'
import { loadExternalResource } from '@/lib/utils'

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
function Comments({ post }) {
  const appId = process.env.NEXT_PUBLIC_COMMENT_CUSDIS_APP_ID
  useEffect(() => {
    if (!appId) return
    let current = true
    async function start() {
      try {
        await loadExternalResource('https://cusdis.com/js/widget/lang/zh-cn.js', 'js')
        await loadExternalResource(process.env.NEXT_PUBLIC_COMMENT_CUSDIS_SCRIPT_SRC || '/js/cusdis.es.js', 'js')
        if (current) window.CUSDIS?.initial()
      } catch { /* comment service can be retried on reload */ }
    }
    start()
    return () => { current = false }
  }, [post.id, appId])
  return <section className='lab-comments'><h2>评论</h2>{appId ? <div key={post.id} id='cusdis_thread' lang='zh-cn' data-host={process.env.NEXT_PUBLIC_COMMENT_CUSDIS_HOST || 'https://cusdis.com'} data-app-id={appId} data-page-id={post.id} data-page-url={'https://www.adjudicator.top' + post.href} data-page-title={post.title} data-theme='light'/> : <p>评论服务尚未配置。</p>}</section>
}
export default function OfficialArticle({ post, blocks }) {
  return <div className='lab-article'>
    <Head><title>{post.title} | 鱼腥草研究所</title><meta name='description' content={post.summary}/></Head>
    <nav><a href='/'>鱼腥草研究所 <span>HOUTTUYNIA LAB</span></a><a href='/#blog'>返回文章 ↗</a></nav>
    <main><header><p className='lab-date'>{post.publishDay}{post.category ? ' · '+post.category : ''}</p><h1>{post.title}</h1>{post.tags.length > 0 && <p className='lab-tags'>{post.tags.join('　·　')}</p>}</header>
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
    .lab-article .lab-comments{border-top:1px solid #eae6ef;margin-top:56px;padding-top:28px}
    @media(max-width:600px){.lab-article nav{padding:18px 20px;font-size:14px}.lab-article nav span{display:none}.lab-article main{padding-top:36px}}
    `}</style>
  </div>
}
