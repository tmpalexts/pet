export type Message = { role: 'system' | 'user' | 'assistant'; content: string };
export type ToolCall = { name: string; arguments: Record<string, unknown> };
const clamp = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const exactKeys = (value: Record<string, unknown>, allowed: string[]): boolean => Object.keys(value).every((key) => allowed.includes(key));

export function validateMessages(value: unknown): Message[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const messages: Message[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const candidate = item as Record<string, unknown>;
    if (!['user', 'assistant', 'system'].includes(String(candidate.role)) || typeof candidate.content !== 'string' || candidate.content.length > 4000 || Object.keys(candidate).some((key) => !['role', 'content'].includes(key))) return null;
    messages.push({ role: candidate.role as Message['role'], content: candidate.content });
  }
  return messages;
}

export function validateToolCall(value: unknown): ToolCall | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const call = value as Record<string, unknown>;
  if (typeof call.name !== 'string' || !call.arguments || typeof call.arguments !== 'object' || Array.isArray(call.arguments)) return null;
  const args = call.arguments as Record<string, unknown>;
  switch (call.name) {
    case 'set_emotion': {
      const keys = ['affection', 'energy', 'hunger', 'happiness', 'fear'];
      if (!exactKeys(args, keys) || Object.keys(args).length === 0 || !Object.values(args).every(clamp)) return null;
      return { name: call.name, arguments: args };
    }
    case 'animate_pet':
      if (!exactKeys(args, ['action', 'intensity']) || !['idle', 'walk', 'play', 'sleep', 'greet'].includes(String(args.action)) || (args.intensity !== undefined && !clamp(args.intensity))) return null;
      return { name: call.name, arguments: args };
    case 'vocalize':
      if (!exactKeys(args, ['kind', 'intensity']) || !['bark', 'whimper', 'purr', 'meow', 'chirp', 'squeak'].includes(String(args.kind)) || !clamp(args.intensity)) return null;
      return { name: call.name, arguments: args };
    case 'react_to_user':
      if (!exactKeys(args, ['kind', 'target']) || !['look', 'approach', 'nuzzle', 'play'].includes(String(args.kind)) || (args.target !== undefined && !['user', 'cursor', 'sound'].includes(String(args.target)))) return null;
      return { name: call.name, arguments: args };
    default: return null;
  }
}

export function validateToolCalls(value: unknown): ToolCall[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((call) => { const validated = validateToolCall(call); return validated ? [validated] : []; }).slice(0, 8);
}
