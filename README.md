# 知心AI · V1.2 重构骨架

> 以人为核心的 **AI 关系记忆与经营助手** —— 记住每一个重要的人，经营每一段重要的关系。
> 当前仓库状态：**工程骨架可跑，产品层待按 PRD V1.2 重写**

## ⚠️ 关于当前阶段

**PRD V1.2（功能冻结版）已接入**，见 `docs/prd/`。请先读 **`docs/04-骨架与PRD差距及改造计划.md`**。

- 可复用的：pnpm workspace、前后端分层、共享类型、SSE 通道、错误外壳、设计令牌、支付渠道抽象
- **待重写的**：底部导航（应为 关系—首页—我的）、首页时间轴、抽象生活圈地图、半屏智能体
- **待作废的**：当前「倾诉 / 心情 / 我的」三页与三档套餐，仅为 PRD 到达前的占位，**不代表产品形态**
- 支付口径以 PRD 为准：单商品 9.90 元 / 30 天 / 100 次 + 首次 10 次试用，无自动续费、有效包不叠加

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | Vue 3.5 + Vite 6 + TypeScript | 移动优先 H5，桌面端居中手机壳预览 |
| 路由/状态 | vue-router 4 + pinia 2 | 三 Tab 结构 |
| 后端 | Node 20+ / Fastify 5 + TypeScript | 模块化，tsx 直跑 TS |
| 校验 | zod | 请求/响应边界校验 |
| AI | OpenAI 兼容端点（DeepSeek / DashScope Qwen） | 未配 key 时走内置 mock 回复，保证离线可跑 |
| 支付 | **未实现，仅契约 + mock** | 由支付会话接入，本仓库不绑定渠道 |

## 目录结构

```
.
├── apps/
│   ├── web/                 # Vue 3 前端（端口 5180）
│   │   └── src/
│   │       ├── views/       # ⚠️ 占位：倾诉 / 心情 / 我的（待按 PRD 重写）
│   │       ├── components/  # 气泡、打字态、TabBar
│   │       ├── stores/      # pinia 会话状态
│   │       ├── api/         # fetch 封装 + SSE 流式
│   │       └── styles/      # 设计令牌
│   └── server/              # Fastify 后端（端口 8790）
│       └── src/modules/
│           ├── chat/        # 流式对话（mock + LLM 双通道）
│           ├── payment/     # 支付边界：接口 + 注册表 + mock（待接管）
│           └── user/        # 用户占位
├── packages/shared/         # 前后端共享类型与常量（单一事实来源）
├── docs/                    # PRD / 架构 / API 契约 / 支付边界
└── AGENTS.md                # 协作与会话分工约定（多会话并行必读）
```

## 快速开始

```bash
pnpm install
cp apps/server/.env.example apps/server/.env   # 可选：不配也能跑

pnpm dev          # 同时起前端 5180 + 后端 8790
# 或分开
pnpm dev:server
pnpm dev:web
```

- 前端：http://localhost:5180
- 后端健康检查：http://127.0.0.1:8790/api/health
- 前端已配 `/api` 代理到后端，无需处理跨域

## 可选：接入真实模型

编辑 `apps/server/.env`：

```ini
# DeepSeek
AI_BASE_URL=https://api.deepseek.com/v1
AI_MODEL=deepseek-chat
AI_API_KEY=sk-xxx

# 或 DashScope（通义千问，OpenAI 兼容模式）
# AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
# AI_MODEL=qwen-plus
```

不配置时使用 `modules/chat/mock-provider.ts`，回复带共情模板，适合演示与联调。

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 并行启动前后端 |
| `pnpm typecheck` | 全仓 TypeScript 检查 |
| `pnpm build` | 构建前端（后端为纯 TS 直跑，暂不产物化） |
| `pnpm clean` | 清理产物 |

## 文档索引

| 文档 | 内容 |
|---|---|
| `docs/04-骨架与PRD差距及改造计划.md` | **先看这个**：PRD 事实、差距、改造分片、待拍板决策 |
| `docs/00-项目定位与假设.md` | 骨架期假设（已被 PRD 部分推翻，仅作历史） |
| `docs/01-架构说明.md` | 分层、数据流、扩展点 |
| `docs/02-API契约.md` | 已实现的接口与 SSE 事件格式 |
| `docs/03-支付模块接入边界.md` | 支付会话交接单（计费口径以 PRD 为准） |
| `docs/prd/` | PRD V1.2 与支付技术参考 R1.0 原件归档 |

## 分支

- `main`：稳定骨架
- `feat/0-project-skeleton`：本次框架搭建分支（PR 待开）

## License

私有项目，未经授权不得分发。
