#!/usr/bin/env node
/* Records every spoken line with ElevenLabs and saves it under voice/, so screens with no
   voice of their own (most TV sticks) can speak the cues too.

     read -s ELEVENLABS_API_KEY && export ELEVENLABS_API_KEY     # paste the key; never commit it
     node tools/make-voice.js --try              # one sample line in each voice, to pick by ear
     node tools/make-voice.js --all              # record every line again
     node tools/make-voice.js                    # only record lines that are missing

   ELEVENLABS_VOICE picks the voice, by name from the list below or by voice id.
   The default is Jessica: warm, bright and playful, like a fun ride operator. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spokenLines } = require('../js/rides.js');

const VOICES = {
  jessica: 'cgSgspJ2msm6clMCkdW9', // playful, bright, warm
  matilda: 'XrExE9yKIg1WufXhRqp2', // friendly, warm storyteller
  laura: 'FGY2WhTYpPnrIDTdsKH5', // upbeat, sunny
  lily: 'pFZP5JQG7iQjIQuC4Bku', // soft, warm British
  charlie: 'IKne3meq5aSn9XLyUdCD', // easygoing, cheerful Australian
  brian: 'nPczCjzI2devNBz1zQrb' // deep narrator (the first try: too stern for a ride)
};
const key = process.env.ELEVENLABS_API_KEY;
const pick = (process.env.ELEVENLABS_VOICE || 'jessica').trim();
const model = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const dir = path.join(__dirname, '..', 'voice');
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function speak(voiceId, line, file) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    // Low stability and some style: lively and smiling rather than flat.
    body: JSON.stringify({ text: line.replace(/…/g, '...'), model_id: model, voice_settings: { stability: 0.3, similarity_boost: 0.75, style: 0.55, use_speaker_boost: true, speed: 1.05 } }),
    signal: AbortSignal.timeout(60000)
  });
  if (!res.ok) throw new Error(`ElevenLabs said ${res.status} for "${line}": ${(await res.text()).slice(0, 200)}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

async function main() {
  if (!key) throw new Error('Set ELEVENLABS_API_KEY first (see the top of this file).');
  if (process.argv.includes('--try')) {
    const out = path.join(__dirname, '..', 'voice-samples'); fs.mkdirSync(out, { recursive: true });
    for (const [name, id] of Object.entries(VOICES)) {
      try { await speak(id, 'Up we go! Get ready to lean left. Wheee, down we go!', path.join(out, name + '.mp3')); console.log('sample  ' + name); }
      catch (e) { console.log('skipped ' + name + ' (' + e.message.slice(0, 60) + ')'); }
    }
    console.log('Listen in the voice-samples folder, then: ELEVENLABS_VOICE=<name> node tools/make-voice.js --all');
    return;
  }
  const voiceId = VOICES[pick.toLowerCase()] || pick;
  const all = process.argv.includes('--all');
  const lines = spokenLines();
  let made = 0;
  for (const line of lines) {
    const file = path.join(dir, slug(line) + '.mp3');
    if (!all && fs.existsSync(file)) continue;
    await speak(voiceId, line, file);
    made++; console.log('recorded  ' + line);
  }
  const index = {};
  for (const line of lines) if (fs.existsSync(path.join(dir, slug(line) + '.mp3'))) index[slug(line)] = slug(line) + '.mp3';
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log(`Done: ${made} new in the ${pick} voice, ${Object.keys(index).length} of ${lines.length} lines have a clip.`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
