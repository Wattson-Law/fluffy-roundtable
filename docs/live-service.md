# 部署评委可访问的在线伴读服务

GitHub Actions 验证并发布版本；Render 的 Web Service 使用同一份 Next.js 首页和服务器接口提供 HTTPS。GitHub Pages 仍然是**不调用模型**的公开备用入口。两者不共享浏览器存储。不要把本机开发端口、Actions runner 或个人套餐转发给观众。

## 首次开通（免费单实例，不创建付费资源）

1. 在 [Render 创建 Blueprint](https://dashboard.render.com/blueprints/new) 选择 `Wattson-Law/fluffy-roundtable`、`main`，使用仓库根目录 `render.yaml`。确认是 **Free**、单实例、没有磁盘或数据库。已有同名服务就更新它，不重复创建。免费实例闲置后可能休眠，预演前留出唤醒时间。
2. 在 **Render 环境设置** 填三个私有字段。`REVIEW_MODEL_API_KEY` 是**单独给本次路演的服务端密钥**；先在提供方限定预算／使用小额预付余额、关闭自动充值。`REVIEW_MODEL_ID` 填此账号实际开通、支持聊天 JSON 输出的模型 ID。默认 `REVIEW_PROVIDER=deepseek`（DeepSeek 官方）；使用阿里百炼正式 API 时设为 `bailian`。`REVIEW_INVITE` 用密码管理器生成 24–160 位不含空格的随机 ASCII 口令。不要使用个人订阅密钥，不要把值放进 Git、前端变量、网址、截图或聊天中。
3. 到 [GitHub Actions 配置](https://github.com/Wattson-Law/fluffy-roundtable/settings/secrets/actions)：**仓库变量** `REVIEW_SITE_URL` 填该服务真实的 `https://…onrender.com`（无路径）。在仓库或 `reading-review` 环境添加两个 **Secrets**：`RENDER_DEPLOY_HOOK` 是该服务 Settings → Deploy Hook 的完整私有链接；`REVIEW_INVITE` 与 Render 上的评委口令相同。**GitHub 不需要模型密钥。** 自动部署保持 Off，避免 Render 跟随每次推送抢先上线。
4. 到 [Deploy live reading service](https://github.com/Wattson-Law/fluffy-roundtable/actions/workflows/service.yml)，选 **Run workflow → main**。后续 `main` 更新自动部署；PR 只作无密钥验证。没有配置托管地址时，普通推送只验证、跳过发布；手动发布缺配置会失败，不会声称在线。

## 评委如何进入，以及怎样才算上线

- 从成功的 **deploy** 作业摘要复制网址。访问时用户名为 `judge`，口令私下提供；不要写成 `用户名:口令@网址`。首次进入可能需等待实例唤醒。
- `/api/health` 是唯一公开的状态接口，只说明服务配置和提交版本。**不是模型已接通的证明**。没有授权不能打开首页或使用 API。进入后可读原创文章、开屋、插话、带原句上桌、编辑及忘记小记。未发布专用知乎凭据时只显示编辑室原创，明确不是实时热榜。
- 只有发布验收通过才对外给地址：Actions 请求部署经测试的**确切提交**，从公网核对版本、未授权返回 401，再用新浏览器读文章、点右下角看山、保存及更正一条虚构近况、确认发送，然后核对 `source=model` 和实际屏幕上的回复（恰好一次模型请求）。随后忘记这条记录。只看到绿的 `verify`、`deploy` 被跳过、或拿到健康接口 200，均不算正式上线。
- 未确认发送的草稿、整份阅读记录和档案不送模型；已经发出的那一句不能替第三方撤回。该应用不建远程画像库。阅读日记仍是同一浏览器、同一站点内保存，不是跨设备账号。

## 额度、关停与恢复

- 模型每进程最多同时 4 个、滚动一分钟 8 次、每 UTC 日 80 次；失败的上游尝试也计入。不记 IP 或聊天内容。**重启、休眠恢复或扩容会重置内存额度**，不能当账单封顶；务必同时设置提供方硬限额或专用预付余额。不要扩成多实例而不换共享计数器。
- 如获正式知乎授权，可在该服务设置 `ZHIHU_ACCESS_SECRET`，将 `NEXT_PUBLIC_REVIEW_FEED` 改成 `live` 后重建。只访问公开热榜和搜索，复用缓存；上游请求同进程限定为每分钟 16 次、每 UTC 日 160 次。访客看不到账号额度，不继承本机 CLI。公共文章导读不另调旧的 LLM 接口；聊天独立使用评委模型。
- 暂停：在 Render 停用服务或撤销专用模型密钥；泄露时同时轮换评委口令／Deploy Hook 及对应 GitHub Secrets。重开服务后重新运行公开验收。要回退，**revert** 到已知可用源码并让 Actions 重新部署和验收；Pages 不受影响。

## 本机复验（不需要任何实际凭据）

Node 24.12、`npm ci`，构建时设置 `NEXT_PUBLIC_REVIEW_EDITION=1` 并运行 `npm run build`。运行 `node --test scripts/review-service.test.mjs`；安装 Python Playwright 1.55.0 / Chromium 后运行 `python scripts/review_smoke.py --fixture`（Windows 可加 `--channel msedge`）。后者启动一个仅回环的生产进程和隔离替身，不能当公网或真实模型的验收。原来的个人本机模式继续用 `npm run dev:reading`。
