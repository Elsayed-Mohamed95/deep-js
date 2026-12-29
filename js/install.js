// Offers the phone app: a download on Android, "Add to Home Screen" on iPhone and iPad. Also keeps the site working without internet.
const phoneApp = (() => {
  const ua = navigator.userAgent, ASKED = 'deepjs-asked';
  // Inside the Android app this address is made up by the app itself.
  const inApp = location.hostname === 'appassets.androidplatform.net' || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  const offer = !inApp && self === top;
  const kind = !offer ? '' : /Android/.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : '';
  let device = kind, step = kind ? 'ask' : 'closed';
  try { if (localStorage.getItem(ASKED)) step = 'closed'; } catch {}
  const close = () => { step = 'closed'; try { localStorage.setItem(ASKED, '1'); } catch {} };
  const APK = 'href="app/DeepJS.apk" download="DeepJS.apk"';
  const fresh = n => n ? `<p>${say('The app starts with its own empty progress. What you solved here stays here.')}</p>` : '';
  const other = name => kind === device ? '' : `<p>${say('Open {0} on your {1}, then:', '<b dir="ltr">elsayed-mohamed95.github.io/deep-js</b>', name)}</p>`;
  const list = (...steps) => `<ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>`;
  // Made when it is needed, because the Arabic words arrive after this file.
  const text = () => ({
    android: {
      ask: `<h2>${say('Do you want the Deep JS app?')}</h2><p>${say('It works without internet. If you already have it, this updates it and keeps the progress in it.')}</p><a class="btn go" ${APK} data-app="android">${say('Download the app')}</a> <button data-app="close">${say('Not now')}</button>`,
      how: n => `<h2>${say('Install the app')}</h2>${other(say('Android phone'))}${list(kind === device ? say('When the download ends, open <b>DeepJS.apk</b>.') : say('Press <b>Android app</b>. When the download ends, open <b>DeepJS.apk</b>.'), say('If your phone asks, allow your browser to install apps.'), say('Press <b>Install</b> or <b>Update</b>.'))}<p>${say('<b>Already have the app?</b> Do not delete it. Install over it, and your progress in it stays.')}</p>${fresh(n)}<a class="btn" ${APK}>${say('Download again')}</a> <button data-app="close">${say('Close')}</button>`,
    },
    iphone: {
      ask: `<h2>${say('Do you want Deep JS as an app?')}</h2><p>${say('It gets its own icon, opens full screen and works without internet. It updates by itself.')}</p><button class="go" data-app="iphone">${say('Show me how')}</button> <button data-app="close">${say('Not now')}</button>`,
      how: n => `<h2>${say('Put Deep JS on your Home Screen')}</h2>${other(say('iPhone or iPad'))}${list(say('Tap <b>Share</b>. In Safari it can be behind the three dots.'), say('Scroll down and tap <b>Add to Home Screen</b>.'), say('Leave <b>Open as Web App</b> on, if you see it, and tap <b>Add</b>.'))}<p>${say('If you do not see it, open this page in Safari.')}</p>${fresh(n)}<button data-app="close">${say('Close')}</button>`,
    },
  });
  if (kind) addEventListener('beforeinstallprompt', e => e.preventDefault()); // one offer is enough
  if (!inApp && self === top && isSecureContext && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
  return {
    // Everybody can get both versions from the top of the map, but not from inside the app.
    get buttons() { return offer ? `<div class="apps"><a class="btn" ${APK} data-app="android">${icon('save')}${say('Android app')}</a><button class="btn" data-app="iphone">${icon('phone')}${say('iPhone app')}</button></div>` : ''; },
    // Shows the card on the map page. n is the number of solved levels.
    show(home, n) {
      if (!offer) return;
      const card = document.createElement('section');
      card.className = 'get'; card.setAttribute('aria-label', say('Phone app')); card.tabIndex = -1;
      const fill = () => { const t = step !== 'closed' && text()[device][step]; card.hidden = !t; card.innerHTML = typeof t === 'function' ? t(n) : t || ''; };
      card.onclick = home.querySelector('.apps').onclick = e => {
        const b = e.target.closest('[data-app]'), a = b && b.dataset.app;
        if (a === 'close') { close(); fill(); home.querySelector(`.apps [data-app=${device}]`).focus({ preventScroll: true }); }
        else if (a) setTimeout(() => { device = a; step = 'how'; fill(); card.focus({ preventScroll: true }); }); // later, so that the download starts first
      };
      fill(); home.append(card);
    },
  };
})();
