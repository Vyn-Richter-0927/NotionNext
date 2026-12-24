import {sameOrigin,validAdminKey,sessionInfo,sessionCookie,clearCookie} from '../../../lib/houttuynia/admin-session.js'
export const config={api:{bodyParser:{sizeLimit:'4kb'}}}
export default function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'仅支持 POST。'})}
 if(!sameOrigin(req))return res.status(403).json({error:'禁止跨站请求。'})
 const b=req.body||{}
 if(b.action==='logout'){res.setHeader('Set-Cookie',clearCookie());return res.status(200).json({ok:true})}
 if(b.action==='status'){const s=sessionInfo(req);return res.status(s?200:401).json(s||{error:'请登录管理后台。'})}
 if(b.action!=='login')return res.status(400).json({error:'无效操作。'})
 if((process.env.HOUTTUYNIA_ADMIN_KEY||'').length<32)return res.status(503).json({error:'管理后台尚未配置。'})
 if(!validAdminKey(b.key))return res.status(401).json({error:'管理密钥不正确。'})
 const s=sessionCookie(b.remember===true)
 res.setHeader('Set-Cookie',s.header)
 return res.status(200).json({expiresAt:s.expiresAt})
}
