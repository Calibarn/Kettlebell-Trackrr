// Belastung (ab 1.15, sportwissenschaftliche Prüfung): Satzpause statt Gesamtzeit im Sätze-Plan, Waden bis 25, schwerste Kugel → Gym,
// harte Kurse erkennen, harte Einheiten zählen, Ruhetag, Beine nicht neben Kursen, Rotation ohne Beine vor dem Longrun, Tapering 40–60 %.
const { test, expect, forward } = require('./fixtures');

test('Sätze-Plan: keine Gesamtzeit, nach jedem Satz die Satzpause – Kraft 90 Sek., Waden 45 Sek., EMOM ohne', async ({ page }) => {
  await page.click('[data-plan="run"]');
  const head = page.locator('#worklist .header');
  await expect(head.nth(0)).toHaveText('Kraft · 3 Sätze · 90 Sek. Pause');
  await expect(head.nth(1)).toHaveText('Waden · 3 Sätze · 45 Sek. Pause');
  await expect(head.nth(2)).toHaveText('Läufer-Block · 2 Runden · 45 Sek. Pause');
  await expect(head.nth(3)).toHaveText('Finisher · EMOM 3 Minuten');
  await expect(page.locator('#workoutname')).toContainText('ca. 29 Min.');
  // vor dem Start (Nachtragen) startet keine Pause
  await page.fill('[data-slot="split"][data-idx="0"]', '12');
  expect(await page.evaluate(() => rest)).toBeNull();
  await page.click('#btnMain'); await page.click('#btnNext');
  await expect(page.locator('#phase-badge')).toHaveText('Kraft');
  await expect(page.locator('#timer')).toHaveText('–:–');
  await expect(page.locator('#btnDone')).toHaveText('⏱ Satzpause');
  await page.fill('[data-slot="split"][data-idx="1"]', '12');
  await expect(page.locator('#phase-badge')).toHaveText('Satzpause');
  await expect(page.locator('#btnDone')).toHaveText('Pause beenden');
  expect(await page.evaluate(() => rest.secs)).toBe(90);
  // Korrigieren startet keine neue Pause
  await forward(page, 30);
  await page.fill('[data-slot="split"][data-idx="1"]', '13');
  expect(await page.evaluate(() => Math.round(restLeft()))).toBe(60);
  await forward(page, 61);
  expect(await page.evaluate(() => rest)).toBeNull();
  await expect.poll(() => page.evaluate(() => __spoken.at(-1) && __spoken.at(-1).text)).toBe('Pause vorbei. Nächster Satz.');
  await expect(page.locator('#phase-badge')).toHaveText('Kraft');
  // Waden: 45 Sek.; „Pause beenden“ beendet sie sofort
  await page.fill('[data-slot="calf"][data-idx="0"]', '20');
  expect(await page.evaluate(() => rest.secs)).toBe(45);
  await page.click('#btnDone');
  expect(await page.evaluate(() => rest)).toBeNull();
  // von Hand: zuletzt genutzte Pause
  await page.click('#btnDone');
  expect(await page.evaluate(() => rest.secs)).toBe(45);
  // keine Gesamtzeit: auch nach einer Stunde bleibt der Kraftteil offen
  await forward(page, 3600);
  expect(await page.evaluate(() => phase)).toBe(1);
  // EMOM-Finisher: eigene Uhr, keine Satzpause
  await page.click('#emomstart');
  expect(await page.evaluate(() => rest)).toBeNull();
  await page.fill('[data-slot="swing"][data-idx="0"]', '12');
  expect(await page.evaluate(() => rest)).toBeNull();
  // Weiter zum Cooldown von Hand
  await page.click('#btnNext');
  expect(await page.evaluate(() => phase)).toBe(2);
});

