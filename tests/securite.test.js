/* Un ami malveillant met du code dans ses données : il ne doit jamais s'exécuter. */
const { openApp, setUser, assert } = require('./lib');

const P = '<img src=x onerror="window.__xss=(window.__xss||0)+1">';
const Q = '" onfocus="window.__xss=99" autofocus x="';

module.exports = async function (browser) {
  const now = Date.now();
  const { page, errors } = await openApp(browser, {
    firebase: {
      'friends/me1': { f1: true },
      'users/f1': { name: P, bike: P, g: P, shared: { v1: { name: P, kind: P, energie: P, to: { me1: true } } } },
      'live/f1': { riding: true, name: P, eta: P, t: now, start: now, lat: 43.4, lon: 5.2, to: P, dest: P, veh: P, vk: P, speed: P, tlat: 43.5, tlon: 5.4, token: 'abc' + Q, loan: { owner: 'me1', name: P, vid: P } },
      ['requests/me1']: { ['r1' + Q]: { name: P } },
      'users/me1': { code: 'ABC123', name: 'Renan' }
    }
  });
  await setUser(page);
  for (const v of ['amis', 'amisadd', 'home', 'carte', 'plus']) {
    await page.evaluate((v) => { view = v; render(); }, v);
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => frInfo('f1'));
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ xss: window.__xss || 0, pieges: document.querySelectorAll('[onerror],[onfocus],img[src=x]').length }));
  assert.strictEqual(r.xss, 0, 'du code injecté a été exécuté');
  assert.strictEqual(r.pieges, 0, 'des balises piégées sont dans la page');
  assert.deepStrictEqual(errors, [], 'erreurs JS : ' + errors.join(' | '));
  await page.close();
  return 'aucune injection exécutée';
};
