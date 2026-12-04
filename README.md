# Ride along

A free pretend roller coaster for a grown-up and a little one.

The screen shows a first-person ride and tells you when to tilt, lift and swoop. The grown-up
holds the child (a pillow or blanket on the floor works well) and moves them in time with the
ride. You are the coaster.

- Four rides, each about a minute: Sunset coaster, Mountain train, Rocket to the moon, Ocean slide.
- A big cue card with a three second countdown before every move, plus spoken cues.
- Gentle mode is always the default. Faster is one press away for big kids.
- A safety card sits next to the Start button every time.
- No ads, no accounts, no tracking, nothing plays on its own. After a ride it stops and asks.
- Works with a TV remote (arrows, OK, Back), a keyboard, a mouse or a finger.
- Works offline after the first visit.

## Before you ride

- Sit low, on the floor or the couch, never standing.
- Hold them close, their back against your chest.
- Support the head and neck the whole time.
- Tilt and lift slowly. Never shake, bounce hard or toss.
- Only for children who sit up steadily on their own.
- If they are not smiling, the ride is over.

Little necks are fragile. When in doubt, ask your pediatrician. Ride along is a game, not
medical advice, and comes with no warranty (see LICENSE).

## Run it

It is a plain static site with no build step. Open it from any web host, or:

```
npm start        # http://localhost:8787, also turns on the phone remote
npm test
```

`server.js` is optional and has no dependencies. The one thing it adds is the phone remote: the
TV shows a QR code, a phone scans it and gets Start, Pause, Stop and the ride list. The server
only passes those button presses along. It stores nothing. On plain static hosting (GitHub
Pages and the like) the QR card simply does not appear and everything else works.

## Spoken cues

Phones, tablets and computers speak the cues with their built-in voice. Many TV sticks have no
voice of their own, so they fall back to chimes unless recorded clips are present:

```
export ELEVENLABS_API_KEY=...   # your own key, never committed
node tools/make-voice.js        # records every missing line into voice/
```

Or record them yourself: `npm run voice-lines` lists every line and its file name; save each as
`voice/<name>.mp3`, then run `node tools/voice-lines.js --index`.

## Make a ride

Rides live in `js/rides.js`. A ride is a list of moves (`climb`, `drop`, `left`, `right`,
`bumps`, `sway`, `tunnel`, ...). The same list draws the track and times the cues, so the
picture and the instructions always match. Everything on screen is drawn from simple shapes
with three.js: no videos or photos to license.

## Put it inside another app

Load `index.html` in an iframe. Send `{type: 'ride-along:back'}` with `postMessage` when your
app's Back button is pressed; Ride along stops the ride, or answers `{type: 'ride-along:exit'}`
when it is already on its menu and should be closed.

## Credits

Made by Orangevie (calm tech for the biggest screen in the room), free for everyone. MIT
license. Bundled: three.js (MIT), qrcode-generator by Kazuhiko Arase (MIT), Fredoka and Nunito
fonts (SIL Open Font License).
