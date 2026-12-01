# 产品路演 · 发布手册

- **观众**：`/` 直接进入模拟知乎信息流，右下角是看山。`roadshow.html` 是路演简介，`?sample=first-interview` 直达求职文章。原有 `app/` 与 `app/?sample=...` 书签会保留参数回到同一个产品。`presenter.html` 可打印，`trial/` 是单独的两桌匿名试聊。二者持久化边界不同。`downloads/window-seat.zip` 用于断网备份，不包含整套书架。
- **内容**：使用已提交的人物、开屋素材和录屏，复用正式 `Home` / `CabinModal`；不是重写的对话样机。公开阅读、群聊、手账保存在当前浏览器，公共旁听不虚构实时榜单。没有网络模型、支付、埋点、登录或跨设备同步。真实知乎 / DeepSeek 在已配置的本机版展示，不要在展台输入或投影真实用户的私事。
- **GitHub Actions**：[Publish product roadshow](https://github.com/Wattson-Law/fluffy-roundtable/actions/workflows/pages.yml) 在 `main` 更新后，从锁定的公开客户端依赖构建并验证 `dist/pages`。拉取请求只验证不发布。工作流识别仓库已经选定的发布方式：若是 GitHub Actions，使用官方部署与 `github-pages` 环境；若是本项目的 `gh-pages` 根目录，就把同一份已验收产物提交到该分支并显式请求 Pages 构建，不强推、不改发布源。两种情况都使用临时令牌，不需要个人令牌或模型密钥。新仓库可在 **Settings → Pages → Source** 选 **GitHub Actions**；发布后核对公网 `release.json` 的版本和运行编号。只发布这个生成目录，不上传仓库、临时记录、环境文件或服务器接口。
- **本机预演**（Node 24）：`npm ci --prefix roadshow`，`node roadshow/build.mjs`，`node --test scripts/pages.test.mjs`。用 `python -m http.server 4173 --bind 127.0.0.1 --directory dist/pages` 启动后打开 `http://127.0.0.1:4173/`。互动书架需要通过 HTTP 打开；双击解压得到的 `window-seat.html` 才是无需服务的断网试聊。
- **端到端复验**：安装 Python Playwright 和 Chromium 后，`python scripts/verify_pages.py`。Windows 可加 `--channel msedge`，截图可用 `--shots tmp/roadshow-qa`。脚本将产物挂在仓库同名子路径，测试桌面 / 手机宽度下的原句、群聊、掌控卡、刷新回看、试读搜索与匿名试聊入口，并拒绝外部访问、API 请求、资源加载错误或浏览器异常。

## 评委：在线模型

[在线服务部署与验收](../docs/live-service.md)。只有独立部署的评委站会向专用模型发送确认过的请求。介绍页和主讲人页只有在同一次发布通过公网浏览器真模型验收后才显示评委入口；无需登录的观众版始终可独立使用。点链接不会把公开试读里的小记带过去，评委也可以从阅读首页的「产品路演」返回展台。手动发布 Pages 可撤下评委链接，恢复只提供观众版。

## 主讲人：在同一首页演示真实服务

Node 24，正式项目安装依赖后执行 `npm run dev:reading`，打开 `http://127.0.0.1:3100/`。只监听本机。环境文件用项目原有 `.env.development.local` / `.env.local`；独立工作区可用 `FLUFFY_LOCAL_CONFIG_DIR` 指向已有配置目录，不要复制密钥到公开工程。知乎优先使用已配置的服务端凭据；Windows 演示启动器也能使用已登录的官方知乎 CLI（其它平台可设置 `ZHIHU_CLI_PATH` 为它的绝对路径）。只映射公共热榜、检索与额度，沿用原有缓存；不获取个人关注、收藏或密钥。未连上时显示原创试读。个人模型只在本机开发模式启用，不要把这个服务转发到公网。

用全新的演示浏览器：读文章但不说话 → 档案为空。说「我最近在找工作，有点焦虑」→ 关页重开 → 书架还在、新桌不带旧文章、猫能在本机回想亲口说过的近况。打开「伴读档案」可更正、禁问或忘记；「接着聊这件事」只放一条进可改写的草稿，发送前不进聊天，也不自动上传整份档案。同浏览器跨次，不是账户或跨设备同步。

- `python scripts/verify_pages.py`：桌面 / 手机静态产物全旅程，含旧入口、刷新、浏览器后退、原文、群聊、存卡、跨次记忆与跨页撤回。
- `python scripts/reading_journey.py --live`：仅向本机发一次带读者确认文字的真实模型请求，验证更正后的近况；其余档案操作无模型请求。
- `python scripts/verify_live_reader.py`：另行自愿使用少量服务配额，验真实热榜、搜索所得回答、桌宠预览、按需共享的引文和模型回复。Windows 可以在三条命令末尾加 `--channel msedge`。

## 观众原画册

从产品首页点「产品路演 → 角色原画」，即能在简介页看到四位伙伴的三视图；翻开各自的动作稿可查看十二张透明 PNG。页面先加载小幅 WebP，点图才下载未经改动的原稿。放映角保留完整录屏，并单列开屋、接话、收屋三个原版 GIF，页面不会自动播放它们。所有素材来自仓库内已确认版本，发布不改动原文件。
