/**
 * 轮询等待「应用公钥确认」，一旦支付宝下发密钥就自动写进各项目的 .env。
 *
 * 背景：上传应用公钥后得到一个确认页，用户在浏览器点「确认」，
 * 支付宝才会把公钥绑定到应用并下发「支付宝公钥」。
 * 本脚本替人盯着这件事，确认后立刻落配置，不用等下一轮对话。
 *
 * 用法：node scripts/watch-key-confirm.mjs [超时分钟]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const CLI = 'C://Users//Cccong//.local//bin//alipay-cli.exe';
const APP_ID = '2021007132649017';
const TIMEOUT_MIN = Number(process.argv[2] ?? 30);
const INTERVAL_MS = 15_000;

/** 需要写入支付宝公钥的 .env（存在才写） */
const ENV_TARGETS = [
  'E:/AI软件项目-知心AI/apps/server/.env',
  'E:/AI软件项目_知信AI/.env',
];

function queryKeys() {
  const args = [
    'mcp', 'call', 'apprelease.queryApplicationSecurityKey',
    '-d', JSON.stringify({ request: { appId: APP_ID, identityContext: {} } }),
    '--json',
  ];
  const out = execFileSync(CLI, args, { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  const text = parsed?.content?.[0]?.text ?? '';
  const payload = JSON.parse(text);
  return payload?.resultObj ?? {};
}

function writeAlipayPublicKey(publicKey) {
  const pem = `-----BEGIN PUBLIC KEY-----\n${publicKey.replace(/\s+/g, '').replace(/(.{64})/g, '$1\n').replace(/\n$/, '')}\n-----END PUBLIC KEY-----`;
  const written = [];
  for (const target of ENV_TARGETS) {
    if (!existsSync(target)) continue;
    const lines = readFileSync(target, 'utf8').split(/\r?\n/);
    const out = [];
    let touched = false;
    for (const line of lines) {
      if (line.startsWith('ALIPAY_PUBLIC_KEY=')) {
        out.push(`ALIPAY_PUBLIC_KEY=${pem.replace(/\n/g, '\\n')}`);
        touched = true;
      } else {
        out.push(line);
      }
    }
    if (!touched) out.push(`ALIPAY_PUBLIC_KEY=${pem.replace(/\n/g, '\\n')}`);
    writeFileSync(target, out.join('\n'), 'utf8');
    written.push(target);
  }
  return written;
}

console.log(`监听应用 ${APP_ID} 的公钥确认状态，最长 ${TIMEOUT_MIN} 分钟…`);
const deadline = Date.now() + TIMEOUT_MIN * 60_000;
let ticks = 0;

while (Date.now() < deadline) {
  ticks += 1;
  try {
    const result = queryKeys();
    const list = result?.alipayKeyList ?? [];
    const listLen = Array.isArray(list) ? list.length : 0;
    if (listLen > 0) {
      console.log(`\n✅ 第 ${ticks} 次轮询发现支付宝公钥已下发：`);
      console.log(JSON.stringify(result, null, 2).slice(0, 1200));
      const keyText = JSON.stringify(list);
      const match = keyText.match(/([A-Za-z0-9+/=]{100,})/);
      if (match) {
        const written = writeAlipayPublicKey(match[1]);
        console.log('\n已写入支付宝公钥到：', written.join(', ') || '(无 .env 目标存在)');
      }
      process.exit(0);
    }
    console.log(`  [${ticks}] 尚未确认（alipayKeyList 为空）…`);
  } catch (error) {
    console.log(`  [${ticks}] 查询异常：${String(error).slice(0, 120)}`);
  }
  await new Promise((r) => setTimeout(r, INTERVAL_MS));
}
console.log('超时：用户未在窗口内确认。');
process.exit(2);
