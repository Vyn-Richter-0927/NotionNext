import Head from 'next/head'
import { useEffect, useRef } from 'react'

const routePattern = /^#(?:home|overview|blog|tools|games|life|gallery|board|farm)$/

export default function Launcher ({ launcherData }) {
  const frame = useRef(null)
  const send = useRef(null)
  useEffect(() => {
    const origin = window.location.origin
    const sendData = () => frame.current?.contentWindow?.postMessage({
      type: 'houttuynia-data',
      data: launcherData,
      route: routePattern.test(window.location.hash) ? window.location.hash : '#home'
    }, origin)
    send.current = sendData
    const receive = event => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'houttuynia-ready') sendData()
      if (event.data?.type === 'houttuynia-route' && routePattern.test(event.data.route)) {
        const next = event.data.route === '#home' ? '' : event.data.route
        if (window.location.hash !== next) {
          window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + next)
        }
      }
    }
    const hashChange = () => sendData()
    window.addEventListener('message', receive)
    window.addEventListener('hashchange', hashChange)
    sendData()
    return () => {
      window.removeEventListener('message', receive)
      window.removeEventListener('hashchange', hashChange)
      send.current = null
    }
  }, [launcherData])
  return (
    <>
      <Head>
        <title>鱼腥草研究所 · Houttuynia Lab</title>
        <meta name='description' content='鱼腥草研究所：个人博客、工具箱、生活记录、游戏专区、摄影图库与留言板。' />
        <meta name='theme-color' content='#ffffff' />
      </Head>
      <iframe
        ref={frame}
        title='鱼腥草研究所'
        src='/houttuynia/launcher.html?v=20261225-admin2'
        onLoad={() => send.current?.()}
        style={{ position: 'fixed', inset: 0, display: 'block', width: '100%', height: '100%', border: 0, background: '#fff' }}
      />
      <noscript><p><a href='/archive'>查看原有博客文章</a></p></noscript>
    </>
  )
}



