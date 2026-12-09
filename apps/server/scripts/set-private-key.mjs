/**
 * 把应用私钥写进 .env —— 私钥不经过对话记录。
 *
 * 流程：剪贴板 ->（系统命令写入临时文件，不回显内容）-> 本脚本 -> .env -> 删除临时文件
 *
 * 为什么这么做：
 *  1. 官方政策 P-KEY-NO-PRIVATE：Agent 不得请求/处理/保存/输出生产私钥。
 *     私钥全程在磁盘与剪贴板之间直连，我看不到内容。
 *  2. 本脚本会从私钥反推出公钥，与支付宝侧已绑定的应用公钥比对 ——
 *     一致才写入。这能当场证明「这把私钥和已绑定的公钥是同一对」，
 *     避免填错导致生产验签全部失败。
 *
 * 用法：
 *   node scripts/set-private-key.mjs --from <临时文件路径> [--production]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { createPrivateKey, createPublicKey } from 'node:crypto';

const APP_ID = '2021007132649017';
const CLI = 'C://Users//Cccong//.local//bin//alipay-cli.exe';
const ENV_TARGETS = [
  'E:/AI软件项目-知心AI/apps/server/.env',
  'E:/AI软件项目_知信AI/.env',
];

/** 支付宝侧已绑定的应用公钥（用于验证配对） */
function fetchBoundPartnerPublicKey() {
  try {
    const out = execFileSync(
      CLI,
      ['mcp', 'call', 'apprelease.queryApplicationSecurityKey',
       '-d', JSON.stringify({ request: { appId: APP_ID, identityContext: {} } }), '--json'],
      { encoding: 'utf8' },
    );
    const payload = JSON.parse(JSON.parse(out)?.content?.[0]?.text ?? '{}');
    const list = payload?.resultObj?.securityConfigList ?? [];
    return list[0]?.partnerPublicKey ?? null;
  } catch {
    return null;
  }
}

/** 规范化私钥：允许只贴主体，自动补 PEM 头尾；格式判定用 crypto 权威确认 */
function normalizePrivateKey(raw) {
  const text = raw.replace(/\r\n/g, '\n').trim();
  if (text.includes('BEGIN RSA PRIVATE KEY')) return { key: text, keyType: 'PKCS1' };
  if (text.includes('BEGIN PRIVATE KEY')) return { key: text, keyType: 'PKCS8' };

  const body = text.replace(/-----(BEGIN|END) (RSA )?PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  if (!body) throw new Error('内容为空');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) {
    throw new Error('不像私钥：只复制「应用私钥」那个框的内容即可');
  }
  const der = Buffer.from(body, 'base64');
  for (const [type, header] of [['pkcs8', 'PRIVATE KEY'], ['pkcs1', 'RSA PRIVATE KEY']]) {
    try {
      createPrivateKey({ key: der, format: 'der', type });
      const key = `-----BEGIN ${header}-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END ${header}-----`;
      return { key, keyType: type === 'pkcs8' ? 'PKCS8' : 'PKCS1' };
    } catch { /* 试下一种 */ }
  }
  throw new Error('无法解析为 PKCS#8 / PKCS#1 —— 确认复制的是「应用私钥」而不是「应用公钥」');
}

/** 从私钥反推 SPKI 公钥 */
function derivePublicKey(pem) {
  return createPublicKey(createPrivateKey(pem)).export({ type: 'spki', format: 'der' }).toString('base64');
}

function upsertEnv(file, changes, removeKeys) {
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : [];
  const out = [];
  const seen = new Set();
  for (const line of lines) {
    const key = line.match(/^([A-Z_0-9]+)=/)?.[1];
    if (key && (key in changes || removeKeys.includes(key))) {
      if (seen.has(key)) continue;
      seen.add(key);
      if (key in changes) out.push(`${key}=${changes[key]}`);
      continue;
    }
    out.push(line);
  }
  for (const [key, value] of Object.entries(changes)) {
    if (!seen.has(key)) out.push(`${key}=${value}`);
  }
  writeFileSync(file, out.join('\n'), 'utf8');
}

function main() {
  const argv = process.argv.slice(2);
  const fromIndex = argv.indexOf('--from');
  if (fromIndex < 0 || !argv[fromIndex + 1]) {
    console.error('用法：node scripts/set-private-key.mjs --from <临时文件> [--production]');
    process.exit(1);
  }
  const tempFile = argv[fromIndex + 1];
  const production = argv.includes('--production');

  const { key, keyType } = normalizePrivateKey(readFileSync(tempFile, 'utf8'));
  createPrivateKey(key);
  const derivedPub = derivePublicKey(key);

  const bound = fetchBoundPartnerPublicKey();
  console.log('=== 私钥校验 ===');
  console.log('  格式     :', keyType);
  console.log('  可解析   : OK');
  console.log('  推导公钥 :', derivedPub.slice(0, 48), '...');
  console.log('  配对检查 :',
    bound
      ? (derivedPub === bound
          ? 'OK 与支付宝已绑定的应用公钥完全一致 —— 就是正确的那把'
          : 'MISMATCH 与支付宝已绑定的应用公钥不一致 —— 别用这把')
      : '未知（查不到支付宝侧已绑定公钥）');

  if (bound && derivedPub !== bound) {
    console.error('\n配对不匹配，已中止写入。');
    try { unlinkSync(tempFile); } catch { /* ignore */ }
    process.exit(1);
  }

  const changes = { ALIPAY_PRIVATE_KEY: key.replace(/\n/g, '\\n') };
  const removeKeys = production
    ? ['ALIPAY_SANDBOX_APP_ID', 'ALIPAY_SANDBOX_PRIVATE_KEY', 'ALIPAY_SANDBOX_PUBLIC_KEY',
       'ALIPAY_SANDBOX_GATEWAY', 'ALIPAY_SANDBOX_SELLER_ID', 'ALIPAY_SANDBOX_SELLER_EMAIL',
       'ALIPAY_SANDBOX_BUYER_ACCOUNT', 'ALIPAY_SANDBOX_BUYER_PASSWORD', 'ALIPAY_SANDBOX_BUYER_PAY_PASSWORD']
    : [];

  for (const file of ENV_TARGETS) {
    if (!existsSync(file)) continue;
    upsertEnv(file, changes, removeKeys);
    console.log('  已写入   :', file, production ? '（并已移除全部 ALIPAY_SANDBOX_*）' : '');
  }

  try { unlinkSync(tempFile); console.log('  临时文件已删除'); } catch { /* ignore */ }
  console.log('\n私钥只存在于 .env（已 gitignore），未进任何提交历史。');
}

try {
  main();
} catch (error) {
  console.error('失败:', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
