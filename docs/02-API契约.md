# 02 · API 契约

Base：`/api`　开发地址：`http://127.0.0.1:8790`　前端通过 Vite 代理访问 `/api`

## 统一响应

成功：

```json
{ "ok": true, "data": { } }
```

失败：

```json
{ "ok": false, "error": { "code": "PLAN_NOT_FOUND", "message": "套餐不存在" } }
```

| HTTP | code | 场景 |
|---|---|---|
| 400 | `INVALID_BODY` | zod 校验失败 |
| 404 | `SESSION_NOT_FOUND` / `ORDER_NOT_FOUND` / `NOT_FOUND` | 资源不存在 |
| 501 | `PROVIDER_UNSUPPORTED` | 渠道未接入 |
| 503 | `PROVIDER_NOT_CONFIGURED` | 渠道凭据缺失 |
| 500 | `INTERNAL_ERROR` | 未捕获异常 |

---

## 健康检查

`GET /api/health`

```json
{
  "ok": true,
  "data": {
    "status": "ok",
    "env": "development",
    "version": "0.1.0",
    "time": "2026-12-09T10:24:50.994Z",
    "ai": "mock",
    "paymentProvider": "mock"
  }
}
```

`ai` 为 `live` 时表示已配置 `AI_API_KEY`。

---

## 对话

### `POST /api/chat/stream`

请求：

```json
{ "sessionId": "可选，uuid", "content": "今天有点撑不住" }
```

响应：`text/event-stream`，每帧 `data: <JSON>\n\n`。

| type | 字段 | 说明 |
|---|---|---|
| `start` | `sessionId`, `messageId` | 会话已建/已定位，助手消息 id |
| `delta` | `messageId`, `text` | 增量文本（可能 1~4 字） |
| `done` | `messageId`, `sessionId` | 正常结束 |
| `error` | `code`, `message` | 模型/内部错误，流随即结束 |

示例：

```
data: {"type":"start","sessionId":"fbcd...","messageId":"0829..."}

data: {"type":"delta","messageId":"0829...","text":"听起来"}

data: {"type":"done","messageId":"0829...","sessionId":"fbcd..."}
```

注意：

- 客户端断开时服务端监听**响应流** close 中止生成（不要用 `request.raw` 的 close 判断）；
- 命中危机词时不调用模型，返回固定安全应答；
- 未配置模型 key 时走 mock 规则引擎，行为与真实流一致。

### 其他

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/chat/sessions` | 会话列表（按更新时间倒序） |
| POST | `/api/chat/sessions` | 新建空会话，201 |
| GET | `/api/chat/sessions/:id` | 会话详情，404 时 `SESSION_NOT_FOUND` |

---

## 心情

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/mood/today` | 今日打卡，未打卡返回 `data: null` |
| GET | `/api/mood/recent` | 最近 14 条（按日期升序） |
| POST | `/api/mood` | 打卡/覆盖今日，201 |

`POST /api/mood`：

```json
{ "mood": "anxious", "note": "可选，≤200 字" }
```

`mood ∈ calm | low | anxious | happy | angry | tired`

返回 `MoodEntry`：

```json
{ "id": "2026-12-09", "date": "2026-12-09", "mood": "anxious", "note": "", "createdAt": "..." }
```

---

## 用户

`GET /api/me`（占位，未鉴权）

```json
{
  "ok": true,
  "data": {
    "id": "guest",
    "nickname": "访客",
    "avatar": null,
    "membership": { "planId": "free", "status": "active", "expiresAt": null },
    "stats": { "chatDays": 0, "messageCount": 0, "checkinStreak": 0 }
  }
}
```

---

## 支付（契约由支付会话维护）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/payment/plans` | 套餐列表 |
| GET | `/api/payment/providers` | 渠道及配置状态 |
| POST | `/api/payment/orders` | 下单，201 |
| GET | `/api/payment/orders/:outTradeNo` | 查单 |
| GET | `/api/payment/orders` | 订单列表（调试用） |
| POST | `/api/payment/callback/:provider` | 渠道异步回调 |
| POST | `/api/payment/mock/pay` | **仅 mock**：置为已支付 |
| GET | `/api/payment/mock/pay/:outTradeNo` | **仅 mock**：浏览器可点的支付成功页 |

