# Deep JS

A free browser game that teaches JavaScript, from your first line of code to advanced topics. You write real code to steer a submarine and beat sea creatures across 114 levels. The game speaks English and Arabic.

**Play it:** https://elsayed-mohamed95.github.io/deep-js/

**On a phone:** open the same address. Android phones get an app to download. On an iPhone or iPad, the page shows how to add the game to the Home Screen. Both work without internet.

Your progress and code are saved only on your device. The website adds visits and finished levels to anonymous totals. Browsers that ask not to be tracked are not counted.

## Files

- `index.html`: the page that loads the game
- `js/levels.js`: every lesson, task and check, in English
- `js/arabic.js`: the same words in Arabic, for the lessons and the screens
- `js/lang.js`: chooses the language and puts the Arabic words in place
- `js/runner.js`: runs the player's code safely in a Web Worker
- `js/app.js`: the screens, the editor and saved progress
- `js/install.js`: offers the phone app
- `js/count.js`: counts visits and finished levels, as totals without names
- `stats/`, `js/stats.js`, `js/stats.ar.js`: the author's private page with the totals, and the database rules behind it
- `js/art.js`: the drawings
- `css/`: all styles, and the list of fonts
- `fonts/`, `icons/`: font files and app icons
- `sw.js`, `manifest.webmanifest`: let the game work without internet and on the Home Screen
- `app/`: the Android app, its newest version number, and `files.json`, the list that tells installed apps which game files changed
- `project/`: the finished app of the final project, and a guide to build your own app
- `tests/`: the checks to run before every change

A new or changed text needs its Arabic in `js/arabic.js` too. The checks say what is missing.

After every change to the game, run `npm run app-files` in `tests/`. Installed Android apps then download the change by themselves.

There is nothing to install or build. Open `index.html` in a browser to play. The app in `project/` needs a web server, because browsers block `import` and `fetch` on local files.

## Author

Made by [Elsayed-Mohamed95](https://github.com/Elsayed-Mohamed95).

## No AI training

All rights reserved. You may not use this site, its lessons or its code to train, test or improve AI models, or copy them into a dataset for that purpose. See [LICENSE](LICENSE).
