// Shows each project file. The code comes from the real files, so it always matches the finished app.
(async () => {
  const box = document.querySelector('#files');
  for (const name of ['index.html', 'style.css', 'data.js', 'page.js', 'main.js', 'fish.json']) {
    const part = document.createElement('section'), title = document.createElement('h3'), code = document.createElement('pre');
    title.textContent = name;
    code.tabIndex = 0; code.setAttribute('role', 'group'); code.setAttribute('aria-label', `Code of ${name}`);
    part.append(title, code); box.append(part);
    try {
      const r = await fetch(name);
      if (!r.ok) throw new Error();
      code.textContent = await r.text();
    } catch { code.textContent = 'This file did not load. Check your connection and open the page again.'; }
  }
})();
