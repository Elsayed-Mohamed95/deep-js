{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const nap = ms => new Promise(r => setTimeout(r, still.matches ? 0 : ms));
const FREE = { id: 'free', t: 'Open water', free: true, c: [], s: 'const crew = ["Mira", "Sam"];\n\nfor (const name of crew) {\n  console.log(`Hello, ${name}!`);\n}\n', zone: ZONES[3],
  l: '<p>There are no tasks here. Write any JavaScript you like and press Run. Use <code>console.log</code> to see values.</p><p>This is a good place to change examples from the lessons and see what happens. Your code is saved on this device.</p>', x: 'console.log(2 ** 10);\nconsole.log([3, 1, 2].sort());' };

// ---------- Progress saved in this browser ----------
const KEY = 'deepjs1';
// Saved data can be changed by others, so keep only known names with the right kind of value.
const pick = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => ok(k, v)));
const known = k => k === 'free' || LEVELS.some(l => l.id === k), whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const clean = o => ({
  done: pick(o && o.done, (k, v) => known(k) && whole(v, 1, 3)),
  code: pick(o && o.code, (k, v) => known(k) && typeof v === 'string' && v.length <= 20000),
  help: pick(o && o.help, (k, v) => known(k) && whole(v, 0, 2)),
  days: pick(o && o.days, (k, v) => /^\d{4}-\d\d-\d\d$/.test(k) && whole(v, 1, 1e6)),
});
let S = clean();
try { S = clean(JSON.parse(localStorage.getItem(KEY))); } catch {}
const local = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const merge = o => { o = clean(o); for (const k in o.done) S.done[k] = Math.max(S.done[k] || 0, o.done[k]); for (const k in o.days) S.days[k] = Math.max(S.days[k] || 0, o.days[k]); S.code = { ...o.code, ...S.code }; S.help = { ...o.help, ...S.help }; local(); };
// The progress as one line of text, to carry it to another device or into the phone app.
const MARK = 'DEEPJS:';
const progressCode = () => MARK + btoa(Array.from(new TextEncoder().encode(JSON.stringify(S)), b => String.fromCharCode(b)).join(''));
function addProgress(text) {
  text = text.replace(/\s/g, '');
  if (!text.startsWith(MARK)) return false;
  try { merge(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.slice(MARK.length)), c => c.charCodeAt())))); } catch { return false; }
  return true;
}
async function copyProgress() {
  const box = $('#pcode'); box.value = progressCode();
  try { await navigator.clipboard.writeText(box.value); return true; } catch {}
  $('#move').open = true; box.select(); // older browsers can only copy text that is selected
  return document.execCommand('copy');
}

// ---------- Dive map ----------
// A level opens when the one before it is solved, also across zones. Solved levels stay open, even when new levels are added before them.
const open = l => S.done[l.id] || l.n === 0 || S.done[LEVELS[l.n - 1].id];
const shut = z => !tally(z.levels) && !open(z.levels[0]);
const next = () => LEVELS.find(l => !S.done[l.id]);
let view = null;

// ---------- Progress: S.days counts the levels solved on each local date ----------
const dayKey = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const tally = ls => ls.filter(l => S.done[l.id]).length;
function streak() { let n = 0, b = S.days[dayKey()] ? 0 : 1; while (S.days[dayKey(b)]) { n++; b++; } return n; }
const meter = (name, n, of, cls = '') => `<div class="meter ${cls}"><b>${name}</b><span>${n} of ${of}</span><div role="progressbar" aria-label="${name}" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${of}"><i data-fill="${n / of * 100}"></i></div></div>`;
// How full each bar is depends on the player, so only that number is set here. style.css does the rest.
const fillBars = () => app.querySelectorAll('[data-fill]').forEach(e => e.style.setProperty('--fill', e.dataset.fill));
function progress(count, pearls) {
  const run = streak(), week = [6, 5, 4, 3, 2, 1, 0].map(b => { const d = new Date(); d.setDate(d.getDate() - b); const n = S.days[dayKey(b)] || 0; return `<li class="${n ? 'hit' : ''}"><i>${n || ''}</i><span>${b ? d.toLocaleDateString('en', { weekday: 'short' }) : 'Today'}</span><em class="sr">${n} solved</em></li>`; }).join('');
  return `<section class="prog" id="progress" aria-label="Your progress"><div><div class="sum"><h2>Your progress</h2><p class="big">${Math.round(count / LEVELS.length * 100)}%</p><p>${count} of ${LEVELS.length} levels, ${pearls} of ${LEVELS.length * 3} pearls</p></div><div class="bars">${['Beginner', 'Intermediate', 'Advanced'].map(st => { const ls = LEVELS.filter(l => l.zone.stage === st); return meter(st, tally(ls), ls.length); }).join('')}</div><div class="week"><h3>${run ? `${run} day${run > 1 ? 's' : ''} in a row` : 'Solve a level to start a streak'}</h3><ol>${week}</ol><p>Levels solved each day</p></div></div></section>`;
}

