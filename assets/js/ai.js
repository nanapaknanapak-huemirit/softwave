import { parseSectionTag, classifySectionName } from "./lyrics.js";
import { writeSongLyrics } from "./lyricist.js";

export const AI_DEFAULTS = Object.freeze({
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  apiKey: ""
});

export const AI_MODEL_SUGGESTIONS = Object.freeze([
  "gpt-4o-mini",
  "gpt-4o",
  "gpt-4.1-mini",
  "gpt-4.1",
  "llama3.1",
  "qwen2.5"
]);

const MAX_BASE_URL = 300;
const MAX_MODEL = 80;
const MAX_KEY = 200;
const MAX_SONG_CHARS = 4000;
const DEFAULT_TIMEOUT_MS = 30000;

const SECTION_LABEL = /^(intro|verse|chorus|hook|refrain|bridge|breakdown|break|drop|pre[\s-]?chorus|post[\s-]?chorus|outro|instrumental|interlude|solo|build|tag)(\s*\d+)?\s*:?$/i;
const TAGGED_LINE = /^\[([^\]]*)\]$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

function cleanText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function sanitizeBaseUrl(value) {
  let text = String(value ?? "").trim().slice(0, MAX_BASE_URL);
  if (!text) return AI_DEFAULTS.baseUrl;
  text = text.replace(/\/+$/, "");
  text = text.replace(/\/chat\/completions$/i, "").replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s/]+/i.test(text)) return AI_DEFAULTS.baseUrl;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return AI_DEFAULTS.baseUrl;
    if (!url.hostname) return AI_DEFAULTS.baseUrl;
    return `${url.origin}${url.pathname}`.replace(/\/+$/, "") || AI_DEFAULTS.baseUrl;
  } catch {
    return AI_DEFAULTS.baseUrl;
  }
}

export function normalizeAiSettings(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const baseUrl = sanitizeBaseUrl(source.baseUrl);
  const model = cleanText(source.model, MAX_MODEL) || AI_DEFAULTS.model;
  const apiKey = String(source.apiKey ?? "").trim().slice(0, MAX_KEY);
  return { baseUrl, model, apiKey };
}

function isLocalEndpoint(baseUrl) {
  try {
    return LOCAL_HOSTS.has(new URL(baseUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isDefaultProvider(baseUrl) {
  try {
    return new URL(baseUrl).hostname.toLowerCase() === "api.openai.com";
  } catch {
    return true;
  }
}

export function aiStatus(raw) {
  const config = normalizeAiSettings(raw);
  let host = "";
  try {
    host = new URL(config.baseUrl).host;
  } catch {
    host = config.baseUrl;
  }
  const needsKey = isDefaultProvider(config.baseUrl) && !config.apiKey;
  return {
    configured: !needsKey,
    needsKey,
    localEndpoint: isLocalEndpoint(config.baseUrl),
    host,
    model: config.model,
    baseUrl: config.baseUrl
  };
}

function redactSecret(text, secret) {
  let output = String(text ?? "");
  const key = String(secret ?? "");
  if (key) output = output.split(key).join("[redacted]");
  return output.replace(/\s+/g, " ").trim();
}

export function buildLyricMessages({ prompt = "", genres = [], tempo = 0 } = {}) {
  const cleanPrompt = String(prompt ?? "").trim();
  const styleList = (Array.isArray(genres) ? genres : [genres])
    .map((value) => cleanText(value, 60))
    .filter(Boolean)
    .slice(0, 4);
  const styles = styleList.length ? styleList.join(", ") : "original";
  const system = [
    "You write original song lyrics for a local music generator.",
    "Return only the finished song text, with no title, no explanation, no markdown and no code fences.",
    "Use plain section tags on their own lines between stanzas, only from this set: [Intro], [Verse], [Verse 2], [Pre-Chorus], [Chorus], [Post-Chorus], [Bridge], [Instrumental], [Outro].",
    "A tag may carry styles or a tempo after a | or : separator, for example [Chorus: Pop, Synthwave] or [Bridge | Ambient, half-time @90].",
    "Use blank lines between sections. Each chorus must repeat the same lines exactly.",
    "Write 4 short singable lines per verse or chorus, and 2 lines for pre-choruses and bridges where useful.",
    "Keep every line natural to sing, with clear stressed words and around 6 to 12 syllables.",
    "Make the whole song fit well under 1800 characters, with no stage directions, credits or parenthetical notes.",
    "Stay in the language of the user's vibe description unless it clearly asks for another language."
  ].join(" ");
  const userLines = [];
  userLines.push(`Vibe: ${cleanPrompt || "an original song"}`);
  userLines.push(`Styles: ${styles}`);
  if (Number.isFinite(Number(tempo)) && Number(tempo) > 0) {
    userLines.push(`Tempo: ${Math.round(Number(tempo))} BPM`);
  }
  userLines.push("Write the complete lyric sheet now.");
  return [
    { role: "system", content: system },
    { role: "user", content: userLines.join("\n") }
  ];
}

export function buildAiRequest(config, messages) {
  const settings = normalizeAiSettings(config);
  const headers = { "Content-Type": "application/json" };
  if (settings.apiKey) headers.Authorization = `Bearer ${settings.apiKey}`;
  return {
    url: `${settings.baseUrl}/chat/completions`,
    headers,
    body: JSON.stringify({
      model: settings.model,
      messages,
      temperature: 0.9,
      max_tokens: 900
    })
  };
}

export function extractAiMessage(payload) {
  const content = payload?.choices?.[0]?.message?.content ?? payload?.choices?.[0]?.text;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part.text === "string") return part.text;
        if (part && typeof part.content === "string") return part.content;
        return "";
      })
      .join("")
      .trim();
  }
  return "";
}

