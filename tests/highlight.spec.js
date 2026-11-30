// Jahreshighlight AA (ab 1.14): eines je Kalenderjahr, gespeichert als A mit top: true. Andere A-Rennen in seinem Block plant die App wie B.
// Dazu die Schlüssel-Longruns vor HM und Marathon: Wechsel-km, Sandwich, Generalprobe – jeder zweite Longrun locker, Länge nach dem Longrun der Woche.
const { test, expect } = require('./fixtures');
const openPlan = async (page, sub) => { await page.evaluate(s => { showArea('laufen'); runView.tab = s; renderRun(); }, sub); };

test('Formular: AA wählen, nur eines je Jahr – das alte wird zu A; Liste zeigt AA', async ({ page }) => {
  await page.evaluate(() => { races = [{ id: 'c', name: 'Cardiff', date: '2027-03-07', dist: 'hm', prio: 'A', goal: null, km: null, top: true }, { id: 'b', name: 'Berlin', date: '2027-09-26', dist: 'marathon', prio: 'A', goal: null, km: null }]; persistRaces(); renderAll(); });
  await openPlan(page, 'rennen');
  await expect(page.locator('#racelist .prio')).toHaveText(['AA', 'A']);
  await page.locator('[data-raceedit="b"]').click();
  await expect(page.locator('#raceprio')).toHaveValue('A');
  await page.selectOption('#raceprio', 'AA');
  await expect(page.locator('#racetopinfo')).toHaveText('Es gibt nur ein Jahreshighlight: Cardiff wird dann zu A.');
  await page.click('#racesave');
  await expect(page.locator('#toast')).toContainText('Berlin ist dein Jahreshighlight – Cardiff ist jetzt A.');
  expect(await page.evaluate(() => races.map(r => [r.id, r.prio, r.top]))).toEqual([['c', 'A', undefined], ['b', 'A', true]]);
  await expect(page.locator('#racelist .prio')).toHaveText(['A', 'AA']);
  // im nächsten Jahr darf es wieder eines geben
  expect(await page.evaluate(() => { races.push({ id: 'n', name: 'Next', date: '2028-04-02', dist: 'hm', prio: 'A', goal: null, km: null, top: true }); persistRaces(); return races.filter(isTop).map(r => r.id); })).toEqual(['b', 'n']);
  // nach Import/Sync zwei im selben Jahr: das frühere bleibt; top nur bei A gilt
  expect(await page.evaluate(() => { races.push({ id: 'x', name: 'X', date: '2027-05-01', dist: '10k', prio: 'A', goal: null, km: null, top: true }, { id: 'y', name: 'Y', date: '2027-06-01', dist: '10k', prio: 'M', goal: null, km: null, top: true }); persistRaces(); return [races.filter(isTop).map(r => r.id), races.find(r => r.id === 'y').top, validRace({ id: 'z', name: 'Z', date: '2027-06-01', dist: '10k', prio: 'A', top: true })]; })).toEqual([['x', 'n'], undefined, true]);
});

test('Planung: A-Rennen im Block des Highlights läuft wie B mit – ohne Highlight zwei A-Rennen', async ({ page }) => {
  const r = await page.evaluate(() => {
    races = [{ id: 'h', name: 'Cardiff', date: '2027-03-07', dist: 'hm', prio: 'A', goal: null, km: null, top: true }, { id: 't', name: 'Stadtlauf', date: '2027-02-07', dist: '10k', prio: 'A', goal: null, km: null }];
    const S = seasonPlan('2026-11-30'), x = S.weeks.find(w => w.b.some(b => b.id === 't'));
    const out = { prio: planPrio(races[1]), targets: planTargets().map(r => r.id), inBlock: !!x, phase: x && x.phase, clash: raceClashText(races[1], raceClash({ ...races[1], id: 'new' })) };
    delete races[0].top;
    out.plain = [planPrio(races[1]), planTargets().map(r => r.id)];
    return out;
  });
  expect(r.prio).toBe('M');
  expect(r.targets).toEqual(['h']);
  expect(r.inBlock).toBe(true);
  expect(r.phase).toBe('spec');
  expect(r.clash).toBe('Liegt im Block des Jahreshighlights Cardiff (07.03.2027) – die App plant es dort wie ein B-Rennen mit.');
  expect([r.plain[0], r.plain[1].sort()]).toEqual(['A', ['h', 't']]);
  // Liste: Hinweis beim zurückgestuften Rennen
  await page.evaluate(() => { races[0].top = true; persistRaces(); renderAll(); });
  await openPlan(page, 'rennen');
  await expect(page.locator('[data-raceedit="t"]')).toContainText('Im Block des Jahreshighlights – wird wie ein B-Rennen mit vorbereitet.');
});

