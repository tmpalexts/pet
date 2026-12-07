import { describe, expect, it } from 'vitest';
import { validateMessages, validateToolCall, validateToolCalls } from '../server/protocol';

describe('AI proxy protocol validation', () => {
  it('accepts bounded messages and rejects malformed or oversized payloads', () => {
    expect(validateMessages([{ role: 'user', content: 'Ciao' }])).toEqual([{ role: 'user', content: 'Ciao' }]);
    expect(validateMessages([{ role: 'tool', content: 'x' }])).toBeNull();
    expect(validateMessages([{ role: 'user', content: 'x'.repeat(4001) }])).toBeNull();
    expect(validateMessages([{ role: 'user', content: 'x', extra: 'no' }])).toBeNull();
    expect(validateMessages('not an array')).toBeNull();
    expect(validateMessages(Array.from({ length: 21 }, () => ({ role: 'user', content: 'x' })))).toBeNull();
  });
  it('accepts only known tools with strict enum, range, and property checks', () => {
    expect(validateToolCall({ name: 'vocalize', arguments: { kind: 'purr', intensity: 0.6 } })).not.toBeNull();
    expect(validateToolCall({ name: 'vocalize', arguments: { kind: 'scream', intensity: 2 } })).toBeNull();
    expect(validateToolCall({ name: 'animate_pet', arguments: { action: 'walk', injected: true } })).toBeNull();
    expect(validateToolCall({ name: 'run_code', arguments: {} })).toBeNull();
    expect(validateToolCalls([{ name: 'react_to_user', arguments: { kind: 'look' } }, { name: 'bad', arguments: {} }])).toHaveLength(1);
  });
});
