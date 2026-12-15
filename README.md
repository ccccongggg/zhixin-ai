# 知心AI

> 以人为核心的 **AI 关系记忆与经营助手** —— 记住每一个重要的人，经营每一段重要的关系。

把散落在聊天记录、日历和脑子里的信息，如谁、在意什么、答应过什么，整理成一张能用的关系网：
每个人一页档案，事项、记忆、心愿都挂到人身上；说一句话，由智能体拆成记忆、事项或素材，遇到有歧义的称呼先问再写，写错可在结果卡上整批撤销。

- **当前版本**：V1.2 · D 版视觉（22 屏 + 6 个性化场景，2026-12 实机验证）
- **形态**：移动优先 H5，桌面端居中手机壳预览（以 390px 宽为基线）
- **商业化**：单商品「知心AI高级体验包」**9.90 元 / 30 天 / 100 次**，首注册赠 10 次试用；无自动续费、有效期内不叠加
- **支付**：**支付宝 AI 付（Vibe Pay 基础收款能力）**，沙箱已完成真实签名、公网回调与权益发放闭环；默认 `mock` 渠道可离线演示

---

## 功能一览

| 模块 | 能力 | 主要入口 |
|---|---|---|
| **关系地图** | 个人六区地图（点选缩放）、工作关系三列卡片（客户 / 同事 / 合作伙伴）、人物档案（主归属、关注度、生日、最近联系） | `/relations`、`/person/:id` |
| **首页时间轴** | 事件聚焦（重点卡横滑 + 当日列表）、周 / 月 / 年视图、线状时间轴；只记忆框状 / 线状偏好，尺度每次复位到「事件」 | `/` |
| **事项** | 事项详情、编辑（标题 / 日期 / 时刻 / 人物 / 范围 / 备注 / 配色 / 待安排 / 状态）、待安排清单、全局搜索（人物 / 事项 / 记忆 / 素材分组） | `/item/:id`、`/item/:id/edit`、`/backlog`、`/search` |
| **智能体** | 右下 FAB → 半屏对话（SSE 流式）；结果卡可撤销；称呼命中多人时先确认再写；额度预约 + 幂等键不重复扣次；从人物档案进入自动携带 `personId` | 全局 FAB（`AgentSheet.vue`） |
| **我的** | 头像卡进「关于我」；素材与心愿（新增）、记忆审核（补充信息 / 暂不录入）、导入记录、提醒与展示、数据与隐私、卡片配色 | `/me` 及 `/me/*` |
| **站内提醒** | 三类提醒：生日（提前 3 天 + 当天，跨年正确）、待办（今天 1 小时内到期 + 逾期）、关怀建议（按最近联系排序，每日 ≤3 条）；遵循 `remindInApp` / `careTips` 开关 | `/reminders`（「我的」入口带未读 badge） |
| **高级体验包** | 下单、查单、额度与权益、mock 支付、支付宝页面跳转支付、异步通知验签、查单兜底、退款请求 | `/me`（`/api/billing/*`） |

配色规则前后端同源：单卡手动 → 用户默认策略（统一蓝色 / 随内容）→ 范围（工作）→ 关键词（生日 / 关怀）→ 回退知心蓝（`apps/server/src/modules/items/routes.ts` 与 `apps/web/src/utils/itemTone.ts` 必须同步）。

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | Vue 3.5 + Vite 6 + TypeScript | 移动优先 H5，路由懒加载 |
| 路由 / 状态 | vue-router 4 + pinia 2 | Tab 结构：关系 / 首页 / 我的 |
| 后端 | Node 20+ · Fastify 5 + TypeScript | 模块化，`tsx` 直跑 TS |
| 校验 | zod | 请求边界校验，统一 `{ ok, data } / { ok, error }` 外壳 |
| 支付 | `alipay-sdk` + 内置 `mock` | RSA2 验签；PKCS8 / PKCS1 私钥自动识别；沙箱与生产完全隔离 |
| 智能体 | 本地规则引擎（`modules/agent/extract.ts`） | 解析日期 / 人物 / 意图；`AI_BASE_URL`、`AI_API_KEY` 为后续接入模型预留 |
| 存储 | 单文件 JSON 快照（`apps/server/data/state.json`） | 非 GET 请求完成后 250ms 防抖 + 原子写，重启不丢；多进程并行会互相覆盖 |
| 样式 | 手写 CSS 变量令牌（`styles/tokens.css`） | D 版：白底无衬线粗体，全站不用衬线体 |

