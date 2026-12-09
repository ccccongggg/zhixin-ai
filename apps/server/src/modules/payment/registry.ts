import type { PaymentProviderId } from '@zhixin/shared';
import { PaymentError, type PaymentProvider } from './types';
import { MockPaymentProvider } from './providers/mock';

/**
 * 渠道注册表。
 *
 * TODO(payment-session): 接入真实渠道时在此登记，例如：
 *   registry.set('wechat', new WechatPayProvider());
 *   registry.set('alipay', new AlipayProvider());
 * 不要在 routes/service 里写 if (provider === 'wechat') 这类分支。
 */
const registry = new Map<PaymentProviderId, PaymentProvider>();

registry.set('mock', new MockPaymentProvider());

export function getProvider(id: PaymentProviderId): PaymentProvider {
  const provider = registry.get(id);
  if (!provider) {
    throw new PaymentError('PROVIDER_UNSUPPORTED', `支付渠道 ${id} 尚未接入`, 501);
  }
  return provider;
}

export function listProviders(): { id: PaymentProviderId; label: string; configured: boolean }[] {
  return [...registry.values()].map((provider) => ({
    id: provider.id,
    label: provider.label,
    configured: provider.isConfigured(),
  }));
}
