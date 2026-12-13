import test from "node:test";
import assert from "node:assert/strict";

import { SPEECH_LANG, lineTexts, pickSpeechVoice, speechSupported } from "../assets/js/speech.js";

test("speechSupported is false outside a browser", () => {
  assert.equal(speechSupported(), false);
});

test("lineTexts trims, drops blanks and bracket labels, and reads meta or raw text", () => {
  const meta = {
    lines: [{ text: " Hello world " }, { text: "" }, { text: "[Verse]" }, { text: "Second line" }]
  };
  assert.deepEqual(lineTexts(meta), ["Hello world", "Second line"]);
  assert.deepEqual(lineTexts("[Chorus]\nOne line\n\nTwo lines"), ["One line", "Two lines"]);
  assert.deepEqual(lineTexts(["  ", "a", "[Bridge]", "b"]), ["a", "b"]);
  assert.deepEqual(lineTexts([{ text: "kept" }, { nope: true }]), ["kept"]);
  assert.deepEqual(lineTexts(null), []);
  assert.deepEqual(lineTexts({}), []);
  assert.deepEqual(lineTexts(42), []);
});

test("pickSpeechVoice prefers an exact language, then the same base language", () => {
  const voices = [
    { name: "Deutsch", lang: "de-DE" },
    { name: "US", lang: "en-US" },
    { name: "UK", lang: "en-GB" }
  ];
  assert.equal(pickSpeechVoice(voices, "en")?.name, "US");
  assert.equal(pickSpeechVoice(voices, "en-GB")?.name, "UK");
  assert.equal(pickSpeechVoice(voices, "en-US")?.name, "US");
  assert.equal(pickSpeechVoice([{ name: "Only", lang: "fr-FR" }], "en"), null);
  assert.equal(pickSpeechVoice(voices, "de-DE")?.name, "Deutsch");
  assert.equal(pickSpeechVoice([], "en"), null);
  assert.equal(pickSpeechVoice(null, "en"), null);
});

test("spoken preview requests English rather than the browser locale", () => {
  assert.equal(SPEECH_LANG, "en");
  const voices = [
    { name: "Deutsch", lang: "de-DE" },
    { name: "English", lang: "en-US" }
  ];
  assert.equal(pickSpeechVoice(voices, SPEECH_LANG)?.name, "English");
  assert.equal(pickSpeechVoice([{ name: "Deutsch", lang: "de-DE" }], SPEECH_LANG), null);
});