// On narrow screens, crop the picture around the submarine.
const narrow = matchMedia('(max-width: 640px)');
const fitScene = () => { const e = $('.scene'); if (e) e.setAttribute('viewBox', narrow.matches ? '690 0 440 560' : '0 0 1200 560'); };
addEventListener('resize', fitScene);
// The map is long, so a button to go back up appears after the first screen.
let moved = false; // asking for the scroll position is slow while the page is being built, so wait for the first scroll
const showUp = () => { const b = $('#up'); if (b) b.hidden = scrollY < innerHeight; };
addEventListener('scroll', () => { moved = true; showUp(); }, { passive: true });
addEventListener('resize', showUp);
function home() {
  view = null;
  const n = next(), solved = LEVELS.filter(l => S.done[l.id]).length, pearls = LEVELS.reduce((a, l) => a + (S.done[l.id] || 0), 0);
  document.title = 'Deep JS: learn JavaScript by playing';
  app.innerHTML = `<header class="hero">${HERO}<div><h1>Dive into JavaScript</h1><p>${solved ? 'Welcome back. Your submarine is waiting where you left it.' : `Write real code to steer a submarine and beat sea creatures. ${LEVELS.length} levels, from your first line to expert.`}</p><nav><a class="btn go" href="#${n ? n.id : 'free'}">${n ? (solved ? `Continue: ${n.t}` : 'Start diving') : 'Open water'}</a><a class="btn" href="#free">Free practice</a></nav></div></header>${progress(solved, pearls)}<main>${
    ZONES.map(z => `<section class="zone sea-${z.who}"><div>${pic(z.who, 'who')}<div><span class="tag">${z.stage}: ${z.topic}</span><h2>${z.name} <small>${tally(z.levels) === z.levels.length ? 'Cleared' : shut(z) ? 'Locked' : `${tally(z.levels)} of ${z.levels.length}`}</small></h2><p>${z.about}${shut(z) ? ` <b>Finish ${ZONES[z.levels[0].zi - 1].name} to open this zone.</b>` : ''}</p><ol class="path n${z.levels.length}">${
      z.levels.map(l => { const d = S.done[l.id], o = open(l); return `<li><a class="${d ? 'done' : l === n ? 'now' : o ? '' : 'lock'}" ${o ? `href="#${l.id}"` : 'aria-disabled="true"'}><i>${l.n + 1}</i><span>${l.t}${o ? '' : ' (locked)'}</span><span class="pearls" ${d ? `role="img" aria-label="${d} of 3 pearls"` : ''}>${d ? [1, 2, 3].map(x => `<b class="${x <= d ? 'on' : ''}"></b>`).join('') : ''}</span></a></li>`; }).join('')}</ol></div></div></section>`).join('')
  }</main><footer><p>Each level opens when you finish the one before it.</p><p>Your progress and code are saved only on this device.</p><details id="move"><summary>Move my progress</summary><p>Copy your progress here, then paste it into Deep JS on another device or in the phone app. Nothing you solved there is lost.</p><textarea id="pcode" aria-label="Progress code" placeholder="Paste your progress here" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea><button id="pcopy">Copy my progress</button> <button id="padd">Add pasted progress</button><p id="pmsg" aria-live="polite"></p></details>${count.note()}${phoneApp.button}<button id="wipe">Reset my progress</button><p class="copyright">© 2026 Elsayed Mohamed. All rights reserved.</p></footer><button id="up" aria-label="Back to top" title="Back to top" hidden><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 20V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  fitScene(); fillBars(); if (moved) showUp();
  // The button hides at the top, so the keyboard focus moves up too.
  $('#up').onclick = () => { scrollTo(0, 0); $('.hero .go').focus({ preventScroll: true }); };
  $('#pcopy').onclick = async () => { $('#pmsg').textContent = await copyProgress() ? 'Copied. Now paste it in the other place.' : 'Copy the selected text yourself.'; };
  $('#padd').onclick = () => {
    if (!addProgress($('#pcode').value)) { $('#pmsg').textContent = 'This is not a complete progress code. Copy it again.'; return; }
    home(); $('#move').open = true; $('#pmsg').textContent = `Done. You now have ${tally(LEVELS)} solved levels.`;
  };
  phoneApp.show(app, solved, copyProgress);
  const off = $('#nocount'); if (off) off.onclick = () => { count.flip(); home(); $('#counts').open = true; $('#nocount').focus(); };
  $('#wipe').onclick = e => {
    if (e.target.dataset.sure) { S = clean(); local(); home(); scrollTo(0, 0); }
    else { e.target.dataset.sure = 1; e.target.textContent = 'Press again to delete all progress and code'; }
  };
}

// ---------- Code editor ----------
const TOK = /(\/\/.*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)|\b(const|let|var|function|return|if|else|for|while|of|in|new|class|extends|super|this|async|await|try|catch|throw|yield|true|false|null|undefined|get|static|break|continue|typeof|instanceof)\b|\b(\d[\d.]*)\b|([A-Za-z_$][\w$]*)(?=\()/g;
const paint = src => { let out = '', at = 0; for (const m of src.matchAll(TOK)) { out += esc(src.slice(at, m.index)) + `<span class="${m[1] ? 'm' : m[2] ? 's' : m[3] ? 'k' : m[4] ? 'n' : 'f'}">${esc(m[0])}</span>`; at = m.index + m[0].length; } return out + esc(src.slice(at)); };
let badLine = 0, badTab = 0;
// Levels with files show one tab for each file. Saved code is all the files in one text, see packFiles.
let tabs = null, tab = 0;
const allCode = () => tabs ? packFiles(view.f, tabs) : $('#src').value;
function showTab(i) {
  tab = i; $('#src').value = tabs[i];
  $('#tabs').querySelectorAll('button').forEach((b, n) => b.setAttribute('aria-pressed', n === i));
  draw();
}
function draw() {
  const v = $('#src').value;
  $('#ink').innerHTML = paint(v) + '\n';
  $('#nums').innerHTML = v.split('\n').map((_, i) => i + 1 === badLine && (!tabs || tab === badTab) ? `<b>${i + 1}</b>` : i + 1).join('\n');
}
function insert(t) { const s = $('#src'); s.focus(); if (!document.execCommand('insertText', false, t)) { s.setRangeText(t, s.selectionStart, s.selectionEnd, 'end'); s.dispatchEvent(new Event('input')); } }
function setCode(t) { if (tabs) tabs = cutFiles(view.f, t); $('#src').value = tabs ? tabs[tab] : t; $('#src').dispatchEvent(new Event('input')); }
function wireEditor(l) {
  const s = $('#src'); let leave = false;
  tabs = l.f ? cutFiles(l.f, S.code[l.id]) || cutFiles(l.f, l.s) : null;
  if (tabs) { $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(+b.dataset.i); }; showTab(0); }
  else { s.value = S.code[l.id] ?? l.s; draw(); }
  s.oninput = () => { badLine = 0; if (tabs) tabs[tab] = s.value; S.code[l.id] = allCode(); local(); draw(); };
  s.onkeydown = e => {
    const line = s.value.slice(0, s.selectionStart).split('\n').pop();
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    else if (e.key === 'Escape') leave = true; // Escape, then Tab, moves out of the editor
    else if (e.key === 'Tab' && !leave && !e.shiftKey) { e.preventDefault(); insert('  '); }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); insert('\n' + line.match(/^\s*/)[0] + (/[{([]\s*$/.test(line) ? '  ' : '')); }
    else if (e.key === '}' && /^\s{2,}$/.test(line) && s.selectionStart === s.selectionEnd) { e.preventDefault(); s.setSelectionRange(s.selectionStart - 2, s.selectionStart); insert('}'); }
    if (e.key !== 'Escape' && e.key !== 'Tab') leave = false;
  };
  $('#keys').onclick = e => { const b = e.target.closest('button'); if (b) insert(b.dataset.k || b.textContent); };
  $('#keys').onmousedown = e => e.preventDefault();
}

// ---------- Stages ----------
const C = 60;
function stage(l) {
  if (l.free) return '';
  if (l.d) return `<div class="crt" id="crt" role="img" aria-label="The page your code controls"></div>`;
  if (l.g) {
    const W = l.g[0].length * C, H = l.g.length * C;
    return `<div class="stage"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Map with rocks, pearls and a hatch"><rect width="${W}" height="${H}" fill="#1b8ea0"/>${l.g.map((r, y) => [...r].map((c, x) => {
      const X = x * C, Y = y * C;
      if (c === '#') return `<path d="M${X} ${Y + 14}q4-14 18-14h26q16 2 16 16v30q-2 14-16 14H${X + 14}q-14-2-14-16z" fill="#6d4f58"/><path d="M${X + 8} ${Y + 18}q4-10 14-10h16" stroke="#a37a7c" stroke-width="6" fill="none" stroke-linecap="round"/>`;
      return `<rect x="${X + 1}" y="${Y + 1}" width="58" height="58" rx="8" fill="#ffffff14"/>` + (c === 'E' ? `<circle cx="${X + 30}" cy="${Y + 30}" r="24" fill="#12293a"/><circle cx="${X + 30}" cy="${Y + 30}" r="17" fill="none" stroke="#ff7a66" stroke-width="7"/><path d="M${X + 30} ${Y + 13}v34M${X + 13} ${Y + 30}h34" stroke="#ff7a66" stroke-width="5"/>` : c === 'o' ? `<g id="p${x}-${y}"><circle cx="${X + 30}" cy="${Y + 30}" r="13" fill="#fff"/><path d="M${X + 18} ${Y + 34}a13 13 0 0 0 25-4q-8 10-25 4z" fill="#b9c9e8"/></g>` : '');
    }).join('')).join('')}<g id="hero"><g transform="translate(3 -1) scale(.29)">${ART.sub}</g></g></svg></div>`;
  }
  return `<div class="stage"><svg viewBox="0 0 800 300" aria-hidden="true"><path d="M430 0L290 300h170L560 0zM620 0l-40 300h120L710 0z" fill="#fff" opacity=".06"/>${weeds('#0a3a50')}<path d="M0 300v-30q120-26 300-8t500-10v48z" fill="#c9a46a"/><path d="M0 300v-14q200-16 420-4t380-8v26z" fill="#a37f4c"/><g id="hero"><g class="idle"><g transform="translate(70 74) scale(.95)">${ART.sub}</g></g></g><g id="shots"></g><g id="foe"><g class="idle"><g transform="translate(530 62)">${ART[l.zone.who]}</g></g></g></svg><div class="foe">${l.zone.foe}<div class="hp" id="hp">${'<b class="on"></b>'.repeat(l.c.length)}</div></div></div>`;
}
const place = (x, y) => { const s = $('#hero').style; s.setProperty('--x', x); s.setProperty('--y', y); };
function resetStage(l) {
  if (l.g) { const y = l.g.findIndex(r => r.includes('S')); place(l.g[y].indexOf('S'), y); app.querySelectorAll('.taken').forEach(p => p.classList.remove('taken')); }
  else if (l.d) crt(l.d.map(([t, a, x]) => ({ t, c: a.class || '', x: x || '', v: '', k: [] })));
  else if (!l.free) { $('#foe').classList.remove('beaten', 'charge'); $('#shots').innerHTML = ''; app.querySelectorAll('#hp b').forEach(b => b.classList.add('on')); }
}
function crt(nodes) {
  const TAGS = ['h1', 'h2', 'h3', 'p', 'ul', 'ol', 'li', 'div'];
  const tag = t => t === 'form' ? 'div' : TAGS.includes(t) ? t : 'span';
  const make = n => { const e = document.createElement(tag(n.t)); e.textContent = n.t === 'input' ? n.v : n.x; if (/\bon\b/.test(n.c)) e.classList.add('on'); if (/\bbroken\b/.test(n.c)) e.classList.add('broken'); if (n.t === 'button') e.className = 'bt'; if (n.t === 'input') e.className = 'in'; n.k.forEach(k => e.append(make(k))); return e; };
  $('#crt').replaceChildren(...nodes.map(make));
}
const shake = e => { e.classList.remove('ouch'); void e.getBoundingClientRect(); e.classList.add('ouch'); };
async function play(l, r, alive) {
  if (l.g) for (const [x, y, crash] of r.trace) {
    if (!alive()) return;
    if (crash) { shake($('#hero')); await nap(300); break; }
    place(x, y); await nap(r.trace.length > 25 ? 150 : 240);
    if (!alive()) return;
    const p = document.getElementById(`p${x}-${y}`); if (p) p.classList.add('taken');
  } else if (l.d) { if (r.dom) crt(r.dom); }
  else if (!l.free) {
    const hp = [...app.querySelectorAll('#hp b')].reverse(); let hit = 0;
    for (const x of r.err ? [] : r.results) if (x.ok) {
      $('#shots').innerHTML = '<g class="shot"><circle cx="270" cy="178" r="17" fill="#c6f3f2"/><circle cx="264" cy="172" r="5" fill="#fff"/></g>';
      const b = $('#shots').firstChild; void b.getBoundingClientRect(); b.classList.add('fly');
      await nap(270); if (!alive()) return;
      $('#shots').innerHTML = ''; hp[hit++].classList.remove('on'); shake($('#foe')); await nap(90); if (!alive()) return;
    }
    if (r.win) $('#foe').classList.add('beaten');
    else { $('#foe').classList.add('charge'); await nap(260); if (!alive()) return; shake($('#hero')); $('#foe').classList.remove('charge'); }
    await nap(280);
  }
}

// ---------- Level ----------
let ticket = 0;
const lvBar = () => meter('Course', tally(LEVELS), LEVELS.length, 'slim');
function level(l) {
  view = l; badLine = 0; ticket++;
  document.title = `${l.t} | Deep JS`;
  app.innerHTML = `<main class="level sea-${l.zone.who}"><nav class="bar"><a class="btn" href="#map">Map</a><span>${l.free ? 'Free practice' : `${l.zone.name}, level ${l.n + 1} of ${LEVELS.length}`}</span>${l.free ? '' : `<div id="lp">${lvBar()}</div>`}</nav><div class="cols"><section class="lesson"><h1>${l.t}</h1>${l.l}${l.x ? `<pre tabindex="0" aria-label="Example code">${paint(l.x)}</pre>` : ''}${l.free ? '' : `<div class="task"><h2>Your mission</h2><p>${l.q}</p></div>`}<div id="hint" class="hint" hidden><h2>Hint</h2><p>${l.h || ''}</p></div></section>
