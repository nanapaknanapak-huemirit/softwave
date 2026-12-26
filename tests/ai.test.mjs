import test from "node:test";
import assert from "node:assert/strict";

import {
  AI_DEFAULTS,
  aiStatus,
  buildAiRequest,
  buildLyricMessages,
  extractAiMessage,
  generateLyrics,
  normalizeAiSettings,
  sanitizeBaseUrl,
  sanitizeLyrics
} from "../assets/js/ai.js";
import { expandToFullSong, fullSongSummary } from "../assets/js/song.js";

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return payload;
    }
  };
}

function chatResponse(content) {
  return jsonResponse({ choices: [{ message: { role: "assistant", content } }] });
}

test("normalizeAiSettings validates URLs, trims fields and caps lengths", () => {
  assert.deepEqual(normalizeAiSettings(), AI_DEFAULTS);
  assert.deepEqual(normalizeAiSettings(null), AI_DEFAULTS);
  assert.deepEqual(normalizeAiSettings({}), AI_DEFAULTS);

  const local = normalizeAiSettings({
    baseUrl: "http://localhost:11434/v1/chat/completions/",
    model: "  llama3.1  ",
    apiKey: "  secret-key  "
  });
  assert.equal(local.baseUrl, "http://localhost:11434/v1");
  assert.equal(local.model, "llama3.1");
  assert.equal(local.apiKey, "secret-key");

  assert.equal(sanitizeBaseUrl("https://api.openai.com/v1///"), "https://api.openai.com/v1");
  assert.equal(sanitizeBaseUrl("https://openrouter.ai/api/v1/chat/completions"), "https://openrouter.ai/api/v1");
  assert.equal(sanitizeBaseUrl("ftp://example.com/v1"), AI_DEFAULTS.baseUrl);
  assert.equal(sanitizeBaseUrl("not a url"), AI_DEFAULTS.baseUrl);
  assert.equal(sanitizeBaseUrl(""), AI_DEFAULTS.baseUrl);

  const capped = normalizeAiSettings({
    baseUrl: `https://example.com/${"a".repeat(600)}`,
    model: "m".repeat(300),
    apiKey: "k".repeat(400)
  });
  assert.ok(capped.baseUrl.length <= 300);
  assert.equal(capped.model.length, 80);
  assert.equal(capped.apiKey.length, 200);
  assert.equal(normalizeAiSettings({ baseUrl: "https://example.com/v1", model: "   " }).model, AI_DEFAULTS.model);
});

test("aiStatus needs a key for the default provider but not for local servers", () => {
  const unconfigured = aiStatus(AI_DEFAULTS);
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.needsKey, true);
  assert.equal(unconfigured.host, "api.openai.com");

  const withKey = aiStatus({ ...AI_DEFAULTS, apiKey: "sk-test" });
  assert.equal(withKey.configured, true);
  assert.equal(withKey.needsKey, false);

  const local = aiStatus({ baseUrl: "http://localhost:11434/v1", model: "llama3.1" });
  assert.equal(local.configured, true);
  assert.equal(local.needsKey, false);
  assert.equal(local.localEndpoint, true);
  assert.equal(local.host, "localhost:11434");

  const proxy = aiStatus({ baseUrl: "https://llm.example.org/v1", model: "custom" });
  assert.equal(proxy.configured, true);
  assert.equal(proxy.localEndpoint, false);
});

test("buildLyricMessages carries vibe, styles and tempo with strict format rules", () => {
  const messages = buildLyricMessages({
    prompt: "rainy lo-fi night",
    genres: ["Lo-fi", "Dreamy"],
    tempo: 84
  });
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /Return only the finished song text/);
  assert.match(messages[0].content, /\[Chorus\]/);
  assert.match(messages[0].content, /\[Bridge \| Ambient/);
  assert.match(messages[1].content, /Vibe: rainy lo-fi night/);
  assert.match(messages[1].content, /Styles: Lo-fi, Dreamy/);
  assert.match(messages[1].content, /Tempo: 84 BPM/);

  const empty = buildLyricMessages();
  assert.match(empty[1].content, /Vibe: an original song/);
  assert.match(empty[1].content, /Styles: original/);
  assert.doesNotMatch(empty[1].content, /Tempo:/);
});

