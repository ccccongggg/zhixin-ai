/**
 * 上传应用公钥并生成支付宝的密钥确认页。
 *
 * 官方政策：应用公钥只能由用户（应用持有者）提供，Agent 不得代填；
 * 应用私钥 Agent 永不接触（P-KEY-NO-PRIVATE），只进 .env。
 *
 * 用法：
 *   node scripts/upload-pubkey.mjs "<应用公钥 PEM 文本>"
 *   node scripts/upload-pubkey.mjs --file pubkey.txt
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const APP_ID = '2021007132649017';
const SIGN_TYPE = 'RSA2';
/** 个人开发者账号：oid = pid = 账户 uid */
const ACCOUNT_UID = '2088932117382224';

function parseArgs() {
  const argv = process.argv.slice(2);
  const fileIndex = argv.indexOf('--file');
  if (fileIndex >= 0) {
    const path = argv[fileIndex + 1];
    if (!path) throw new Error('--file 后需要文件路径');
    return readFileSync(path, 'utf8');
  }
  const inline = argv.find((a) => !a.startsWith('--'));
  if (!inline) throw new Error('用法：node scripts/upload-pubkey.mjs "<公钥>" | --file <路径>');
  return inline;
}

function normalizePublicKey(raw) {
  const text = raw.trim().replace(/\\n/g, '\n');
  if (!text.includes('BEGIN PUBLIC KEY')) {
    throw new Error('这不像应用公钥：应以 -----BEGIN PUBLIC KEY----- 开头');
  }
  return text;
}

function main() {
  const publicKey = normalizePublicKey(parseArgs());

  const request = {
    appId: APP_ID,
    publicKey,
    signType: SIGN_TYPE,
    identityContext: {
      uid: ACCOUNT_UID,
      operatorUid: ACCOUNT_UID,
      oid: ACCOUNT_UID,
      pid: ACCOUNT_UID,
      clientIp: '10.10.10.173',
      targetDeviceName: 'Cong',
    },
  };

  // 注意：不能用 shell:true —— Windows 下带换行的 JSON 会被 shell 拆坏
  // （公钥 PEM 含 \n，shell 会把参数切碎）。直接用绝对路径 + 数组参数。
  const CLI = 'C:\\Users\\Cccong\\.local\\bin\\alipay-cli.exe';
  const out = execFileSync(
    CLI,
    ['mcp', 'call', 'apprelease.createKeyConfirmPage', '-d', JSON.stringify({ request }), '--json'],
    { encoding: 'utf8' },
  );

  let payload;
  try {
    const parsed = JSON.parse(out);
    payload = JSON.parse(parsed?.content?.[0]?.text ?? out);
  } catch {
    console.log(out);
    return;
  }

  const result = payload?.resultObj ?? payload;
  console.log('=== 密钥确认页 ===');
  console.log(JSON.stringify(result, null, 2));
  const url =
    result?.confirmPageUrl ?? result?.confirmUrl ?? result?.url ?? result?.keyConfirmUrl ?? '';
  if (url && /^https?:\/\//.test(url)) {
    console.log('\n打开这个链接，点「确认」：');
    console.log(url);
  }
}

try {
  main();
} catch (error) {
  console.error('失败:', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
