import OfficialArticle from '@/components/houttuynia/OfficialArticle'

const post = { id: 'guestbook', title: '留言板', summary: '给鱼腥草研究所留句话吧。', href: '/guestbook', publishDay: '', category: '', tags: [] }

function Guestbook() {
  return <OfficialArticle post={post} blocks={[]} />
}
Guestbook.houttuyniaLauncher = true
export default Guestbook
