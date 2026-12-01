# 评委在线伴读：已有服务器 + Cloudflare + GitHub Actions

公开的 [GitHub Pages 展台](https://wattson-law.github.io/fluffy-roundtable/)是不用口令的本机接话演示。在线伴读使用同一套 Next 首页和服务端接口，不是另做一个知乎。两个站点的浏览器记录不互通。**只有 `deploy` 作业从实际域名完成一次真模型对话，才把地址交给评委。**

## 发布状态分三层

| 状态 | 可以验证 | 不能据此宣称 |
| --- | --- | --- |
| 服务器内预演 | `127.0.0.1:3100`；受邀进入、读文章、开屋、小记和本机群聊；状态 `preview:true, ready:false`（HTTP 503 是刻意保留的未就绪信号） | 公网可访问或模型已接通 |
| 配置就绪 | 固定 HTTPS 域名、邀请口令、服务端专用模型密钥；健康接口返回 200，提交及包指纹匹配 | 模型实际可用 |
| 公网验收通过 | 从全新浏览器读文章、开屋、记住/更正、确认发送、屏幕收到一次 `source=model`、随后忘记 | 已经完成高并发压测 |

## 服务器首次安装

目标：Linux x64、systemd、Python 3.11+、Node 22+、空闲回环 3100。用管理通道将受信任提交的 `deploy/host/` 复制到服务器私有临时目录，执行其中的 `sh bootstrap.sh`。该步骤只允许首次安装，遇到重名的目录、账号、服务或端口直接退出。不会使用或改写现有网站、443、SSH 配置和 Cloudflare 隧道。

- 服务：`fluffy-roundtable.service`，动态低权限用户，只监听回环；内存上限 512 MiB。无需 Docker、服务器编译或服务器上的 Git 仓库。
- 配置：`/etc/fluffy-roundtable/review.env` 仅 root 可读。首次只写随机邀请口令和回环预演模式，**没有**模型密钥。不要将内容打印到聊天、CI 日志或浏览器地址栏。预演登录用户名是 `judge`。
- 发布：`fluffy-publish` 只管理 `/opt/fluffy-roundtable` 下的版本。root 持有的监控单元只允许重启本服务。初装不新增任何 SSH key。发布包验证 SHA-256 和内部提交标记，拒收越界文件和链接；用当前/上一版切换。应用进程不能改写包或系统配置。
- 首次送包：在构建机设 `FLUFFY_STANDALONE=1`、`NEXT_PUBLIC_REVIEW_EDITION=1`，运行 `npm ci && npm run build`，然后 `python scripts/pack_review.py roundtable.tgz <40位提交>`。把包送入服务器私有临时目录，用 `runuser -u fluffy-publish -- python3 -I /usr/local/lib/fluffy-roundtable/receive.py stage <提交> <包的SHA256> < roundtable.tgz`。`stage` 允许验证明确的回环预演；CI 的 `publish-live` 不接受预演作为上线成功。

## 开通固定网址与模型

1. 选一个**未使用、由你控制**的 Cloudflare 子域名。新建专属于圆桌的**命名隧道**和独立的 cloudflared 服务，只将该 hostname 映射到 `http://127.0.0.1:3100`；**保留浏览器的原始 Host，不改写成 localhost**。不要覆盖旧隧道或 DNS 记录，不在防火墙开放 3100。面向评委的流量不要启用整站缓存。临时 trycloudflare URL 不作固定入口。
2. 在服务器的私有配置中将 `REVIEW_ORIGIN` 设为该 HTTPS origin，移除 `REVIEW_PREVIEW_ONLY=1`，保留 `REVIEW_INVITE`。添加 `REVIEW_PROVIDER=deepseek` 或 `bailian`、账号实际开通的 `REVIEW_MODEL_ID`、**专用且限额**的 `REVIEW_MODEL_API_KEY`。不要复用个人订阅或聊天里发过的测试密钥；不要把模型密钥放入 GitHub。重启 `fluffy-roundtable.service`。
3. 为 CI 单独配置一把发布密钥。公钥只放在发布用户的 root 管理的 `authorized_keys` 中，并在这一行公钥前加 `restrict,command="/usr/bin/python3 -I /usr/local/lib/fluffy-roundtable/receive.py"`。不使用 root 密钥或管理员个人密钥，不给发布用户 sudo。核实服务器主机公钥后，以 `fluffy-release <密钥类型> <公钥>` 形式固定信任；不要在 runner 上临时扫描并信任它。
4. [GitHub Actions 设置](https://github.com/Wattson-Law/fluffy-roundtable/settings/secrets/actions)：仓库 **Variables** `REVIEW_SITE_URL`（完整 HTTPS origin）、`REVIEW_PUBLIC_HOST`（单独指定、不带路径的评委域名）；`reading-review` 环境 **Secrets** `REVIEW_SSH_HOST`、`REVIEW_SSH_KEY`（上面的专用私钥）、`REVIEW_KNOWN_HOSTS`（核实的主机公钥行）、`REVIEW_INVITE`（同服务器）。保护 `main` 和生产环境，PR 只运行无密钥验证。
5. [Deploy live reading service](https://github.com/Wattson-Law/fluffy-roundtable/actions/workflows/service.yml) → Run workflow → main。Actions 在 Linux 编译、打包，**从解包后的产物**用替身跑浏览器，再向同一台服务器投递同一包。公网检查单独匹配确切域名、版本和包指纹，检查邀请门、拒绝其他来源的写入，再由浏览器在产品里完成一条真实回复。配置缺失或验收失败不会宣布上线。原 Render 模板仅作历史留档，不需要创建 Render 资源或绑定支付方式。

## 两个入口怎样一起发布

- 未配置评委站时，公开站照常发布，访客不用登录。配置后，`main` 的同一次发布先验评委站，再构建公开的介绍页和主讲人页：两页上的「受邀评委：进入在线伴读」指向同一个已验收的 HTTPS 域名。只有版本号、包指纹和本次运行都能对应，才发布这个链接。
- 如果评委站部署或公网试聊失败，正常回退路径只发布无评委链接的观众版；若发布本身中断或失败，之前的公开版本可能仍在。需要撤下旧入口时，手动运行 [Publish product roadshow](https://github.com/Wattson-Law/fluffy-roundtable/actions/workflows/pages.yml) 的 `main` 备用发布，不需要模型或服务器密钥。
- 验证公开站：查看 `release.json` 的 `revision`、`workflowRun` 和 `review`。没有评委入口时 `review` 为 `null`；有入口时仅含站点、版本、包指纹和运行编号。工作流从实际 Pages 网址用桌面和手机宽度走一遍。评委首页的「产品路演」能返回公开介绍；跨站链接不会携带来路、口令、阅读记录或小记。邀请仍须私下发给评委。

## 额度、隐私与回退

- 访客使用 `judge`，用单独的私密渠道收口令。读过的文章不是人物画像；临时阅读上下文和用户点名记录的小记仍按产品规则保存在浏览器。没有新建服务器画像库。没有专用知乎许可时，提供编辑室原创文章，不冒充实时热榜。
- 模型每实例最多同时 4 个、滚动一分钟 8 次、每 UTC 日 80 次；失败的尝试也计入。重启会重置内存计数，务必在提供方限制预算或使用有限预付余额。确认发送才会有一条模型请求。
- 看资源占用：`systemctl show fluffy-roundtable.service -p MemoryCurrent -p MemoryPeak -p NRestarts`；日志使用系统日志的速率限制，不记评委口令或对话正文。
- 本机健康验收失败会自动恢复上一版（若有）；公网浏览器失败则不要发链接，核对域名、模型额度并重新验收。手动回退时由管理员确认 `/opt/fluffy-roundtable/previous` 指向受信任历史包，原子切回 `current`、重启该服务并重跑验收；或回退源码让 Actions 重新编译。其余服务和 Pages 独立。
- 暂停：停用本服务及其专属隧道，必要时撤销模型凭据；不停止其他业务的 cloudflared 实例。