test('Waden bis 25, schwerste eigene Kugel erreicht: Gym oder schwerere Kugel statt „Mehr Gewicht“', async ({ page }) => {
  const adv = () => page.evaluate(() => {
    setPlan('run'); const ex = exList(), i = ex.findIndex(x => x.slot.id === 'calf'), row = ex.findIndex(x => x.slot.id === 'row');
    const e = { v: 3, id: 'z', date: localDay(), plan: 'run', mode: 'sets', total: 1, cfg: ex.map(x => x.cfg), names: ex.map(x => x.name), stages: PLANS.run.slots.map(sl => stageOf('run', sl) || ''), units: [],
      sets: ex.map(x => Array(x.slot.sets).fill(x.slot.id === 'calf' ? 25 : 15)) };
    const a = setsAdvice(e, i), b = setsAdvice(e, row); return [a && a.text, b && b.text, ex[i].reps];
  });
  await page.evaluate(() => { gear = { kb: true, band: true, bw: true, db: false }; store(KEYS.gear, gear); });
  let [calf, row, reps] = await adv();
  expect(reps).toBe('12–25 je Seite');
  expect(calf).toBe('3 Sek. absenken und schwer im Gym (Geräte oder Hanteln) – oder eine schwerere Kugel. Zu Hause geht’s nicht schwerer.');
  expect(row).toMatch(/^Nächste Stufe/); // erst die Stufen
  // mit einer schwereren Kugel im Profil: wieder „Mehr Gewicht“
  await page.evaluate(() => { profile.kit.kb = [12, 16]; persistProfile(); });
  [calf] = await adv();
  expect(calf).toBe('Mehr Gewicht oder 3 Sek. absenken');
});