function stripMarkdown(line) {
  return String(line ?? "")
    .replace(/^\s*>\s?/, "")
    .replace(/^\s*[-*+•]\s+/, "")
    .replace(/^\*\*([^*]+)\*\*:?$/, "$1")
    .replace(/^\*([^*]+)\*$/, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function asSectionTag(line) {
  const heading = line.match(/^#{1,6}\s*(.+)$/);
  let label = heading ? heading[1].trim() : line;
  const boldOnly = label.match(/^\*\*([^*]+)\*\*:?$/);
  if (boldOnly) label = boldOnly[1].trim();
  if (!SECTION_LABEL.test(label)) return null;
  return `[${label.replace(/:$/, "").trim()}]`;
}

function validTag(inner) {
  const clean = String(inner ?? "").replace(/[*`]/g, "").trim();
  if (!clean) return null;
  const tag = parseSectionTag(clean);
  if (classifySectionName(tag.name) === "Section") return null;
  return `[${clean}]`;
}

function isChatter(line) {
  return /^(sure|certainly|of course|here('s| is)|below|i('ll| will)|okay|ok)[\s,!.:]/i.test(line) ||
    /^(song\s*)?title\s*:/i.test(line) ||
    /^\(?\s*(repeat|fade|instrumental|solo|beat|music)\b.*\)?$/i.test(line);
}

export function sanitizeLyrics(raw) {
  const source = String(raw ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  const output = [];
  let pendingBlank = false;

  for (const rawLine of source.split("\n")) {
    let line = rawLine.trim();
    if (/^```/.test(line)) continue;
    if (!line) {
      if (output.length && output[output.length - 1] !== "") pendingBlank = true;
      continue;
    }
    line = stripMarkdown(line);
    if (!line) continue;

    const heading = asSectionTag(line);
    if (heading) {
      if (pendingBlank && output.length && output[output.length - 1] !== "") output.push("");
      pendingBlank = false;
      output.push(heading);
      continue;
    }
    if (/^#{1,6}\s/.test(rawLine.trim())) continue;

    const bracket = line.match(TAGGED_LINE);
    if (bracket) {
      const tag = validTag(bracket[1]);
      if (!tag) continue;
      if (pendingBlank && output.length && output[output.length - 1] !== "") output.push("");
      pendingBlank = false;
      output.push(tag);
      continue;
    }
    if (/^\([^)]*(repeat|fade|instrumental|solo|break|whisper|spoken|ad-?lib|beat|music)[^)]*\)$/i.test(line)) {
      continue;
    }
    if (!/[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u3040-\u30FF\u4E00-\u9FFF]/.test(line)) {
      continue;
    }
    if (!output.length && isChatter(line)) continue;
    if (pendingBlank && output.length && output[output.length - 1] !== "") output.push("");
    pendingBlank = false;
    output.push(line);
  }

  while (output.length && output[0] === "") output.shift();
  while (output.length && output[output.length - 1] === "") output.pop();

  if (!output.some((line) => line && !TAGGED_LINE.test(line))) return "";

  let text = output.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length > MAX_SONG_CHARS) {
    text = text.slice(0, MAX_SONG_CHARS);
    const lastNewline = text.lastIndexOf("\n");
    if (lastNewline > MAX_SONG_CHARS - 400) text = text.slice(0, lastNewline).trim();
    text = text.replace(/\[[^\]]*$/, "").trim();
  }
  return text;
}

async function readJson(response) {
  if (typeof response?.json === "function") return response.json();
  if (typeof response?.text === "function") {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  return null;
}

function failureStatus(status, config) {
  if (status === 401 || status === 403) return "The AI service rejected the API key.";
  if (status === 429) return "The AI service is rate-limiting requests right now.";
  if (status === 404) return "The AI endpoint was not found. Check the base URL and model.";
  return `The AI service returned HTTP ${status}.`;
}

export async function generateLyrics({
  config,
  prompt = "",
  genres = [],
  tempo = 0,
  seed = "",
  presetName = "",
  fetcher = typeof fetch === "function" ? fetch.bind(globalThis) : null,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  const settings = normalizeAiSettings(config);
  const status = aiStatus(settings);
  const fallback = (reason) => ({
    text: writeSongLyrics({ prompt, genres, tempo, seed, presetName }),
    source: "local",
    error: reason,
    model: settings.model
  });
  if (!status.configured) return fallback(null);
  if (!fetcher) return fallback("No network requester is available in this browser.");

  const request = buildAiRequest(settings, buildLyricMessages({ prompt, genres, tempo }));
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), Math.max(10, Number(timeoutMs) || DEFAULT_TIMEOUT_MS)) : 0;
  try {
    const response = await fetcher(request.url, {
      method: "POST",
      headers: request.headers,
      body: request.body,
      signal: controller?.signal
    });
    let payload = null;
    try {
      payload = await readJson(response);
    } catch {
      payload = null;
    }
    if (!response?.ok) {
      const detail = redactSecret(payload?.error?.message || payload?.message || "", settings.apiKey).slice(0, 120);
      const base = failureStatus(response?.status, settings);
      return fallback(detail ? `${base} ${detail}` : base);
    }
    const text = sanitizeLyrics(extractAiMessage(payload));
    if (!text) return fallback("The AI service returned an empty lyric sheet.");
    return { text, source: "ai", error: null, model: settings.model };
  } catch (error) {
    const name = String(error?.name || "");
    if (name === "AbortError" || controller?.signal?.aborted) {
      return fallback("The AI request timed out. Check the endpoint and try again.");
    }
    return fallback("Could not reach the AI service. Check the base URL, CORS and connection.");
  } finally {
    if (timer) clearTimeout(timer);
  }
}
