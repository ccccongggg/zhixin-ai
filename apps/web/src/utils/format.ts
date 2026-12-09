import type { BillingPeriod } from '@zhixin/shared';

export function formatPrice(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function periodLabel(period: BillingPeriod): string {
  switch (period) {
    case 'month':
      return '/月';
    case 'quarter':
      return '/季';
    case 'year':
      return '/年';
    default:
      return '';
  }
}

export function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}
