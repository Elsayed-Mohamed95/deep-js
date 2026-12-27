// The author's private page. It holds no numbers itself: the server sends them only to the signed-in owner, see stats/setup.sql.
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const fmt = n => n.toLocaleString('en'), num = v => Number.isFinite(+v) ? +v : 0;
const part = (n, of) => of ? Math.min(100, Math.round(n / of * 100)) : 0;
let token = ''; // kept only while the page is open, so every visit asks for the password
let report = null, range = 30;

const ask = async (path, body, bearer) => {
  const r = await fetch(SERVER.url + path, { method: 'POST', headers: { apikey: SERVER.key, 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) }, body: JSON.stringify(body), credentials: 'omit' });
  if (!r.ok) throw Object.assign(new Error('refused'), { status: r.status });
  return r.json();
};
const problem = e => !e.status ? 'No answer from Supabase. Check your internet. If the project is paused, open it on supabase.com and press Restore.'
  : e.status === 429 ? 'Too many tries. Wait a few minutes.' : e.status === 403 ? 'This user is not the owner of the numbers.'
  : e.status === 400 || e.status === 401 ? 'The email or password is wrong.' : 'Supabase has a problem right now. Try again later.';

async function signIn(e) {
  e.preventDefault();
  const button = $('#signin button');
  button.disabled = true; $('#msg').textContent = '';
  try {
    token = (await ask('/auth/v1/token?grant_type=password', { email: $('#email').value.trim(), password: $('#password').value })).access_token;
    report = await ask('/rest/v1/rpc/read_report', {}, token);
    show(); $('h1').focus();
  } catch (err) { token = ''; $('#msg').textContent = problem(err); button.disabled = false; }
}

// ---------- Numbers ----------
// Every day of the chosen range, also the days when nothing happened.
function lastDays() {
  const byDay = Object.fromEntries(report.days.map(d => [d.day, d])), end = Date.parse(report.today);
  return Array.from({ length: range }, (_, i) => {
    const day = new Date(end - (range - 1 - i) * 864e5).toISOString().slice(0, 10), d = byDay[day] || {};
    return { day, visits: num(d.visits), players: num(d.players), solved: num(d.solved) };
  });
}
const nice = day => new Date(day).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const tile = (name, value, more) => `<div class="tile"><h2>${name}</h2><p class="big">${value}</p><p>${more}</p></div>`;
const bar = (name, value, share, sea = '', art = '') => `<li class="${sea}">${art}<span>${name}</span><b>${value}</b><div><i data-fill="${share}"></i></div></li>`;
function columns(id, title, days, key, unit) {
  const top = Math.max(1, ...days.map(d => d[key])), sum = days.reduce((a, d) => a + d[key], 0);
  const best = days.reduce((a, d) => d[key] > a[key] ? d : a);
  return `<section class="card"><h2>${title}</h2><p class="read" id="${id}" data-rest="${sum ? `Best day: ${nice(best.day)}, ${fmt(best[key])} ${unit}` : 'Nothing in these days yet'}"></p><div class="chart"><span class="top">${fmt(top)}</span><div class="cols-day" data-read="${id}" role="img" aria-label="${title}. ${sum ? `Best day: ${nice(best.day)} with ${fmt(best[key])}` : 'Nothing yet'}. All values are in the table below.">${
    days.map(d => `<span data-say="${nice(d.day)}: ${fmt(d[key])} ${unit}"><i data-fill="${d[key] / top * 100}"></i></span>`).join('')}</div><div class="ends"><span>${nice(days[0].day)}</span><span>Today</span></div></div></section>`;
}
const table = (heads, rows) => `<div class="wide" tabindex="0"><table><thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function show() {
  const t = name => num(report.totals[name]), days = lastDays(), now = days.at(-1);
  const visitors = t('visitor'), players = t('player');
  const levels = LEVELS.map(l => { const start = t(`start:${l.id}`), solve = Math.min(start, t(`solve:${l.id}`)); return { l, start, solve, stuck: start - solve, answer: t(`answer:${l.id}`) }; });
  const solved = levels.reduce((a, x) => a + x.solve, 0), each = players ? solved / players : 0;
  const hard = levels.filter(x => x.stuck).sort((a, b) => b.stuck - a.stuck || b.stuck / b.start - a.stuck / a.start).slice(0, 8);
  const devices = [['Computer', 'computer'], ['Android', 'android'], ['iPhone or iPad', 'iphone']].map(([n, k]) => [n, t(`device:${k}`)]), all = devices.reduce((a, d) => a + d[1], 0);
  const finished = levels.at(-1).solve;
  $('#stats').innerHTML = `<header>${pic('sub', 'sub')}<div><h1 tabindex="-1">Deep JS numbers</h1><p>${report.days.length ? `Counted since ${nice(report.days[0].day)}` : 'Nothing is counted yet'}</p></div><div><button id="again">Refresh</button> <button id="leave">Sign out</button></div></header>
