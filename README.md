# 🐾 毛茸茸圆桌 · Fluffy Roundtable

> **在这儿刷知乎。刷完乱了，就问它们。**
> 一张窗边的圆桌，四只毛茸茸的伙伴，陪你把热榜上那一句在意的话聊透。

知乎黑客松 S3 · **赛道 02（AI × 陪伴与交互）** 参赛作品 · V4.2 · [MIT License](LICENSE)

| 入口 | 适合谁 | 说明 |
|---|---|---|
| [**公开体验站（免密）**](https://wattson-law.github.io/fluffy-roundtable/) | 所有人 | 静态 Pages，真实知乎热榜快照 + 本机接话引擎，不调用在线模型，不需要登录 |
| [**在线站（真模型 · 免密直进）**](https://nashville-recommended-hidden-myself.trycloudflare.com) | 所有人 | 同一套首页与四位伙伴，接入真实大模型和知乎开放平台，点开即聊、无需口令；单 IP 公平限流（每分钟 12 次 / 每天 80 次）保护公共额度，额度用尽时无缝切到本机离线四宠引擎，[开通与验收方式](docs/live-service.md) |
| [**产品路演页**](https://wattson-law.github.io/fluffy-roundtable/roadshow.html) · [主讲手卡](https://wattson-law.github.io/fluffy-roundtable/presenter.html) | 路演观众 | 一页看懂产品、角色原画与演示影片 |
| [**产品说明计划书**](docs/产品说明计划书-毛茸茸圆桌-V4.2.md) | 评审材料 | V4.2 完整产品说明 |

---

## 实机一览（V4.2，1440×900 实拍）

<table>
<tr>
<td width="50%"><a href="docs/v4-showcase/01-home-nuonuo-awake.webp"><img src="docs/v4-showcase/01-home-nuonuo-awake.webp" alt="首页：知乎热榜 12月2日实采快照，右上角糯糯被鼠标叫醒，弹出手账提示"></a><br><b>① 真实知乎热榜首页</b> · 鼠标停在右上角，打盹的糯糯 16 帧醒来，递出今日手账。</td>
<td width="50%"><a href="docs/v4-showcase/02-cabin-three-pet-debate.webp"><img src="docs/v4-showcase/02-cabin-three-pet-debate.webp" alt="小屋：读完京东外卖一题后问「你们怎么看的」，圆咕算账、摇摇喊糯糯、糯糯亲自接腔"></a><br><b>② 七嘴八舌，点名必有回音</b> · 读完《京东烧钱 500 亿做外卖》问一句「你们怎么看的」：圆咕算冷账 → 摇摇喊糯糯 → 糯糯亲自接腔，舞台上三只跟着转头。</td>
</tr>
<tr>
<td><a href="docs/v4-showcase/03-drama-worry-kanshan-picks.webp"><img src="docs/v4-showcase/03-drama-worry-kanshan-picks.webp" alt="小屋自由聊：被老板骂了，摇摇护短、圆咕追问、看山推荐两篇真实知乎帖子，烦恼已被摇摇叼出窗外"></a><br><b>③ 结伙护短 + 看山荐帖</b> · 「今天心情不好，被老板骂了」：摇摇炸毛护短、圆咕追问经过、看山捧出可点击的真实知乎帖子；这件烦心事一键「给摇摇叼走」，盖章出窗。</td>
<td><a href="docs/v4-showcase/04-nuonuo-diary.webp"><img src="docs/v4-showcase/04-nuonuo-diary.webp" alt="糯糯手账：日历、今天读到、今日摘句、心情标签、随手一句、伙伴爪印与分享卡片"></a><br><b>④ 糯糯手账</b> · 一周日历、今日摘句、心情与随手一句、伙伴爪印，右侧实时生成分享卡，一键保存图片。</td>
</tr>
</table>

> 截图均为公开体验站实机画面；对话来自内置本机接话引擎，输入为演示用虚构经历。

## V4.2 核心特性

### 1. 真实知乎内容打底
- **知乎热榜实采快照**（首页标注「知乎热榜 · 12月2日实采快照」）与每题 2–3 篇精选回答、精选评论，均附「查看原帖」直达知乎原链接。
- 评委站在服务端经知乎开放平台实时拉取热榜与搜索，带进程内 TTL 缓存与额度保护；公开站使用同源快照，不冒充实时数据。

### 2. 四宠「敢」字分工：有立场，敢接话

| 伙伴 | 位置 | 同一桌里敢做的事 |
|---|---|---|
| **糯糯**（橘猫） | 听你说 | 敢先接情绪、不急着讲道理；右上角打盹，叫醒就翻开手账 |
| **摇摇**（柴犬） | 站你这边 | 敢护短拍桌，也敢点名同伴把话接下去 |
| **圆咕**（猫头鹰） | 一起弄清楚 | 敢算冷账、拆说法，把原文、评论和猜测分开 |
| **看山**（刘看山） | 话题延伸官 | 敢收口，并从知乎找来真实相关帖子做成可点击卡片，带你继续读 |

### 3. 七嘴八舌的活体圆桌
- 点开右下角伏案写字的看山，**3.6 秒进屋动画**后四位伙伴落座；谁在说话，其余几只就**三向转头**看向谁，气泡、贴纸与音效跟着节奏走。
- 读者一句「你们怎么看」触发 **2–3 宠接力**：被点名的下一位必须亲自接话，最后一句永远是有信息量的陈述，不把问题甩回给你。
- 模型侧按场景分档采样温度：事实核查 0.2、单宠支持 0.85、**多宠接力 0.95 提温**；对话保留最近 **12 轮窗口**，不丢前情也不无限膨胀。
- **烦恼纸团**：说出委屈后，可以把这件事「给摇摇叼走」或「给圆咕归档」，小纸团飞出窗外、气泡盖章。

### 4. 读、摘、留：糯糯手账
- 正文可「逐句挑选」，一句话「拿这句去圆桌」或「摘进手账」；书签能翻回原段高亮。
- 糯糯手账按日记录今天读到、今日摘句、心情标签、随手一句与伙伴爪印，生成可保存的分享卡片。

### 5. 知乎 OAuth：把我的知乎收藏搬上圆桌
- 评委站支持知乎账号授权登录，在「我的知乎收藏」里挑一篇搬上圆桌。收藏只在服务端临时拉取、不落库；**只有被点中的那一篇**会带进对话。
- 授权令牌加密存放在 HttpOnly Cookie，可随时登出。

### 6. 隐私最小化与工程质量
- 无数据库：阅读记录、聊天与手账只存在本机浏览器；关页即释放本次共读上下文。伙伴记得的近况可更正、禁问、忘记。
- 公开站 CSP 为 `connect-src 'none'`，构建时校验不夹带服务端代码、密钥与日志。
- 防幻觉：引文逐字校验为原文子串，原帖链接由服务端按索引回填，模型永不生成链接。
- **229 项自动化测试**（`node --test`）覆盖接话意图、人设台词、看山荐帖、OAuth、Pages 产物与评委入口；另有 Playwright 端到端验收。

## 本地运行

需要 Node 22.18+（推荐 24）。

```bash
cp .env.example .env.local   # 按需填写，见下表；全部留空也能跑本机引擎
npm install
npm run dev                  # http://localhost:3100
```

生产方式运行：

```bash
npm run build
npm start                    # 读取 $PORT，未设置时默认 3100；跨平台，可直接用于 AI Works / 云平台
```

公开体验站（GitHub Pages 产物）：

```bash
node roadshow/build.mjs      # 产出 dist/pages：首页、小屋、路演页、主讲手卡、离线试聊
```

### 环境变量

| 变量 | 作用 | 留空时 |
|---|---|---|
| `ZHIHU_ACCESS_SECRET` | 知乎开放平台服务端凭据（热榜、搜索） | 使用内置热榜快照 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 任意 OpenAI 兼容端点，驱动文章导读与圆桌对话 | 自动降级为规则 + 本机接话引擎，不白屏 |
| `LLM_MODEL_FALLBACKS` | 主模型 402 / 429 时按序降级的备用模型，逗号分隔 | 不降级 |
| `ZHIHU_OAUTH_APP_ID` / `ZHIHU_OAUTH_APP_KEY` / `ZHIHU_OAUTH_REDIRECT_URI` | 知乎 OAuth「把我的知乎收藏搬上圆桌」 | 不提供知乎登录 |
| `OAUTH_COOKIE_SECRET` | 加密 OAuth Cookie 的随机长串（建议单独设置） | 由 App Key 派生 |
| `PORT` | `npm start` 监听端口 | 3100 |

> 评委站的部署走 GitHub Actions + 自有服务器，详见 [docs/live-service.md](docs/live-service.md)。仓库中的 `render.yaml` **仅作历史留档，已弃用**，无需创建 Render 资源。

### 检查

```bash
npx tsc --noEmit                       # 类型检查
node --test scripts/*.test.mjs         # 自动化测试
node roadshow/build.mjs && python scripts/verify_pages.py   # Pages 产物端到端（需 Python Playwright）
```

## 目录

```
src/
├── app/                 # Next.js App Router：首页、试聊页、/api（知乎代理、圆桌对话、OAuth、健康检查）
├── components/
│   ├── zhihu-sim/       # 热榜、回答阅读、搜索、阅读记录、我的知乎收藏
│   ├── cabin/           # 小屋：进屋动画、活体舞台、群聊、烦恼纸团
│   ├── companion/       # 窗沿看山、右上角糯糯、桌宠对话钩子
│   └── journal/         # 糯糯手账与分享卡
├── lib/                 # 人设、接话意图、模型编排、看山荐帖、知乎客户端与 OAuth
└── data/                # 知乎热榜快照与精选荐帖
roadshow/                # GitHub Pages 构建：路演页、主讲手卡、角色原画册
docs/                    # 设计、验收与部署文档；v4-showcase/ 为本版实机截图
assets/                  # 角色三视图、动作立绘与原始美术
```

## 许可

代码以 [MIT License](LICENSE) 开源。刘看山为知乎 IP 形象，相关美术素材仅用于本次黑客松参赛展示；知乎内容版权归原作者所有。
