// Thin wrapper around the Anthropic SDK. We force structured output via a
// single-tool tool_choice so every call returns validated JSON, not prose.
import Anthropic from '@anthropic-ai/sdk';

let _client;
export function getClient() {
  if (!_client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        'ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your Claude API key.'
      );
    }
    _client = new Anthropic({ apiKey });
  }
  return _client;
}

/**
 * Call Claude and get back the arguments of a forced tool call as a JS object.
 * @param {{model:string, system:string, user:string, tool:object, maxTokens?:number}} opts
 */
export async function extractJSON({ model, system, user, tool, maxTokens = 2000 }) {
  const client = getClient();
  const resp = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system,
    tools: [tool],
    tool_choice: { type: 'tool', name: tool.name },
    messages: [{ role: 'user', content: user }],
  });
  const block = resp.content.find((b) => b.type === 'tool_use');
  if (!block) throw new Error('Claude returned no structured tool output.');
  return block.input;
}
