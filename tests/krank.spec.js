// Krank melden (ab 1.16) nach der Hals-Regel: nur oberhalb des Halses → locker und kurz, kein Tempo, Kraft leicht, keine Sauna;
// Fieber/Körper → kein Training. „Wieder gesund“ → lockerer Wiedereinstieg: nach Fieber so viele Tage wie krank (2–7), nach Erkältung
// halb so viele (1–3). Solange krank oder im Wiedereinstieg steigert der Plan den Umfang nicht.
// Verletzt: Bein → kein Laufen (Ausdauer ohne Laufen), Kraft ohne Beine, danach 3–14 Tage locker mit Schmerz-Check;
// Schulter/Arm/Rücken → Laufen bleibt, Kraft mit Miniband, danach 1–7 Tage leichte Kraft.
const { test, expect, setupQualityToday } = require('./fixtures');

test('Status: Phasen, Länge des Wiedereinstiegs, ungültige Daten', async ({ page }) => {
  const r = await page.evaluate(() => {
    const t = localDay(), d = n => addDays(t, n), st = sk => { profile.week.sick = sk; return sickState(); };
    const norm = sk => normProfile({ week: { sick: sk } }).week.sick;
    return {
      t,
      none: st(null), body: st({ from: d(-2), to: null, level: 'body' }), future: st({ from: d(1), to: null, level: 'body' }),
      // 4 Tage Fieber (bis gestern) → heute Tag 1 von 4 Wiedereinstieg
      ret1: st({ from: d(-4), to: d(-1), level: 'body' }), ret4: st({ from: d(-7), to: d(-4), level: 'body' }), over: st({ from: d(-8), to: d(-5), level: 'body' }),
      lens: [st({ from: d(-1), to: d(-1), level: 'body' }).of, st({ from: d(-21), to: d(-1), level: 'body' }).of,
        st({ from: d(-1), to: d(-1), level: 'neck' }).of, st({ from: d(-3), to: d(-1), level: 'neck' }).of, st({ from: d(-14), to: d(-1), level: 'neck' }).of,
        st({ from: d(-1), to: d(-1), level: 'leg' }).of, st({ from: d(-8), to: d(-1), level: 'leg' }).of, st({ from: d(-30), to: d(-1), level: 'leg' }).of,
        st({ from: d(-1), to: d(-1), level: 'upper' }).of, st({ from: d(-5), to: d(-1), level: 'upper' }).of, st({ from: d(-30), to: d(-1), level: 'upper' }).of],
      norm: [norm({ from: t, level: 'flu' }), norm({ from: t, to: d(-1), level: 'body' }), norm({ from: 'gestern', level: 'body' }), norm('krank'),
        norm({ from: t, level: 'neck', x: 1 }), norm({ from: d(-2), to: d(-1), level: 'body' }), norm({ from: t, level: 'leg' }).level, norm({ from: t, level: 'upper' }).level]
    };
  });
  expect(r.none).toBeNull();
  expect(r.body).toEqual({ phase: 'sick', level: 'body', day: 3 });
  expect(r.future).toBeNull();
  expect(r.ret1).toEqual({ phase: 'return', level: 'body', day: 1, of: 4 });
  expect(r.ret4).toEqual({ phase: 'return', level: 'body', day: 4, of: 4 });
  expect(r.over).toBeNull();
  expect(r.lens).toEqual([2, 7, 1, 2, 3, 3, 8, 14, 1, 3, 7]);
  expect(r.norm).toEqual([null, null, null, null, { from: r.t, to: null, level: 'neck' }, { from: addDaysNode(r.t, -2), to: addDaysNode(r.t, -1), level: 'body' }, 'leg', 'upper']);
});
function addDaysNode(day, n) { const x = new Date(day + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

test('Plan: Fieber → alles entfällt, Erkältung → locker und leicht, Wiedereinstieg → Longrun zwei Drittel, Umfang hält', async ({ page }) => {
  await setupQualityToday(page);
  const r = await page.evaluate(() => {
    const t = localDay(), wd = new Date(t + 'T12:00:00').getDay(), ws = weekStart(t);
    Object.assign(profile.week, { strength: [wd], strengthPlan: { [wd]: 'tabata' }, sauna: [wd] });
    runLog = [{ id: 'l2', date: addDays(ws, -13), km: 11 }, { id: 'l1', date: addDays(ws, -6), km: 12 }]; persistRunLog(); // Longrun-Basis
    const snap = () => {
      const w = seasonPlan().weeks[0], its = weekSchedule(w), q = its.find(i => i.kind === 'quality'), l = its.find(i => i.kind === 'long');
      const sk = profile.week.sick; profile.week.sick = null; const lBase = weekSchedule(w).find(i => i.kind === 'long'); profile.week.sick = sk;
      const today = todayItems();
      return { plan: dayPlan(wd), q: [q.title, !!q.easy, !!q.skip, !!q.sick], long: l && [l.km, !!l.skip], longBase: lBase && lBase.km, hold: !!w.painHold,
        kinds: today.map(i => i.kind), sauna: today.some(i => i.act === 'sauna'), sick: today.sick ? today.sick.phase : null };
    };
    const healthy = snap();
    // ganze Woche krank (ab Montag, offen) bzw. ganze Woche im Wiedereinstieg (10 Tage krank bis Sonntag davor → 7 Tage)
    profile.week.sick = { from: ws, to: null, level: 'neck' }; const neck = snap();
    profile.week.sick = { from: ws, to: null, level: 'body' }; const body = snap();
    profile.week.sick = { from: addDays(ws, -10), to: addDays(ws, -1), level: 'body' }; const ret = snap();
    profile.week.sick = null;
    return { healthy, neck, body, ret, light: LIGHT_PLANS };
  });
  expect(r.healthy.plan).toBe('tabata');
  expect(r.healthy.q).toEqual(['Qualität', false, false, false]);
  expect(r.healthy.hold).toBe(false);
  expect(r.healthy.sauna).toBe(true);
  expect(r.healthy.sick).toBeNull();
  // Erkältung: Qualität wird locker, Kraft leicht, keine Sauna, Umfang hält
  expect(r.neck.q).toEqual(['Locker laufen', true, false, false]);
  expect(r.light).toContain(r.neck.plan);
  expect(r.neck.sauna).toBe(false);
  expect(r.neck.hold).toBe(true);
  expect(r.neck.kinds).toContain('strength');
  expect(r.neck.sick).toBe('sick');
  // Fieber/Körper: nichts heute, alle Einheiten der Woche „krank – entfällt“
  expect(r.body.plan).toBeNull();
  expect(r.body.q.slice(2)).toEqual([true, true]);
  expect(r.body.long[1]).toBe(true);
  expect(r.body.kinds).toEqual([]);
  expect(r.body.sick).toBe('sick');
  // Wiedereinstieg: locker, Longrun etwa zwei Drittel, Kraft leicht, Sauna wieder erlaubt, Umfang hält
  expect(r.ret.q).toEqual(['Locker laufen', true, false, false]);
  expect(r.ret.long[0]).toBe(Math.round(r.ret.longBase * 2 / 3 * 2) / 2);
  expect(r.ret.long[0]).toBeLessThan(r.ret.longBase);
  expect(r.light).toContain(r.ret.plan);
  expect(r.ret.sauna).toBe(true);
  expect(r.ret.hold).toBe(true);
  expect(r.ret.sick).toBe('return');
});

test('Plan bei Verletzung: Bein → kein Laufen, Ersatz, Kraft ohne Beine, Schmerz-Check; Oberkörper → Laufen bleibt, Miniband', async ({ page }) => {
  await setupQualityToday(page);
  const r = await page.evaluate(() => {
    const t = localDay(), wd = new Date(t + 'T12:00:00').getDay(), ws = weekStart(t);
    Object.assign(profile.week, { strength: [wd], strengthPlan: { [wd]: 'tabata' }, sauna: [wd], mobility: [wd] });
    runLog = [{ id: 'l2', date: addDays(ws, -13), km: 11 }, { id: 'l1', date: addDays(ws, -6), km: 12 }]; persistRunLog();
    const snap = () => {
      const w = seasonPlan().weeks[0], its = weekSchedule(w), q = its.find(i => i.kind === 'quality'), l = its.find(i => i.kind === 'long'), today = todayItems();
      return { plan: dayPlan(wd), q: [q.title, !!q.easy, !!q.skip, !!q.injured], long: !!l.skip, hold: !!w.painHold, kinds: today.map(i => i.kind),
        inj: (today.find(i => i.key === 'inj') || {}).title || null, mob: (today.find(i => i.kind === 'mobility') || {}).detail || '', sauna: today.some(i => i.act === 'sauna'), pain: painOn() };
    };
    profile.week.sick = { from: ws, to: null, level: 'leg' }; const leg = snap();
    profile.week.sick = { from: addDays(ws, -10), to: addDays(ws, -1), level: 'leg' }; const legRet = snap();
    profile.week.sick = { from: ws, to: null, level: 'upper' }; const upperNoMini = snap();
    profile.kit.mini = true; const upper = snap();
    profile.week.sick = { from: addDays(ws, -14), to: addDays(ws, -1), level: 'upper' }; const upperRet = snap();
    profile.week.sick = null; profile.kit.mini = false;
    return { leg, legRet, upperNoMini, upper, upperRet, noLegs: NO_LEGS, light: LIGHT_PLANS };
  });
  // Bein: Läufe „verletzt – entfällt“, statt dessen Ausdauer ohne Laufen; Kraft ohne Beine; Mobility nur schmerzfrei; Umfang hält; Schmerz-Check an
  expect(r.leg.q).toEqual(['Qualität', false, true, true]);
  expect(r.leg.long).toBe(true);
  expect(r.noLegs).toContain(r.leg.plan);
  expect(r.leg.kinds).not.toContain('quality');
  expect(r.leg.kinds).toContain('strength');
  expect(r.leg.inj).toBe('Ausdauer ohne Laufen');
  expect(r.leg.mob).toContain('nur schmerzfrei');
  expect(r.leg.sauna).toBe(true);
  expect(r.leg.hold).toBe(true);
  expect(r.leg.pain).toBe(true);
  // danach locker wieder laufen, Kraft leicht, Schmerz-Check bleibt an
  expect(r.legRet.q).toEqual(['Locker laufen', true, false, false]);
  expect(r.legRet.inj).toBeNull();
  expect(r.light).toContain(r.legRet.plan);
  expect(r.legRet.hold).toBe(true);
  expect(r.legRet.pain).toBe(true);
  // Oberkörper: Laufen wie geplant, Umfang darf steigen; Kraft mit Miniband (ohne Miniband bleibt der Plan, der Hinweis sagt, was zu tun ist)
  expect(r.upperNoMini.q).toEqual(['Qualität', false, false, false]);
  expect(r.upperNoMini.plan).toBe('tabata');
  expect(r.upper.plan).toBe('mini');
  expect(r.upper.hold).toBe(false);
  expect(r.upper.pain).toBe(false);
  expect(r.upper.inj).toBeNull();
  expect(r.upperRet.q).toEqual(['Qualität', false, false, false]);
  expect(r.light).toContain(r.upperRet.plan);
});

test.describe('mit Startseite', () => {
  test.use({ start: true });
  test('Krank melden, Stufe wechseln, wieder gesund, Wiedereinstieg beenden', async ({ page }) => {
    await setupQualityToday(page);
    await page.evaluate(() => { profile.week.sick = null; persistProfile(); showArea('start'); });
    await expect(page.locator('#sickcard')).toHaveCount(0);
    await page.click('[data-sick="pick"]');
    await expect(page.locator('#sickpick')).toContainText('Hals-Regel');
    await page.click('[data-sick="cancel"]');
    await expect(page.locator('#sickpick')).toHaveCount(0);
    // nur Schnupfen: Qualität wird locker
    await page.click('[data-sick="pick"]'); await page.click('[data-sick="neck"]');
    await expect(page.locator('#toast')).toContainText('Nur locker und kurz');
    await expect(page.locator('#sickcard')).toContainText('Erkältet · Tag 1');
    await expect(page.locator('#startcontent')).toContainText('Locker laufen');
    await expect(page.locator('[data-sick="pick"]')).toHaveCount(0);
    // doch Fieber: heute Pause
    await page.click('#sickcard [data-sick="body"]');
    await expect(page.locator('#sickcard')).toContainText('Krank · Tag 1');
    await expect(page.locator('#startcontent')).toContainText('Heute Pause');
    await expect(page.locator('#startcontent')).not.toContainText('Locker laufen');
    expect(await page.evaluate(() => profile.week.sick)).toEqual({ from: await page.evaluate(() => localDay()), to: null, level: 'body' });
    // Laufen zeigt den Hinweis
    await page.evaluate(() => showArea('laufen'));
    await expect(page.locator('#sickplan')).toContainText('kein Training');
    await page.evaluate(() => showArea('start'));
    // am selben Tag „wieder gesund“ = Versehen: kein Wiedereinstieg
    await page.click('#sickcard [data-sick="well"]');
    expect(await page.evaluate(() => profile.week.sick)).toBeNull();
    await expect(page.locator('#sickcard')).toHaveCount(0);
    // seit 3 Tagen krank, heute wieder gesund → 3 Tage Wiedereinstieg ab heute
    await page.evaluate(() => { profile.week.sick = { from: addDays(localDay(), -3), to: null, level: 'body' }; persistProfile(); renderStart(); });
    await expect(page.locator('#sickcard')).toContainText('Krank · Tag 4');
    await page.click('#sickcard [data-sick="well"]');
    await expect(page.locator('#toast')).toContainText('Jetzt 3 Tage locker wieder einsteigen');
    expect(await page.evaluate(() => profile.week.sick.to === addDays(localDay(), -1))).toBe(true);
    await expect(page.locator('#sickcard')).toContainText('Wieder einsteigen');
    await expect(page.locator('#sickcard')).toContainText('Tag 1 von 3');
    await expect(page.locator('#startcontent')).toContainText('Wiedereinstieg: kein Tempo');
    // nach dem Neuladen noch da
    await page.reload();
    await expect(page.locator('#sickcard')).toContainText('Tag 1 von 3');
    // „Wieder voll dabei“ beendet den Wiedereinstieg
    await page.click('#sickcard [data-sick="done"]');
    expect(await page.evaluate(() => profile.week.sick)).toBeNull();
    await expect(page.locator('#sickcard')).toHaveCount(0);
    await expect(page.locator('[data-sick="pick"]')).toHaveCount(1);
    // verletzt am Bein: Lauf raus, Ersatz rein; Wechsel zu Oberkörper zählt die Tage weiter, zu krank beginnt neu
    await page.click('[data-sick="pick"]'); await page.click('[data-sick="leg"]');
    await expect(page.locator('#sickcard')).toContainText('Verletzt · Bein · Tag 1');
    await expect(page.locator('#sickcard')).toContainText('20 × einbeiniges Wadenheben');
    await expect(page.locator('#startcontent')).toContainText('Heute dran · verletzt');
    await expect(page.locator('#startcontent')).toContainText('Ausdauer ohne Laufen');
    await expect(page.locator('#startcontent')).not.toContainText('Locker laufen');
    await page.evaluate(() => { profile.week.sick.from = addDays(localDay(), -2); persistProfile(); renderStart(); });
    await page.click('#sickcard [data-sick="pick"]'); await page.click('#sickpick [data-sick="upper"]');
    await expect(page.locator('#sickcard')).toContainText('Verletzt · Oberkörper · Tag 3');
    await expect(page.locator('#startcontent')).not.toContainText('Ausdauer ohne Laufen');
    await page.click('#sickcard [data-sick="pick"]'); await page.click('#sickpick [data-sick="neck"]');
    await expect(page.locator('#sickcard')).toContainText('Erkältet · Tag 1');
    // wieder fit nach 3 Tagen Bein → 3 Tage locker wieder laufen
    await page.evaluate(() => { profile.week.sick = { from: addDays(localDay(), -3), to: null, level: 'leg' }; persistProfile(); renderStart(); });
    await page.click('#sickcard [data-sick="well"]');
    await expect(page.locator('#sickcard')).toContainText('Wieder laufen');
    await expect(page.locator('#sickcard')).toContainText('Tag 1 von 3');
    await expect(page.locator('#sickcard [data-sick="pick"]')).toHaveText('Wieder Beschwerden');
  });
});
