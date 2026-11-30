# 从模拟知乎进入伴读 · Implementation Plan

**Goal:** 观众打开首页即可读文章、点看山进同一座小屋，并在下次回来时管理自己亲口说过的近况。

**Architecture:** 正式 Next 首页与 Pages 使用同一棵 React 组件树、同一套本机书架与群聊。已确认的产品总稿见 [先听懂，再接话](../specs/2026-11-24-intent-first-cabin-design.md)。不建立第二套账户、对话或远端画像库。

**Tech stack:** React、Next、原有 Pages 打包器；Node 测试与 Playwright 实际浏览器验收。

- [x] 入口：先在 `scripts/pages.test.mjs`、`scripts/verify_pages.py` 写根地址、旧书签、原句回看及两种宽度的验收，再让 `roadshow/build.mjs` 把原首页移到次入口。旧试聊与影片仍可访问。
- [x] 阅读：`src/app/page.tsx` 和 `src/components/zhihu-sim/` 正面呈现热榜与编辑推荐；加一篇可完整讨论的求职原文。公开版不假冒实时知乎，不编造评论、排名或赞同数。
- [x] 个人档案：直达已有本机记忆；阅读不生成画像。可从选中的一条写成可编辑草稿，确认发送前不外发，关屋或撤回立即失效。更正、禁问、忘记沿用同一份记录。
- [x] 验收：真实关闭页面再开，检查书架可回看而桌宠没有旧文章，仍能召回有效小记。桌面、手机分别走通；另外在回环地址串行实测一次模型续聊，不把本机成功写成公网模型上线。
