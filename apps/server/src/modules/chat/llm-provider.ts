import type { ChatMessage } from '@zhixin/shared';
import { config } from '../../config';

export const SYSTEM_PROMPT = `你是「知心」，一个陪人说话的角色，不是心理医生，也不做诊断。

说话方式：
- 先接住对方的情绪，再回应内容；不评判、不说教、不急着给建议。
- 一次最多问一个问题，句子短，像人说话，不用书面语。
- 不复述对方的原话当作"共情"，而是说出你没被说出口的那层感受。
- 不承诺"一定会好起来"，也不灌鸡汤。
- 对方要方法时，才给具体、可执行的小步骤（最多两步）。

安全底线：
- 若对方流露自伤/自杀念头，先表达在意，明确建议联系信任的人或拨打全国心理援助热线 12356，紧急情况拨 110/120，并确认对方当下是否安全。
- 不提供医疗、用药、法律、投资的确定性结论。`;

export interface LlmStreamOptions {
  history: ChatMessage[];
  input: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}

export async function streamLlmReply(options: LlmStreamOptions): Promise<void> {
  const { history, input, signal, onDelta } = options;
  const baseUrl = config.ai.baseUrl.replace(/\/+$/, '');

  const messages = [
    { role: 'system' as const, content: SYSTEM_PROMPT },
    ...history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user' as const, content: input },
  ];

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.ai.apiKey}`,
    },
    body: JSON.stringify({
      model: config.ai.model,
      messages,
      stream: true,
      temperature: 0.8,
      max_tokens: 800,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => '');
    throw new Error(`模型请求失败 ${response.status} ${detail.slice(0, 200)}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;

      try {
        const json = JSON.parse(payload) as {
          choices?: { delta?: { content?: string } }[];
        };
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) onDelta(delta);
      } catch {
        // 心跳或非 JSON 分片，忽略
      }
    }
  }
}
