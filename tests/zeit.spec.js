// Zeitmodell (ab 1.15, aus dem unabhängigen Review): Nach einer Unterbrechung pausiert die Einheit statt weiterzulaufen (Tabata galt sonst
// als komplett und wurde gespeichert), Tageswechsel zeichnet neu, ein zweiter Tab löscht die laufende Einheit nicht.
const { test, expect } = require('./fixtures');

const hide = (page, hidden) => page.evaluate(h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);

test('Tabata: länger im Hintergrund → pausiert an der Stelle, nichts wird automatisch gespeichert', async ({ page }) => {
  await page.evaluate(() => { setPlan('tabata'); phase = 1; elapsed = 0; persistSession(); renderAll(); });
  await page.click('#btnMain');
  await page.evaluate(() => { startedAt -= 40e3; tick(); }); // 40 Sek. trainiert
  await hide(page, true);
  const at = await page.evaluate(() => awayAt.sec);
  // 45 Minuten weg
  await page.evaluate(() => { awayAt.wall -= 45 * 60e3; startedAt -= 45 * 60e3; });
  await hide(page, false);
  const r = await page.evaluate(() => [running, Math.round(elapsed), phase, saved.length]);
  expect(r).toEqual([false, Math.round(at), 1, 0]);
  await expect(page.locator('#toast')).toContainText('Pausiert, während die App im Hintergrund war');
  // kurz weg (unter 20 Sek.): läuft einfach weiter
  await page.click('#btnMain');
  await hide(page, true); await page.evaluate(() => { awayAt.wall -= 5e3; }); await hide(page, false);
  expect(await page.evaluate(() => running)).toBe(true);
});

test('App beendet und später geöffnet: Einheit pausiert an der Stelle des letzten Speicherns', async ({ page }) => {
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem(KEYS.session, JSON.stringify({ plan: 'tabata', phase: 1, elapsed: 10, running: true, startedAt: now - 120e3, completions: 0, timed: null, emom: null, rest: null, runReps: {}, tabataDone: 0, tab: 'x', at: now - 60e3 }));
  });
  await page.reload();
  const r = await page.evaluate(() => [plan, running, Math.round(elapsed), phase, saved.length]);
  expect(r).toEqual(['tabata', false, 70, 1, 0]);
});

test('Tageswechsel: Startseite zeichnet neu; zweiter Tab löscht die laufende Einheit nicht', async ({ page }) => {
  const r = await page.evaluate(() => { renderedDay = '2000-01-01'; checkDay(); return renderedDay === localDay(); });
  expect(r).toBe(true);
  // laufende Einheit eines anderen Tabs
  await page.evaluate(() => localStorage.setItem(KEYS.session, JSON.stringify({ plan: 'wed', phase: 1, elapsed: 30, running: false, completions: 3, tab: 'anderer-tab', at: Date.now() })));
  await page.evaluate(() => persistSession()); // dieser Tab hat nichts laufen
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEYS.session)).tab)).toBe('anderer-tab');
  // eigene, gespeicherte Einheit wird weiterhin entfernt
  await page.evaluate(() => { localStorage.setItem(KEYS.session, JSON.stringify({ plan: 'wed', tab: TAB_ID, at: Date.now() })); persistSession(); });
  expect(await page.evaluate(() => localStorage.getItem(KEYS.session))).toBeNull();
});
