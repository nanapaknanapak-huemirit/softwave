# Third-party software

Softwave ships no runtime dependencies except the optional MP3 encoder below.
It is loaded lazily, only when the user exports an MP3.

## Reference voice auditions

- Location: `assets/audio/voices/`
- Source: Microsoft Edge TTS (`edge-tts`), built with `npm run samples`
- Voices: `en-US-AvaNeural` (female) and `en-US-AndrewNeural` (male)
- Usage: short, prefixed “la la la” reference clips for the Flip It comparison button

These clips are not part of the composition, playback or exports. They are
pre-rendered at build time and shipped as local static assets. The choir and
Text blend references are derived from the female clip with Web Audio filtering
and detuned layers. Rebuild them with `npm run samples`; the app never contacts
a model or the network at runtime.

## lamejs

- Package: `@breezystack/lamejs` 1.2.7
- Location: `assets/vendor/lamejs/`
- Source: https://github.com/breezystack/lamejs
- License: GNU Lesser General Public License v3.0 (LGPL-3.0)
- License texts: `assets/vendor/lamejs/LICENSE` and `assets/vendor/lamejs/COPYING.LESSER`

The vendored file is unmodified. It is a pure-JavaScript MP3 encoder based on
LAME. Because it is LGPL-licensed, it is kept as a separate, replaceable module
and is not linked into Softwave's MIT-licensed source.

Softwave itself is MIT-licensed; see `LICENSE`.
