import OpenAI from "openai";

let _client: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  if (!_client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY environment variable is required");
    }
    _client = new OpenAI({ apiKey });
  }
  return _client;
}

export interface OpenAICallOptions {
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
}

export async function callOpenAI(
  prompt: string,
  options: OpenAICallOptions = {}
): Promise<string> {
  const client = getOpenAIClient();
  const { systemPrompt, maxTokens = 4096, temperature } = options;
  const model = process.env.OPENAI_MODEL || "gpt-5.4-mini";

  const response = await client.responses.create({
    model,
    instructions: systemPrompt,
    input: prompt,
    max_output_tokens: maxTokens,
    ...(temperature === undefined ? {} : { temperature }),
  });

  if (!response.output_text) {
    throw new Error("OpenAI returned no text content");
  }

  return response.output_text;
}

export function extractJson<T>(response: string): T {
  const objectMatch = response.match(/\{[\s\S]*\}/);
  if (objectMatch) {
    return JSON.parse(objectMatch[0]) as T;
  }

  const arrayMatch = response.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    return JSON.parse(arrayMatch[0]) as T;
  }

  throw new Error(`Could not extract JSON from response: ${response.slice(0, 200)}`);
}
