const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

export const VOWEL_KEYS = [
  "iy",
  "ih",
  "ey",
  "eh",
  "ae",
  "aa",
  "ao",
  "ow",
  "uh",
  "uw",
  "ah",
  "er",
  "schwa",
  "ay",
  "aw",
  "oy"
];

export const DIPHTHONG_GLIDE = Object.freeze({
  ey: "iy",
  ow: "uw",
  ay: "ih",
  aw: "uw",
  oy: "iy"
});

export const VOWEL_SYMBOLS = new Set(VOWEL_KEYS);

const isVowelSymbol = (symbol) => VOWEL_SYMBOLS.has(symbol);

const SINGLE_VOWEL_DEFAULT = { a: "ae", e: "eh", i: "ih", o: "aa", u: "ah", y: "iy" };

const MAGIC_E = { a: "ey", e: "iy", i: "ay", o: "ow", u: "uw", y: "ay" };

const R_COLORED = { a: "aa", e: "er", i: "er", o: "ao", u: "er", y: "er" };

const VOWEL_GROUP_TABLE = [
  ["eigh", "ey"],
  ["igh", "ay"],
  ["ough", "ao"],
  ["augh", "ao"],
  ["ooi", "oy"],
  ["aai", "ay"],
  ["oei", "oy"],
  ["eeu", "uw"],
  ["ieu", "uw"],
  ["oeu", "uw"],
  ["eau", "ow"],
  ["air", "eh"],
  ["ear", "ih"],
  ["eer", "ih"],
  ["oar", "ao"],
  ["oor", "ao"],
  ["our", "aw"],
  ["ire", "ay"],
  ["ore", "ao"],
  ["ure", "er"],
  ["ai", "ey"],
  ["ay", "ey"],
  ["ei", "ey"],
  ["ey", "ey"],
  ["ea", "iy"],
  ["ee", "iy"],
  ["ie", "iy"],
  ["oa", "ow"],
  ["oe", "ow"],
  ["oo", "uw"],
  ["ou", "aw"],
  ["ow", "ow"],
  ["oi", "oy"],
  ["oy", "oy"],
  ["au", "ao"],
  ["aw", "ao"],
  ["eu", "uw"],
  ["ew", "uw"],
  ["ui", "uw"],
  ["ue", "uw"],
  ["ij", "ay"],
  ["aa", "aa"],
  ["uu", "uw"],
  ["y", "iy"],
  ["a", "ae"],
  ["e", "eh"],
  ["i", "ih"],
  ["o", "aa"],
  ["u", "ah"]
];

const DIGRAPHS = [
  ["tch", ["ch"]],
  ["dge", ["j"]],
  ["sch", ["s", "k"]],
  ["sh", ["sh"]],
  ["ch", ["ch"]],
  ["th", ["th"]],
  ["ph", ["f"]],
  ["wh", ["w"]],
  ["ck", ["k"]],
  ["qu", ["k", "w"]],
  ["ng", ["ng"]],
  ["kn", ["n"]],
  ["wr", ["r"]],
  ["gn", ["n"]],
  ["gh", []]
];

const SINGLE_CONSONANTS = {
  b: ["b"],
  c: ["k"],
  d: ["d"],
  f: ["f"],
  g: ["g"],
  h: ["h"],
  j: ["j"],
  k: ["k"],
  l: ["l"],
  m: ["m"],
  n: ["n"],
  p: ["p"],
  q: ["k"],
  r: ["r"],
  s: ["s"],
  t: ["t"],
  v: ["v"],
  w: ["w"],
  x: ["k", "s"],
  y: ["y"],
  z: ["z"]
};

const ONSET_CLUSTERS = new Set([
  "bl",
  "br",
  "ch",
  "cl",
  "cr",
  "dr",
  "dw",
  "fl",
  "fr",
  "gl",
  "gr",
  "gw",
  "kl",
  "kn",
  "kr",
  "kw",
  "ph",
  "pl",
  "pr",
  "sch",
  "scr",
  "shr",
  "sh",
  "sk",
  "skr",
  "skw",
  "sl",
  "sm",
  "sn",
  "sp",
  "spl",
  "spr",
  "st",
  "str",
  "sw",
  "th",
  "thr",
  "tr",
  "tw",
  "wh"
]);

export const CONSONANT_PROFILES = {
  p: { kind: "plosive", center: 900, q: 0.9, gain: 0.36, duration: 0.016, voiced: false },
  b: { kind: "plosive", center: 900, q: 0.9, gain: 0.32, duration: 0.016, voiced: true },
  t: { kind: "plosive", center: 3400, q: 0.9, gain: 0.34, duration: 0.015, voiced: false },
  d: { kind: "plosive", center: 2700, q: 0.9, gain: 0.3, duration: 0.015, voiced: true },
  k: { kind: "plosive", center: 1900, q: 0.8, gain: 0.32, duration: 0.017, voiced: false },
  g: { kind: "plosive", center: 1900, q: 0.8, gain: 0.28, duration: 0.017, voiced: true },
  f: { kind: "fricative", center: 5000, q: 0.7, gain: 0.22, duration: 0.075, voiced: false },
  v: { kind: "fricative", center: 4500, q: 0.7, gain: 0.2, duration: 0.075, voiced: true },
  s: { kind: "fricative", center: 6800, q: 0.9, gain: 0.2, duration: 0.085, voiced: false },
  z: { kind: "fricative", center: 6000, q: 0.9, gain: 0.18, duration: 0.085, voiced: true },
  sh: { kind: "fricative", center: 3000, q: 0.8, gain: 0.22, duration: 0.085, voiced: false },
  zh: { kind: "fricative", center: 2800, q: 0.8, gain: 0.2, duration: 0.085, voiced: true },
  th: { kind: "fricative", center: 5200, q: 0.6, gain: 0.16, duration: 0.065, voiced: false },
  dh: { kind: "fricative", center: 4600, q: 0.6, gain: 0.14, duration: 0.065, voiced: true },
  h: { kind: "fricative", center: 1400, q: 0.5, gain: 0.14, duration: 0.06, voiced: false },
  x: { kind: "fricative", center: 2000, q: 0.8, gain: 0.17, duration: 0.06, voiced: false },
  ch: { kind: "affricate", center: 3500, q: 0.8, gain: 0.24, duration: 0.08, voiced: false },
  j: { kind: "affricate", center: 3000, q: 0.8, gain: 0.22, duration: 0.08, voiced: true },
  m: { kind: "nasal", center: 250, q: 1.6, gain: 0.2, duration: 0.06, voiced: true },
  n: { kind: "nasal", center: 300, q: 1.4, gain: 0.18, duration: 0.055, voiced: true },
  ng: { kind: "nasal", center: 270, q: 1.4, gain: 0.17, duration: 0.055, voiced: true },
  l: { kind: "liquid", center: 900, q: 1.2, gain: 0.16, duration: 0.055, voiced: true },
  r: { kind: "liquid", center: 1200, q: 1.1, gain: 0.16, duration: 0.055, voiced: true },
  w: { kind: "glide", center: 700, q: 1, gain: 0.14, duration: 0.05, voiced: true },
  y: { kind: "glide", center: 1900, q: 1, gain: 0.14, duration: 0.05, voiced: true }
};

