// Keeps app/files.json up to date: every file of the game with its SHA-256.
// The Android app compares this list with its own files and downloads what changed.
// Run npm run app-files after every change to the game. The checks fail if it was forgotten.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), LIST = path.join(ROOT, 'app', 'files.json');
const inside = d => fs.readdirSync(path.join(ROOT, d)).sort().map(f => `${d}/${f}`).filter(f => !/\/stats\./.test(f)); // the private numbers page is not part of the game
const names = ['index.html', ...inside('css'), ...inside('fonts'), 'icons/icon-192.png', ...inside('js'), ...inside('project')];
const text = JSON.stringify({ files: Object.fromEntries(names.map(f => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex')])) }, null, 2) + '\n';
if (require.main === module) fs.writeFileSync(LIST, text);
module.exports = { text, saved: () => fs.readFileSync(LIST, 'utf8') };
