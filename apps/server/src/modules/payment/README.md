# 支付模块（边界说明）

**本目录由「支付会话」负责实现，框架会话只提供接口与 mock。**
修改本目录前先读 `docs/03-支付模块接入边界.md` 与仓库根 `AGENTS.md`。

## 结构

```
payment/
├── types.ts        # PaymentProvider 接口、回调上下文、PaymentError
├── registry.ts     # 渠道注册表（新增渠道只改这里）
├── service.ts      # 套餐、下单、查单、幂等置paid、回调编排（不绑渠道）
├── routes.ts       # HTTP 入口
└── providers/
    └── mock.ts     # 可跑通的模拟渠道
```

## 已实现接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/payment/plans` | 套餐列表（占位定价） |
| GET | `/api/payment/providers` | 渠道及配置状态 |
| POST | `/api/payment/orders` | 下单，返回 `payParams` |
| GET | `/api/payment/orders/:outTradeNo` | 查单 |
| POST | `/api/payment/callback/:provider` | 渠道异步回调 |
| POST | `/api/payment/mock/pay` | 仅 mock：把订单置为已支付 |
| GET | `/api/payment/mock/pay/:outTradeNo` | 仅 mock：浏览器点一下即支付成功 |

## 接入真实渠道的步骤

1. 新建 `providers/wechat.ts`（或 `alipay.ts`），实现 `PaymentProvider` 三个方法；
2. 在 `registry.ts` 中 `registry.set('wechat', new WechatPayProvider())`；
3. `.env` 增加渠道凭据，`PAYMENT_PROVIDER=wechat`；
4. 回调路由已存在，注意：**验签、金额核对、幂等**必须在 provider 与 service 层完成；
5. 前端只需处理 `payParams`（H5 跳转 / JSAPI 唤起 / Native 二维码），不改页面结构。

## 尚未实现（明确留给支付会话）

- [ ] 渠道验签与证书管理
- [ ] 订单持久化（当前内存，重启即丢）
- [ ] 退款、对账、超时关单
- [ ] 会员权益发放（支付成功 → 开通/续期），建议在 `markPaid` 后发领域事件
- [ ] 前端支付结果轮询 / 回跳页

## 契约不变式

- 金额单位为**分**，`amountCents` 必须来自服务端套餐表，不接受前端传值；
- `outTradeNo` 为对账主键，创建后不可变；
- `markPaid` 必须幂等，重复回调不得重复发放权益；
- 任何渠道异常不得把订单置为 `paid`。
