/* Toucher la carte, étapes, balade libre, départ sans véhicule. */
const { openApp, setUser, assert, sleep } = require('./lib');

const routes = {
  'geopf.fr/geocodage/reverse': { features: [{ properties: { label: 'Lançon-Provence, 13680' } }] },
  'router.project-osrm.org': { routes: [{ duration: 3000, distance: 52000, geometry: { coordinates: [[5.2, 43.4], [5.45, 43.53]] } }] }
};

module.exports = async function (browser) {
  const { page, errors } = await openApp(browser, { routes });
  await setUser(page, { navApp: 'waze' });
  await page.evaluate(() => { window.__nav = []; window.navGo = (a, b, l) => window.__nav.push(l); });

  /* 1. point sur la carte -> « Y aller » */
  await page.evaluate(() => { view = 'carte'; render(); });
  await sleep(1200);
  await page.mouse.click(250, 300);
  await sleep(600);
  assert.ok((await page.textContent('#msheet')).includes('Lançon'), 'adresse du point non affichée');
  await page.click('[data-a="ptgo"]');
  await sleep(800);
  assert.strictEqual(await page.evaluate(() => S.addr.other.label), 'Lançon-Provence, 13680');

  /* 2. une étape, puis départ, puis « Faite » */
  await page.evaluate(() => { S.addr.other = { label: 'Aix-en-Provence', lat: 43.53, lon: 5.45 }; window._destFresh = true; view = 'carte'; render(); });
  await sleep(1200);
  await page.mouse.click(120, 250);
  await sleep(600);
  await page.click('[data-a="ptstop"]');
  await sleep(1200);
  assert.strictEqual(await page.evaluate(() => S.stops.length), 1, 'étape non ajoutée');
  await page.click('#msheet .big2');
  await sleep(2500);
  assert.strictEqual(await page.evaluate(() => S.current.stops.length), 1, 'étape absente du trajet');
  assert.ok(await page.$('[data-a="stopdone"]'), 'pas de bouton « Faite »');
  await page.click('[data-a="stopdone"]');
  await sleep(600);
  await page.evaluate(() => endTrip(true));
  await sleep(500);
  assert.deepStrictEqual(await page.evaluate(() => S.trips[0].stops), ['Lançon-Provence']);

  /* 3. balade libre sans véhicule : aucun km ajouté à la moto, pas de navigation */
  const km0 = await page.evaluate(() => S.bike.km);
  await page.evaluate(() => { window.__nav = []; window._destFresh = false; view = 'carte'; render(); });
  await sleep(1000);
  await page.click('[data-a="freeride"]');
  await sleep(300);
  await page.click('[data-a="picknone"]');
  await page.click('#msheet .big2');
  await sleep(2500);
  const cur = await page.evaluate(() => ({ dest: S.current.dest, kind: tripKind(), nav: window.__nav.length }));
  assert.deepStrictEqual(cur, { dest: 'free', kind: 'none', nav: 0 });
  await page.evaluate(() => endTrip(true));
  await sleep(500);
  const t = await page.evaluate(() => ({ free: S.trips[0].free, ico: S.trips[0].ico, km: S.bike.km }));
  assert.deepStrictEqual(t, { free: true, ico: '📍', km: km0 });

  assert.deepStrictEqual(errors, [], 'erreurs JS : ' + errors.join(' | '));
  await page.close();
  return 'point, étapes, balade libre, sans véhicule';
};
