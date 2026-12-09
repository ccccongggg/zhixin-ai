import type { FastifyInstance } from 'fastify';
import type { HealthPayload } from '@zhixin/shared';
import { config, isAiEnabled } from '../../config';
import { nowIso, ok } from '../../lib/http';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => {
    const payload: HealthPayload = {
      status: 'ok',
      env: config.env,
      version: config.version,
      time: nowIso(),
      ai: isAiEnabled() ? 'live' : 'mock',
      billingProvider: config.billing.provider,
    };
    return ok(payload);
  });
}
