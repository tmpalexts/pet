import { petEvents } from './event-bus';

export interface ChatMessage { role: 'user' | 'assistant'; content: string; }
interface ToolCall { name: string; arguments: Record<string, unknown>; }
export interface ChatResponse { toolCalls?: ToolCall[]; message?: string; }
const allowed = new Set(['set_emotion', 'animate_pet', 'vocalize', 'react_to_user']);
const numeric = (v: unknown, low = 0, high = 1): number | undefined => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? v : undefined;

function applyTool(call: ToolCall): boolean {
  const a = call.arguments;
  switch (call.name) {
    case 'set_emotion': {
      const values = Object.fromEntries(['affection', 'energy', 'hunger', 'happiness', 'fear'].flatMap((key) => {
        const value = numeric(a[key]); return value === undefined ? [] : [[key, value]];
      }));
      if (!Object.keys(values).length) return false;
      petEvents.emit('pet:emotion', values);
      return true;
    }
    case 'animate_pet': {
      const action = a.action;
      if (!['idle', 'walk', 'play', 'sleep', 'greet'].includes(String(action))) return false;
      const intensity = numeric(a.intensity);
      petEvents.emit('pet:animate', { action: action as 'idle' | 'walk' | 'play' | 'sleep' | 'greet', ...(intensity === undefined ? {} : { intensity }) });
      return true;
    }
    case 'vocalize': {
      const kind = a.kind;
      const intensity = numeric(a.intensity);
      if (!['bark', 'whimper', 'purr', 'meow', 'chirp', 'squeak'].includes(String(kind)) || intensity === undefined) return false;
      petEvents.emit('pet:vocalize', { kind: kind as 'bark' | 'whimper' | 'purr' | 'meow' | 'chirp' | 'squeak', intensity });
      return true;
    }
    case 'react_to_user': {
      const kind = a.kind;
      if (!['look', 'approach', 'nuzzle', 'play'].includes(String(kind))) return false;
      const target = a.target;
      petEvents.emit('pet:react', { kind: kind as 'look' | 'approach' | 'nuzzle' | 'play', ...(target === 'user' || target === 'cursor' || target === 'sound' ? { target } : {}) });
      return true;
    }
    default: return false;
  }
}

export async function askPet(messages: ChatMessage[], timeoutMs = 7000): Promise<ChatResponse | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages }), signal: controller.signal,
    });
    if (!response.ok) throw new Error(`AI proxy returned ${response.status}`);
    const result = await response.json() as ChatResponse;
    if (!result || typeof result !== 'object' || (result.toolCalls !== undefined && !Array.isArray(result.toolCalls))) return null;
    for (const tool of result.toolCalls ?? []) if (allowed.has(tool.name)) applyTool(tool);
    return result;
  } catch {
    return null; // caller retains local autonomy; no exception blocks behavior
  } finally {
    clearTimeout(timer);
  }
}
