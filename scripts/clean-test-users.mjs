// 清理线上测试账号：只留真人（雨时等），把测试号和相关内容一起删掉
const TOKEN = process.env.CF_TOKEN
const EMAIL = process.env.CF_EMAIL
const ACC = 'a527b24f4c0d01f4f8234563daefd227'
const NS = '9699f3da96f74860b8780a786c452724'
const API = 'https://api.cloudflare.com/client/v4'

const h = { 'X-Auth-Key': TOKEN, 'X-Auth-Email': EMAIL }

// 测试账号的昵称特征
const isTest = (name = '') =>
  /^(媒体测试|探针|点赞甲|点赞乙|测试|甲|乙|聊甲|聊乙|资料甲|资料乙|相册甲|头像甲|云端甲|工人甲|隧道测试)/.test(name)

const KV = `${API}/accounts/${ACC}/storage/kv/namespaces/${NS}/values`

const raw = await (await fetch(`${KV}/world`, { headers: h })).text()
const world = JSON.parse(raw)
const before = world.users.length

const dropIds = new Set(world.users.filter((u) => isTest(u.nickname) && u.nickname !== '雨时').map((u) => u.id))
console.log('要删除的测试号:', world.users.filter((u) => dropIds.has(u.id)).map((u) => u.nickname).join('、') || '(无)')

world.users = world.users.filter((u) => !dropIds.has(u.id))
world.posts = (world.posts || []).filter((p) => !dropIds.has(p.authorId))
world.materials = (world.materials || []).filter((m) => !dropIds.has(m.ownerId))
world.albums = (world.albums || []).filter((a) => !dropIds.has(a.ownerId))
world.diaries = (world.diaries || []).filter((d) => !dropIds.has(d.authorId))
world.guestbook = (world.guestbook || []).filter((g) => !dropIds.has(g.fromId) && !dropIds.has(g.hostId))
world.visits = (world.visits || []).filter((v) => !dropIds.has(v.visitorId) && !dropIds.has(v.hostId))
world.profileLikes = (world.profileLikes || []).filter((l) => !dropIds.has(l.fromId) && !dropIds.has(l.toId))
world.friendPairs = (world.friendPairs || []).filter((f) => !dropIds.has(f.a) && !dropIds.has(f.b))
world.requestLog = (world.requestLog || []).filter((r) => !dropIds.has(r.fromId) && !dropIds.has(r.toId))
world.buddies = (world.buddies || []).filter((b) => !dropIds.has(b.author))
for (const b of world.buddies) b.members = (b.members || []).filter((m) => !dropIds.has(m))

// 会话：含测试号的整段删掉
const convs = world.convStore.conversations || []
const keepConvs = convs.filter((c) => !(c.members || []).some((m) => dropIds.has(m)))
const droppedConvIds = new Set(convs.filter((c) => !keepConvs.includes(c)).map((c) => c.id))
world.convStore.conversations = keepConvs
for (const cid of droppedConvIds) delete world.convStore.messages[cid]

// 文件也清掉（属于被删用户的照片资料）
const keepFiles = new Set()
for (const a of world.albums) for (const ph of a.photos || []) keepFiles.add((ph.url || '').split('/').pop())
for (const m of world.materials) keepFiles.add((m.url || '').split('/').pop())
for (const p of world.posts) for (const u of p.images || []) keepFiles.add((u || '').split('/').pop())
for (const cid of Object.keys(world.convStore.messages)) for (const m of world.convStore.messages[cid]) if (m.media) keepFiles.add(m.media.split('/').pop())
const allFiles = Object.keys(world.__files || {})
world.__files = Object.fromEntries(allFiles.filter((f) => keepFiles.has(f)).map((f) => [f, world.__files[f]]))
console.log('文件:', allFiles.length, '→', Object.keys(world.__files).length)

const put = await fetch(`${KV}/world`, {
  method: 'PUT',
  headers: { ...h, 'Content-Type': 'text/plain' },
  body: JSON.stringify(world),
})
console.log('写回:', put.status, '| 用户数', before, '→', world.users.length)