test("buildAiRequest targets chat completions and only sends a key when set", () => {
  const messages = buildLyricMessages({ prompt: "night drive" });
  const keyed = buildAiRequest({ ...AI_DEFAULTS, apiKey: "sk-secret" }, messages);
  assert.equal(keyed.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(keyed.headers.Authorization, "Bearer sk-secret");
  assert.equal(keyed.headers["Content-Type"], "application/json");
  const body = JSON.parse(keyed.body);
  assert.equal(body.model, AI_DEFAULTS.model);
  assert.deepEqual(body.messages, messages);
  assert.equal(body.max_tokens, 900);

  const keyless = buildAiRequest({ baseUrl: "http://localhost:11434/v1/", model: "llama3.1" }, messages);
  assert.equal(keyless.url, "http://localhost:11434/v1/chat/completions");
  assert.equal(keyless.headers.Authorization, undefined);
  assert.equal(JSON.parse(keyless.body).model, "llama3.1");
});

test("extractAiMessage reads string and multi-part content", () => {
  assert.equal(extractAiMessage(null), "");
  assert.equal(extractAiMessage({ choices: [{ message: { content: "  hello  " } }] }), "hello");
  assert.equal(extractAiMessage({ choices: [{ text: "legacy" }] }), "legacy");
  assert.equal(
    extractAiMessage({
      choices: [{ message: { content: [{ type: "text", text: "one" }, " two", { content: " three" }] } }]
    }),
    "one two three"
  );
  assert.equal(extractAiMessage(null), "");
});

test("sanitizeLyrics strips markdown, chatter, unknown tags and stage directions", () => {
  const raw = [
    "Sure, here is a song:",
    "",
    "Title: Night Drive",
    "```text",
    "### Verse 1",
    "**Headlights** on the `road`",
    "second line",
    "(Repeat chorus)",
    "[Whisper]",
    "### Chorus",
    "*Chase* the neon glow",
    "```"
  ].join("\r\n");
  const clean = sanitizeLyrics(`\uFEFF${raw}`);
  assert.equal(
    clean,
    ["[Verse 1]", "Headlights on the road", "second line", "[Chorus]", "Chase the neon glow"].join("\n")
  );
});

test("sanitizeLyrics drops tag-only output and keeps repeated choruses", () => {
  assert.equal(sanitizeLyrics(""), "");
  assert.equal(sanitizeLyrics("[Intro]\n\n[Outro]"), "");
  assert.equal(sanitizeLyrics("Sure! Here you go:\n[Verse]\n(Repeat chorus)"), "");

  const song = "[Verse]\nline one\n\n[Chorus: Pop]\nhold on\nhold on\n\n[Chorus: Pop]\nhold on\nhold on";
  const clean = sanitizeLyrics(song);
  assert.equal(clean.match(/\[Chorus: Pop\]/g).length, 2);
  assert.equal(clean.match(/hold on/g).length, 4);
});

test("sanitizeLyrics caps at 4000 characters without cutting a tag in half", () => {
  const lines = [];
  for (let index = 0; index < 60; index += 1) {
    lines.push(`line ${index} ${"la ".repeat(40)}end`);
  }
  const raw = lines.join("\n");
  assert.ok(raw.length > 4000);
  const clean = sanitizeLyrics(raw);
  assert.ok(clean.length <= 4000);
  assert.doesNotMatch(clean, /\[[^\]]*$/);
  assert.ok(clean.startsWith("line 0 "));
});

test("generateLyrics writes locally and skips the network when unconfigured", async () => {
  let calls = 0;
  const result = await generateLyrics({
    config: AI_DEFAULTS,
    prompt: "rainy lo-fi study",
    genres: ["Lo-fi"],
    fetcher: async () => {
      calls += 1;
      throw new Error("should not be called");
    }
  });
  assert.equal(calls, 0);
  assert.equal(result.source, "local");
  assert.equal(result.error, null);
  assert.match(result.text, /^\[Intro\]/);
  assert.match(result.text, /\[Chorus/);
  assert.ok(expandToFullSong(result.text).length > 0);
});

test("generateLyrics posts to the configured endpoint and sanitizes the reply", async () => {
  const requests = [];
  const fetcher = async (url, init) => {
    requests.push({ url, init });
    return chatResponse(
      "```text\nHere is your song:\n\n[Verse]\nrain on the glass\n\n[Chorus: Lo-fi]\nstay a while\n```"
    );
  };
  const result = await generateLyrics({
    config: { baseUrl: "https://api.openai.com/v1/", model: "gpt-4o-mini", apiKey: "sk-test-key" },
    prompt: "rainy lofi",
    genres: ["Lo-fi"],
    tempo: 72,
    fetcher
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(requests[0].init.method, "POST");
  assert.equal(requests[0].init.headers.Authorization, "Bearer sk-test-key");
  const body = JSON.parse(requests[0].init.body);
  assert.equal(body.model, "gpt-4o-mini");
  assert.equal(body.messages.at(-1).content.includes("rainy lofi"), true);

  assert.equal(result.source, "ai");
  assert.equal(result.error, null);
  assert.equal(result.model, "gpt-4o-mini");
  assert.equal(result.text, "[Verse]\nrain on the glass\n\n[Chorus: Lo-fi]\nstay a while");
});

test("generateLyrics allows keyless local endpoints", async () => {
  let seenHeaders = null;
  const result = await generateLyrics({
    config: { baseUrl: "http://localhost:11434/v1", model: "llama3.1", apiKey: "" },
    prompt: "night drive",
    fetcher: async (_url, init) => {
      seenHeaders = init.headers;
      return chatResponse("[Verse]\nneon on the road\n\n[Chorus]\ndrive all night");
    }
  });
  assert.equal(seenHeaders.Authorization, undefined);
  assert.equal(result.source, "ai");
});

test("generateLyrics falls back locally on auth, rate-limit and network errors", async () => {
  const config = { ...AI_DEFAULTS, apiKey: "sk-very-secret" };
  const auth = await generateLyrics({
    config,
    prompt: "summer beach",
    fetcher: async () =>
      jsonResponse({ error: { message: "Incorrect API key provided: sk-very-secret" } }, 401)
  });
  assert.equal(auth.source, "local");
  assert.match(auth.error, /rejected the API key/);
  assert.equal(auth.error.includes("sk-very-secret"), false);
  assert.match(auth.text, /\[Chorus/);

  const limited = await generateLyrics({
    config,
    prompt: "summer beach",
    fetcher: async () => jsonResponse({ error: { message: "slow down" } }, 429)
  });
  assert.equal(limited.source, "local");
  assert.match(limited.error, /rate-limiting/);

  const offline = await generateLyrics({
    config,
    prompt: "summer beach",
    fetcher: async () => {
      throw new TypeError("Failed to fetch");
    }
  });
  assert.equal(offline.source, "local");
  assert.match(offline.error, /Could not reach the AI service/);
  assert.ok(fullSongSummary(offline.text).text);
});

test("generateLyrics treats empty replies and echo servers as local fallbacks", async () => {
  const config = { ...AI_DEFAULTS, apiKey: "sk-test" };
  const empty = await generateLyrics({
    config,
    prompt: "dreamy space",
    fetcher: async () => chatResponse("[Intro]\n\n[Outro]")
  });
  assert.equal(empty.source, "local");
  assert.match(empty.error, /empty lyric sheet/);

  const weird = await generateLyrics({
    config,
    prompt: "dreamy space",
    fetcher: async () => ({
      ok: true,
      status: 200,
      async json() {
        throw new SyntaxError("Unexpected token <");
      }
    })
  });
  assert.equal(weird.source, "local");
  assert.match(weird.error, /empty lyric sheet/);
});

test("generateLyrics aborts a stalled request and falls back locally", async () => {
  const fetcher = (_url, init) =>
    new Promise((_resolve, reject) => {
      const fail = () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      };
      if (init?.signal?.aborted) fail();
      else init?.signal?.addEventListener("abort", fail);
    });
  const started = Date.now();
  const result = await generateLyrics({
    config: { baseUrl: "http://localhost:11434/v1", model: "llama3.1", apiKey: "" },
    prompt: "road trip",
    fetcher,
    timeoutMs: 15
  });
  assert.equal(result.source, "local");
  assert.match(result.error, /timed out/);
  assert.ok(Date.now() - started < 2000);
});

test("generateLyrics handles a missing fetcher", async () => {
  const result = await generateLyrics({
    config: { ...AI_DEFAULTS, apiKey: "sk-test" },
    prompt: "summer",
    fetcher: null
  });
  assert.equal(result.source, "local");
  assert.match(result.error, /No network requester/);
});
