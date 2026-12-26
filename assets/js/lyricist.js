import { Rng } from "./seed.js";
import { detectGenres, getPreset, resolveGenreName } from "./presets.js";

const THEMES = [
  {
    id: "neon",
    keywords: ["neon", "city", "drive", "night", "synth", "cyber", "retro", "arcade", "street", "skyline", "lights", "outrun", "citypop", "city pop"],
    genres: ["synthwave", "citypop", "vaporwave", "synthlayers"],
    places: ["the avenue", "the boulevard", "the rooftop", "the arcade", "the old cinema"],
    nouns: ["headlight", "streetlight", "skyline", "radio", "engine", "sign"],
    adjectives: ["electric", "reckless", "golden", "restless", "weightless", "young"],
    past: ["wandered", "drifted", "waited", "lingered", "raced", "stood"],
    present: ["glows", "waits", "hums", "shines", "calls", "burns"],
    images: [
      "Neon in the puddles",
      "Headlights on the glass",
      "Chrome under the streetlight",
      "Smoke above the skyline",
      "Rain on the windshield",
      "Shadows on the overpass"
    ],
    times: ["midnight", "last night", "half past ten", "after hours"],
    fullLines: [
      "Neon is bleeding down the avenue",
      "Headlights are sweeping across the glass",
      "I keep the engine running low",
      "Your shadow is dancing on the wall",
      "The skyline is humming in electric blue",
      "Midnight is calling out my name",
      "Every red light is a held breath",
      "The boulevard shimmers after the rain"
    ],
    preChorus: ["Hold it close, don't let it go", "One more step and we're almost there"],
    chorus: [
      "Take me back to the neon glow",
      "Where the city never lets us go",
      "We were wild, we were burning bright",
      "Running through the heart of the night"
    ],
    bridge: ["Maybe the sunrise is on our side", "Hold the wheel and let the night decide"]
  },
  {
    id: "stars",
    keywords: ["space", "star", "stars", "cosmic", "dream", "dreamy", "float", "floating", "clouds", "sky", "moon", "ethereal", "ambient", "cinematic", "soundtrack", "epic"],
    genres: ["ambient", "dreamy", "ethereal", "etherealpads", "cinematic", "soundtrack", "downtempo"],
    places: ["the open sky", "the silver shore", "the quiet orbit", "the valley of clouds", "the far horizon"],
    nouns: ["star", "moonbeam", "cloud", "signal", "lantern", "comet"],
    adjectives: ["weightless", "luminous", "silent", "boundless", "tender", "distant"],
    past: ["wandered", "drifted", "floated", "waited", "listened", "slipped"],
    present: ["glows", "waits", "hums", "breathes", "drifts", "shines"],
    images: [
      "Starlight on the water",
      "Silver in the air",
      "Clouds across the moon",
      "Dust of falling stars",
      "Light along the edge of sleep",
      "Comets in the distance"
    ],
    times: ["midnight", "first light", "half past ten", "after hours"],
    fullLines: [
      "Starlight is spilling across the floor",
      "I float like a feather above the town",
      "The moon keeps a secret in her hands",
      "Clouds drift like islands in the blue",
      "Every star is a quiet bell",
      "Gravity loosens its hold on me",
      "Silver and silver and endless sky",
      "I hear the universe breathing slow"
    ],
    preChorus: ["Feel the quiet start to rise", "Slow it down and let it land"],
    chorus: [
      "Let me drift where the starlight falls",
      "Weightless out past the garden wall",
      "Hold the sky in your open hands",
      "We are glowing like distant lands"
    ],
    bridge: ["Nothing here can weigh us down", "We are quiet, we are sound"]
  },
  {
    id: "rain",
    keywords: ["rain", "rainy", "coffee", "study", "lofi", "lo-fi", "library", "quiet", "window", "tea", "book", "chillhop", "homework", "sleep", "focus"],
    genres: ["lofi", "chillhop", "cinematiclofi", "sleep", "focus", "downtempo"],
    places: ["the quiet room", "the corner table", "the window seat", "the old café", "the shelter of the eaves"],
    nouns: ["window", "coffee cup", "streetlight", "book", "kettle", "radio"],
    adjectives: ["gentle", "sleepy", "silent", "softer", "golden", "tender"],
    past: ["waited", "wandered", "drifted", "stayed", "lingered", "listened"],
    present: ["glows", "waits", "hums", "breathes", "drifts", "calls"],
    images: [
      "Rain on the window",
      "Steam on the glass",
      "Soft static on the radio",
      "Amber in the lamplight",
      "Drops on the awning",
      "Fog along the street"
    ],
    times: ["midnight", "morning", "half past ten", "after hours"],
    fullLines: [
      "Rain on the window, midnight again",
      "Steam from the cup curls into the dark",
      "I left my worries by the door",
      "The radio hums a familiar tune",
      "Streetlights are pooling on the floor",
      "Your old jacket still hangs on the chair",
      "Paperbacks stacked by the bedside light",
      "The city is sleeping, the kettle sings"
    ],
    preChorus: ["Tell me we can stay right here", "Everything is turning gold"],
    chorus: [
      "Let it rain, let it fall slow",
      "We can stay where the warm lights glow",
      "Every drop is a lullaby",
      "Let the quiet carry us home"
    ],
    bridge: ["Maybe morning can wait outside", "Let the rain keep time for us"]
  },
  {
    id: "summer",
    keywords: ["summer", "sun", "sunny", "beach", "sea", "ocean", "chill", "relax", "holiday", "breeze", "warm", "tropical", "groove", "funk"],
    genres: ["chill", "pop", "viralpop", "citypop", "vacation"],
    places: ["the sandy shore", "the boardwalk", "the open road", "the rooftop pool", "the harbour wall"],
    nouns: ["seagull", "sunglass", "wave", "bicycle", "breeze", "palm tree"],
    adjectives: ["golden", "easy", "lazy", "happy", "bright", "warm"],
    past: ["wandered", "drifted", "waited", "lingered", "swam", "laughed"],
    present: ["glows", "waits", "shines", "drifts", "sings", "calls"],
    images: [
      "Salt on the breeze",
      "Sun on the water",
      "Sand in our shoes",
      "Light through the palms",
      "Waves on the rocks",
      "Ice in the glass"
    ],
    times: ["afternoon", "morning", "last night", "Sunday"],
    fullLines: [
      "Salt on the breeze and a golden sky",
      "Your laughter is bright as the afternoon",
      "Sand on our feet and nowhere to be",
      "The radio melts into the sun",
      "Ice in the glass, a song on repeat",
      "Waves keep a rhythm we know by heart",
      "Long shadows stretching across the road",
      "Summer is holding us by the hand"
    ],
    preChorus: ["Hold it close, don't let it go", "Everything is turning gold"],
    chorus: [
      "Stay with me till the sun goes down",
      "We are golden in this little town",
      "Every hour is a holiday",
      "Let the summer carry us away"
    ],
    bridge: ["Even when the season fades", "Keep the light that we made"]
  },
  {
    id: "heart",
    keywords: ["love", "heart", "together", "forever", "kiss", "promise", "sweet", "romance", "duet", "valentine"],
    genres: ["duetglow", "pop", "viralpop", "chill", "uplifting"],
    places: ["the park at dusk", "the kitchen floor", "the little café", "the meadow", "the porch light"],
    nouns: ["heartbeat", "photograph", "promise", "song", "letter", "streetlight"],
    adjectives: ["brave", "gentle", "certain", "golden", "wide-eyed", "lighter"],
    past: ["wandered", "waited", "danced", "lingered", "stayed", "laughed"],
    present: ["glows", "waits", "hums", "shines", "beats", "calls"],
    images: [
      "Your hand in the dark",
      "Two cups on the table",
      "Your laugh in the hallway",
      "Rain on the roof",
      "Your name on my lips",
      "The light in the doorway"
    ],
    times: ["midnight", "morning", "last night", "Sunday"],
    fullLines: [
      "Your name is a ripple in my chest",
      "I keep your smile in my pocket now",
      "Every heartbeat picks up the phone",
      "The night is softer next to you",
      "You trace the stars along my hand",
      "Two shadows dancing against the wall",
      "I would walk a hundred miles for this",
      "The whole room brightens when you laugh"
    ],
    preChorus: ["Tell me we can stay right here", "Hold it close, don't let it go"],
    chorus: [
      "You are the song I want to sing",
      "You are the summer in everything",
      "Hold my hand and don't let go",
      "I am yours and I want you to know"
    ],
    bridge: ["If the world keeps spinning on", "Keep my hand, keep me in your song"]
  },
  {
    id: "ember",
    keywords: ["sad", "blue", "melancholy", "melancholic", "lonely", "hollow", "loss", "goodbye", "winter", "cold", "fading", "bittersweet", "suspense", "dark"],
    genres: ["melancholic", "triphop", "suspense", "slowburn"],
    places: ["the empty street", "the quiet house", "the winter shore", "the old station", "the far end of town"],
    nouns: ["photograph", "streetlight", "letter", "window", "ember", "raincoat"],
    adjectives: ["hollow", "silver", "quiet", "distant", "tired", "colder"],
    past: ["wandered", "waited", "stood", "lingered", "drifted", "counted"],
    present: ["glows", "waits", "hums", "fades", "breathes", "calls"],
    images: [
      "Frost on the window",
      "Static on the line",
      "Dust in the lamplight",
      "Footprints in the snow",
      "Smoke from the chimney",
      "Rain on the empty street"
    ],
    times: ["midnight", "morning", "last night", "after hours"],
    fullLines: [
      "The room is quiet without your voice",
      "I fold the evening into a letter",
      "Cold coffee and a fading photograph",
      "The street still glows where we used to walk",
      "I counted the days like falling rain",
      "Your side of the bed is a winter sea",
      "The window fogs and I write your name",
      "Every ember remembers the fire"
    ],
    preChorus: ["Slow it down and let it land", "Feel the quiet start to rise"],
    chorus: [
      "Let the embers burn down slow",
      "I will carry what I used to know",
      "If the night gets heavy, hold the light",
      "We will meet again on another night"
    ],
    bridge: ["Grief is only love with nowhere to go", "I will let the morning in"]
  },
  {
    id: "spark",
    keywords: ["upbeat", "party", "dance", "happy", "bright", "celebration", "gym", "workout", "run", "running", "energy", "fire", "festival", "edm", "gaming", "game", "viral", "tiktok", "edm"],
    genres: ["uplifting", "workout", "gaming", "edmambient", "pop", "viralpop", "liveconcert"],
    places: ["the city square", "the open floor", "the stadium lights", "the rooftop party", "the finish line"],
    nouns: ["bassline", "drum", "neon sign", "heartbeat", "spotlight", "spark"],
    adjectives: ["wide awake", "electric", "unstoppable", "brighter", "alive", "loud"],
    past: ["ran", "danced", "shouted", "moved", "jumped", "burned"],
    present: ["glows", "waits", "pounds", "shines", "calls", "burns"],
    images: [
      "Strobe lights flashing",
      "Hands in the air",
      "Sweat on the stage",
      "Bass in the floorboards",
      "Lights across the crowd",
      "Confetti in the air"
    ],
    times: ["midnight", "tonight", "last night", "after hours"],
    fullLines: [
      "Hands up high, feel the bassline hit",
      "Shoes on the floor and the room is shaking",
      "Strobe lights flicker across the crowd",
      "Turn it up till the speakers glow",
      "Nobody's sitting, nobody's tired",
      "We keep moving till the break of dawn",
      "Hearts beating faster than the drum",
      "Throw your hands where the ceiling was"
    ],
    preChorus: ["Hold it close, don't let it go", "One more step and we're almost there"],
    chorus: [
      "Light it up, let the speakers blow",
      "Everybody on the floor, come on, let go",
      "Turn it up till the morning comes",
      "We are burning like a thousand suns"
    ],
    bridge: ["Catch your breath, here we go again", "One more round till the daylight ends"]
  },
  {
    id: "road",
    keywords: ["road", "travel", "journey", "home", "hometown", "wander", "highway", "train", "map", "drive", "freedom"],
    genres: ["slowburn", "epiclayers", "liveconcert", "cinematic", "soundtrack"],
    places: ["the open road", "the mountain pass", "the small-town station", "the valley road", "the long bridge"],
    nouns: ["highway sign", "mile marker", "radio", "headlight", "engine", "map"],
    adjectives: ["restless", "hopeful", "weathered", "wide awake", "steady", "free"],
    past: ["wandered", "drifted", "drove", "rolled", "walked", "stayed"],
    present: ["glows", "waits", "hums", "shines", "calls", "rolls"],
    images: [
      "Dust behind the wheels",
      "Sun across the dash",
      "White lines rolling",
      "Lights on the horizon",
      "Wind through the window",
      "Dawn over the ridge"
    ],
    times: ["morning", "midnight", "first light", "Sunday"],
    fullLines: [
      "Highway hums beneath my tires",
      "One bag packed and the window down",
      "White lines rolling like an old song",
      "Dust in the mirror and the sun ahead",
      "Every town has a story to tell",
      "I left the porch light on for luck",
      "Miles fall away like a long exhale",
      "The road keeps calling and I answer back"
    ],
    preChorus: ["One more step and we're almost there", "Everything is turning gold"],
    chorus: [
      "Roll on, road, take me home",
      "Every mile is a place I've known",
      "Windows down and the radio on",
      "I will find where I belong"
    ],
    bridge: ["If I wander past the ridge", "I will keep the map you drew"]
  }
];

