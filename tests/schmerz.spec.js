// Schmerz-Check (ab 1.15): je Lauf optional Schmerz nach dem Lauf und am nächsten Morgen (0–10). Ampel nach dem Schmerz-Monitoring-Modell,
// für Leiste und Knochen vorsichtiger: bis 3 und am Morgen weg = grün, 4–5 / am Morgen noch da / steigend = gelb (Umfang halten),
// ab 6 oder am Morgen ab 4 = rot (kein Tempo). Am Morgen nach dem Lauf fragt die Startseite nach (Profil: „Schmerz-Check nach Läufen“).
const { test, expect, setupQualityToday } = require('./fixtures');

test('Ampel: grün, gelb, rot und steigend – nur gültige Werte werden gespeichert', async ({ page }) => {
  const r = await page.evaluate(() => {
    const d = n => addDays(localDay(), -n), lvl = list => { runLog = list.map((x, i) => Object.assign({ id: 'r' + i, km: 8 }, x)); const s = painStatus(); return s && s.level; };
    return {
      none: lvl([{ date: d(1) }]), old: lvl([{ date: d(10), pain: 7, painAm: 5 }]),
      green: lvl([{ date: d(1), pain: 3, painAm: 0 }]), y4: lvl([{ date: d(1), pain: 4, painAm: 0 }]), yAm: lvl([{ date: d(1), pain: 2, painAm: 1 }]),
      red6: lvl([{ date: d(1), pain: 6, painAm: 0 }]), redAm: lvl([{ date: d(1), pain: 3, painAm: 4 }]),
      redStays: lvl([{ date: d(5), pain: 7, painAm: 2 }, { date: d(1), pain: 1, painAm: 0 }]),
      rising: lvl([{ date: d(9), pain: 1 }, { date: d(5), pain: 2 }, { date: d(1), pain: 3, painAm: 0 }]),
      clean: [runExtra({ pain: 4, painAm: 0 }), runExtra({ pain: 11, painAm: -1 }), runExtra({ pain: '3', painAm: 2.5 })]
    };
  });
  expect([r.none, r.old, r.green, r.y4, r.yAm, r.red6, r.redAm, r.redStays, r.rising]).toEqual([null, null, 'green', 'yellow', 'yellow', 'red', 'red', 'red', 'yellow']);
  expect(r.clean).toEqual([{ pain: 4, painAm: 0 }, {}, {}]);
});

test.describe('mit Startseite', () => {
  test.use({ start: true });
  test('Startseite fragt am Morgen nach dem Lauf, gelb hält den Umfang, rot nimmt das Tempo raus', async ({ page }) => {
    await setupQualityToday(page);
    await page.evaluate(() => { runLog = [{ id: 'y', date: addDays(localDay(), -1), km: 8 }, { id: 'o', date: addDays(localDay(), -12), km: 10 }]; persistRunLog(); showArea('start'); });
    await expect(page.locator('#paincard')).toHaveCount(0); // Schmerz-Check ist aus
    await page.evaluate(() => { profile.week.painCheck = true; persistProfile(); renderStart(); });
    await expect(page.locator('#paincard')).toContainText('Schmerz-Check · Lauf gestern · 8 km');
    // keine Schmerzen: eine Antippen, Karte weg
    await page.click('[data-painnone="y"]');
    expect(await page.evaluate(() => runLog.find(r => r.id === 'y'))).toMatchObject({ pain: 0, painAm: 0 });
    await expect(page.locator('#paincard')).toHaveCount(0);
    await expect(page.locator('#painstatus')).toHaveCount(0);
    // gelb: nach dem Lauf 5, morgens 1 → Hinweis, Umfang wird gehalten
    const grow = () => page.evaluate(() => { const S = seasonPlan(); return [S.weeks[0].painHold, S.weeks[1].painHold, S.weeks[2].painHold]; });
    expect(await grow()).toEqual([undefined, undefined, undefined]);
    await page.evaluate(() => { delete runLog.find(r => r.id === 'y').painAm; persistRunLog(); renderStart(); });
    await page.selectOption('#painmax', '5'); await page.selectOption('#painam', '1');
    await page.click('[data-painsave="y"]');
    await expect(page.locator('#toast')).toContainText('Schmerz-Check gelb');
    await expect(page.locator('#painstatus')).toContainText('Umfang diese und nächste Woche halten');
    const held = await grow(); expect(held.slice(0, 2)).toEqual([true, true]); expect(held[2]).toBeUndefined();
    // rot: heute keine Qualität
    const quality = () => page.evaluate(() => { const it = weekSchedule(seasonPlan().weeks[0]).find(i => i.kind === 'quality'); return [it.title, !!it.easy]; });
    expect(await quality()).toEqual(['Qualität', false]);
    await page.evaluate(() => { Object.assign(runLog.find(r => r.id === 'y'), { pain: 7 }); persistRunLog(); renderStart(); });
    await expect(page.locator('#painstatus')).toContainText('Schmerz-Check · rot');
    await expect(page.locator('#painstatus')).toContainText('Sofort pausieren bei Schmerz beim Gehen');
    expect(await quality()).toEqual(['Locker laufen', true]);
  });
});

test('Profil-Schalter, Lauf-Formular mit Schmerz und Anzeige in der Liste', async ({ page }) => {
  await page.evaluate(() => { runLog = [{ id: 'a', date: addDays(localDay(), -2), km: 6 }]; persistRunLog(); renderProfile(); showArea('profil'); });
  await page.evaluate(() => { const d = document.getElementById('sect-week'); if (d) d.open = true; });
  await page.click('[data-wkpain]');
  expect(await page.evaluate(() => profile.week.painCheck)).toBe(true);
  await page.evaluate(() => { showArea('laufen'); runView.tab = 'laeufe'; renderRun(); });
  await page.click('[data-runedit="a"]');
  await page.selectOption('#runpain', '4'); await page.selectOption('#runpainam', '0');
  await page.click('#runaddbtn');
  expect(await page.evaluate(() => runLog[0])).toMatchObject({ pain: 4, painAm: 0, km: 6 });
  await expect(page.locator('#runlist')).toContainText('Schmerz 4/10 · morgens 0/10');
  // wieder leeren
  await page.click('[data-runedit="a"]');
  await page.selectOption('#runpain', ''); await page.selectOption('#runpainam', '');
  await page.click('#runaddbtn');
  expect(await page.evaluate(() => [runLog[0].pain, runLog[0].painAm])).toEqual([undefined, undefined]);
});