下单请求：

```json
{ "planId": "plus_month", "provider": "mock", "channel": "h5" }
```

`provider` 缺省取服务端 `PAYMENT_PROVIDER`；`channel ∈ h5 | jsapi | native`。

订单：

```json
{
  "id": "uuid",
  "outTradeNo": "ZX202612091028117402",
  "planId": "plus_month",
  "planName": "知心 Plus · 月",
  "amountCents": 1990,
  "currency": "CNY",
  "status": "pending",
  "provider": "mock",
  "createdAt": "2026-12-09T10:28:11.745Z",
  "payParams": { "mock": true, "payUrl": "/api/payment/mock/pay/ZX...", "channel": "h5" }
}
```

`status ∈ created | pending | paid | closed | refunded`

---

## D 版前端新增接口（2026-12-09）

> 说明：本文件第 1～3 节（对话 / 心情 / 用户）是 PRD V1.2 到达前的旧骨架契约，已随「以人为核心」改版作废，代码不再提供这些路由。当前实际契约见 `docs/01-架构说明.md`、`docs/04-骨架与PRD差距及改造计划.md` 与本节。支付契约以支付会话维护的 `docs/03-支付模块接入边界.md` 为准。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/items?filter=all\|personal\|work&status=pending…&undated=1` | 事项列表，按日期与时刻升序；`undated` 不参与首页日历 |
| GET | `/api/items/:id` | 事项详情：`{ item, person, tone, sourceMemory }` |
| PATCH | `/api/items/:id` | 编辑：`title / date / time / allDay / personId / scope / note / tone / undated / status` |
| GET | `/api/backlog` | 待安排（`undated && pending`） |
| GET | `/api/search?q=&kind=all\|person\|item\|memory\|material` | 全局搜索，分组返回并带 counts |
| GET | `/api/review/memories` | 记忆审核：`pending / handled / counts` |
| POST | `/api/review/memories/:id/confirm` | 补充信息（置 `confirmed=true`） |
| POST | `/api/review/memories/:id/dismiss` | 暂不录入（从待确认移除） |
| GET | `/api/imports` | 导入记录 |
| POST | `/api/materials` | 新增素材：`{ title, tags?, personIds?, note? }`，返回 201 + 素材 |
| GET | `/api/settings` | 提醒、展示、配色、表达偏好 |
| PATCH | `/api/settings` | 同上，局部更新 |

配色判定（`tone`）规则：单卡 `tone` → `settings.cardPolicy === 'uniform'` 时统一 `default` → `scope === 'work'` → 标题/理由关键词（生日/纪念/礼物 → `birthday`；问候/关心/打电话 → `care`）→ 回退 `default`。前后端必须同规则（`apps/server/src/modules/items/routes.ts` 与 `apps/web/src/utils/itemTone.ts`）。

### 站内提醒（2026-12-10，PRD V1.2 提醒条款）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/reminders` | 三类站内提醒，遵循设置开关；只读，不写库 |

返回 `RemindersPayload`：

```json
{
  "today": "2026-12-10",
  "items": [
    {
      "id": "bd-p_lin",
      "kind": "birthday",
      "title": "林悦的生日就在明天",
      "detail": "档案记录生日 12-18 · 她喜欢绿植",
      "personId": "p_lin",
      "personName": "林悦",
      "when": "明天",
      "order": 20
    }
  ],
  "counts": { "total": 6, "birthday": 1, "todo": 3, "care": 2 },
  "careEnabled": true
}
```

规则：
- `settings.remindInApp === false` → `items=[]`、各项 count=0（总开关）。
- 生日：`birthday`（MM-DD）落在今天或未来 3 天（跨年按 MM-DD 比较，跳过已过日期取明年）；`kind='birthday'`。
- 待办：`status=pending && !undated`，日期为今天且 `time` 落在未来 1 小时内 →「N 分钟后」；今天已过时刻或日期已过 →「已到期」；`kind='todo'`。
- 关怀建议：`careTips===true` 才生成，按 `lastContactAt` 距今越久优先级越高，最多 3 条；`kind='care'`。
- 排序：先生日、再待办、再关怀，同类按 `order` 升序；`when` 是展示用相对标签，由服务端按本地日期计算。