export const CONSONANT_KEYS = Object.keys(CONSONANT_PROFILES);

const LEXICON = {
  the: "dh schwa",
  a: "schwa",
  an: "ae n",
  and: "ae n d",
  to: "t uw",
  of: "ah v",
  in: "ih n",
  it: "ih t",
  is: "ih z",
  you: "y uw",
  that: "dh ae t",
  he: "h iy",
  was: "w ah z",
  for: "f ao r",
  on: "aa n",
  are: "aa r",
  as: "ae z",
  with: "w ih dh",
  his: "h ih z",
  they: "dh ey",
  i: "ay",
  at: "ae t",
  be: "b iy",
  this: "dh ih s",
  have: "h ae v",
  from: "f r ah m",
  or: "ao r",
  one: "w ah n",
  had: "h ae d",
  by: "b ay",
  word: "w er d",
  but: "b ah t",
  not: "n aa t",
  what: "w ah t",
  all: "ao l",
  were: "w er",
  we: "w iy",
  when: "w eh n",
  your: "y ao r",
  can: "k ae n",
  said: "s eh d",
  there: "dh eh r",
  use: "y uw z",
  each: "iy ch",
  which: "w ih ch",
  she: "sh iy",
  do: "d uw",
  how: "h aw",
  their: "dh eh r",
  if: "ih f",
  will: "w ih l",
  up: "ah p",
  other: "ah dh er",
  about: "schwa b aw t",
  out: "aw t",
  many: "m eh n iy",
  then: "dh eh n",
  them: "dh eh m",
  these: "dh iy z",
  so: "s ow",
  some: "s ah m",
  her: "h er",
  would: "w uh d",
  make: "m ey k",
  like: "l ay k",
  him: "h ih m",
  into: "ih n t uw",
  time: "t ay m",
  has: "h ae z",
  look: "l uh k",
  two: "t uw",
  more: "m ao r",
  write: "r ay t",
  go: "g ow",
  see: "s iy",
  number: "n ah m b er",
  no: "n ow",
  way: "w ey",
  could: "k uh d",
  people: "p iy p schwa l",
  my: "m ay",
  than: "dh ae n",
  first: "f er s t",
  water: "w ao t er",
  been: "b ih n",
  call: "k ao l",
  who: "h uw",
  oil: "oy l",
  its: "ih t s",
  now: "n aw",
  find: "f ay n d",
  long: "l ao ng",
  down: "d aw n",
  day: "d ey",
  did: "d ih d",
  get: "g eh t",
  come: "k ah m",
  made: "m ey d",
  may: "m ey",
  part: "p aa r t",
  over: "ow v er",
  new: "n uw",
  sound: "s aw n d",
  take: "t ey k",
  only: "ow n l iy",
  little: "l ih t schwa l",
  work: "w er k",
  know: "n ow",
  place: "p l ey s",
  year: "y ih r",
  live: "l ih v",
  me: "m iy",
  back: "b ae k",
  give: "g ih v",
  most: "m ow s t",
  very: "v eh r iy",
  after: "ae f t er",
  thing: "th ih ng",
  our: "aw er",
  just: "j ah s t",
  name: "n ey m",
  good: "g uh d",
  man: "m ae n",
  think: "th ih ng k",
  say: "s ey",
  great: "g r ey t",
  where: "w eh r",
  help: "h eh l p",
  through: "th r uw",
  much: "m ah ch",
  before: "b ih f ao r",
  line: "l ay n",
  right: "r ay t",
  too: "t uw",
  mean: "m iy n",
  old: "ow l d",
  any: "eh n iy",
  same: "s ey m",
  tell: "t eh l",
  boy: "b oy",
  follow: "f aa l ow",
  came: "k ey m",
  want: "w aa n t",
  show: "sh ow",
  also: "ao l s ow",
  around: "schwa r aw n d",
  form: "f ao r m",
  three: "th r iy",
  small: "s m ao l",
  set: "s eh t",
  put: "p uh t",
  end: "eh n d",
  does: "d ah z",
  another: "schwa n ah dh er",
  well: "w eh l",
  large: "l aa r j",
  must: "m ah s t",
  big: "b ih g",
  even: "iy v schwa n",
  such: "s ah ch",
  because: "b ih k ah z",
  turn: "t er n",
  here: "h ih r",
  why: "w ay",
  ask: "ae s k",
  went: "w eh n t",
  men: "m eh n",
  read: "r iy d",
  need: "n iy d",
  land: "l ae n d",
  different: "d ih f r schwa n t",
  home: "h ow m",
  us: "ah s",
  move: "m uw v",
  try: "t r ay",
  kind: "k ay n d",
  hand: "h ae n d",
  picture: "p ih k ch er",
  again: "schwa g eh n",
  change: "ch ey n j",
  off: "ao f",
  play: "p l ey",
  spell: "s p eh l",
  air: "eh r",
  away: "schwa w ey",
  house: "h aw s",
  point: "p oy n t",
  page: "p ey j",
  letter: "l eh t er",
  mother: "m ah dh er",
  answer: "ae n s er",
  found: "f aw n d",
  study: "s t ah d iy",
  still: "s t ih l",
  learn: "l er n",
  should: "sh uh d",
  world: "w er l d",
  high: "h ay",
  every: "eh v r iy",
  near: "n ih r",
  add: "ae d",
  food: "f uw d",
  between: "b ih t w iy n",
  own: "ow n",
  below: "b ih l ow",
  country: "k ah n t r iy",
  plant: "p l ae n t",
  last: "l ae s t",
  school: "s k uw l",
  father: "f aa dh er",
  keep: "k iy p",
  tree: "t r iy",
  never: "n eh v er",
  start: "s t aa r t",
  city: "s ih t iy",
  earth: "er th",
  eye: "ay",
  eyes: "ay z",
  light: "l ay t",
  thought: "th ao t",
  head: "h eh d",
  under: "ah n d er",
  story: "s t ao r iy",
  saw: "s ao",
  left: "l eh f t",
  few: "f y uw",
  while: "w ay l",
  along: "schwa l ao ng",
  might: "m ay t",
  close: "k l ow z",
  something: "s ah m th ih ng",
  seem: "s iy m",
  next: "n eh k s t",
  hard: "h aa r d",
  open: "ow p schwa n",
  example: "ih g z ae m p schwa l",
  begin: "b ih g ih n",
  life: "l ay f",
  always: "ao l w ey z",
  those: "dh ow z",
  both: "b ow th",
  paper: "p ey p er",
  together: "t schwa g eh dh er",
  got: "g aa t",
  group: "g r uw p",
  often: "ao f schwa n",
  run: "r ah n",
  important: "ih m p ao r t schwa n t",
  until: "ah n t ih l",
  children: "ch ih l d r schwa n",
  side: "s ay d",
  feet: "f iy t",
  car: "k aa r",
  mile: "m ay l",
  night: "n ay t",
  walk: "w ao k",
  white: "w ay t",
  sea: "s iy",
  began: "b ih g ae n",
  grow: "g r ow",
  took: "t uh k",
  river: "r ih v er",
  four: "f ao r",
  carry: "k ae r iy",
  state: "s t ey t",
  once: "w ah n s",
  book: "b uh k",
  hear: "h ih r",
  stop: "s t aa p",
  without: "w ih dh aw t",
  second: "s eh k schwa n d",
  later: "l ey t er",
  miss: "m ih s",
  idea: "ay d iy schwa",
  enough: "ih n ah f",
  eat: "iy t",
  face: "f ey s",
  watch: "w aa ch",
  far: "f aa r",
  really: "r ih l iy",
  almost: "ao l m ow s t",
  let: "l eh t",
  above: "schwa b ah v",
  girl: "g er l",
  sometimes: "s ah m t ay m z",
  mountain: "m aw n t schwa n",
  cut: "k ah t",
  young: "y ah ng",
  talk: "t ao k",
  soon: "s uw n",
  list: "l ih s t",
  song: "s ao ng",
  being: "b iy ih ng",
  leave: "l iy v",
  family: "f ae m schwa l iy",
  love: "l ah v",
  heart: "h aa r t",
  dream: "d r iy m",
  baby: "b ey b iy",
  fire: "f ay er",
  dance: "d ae n s",
  sing: "s ih ng",
  sky: "s k ay",
  blue: "b l uw",
  rain: "r ey n",
  gold: "g ow l d",
  cold: "k ow l d",
  warm: "w ao r m",
  sweet: "s w iy t",
  smile: "s m ay l",
  cry: "k r ay",
  tears: "t ih r z",
  hold: "h ow l d",
  touch: "t ah ch",
  feel: "f iy l",
  breathe: "b r iy dh",
  alive: "schwa l ay v",
  ancient: "ey n sh schwa n t",
  echo: "eh k ow",
  forever: "f ao r eh v er",
  forevermore: "f ao r eh v er m ao r",
  golden: "g ow l d schwa n",
  secret: "s iy k r schwa t",
  tale: "t ey l",
  untold: "ah n t ow l d",
  remember: "r ih m eh m b er",
  alone: "schwa l ow n",
  wild: "w ay l d",
  free: "f r iy",
  true: "t r uw",
  soul: "s ow l",
  mind: "m ay n d",
  body: "b aa d iy",
  hands: "h ae n d z",
  voice: "v oy s",
  road: "r ow d",
  door: "d ao r",
  window: "w ih n d ow",
  shadow: "sh ae d ow",
  dark: "d aa r k",
  sun: "s ah n",
  moon: "m uw n",
  star: "s t aa r",
  stars: "s t aa r z",
  ocean: "ow sh schwa n",
  street: "s t r iy t",
  summer: "s ah m er",
  winter: "w ih n t er",
  morning: "m ao r n ih ng",
  evening: "iy v n ih ng",
  today: "t schwa d ey",
  tomorrow: "t schwa m aa r ow",
  yesterday: "y eh s t er d ey",
  music: "m y uw z ih k",
  melody: "m eh l schwa d iy",
  rhythm: "r ih dh schwa m",
  singing: "s ih ng ih ng",
  heartbeat: "h aa r t b iy t",
  sunshine: "s ah n sh ay n",
  moonlight: "m uw n l ay t",
  butterfly: "b ah t er f l ay",
  beautiful: "b y uw t ih f schwa l",
  wonderful: "w ah n d er f schwa l",
  everything: "eh v r iy th ih ng",
  anything: "eh n iy th ih ng",
  nothing: "n ah th ih ng",
  someone: "s ah m w ah n",
  somebody: "s ah m b aa d iy",
  maybe: "m ey b iy",
  okay: "ow k ey",
  hello: "h eh l l ow",
  goodbye: "g uh d b ay",
  yeah: "y ae",
  oh: "ow",
  ah: "aa",
  hey: "h ey",
  hmm: "h m",
  done: "d ah n",
  gone: "g ao n",
  none: "n ah n",
  love: "l ah v",
  above: "schwa b ah v",
  move: "m uw v",
  prove: "p r uw v",
  shoe: "sh uw",
  toe: "t ow",
  through: "th r uw",
  though: "dh ow",
  although: "ao l dh ow",
  enough: "ih n ah f",
  rough: "r ah f",
  tough: "t ah f",
  laugh: "l ae f",
  cough: "k ao f",
  night: "n ay t",
  light: "l ay t",
  fight: "f ay t",
  bright: "b r ay t",
  right: "r ay t",
  sight: "s ay t",
  tight: "t ay t",
  tonight: "t schwa n ay t",
  nation: "n ey sh schwa n",
  station: "s t ey sh schwa n",
  action: "ae k sh schwa n",
  motion: "m ow sh schwa n",
  emotion: "ih m ow sh schwa n",
  devotion: "d ih v ow sh schwa n",
  direction: "d er eh k sh schwa n",
  connection: "k schwa n eh k sh schwa n",
  education: "eh j uw k ey sh schwa n",
  information: "ih n f er m ey sh schwa n",
  situation: "s ih ch uw ey sh schwa n",
  conversation: "k aa n v er s ey sh schwa n",
  celebration: "s eh l schwa b r ey sh schwa n",
  imagination: "ih m ae j ih n ey sh schwa n",
  inspiration: "ih n s p er ey sh schwa n",
  attention: "schwa t eh n sh schwa n",
  affection: "schwa f eh k sh schwa n",
  decision: "d ih s ih zh schwa n",
  television: "t eh l schwa v ih zh schwa n",
  vision: "v ih zh schwa n",
  measure: "m eh zh er",
  pleasure: "p l eh zh er",
  treasure: "t r eh zh er",
  breath: "b r eh th",
  death: "d eh th",
  health: "h eh l th",
  sweat: "s w eh t",
  threat: "th r eh t",
  weather: "w eh dh er",
  feather: "f eh dh er",
  leather: "l eh dh er",
  ready: "r eh d iy",
  bread: "b r eh d",
  dead: "d eh d",
  heavy: "h eh v iy",
  friend: "f r eh n d",
  said: "s eh d",
  says: "s eh z",
  again: "schwa g eh n",
  against: "schwa g eh n s t",
  any: "eh n iy",
  many: "m eh n iy",
  woman: "w uh m schwa n",
  women: "w ih m ih n",
  busy: "b ih z iy",
  build: "b ih l d",
  built: "b ih l t",
  guilt: "g ih l t",
  fruit: "f r uw t",
  juice: "j uw s",
  suit: "s uw t",
  four: "f ao r",
  your: "y ao r",
  pour: "p ao r",
  course: "k ao r s",
  court: "k ao r t",
  source: "s ao r s",
  floor: "f l ao r",
  door: "d ao r",
  poor: "p ao r",
  tour: "t ao r",
  hour: "aw er",
  our: "aw er",
  flower: "f l aw er",
  power: "p aw er",
  tower: "t aw er",
  shower: "sh aw er",
  bowl: "b ow l",
  snow: "s n ow",
  slow: "s l ow",
  grow: "g r ow",
  flow: "f l ow",
  blow: "b l ow",
  glow: "g l ow",
  throw: "th r ow",
  know: "n ow",
  low: "l ow",
  row: "r ow",
  yellow: "y eh l ow",
  below: "b ih l ow",
  pillow: "p ih l ow",
  follow: "f aa l ow",
  borrow: "b aa r ow",
  tomorrow: "t schwa m aa r ow",
  window: "w ih n d ow",
  shown: "sh ow n",
  grown: "g r ow n",
  known: "n ow n",
  blown: "b l ow n",
  flown: "f l ow n",
  thrown: "th r ow n",
  cow: "k aw",
  how: "h aw",
  now: "n aw",
  wow: "w aw",
  bow: "b aw",
  allow: "schwa l aw",
  brown: "b r aw n",
  down: "d aw n",
  town: "t aw n",
  clown: "k l aw n",
  crown: "k r aw n",
  drown: "d r aw n",
  frown: "f r aw n",
  gown: "g aw n",
  owl: "aw l",
  towel: "t aw schwa l",
  vowel: "v aw schwa l",
  book: "b uh k",
  cook: "k uh k",
  look: "l uh k",
  took: "t uh k",
  good: "g uh d",
  wood: "w uh d",
  stood: "s t uh d",
  foot: "f uh t",
  wool: "w uh l",
  could: "k uh d",
  should: "sh uh d",
  would: "w uh d"
};