<section class="tiles" aria-label="Totals">${tile('Visitors', fmt(visitors), `${fmt(now.visits)} today`)}${tile('Players', fmt(players), `${fmt(now.players)} today, ${part(players, visitors)}% of visitors`)}${tile('Average progress', `${part(solved, players * LEVELS.length)}%`, `${each.toFixed(1)} of ${LEVELS.length} levels for each player`)}${tile('Finished the course', fmt(finished), `${fmt(solved)} levels solved by everyone`)}</section>
<div class="range" role="group" aria-label="Days to show">${[7, 30, 90].map(n => `<button data-days="${n}" aria-pressed="${n === range}">${n} days</button>`).join('')}</div>
<div class="pair">${columns('r1', 'Visitors each day', days, 'visits', 'visitors')}${columns('r2', 'Players each day', days, 'players', 'players')}</div>
<details class="card"><summary>Show the days as a table${icon('down')}</summary>${table(['Day', 'Visitors', 'Players', 'Levels solved'], [...days].reverse().map(d => [nice(d.day), fmt(d.visits), fmt(d.players), fmt(d.solved)]))}</details>
<section class="card"><h2>How far players get</h2><p>Players who finished the last level of each zone.</p><ol class="rows dive-rows">${ZONES.map(z => { const n = levels[z.levels.at(-1).n].solve; return bar(`${esc(z.topic)}<small>${esc(z.name)}</small>`, `${fmt(n)} (${part(n, players)}%)`, part(n, players), `sea-${z.who}`, pic(z.who, 'who')); }).join('')}</ol></section>
<div class="pair"><section class="card"><h2>Where players stop</h2><p>Started, but not finished yet. These lessons may need more help.</p>${hard.length ? `<ol class="rows">${hard.map(x => bar(`${x.l.n + 1}. ${x.l.t}`, `${fmt(x.stuck)} of ${fmt(x.start)}`, part(x.stuck, x.start))).join('')}</ol>` : '<p>Nobody is stuck yet.</p>'}</section>
<section class="card"><h2>Devices</h2><p>What visitors use the first time.</p><ul class="rows">${devices.map(([n, v]) => bar(n, `${fmt(v)} (${part(v, all)}%)`, part(v, all))).join('')}</ul></section></div>
<details class="card"><summary>Show every level${icon('down')}</summary>${table(['Level', 'Started', 'Solved', 'Used the answer'], levels.map(x => [`${x.l.n + 1}. ${x.l.t}`, fmt(x.start), fmt(x.solve), fmt(x.answer)]))}</details>
<p class="fine">One person on two devices counts as two. The Android app is not counted. Anyone can send false counts to a public game, so treat the numbers as a good guide, not as proof.</p><p id="msg" role="alert"></p>`;
  document.querySelectorAll('[data-fill]').forEach(e => e.style.setProperty('--fill', e.dataset.fill));
  document.querySelectorAll('.cols-day').forEach(c => {
    const read = $('#' + c.dataset.read), rest = () => { read.textContent = read.dataset.rest; };
    c.onpointermove = c.onpointerdown = e => { const s = e.target.closest('[data-say]'); if (s) read.textContent = s.dataset.say; };
    c.onpointerleave = rest; rest();
  });
  $('.range').onclick = e => { const n = +e.target.dataset.days; if (n) { range = n; show(); $(`[data-days="${n}"]`).focus(); } };
  $('#leave').onclick = () => { token = ''; report = null; location.reload(); };
  $('#again').onclick = async () => {
    try { report = await ask('/rest/v1/rpc/read_report', {}, token); show(); $('#again').focus(); }
    catch (err) { if (err.status === 401) location.reload(); else $('#msg').textContent = problem(err); } // after an hour, sign in again
  };
}

if (self !== top) $('#stats').textContent = 'Open this page in its own tab.';
else {
  $('#signin').insertAdjacentHTML('afterbegin', pic('sub', 'sub'));
  $('#signin').onsubmit = signIn;
  $('#peek').onchange = e => { $('#password').type = e.target.checked ? 'text' : 'password'; };
  if (!SERVER.key) $('#msg').textContent = 'The page is not connected to Supabase yet.';
}
}
