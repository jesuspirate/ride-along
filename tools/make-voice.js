#!/usr/bin/env node
/* Records every spoken line with ElevenLabs and saves it under voice/, so screens with no
   voice of their own (most TV sticks) can speak the cues too.

     export ELEVENLABS_API_KEY=...        # never commit the key
     node tools/make-voice.js             # only records lines that are missing
     node tools/make-voice.js --all       # records everything again

   ELEVENLABS_VOICE picks another voice id (default: Brian). */
'use strict';
const fs = require('fs');
const path = require('path');
const { spokenLines } = require('../js/rides.js');

const key = process.env.ELEVENLABS_API_KEY;
const voice = process.env.ELEVENLABS_VOICE || 'nPczCjzI2devNBz1zQrb';
const model = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const dir = path.join(__dirname, '..', 'voice');
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  if (!key) { console.error('Set ELEVENLABS_API_KEY first (see the top of this file).'); process.exit(1); }
  const all = process.argv.includes('--all');
  const lines = spokenLines();
  let made = 0;
  for (const line of lines) {
    const file = path.join(dir, slug(line) + '.mp3');
    if (!all && fs.existsSync(file)) continue;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text: line.replace(/…/g, '...'), model_id: model, voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true, speed: 1 } }),
      signal: AbortSignal.timeout(60000)
    });
    if (!res.ok) { console.error(`ElevenLabs said ${res.status} for "${line}": ${(await res.text()).slice(0, 200)}`); process.exit(1); }
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    made++; console.log('recorded  ' + line);
  }
  const index = {};
  for (const line of lines) if (fs.existsSync(path.join(dir, slug(line) + '.mp3'))) index[slug(line)] = slug(line) + '.mp3';
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log(`Done: ${made} new, ${Object.keys(index).length} of ${lines.length} lines have a clip.`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