test('Schlüssel-Longruns: Wechsel-km, Sandwich, Generalprobe, dazwischen locker – Länge nach dem Longrun der Woche', async ({ page }) => {
  const r = await page.evaluate(() => {
    results = [{ id: 'a', date: addDays(localDay(), -10), km: 10, time: 3000, dist: '10k' }];
    const m = { id: 'm', name: 'M', date: '2027-10-03', dist: 'marathon', prio: 'A', goal: null, km: null }, h = { id: 'h', name: 'H', date: '2027-10-03', dist: 'hm', prio: 'A', goal: null, km: null };
    // n = Wochen vor dem Tapering (1 = letzte spezifische Woche)
    const at = (r, n, L, phase) => keyLong({ week: addDays(weekStart(r.date), -7 * (n + SEASON.dist[r.dist].phases.taper - 1)), phase: phase || (n <= SEASON.dist[r.dist].phases.spec ? 'spec' : 'build'), target: r, long: L });
    return {
      m: [at(m, 5, 20), at(m, 4, 22), at(m, 3, 24), at(m, 2, 24), at(m, 1, 26), at(m, 6, 20)],
      short: [at(m, 5, 14), at(m, 1, 20), at(h, 1, 18), at(h, 1, 12), at(h, 3, 18)],
      other: [at({ ...m, dist: '10k' }, 1, 14), at({ ...m, trail: true }, 1, 26), at({ ...m, fmt: 'pace', dist: '10k' }, 1, 14)]
    };
  });
  expect(r.m).toEqual([
    'Wechsel-km: 4 km einlaufen, dann 8 × 1 km im Marathontempo, dazwischen je 1 km locker, Rest locker',
    'komplett locker in Zone 2 – jeder zweite Longrun bleibt locker',
    'Sandwich: die ersten 5 km im Marathontempo, dann locker, die letzten 5 km wieder im Marathontempo – erst frische, dann müde Beine',
    'komplett locker in Zone 2 – jeder zweite Longrun bleibt locker',
    'Generalprobe: 4 km einlaufen, dann 2 × 8 km im Marathontempo mit 2 km locker dazwischen, Rest locker – Schuhe, Frühstück und Verpflegung wie im Rennen',
    null // Aufbau sonst wie bisher
  ]);
  // kürzerer Longrun (Trainingsstand) → kürzere Abschnitte; HM kürzer als Marathon
  expect(r.short[0]).toContain('3 km einlaufen, dann 5 × 1 km');
  expect(r.short[1]).toContain('2 × 6 km im Marathontempo');
  expect(r.short[2]).toContain('2 × 5 km im HM-Tempo');
  expect(r.short[3]).toContain('2 × 3 km im HM-Tempo');
  expect(r.short[4]).toContain('die ersten 3 km im HM-Tempo');
  expect(r.other).toEqual([null, null, null]); // 10 km, Trail, Pace Race: wie bisher
});

test.describe('mit Startseite', () => {
  test.use({ start: true });
  test('Uhr: Generalprobe als Wiederholung, Sandwich in drei Abschnitten', async ({ page }) => {
    const s = await page.evaluate(() => {
      results = [{ id: 'a', date: addDays(localDay(), -10), km: 10, time: 3000, dist: '10k' }];
      const d = t => hrize(withPace(t, { id: 'm', name: 'M', date: '2027-10-03', dist: 'marathon', prio: 'A' }));
      return [watchSteps({ kind: 'long', km: 26, detail: d('Generalprobe: 4 km einlaufen, dann 2 × 8 km im Marathontempo mit 2 km locker dazwischen, Rest locker') }),
        watchSteps({ kind: 'long', km: 24, detail: d('Sandwich: die ersten 5 km im Marathontempo, dann locker, die letzten 5 km wieder im Marathontempo') }),
        watchSteps({ kind: 'long', km: 20, detail: d('Wechsel-km: 4 km einlaufen, dann 8 × 1 km im Marathontempo, dazwischen je 1 km locker, Rest locker') })];
    });
    expect(s[0][0]).toMatch(/^Aufwärmen: Strecke 4 km, Ziel Herzfrequenz/);
    expect(s[0][1]).toMatch(/^2 × wiederholen: Training Strecke 8 km, Ziel Tempo \d:\d\d–\d:\d\d \/km · Erholung Strecke 2 km$/);
    expect(s[0][2]).toBe('Cool-down: Offen');
    expect(s[1].map(l => l.replace(/, Ziel .*/, ''))).toEqual(['Training: Strecke 5 km', 'Training: Strecke 14 km', 'Training: Strecke 5 km']);
    expect(s[2][1]).toMatch(/^8 × wiederholen: Training Strecke 1 km, Ziel Tempo .* · Erholung Strecke 1 km$/);
  });
});

