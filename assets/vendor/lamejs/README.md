# lamejs (vendored)

- Package: `@breezystack/lamejs` 1.2.7
- Source: https://github.com/breezystack/lamejs
- File: `lamejs.js` (ES module build, unmodified)
- License: LGPL-3.0 (see `LICENSE` and `COPYING.LESSER`)

This is a pure-JavaScript MP3 encoder based on LAME. Softwave loads it lazily,
only when the user exports an MP3, so it never runs during composition or
playback. Browsers cannot encode MP3 natively; this vendored module keeps the
export on-device and offline.