Object.assign(LEXICON, {
  hidden: "h ih d schwa n",
  kiss: "k ih s",
  miss: "m ih s",
  wish: "w ih sh",
  push: "p uh sh",
  rose: "r ow z",
  bless: "b l eh s",
  cross: "k r ao s",
  guess: "g eh s",
  pass: "p ae s",
  class: "k l ae s",
  glass: "g l ae s",
  dress: "d r eh s",
  press: "p r eh s",
  stress: "s t r eh s",
  box: "b aa k s",
  fix: "f ih k s",
  mix: "m ih k s",
  six: "s ih k s",
  "don't": "d ow n t",
  "can't": "k ae n t",
  "won't": "w ow n t",
  "i'm": "ay m",
  "i'll": "ay l",
  "i've": "ay v",
  "i'd": "ay d",
  "you're": "y ao r",
  "you'll": "y uw l",
  "you've": "y uw v",
  "we're": "w ih r",
  "we'll": "w iy l",
  "we've": "w iy v",
  "they're": "dh eh r",
  "they'll": "dh ey l",
  "they've": "dh ey v",
  "it's": "ih t s",
  "that's": "dh ae t s",
  "what's": "w ah t s",
  "there's": "dh eh r z",
  "here's": "h ih r z",
  "he's": "h iy z",
  "she's": "sh iy z",
  "let's": "l eh t s",
  "didn't": "d ih d schwa n t",
  "doesn't": "d ah z schwa n t",
  "isn't": "ih z schwa n t",
  "aren't": "aa r schwa n t",
  "wasn't": "w ah z schwa n t",
  "weren't": "w er schwa n t",
  "haven't": "h ae v schwa n t",
  "hasn't": "h ae z schwa n t",
  "hadn't": "h ae d schwa n t",
  "couldn't": "k uh d schwa n t",
  "wouldn't": "w uh d schwa n t",
  "shouldn't": "sh uh d schwa n t",
  believe: "b ih l iy v",
  believing: "b ih l iy v ih ng",
  compare: "k schwa m p eh r",
  compares: "k schwa m p eh r z",
  simple: "s ih m p schwa l",
  rhythm: "r ih dh m"
});

