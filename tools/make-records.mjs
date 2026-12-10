// Finds the record cars (the very best car for each single thing) by testing
// every possible design, then saves them to js/records.js.
// Run this after changing numbers in js/data.js:
//     node tools/make-records.mjs
// (Testing every car takes a few seconds, too slow to do on a Chromebook each time the page opens.)
import { writeFileSync } from 'node:fs';
import { findRecordCars, physicsKey } from '../js/physics.js';

const rec = findRecordCars();
const lines = Object.entries(rec).map(([id, r]) => {
  const { body, shape, seats, motor, drive, battery } = r.design;
  return `  ${id}: ${JSON.stringify({ body, shape, seats, motor, drive, battery })},`;
});

const out = `// MADE BY tools/make-records.mjs. Do not edit by hand: change js/data.js, then run
//     node tools/make-records.mjs
// The record cars are the very best possible car at ONE thing (every design was tested).
export const RECORD_DESIGNS = {
${lines.join('\n')}
};
`;
writeFileSync(new URL('../js/records.js', import.meta.url), out);
for (const [id, r] of Object.entries(rec)) console.log(id.padEnd(10), physicsKey(r.design));
console.log('Saved js/records.js');
