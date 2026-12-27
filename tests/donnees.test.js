/* RGPD : santé gardée sur le téléphone, lien de suivi vidé, suppression complète du compte, alerte batterie. */
const { openApp, setUser, assert, sleep } = require('./lib');

module.exports = async function (browser) {
  const { page, errors } = await openApp(browser, {
    firebase: { 'friends/me1': { f1: true }, 'requests/me1': { r9: { name: 'X' } }, 'users/me1': { code: 'ABC123', name: 'Renan' } }
  });
  await setUser(page, { myTrackers: ['tokA'] });
  await page.evaluate(() => { S.medical.sang = 'A+'; save(); });
  await sleep(2000);
  await page.evaluate(() => save());
  await sleep(2500);
  const cloud = () => page.evaluate(() => { const s = __ops.filter((o) => o[0] === 'set' && o[1] === 'data/me1').pop(); return s ? JSON.parse(s[2].json).medical : 'rien'; });
  assert.strictEqual(await cloud(), undefined, 'les infos santé sont parties dans le cloud');
  await page.evaluate(() => { S.syncHealth = true; save(); });
  await sleep(2500);
  assert.strictEqual((await cloud()).sang, 'A+', 'option santé cloud inactive');

  /* fin de partage : plus aucune position dans le lien */
  await page.evaluate(() => { S.liveToken = 'tokC'; Social.stopLive(); });
  await sleep(200);
  const tr = await page.evaluate(() => __ops.filter((o) => o[1] === 'trackers/tokC').map((o) => o[2]));
  assert.ok(tr.length && tr.every((v) => v.lat === undefined && v.p === undefined && v.active === false), 'le lien garde des positions');

  /* suppression : mauvais mot de passe = rien n'est effacé ; bon = tout part */
  await page.evaluate(() => { view = 'delacc'; render(); });
  await page.fill('#delpw', 'mauvais');
  await page.click('[data-a="wipego"]');
  await sleep(400);
  assert.ok(!(await page.evaluate(() => __ops.some((o) => o[0] === 'deleteUser'))), 'compte supprimé avec un mauvais mot de passe');
  await page.evaluate(() => { __ops.length = 0; });
  await page.fill('#delpw', 'bon');
  await page.click('[data-a="wipego"]');
  await sleep(800);
  const ops = await page.evaluate(() => __ops.map((o) => o[0] + ' ' + (o[1] || '')));
  for (const need of ['remove friends/f1/me1', 'remove requests/me1/r9', 'remove trackers/tokA', 'remove codes/ABC123', 'remove live/me1', 'remove data/me1', 'remove users/me1', 'deleteUser '])
    assert.ok(ops.includes(need), 'suppression incomplète : ' + need);
  assert.strictEqual(await page.evaluate(() => S.account), null, 'données locales non effacées');

  /* alerte batterie : activée avec SMS, coupée à la fin */
  const log = await page.evaluate(async () => {
    const log = [];
    window.N = { setBatteryAlert: (p) => log.push(p), startTrack: () => {}, stopTrack: () => '{}', cancelTripAlarm: () => {}, sendSms: () => true, hasSmsPermission: () => true, startTripAlarm: () => {} };
    window.geo = () => Promise.resolve({ lat: 43.4, lon: 5.2 });
    window.navGo = () => {};
    S.mode = 'user'; S.onboarded = true; S.introDone = true; S.contacts = [{ name: 'M', phone: '0611' }]; S.smsDefault = true;
    startTrip('free', true);
    await new Promise((r) => setTimeout(r, 1500));
    endTrip(true);
    return log;
  });
  assert.deepStrictEqual(log, ['0611', ''], 'alerte batterie mal branchée');

  assert.deepStrictEqual(errors, [], 'erreurs JS : ' + errors.join(' | '));
  await page.close();
  return 'santé locale, lien vidé, suppression complète, batterie';
};