Object.assign(LEXICON, {
  break: "b r ey k",
  breaks: "b r ey k s",
  breaking: "b r ey k ih ng",
  steak: "s t ey k",
  steaks: "s t ey k s",
  heard: "h er d",
  island: "ay l schwa n d",
  islands: "ay l schwa n d z",
  listen: "l ih s schwa n",
  listening: "l ih s schwa n ih ng",
  listened: "l ih s schwa n d",
  castle: "k ae s schwa l",
  castles: "k ae s schwa l z",
  whistle: "w ih s schwa l",
  whistling: "w ih s l ih ng",
  fasten: "f ae s schwa n",
  sword: "s ao r d",
  swords: "s ao r d z",
  answer: "ae n s er",
  answers: "ae n s er z",
  thorough: "th ah r ow",
  through: "th r uw",
  special: "s p eh sh schwa l",
  social: "s ow sh schwa l",
  precious: "p r eh sh schwa s",
  delicious: "d ih l ih sh schwa s",
  musician: "m y uw z ih sh schwa n",
  musicians: "m y uw z ih sh schwa n z",
  electrician: "ih l eh k t r ih sh schwa n",
  nature: "n ey ch er",
  natural: "n ae ch er schwa l",
  future: "f y uw ch er",
  futures: "f y uw ch er z",
  culture: "k ah l ch er",
  cultures: "k ah l ch er z",
  creature: "k r iy ch er",
  creatures: "k r iy ch er z",
  feature: "f iy ch er",
  features: "f iy ch er z",
  adventure: "ae d v eh n ch er",
  adventures: "ae d v eh n ch er z",
  famous: "f ey m schwa s",
  dangerous: "d ey n j er schwa s",
  nervous: "n er v schwa s",
  jealous: "j eh l schwa s",
  serious: "s ih r iy schwa s",
  various: "v eh r iy schwa s",
  obvious: "aa b v iy schwa s",
  curious: "k y uh r iy schwa s",
  previous: "p r iy v iy schwa s",
  gorgeous: "g ao r j schwa s",
  enormous: "ih n ao r m schwa s",
  generous: "j eh n er schwa s",
  ridiculous: "r ih d ih k y uh l schwa s",
  mysterious: "m ih s t ih r iy schwa s",
  glorious: "g l ao r iy schwa s",
  victorious: "v ih k t ao r iy schwa s",
  conscious: "k aa n sh schwa s",
  anxious: "ae ng k sh schwa s",
  decision: "d ih s ih zh schwa n",
  vision: "v ih zh schwa n",
  television: "t eh l ih v ih zh schwa n",
  occasion: "schwa k ey zh schwa n",
  explosion: "ih k s p l ow zh schwa n",
  conclusion: "k schwa n k l uw zh schwa n",
  revision: "r ih v ih zh schwa n",
  division: "d ih v ih zh schwa n",
  version: "v er zh schwa n",
  tension: "t eh n sh schwa n",
  mission: "m ih sh schwa n",
  passion: "p ae sh schwa n",
  fashion: "f ae sh schwa n",
  kwestion: "k w eh s ch schwa n",
  action: "ae k sh schwa n",
  fiction: "f ih k sh schwa n",
  direction: "d er eh k sh schwa n",
  emotion: "ih m ow sh schwa n",
  creation: "k r iy ey sh schwa n",
  relation: "r ih l ey sh schwa n",
  information: "ih n f er m ey sh schwa n",
  revolution: "r eh v schwa l uw sh schwa n",
  attention: "schwa t eh n sh schwa n",
  imagination: "ih m ae j ih n ey sh schwa n"
});

