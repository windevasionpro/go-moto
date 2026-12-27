/* Chaque écran de l'appli s'affiche sans erreur JavaScript. */
const { openApp, setUser, assert } = require('./lib');

module.exports = async function (browser) {
  const { page, errors } = await openApp(browser);
  await setUser(page, { garage: [{ bike: { kind: 'auto', carro: 'van', vid: 'v2', marque: 'Volkswagen', modele: 'Transporter', km: 142300 }, entretien: [], factures: [], dates: {} }] });
  const views = await page.evaluate(() => Object.keys(VIEWS));
  const steps = await page.evaluate(() => STEPS.length);
  for (const v of views) {
    await page.evaluate((v) => { view = v; render(); }, v);
    await page.waitForTimeout(150);
    const html = await page.evaluate(() => document.getElementById('app').innerHTML.length);
    assert.ok(html > 50, 'écran vide : ' + v);
  }
  for (let i = 0; i < steps; i++) {
    await page.evaluate((i) => { S.onboarded = false; editFrom = null; step = i; view = 'onb'; render(); }, i);
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => { S.mode = null; S.account = null; view = 'auth'; render(); });
  await page.waitForTimeout(200);
  assert.deepStrictEqual(errors, [], 'erreurs JS : ' + errors.join(' | '));
  await page.close();
  return views.length + ' écrans + ' + steps + ' étapes du profil';
};
