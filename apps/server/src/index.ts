import { buildApp } from './app';
import { config, isAiEnabled } from './config';

const app = await buildApp();

async function shutdown(signal: string): Promise<void> {
  app.log.info(`收到 ${signal}，正在关闭服务…`);
  await app.close();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`知心AI 服务已启动: http://${config.host}:${config.port}/api/health`);
  app.log.info(`AI 通道: ${isAiEnabled() ? `live (${config.ai.model})` : 'mock（未配置 AI_API_KEY）'}`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