<section>${stage(l)}${l.f ? `<div class="tabs" id="tabs" role="group" aria-label="Your files">${l.f.map((n, i) => `<button data-i="${i}">${n}</button>`).join('')}</div>` : ''}<div class="ed"><div class="nums" id="nums" aria-hidden="true"></div><div class="code"><pre id="ink" aria-hidden="true"></pre><textarea id="src" maxlength="20000" aria-label="Your code" aria-describedby="esc" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea></div></div><p class="esc" id="esc">To leave the editor with the keyboard, press Escape, then Tab.</p>
<div class="keys" id="keys" aria-label="Symbols">${['{', '}', '(', ')', '[', ']', ';', '=', '"', '`', '$', '=>', '<', '>', '.', '&', '|', '!'].map(k => `<button tabindex="-1">${esc(k)}</button>`).join('')}<button tabindex="-1" data-k="  ">Tab</button></div>
<div class="acts"><button class="go" id="run">Run code</button>${l.free ? '' : '<button id="help">Hint</button><button id="sol" hidden>Show answer</button>'}<button id="reset">Start over</button></div><div id="out" aria-live="polite"></div></section></div></main>`;
  fillBars(); wireEditor(l); resetStage(l);
  $('#run').onclick = run;
  $('#reset').onclick = () => { ticket++; $('#run').disabled = false; S.help[l.id] = 0; setCode(l.s); $('#out').innerHTML = ''; if (!l.free) { $('#hint').hidden = true; $('#sol').hidden = true; } resetStage(l); };
  if (!l.free) {
    const reveal = () => { $('#hint').hidden = false; $('#sol').hidden = false; };
    if (S.help[l.id]) reveal();
    $('#help').onclick = () => { S.help[l.id] = Math.max(1, S.help[l.id] || 0); local(); reveal(); $('#hint').scrollIntoView({ block: 'nearest' }); };
    $('#sol').onclick = () => { S.help[l.id] = 2; local(); setCode(l.a); $('#src').focus({ preventScroll: true }); };
  }
}
async function run() {
  const l = view, mine = ++ticket, alive = () => mine === ticket && view === l;
  $('#run').disabled = true; $('#out').innerHTML = ''; resetStage(l);
  const st = app.querySelector('.stage,.crt'); if (st && st.getBoundingClientRect().top < 0) st.scrollIntoView({ block: 'start' });
  const r = await runCode(l, allCode());
  if (!alive()) return;
  await nap(120); if (!alive()) return;
  await play(l, r, alive); if (!alive()) return;
  $('#run').disabled = false;
  badLine = r.err ? r.err.line : 0;
  if (!l.free) count.ran(l.id, r.win, S.help[l.id] === 2);
  if (tabs && badLine) { [badTab, badLine] = fileLine(view.f, allCode(), badLine); showTab(badTab); }
  draw();
  let html = '';
  if (r.win) {
    const got = 3 - (S.help[l.id] || 0), first = !S.done[l.id];
    S.done[l.id] = Math.max(S.done[l.id] || 0, got); S.days[dayKey()] = (S.days[dayKey()] || 0) + 1; local(); $('#lp').innerHTML = lvBar(); fillBars();
    const nx = LEVELS[l.n + 1], all = !next();
    html += `<div class="win"><h2>${all && first ? 'You finished the whole course!' : l.i === l.zone.levels.length - 1 ? `${l.zone.name} cleared!` : 'Mission complete!'}</h2><p>You earned ${got} of 3 pearls${got < 3 ? '. Solve it again without help to get all three' : ''}. ${nx && l.i === l.zone.levels.length - 1 ? `Next zone: ${nx.zone.topic}.` : ''}${all ? ' You have finished every level.' : ''}${l.real ? ' Now build your own app like this one. The guide shows how to put it on the internet.' : ''}</p>${l.real ? `<a class="btn" href="${l.real}">Build it for real</a> ` : ''}<a class="btn" id="nx" href="#${nx ? nx.id : 'map'}">${nx ? `Next: ${nx.t}` : 'Back to the map'}</a></div>`;
  }
  if (r.err) html += `<div class="err"><b>${badLine ? `Line ${esc(badLine)}${tabs ? ` of ${l.f[badTab]}` : ''}: ` : ''}${esc(r.err.msg)}</b>${explain(r.err) ? `<p>${esc(explain(r.err))}</p>` : ''}</div>`;
  if (r.results.length && !(r.err && !l.g)) html += `<div><ul>${r.results.map(x => `<li class="${x.ok ? 'ok' : 'no'}">${x.code ? `<code>${esc(x.t)}</code>` : esc(x.t)}${!x.ok && x.want !== undefined ? `<small>Expected <code>${esc(x.want)}</code> but got <code>${esc(x.got)}</code></small>` : ''}</li>`).join('')}</ul></div>`;
  if (r.logs.length) html += `<div><b>Console</b><pre>${esc(r.logs.join('\n'))}</pre></div>`;
  else if (l.free && !r.err) html += '<div>It ran, but nothing was printed. Use <code>console.log</code> to see a value.</div>';
  $('#out').innerHTML = html;
  if (!r.win && !l.free) $('#sol').hidden = false;
  const nx = $('#nx'); if (nx) nx.focus({ preventScroll: true });
  $('#out').scrollIntoView({ block: 'nearest' });
}

// ---------- Routes: #map, #free or a level id ----------
let first = true;
function route() {
  const id = location.hash.slice(1), l = id === 'free' ? FREE : LEVELS.find(x => x.id === id);
  ticket++;
  if (l && (l.free || open(l))) level(l); else home();
  if (moved) scrollTo({ top: 0, behavior: 'instant' });
  // A new page starts at its title, so the keyboard continues there and screen readers read it.
  if (!first) { const h = $('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  first = false;
}
addEventListener('hashchange', route);
// Another website must not show the game inside its own page to trick players.
if (self !== top) app.innerHTML = '<main class="boot"><h1>Deep JS</h1><p><a class="btn go" href="https://elsayed-mohamed95.github.io/deep-js/" target="_blank" rel="noopener noreferrer">Open the game</a></p></main>';
else { route(); count.start(Object.keys(S.done).filter(id => id !== 'free')); }
}