---

## 目录结构

```text
.
├── apps/
│   ├── web/                      # Vue 3 前端（开发端口 5180）
│   │   └── src/
│   │       ├── views/            # Home / ItemDetail / ItemEdit / Backlog / Search /
│   │       │                     # Relations / Person / Me / Display / Review / Materials /
│   │       │                     # Imports / Privacy / Profile / Style / Reminders
│   │       ├── components/       # TabBar、AgentSheet、ItemCard、SubPage、LoadingBlock
│   │       ├── stores/agent.ts   # 智能体半屏状态
│   │       ├── api/client.ts     # fetch 封装 + POST-SSE 流解析
│   │       ├── utils/            # format.ts、itemTone.ts（配色唯一判定）
│   │       └── styles/           # tokens.css 设计令牌 + base.css
│   └── server/                   # Fastify 后端（开发端口 8790）
│       ├── .env.example          # 环境变量样例（AI / 支付 / 沙箱）
│       └── src/
│           ├── app.ts            # 组装与路由注册
│           ├── config.ts         # 环境配置（dotenv）
│           ├── lib/http.ts       # ok / fail 响应外壳
│           ├── store/            # db.ts（内存数据）+ persist.ts（JSON 持久化）
│           └── modules/
│               ├── account/      # 访客账户
│               ├── agent/        # 对话录入：extract / service / routes（SSE、撤销、额度）
│               ├── billing/      # 高级体验包：service / routes / providers/alipay.ts
│               ├── health/       # 健康检查
│               ├── home/         # 首页时间轴聚合
│               ├── items/        # 事项、待安排、配色判定
│               ├── relations/    # 关系地图、人物、素材、待确认记忆
│               ├── reminders/    # 站内提醒三类聚合
│               ├── review/       # 记忆审核、导入记录
│               ├── search/       # 全局搜索
│               └── settings/     # 提醒 / 展示 / 配色 / 表达偏好
├── packages/shared/              # 前后端共享类型与常量（单一事实来源，直出 TS）
├── docs/                         # PRD 归档、设计、API 契约、支付边界、运维说明
├── scripts/                      # 公网访问与运维脚本（隧道、静态服务、开机自启）
├── AGENTS.md                     # 多会话协作约定（动手前先读）
└── README.md
```

---

## 快速开始

```bash
pnpm install
cp apps/server/.env.example apps/server/.env   # 可选：不配也能跑（mock 支付 + 规则智能体）

pnpm dev          # 同时起前端 5180 + 后端 8790
# 或分开
pnpm dev:server
pnpm dev:web
```

- 前端：<http://localhost:5180>
- 后端健康检查：<http://127.0.0.1:8790/api/health>
- 前端已配 `/api` 代理到后端，开发时无需处理跨域

建议体验路径：首页重点卡 → 事项详情 → 编辑 → 保存；右下「✦ 智能体」说一句「明天下午三点给王工打电话」→ 结果卡；「我的」→ 提醒与展示 → 卡片配色；「我的」→ 高级体验包 → 模拟支付。

---

## 环境变量

编辑 `apps/server/.env`（模板见 `apps/server/.env.example`）：

