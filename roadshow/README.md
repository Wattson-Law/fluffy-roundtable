# 产品路演 · 发布手册

- **观众**：`/` 是路演首页，`app/` 是可输入的正式书架，`app/?sample=weekend-notebook` 直达演示文章。`presenter.html` 可打印，`trial/` 是单独的两桌匿名试聊。二者持久化边界不同。`downloads/window-seat.zip` 用于断网备份，不包含整套书架。
- **内容**：使用已提交的人物、开屋素材和录屏，复用正式 `Home` / `CabinModal`；不是重写的对话样机。公开阅读、群聊、手账保存在当前浏览器，公共旁听不虚构实时榜单。没有网络模型、支付、埋点、登录或跨设备同步。真实知乎 / DeepSeek 在已配置的本机版展示，不要在展台输入或投影真实用户的私事。
- **GitHub Actions**：[Publish product roadshow](https://github.com/Wattson-Law/fluffy-roundtable/actions/workflows/pages.yml) 在 `main` 更新后，从锁定的公开客户端依赖构建并验证 `dist/pages`。拉取请求只验证不发布。工作流识别仓库已经选定的发布方式：若是 GitHub Actions，使用官方部署与 `github-pages` 环境；若是本项目的 `gh-pages` 根目录，就把同一份已验收产物提交到该分支并显式请求 Pages 构建，不强推、不改发布源。两种情况都使用临时令牌，不需要个人令牌或模型密钥。新仓库可在 **Settings → Pages → Source** 选 **GitHub Actions**；发布后核对公网 `release.json` 的版本和运行编号。只发布这个生成目录，不上传仓库、临时记录、环境文件或服务器接口。
- **本机预演**（Node 24）：`npm ci --prefix roadshow`，`node roadshow/build.mjs`，`node --test scripts/pages.test.mjs`。用 `python -m http.server 4173 --bind 127.0.0.1 --directory dist/pages` 启动后打开 `http://127.0.0.1:4173/`。互动书架需要通过 HTTP 打开；双击解压得到的 `window-seat.html` 才是无需服务的断网试聊。
- **端到端复验**：安装 Python Playwright 和 Chromium 后，`python scripts/verify_pages.py`。Windows 可加 `--channel msedge`，截图可用 `--shots tmp/roadshow-qa`。脚本将产物挂在仓库同名子路径，测试桌面 / 手机宽度下的原句、群聊、掌控卡、刷新回看、试读搜索与匿名试聊入口，并拒绝外部访问、API 请求、资源加载错误或浏览器异常。
