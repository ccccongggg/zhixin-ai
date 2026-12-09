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

/**
 * 规范化应用公钥。
 *
 * 🔑 关键（实测踩坑三次才对）：
 * 支付宝「商户公钥配置确认」页要求公钥与**编程工具产出逐字节一致**，
 * 而官方密钥工具是 Windows 应用，输出的是 **CRLF（\r\n）换行**。
 * 实测对照：
 *   444 字符（头尾 + base64 挤成一行）      → 公钥格式非法
 *   450 字符（头尾 + 64 字符 LF 换行）      → 公钥格式非法
 *   458 字符（头尾 + 64 字符 CRLF 换行）    → ✅ 通过
 * 差值 = 8 个 \r（7 行主体 + 头尾各 1 个换行）。
 *
 * 另外两处已修：
 *  - 切片索引基准（曾经把 END 标记切进 body）；
 *  - 只贴 base64 主体时自动补头尾。
 */
function normalizePublicKey(raw) {
  const text = raw.trim().replace(/\\n/g, '\n');

  const BEGIN = '-----BEGIN PUBLIC KEY-----';
  const END = '-----END PUBLIC KEY-----';
  const hasBegin = text.includes(BEGIN);
  const hasEnd = text.includes(END);
  if (hasBegin !== hasEnd) {
    throw new Error('PEM 头尾不成对：BEGIN 与 END 必须同时出现');
  }
  // 注意：两个索引必须都在原串上算，再一次性切片。
  const body = (
    hasBegin ? text.slice(text.indexOf(BEGIN) + BEGIN.length, text.lastIndexOf(END)) : text
  ).replace(/\s+/g, '');

  if (!body) throw new Error('公钥主体为空');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) {
    throw new Error('公钥主体不是合法 base64');
  }

  // 标准 64 字符换行 + **CRLF**（与官方密钥工具一致）
  const lines = body.match(/.{1,64}/g) ?? [];
  return `${BEGIN}\r\n${lines.join('\r\n')}\r\n${END}`;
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
