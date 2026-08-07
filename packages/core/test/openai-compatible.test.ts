import assert from "node:assert/strict";
import test from "node:test";

import {
  OpenAICompatibleAdapter,
  type ModelRequest,
} from "../src/index.ts";

test("local OpenAI-compatible inference works without an API key", async () => {
  let requestedUrl = "";
  let requestedHeaders = new Headers();
  let requestedBody: Record<string, unknown> | undefined;

  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestedUrl = String(input);
    requestedHeaders = new Headers(init?.headers);
    requestedBody = JSON.parse(String(init?.body));

    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  id: "local-call-1",
                  type: "function",
                  function: { name: "portfolio", arguments: "{}" },
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  const adapter = new OpenAICompatibleAdapter({
    id: "ollama/qwen",
    locality: "local",
    baseUrl: "http://127.0.0.1:11434/v1/",
    model: "qwen-local",
    fetch: fakeFetch,
  });

  const request: ModelRequest = {
    system: "system",
    events: [{ kind: "user", content: "How am I doing?" }],
    tools: [
      {
        name: "portfolio",
        description: "Read portfolio",
        parameters: { type: "object", additionalProperties: false },
      },
    ],
  };

  const result = await adapter.complete(request);

  assert.equal(adapter.locality, "local");
  assert.equal(requestedUrl, "http://127.0.0.1:11434/v1/chat/completions");
  assert.equal(requestedHeaders.has("authorization"), false);
  assert.equal(requestedBody?.model, "qwen-local");
  assert.deepEqual(result.toolCalls, [
    { id: "local-call-1", name: "portfolio", input: {} },
  ]);
});

test("cloud credentials stay inside the provider adapter", async () => {
  let authorization: string | null = null;
  const fakeFetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    authorization = new Headers(init?.headers).get("authorization");
    return new Response(
      JSON.stringify({ choices: [{ message: { content: "ok" } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  const adapter = new OpenAICompatibleAdapter({
    id: "cloud/test",
    locality: "cloud",
    baseUrl: "https://models.example.test/v1",
    model: "cloud-model",
    apiKey: "test-key",
    fetch: fakeFetch,
  });

  const result = await adapter.complete({ system: "s", events: [], tools: [] });

  assert.equal(authorization, "Bearer test-key");
  assert.equal(result.content, "ok");
});

