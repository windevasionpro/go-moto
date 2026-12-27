/* Lance tous les tests : node tests/run.js — code de sortie 1 si un test échoue (le build GitHub s'arrête alors). */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
  let failed = 0;
  for (const f of files) {
    const t0 = Date.now();
    try {
      const msg = await require(path.join(__dirname, f))(browser);
      console.log('✅ ' + f + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s) — ' + msg);
    } catch (e) {
      failed++;
      console.log('❌ ' + f + ' — ' + (e && e.message));
    }
  }
  await browser.close();
  console.log(failed ? failed + ' test(s) en échec' : 'Tous les tests passent');
  process.exit(failed ? 1 : 0);
})();
