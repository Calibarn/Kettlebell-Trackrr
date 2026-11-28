// Trail und Dunkelheit (ab 1.13): je Rennen Straße oder Trail (mit Höhenmetern) und hell oder im Dunkeln.
// Wer aufpassen muss, ist langsamer: realistische Zeit als Bereich – Trail über km-effort (100 Hm = 1 km) plus bis zu 10 % Untergrund,
// im Dunkeln auf dem Trail noch einmal 10–20 %, auf der Straße bis zu 5 %. Trail-Ergebnisse zählen nicht für die Tempos.
const { test, expect } = require('./fixtures');

async function setup(page, race = null) {
  await page.clock.setFixedTime(new Date('2026-11-28T10:00:00+01:00'));
  await page.reload();
  await page.evaluate(race => {
    results = [{ id: 'a', date: '2026-10-10', km: 10, time: 3000, dist: '10k' }]; persistResults();
    races = race ? [race] : []; persistRaces();
    Object.assign(profile.week, { runner: 'runner', quality: 2, long: 0, group: null, extras: [], strength: [], mobility: [], sauna: [] }); persistProfile();
  }, race);
}

test('realistische Zeit: Trail mit Höhenmetern, im Dunkeln langsamer – auf der Straße im Dunkeln nur etwas', async ({ page }) => {
  await setup(page);
  const r = await page.evaluate(() => {
    const t = (km, hm) => riegel(3000, 10, km + hm / 100), base = { id: 'x', name: 'X', date: '2026-11-29', dist: '10k', prio: 'A', goal: null, km: 11 };
    const p = o => racePred(Object.assign({}, base, o)).map(Math.round);
    return {
      road: p({}), trail: p({ trail: true, hm: 120 }), trailNoHm: p({ trail: true }), dark: p({ trail: true, hm: 120, dark: true }), roadDark: p({ dark: true }),
      exp: { road: Math.round(t(11, 0)), trail: [Math.round(t(11, 120)), Math.round(t(11, 120) * 1.1)], trailNoHm: [Math.round(t(11, 0)), Math.round(t(11, 0) * 1.1)], dark: [Math.round(t(11, 120) * 1.1), Math.round(t(11, 120) * 1.1 * 1.2)], roadDark: [Math.round(t(11, 0)), Math.round(t(11, 0) * 1.05)] },
      label: raceLabel(Object.assign({}, base, { trail: true, hm: 120, dark: true })),
      why: trailWhy(Object.assign({}, base, { trail: true, hm: 120, dark: true }))
    };
  });
  expect(r.road).toEqual([r.exp.road, r.exp.road]); // Straße bei Tageslicht wie bisher
  expect(await page.evaluate(() => [predText([3700, 4070]), predText([3300, 3540]), predText([3300, 3900]), predText([3000.4, 3000.4]) === hms(3000)])).toEqual(['1:02–1:08 h', '55–59 Min.', '55 Min. – 1:05 h', true]);
  expect(r.trail).toEqual(r.exp.trail);
  expect(r.trailNoHm).toEqual(r.exp.trailNoHm);
  expect(r.dark).toEqual(r.exp.dark);
  expect(r.roadDark).toEqual(r.exp.roadDark);
  expect(r.label).toBe('11 km · Trail · 120 Hm · im Dunkeln');
  expect(r.why).toBe('11 km mit 120 Hm zählen wie 12,2 km auf der Straße, dazu bis zu 10\u00a0% für den Untergrund. Im Dunkeln mit Stirnlampe noch einmal 10–20\u00a0% dazu.');
  // gespeichert wird nur, was gültig ist
  expect(await page.evaluate(() => [
    validRace({ id: 'a', name: 'A', date: '2026-11-29', dist: '10k', prio: 'A', trail: true, hm: 120, dark: true }),
    validRace({ id: 'a', name: 'A', date: '2026-11-29', dist: '10k', prio: 'A', trail: 'ja' }),
    validRace({ id: 'a', name: 'A', date: '2026-11-29', dist: '10k', prio: 'A', trail: true, hm: -5 })
  ])).toEqual([true, false, false]);
});

