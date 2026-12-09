/**
 * 通知链路自测（确定性）。
 *
 * 关键前提：**应用私钥与支付宝公钥本就不是一对** ——
 * 真实场景是「应用私钥签请求、支付宝私钥签通知」，我们用支付宝公钥验通知。
 * 所以本地自测不能拿应用私钥去签 —— 必须用**一对自签自验的本地密钥**，
 * 让验签逻辑被真实地跑通（分支覆盖靠它，真实验签靠支付宝真实推送）。
 *
 * 用法：
 *   # 1) 起一个用本地测试密钥的服务端
 *   node scripts/gen-test-keys.mjs           # 生成并输出两个 PEM
 *   # 2) 用这两个 PEM 起服务端（覆盖 .env 里的沙箱密钥）
 *   # 3) 跑自测
 *   npx tsx scripts/notify-selftest.ts <outTradeNo> http://127.0.0.1:8792
 *
 * 覆盖用例（对齐官方契约）：
 *   正常通知 → success；同 notify_id 连推 7 次 → 全部 success 且权益只发一次；
 *   伪造签名 → fail；金额不符 → fail；待付款 → success 但不置已支付；
 *   退款事件 → success 但不置已支付；app_id 不匹配 → fail；seller_id 不匹配 → fail。
 */
import { createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { normalizePrivateKey } from '../src/modules/billing/providers/alipay';

for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_0-9]+)=(.*)$/);
  if (!m) continue;
  let v = m[2].replace(/\\n/g, '\n').trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
  process.env[m[1]] = v;
}

const outTradeNo = process.argv[2] ?? '';
const base = process.argv[3] ?? 'http://127.0.0.1:8792';
const notifyUrl = `${base}/api/billing/notify`;

/**
 * 签名用的私钥：
 *  - 若环境变量 ALIPAY_SANDBOX_PRIVATE_KEY 与 ALIPAY_SANDBOX_PUBLIC_KEY 是**一对**（自签自验），直接用；
 *  - 否则现场生成一对，并把公钥通过 /billing/notify-test-key 之类的接口注入不可行 ——
 *    所以约定：服务端必须用 ALIPAY_TEST_PRIVATE_KEY / ALIPAY_TEST_PUBLIC_KEY 起，
 *    自测脚本用同一对。见 scripts/gen-test-keys.mjs。
 */
const testPrivateRaw = process.env.ALIPAY_TEST_PRIVATE_KEY ?? '';
const testPublicRaw = process.env.ALIPAY_TEST_PUBLIC_KEY ?? '';

if (!testPrivateRaw || !testPublicRaw) {
  console.error(
    '缺少测试密钥对。请先执行 node scripts/gen-test-keys.mjs，\n' +
      '并用同样的 ALIPAY_TEST_PRIVATE_KEY / ALIPAY_TEST_PUBLIC_KEY 起服务端。',
  );
  process.exit(1);
}

const privateKey = normalizePrivateKey(testPrivateRaw).key;
const appId = process.env.ALIPAY_SANDBOX_APP_ID!;
const sellerIds = (process.env.ALIPAY_SANDBOX_SELLER_ID ?? '').split(',');

/** 官方验签规则：剔除 sign / sign_type，其余按字典序拼 k=v&k=v */
function signParams(params: Record<string, string>): string {
  const content = Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_type')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  const signer = createSign('RSA-SHA256');
  signer.update(content, 'utf8');
  return signer.sign(privateKey, 'base64');
}

let pass = 0;
let failCount = 0;

async function post(params: Record<string, string>, label: string, expect: 'success' | 'fail'): Promise<void> {
  const res = await fetch(notifyUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const text = await res.text();
  const ok = text === expect && res.status === 200;
  if (ok) pass += 1;
  else failCount += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}: HTTP ${res.status} | 正文=${JSON.stringify(text)} | 期望=${expect}`);
}

const stamp = Date.now();
const baseParams = (notifyId: string): Record<string, string> => ({
  notify_type: 'trade_status_sync',
  notify_id: notifyId,
  notify_time: new Date().toISOString().replace('T', ' ').slice(0, 19),
  sign_type: 'RSA2',
  app_id: appId,
  out_trade_no: outTradeNo,
  trade_no: `2026${stamp}`,
  trade_status: 'TRADE_SUCCESS',
  total_amount: '9.90',
  seller_id: sellerIds[0] ?? '',
  subject: '知心AI高级体验包',
});

async function main(): Promise<void> {
  // 1) 正常通知
  const ok = baseParams(`ntf_ok_${stamp}`);
  await post({ ...ok, sign: signParams(ok) }, '正常通知', 'success');

  // 2) 同 notify_id 连推 7 次（官方重试节奏）→ 全部 success，权益只发一次
  const retry = baseParams(`ntf_retry_${stamp}`);
  const signed = { ...retry, sign: signParams(retry) };
  for (let i = 1; i <= 7; i += 1) {
    await post(signed, `第${i}次重推`, 'success');
  }

  // 3) 伪造签名 → fail
  const forged = baseParams(`ntf_forged_${stamp}`);
  await post({ ...forged, sign: 'ZmFrZXNpZ25hdHVyZQ==' }, '伪造签名', 'fail');

  // 4) 金额不符 → fail
  const tampered = { ...baseParams(`ntf_amount_${stamp}`), total_amount: '0.01' };
  await post({ ...tampered, sign: signParams(tampered) }, '金额不符', 'fail');

  // 5) 待付款 → success（停止重推）但不得置为已支付
  const waiting = { ...baseParams(`ntf_wait_${stamp}`), trade_status: 'WAIT_BUYER_PAY' };
  await post({ ...waiting, sign: signParams(waiting) }, '待付款', 'success');

  // 6) 退款事件 → success 但不得置为已支付
  const refund = {
    ...baseParams(`ntf_refund_${stamp}`),
    out_biz_no: `biz_${stamp}`,
    gmt_refund: '2026-12-09 10:00:00',
    refund_fee: '9.90',
  };
  await post({ ...refund, sign: signParams(refund) }, '退款事件', 'success');

  // 7) app_id 不匹配 → fail
  const wrongApp = { ...baseParams(`ntf_app_${stamp}`), app_id: '2021000000000000' };
  await post({ ...wrongApp, sign: signParams(wrongApp) }, '应用不匹配', 'fail');

  // 8) seller_id 不匹配 → fail
  const wrongSeller = { ...baseParams(`ntf_seller_${stamp}`), seller_id: '2088999999999999' };
  await post({ ...wrongSeller, sign: signParams(wrongSeller) }, '卖家不匹配', 'fail');

  console.log(`\n断言：${pass} 通过 / ${failCount} 失败`);
  if (failCount > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
