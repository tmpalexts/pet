import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateMessages, validateToolCalls, type Message } from './protocol';

for (const file of ['.env', '.env.local']) {
  const path = resolve(file);
  if (!existsSync(path)) continue;
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const equal = line.indexOf('=');
    if (equal < 1) continue;
    const key = line.slice(0, equal).trim();
    const value = line.slice(equal + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!process.env[key]) process.env[key] = value;
  }
}

type Tool = { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } };
type ToolCall = { name: string; arguments: Record<string, unknown> };
type ToolCallResponse = { toolCalls: ToolCall[]; message?: string };
interface AIProvider { chat(messages: Message[], tools: Tool[]): Promise<ToolCallResponse>; }

const tools: Tool[] = [
  { type: 'function', function: { name: 'set_emotion', description: 'Set one or more normalized pet emotions.', parameters: { type: 'object', additionalProperties: false, properties: Object.fromEntries(['affection', 'energy', 'hunger', 'happiness', 'fear'].map((key) => [key, { type: 'number', minimum: 0, maximum: 1 }])) } } },
  { type: 'function', function: { name: 'animate_pet', description: 'Choose a short safe pet animation.', parameters: { type: 'object', additionalProperties: false, properties: { action: { type: 'string', enum: ['idle', 'walk', 'play', 'sleep', 'greet'] }, intensity: { type: 'number', minimum: 0, maximum: 1 } }, required: ['action'] } } },
  { type: 'function', function: { name: 'vocalize', description: 'Trigger a short procedural vocalization.', parameters: { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: ['bark', 'whimper', 'purr', 'meow', 'chirp', 'squeak'] }, intensity: { type: 'number', minimum: 0, maximum: 1 } }, required: ['kind', 'intensity'] } } },
  { type: 'function', function: { name: 'react_to_user', description: 'React to the user with a safe gesture.', parameters: { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: ['look', 'approach', 'nuzzle', 'play'] }, target: { type: 'string', enum: ['user', 'cursor', 'sound'] } }, required: ['kind'] } } },
];

class MockProvider implements AIProvider {
  async chat(): Promise<ToolCallResponse> {
    return { toolCalls: [
      { name: 'set_emotion', arguments: { happiness: 0.82, affection: 0.72 } },
      { name: 'animate_pet', arguments: { action: 'greet', intensity: 0.7 } },
      { name: 'vocalize', arguments: { kind: 'chirp', intensity: 0.35 } },
    ], message: 'Ciao! Sono felice di vederti.' };
  }
}

class OpenAICompatibleProvider implements AIProvider {
  constructor(private readonly baseUrl: string, private readonly apiKey: string, private readonly model: string) {}
  async chat(messages: Message[], availableTools: Tool[]): Promise<ToolCallResponse> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/chat/completions`;
    const response = await fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, messages, tools: availableTools, tool_choice: 'auto' }),
      signal: AbortSignal.timeout(Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 8000)),
    });
    if (!response.ok) throw new Error(`AI provider failure (${response.status})`);
    const json = await response.json() as { choices?: Array<{ message?: { content?: string | null; tool_calls?: Array<{ function?: { name?: string; arguments?: string } }> } }> };
    const message = json.choices?.[0]?.message;
    const calls: ToolCall[] = [];
    for (const call of message?.tool_calls ?? []) {
      const name = call.function?.name;
      if (!name) continue;
      try { calls.push({ name, arguments: JSON.parse(call.function?.arguments ?? '{}') as Record<string, unknown> }); } catch { /* malformed provider tool call is discarded */ }
    }
    return { toolCalls: calls, ...(message?.content ? { message: message.content } : {}) };
  }
}

function getProvider(): AIProvider {
  const provider = process.env.AI_PROVIDER ?? 'mock';
  if (provider === 'mock') return new MockProvider();
  if (provider === 'openai') {
    const base = process.env.OPENAI_BASE_URL;
    const key = process.env.OPENAI_API_KEY;
    if (!base || !key) throw new Error('OPENAI_BASE_URL and OPENAI_API_KEY are required for AI_PROVIDER=openai');
    return new OpenAICompatibleProvider(base, key, process.env.OPENAI_MODEL ?? 'gpt-4o-mini');
  }
  if (provider === 'duck') {
    const base = process.env.DUCK_AI_BASE_URL;
    if (!base) throw new Error('DUCK_AI_BASE_URL must point to an explicitly configured compatible adapter');
    // Server-side compatible adapter only. Duck.ai itself has no official public API.
    return new OpenAICompatibleProvider(base, process.env.DUCK_AI_API_KEY ?? '', process.env.DUCK_AI_MODEL ?? 'default');
  }
  throw new Error(`Unsupported AI_PROVIDER: ${provider}`);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  let body = '';
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > 32_000) throw new Error('Request body too large');
  }
  return JSON.parse(body || '{}') as unknown;
}
function send(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(payload));
}

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, provider: process.env.AI_PROVIDER ?? 'mock' });
  if (req.method !== 'POST' || req.url !== '/api/chat') return send(res, 404, { error: 'not_found' });
  try {
    const body = await readBody(req) as { messages?: unknown };
    const messages = validateMessages(body.messages);
    if (!messages || messages.length === 0) return send(res, 400, { error: 'invalid_messages' });
    const result = await getProvider().chat(messages, tools);
    const safeCalls = validateToolCalls(result.toolCalls);
    return send(res, 200, { toolCalls: safeCalls, ...(result.message ? { message: result.message.slice(0, 1000) } : {}) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Request failed';
    const status = message.includes('too large') ? 413 : error instanceof SyntaxError ? 400 : 502;
    const code = status === 413 ? 'payload_too_large' : status === 400 ? 'invalid_json' : 'provider_unavailable';
    return send(res, status, { error: code });
  }
});

const port = Number(process.env.AI_PORT ?? 8787);
const host = process.env.AI_HOST ?? '127.0.0.1';
server.listen(port, host, () => console.log(`Local AI proxy listening on ${host}:${port} (${process.env.AI_PROVIDER ?? 'mock'})`));