test('Formular: Trail und Dunkel wählen, Höhenmeter eintragen – die realistische Zeit steht gleich darunter', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { showArea('laufen'); runView.tab = 'rennen'; renderRun(); });
  await expect(page.locator('#racehmfield')).toBeHidden();
  await page.fill('#racename', 'Herbstwaldlauf');
  await page.fill('#racedate', '2026-11-29');
  await page.selectOption('#racedist', 'custom');
  await page.fill('#racekm', '11');
  await page.selectOption('#racesurf', 'trail');
  await expect(page.locator('#racehmfield')).toBeVisible();
  await expect(page.locator('#racetrailinfo')).toContainText('Ohne Höhenmeter nur mit Aufschlag für den Untergrund');
  await page.fill('#racehm', '120');
  await expect(page.locator('#racetrailinfo')).toContainText(/^Realistisch ca\. 1:0\d–1:\d\d h\. 11 km mit 120 Hm zählen wie 12,2 km auf der Straße/);
  await page.selectOption('#racedark', 'dark');
  await expect(page.locator('#racetrailinfo')).toContainText('Im Dunkeln mit Stirnlampe noch einmal 10–20\u00a0% dazu.');
  // Höhenmeter müssen eine ganze Zahl sein
  await page.fill('#racehm', '12,5');
  await page.click('#racesave');
  await expect(page.locator('#racehm')).toHaveAttribute('aria-invalid', 'true');
  await page.fill('#racehm', '120');
  await page.click('#racesave');
  expect(await page.evaluate(() => races.map(r => [r.name, r.km, r.trail, r.hm, r.dark]))).toEqual([['Herbstwaldlauf', 11, true, 120, true]]);
  await expect(page.locator('#racelist')).toContainText('11 km · Trail · 120 Hm · im Dunkeln');
  // beim Bearbeiten wieder ausgewählt; zurück auf Straße und hell
  await page.click('#racelist [data-raceedit]');
  await expect(page.locator('#racesurf')).toHaveValue('trail');
  await expect(page.locator('#racehm')).toHaveValue('120');
  await page.selectOption('#racesurf', 'road');
  await page.selectOption('#racedark', '');
  await expect(page.locator('#racetrailinfo')).toBeHidden();
  await page.click('#racesave');
  expect(await page.evaluate(() => races.map(r => [r.trail, r.hm, r.dark]))).toEqual([[undefined, undefined, undefined]]);
});

test.describe('mit Startseite', () => {
  test.use({ start: true });
  test('Rennplan: Trail mit Bereich, Pulsgrenzen statt Tempo und „lieber langsamer“; Straße im Dunkeln auf das langsame Ende', async ({ page }) => {
    await setup(page, { id: 'h', name: 'Herbstwaldlauf', date: '2026-11-29', dist: '10k', prio: 'A', goal: null, km: 11, trail: true, hm: 120, dark: true });
    await page.evaluate(() => { profile.hr = Object.assign({}, profile.hr, { z: [120, 135, 150, 165, 180] }); persistProfile(); showArea('start'); });
    const card = page.locator('#raceplan');
    await expect(card.locator('.rphead')).toContainText(/^Realistisch 1:\d\d–1:\d\d h · 11 km mit 120 Hm/);
    await expect(card.locator('.rphead')).toContainText('Bergab und im Dunkeln: kurze Schritte, Blick 3–5 m voraus – lieber eine Minute verlieren als umknicken.');
    await expect(card.locator('.rpsegs li').first()).toContainText('nach Gefühl');
    await expect(card.locator('.rpsegs')).toContainText('Puls ≤');
    // Straße im Dunkeln: Tempo-Plan auf das langsame Ende (5 % mehr)
    const r = await page.evaluate(() => { races[0] = Object.assign({}, races[0], { trail: undefined, hm: undefined }); delete races[0].trail; delete races[0].hm; const p = racePlan(races[0]); return [Math.round(p.time), Math.round(riegel(3000, 10, 11) * 1.05)]; });
    expect(r[0]).toBe(r[1]);
  });
});

test('Trail-Ergebnis: eigene Gruppe bei den Bestzeiten, zählt nicht für die Tempos', async ({ page }) => {
  await setup(page, { id: 'h', name: 'Herbstwaldlauf', date: '2026-11-22', dist: '10k', prio: 'B', goal: null, km: 11, trail: true, hm: 120 });
  const r = await page.evaluate(() => {
    const before = trainingPaces().ref.t10;
    // schneller als die Straßenzeit – zählt trotzdem nicht (sonst würde sie die Tempos verschieben)
    storeResult({ id: 't', date: '2026-11-22', km: 11, time: 3100, dist: null, name: 'Herbstwaldlauf', race: 'h', trail: true });
    return { before, after: trainingPaces().ref.t10, group: resultGroup(results.find(x => x.id === 't')), label: groupLabel('tr11'), valid: validResult(results.find(x => x.id === 't')) };
  });
  expect(r.after).toBe(r.before);
  expect(r.group).toBe('tr11');
  expect(r.label).toBe('Trail 11 km');
  expect(r.valid).toBe(true);
});
