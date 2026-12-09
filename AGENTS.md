# AGENTS.md —— 多会话协作约定

本仓库存在**多个 AI 会话并行开发**。任何人（或 AI）动手前先读这一页，避免互相踩踏。

## 1. 会话分工（当前）

| 范围 | 负责方 | 目录 |
|---|---|---|
| 前端外壳、对话链路、心情页、我的页 | 框架会话（本会话） | `apps/web/**` |
| 后端骨架、共享类型、非支付类 API | 框架会话（本会话） | `apps/server/**`（除 payment）、`packages/shared/**` |
| **支付 / 会员 / 订单 / 回调** | **支付会话** | `apps/server/src/modules/payment/**`、`apps/web/src/views/` 中会员相关区块 |
| PRD、产品文案、页面信息架构 | 产品侧（用户提供） | `docs/prd/**` |

### 硬边界

- 支付会话**只改** `modules/payment/**` 与其前端会员区块；需要动 `packages/shared` 的类型时，**追加**而不是改写既有字段。
- 框架会话**不要**在 `modules/payment/**` 里写业务实现（当前只有接口、注册表、mock）。该目录的 `README.md` 是契约，改契约必须同步 `docs/03-支付模块接入边界.md`。
- 任何一方新增接口，必须同步更新 `docs/02-API契约.md`。

## 2. 工程约定

- 包管理器：**pnpm**，禁止提交 `package-lock.json` / `yarn.lock`。
- 提交信息：Conventional Commits（`feat(web): ...` / `fix(server): ...` / `docs: ...`），中文描述可以。
- 分支：`feat/<issue>-<slug>`、`fix/<slug>`、`chore/<slug>`；禁止直接提交 `main`。
- 密钥：一律走 `.env`（已 gitignore），仓库内只放 `.env.example`；**任何 key 不得进提交历史**。
- 类型：前后端共享的东西放 `packages/shared`，禁止各自复制一份。

## 3. 本地运行基线

```bash
pnpm install
pnpm dev   # web: 5180 / server: 8790
```

改动后自检顺序：`pnpm typecheck` → 起服务 → 实际请求一次接口 / 打开页面确认。

## 4. 交付前的自检清单

- [ ] `pnpm typecheck` 通过
- [ ] `pnpm dev` 能起，两个端口都可访问
- [ ] 新增/改动接口与 `docs/02-API契约.md` 一致
- [ ] 未提交 `.env`、`node_modules`、构建产物
- [ ] 涉及支付时，已在 `docs/03-支付模块接入边界.md` 更新状态