test('Eigener Kraftplan fürs Highlight: nur mit AA-Rennen, heißt wie das Rennen, Übungen nach Distanz, Trail und Dunkelheit', async ({ page }) => {
  const r = await page.evaluate(() => {
    races = []; persistRaces();
    const none = [planOwned('aa'), PLANS.aa.slots.length === AA_SLOTS.length];
    races = [{ id: 'c', name: 'Cardiff Halbmarathon', date: '2027-03-07', dist: 'hm', prio: 'A', goal: null, km: null, top: true }]; persistRaces();
    const road = { owned: planOwned('aa'), tab: PLANS.aa.tab, slots: PLANS.aa.slots.map(s => s.id), intro: PLANS.aa.intro, label: PLANS.aa.label };
    races[0] = Object.assign({}, races[0], { dist: '10k', km: 11, trail: true, dark: true }); persistRaces();
    const trail = { slots: PLANS.aa.slots.map(s => s.id), intro: PLANS.aa.intro, names: exList('aa').map(x => x.name) };
    races[0].date = '2026-01-01'; persistRaces(); // vorbei: Plan verschwindet
    return { none, road, trail, past: planOwned('aa') };
  });
  expect(r.none).toEqual([false, true]);
  expect(r.road.owned).toBe(true);
  expect(r.road.tab).toBe('★ Cardiff');
  expect(r.road.label).toBe('Cardiff Halbmarathon · Kraft fürs Jahreshighlight');
  expect(r.road.slots).toEqual(['split', 'sldl', 'row', 'calf', 'soleus', 'abd', 'shin', 'march']); // ab 1.15 alle wichtigen Laufmuskeln
  expect(r.road.intro).toMatch(/^Speziell für Cardiff Halbmarathon \(Halbmarathon\): alle wichtigen Laufmuskeln – .*, dazu Ausdauer in den Waden für die letzten Kilometer\. Aufwärmen mit Mobility/);
  expect(r.trail.slots).toEqual(['split', 'sldl', 'row', 'calf', 'soleus', 'abd', 'shin', 'lateral', 'balance', 'march', 'swing']);
  expect(r.trail.intro).toContain('dazu Hüftpower fürs Tempo, dazu seitliche Stabilität und Gleichgewicht für Wurzeln und bergab');
  expect(r.trail.names).toEqual(expect.arrayContaining(['Einbeinstand mit Kettlebell', 'Hip Drop mit Kettlebell', 'Schienbeinheben mit Band', 'Rudern mit Band'])); // Band zuerst ab 1.15
  expect(r.past).toBe(false);
  // in der Kraft-Auswahl und bei den Plänen je Krafttag
  await page.evaluate(() => { races = [{ id: 'c', name: 'Cardiff Halbmarathon', date: '2027-03-07', dist: 'hm', prio: 'A', goal: null, km: null, top: true }]; persistRaces(); profile.week.strength = [3]; persistProfile(); renderAll(); showArea('kraft'); });
  await expect(page.locator('[data-plan="aa"]')).toHaveText('★ Cardiff');
  await page.click('[data-plan="aa"]');
  await expect(page.locator('#worklist')).toContainText('Wadenheben mit gebeugtem Knie');
  await page.evaluate(() => { renderProfile(); showArea('profil'); document.getElementById('sect-week').open = true; });
  await expect(page.locator('#weekpanel [data-wkplan="3"] option[value="aa"]')).toHaveText('★ Cardiff');
});