const PRE_CHORUS_LINES = [
  "Hold it close, don't let it go",
  "One more step and we're almost there",
  "Feel the quiet start to rise",
  "Tell me we can stay right here",
  "Everything is turning gold",
  "Slow it down and let it land"
];

function lowerWords(value) {
  return String(value ?? "").toLowerCase();
}

function capitalizeLine(line) {
  const text = String(line ?? "").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

function detectTheme(prompt, genreIds) {
  const text = lowerWords(prompt);
  let best = THEMES[THEMES.length - 1];
  let bestScore = 0;
  for (const theme of THEMES) {
    let score = 0;
    for (const word of theme.keywords) {
      const wordText = word.toLowerCase();
      if (wordText.includes(" ") || wordText.includes("-")) {
        if (text.includes(wordText)) score += 2;
      } else if (new RegExp(`(^|[^a-z0-9])${wordText}([^a-z0-9]|$)`).test(text)) {
        score += 1;
      }
    }
    for (const genre of genreIds) {
      if (theme.genres.includes(genre)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = theme;
    }
  }
  return best;
}

export function normalizeLyricStyles({ prompt = "", genres = [], presetName = "" } = {}) {
  let ids = [];
  if (Array.isArray(genres)) {
    for (const value of genres) {
      const id = resolveGenreName(value);
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  if (!ids.length) {
    for (const entry of detectGenres(prompt)) {
      if (!ids.includes(entry.id)) ids.push(entry.id);
    }
  }
  if (!ids.length && presetName) {
    const id = resolveGenreName(presetName);
    if (id) ids.push(id);
  }
  if (!ids.length) ids.push("lofi");
  return ids.slice(0, 2).map((id) => getPreset(id).name);
}

function drawVerse(rng, theme, used, allowTemplates) {
  const candidates = theme.fullLines.filter((line) => !used.has(line));
  const shuffled = rng.shuffle(candidates);
  const lines = [];
  for (const line of shuffled) {
    if (lines.length >= 4) break;
    lines.push(line);
    used.add(line);
  }
  if (lines.length < 4 && allowTemplates) {
    const templates = [
      () => `I ${rng.pick(theme.past)} in ${rng.pick(theme.places)}`,
      () => `Every ${rng.pick(theme.nouns)} still ${rng.pick(theme.present)} for us`,
      () => `You were ${rng.pick(theme.adjectives)} in ${rng.pick(theme.places)}`,
      () => `${rng.pick(theme.images)}, ${rng.pick(theme.times)} again`
    ];
    const order = rng.shuffle([0, 1, 2, 3]);
    for (const index of order) {
      if (lines.length >= 4) break;
      const line = capitalizeLine(templates[index]());
      if (used.has(line)) continue;
      lines.push(line);
      used.add(line);
    }
  }
  while (lines.length < 4) {
    for (const line of theme.fullLines) {
      if (lines.length >= 4) break;
      if (!lines.includes(line)) lines.push(line);
    }
  }
  return lines;
}

function drawPreChorus(rng, theme, used) {
  const pool = [...theme.preChorus, ...PRE_CHORUS_LINES].filter((line) => !used.has(line));
  const picked = rng.shuffle(pool).slice(0, 2);
  for (const line of picked) used.add(line);
  if (picked.length < 2) {
    for (const line of PRE_CHORUS_LINES) {
      if (picked.length >= 2) break;
      if (!picked.includes(line)) picked.push(line);
    }
  }
  return picked;
}

function drawBridge(rng, theme, used) {
  const pool = theme.bridge.filter((line) => !used.has(line));
  const picked = rng.shuffle(pool).slice(0, 2);
  for (const line of picked) used.add(line);
  return picked.length ? picked : theme.bridge.slice(0, 2);
}

function renderSection(tag, lines) {
  const body = lines.join("\n");
  return `${tag}\n${body}`;
}

export function writeSongLyrics({ prompt = "", genres = [], presetName = "", seed = "", tempo = 0 } = {}) {
  const cleanPrompt = String(prompt ?? "").trim();
  const styleNames = normalizeLyricStyles({ prompt: cleanPrompt, genres, presetName });
  const genreIds = styleNames.map((name) => resolveGenreName(name)).filter(Boolean);
  const theme = detectTheme(cleanPrompt, genreIds);
  const seedKey = [seed, cleanPrompt.toLowerCase(), styleNames.join(","), tempo].join("|");
  const rng = new Rng(`${seedKey}:lyrics`);
  const used = new Set();
  const verseOne = drawVerse(rng, theme, used, true);
  const verseTwo = drawVerse(rng, theme, used, true);
  const preChorus = drawPreChorus(rng, theme, used);
  const bridge = drawBridge(rng, theme, used);
  const chorus = theme.chorus.slice();
  const style = styleNames.join(", ");
  const sections = [
    "[Intro]",
    renderSection(`[Verse 1 | ${style}]`, verseOne),
    renderSection("[Pre-Chorus]", preChorus),
    renderSection(`[Chorus: ${style}]`, chorus),
    renderSection(`[Verse 2 | ${style}]`, verseTwo),
    renderSection(`[Chorus: ${style}]`, chorus),
    renderSection(`[Bridge | ${style}]`, bridge),
    renderSection(`[Chorus: ${style}]`, chorus),
    renderSection("[Outro]", [chorus[chorus.length - 1]])
  ];
  return sections.join("\n\n");
}

export { THEMES as LYRICIST_THEMES };
