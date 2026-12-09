# 知心AI / ZhiXin AI

> 一个能「听你说完」的 AI 陪伴式对话产品 —— 当前仓库状态：**可运行的全栈骨架（v0.1.0-scaffold）**

## ⚠️ 关于当前阶段

**PRD 尚未接入。** 本仓库这一版只做三件事：

1. 打通「前端 → 后端 → 流式对话」的完整链路，本地能真的聊起来；
2. 把目录、类型契约、工程约定固定下来，后续 PRD 落地时只做「填充」不做「拆迁」；
3. 给**支付/会员**留出独立模块边界 + 契约文档，供另一个会话并行接入（见 `docs/03-支付模块接入边界.md`）。

> 产品定位、页面信息架构、会员权益等，均以随后提供的 PRD 为准。本版实现中的文案与页面仅为占位，允许被 PRD 整体替换。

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
│   │       ├── views/       # 倾诉 / 心情 / 我的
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
| `docs/00-项目定位与假设.md` | 当前假设、待 PRD 校准项 |
| `docs/01-架构说明.md` | 分层、数据流、扩展点 |
| `docs/02-API契约.md` | 已实现的接口与 SSE 事件格式 |
| `docs/03-支付模块接入边界.md` | **给支付会话的交接单** |
| `docs/prd/` | PRD 投放目录（收到后在此归档） |

## 分支

- `main`：稳定骨架
- `feat/0-project-skeleton`：本次框架搭建分支（PR 待开）

## License

私有项目，未经授权不得分发。
