#!/usr/bin/env node
/* Prints every line Ride along can say, with the file name to record it under.
   Record each as voice/<name>.mp3, then run with --index to write voice/index.json from the
   files that exist. With clips in place, TVs that have no voice of their own speak too. */
'use strict';
const fs = require('fs');
const path = require('path');
const { spokenLines } = require('../js/rides.js');
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dir = path.join(__dirname, '..', 'voice');
if (process.argv.includes('--index')) {
  const index = {};
  for (const line of spokenLines()) { const f = slug(line) + '.mp3'; if (fs.existsSync(path.join(dir, f))) index[slug(line)] = f; }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log(`Wrote voice/index.json with ${Object.keys(index).length} of ${spokenLines().length} lines.`);
} else {
  for (const line of spokenLines()) console.log(slug(line) + '.mp3\t' + line);
}
