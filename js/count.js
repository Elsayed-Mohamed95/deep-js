// Counts visits, players and finished levels, so the author can see how the game is used.
// Only totals leave the device: no name, no id, no code. This device remembers what it already sent, so nothing is counted twice.
// Both values are public by design. The server only lets them add to the totals, see stats/setup.sql.
const SERVER = { url: 'https://rcrezcspzmxgxxxixjin.supabase.co', key: 'sb_publishable_K1cB2lu8Sa5kSnyQdGZNmA_FAiJ8FoA' };

const count = (() => {
  const KEY = 'deepjs-count', LIVE = 'https://elsayed-mohamed95.github.io/deep-js/';
  // Copies of the game, the Android app, robots and tests are not counted.
  const on = !!SERVER.key && self === top && location.href.startsWith(LIVE) && !navigator.webdriver && !/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent);
  const asked = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  // off = the player said no, sent = what this device has sent and on which day, wait = what is still to send.
  const load = () => { let o; try { o = JSON.parse(localStorage.getItem(KEY)); } catch {} o = o && typeof o === 'object' ? o : {}; return { off: o.off === true, sent: { ...o.sent }, wait: Array.isArray(o.wait) ? o.wait.filter(n => typeof n === 'string') : [] }; };
  const save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch { return false; } };
  const today = () => new Date().toLocaleDateString('sv'); // like 2026-12-31
  const DAILY = ['visit', 'play']; // counted once a day, everything else once ever
  const device = () => /Android/.test(navigator.userAgent) ? 'android' : /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iphone' : 'computer';
  let busy = false;

  async function send() {
    const names = load().wait;
    if (busy || !names.length) return;
    busy = true;
    let ok = false;
    try {
      ok = (await fetch(SERVER.url + '/rest/v1/rpc/count_events', { method: 'POST', headers: { apikey: SERVER.key, 'content-type': 'application/json' }, body: JSON.stringify({ names }), keepalive: true, credentials: 'omit' })).ok;
    } catch {} // no internet: the names stay in the list and go with the next ones
    busy = false;
    if (!ok) return;
    const o = load();
    o.wait = o.wait.filter(n => !names.includes(n));
    save(o); send();
  }
  function add(...names) {
    const o = load();
    if (!on || asked || o.off) return;
    for (const n of names) if (DAILY.includes(n) ? o.sent[n] !== today() : !o.sent[n]) { o.sent[n] = today(); if (!o.wait.includes(n)) o.wait.push(n); }
    if (save(o)) send(); // without saved data, the same player would be counted again and again
  }
  const solved = ids => ids.flatMap(id => [`start:${id}`, `solve:${id}`]);
  return {
    // Called once when the game opens, with the levels solved before. Waits a moment, so the game is ready first.
    start(ids) { if (on) setTimeout(() => add('visitor', 'visit', `device:${device()}`, ...(ids.length ? ['player', ...solved(ids)] : [])), 4000); },
    // Called after the player's code ran in a level.
    ran(id, won, answer) { add('player', 'play', `start:${id}`, ...(won ? [`solve:${id}`] : []), ...(won && answer ? [`answer:${id}`] : [])); },
    // The privacy note at the bottom of the map.
    note() {
      if (!on) return '';
      const off = load().off;
      return `<details id="counts"><summary>What the game counts</summary><p>The game counts visits, the kind of device, and which levels players start and finish. It sends no name and no code, and it uses no cookies. The numbers are only added to totals. They are kept by Supabase, which sees your internet address, as every website does.</p>${asked ? '<p>Your browser asks websites not to track you, so this device is not counted.</p>' : `<button id="nocount" aria-pressed="${off}">${off ? 'This device is not counted. Count it again' : 'Do not count this device'}</button>`}</details>`;
    },
    // Switches counting off or on for this device.
    flip() { const o = load(); o.off = !o.off; o.wait = []; save(o); },
  };
})();
