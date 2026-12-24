# 鱼腥草研究所：共享相册（免费、私密）
 
本功能基于原 NotionNext 网站。保留原 Notion 文章、站点公告配置、留言板、种田规划器，加入已确认的启动页、全局总览和纯图片相册。没有引入新的付费 SDK 或依赖。
 
## 1. 创建免费 Supabase 项目
 
登录 https://supabase.com/dashboard，在 **Free** 组织中创建专用项目（如 houttuynia-albums）。建议明确选择 Southeast Asia (Singapore)，而不是 Auto；区域创建后不可直接修改。不要升级 Pro，不要绑定付费项目，不要购买自定义域名或额外服务。请自行保存数据库密码。创建后进入 SQL Editor，新建查询，完整粘贴同目录 `houttuynia-albums.sql` 并运行一次（可重复运行）。检查 Storage 中名为 `houttuynia-private-albums` 的 bucket 是 **Private**，不是 Public。
 
## 2. 在 Vercel 配置服务器环境变量
 
在现有 NotionNext 的 Vercel Project → Settings → Environment Variables 中设置以下四项。**先只应用 Preview 环境**，在预览部署验证后再添加到 Production。不得写入 GitHub、前端代码、公开截图或聊天；不要使用 NEXT_PUBLIC_ 前缀。
 
| 变量名 | 值 |
|---|---|
| SUPABASE_URL | Supabase 项目 URL（Connect 或项目设置，例如 https://项目编号.supabase.co） |
| SUPABASE_SECRET_KEY | Supabase 项目 Settings → API Keys 的 Secret key（sb_secret_…）；旧项目也可使用 SUPABASE_SERVICE_ROLE_KEY 变量保存 legacy service_role |
| ALBUM_SESSION_SECRET | 独立随机字符串，至少 32 字符，建议 64 字符十六进制 |
| ALBUM_ADMIN_CODE | 独立的强随机管理员口令，至少 24 字符，仅站主知道 |
 
随机值可用本地密码管理器独立生成两组，也可在终端分别运行两次 `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`。不要将终端输出发送到聊天；两项必须不同。妥善备份管理员口令与 session secret：修改 session secret 会导致旧设备访问和原邀请码失效。
 
## 3. 验证后上线
 
部署本功能分支的 Preview（部署前确认 Vercel 仍为现有免费或原有计划）。验证：
 
1. 进入研究所 → 共享相册 → 创建相册，输入管理员口令。
2. 上传一张测试照片，检查不显示文件名；点击照片可看备注、下载高清版。
3. 用无痕窗口或另一台设备打开**同一个预览站点域名**，未输入邀请码时不得看到任何相册；输入相册邀请码后才能查看和上传。
4. 访客尝试管理相册或修改别人的照片，必须被拒绝；管理员可操作全部照片。
5. 如需撤回访问，在管理员邀请码弹窗选择重置邀请码并移除普通访客。新邀请码重新邀请。原有成员的图片访问会在下一次请求时被拒绝；已经下载的内容无法追回。
6. 验证通过后把变量设置到 Production（不要更改公开仓库文件），再合并部署；正式域名和预览域名浏览器身份不互通，需要重新加入或管理员恢复。
 
## 4. 免费与隐私边界
 
- Supabase Free：当前官方标注 1 GB 文件储存、500 MB 数据库、5 GB 普通流量与 5 GB 缓存流量。免费项目闲置可能暂停；达到额度可能限制服务。不要升级收费套餐。
- 本应用保守地以数据库事务累计照片和缩略图的字节数，限制 800,000,000 字节（800 MB），包含未完成的预留上传；独立项目为其他开销留出余量。真实平台用量以 Supabase Dashboard 为准。
- 单张选择原文件最大 20 MiB，转换成最长边 2400 像素、最大 2,000,000 字节 JPEG；缩略图最长边 600，最大 250,000 字节。浏览器像素重绘不保留原始 EXIF，服务器再次移除 JPEG 头部的 APP 和注释段；不存原始文件名。GIF 保存静态图像，透明背景转成白色。下载的是处理过的高清 JPEG，不是未修改的原文件。
- 相册上限 50 个，每相册最多 1000 张；上传按张顺序处理、每 10 分钟每来源最多 80 次上传尝试（防滥用），达到限制可稍后重试。容量不足后拒绝上传，不触发套餐升级。
- 文件存于 Private bucket。表开启 RLS 并撤销匿名、普通账号的表读写权限，后端使用服务器 Secret Key 校验设备身份及相册 membership 后读取私有存储，并通过本站域名返回 JPEG；图片和下载均不向浏览器暴露 Supabase 地址或签名链接。每次读取重新检查权限，不公开缓存。邀请码视为保密凭据，不要把它发到公共页面。浏览器设备身份使用 HttpOnly/SameSite=Strict Cookie，部署为 HTTPS；管理员口令不写入 Cookie 或浏览器储存。
- 普通成员可上传、浏览、保存/删除自己上传的照片；管理员可管理全部照片、封面、相册和邀请码。昵称仅是显示名，并非真实身份认证。换设备或清除 Cookie 后需重新加入；管理员可使用邀请码＋管理员口令恢复管理权限。务必安全保存管理员口令和各相册邀请码。仅有邀请码者无法获得管理权限。
- 上传内容由 Supabase 保存（非本地端到端加密）。已加入相册的朋友仍可下载或截屏，不可技术性保证他们不再转发。建议不上传证件、特别敏感照片或未经本人同意的他人照片。原本本地预览的数据不会自动迁移。请自行保留必要照片备份，免费计划不承诺永久可用。
- 删除失败而无法确认云端对象已清理时，保留预留记录防止低估用量；管理员可删除整个相册重试。不要在 SQL Editor 直接删 storage.objects，这可能产生孤儿文件。
 
## 5. 中国大陆与全球访问

相册前端、图片、上传和下载均使用同一网站域名，不要求访客访问 Supabase、Google 或其他外部资源。由于现有站点部署于境外，Vercel 不保证中国大陆访问稳定。上线前须用大陆关闭 VPN 的移动数据和宽带实际测试，而不能仅凭海外测试或新加坡区域宣称可用。转发图片增加服务器请求与流量，仍须监控免费额度。

## 6. 开发检查
 
`node --test scripts/test-houttuynia-albums.mjs` 执行模拟 Supabase REST 契约、邀请码、成员操作权限、删除、元数据剥离测试。它不代替在新建 Supabase 项目上的真实 SQL 迁移和跨设备预览验证。
 
官方资料：
- Supabase 定价：https://supabase.com/pricing
- 免费计划费用控制：https://supabase.com/docs/guides/platform/cost-control
- 私有存储：https://supabase.com/docs/guides/storage/buckets/fundamentals
- API Keys：https://supabase.com/docs/guides/getting-started/api-keys
- Vercel Functions 请求大小：https://vercel.com/docs/functions/limitations
