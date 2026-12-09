/**
 * 生成一对「自签自验」的本地测试密钥，供通知链路自测使用。
 *
 * 为什么需要它：应用私钥与支付宝公钥本来就不是一对（真实场景是
 * 「应用私钥签请求、支付宝私钥签通知」）。本地自测若用应用私钥去签通知，
 * 再用支付宝公钥验，必然失败 —— 那验证的是「我自己的密钥对不匹配」，
 * 不是我的验签逻辑有没有问题。
 *
 * 所以自测必须用一对自签自验的密钥：服务端用 ALIPAY_TEST_PUBLIC_KEY 验签，
 * 自测脚本用 ALIPAY_TEST_PRIVATE_KEY 签名。这样 8 个分支都能被确定性地跑通。
 *
 * 用法：
 *   node scripts/gen-test-keys.mjs
 *   # 输出两行 PEM，复制到起服务端的命令里：
 *   #   ALIPAY_TEST_PRIVATE_KEY='...' ALIPAY_TEST_PUBLIC_KEY='...' pnpm dev
 *
 * 注意：这是**测试密钥**，绝不能用于生产，也绝不能提交进仓库。
 */
import { generateKeyPairSync } from 'node:crypto';

const pair = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const escape = (pem) => pem.replace(/\n/g, '\\n');

console.log('# 测试密钥对（自签自验，仅供本地自测，禁止用于生产）');
console.log(`ALIPAY_TEST_PRIVATE_KEY='${escape(pair.privateKey)}'`);
console.log(`ALIPAY_TEST_PUBLIC_KEY='${escape(pair.publicKey)}'`);