Object.assign(LEXICON, {
  night: "n ay t",
  nights: "n ay t s",
  light: "l ay t",
  lights: "l ay t s",
  right: "r ay t",
  rights: "r ay t s",
  might: "m ay t",
  sight: "s ay t",
  fight: "f ay t",
  fights: "f ay t s",
  tight: "t ay t",
  bright: "b r ay t",
  flight: "f l ay t",
  tonight: "t schwa n ay t",
  midnight: "m ih d n ay t",
  daylight: "d ey l ay t",
  sunlight: "s ah n l ay t",
  alright: "ao l r ay t",
  whom: "h uw m",
  whose: "h uw z",
  money: "m ah n iy",
  honey: "h ah n iy",
  son: "s ah n",
  sons: "s ah n z",
  won: "w ah n",
  once: "w ah n s"
});

function cleanWord(word) {
  return String(word ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z'-]/g, "");
}

export function stripAccents(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function vowelKeyForGroup(group) {
  const text = String(group ?? "").toLowerCase();
  if (!text) return "schwa";
  for (const [pattern, vowel] of VOWEL_GROUP_TABLE) {
    if (text.startsWith(pattern)) return vowel;
  }
  return "schwa";
}

export function splitVowelGroups(word) {
  const clean = stripAccents(word)
    .replace(/[^a-z-]/g, "")
    .replace(/ij/g, "ei");
  const groups = [];
  for (const part of clean.split("-")) {
    const matches = part.match(/[aeiouy]+/g);
    if (matches) groups.push(...matches);
  }
  return groups;
}

function pushUnique(keys, key) {
  if (!key) return;
  if (keys[keys.length - 1] === key) return;
  keys.push(key);
}

export function consonantKeysFor(segment) {
  const text = stripAccents(segment).replace(/[^a-z]/g, "");
  const keys = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    const digraph = DIGRAPHS.find(([pattern]) => rest.startsWith(pattern));
    if (digraph) {
      for (const key of digraph[1]) pushUnique(keys, key);
      index += digraph[0].length;
      continue;
    }
    const letter = text[index];
    if (letter === "c") {
      const next = text[index + 1] || "";
      const soft = /[eiy]/.test(next);
      pushUnique(keys, soft ? "s" : "k");
      index += 1;
      continue;
    }
    if (letter === "g") {
      const next = text[index + 1] || "";
      pushUnique(keys, /[eiy]/.test(next) ? "j" : "g");
      index += 1;
      continue;
    }
    for (const key of SINGLE_CONSONANTS[letter] || []) pushUnique(keys, key);
    index += 1;
  }
  return keys;
}

function isValidOnset(text) {
  if (!text) return false;
  if (text.length === 1) return Boolean(SINGLE_CONSONANTS[text]);
  return ONSET_CLUSTERS.has(text);
}

function onsetSuffixLength(gap) {
  if (!gap) return 0;
  for (const size of [3, 2, 1]) {
    if (gap.length >= size && isValidOnset(gap.slice(-size))) return size;
  }
  return 0;
}

function computeNuclei(text) {
  let matches = Array.from(text.matchAll(/[aeiouy]+/g));
  if (
    matches.length &&
    matches[0].index === 0 &&
    matches[0][0] === "y" &&
    text.length > 1 &&
    /[aeiouy]/.test(text[1])
  ) {
    matches = matches.slice(1);
  }
  let magicE = false;
  if (!matches.length) return { matches, magicE };
  const last = matches[matches.length - 1];
  let silentFinalE = false;
  if (
    matches.length > 1 &&
    last[0] === "e" &&
    last.index === text.length - 1 &&
    text.length > 1 &&
    !/[aeiouy]/.test(text[text.length - 2]) &&
    !/[^aeiouy]le$/.test(text)
  ) {
    const previous = matches[matches.length - 2];
    const cluster = text.slice(previous.index + previous[0].length, text.length - 1);
    silentFinalE =
      cluster.length === 1 ||
      /^(th|sh|ch|ph|gh|ck|ng)$/.test(cluster) ||
      /[cg]$/.test(cluster);
  }
  const silentEd =
    text.length > 3 &&
    /ed$/.test(text) &&
    !/[td]ed$/.test(text) &&
    matches.length > 1 &&
    last[0] === "e" &&
    last.index === text.length - 2;
  if (silentEd) {
    matches = matches.slice(0, -1);
  } else if (silentFinalE) {
    matches = matches.slice(0, -1);
    magicE = true;
  }
  return { matches, magicE };
}

function vowelForNucleus(text, match, magicE, isLast, syllableCount) {
  const group = match[0];
  const after = text.slice(match.index + group.length);
  if (group.length === 1) {
    if (magicE && isLast) return MAGIC_E[group] || SINGLE_VOWEL_DEFAULT[group] || "schwa";
    if (/^r/.test(after)) return R_COLORED[group] || SINGLE_VOWEL_DEFAULT[group] || "schwa";
    if (group === "y") return syllableCount === 1 ? "ay" : "iy";
  }
  for (const [pattern, vowel] of VOWEL_GROUP_TABLE) {
    if (group.startsWith(pattern)) return vowel;
  }
  return SINGLE_VOWEL_DEFAULT[group[0]] || "schwa";
}

function phonemizeRulePart(text) {
  const clean = text.replace(/-/g, "");
  if (!clean) return [];
  const { matches, magicE } = computeNuclei(clean);
  if (!matches.length) {
    return [{ token: "", vowel: "schwa", glide: null, onset: consonantKeysFor(clean), coda: [] }];
  }
  const starts = new Array(matches.length);
  starts[0] = 0;
  for (let index = 1; index < matches.length; index += 1) {
    const previousEnd = matches[index - 1].index + matches[index - 1][0].length;
    const gap = clean.slice(previousEnd, matches[index].index);
    starts[index] = matches[index].index - onsetSuffixLength(gap);
  }
  return matches.map((match, index) => {
    const vowel = vowelForNucleus(clean, match, magicE, index === matches.length - 1, matches.length);
    const onsetText = clean.slice(starts[index], match.index);
    const codaEnd = index + 1 < matches.length ? starts[index + 1] : clean.length;
    let codaText = clean.slice(match.index + match[0].length, codaEnd);
    if (vowel === "er" && codaText.startsWith("r")) codaText = codaText.slice(1);
    return {
      token: vowel,
      vowel,
      glide: DIPHTHONG_GLIDE[vowel] || null,
      onset: consonantKeysFor(onsetText),
      coda: consonantKeysFor(codaText)
    };
  });
}

function parsePhonemeString(spec) {
  const tokens = String(spec ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const syllables = [];
  let current = { onset: [], vowel: null, glide: null, coda: [] };
  for (const token of tokens) {
    if (isVowelSymbol(token)) {
      if (current.vowel) {
        const moved = current.coda.splice(-1);
        syllables.push(current);
        current = { onset: moved, vowel: null, glide: null, coda: [] };
      }
      current.vowel = token;
      current.glide = DIPHTHONG_GLIDE[token] || null;
    } else if (current.vowel) {
      current.coda.push(token);
    } else {
      current.onset.push(token);
    }
  }
  if (current.vowel || current.onset.length || current.coda.length) syllables.push(current);
  return syllables
    .filter((entry) => entry.vowel)
    .map((entry) => ({
      token: entry.vowel,
      vowel: entry.vowel,
      glide: entry.glide,
      onset: entry.onset.slice(),
      coda: entry.coda.slice()
    }));
}

function lastPhoneme(entry) {
  return entry.coda[entry.coda.length - 1] || entry.vowel || "";
}

function voicedSibilant(phoneme) {
  return ["s", "z", "sh", "zh", "ch", "j"].includes(phoneme);
}

function pluralConsonant(phoneme) {
  return /^(p|t|k|f|th)$/.test(phoneme) ? "s" : "z";
}

function phonemizeWithSuffix(clean) {
  const suffixes = [
    ["ing", 3],
    ["ed", 2],
    ["ly", 2],
    ["es", 2],
    ["s", 1]
  ];
  for (const [suffix, minStem] of suffixes) {
    if (!clean.endsWith(suffix) || clean.length < suffix.length + minStem) continue;
    if (suffix === "s" && /ss$/.test(clean)) continue;
    const stem = clean.slice(0, -suffix.length);
    const candidates = [stem, `${stem}e`, stem.replace(/(.)\1$/, "$1")];
    if (stem.endsWith("i")) candidates.push(`${stem.slice(0, -1)}y`);
    let parsed = null;
    for (const candidate of candidates) {
      const spec = LEXICON[candidate];
      if (!spec) continue;
      const attempt = parsePhonemeString(spec);
      if (attempt.length) {
        parsed = attempt;
        break;
      }
    }
    if (!parsed) continue;
    const result = parsed.map((entry) => ({
      ...entry,
      onset: entry.onset.slice(),
      coda: entry.coda.slice()
    }));
    const last = result[result.length - 1];
    if (suffix === "ing") {
      result.push({ token: "ih", vowel: "ih", glide: null, onset: [], coda: ["ng"] });
    } else if (suffix === "ly") {
      result.push({ token: "iy", vowel: "iy", glide: null, onset: ["l"], coda: [] });
    } else if (suffix === "ed") {
      const finalCoda = lastPhoneme(last);
      if (finalCoda === "t" || finalCoda === "d") {
        result.push({ token: "ih", vowel: "ih", glide: null, onset: [], coda: [finalCoda] });
      } else {
        last.coda.push(/^(p|t|k|f|s|th)$/.test(finalCoda) ? "t" : "d");
      }
    } else {
      const finalPhoneme = lastPhoneme(last);
      if (suffix === "es" && voicedSibilant(finalPhoneme)) {
        result.push({ token: "ih", vowel: "ih", glide: null, onset: [], coda: ["z"] });
      } else {
        last.coda.push(pluralConsonant(finalPhoneme));
      }
    }
    return result;
  }
  return null;
}

const SUFFIX_OVERRIDES = [
  ["cious", { onset: ["sh"], vowel: "schwa", coda: ["s"] }],
  ["tious", { onset: ["sh"], vowel: "schwa", coda: ["s"] }],
  ["cial", { onset: ["sh"], vowel: "schwa", coda: ["l"] }],
  ["tial", { onset: ["sh"], vowel: "schwa", coda: ["l"] }],
  ["cian", { onset: ["sh"], vowel: "schwa", coda: ["n"] }],
  ["tian", { onset: ["sh"], vowel: "schwa", coda: ["n"] }],
  ["tion", { onset: ["sh"], vowel: "schwa", coda: ["n"] }],
  ["sion", { onset: null, vowel: "schwa", coda: ["n"] }],
  ["eous", { onset: [], vowel: "schwa", coda: ["s"] }],
  ["ous", { onset: [], vowel: "schwa", coda: ["s"] }]
];

function phonemizeSuffixWord(clean) {
  for (const [ending, spec] of SUFFIX_OVERRIDES) {
    if (!clean.endsWith(ending) || clean.length <= ending.length + 1) continue;
    const base = phonemizeRulePart(clean);
    if (base.length < 2) continue;
    const dropped = base[base.length - 1];
    const stem = base.slice(0, -1);
    let onset = spec.onset;
    if (onset === null) {
      const before = clean.charAt(clean.length - ending.length - 1);
      onset = /[aeiouy]/.test(before) ? ["zh"] : ["sh"];
    } else if (/^[aeiou]/.test(ending)) {
      onset = [
        ...(Array.isArray(dropped.onset) ? dropped.onset : []),
        ...onset
      ];
    }
    stem.push({
      token: spec.vowel,
      vowel: spec.vowel,
      glide: null,
      onset: onset.slice(),
      coda: spec.coda.slice()
    });
    return stem;
  }
  return null;
}

function phonemizePart(part) {
  const clean = cleanWord(part).replace(/ij/g, "ei").replace(/qu/g, "kw");
  if (!clean) return [];
  const lexicon = LEXICON[clean];
  if (lexicon) {
    const parsed = parsePhonemeString(lexicon);
    if (parsed.length) return parsed;
  }
  const suffixed = phonemizeWithSuffix(clean);
  if (suffixed) return suffixed;
  const suffixedWord = phonemizeSuffixWord(clean);
  if (suffixedWord) return suffixedWord;
  return phonemizeRulePart(clean);
}

export function phonemizeWord(word) {
  return String(word ?? "")
    .split("-")
    .filter((part) => part.trim())
    .map(phonemizePart)
    .flat();
}

const WEAK_FORMS = {
  the: "dh schwa",
  a: "schwa",
  an: "schwa n",
  and: "schwa n d",
  to: "t schwa",
  of: "schwa v",
  for: "f er",
  from: "f r schwa m",
  at: "schwa t",
  as: "schwa z",
  was: "w schwa z",
  were: "w er",
  are: "er",
  can: "k schwa n",
  could: "k schwa d",
  would: "w schwa d",
  should: "sh schwa d",
  have: "h schwa v",
  has: "h schwa z",
  had: "h schwa d",
  does: "d schwa z",
  do: "d schwa",
  been: "b ih n",
  am: "schwa m",
  you: "y schwa",
  your: "y er",
  some: "s schwa m",
  than: "dh schwa n",
  them: "dh schwa m",
  us: "schwa s",
  but: "b schwa t",
  or: "er",
  just: "j schwa s t"
};

export const FUNCTION_WORDS = new Set([
  ...Object.keys(WEAK_FORMS),
  "in",
  "it",
  "is",
  "on",
  "with",
  "his",
  "him",
  "her",
  "he",
  "she",
  "we",
  "they",
  "me",
  "my",
  "be",
  "i"
]);

export function phonemizeWeakWord(word, count = 1) {
  const key = cleanWord(word).replace(/['-]/g, "");
  const spec = WEAK_FORMS[key];
  if (!spec) return null;
  const parsed = parsePhonemeString(spec);
  const total = Math.max(1, Math.floor(Number(count) || 1));
  if (!parsed.length || parsed.length !== total) return null;
  return parsed;
}

function mergeToCount(syllables, count) {
  if (count <= 0) return [];
  if (syllables.length <= count) return syllables;
  const merged = [];
  for (let index = 0; index < count; index += 1) {
    const start = Math.floor((index * syllables.length) / count);
    const end = Math.max(start + 1, Math.floor(((index + 1) * syllables.length) / count));
    const bucket = syllables.slice(start, end);
    const last = bucket[bucket.length - 1];
    const middle = bucket.slice(0, -1).flatMap((entry) => entry.coda);
    merged.push({
      token: last.token,
      vowel: last.vowel,
      glide: last.glide ?? null,
      onset: bucket[0].onset,
      coda: [...middle, ...last.coda]
    });
  }
  return merged;
}

export function syllablePhonemes(word, count) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (!total) return [];
  const detected = phonemizeWord(word);
  if (!detected.length) {
    return Array.from({ length: total }, () => ({
      token: "",
      vowel: "schwa",
      glide: null,
      onset: [],
      coda: []
    }));
  }
  if (detected.length === total) return detected;
  if (detected.length > total) return mergeToCount(detected, total);
  const last = detected[detected.length - 1];
  const padded = detected.slice();
  while (padded.length < total) {
    padded.push({
      token: last.token,
      vowel: last.vowel,
      glide: last.glide ?? null,
      onset: [],
      coda: []
    });
  }
  return padded;
}

export function syllabifyWord(word, count = 0) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  const parts = String(word ?? "")
    .split("-")
    .map((part) => part.trim())
    .filter(Boolean);
  const spellings = [];
  for (const part of parts) {
    const clean = cleanWord(part);
    if (!clean) continue;
    const { matches, magicE } = computeNuclei(clean);
    if (!matches.length) {
      spellings.push(clean);
      continue;
    }
    void magicE;
    const starts = new Array(matches.length);
    starts[0] = 0;
    for (let index = 1; index < matches.length; index += 1) {
      const previousEnd = matches[index - 1].index + matches[index - 1][0].length;
      const gap = clean.slice(previousEnd, matches[index].index);
      starts[index] = matches[index].index - onsetSuffixLength(gap);
    }
    for (let index = 0; index < matches.length; index += 1) {
      const end = index + 1 < matches.length ? starts[index + 1] : clean.length;
      spellings.push(clean.slice(starts[index], end));
    }
  }
  if (!spellings.length) return [];
  if (!total || spellings.length === total) return spellings;
  if (spellings.length > total) {
    const merged = [];
    for (let index = 0; index < total; index += 1) {
      const start = Math.floor((index * spellings.length) / total);
      const end = Math.max(start + 1, Math.floor(((index + 1) * spellings.length) / total));
      merged.push(spellings.slice(start, end).join(""));
    }
    return merged;
  }
  const padded = spellings.slice();
  while (padded.length < total) padded.push("");
  return padded;
}

function knownPartCount(part) {
  const clean = cleanWord(part).replace(/ij/g, "ei").replace(/qu/g, "kw");
  if (!clean) return null;
  const spec = LEXICON[clean];
  if (spec) {
    const parsed = parsePhonemeString(spec);
    if (parsed.length) return parsed.length;
  }
  const suffixed = phonemizeWithSuffix(clean);
  if (suffixed) return suffixed.length;
  return null;
}

export function knownSyllableCount(word) {
  const parts = String(word ?? "")
    .split("-")
    .filter((part) => part.trim());
  if (!parts.length) return 0;
  let total = 0;
  for (const part of parts) {
    const count = knownPartCount(part);
    if (count === null) return 0;
    total += count;
  }
  return total;
}

export function consonantProfile(key, formantType = "female") {
  const base = CONSONANT_PROFILES[key] || CONSONANT_PROFILES.h;
  const shift = formantType === "male" ? 0.86 : 1;
  return {
    ...base,
    center: Math.max(80, Math.round(base.center * shift)),
    gain: clamp01(base.gain * (formantType === "male" ? 1.08 : 1))
  };
}