```ini
# 服务
HOST=127.0.0.1
PORT=8790

# AI（预留；不配则 /api/health 返回 ai=mock）
AI_BASE_URL=
AI_MODEL=deepseek-chat
AI_API_KEY=

# 支付渠道：mock（默认，离线可演示）| alipay
BILLING_PROVIDER=mock

# 支付宝生产凭据（官方密钥工具生成，私钥只进 .env）
ALIPAY_APP_ID=
ALIPAY_PRIVATE_KEY=
ALIPAY_PUBLIC_KEY=
ALIPAY_SELLER_ID=
ALIPAY_NOTIFY_URL=
ALIPAY_RETURN_URL=

# 支付宝沙箱：一旦设置 ALIPAY_SANDBOX_APP_ID，整个渠道走沙箱网关
ALIPAY_SANDBOX_APP_ID=
ALIPAY_SANDBOX_PRIVATE_KEY=
ALIPAY_SANDBOX_PUBLIC_KEY=
ALIPAY_SANDBOX_SELLER_ID=
ALIPAY_SANDBOX_SELLER_EMAIL=
```

> 回调通知 `POST /api/billing/notify` 要求应答正文严格为 `success` / `fail`，并做 `app_id` / `out_trade_no` / `total_amount` / 卖家四项二次校验；细节见 `docs/03-支付模块接入边界.md`。

---

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 并行启动前后端 |
| `pnpm dev:web` / `pnpm dev:server` | 单独启动前端 / 后端 |
| `pnpm typecheck` | 全仓 TypeScript 检查（shared / web / server） |
| `pnpm build` | 构建前端产物（后端 `tsx` 直跑） |
| `pnpm clean` | 清理构建产物 |

公网访问与运维脚本在 `scripts/`（一键公网地址、静态服务 + API 代理、Cloudflare 命名隧道、开机自启），用法见 `docs/公网访问与运维说明_2026-12-10.md` 与 `scripts/README-固定域名.md`。

---

## 文档索引

| 文档 | 内容 |
|---|---|
| `docs/04-骨架与PRD差距及改造计划.md` | PRD V1.2 事实、差距、改造分片与未完成项 |
| `docs/05-D版前端设计与用户路径.md` | D 版设计令牌、22 屏映射、主路径、关键实现约定 |
| `docs/02-API契约.md` | 统一响应、错误码与现行接口（D 版新增接口、站内提醒） |
| `docs/03-支付模块接入边界.md` | 支付口径、接入约束与沙箱真实付款闭环记录 |
| `docs/01-架构说明.md` | 分层、数据流、技术选型理由、扩展点 |
| `docs/prd/` | PRD V1.2（功能冻结版）与支付技术参考 R1.0 原件归档 |
| `docs/公网访问与运维说明_2026-12-10.md` | 公网访问、部署与运维 |
| `docs/支付链路验证记录_2026-12-09.md` | 支付链路实测记录（日志级） |

---

## 当前边界与下一步

| 项 | 状态 / 说明 |
|---|---|
| 数据存储 | 单文件 JSON 快照，零外部依赖；多实例并行或正式生产需换数据库 |
| 鉴权与限流 | 尚无登录体系（访客态），无限流与审计日志 |
| 智能体模型 | 当前为本地规则引擎解析；真实 LLM 调用尚未接入主链路 |
| 素材图片 | 素材只有标题 / 标签 / 关联人物，未接图片上传（需对象存储） |
| 外部推送 | 站内提醒已落地；应用关闭后的推送 / 短信不在首版范围 |
| 生产支付 | 沙箱真实签名闭环已验证；生产签约需企业主体，待资质与签约流程完成 |
| 固定域名 | 免费隧道会轮换；固定域名需 Cloudflare 命名隧道（步骤见 `scripts/README-固定域名.md`） |

---

## 分支

- `main`：稳定版本（当前为 D 版）
- `feat/d-version-frontend`：D 版视觉与站内提醒开发分支（已合入 `main`）

## License

私有项目，未经授权不得分发。
