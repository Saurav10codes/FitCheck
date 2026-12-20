const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export class GroqError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** On 429: seconds until the per-minute token budget allows this request again. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export interface GroqJsonRequest {
  system: string;
  text: string;
  /** HTTPS or data: URLs. qwen/qwen3.8-27b takes at most 3 images per request. */
  imageUrls?: string[];
  schemaName: string;
  /** Strict mode: every property required and `additionalProperties: false` on every object. */
  schema: Record<string, unknown>;
  maxTokens?: number;
}

/** One chat completion with strict JSON-schema output; returns the parsed JSON. */
export async function groqJson(apiKey: string, model: string, request: GroqJsonRequest): Promise<unknown> {
  const content = [
    { type: 'text', text: request.text },
    ...(request.imageUrls ?? []).slice(0, 3).map((url) => ({ type: 'image_url', image_url: { url } })),
  ];
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_completion_tokens: request.maxTokens ?? 1200,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: request.schemaName, strict: true, schema: request.schema },
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    throw new GroqError(0, `Groq unreachable: ${error instanceof Error ? error.message : String(error)}`);
  }
  const body = (await res.json().catch(() => null)) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
  } | null;
  if (!res.ok) {
    const message = body?.error?.message ?? `HTTP ${res.status}`;
    // Free tier: 7,000 input tokens a minute on qwen/qwen3.8-27b, and each image counts ~2,048.
    const wait = Number(res.headers.get('retry-after')) || Number(/try again in ([\d.]+)s/.exec(message)?.[1]) || undefined;
    throw new GroqError(res.status, message, wait ? Math.ceil(wait) : undefined);
  }
  const text = body?.choices?.[0]?.message?.content;
  if (typeof text !== 'string') throw new GroqError(502, 'Groq returned no content');
  try {
    return JSON.parse(text);
  } catch {
    throw new GroqError(502, 'Groq returned invalid JSON');
  }
}
