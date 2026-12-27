// Offers the phone app: a download on Android, "Add to Home Screen" on iPhone and iPad. Also keeps the site working without internet.
const phoneApp = (() => {
  const ua = navigator.userAgent, ASKED = 'deepjs-asked';
  // Inside the Android app this address is made up by the app itself.
  const inApp = location.hostname === 'appassets.androidplatform.net' || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  const kind = inApp || self !== top ? '' : /Android/.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : '';
  let step = 'ask';
  try { if (localStorage.getItem(ASKED)) step = 'closed'; } catch {}
  const close = () => { step = 'closed'; try { localStorage.setItem(ASKED, '1'); } catch {} };
  const APK = 'href="app/DeepJS.apk" download="DeepJS.apk"';
  const bring = n => n ? `<p><b>Bring your ${n} solved level${n > 1 ? 's' : ''} with you:</b> the app starts with its own empty progress. Press “Copy my progress” here. Then in the app, open “Move my progress” at the bottom and paste it.</p><button data-app="copy">Copy my progress</button> ` : '';
  const text = {
    android: {
      ask: `<h2>Do you want the Deep JS app?</h2><p>It works without internet. If you already have it, this updates it and keeps the progress in it.</p><a class="btn go" ${APK} data-app="how">Download the app</a> <button data-app="close">Not now</button>`,
      how: n => `<h2>Install the app</h2><ol><li>When the download ends, open <b>DeepJS.apk</b>.</li><li>If your phone asks, allow your browser to install apps.</li><li>Press <b>Install</b> or <b>Update</b>.</li></ol><p><b>Already have the app?</b> Do not delete it. Install over it, and your progress in it stays.</p>${bring(n)}<a class="btn" ${APK}>Download again</a> <button data-app="close">Close</button>`,
    },
    iphone: {
      ask: '<h2>Do you want Deep JS as an app?</h2><p>It gets its own icon, opens full screen and works without internet. It updates by itself.</p><button class="go" data-app="how">Show me how</button> <button data-app="close">Not now</button>',
      how: n => `<h2>Put Deep JS on your Home Screen</h2><ol><li>Tap <b>Share</b>. In Safari it can be behind the three dots.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Leave <b>Open as Web App</b> on, if you see it, and tap <b>Add</b>.</li></ol><p>If you do not see it, open this page in Safari.</p>${bring(n)}<button data-app="close">Close</button>`,
    },
  };
  if (kind) addEventListener('beforeinstallprompt', e => e.preventDefault()); // one offer is enough
  if (!inApp && self === top && isSecureContext && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
  return {
    button: kind ? '<button id="getapp">Get the phone app</button> ' : '',
    // Shows the card on the map page. n is the number of solved levels, copy puts the progress code on the clipboard.
    show(home, n, copy) {
      if (!kind) return;
      const card = document.createElement('section');
      card.className = 'get'; card.setAttribute('aria-label', 'Phone app');
      const fill = () => { const t = text[kind][step]; card.hidden = !t; card.innerHTML = typeof t === 'function' ? t(n) : t || ''; };
      card.onclick = async e => {
        const b = e.target.closest('[data-app]'), a = b && b.dataset.app;
        if (a === 'close') { close(); fill(); }
        else if (a === 'copy') b.textContent = await copy() ? 'Copied' : 'Use “Move my progress” at the bottom';
        else if (a === 'how') setTimeout(() => { step = 'how'; fill(); }); // later, so that the download starts first
      };
      fill(); home.append(card);
      home.querySelector('#getapp').onclick = () => { step = 'ask'; fill(); card.querySelector('.go').focus(); };
    },
  };
})();
