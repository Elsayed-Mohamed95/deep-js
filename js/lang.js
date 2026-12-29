// The language of the game. English is written in the code itself, Arabic is in arabic.js and loads only when it is needed.
// Someone who has not chosen a language gets Arabic when the browser or the page is in Arabic, and English otherwise.
let LANG = (() => {
  let saved;
  try { saved = localStorage.getItem('deepjs-lang'); } catch {}
  return saved === 'ar' || saved === 'en' ? saved : /^ar\b/i.test(navigator.language) || document.documentElement.lang === 'ar' ? 'ar' : 'en';
})();
const setLang = to => { try { localStorage.setItem('deepjs-lang', to); } catch {} location.reload(); };

// The first words on the screen, which are needed before arabic.js has arrived.
const HELLO = {
  'Dive into JavaScript': 'اغطس في JavaScript',
  'Write real code to steer a submarine and beat sea creatures. {0} levels, from your first line to expert.': 'اكتب كودًا حقيقيًا لتقود غواصة وتهزم كائنات البحر. {0} مستوى، من أول سطر حتى الاحتراف.',
};
const arabic = () => typeof ARABIC === 'undefined' ? null : ARABIC;
// Gives the text in the language of the player. {0}, {1} and so on stand for the values that follow.
const say = (text, ...values) => (LANG === 'ar' && (HELLO[text] || arabic()?.ui[text]) || text).replace(/\{(\d)\}/g, (all, i) => values[i] ?? all);
// The same for messages of the game that already hold their values, such as: There is no file called "a.js"
function sayError(msg) {
  const known = LANG === 'ar' && arabic()?.errors || {};
  for (const text in known) {
    const m = msg.match(new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\d\\\}/g, '([^]+)')}$`));
    if (m) return known[text].replace(/\{(\d)\}/g, (all, i) => m[+i + 1]);
  }
  return msg;
}

// Calls start when the words of the language are ready. If Arabic does not load, the game opens in English.
const langReady = (() => {
  const page = document.documentElement, file = new URL('arabic.js', document.currentScript.src);
  const show = () => { page.lang = LANG; page.dir = LANG === 'ar' ? 'rtl' : 'ltr'; };
  show();
  if (LANG === 'en') return start => start();
  const title = document.querySelector('.boot h1'), text = document.querySelector('.boot p');
  if (title) { title.textContent = say(title.textContent); text.textContent = say(Object.keys(HELLO)[1], text.textContent.match(/\d+/)[0]); }
  const loaded = new Promise(done => {
    const s = document.createElement('script');
    s.src = file;
    s.onload = done;
    s.onerror = () => { LANG = 'en'; show(); done(); };
    document.head.append(s);
  });
  // app.js calls this last, so the levels are there, however fast arabic.js was.
  return start => loaded.then(() => { if (LANG === 'ar') translateLevels(); start(); });
})();

// Puts the Arabic lessons in the place of the English ones. Code, answers and expected values stay the same in both languages.
function translateLevels() {
  ZONES.forEach((z, i) => Object.assign(z, ARABIC.zones[i]));
  const notes = code => code && code.replace(/\/\/ (.+)/g, (all, note) => ARABIC.notes[note] ? `// ${ARABIC.notes[note]}` : all);
  for (const l of LEVELS) {
    const { c, ...words } = ARABIC.levels[l.id], labels = [...c || []];
    Object.assign(l, words, { x: notes(l.x), s: notes(l.s) });
    for (const check of l.c) if (!Array.isArray(check)) check.t = labels.shift(); else if (check[2]) check[2] = labels.shift();
    if (l.real) l.real = l.real.replace('.html', '-ar.html');
  }
}
