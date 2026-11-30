// Datensicherheit (ab 1.15, aus dem unabhängigen Review): Speicher voll ehrlich melden, kaputte Einträge abweisen, Start übersteht Fehler,
// unlesbare Daten nur einmal kopieren und nie löschen, unbekannte Profilfelder behalten, Logs nicht still kappen.
const { test, expect } = require('./fixtures');

test('Speicher voll: kein „Gespeichert“, die Einheit bleibt offen und lässt sich danach speichern', async ({ page }) => {
  const alerts = []; page.removeAllListeners('dialog'); page.on('dialog', d => { alerts.push(d.message()); d.accept(); });
  await page.evaluate(() => {
    window.__full = true; const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (window.__full && k === KEYS.entries) throw new DOMException('voll', 'QuotaExceededError'); return orig.call(this, k, v); };
    setPlan('wed'); completions = 5; phase = 1; elapsed = 30; persistSession();
  });
  const ok = await page.evaluate(() => saveSession(localDay()));
  expect(ok).toBe(false);
  expect(alerts.at(-1)).toContain('Speichern fehlgeschlagen – der Speicher des Browsers ist voll');
  expect(await page.evaluate(() => [saved.length, sessionSaved, completions])).toEqual([0, false, 5]);
  await expect(page.locator('#toast')).toContainText('Speichern im Browser nicht möglich');
  // Speicher wieder frei → speichern klappt
  await page.evaluate(() => { window.__full = false; });
  expect(await page.evaluate(() => saveSession(localDay()))).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEYS.entries)).length)).toBe(1);
});

test('Kaputte Einträge: werden abgewiesen, Import und Start laufen weiter', async ({ page }) => {
  const r = await page.evaluate(() => [
    validEntry({ plan: 'tabata', mode: 'tabata', cfg: {}, total: 3, date: '2026-11-30' }),
    validEntry({ plan: 'wed', total: 3, date: '30.11.2026' }),
    validEntry({ plan: 'wed', total: 3, date: '2026-11-30', mode: 'quatsch' }),
    validEntry({ v: 3, plan: 'run', mode: 'sets', total: 3, date: '2026-11-30', sets: [['<a>']] }),
    validEntry({ v: 3, plan: 'wed', total: 3, date: '2026-11-30', cfg: ['kb:12'], names: ['Kettlebell-Swing'] }),
    validEntry({ v: 3, plan: 'run', mode: 'sets', total: 3, date: '2026-11-30', sets: [[12, null]], cfg: ['kb:12'], names: ['Split Squat'] })
  ]);
  expect(r).toEqual([false, false, false, false, true, true]);
  // kaputter Eintrag direkt im Speicher: Start läuft trotzdem, Startseite und Timer funktionieren
  await page.evaluate(() => localStorage.setItem(KEYS.entries, JSON.stringify([{ plan: 'tabata', mode: 'tabata', cfg: {}, total: 3, date: '2026-11-30' }, { v: 3, id: 'ok', plan: 'wed', total: 3, date: '2026-11-29', cfg: ['kb:12'], names: ['Kettlebell-Swing'] }])));
  await page.reload();
  expect(await page.evaluate(() => [saved.map(e => e.id), savedKeep.length])).toEqual([['ok'], 1]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEYS.entries)).length)).toBe(2); // der kaputte bleibt aufbewahrt
});

test('Unlesbare Daten: eine Kopie statt einer je Start, Gewichte werden nie gelöscht', async ({ page }) => {
  await page.evaluate(() => { localStorage.setItem(KEYS.runlog, '{kaputt'); localStorage.setItem(KEYS.weight, '[{kaputt'); });
  await page.reload(); await page.reload(); await page.reload();
  const r = await page.evaluate(() => { const ks = Object.keys(localStorage); return [ks.filter(k => k.startsWith(KEYS.runlog + '-unlesbar-')).length, ks.filter(k => k.startsWith(KEYS.weight + '-unlesbar-')).map(k => localStorage.getItem(k))]; });
  expect(r[0]).toBe(1);
  expect(r[1]).toEqual(['[{kaputt']);
});

test('Unbekannte Profilfelder bleiben erhalten, auch in hr, kit und week', async ({ page }) => {
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem(KEYS.profile) || '{}');
    p.hr = Object.assign({}, p.hr, { futureHr: 1 }); p.kit = Object.assign({}, p.kit, { futureKit: [2] }); p.week = Object.assign({}, p.week, { futureWeek: 'x', extraName: 'alt' }); p.futureTop = true;
    localStorage.setItem(KEYS.profile, JSON.stringify(p));
  });
  await page.reload();
  await page.evaluate(() => { profile.hr.rest = 60; persistProfile(); });
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem(KEYS.profile)));
  expect([p.hr.futureHr, p.kit.futureKit, p.week.futureWeek, p.week.extraName, p.futureTop, p.hr.rest]).toEqual([1, [2], 'x', undefined, true, 60]);
});

test('Logs: nach Datum sortiert und nicht still nach 120 Einträgen gekappt', async ({ page }) => {
  const r = await page.evaluate(() => {
    const log = Array.from({ length: 300 }, (_, i) => ({ d: addDays('2026-01-01', i), t: 'Hüfte' })).reverse();
    const m = normMobLog(log); return [m.length, m[0].d, m.at(-1).d];
  });
  expect(r).toEqual([300, '2026-01-01', '2026-10-27']);
});