test('Woche: harte Kurse erkennen, harte Einheiten zählen, Ruhetag, Beine nicht neben Kursen', async ({ page }) => {
  // Woche wie im Export vom 17.11.: jeden Tag Kraft, Do/Fr/Sa Kurse, So Longrun, Mo Qualität
  await page.evaluate(() => {
    Object.assign(profile.week, { runner: 'runner', quality: 1, long: 0, group: 3, extras: [{ d: 2, type: 'other', name: 'Laufgruppe' }], strength: [0, 1, 2, 3, 4, 5, 6],
      strengthPlan: { 1: 'sun', 3: 'wed', 4: 'gym', 5: 'gym', 6: 'gym' }, gymNames: { 4: 'FullBody', 5: 'Hyrox', 6: 'FullBody' }, gymHard: [], mobility: [], sauna: [] });
    persistProfile(); renderProfile(); showArea('profil');
  });
  const has = async s => (await page.evaluate(() => weekWarnings())).some(t => t.startsWith(s));
  expect(await has('Hyrox am Freitag ist nicht als hart markiert')).toBe(true);
  expect(await has('Kein Ruhetag: an allen 7 Tagen Training')).toBe(true);
  expect(await has('Ganzkörper am Mittwoch direkt neben FullBody (Donnerstag)')).toBe(true);
  expect(await has('Oberkörper am Montag')).toBe(false); // Oberkörper ist ok
  expect(await has('FullBody (Do) und FullBody (Fr)')).toBe(false); // nur mit einem harten Kurs
  // neuer Kursname mit „Hyrox“ → gleich hart
  await page.evaluate(() => { const i = document.querySelector('[data-wkgym="5"]'); i.value = 'Hyrox Training'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(await page.evaluate(() => profile.week.gymHard)).toEqual([5]);
  expect(await has('Hyrox Training am Freitag ist nicht als hart markiert')).toBe(false);
  expect(await has('FullBody (Do) und Hyrox Training (Fr) direkt hintereinander, einer davon hart')).toBe(true);
  expect(await has('Hyrox Training (Fr) und FullBody (Sa) direkt hintereinander')).toBe(true);
  // Longrun am Sonntag nach hartem Samstag
  expect(await has('Longrun am Sonntag direkt nach hartem Training')).toBe(false);
  await page.evaluate(() => { profile.week.gymHard = [5, 6]; persistProfile(); });
  expect(await has('Longrun am Sonntag direkt nach hartem Training (FullBody, Samstag)')).toBe(true);
  const long = await page.evaluate(() => { races = [{ id: 'h', name: 'H', date: '2027-09-05', dist: 'hm', prio: 'A' }]; persistRaces(); return weekSchedule(seasonPlan('2027-01-04', { L0: 12, W0: 25 }).weeks[0]).find(i => i.kind === 'long'); });
  expect(long.detail).toContain('gestern FullBody (hart) – bewusst locker, notfalls kürzer');
  // harte Einheiten: Qualität, Hyrox, FullBody (hart), Tabata am Dienstag → 4
  expect(await has('4 harte Einheiten pro Woche')).toBe(false);
  await page.evaluate(() => { profile.week.strengthPlan[2] = 'tabata'; persistProfile(); });
  expect(await has('4 harte Einheiten pro Woche (Qualität, Hyrox Training, FullBody, Tabata)')).toBe(true);
  // Ruhetag am Mittwoch: Warnung weg
  await page.evaluate(() => { profile.week.strength = [0, 1, 2, 4, 5, 6]; profile.week.group = null; persistProfile(); });
  expect(await has('Kein Ruhetag')).toBe(false);
});

test('Wechselnd: keine Beine am Tag vor dem Longrun und direkt neben einem Kurs', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T10:00:00+01:00'));
  await page.reload();
  const r = await page.evaluate(() => {
    races = []; persistRaces(); saved = [];
    // Qualität Di, Longrun So; Kraft wechselnd Mo, Do, Sa; Kurs am Mi
    Object.assign(profile.week, { runner: 'runner', quality: 2, long: 0, group: null, extras: [], strength: [1, 3, 4, 6], strengthPlan: { 1: 'rot', 3: 'gym', 4: 'rot', 6: 'rot' }, gymNames: { 3: 'FullBody' }, gymHard: [], mobility: [], sauna: [] });
    persistProfile();
    return [1, 4, 6].map(wd => dayPlan(wd, addDays('2026-12-07', dayIdx(wd))));
  });
  // Mo: vor der Qualität am Di → ohne Beine; Do: nach dem Kurs am Mi → ohne Beine; Sa: vor dem Longrun → ohne Beine
  expect(r.every(pk => ['sun', 'core', 'sitcore', 'standcore', 'office'].includes(pk)), r.join()).toBe(true);
});

test('Tapering: im Schnitt 40–60 % weniger, Rennwoche mit dem Rennen', async ({ page }) => {
  const r = await page.evaluate(() => {
    const run = (dist, date) => { races = [{ id: 'x', name: 'X', date, dist, prio: 'A', goal: null, km: null }]; const S = seasonPlan('2026-11-30', { L0: 15, W0: 40 }); const t = S.weeks.filter(x => x.phase === 'taper'); const peak = Math.max(...S.weeks.filter(x => !x.a && x.phase !== 'taper').map(x => x.km)); return { peak, taper: t.map(x => Math.round((x.km - (x.a ? raceKm(x.a) : 0)) / peak * 100)), race: Math.round(t.at(-1).km) }; };
    return { hm: run('hm', '2027-04-04'), m: run('marathon', '2027-06-06'), k10: run('10k', '2027-03-07') };
  });
  expect(r.hm.taper).toEqual([70, 40]);
  expect(r.m.taper).toEqual([75, 60, 40]);
  expect(r.k10.taper).toEqual([50]);
  expect(r.m.race).toBeGreaterThan(42); // vorher „Woche 25 km“ in der Marathon-Rennwoche
  await page.evaluate(() => {
    runLog = []; for (let i = 1; i <= 28; i += 2) runLog.push({ id: 'r' + i, date: addDays(localDay(), -i), km: i % 7 === 1 ? 12 : 7 }); persistRunLog();
    showArea('laufen'); runView.tab = 'woche'; renderRun();
  });
  await expect(page.locator('.planweek.race')).toContainText('mit Rennen');
});

test.describe('mit Startseite', () => {
  test.use({ start: true });
  test('Startseite: Antippen der Einheit öffnet die Detailansicht – Mobility-Routine, Kraft-Plan, Laufplan – ohne zu starten', async ({ page }) => {
    await page.evaluate(() => {
      const wd = new Date(localDay() + 'T12:00:00').getDay();
      Object.assign(profile.week, { runner: 'runner', quality: wd, long: null, group: null, extras: [], strength: [wd], strengthPlan: { [wd]: 'sun' }, mobility: [wd], mobilityPlan: { [wd]: 'hocke' }, sauna: [] });
      persistProfile(); mobView.tab = 'laeufer'; showArea('start');
    });
    const row = t => page.locator('#startcontent [data-startdetail]').filter({ hasText: t });
    await row('Tiefe Hocke').locator('b').first().click();
    await expect(page.locator('#area-mobility')).toBeVisible();
    expect(await page.evaluate(() => [mobView.tab, mobView.alltag, typeof rt === 'undefined' || rt === null])).toEqual(['alltag', 'hocke', true]);
    await expect(page.locator('#mobcontent')).toContainText('Tiefe Hocke');
    await page.evaluate(() => showArea('start'));
    await row('Oberkörper').locator('b').first().click();
    await expect(page.locator('#area-kraft')).toBeVisible();
    expect(await page.evaluate(() => [plan, running])).toEqual(['sun', false]);
    await page.evaluate(() => showArea('start'));
    await row('Qualität').locator('b').first().click();
    await expect(page.locator('#area-laufen')).toBeVisible();
    expect(await page.evaluate(() => runView.tab)).toBe('woche');
  });
});

test('Prognose: Exponent je Distanz, aktuelles langes Ergebnis zählt; Longrun höchstens halbe Woche; fester Beinplan im Tapering ohne Beine', async ({ page }) => {
  const r = await page.evaluate(() => {
    results = [{ id: 'a', date: addDays(localDay(), -20), km: 10, time: 3212, dist: '10k' }, { id: 'b', date: addDays(localDay(), -60), km: 21.0975, time: 7337, dist: 'hm' }]; persistResults();
    const hm = { id: 'x', name: 'X', date: addDays(localDay(), 90), dist: 'hm', prio: 'A', goal: null, km: null };
    const out = { exp: [riegelExp(5), riegelExp(10), Math.round(riegelExp(21.0975) * 100) / 100, Math.round(riegelExp(42.195) * 100) / 100], fromTen: Math.round(riegel(3212, 10, 21.0975)), pred: Math.round(racePred(hm)[0]) };
    races = [{ id: 'm', name: 'M', date: '2027-06-06', dist: 'marathon', prio: 'A', goal: null }]; persistRaces();
    const S = seasonPlan('2026-11-30', { L0: 12, W0: 30 }); out.share = Math.max(...S.weeks.filter(x => !x.a && !x.cut && x.phase !== 'taper' && x.long && x.km).map(x => x.long / x.km)); // Aufbauwochen; Entlastung kürzt Woche und Longrun anteilig
    return out;
  });
  expect(r.exp).toEqual([1.06, 1.06, 1.09, 1.13]);
  expect(r.fromTen).toBe(7247); // 53:32 → 2:00:47
  expect(r.pred).toBe(7337);    // das echte HM-Ergebnis (2:02:17) ist langsamer → zählt
  expect(r.share).toBeLessThanOrEqual(0.5 + 1e-9);
  // fester Läufer-Plan in der Rennwoche: Plan ohne Beine
  const pk = await page.evaluate(() => {
    const wd = new Date(localDay() + 'T12:00:00').getDay();
    races = [{ id: 'h', name: 'H', date: addDays(localDay(), 3), dist: 'hm', prio: 'A', goal: null }]; persistRaces();
    Object.assign(profile.week, { runner: 'runner', strength: [wd], strengthPlan: { [wd]: 'run' } }); persistProfile(); phaseMemo = { key: '', S: null };
    return [dayPlan(wd, localDay()), NO_LEGS.includes(dayPlan(wd, localDay()))];
  });
  expect(pk[1]).toBe(true);
});
