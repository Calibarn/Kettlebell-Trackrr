// Verpflegung im Rennen (ab 1.16): bis 75 Min. unterwegs nichts; 75–150 Min. ein Gel alle 25 Min. (30–60 g/h), ab 150 Min. alle 20 Min.;
// keins in den letzten 20 Min.; Koffein bei etwa 60 % der Zeit, spätestens 40 Min. vor dem Ziel. Auffüllen ab 75 Min. am Vortag 7 g/kg,
// ab 150 Min. zwei Tage 8–10 g/kg – mit höchstens 80 kg gerechnet. Longruns ab 75 Min.: „Verpflegung üben“ – im Aufbau 10 Min. seltener
// als im Rennen, ab spezifisch wie im Rennen; Marathon schon in der Grundlage (20 Min. seltener).
const { test, expect } = require('./fixtures');

test('Plan: Gels nach Zeit und Tempo, Koffein, Mengen mit höchstens 80 kg', async ({ page }) => {
  const r = await page.evaluate(() => {
    const kg = v => { weights = v ? [{ date: localDay(), kg: v }] : []; };
    kg(123); const ten = fuelPlan(10, 3300), hm = fuelPlan(21.0975, 7200), m = fuelPlan(42.195, 15300), k15 = fuelPlan(15, 5100), edge = fuelPlan(12, 4500);
    kg(60); const light = fuelPlan(21.0975, 7200).carbs; kg(null); const none = fuelPlan(21.0975, 7200).carbs;
    return { ten, hm, m, k15, edge, light, none, bad: [fuelPlan(0, 3000), fuelPlan(10, null)] };
  });
  expect(r.ten).toMatchObject({ kind: 'short', gels: [], caf: null, carbs: null });
  // 2:00 h: Gels nach 25, 50, 75, 100 Min. bei 5:41 /km → km 4, 9, 13, 18; Koffein nach 75 Min. (60 % = 72)
  expect(r.hm).toMatchObject({ kind: 'mid', every: 25, gels: [4, 9, 13, 18], caf: 13, gph: 50, carbs: [560] });
  // 4:15 h: alle 20 Min., letztes 20 Min. vor dem Ziel, 8–10 g/kg mit 80 kg
  expect(r.m.kind).toBe('long');
  expect(r.m.gels).toHaveLength(11);
  expect(r.m.carbs).toEqual([640, 800]);
  expect(r.m.gph).toBeGreaterThanOrEqual(60);
  expect(r.m.caf).toBe(26);
  // 85 Min.: zwei Gels, Koffein spätestens 40 Min. vor dem Ziel
  expect(r.k15).toMatchObject({ gels: [4, 9], caf: 4 });
  // genau 75 Min. zählt schon als „mit Gel“
  expect(r.edge.kind).toBe('mid');
  expect(r.light).toEqual([420]);
  expect(r.none).toBeNull();
  expect(r.bad).toEqual([null, null]);
});

test.describe('mit Startseite', () => {
  test.use({ start: true });
  test('Rennplan zeigt die Verpflegung – am Vortag „Heute“, beim 10er ohne Gels', async ({ page }) => {
    await page.evaluate(() => {
      weights = [{ date: addDays(localDay(), -3), kg: 123 }]; persistWeight();
      results = [{ id: 'a', date: addDays(localDay(), -30), km: 10, time: 3300, dist: '10k' }]; persistResults();
      races = [{ id: 'h', name: 'Berliner Halbmarathon', date: addDays(localDay(), 1), dist: 'hm', prio: 'A', goal: 7140, km: null }]; persistRaces();
      showArea('start');
    });
    const fuel = page.locator('#raceplan .rpfuel');
    await expect(fuel).toContainText('Verpflegung');
    await expect(fuel).toContainText('Heute (Vortag): Kohlenhydrate auffüllen, ca. 560');
    await expect(fuel).toContainText(/4 Gels \(je ca\. 25 g\) bei km \d+, \d+, \d+, \d+/);
    await expect(fuel).toContainText('mit Koffein');
    await expect(fuel).toContainText('Waage 1–2 kg mehr');
    await page.evaluate(() => { races = [{ id: 't', name: 'Stadtlauf', date: addDays(localDay(), 3), dist: '10k', prio: 'A', goal: null, km: null }]; persistRaces(); renderStart(); });
    await expect(fuel).toContainText('Vortag: normal essen');
    await expect(fuel).toContainText('Unterwegs: nichts nötig');
    await expect(fuel).not.toContainText('Gels');
  });
});

test('Longrun: „Verpflegung üben“ ab 75 Min., erst seltener, dann wie im Rennen; Marathon schon in der Grundlage', async ({ page }) => {
  const r = await page.evaluate(() => {
    results = [{ id: 'a', date: addDays(localDay(), -30), km: 10, time: 3300, dist: '10k' }]; persistResults();
    const hm = { id: 'h', name: 'HM', date: addDays(localDay(), 70), dist: 'hm', prio: 'A', goal: null, km: null }, ten = Object.assign({}, hm, { id: 't', dist: '10k' }), m = Object.assign({}, hm, { id: 'm', dist: 'marathon', date: addDays(localDay(), 120) });
    const x = o => Object.assign({ week: weekStart(localDay()), target: hm, phase: 'build', long: 16 }, o);
    return { build: gelTest(x()), spec: gelTest(x({ phase: 'spec' })), taper: gelTest(x({ phase: 'taper' })), base: gelTest(x({ phase: 'base' })), recover: gelTest(x({ phase: 'recover' })),
      short: gelTest(x({ long: 8 })), ten: gelTest(x({ target: ten })), race: gelTest(x({ a: true })),
      mBase: gelTest(x({ target: m, phase: 'base', long: 20 })), mBuild: gelTest(x({ target: m, long: 24 })), mSpec: gelTest(x({ target: m, phase: 'spec', long: 28 })) };
  });
  expect(r.build).toBe('Verpflegung üben: alle 35 Min. ein Gel – im Rennen alle 25');
  expect(r.spec).toBe('Verpflegung üben: alle 25 Min. ein Gel, wie im Rennen');
  expect(r.taper).toBe(r.spec);
  expect([r.base, r.recover, r.short, r.ten, r.race]).toEqual(['', '', '', '', '']);
  expect(r.mBase).toBe('Verpflegung üben: alle 40 Min. ein Gel – im Rennen alle 20');
  expect(r.mBuild).toBe('Verpflegung üben: alle 30 Min. ein Gel – im Rennen alle 20');
  expect(r.mSpec).toBe('Verpflegung üben: alle 20 Min. ein Gel, wie im Rennen');
});

test('Longrun im Wochenplan trägt den Hinweis', async ({ page }) => {
  const found = await page.evaluate(() => {
    results = [{ id: 'a', date: addDays(localDay(), -30), km: 10, time: 3300, dist: '10k' }]; persistResults();
    runLog = [{ id: 'l', date: addDays(localDay(), -6), km: 15 }]; persistRunLog();
    races = [{ id: 'h', name: 'HM', date: addDays(localDay(), 84), dist: 'hm', prio: 'A', goal: null, km: null }]; persistRaces();
    profile.week.long = 0; persistProfile();
    return seasonPlan().weeks.filter(x => ['build', 'spec'].includes(x.phase)).map(x => (weekSchedule(x).find(i => i.kind === 'long') || {}).detail || '').filter(d => d.includes('Verpflegung üben')).length;
  });
  expect(found).toBeGreaterThan(0);
});
