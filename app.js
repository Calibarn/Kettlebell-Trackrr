'use strict';
/* Tagwerk (bis 1.0: KB Tracker) – Logik. Alle Daten bleiben in localStorage auf dem Gerät. */

const $ = id => document.getElementById(id);
const KEYS = {
  entries: 'jan-kettlebell-tracker-v1', waist: 'jan-kb-waist-v1', vo2: 'jan-kb-vo2-v1', sound: 'jan-kb-sound-v1', gear: 'jan-kb-gear-v1',
  choice: 'jan-kb-choice-v1', stage: 'jan-kb-stage-v1', plan: 'jan-kb-plan-v1', session: 'jan-kb-session-v1',
  backup: 'jan-kb-lastbackup-v1', hint: 'jan-kb-installhint-v1', area: 'jan-kb-area-v1', run: 'jan-kb-runview-v1', audio: 'jan-kb-audio-v1', mob: 'jan-kb-mobview-v1', runweeks: 'jan-kb-runweeks-v1', runlog: 'jan-kb-runlog-v1', races: 'jan-kb-races-v1', profile: 'jan-kb-profile-v1', weight: 'jan-kb-weight-v1', skip: 'jan-kb-weekskip-v1', results: 'jan-kb-results-v1', bestview: 'jan-kb-bestview-v1', notes: 'jan-kb-notes-v1', weekplan: 'jan-kb-weekplan-v1', icsremind: 'jan-kb-icsremind-v1', sections: 'jan-kb-sections-v1', starter: 'jan-kb-starter-v1', moblog: 'jan-kb-moblog-v1', runask: 'jan-kb-runask-v1', gymlog: 'jan-kb-gymlog-v1', saunalog: 'jan-kb-saunalog-v1', advent: 'jan-kb-advent-v1', setup: 'jan-kb-setup-v1', longset: 'jan-kb-longset-v1', swap: 'jan-kb-swap-v1', dayadd: 'jan-kb-dayadd-v1', badges: 'jan-kb-badges-v1'
};
/* Datensicherheit bei Updates:
   - Einträge, die diese Version nicht versteht, werden nie verworfen, sondern unverändert mitgespeichert.
   - Unlesbare Daten werden vor dem Überschreiben unter einem eigenen Schlüssel aufbewahrt.
   - Vor einer Formatänderung (SCHEMA) wird eine Sicherung im Backup-Format angelegt. */
// Testversion (…/dev/): alle Schlüssel mit eigenem Präfix, siehe platform.js
for (const k of Object.keys(KEYS)) KEYS[k] = KEY_NS + KEYS[k];
const SCHEMA = 3, SCHEMA_KEY = KEY_NS + 'jan-kb-schema-v1', PRE_UPDATE_KEY = KEY_NS + 'jan-kb-sicherung-vor-update';
const loadIssues = [];
function loadList(key, valid) {
  let raw = null; try { raw = localStorage.getItem(key); } catch (e) { }
  if (raw === null) return { ok: [], keep: [] };
  try { const v = JSON.parse(raw); if (!Array.isArray(v)) throw Error('kein Array'); return { ok: v.filter(valid), keep: v.filter(x => !valid(x)) }; }
  catch (e) { quarantine(key, raw); loadIssues.push(key); return { ok: [], keep: [] }; }
}
// Unlesbare Daten separat aufbewahren (ab 1.15): gleicher Inhalt nur einmal, höchstens 3 Kopien je Schlüssel – vorher bei jedem Start eine neue
function quarantine(key, raw) {
  try {
    const pre = key + '-unlesbar-', keys = Object.keys(localStorage).filter(k => k.startsWith(pre)).sort();
    if (keys.some(k => localStorage.getItem(k) === raw)) return;
    while (keys.length >= 3) localStorage.removeItem(keys.shift());
    localStorage.setItem(pre + Date.now(), raw);
  } catch (e) { }
}
// Einzelwerte: unlesbar → Standardwert, aber die Rohdaten bleiben als Kopie erhalten (ab 1.15; vorher still überschrieben)
function load(k, def) { let raw = null; try { raw = localStorage.getItem(k); if (raw === null) return def; const v = JSON.parse(raw); return v === null || v === undefined ? def : v; } catch (e) { if (raw !== null) { quarantine(k, raw); if (!loadIssues.includes(k)) loadIssues.push(k); } return def; } }
const listSeen = {}; // je Liste der Stand im Browser, den dieser Tab zuletzt gelesen oder geschrieben hat
let syncHook = null; // wird vom Geräte-Sync gesetzt und erfährt so jede Änderung
let wiping = false;  // Werkseinstellung läuft: nichts mehr speichern (auch nicht beim Schließen der Seite)
let mergeHook = null; // wird vom Geräte-Sync gesetzt: Listen mit dem zusammenführen, was ein zweiter Tab inzwischen gespeichert hat
let storeRev = 0; // zählt jedes Speichern – Zwischenergebnisse (z. B. allRuns) wissen so, ob sie neu rechnen müssen
function store(k, v) { if (wiping) return false; try { if (mergeHook) v = mergeHook(k, v); const raw = JSON.stringify(v); localStorage.setItem(k, raw); storeRev++; if (k in listSeen) listSeen[k] = raw; if (syncHook) syncHook(k); return true; } catch (e) { logError(e && e.message, 'Speichern ' + k, e && e.stack); return false; } }
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
// Nur echte Kalendertage (kein 2026-02-31): Rundlauf über Date
const isDay = d => { if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false; const t = new Date(d + 'T12:00:00Z'); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
function localDay(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function dateGerman(day) { const [y, m, d] = String(day).split('-'); return EN ? `${d}/${m}/${y}` : `${d}.${m}.${y}`; }
// Tag und Monat ohne Jahr: 02.11. bzw. 02/11
const dateShort = day => dateGerman(day).slice(0, EN ? 5 : 6);
function clock(s) { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
// Zahlenformate einmal anlegen: toLocaleString mit Optionen baut bei jedem Aufruf einen neuen Formatierer (beim Start spürbar)
const NUM1 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }), NUM1F = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kgText = v => NUM1.format(Number(v));
const cmString = v => NUM1F.format(Number(v));

/* ---------- Einstellungen: Geräte, Varianten, Gewichte ---------- */
let gear = load(KEYS.gear, null);
if (!isObj(gear)) gear = { kb: true, db: true, band: true, bw: true };
gear = { kb: gear.kb !== false, db: gear.db !== false, band: gear.band !== false, bw: gear.bw !== false };
// Ohne Auswahl wird mit Körpergewicht trainiert
const ensureGear = () => { if (!gear.kb && !gear.db && !gear.band && !gear.bw) gear.bw = true; };
/* Geräte je Plan (z. B. Ganzkörper: Kettlebell + Körpergewicht, Tabata: Kettlebell, Läufer: Band): in den Übungs-Einstellungen
   des Plans gespeichert und damit mit den anderen Geräten abgeglichen. Ohne eigene Auswahl gilt die bisherige Auswahl dieses Geräts. */
const vacation = () => { const v = typeof profile === 'object' && profile && profile.kit && profile.kit.vacation, d = localDay(); return v && v.from <= d && d <= v.to ? v : null; };
function planGear(pk = plan) {
  const vac = vacation(); if (vac) { const g = Object.assign({}, vac.gear); if (!g.kb && !g.db && !g.band) g.bw = true; return g; }
  const c = typeof choices === 'object' && choices && choices[pk + '.gear'];
  if (!c || typeof c !== 'object') return gear;
  const g = { kb: c.kb === true, db: c.db === true, band: c.band === true, bw: c.bw === true };
  if (!g.kb && !g.db && !g.band && !g.bw) g.bw = true;
  return g;
}
function setPlanGear(pk, g) {
  const v = { kb: !!g.kb, db: !!g.db, band: !!g.band, bw: !!g.bw };
  if (vacation()) { profile.kit.vacation.gear = v; persistProfile(); return; } // im Urlaub: nur für den Urlaub
  choices[pk + '.gear'] = v; store(KEYS.choice, choices);
}
ensureGear();
let choices = load(KEYS.choice, {}); if (!isObj(choices)) choices = {};
let stages = load(KEYS.stage, {}); if (!isObj(stages)) stages = {};

/* ---------- Profil: Herzfrequenz, Geräte & Gewichte, Trainingswoche ---------- */
// Wochentage wie Date.getDay(): 0 = Sonntag. Angezeigt wird Montag bis Sonntag.
const WD = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], WD_LONG = EN ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
// Neu eingerichtet: keine Kettlebell und keine Bänder – was du besitzt, trägst du im Profil ein
const PROFILE_DEFAULT = { hr: { max: null, rest: null, z: null }, kit: { kb: [], kbDefault: KB_DEFAULT, db: [], dbDefault: DB_DEFAULT, bands: [], mini: false },
  week: { group: 3, quality: 2, long: 0, strength: [4, 6], extras: [] } };
const HR_PCT = [0.5, 0.6, 0.7, 0.8, 0.9]; // Karvonen: Anteil der Herzfrequenzreserve, ab dem Zone 1–5 beginnt
const isWd = v => Number.isInteger(v) && v >= 0 && v <= 6;
const okNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const okZones = z => Array.isArray(z) && z.length === 5 && z.every((v, i) => okNum(v, 30, 230) && (i === 0 || v > z[i - 1]));
const EXTRA_TYPES = ['easy', 'recovery', 'quality', 'other'];
// Weitere Einheiten: Name aus dem Profil, sonst nach der Art; Regenerationslauf = locker laufen, nur kürzer und noch ruhiger
const EXTRA_NAME = { easy: ['Lockerer Lauf', 'Easy run'], recovery: ['Regenerationslauf', 'Recovery run'], quality: ['Qualität 2', 'Quality 2'], other: ['Weitere Einheit', 'Other session'] };
const extraTitle = e => e.name || T(...EXTRA_NAME[e.type]);
const extraKind = e => e.type === 'easy' || e.type === 'recovery' ? 'easy' : e.type === 'quality' ? 'quality2' : 'extra';
const recoveryDetail = () => hrize(T('sehr locker, 20–40 Min., Zone 1', 'very easy, 20–40 min, Zone 1'));
function normExtras(wk) {
  const raw = Array.isArray(wk.extras) ? wk.extras : isWd(wk.extraDay) ? [{ d: wk.extraDay, type: 'other', name: wk.extraName }] : [];
  return raw.filter(e => isObj(e) && isWd(e.d)).slice(0, 4).map(e => ({ d: e.d, type: EXTRA_TYPES.includes(e.type) ? e.type : 'other', name: typeof e.name === 'string' ? e.name.slice(0, 30) : '' }));
}
// ab 1.15: unbekannte Felder (z. B. von einer neueren Version) auch in hr, kit und week behalten – vorher gingen sie beim ersten Speichern
// verloren. Ersetzte Altfelder (extraDay/extraName bis 1.0) bleiben weg.
const PROFILE_OLD = new Set(['extraDay', 'extraName']);
// Krank/verletzt (ab 1.16): Stufen in profile.week.sick – hier oben, weil normProfile sie schon beim Start braucht
const SICK_LEVELS = ['neck', 'body', 'leg', 'upper'], INJURY = L => L === 'leg' || L === 'upper';
function normProfile(p) {
  const out = normProfileCore(p);
  if (isObj(p)) for (const k of ['hr', 'kit', 'week']) if (isObj(p[k]) && isObj(out[k])) for (const [f, v] of Object.entries(p[k])) if (!(f in out[k]) && !PROFILE_OLD.has(f)) out[k][f] = v;
  return out;
}
function normProfileCore(p) {
  p = isObj(p) ? p : {}; const d = PROFILE_DEFAULT;
  const hr = isObj(p.hr) ? p.hr : {}, kit = isObj(p.kit) ? p.kit : {}, wk = isObj(p.week) ? p.week : {};
  // Gewichte in 0,5-kg-Schritten (Kettlebells; Kurzhanteln je Hantel)
  const weights = (a, def) => Array.isArray(a) ? [...new Set(a.filter(v => okNum(v, 0.5, 60)).map(v => Math.round(v * 2) / 2))].sort((x, y) => x - y) : def.slice();
  const kb = weights(kit.kb, d.kit.kb), db = weights(kit.db, d.kit.db);
  const bands = Array.isArray(kit.bands) ? [...new Set(kit.bands.filter(v => okNum(v, 1, 200)).map(Math.round))].sort((a, b) => a - b).slice(0, 6) : d.kit.bands.slice();
  const strength = Array.isArray(wk.strength) ? [...new Set(wk.strength.filter(isWd))] : d.week.strength.slice();
  const mods = isObj(p.modules) ? { kraft: p.modules.kraft !== false, laufen: p.modules.laufen !== false, mobility: p.modules.mobility !== false } : { kraft: true, laufen: true, mobility: true };
  if (!mods.kraft && !mods.laufen && !mods.mobility) mods.kraft = true; // mindestens ein Bereich
  const mobDays = Array.isArray(wk.mobility) ? [...new Set(wk.mobility.filter(isWd))] : [];
  return {
    // Was du machst: Kraft, Laufen, Mobility – Abgewähltes verschwindet aus Leiste, Startseite und Profil
    modules: mods,
    // Jahresziel in km je Jahr ({ "2027": 1200 })
    yearKm: isObj(p.yearKm) ? Object.fromEntries(Object.entries(p.yearKm).filter(([y, v]) => /^\d{4}$/.test(y) && Number.isInteger(v) && v >= 50 && v <= 20000)) : {},
    hr: { max: okNum(hr.max, 100, 230) ? Math.round(hr.max) : null, rest: okNum(hr.rest, 30, 120) ? Math.round(hr.rest) : null, z: okZones(hr.z) ? hr.z.map(Math.round) : null },
    kit: { kb, kbDefault: kb.includes(kit.kbDefault) ? kit.kbDefault : kb.includes(KB_DEFAULT) ? KB_DEFAULT : (kb.length ? kb[0] : KB_DEFAULT),
      db, dbDefault: db.includes(kit.dbDefault) ? kit.dbDefault : db.includes(DB_DEFAULT) ? DB_DEFAULT : (db.length ? db[0] : DB_DEFAULT), bands, mini: kit.mini === true,
      // Urlaub von–bis: alle Pläne nur mit Körpergewicht vorgewählt (im Urlaub dazugeschaltete Geräte gelten nur für den Urlaub)
      vacation: isObj(kit.vacation) && isDay(kit.vacation.from) && isDay(kit.vacation.to) && kit.vacation.from <= kit.vacation.to
        ? { from: kit.vacation.from, to: kit.vacation.to, gear: isObj(kit.vacation.gear) ? { kb: kit.vacation.gear.kb === true, db: kit.vacation.gear.db === true, band: kit.vacation.gear.band === true, bw: kit.vacation.gear.bw !== false } : { kb: false, db: false, band: false, bw: true } } : null },
    week: { group: wk.group === null ? null : isWd(wk.group) ? wk.group : d.week.group, quality: wk.quality === null ? null : isWd(wk.quality) ? wk.quality : d.week.quality, long: wk.long === null ? null : isWd(wk.long) ? wk.long : d.week.long,
      strength,
      // Weitere Einheiten (bis 4): Tag, Art (easy = lockerer Lauf, quality = zweite Qualität, other = anderes wie Rad oder Kurs), Name; bis 1.0 ein Feld extraDay/extraName
      extras: normExtras(wk),
      track: wk.track === true, painCheck: wk.painCheck === true,
      // krank (ab 1.16): seit wann, bis wann (offen = noch krank) und wie (nur Hals oder Fieber/Körper)
      sick: isObj(wk.sick) && isDay(wk.sick.from) && SICK_LEVELS.includes(wk.sick.level) && (wk.sick.to == null || (isDay(wk.sick.to) && wk.sick.to >= wk.sick.from)) ? { from: wk.sick.from, to: wk.sick.to || null, level: wk.sick.level } : null,
      runner: wk.runner === 'beginner' || wk.runner === 'runner' ? wk.runner : null,
      strengthFixed: Array.isArray(wk.strengthFixed) ? [...new Set(wk.strengthFixed.filter(d => isWd(d) && strength.includes(d)))] : [],
      // fester Kraft-Plan je Krafttag (Wochentag → Plan); fehlt er, gilt der zuletzt genutzte Plan
      strengthPlan: isObj(wk.strengthPlan) ? Object.fromEntries(Object.entries(wk.strengthPlan).filter(([d, pk]) => strength.includes(Number(d)) && typeof pk === 'string' && (PLANS[pk] || pk === 'gym' || pk === 'rot'))) : {},
      // „Gym/Kurs“ je Krafttag mit eigenem Namen (z. B. Blaze)
      // Mobility-Tage mit Routine je Tag (sonst die zuletzt genutzte)
      mobility: mobDays,
      mobilityPlan: isObj(wk.mobilityPlan) ? Object.fromEntries(Object.entries(wk.mobilityPlan).filter(([d, id]) => mobDays.includes(Number(d)) && typeof id === 'string' && MOBILITY.routines.some(r => r.id === id))) : {},
      // Sauna-Tage (ab 1.7, Mobility → Recovery): stehen in „Heute dran“ mit einem Hinweis passend zum Training
      sauna: Array.isArray(wk.sauna) ? [...new Set(wk.sauna.filter(isWd))] : [],
      // harte Kurs-Tage (z. B. CrossFit): am Tag danach plant der Laufplan nur locker statt Qualität
      gymHard: Array.isArray(wk.gymHard) ? [...new Set(wk.gymHard.filter(d => isWd(d) && strength.includes(d) && isObj(wk.strengthPlan) && wk.strengthPlan[d] === 'gym'))] : [],
      gymNames: isObj(wk.gymNames) ? Object.fromEntries(Object.entries(wk.gymNames).filter(([d, n]) => isObj(wk.strengthPlan) && wk.strengthPlan[d] === 'gym' && strength.includes(Number(d)) && typeof n === 'string' && n.trim()).map(([d, n]) => [d, n.trim().slice(0, 30)])) : {} }
  };
}
// Unbekannte Felder (z. B. aus einer neueren Version) bleiben beim Speichern erhalten
const profileRaw = load(KEYS.profile, null);
const profileExtra = isObj(profileRaw) ? Object.fromEntries(Object.entries(profileRaw).filter(([k]) => !['hr', 'kit', 'week', 'yearKm', 'modules'].includes(k))) : {};
// Bis v35 galten ohne gespeicherte Geräte 12 kg und Bänder 10/20/30. Wer schon Daten hat, behält diesen Stand.
const LEGACY_KIT = { kb: [KB_DEFAULT], kbDefault: KB_DEFAULT, bands: [10, 20, 30] };
const kitMissing = !(isObj(profileRaw) && isObj(profileRaw.kit)), hadData = (() => { try { return [KEYS.entries, KEYS.gear, KEYS.choice, KEYS.plan, KEYS.session].some(k => localStorage.getItem(k) !== null); } catch (e) { return false; } })();
let profile = normProfile(kitMissing && hadData ? Object.assign({}, profileRaw, { kit: LEGACY_KIT }) : profileRaw);
function persistProfile() { profile = normProfile(profile); if (!store(KEYS.profile, Object.assign({}, profileExtra, profile))) saveFail(); }
if (kitMissing && hadData) persistProfile();
// Bänder: einzeln und je zwei kombiniert (z. B. „10+30“)
function bandOptions() {
  const b = profile.kit.bands.map(String), out = b.slice();
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) out.push(b[i] + '+' + b[j]);
  return out.length ? out : BANDS;
}
const hrZonesFrom = (max, rest) => HR_PCT.map(p => Math.round(rest + p * (max - rest)));
function zoneRange(n) {
  const z = profile.hr.z; if (!z || n < 1 || n > 5) return null;
  return n < 5 ? `${z[n - 1]}–${z[n] - 1} bpm` : T(`ab ${z[4]} bpm`, `from ${z[4]} bpm`);
}
// „Zone 2“ im Text um die eigenen bpm ergänzen
const hrize = t => String(t).replace(/[Zz]one ([1-5])(?! \()/g, (m, n) => { const r = zoneRange(Number(n)); return r ? `${m} (${r})` : m; });

const slotKey = (pk, sl) => pk + '.' + sl.id;
function validKg(v) { const n = Number(v); return v !== undefined && v !== null && v !== '' && Number.isFinite(n) && n >= 0 && n <= 60 ? n : KB_DEFAULT; }
// Gewählte Geräte in der Rangfolge der Wirksamkeit; gibt es keine passende Variante, bleibt Körpergewicht (geht immer)
// Nur Geräte, die im Profil eingetragen sind (Körpergewicht geht immer)
const owns = g => g === 'bw' || (g === 'kb' ? profile.kit.kb.length > 0 : g === 'db' ? profile.kit.db.length > 0 : g === 'band' ? profile.kit.bands.length > 0 : g === 'mini' ? profile.kit.mini === true : false);
// Reine Kettlebell-Pläne nur mit Kettlebell im Profil – und im Urlaub nur, wenn sie dort dazugeschaltet ist
// Hotel nur im Urlaub; Kettlebell-Pläne nur mit Kettlebell (im Urlaub nur, wenn sie für den Urlaub dazugeschaltet ist)
// Miniband-Plan nur mit Miniband im Profil (das kleine Band darf auch in den Urlaub)
const planOwned = pk => PLANS[pk].topOnly ? !!topRace() : PLANS[pk].vacationOnly ? !!vacation() : PLANS[pk].miniOnly ? owns('mini') : !PLANS[pk].kbOnly || (owns('kb') && (!vacation() || vacation().gear.kb));
const miniLevel = () => { const c = choices['mini.cfg']; return isObj(c) && MINI_LEVELS.includes(c.level) ? c.level : 'Medium'; };
function availableGears(sl, pk) {
  if (pk && PLANS[pk].kbOnly) return sl.v.kb ? ['kb'] : []; // Kettlebell-Pläne: Übungen ohne Kugel (Plank im Finisher) bleiben Körpergewicht
  if (pk && PLANS[pk].miniOnly) return ['bw'];
  const pg = planGear(pk || plan), act = ['kb', 'db', 'band', 'bw'].filter(g => pg[g] && owns(g)); if (!act.length) act.push('bw');
  return (sl.order || ['kb', 'db', 'band', 'bw']).filter(g => sl.v[g] && act.includes(g));
}
const LVL_LABEL = { leicht: T('leicht', 'easy'), mittel: T('mittel', 'medium'), schwer: T('schwer', 'hard') };
function resolve(pk, sl) {
  const avail = availableGears(sl, pk), c = isObj(choices[slotKey(pk, sl)]) ? choices[slotKey(pk, sl)] : {};
  // Ersatz nur, wenn es die Übung mit Geräten gäbe, aber nicht mit den gewählten; reine Körpergewicht-Übungen gehen immer
  const bwOnly = Object.keys(sl.v).every(k => k === 'bw'), fallback = !avail.length && !bwOnly, auto = !avail.includes(c.pref);
  const g = !auto ? c.pref : (avail[0] || (sl.v.bw ? 'bw' : Object.keys(sl.v)[0]));
  if (!avail.length) avail.push(g);
  const [name, reps, baseNote] = sl.v[g];
  // Körpergewicht in drei Stufen (nicht bei Übungen mit eigenen Stufen); mittel = wie beschrieben
  const mini = PLANS[pk].miniOnly ? miniLevel() : null;
  const lvls = g === 'bw' && !sl.stages && !mini && BW_LEVELS[name] ? BW_LEVELS[name] : null, lvl = lvls && ['leicht', 'schwer'].includes(c.lvl) ? c.lvl : 'mittel';
  const note = lvls && lvl !== 'mittel' ? tr(lvls[lvl === 'leicht' ? 0 : 1]) : baseNote;
  // Gewicht je Übung: Kettlebell (kg) und Kurzhantel (dbkg, je Hantel) getrennt gespeichert
  const kk = g === 'db' ? 'dbkg' : 'kg', bo = bandOptions(), kg = c[kk] === undefined || c[kk] === null ? (g === 'db' ? profile.kit.dbDefault : profile.kit.kbDefault) : validKg(c[kk]);
  const band = bo.includes(String(c.band)) ? String(c.band) : bo.includes(sl.band || '20') ? (sl.band || '20') : bo[0];
  const gearText = mini ? `Miniband ${mini}` : (g === 'kb' ? (kg > 0 ? `Kettlebell ${kgText(kg)} kg` : T('Kettlebell ohne Gewicht', 'Kettlebell without weight')) : g === 'db' ? dbText(kg, dbPair(name)) : g === 'band' ? bandLabel(band) : T('Körpergewicht', 'Body weight') + (lvls && lvl !== 'mittel' ? ' · ' + LVL_LABEL[lvl] : '')) + (fallback ? T(' (Ersatz)', ' (substitute)') : '');
  const cfg = mini ? 'mini:' + mini : g === 'kb' || g === 'db' ? g + ':' + kg : g === 'band' ? 'band:' + band : 'bw' + (lvl !== 'mittel' ? ':' + lvl : '');
  const hide = fallback && !sl.v.bw; // keine Variante mit den gewählten Geräten und keine ohne Gerät: ausblenden
  return { slot: sl, g, name, reps, note, kg, band, gearText, cfg, avail, auto, fallback, lvls, lvl, hide };
}
function stageOf(pk, sl) { if (!sl.stages) return null; const s = stages[slotKey(pk, sl)]; return sl.stages.includes(s) ? s : sl.stages[0]; }
/* Reihenfolge nach Position: erst alles im Stehen, dann Knien/Sitzen/Vierfüßler, zum Schluss liegend – nicht ständig hinlegen und aufstehen.
   Innerhalb einer Position bleibt die geplante Reihenfolge (Muskelgruppen wechseln weiter ab). Hängt von der gewählten Variante ab.
   Nicht im Sätze-Plan (Läufer): dort gelten Blöcke und „Zuletzt“ je Platz. */
const POSE_KNEEL = ['Fire Hydrant mit Miniband', 'Kickback mit Miniband', 'Bird Dog', 'Brustwirbel-Rotation im Vierfüßlerstand', 'Clean & Press im halben Kniestand', 'Pullover im Kniestand', 'Übergabe im Grätschsitz', 'Wrestler-Halo', 'Fersen tippen im Kniestand'];
const POSE_LIE = ['Clamshells', 'Clamshells mit Band', 'Clamshells mit Miniband', 'Hüftheben mit Miniband', 'Dead Bug', 'Dead Bug mit Band', 'Dead Bug mit Kettlebell', 'Dead Bug mit Kurzhantel', 'Floor Press', 'Floor Press mit Kurzhanteln', 'Pullover mit Kurzhantel', 'Squeeze Press mit Kurzhanteln', 'Hüftheben', 'Hüftheben mit Band', 'Kettlebell-Pullover',
  'Schwimmer in Bauchlage', 'Seitstütz', 'Squeeze Press am Boden', 'Unterarmstütz', 'Y-T-W in Bauchlage'];
const poseOf = name => POSE_LIE.includes(name) ? 2 : POSE_KNEEL.includes(name) ? 1 : 0;
const exList = (pk = plan) => {
  const l = PLANS[pk].slots.map(sl => resolve(pk, sl)).filter(x => !x.hide);
  return isSets(pk) ? l : l.map((x, i) => [x, i]).sort((a, b) => poseOf(a[0].name) - poseOf(b[0].name) || a[1] - b[1]).map(a => a[0]);
};
const isSets = (pk = plan) => PLANS[pk].mode === 'sets';
const isTabata = (pk = plan) => PLANS[pk].mode === 'tabata';
const isEmomPlan = (pk = plan) => PLANS[pk].mode === 'emom';
const isInterval = (pk = plan) => isTabata(pk) || isEmomPlan(pk);
function tabataCfg() { const c = isObj(choices['tabata.cfg']) ? choices['tabata.cfg'] : {}; return { rounds: TABATA_ROUNDS.includes(c.rounds) ? c.rounds : TABATA_DEFAULT.rounds, blockRest: TABATA_RESTS.includes(c.blockRest) ? c.blockRest : TABATA_DEFAULT.blockRest, work: 20, rest: 10 }; }
let tbCache = { key: '', seg: [] };
function tabataSegments() {
  const c = tabataCfg(), n = PLANS.tabata.slots.length, key = c.rounds + '/' + c.blockRest;
  if (tbCache.key === key) return tbCache.seg;
  // Zirkel: Runde für Runde alle Übungen (20″ Arbeit, 10″ Pause), nach der letzten Übung einer Runde die Rundenpause
  const seg = []; let t = 0;
  for (let r = 0; r < c.rounds; r++) {
    for (let b = 0; b < n; b++) {
      seg.push({ type: 'work', block: b, round: r, start: t, end: t + c.work }); t += c.work;
      if (b < n - 1) { seg.push({ type: 'rest', block: b, round: r, start: t, end: t + c.rest }); t += c.rest; }
    }
    if (r < c.rounds - 1) { seg.push({ type: 'blockrest', block: n - 1, round: r, start: t, end: t + c.blockRest }); t += c.blockRest; }
  }
  tbCache = { key, seg }; return seg;
}
// Runden je EMOM-Plan: eigene Auswahl (emomRounds/emomDefault, z. B. der kurze Finisher) oder die Standardwerte
const emomRounds = (pk = plan) => PLANS[pk].emomRounds || EMOM_ROUNDS, emomDefault = (pk = plan) => PLANS[pk].emomDefault || EMOM_DEFAULT.rounds;
function emomCfg(pk = plan) { const c = isObj(choices[pk + '.cfg']) ? choices[pk + '.cfg'] : {}; return { rounds: emomRounds(pk).includes(c.rounds) ? c.rounds : emomDefault(pk), work: 60 }; }
const intervalCfg = (pk = plan) => isTabata(pk) ? tabataCfg() : emomCfg(pk);
// EMOM: jede Minute die nächste Übung, Runde für Runde (Übung 1, 2, 3, 1, 2, 3, …)
let emCache = { key: '', seg: [] };
function emomSegments(pk) {
  const c = emomCfg(pk), n = PLANS[pk].slots.length, key = pk + '/' + c.rounds;
  if (emCache.key === key) return emCache.seg;
  const seg = []; let t = 0;
  for (let r = 0; r < c.rounds; r++) for (let b = 0; b < n; b++) { seg.push({ type: 'work', block: b, round: r, start: t, end: t + c.work }); t += c.work; }
  emCache = { key, seg }; return seg;
}
const segments = (pk = plan) => isTabata(pk) ? tabataSegments() : emomSegments(pk);
const workTotal = (pk = plan) => segments(pk).filter(x => x.type === 'work').length;
function phaseSecs(pk, i) { return isInterval(pk) && i === 1 ? segments(pk).at(-1).end : PLANS[pk].durations[i] * 60; }
// Kurzhanteln: Übungen „… mit Kurzhanteln“ (Mehrzahl) brauchen zwei gleiche Hanteln, „… mit Kurzhantel“/„Kurzhantel-Swing“ eine
const dbPair = name => /Kurzhanteln$/.test(name);
// Hinweis, sobald Kurzhanteln eingetragen sind (Profil → Geräte, Einrichtung)
const DB_PAIR_HINT = T('Übungen mit zwei Hanteln brauchen ein Paar gleicher Gewichte. Hast du von einem Gewicht nur eine, stell bei diesen Übungen ein anderes Gewicht ein.', 'Exercises with two dumbbells need a pair of the same weight. If you only have one of a weight, choose another weight for those exercises.');
const dbText = (kg, pair) => pair ? T(`Kurzhanteln 2 × ${kgText(kg)} kg`, `Dumbbells 2 × ${kgText(kg)} kg`) : T(`Kurzhantel ${kgText(kg)} kg`, `Dumbbell ${kgText(kg)} kg`);
const cfgText = c => !c ? '' : c === 'bw' ? T('Körpergewicht', 'Body weight') : /^bw:(leicht|schwer)$/.test(c) ? T('Körpergewicht', 'Body weight') + ' · ' + LVL_LABEL[c.slice(3)] : c.startsWith('kb:') || c.startsWith('db:') ? kgText(c.slice(3)) + ' kg' : c.startsWith('band:') ? bandLabel(c.slice(5)) : c;

/* ---------- Einträge & Vergleichbarkeit ---------- */
const strList = a => a === undefined || (Array.isArray(a) && a.every(x => typeof x === 'string'));
function validEntry(e) {
  if (!isObj(e) || !Object.prototype.hasOwnProperty.call(PLANS, e.plan) || !isDay(e.date) || !Number.isInteger(e.total) || e.total < 0 || e.total >= 10000) return false;
  if (e.mode !== undefined && !['sets', 'tabata', 'emom'].includes(e.mode)) return false;
  if (!strList(e.cfg) || !strList(e.names) || !strList(e.stages) || (e.at !== undefined && typeof e.at !== 'string')) return false;
  if ((e.mode === 'tabata' || e.mode === 'emom') && e.of !== undefined && !(Number.isInteger(e.of) && e.of > 0 && e.of < 1000)) return false;
  if (e.mode === 'sets') return e.v >= 3 ? Array.isArray(e.sets) && e.sets.every(r => Array.isArray(r) && r.every(v => v === null || (typeof v === 'number' && Number.isFinite(v)))) : isObj(e.sets);
  return true;
}
const entriesLoaded = loadList(KEYS.entries, validEntry);
let saved = entriesLoaded.ok; const savedKeep = entriesLoaded.keep;
function persistEntries() { const ok = store(KEYS.entries, saved.concat(savedKeep)); if (!ok) saveFail(); renderBackupBanner(); return ok; }
function entryCount(e) { if (e.v >= 3 && Array.isArray(e.cfg)) return e.cfg.length; return Number.isInteger(e.exerciseCount) && e.exerciseCount > 0 ? e.exerciseCount : (e.plan === 'wed' ? 11 : e.plan === 'sun' ? 6 : 7); }
function legacyCfg(e) {
  const w = n => { const v = e.weights && e.weights[n], x = Number(v); return v !== undefined && v !== null && Number.isFinite(x) ? x : KB_DEFAULT; };
  return PLANS.wed.slots.map(sl => {
    const m = LEGACY_WED[sl.id];
    if (m[0] === 'bw') return 'bw';
    if (m[0] === 'kb') return 'kb:' + w(m[1]);
    const v = (e.equipment && e.equipment[m[1]]) || m[2];
    if (v === 'kb') return 'kb:' + w(m[1]);
    const b = String(v).replace('band', '');
    return BANDS.includes(b) ? 'band:' + b : 'kb:' + w(m[1]);
  });
}
// Vergleichbar unabhängig von der Reihenfolge (Zirkel werden nach Position sortiert); Sätze-Plan bleibt je Platz
const sigCfg = (pk, c) => (PLANS[pk] && isSets(pk) ? c : c.slice().sort()).join(',');
function entrySig(e) {
  if (e.v >= 3 && Array.isArray(e.cfg)) return e.plan + '|' + e.cfg.length + '|' + sigCfg(e.plan, e.cfg) + (Array.isArray(e.stages) ? '|' + e.stages.join(',') : '');
  const n = entryCount(e);
  if (e.plan === 'wed' && n === PLANS.wed.slots.length) return 'wed|' + n + '|' + sigCfg('wed', legacyCfg(e));
  return e.plan + '|' + n + '|legacy';
}
function currentCfg(pk = plan) {
  const c = exList(pk).map(x => x.cfg);
  if (isTabata(pk)) { const t = tabataCfg(); c.push('rounds:' + t.rounds, 'pause:' + t.blockRest, 'zirkel'); }
  else if (isEmomPlan(pk)) c.push('rounds:' + emomCfg(pk).rounds);
  return c;
}
function currentSig(pk = plan) {
  const c = currentCfg(pk);
  return pk + '|' + c.length + '|' + sigCfg(pk, c) + (isSets(pk) ? '|' + PLANS[pk].slots.map(sl => stageOf(pk, sl) || '').join(',') : '');
}
const comparable = e => entrySig(e) === currentSig(e.plan);
const SHORT = EN ? { 'Split Squat': 'Split', 'Einarmiges Rudern': 'Row', 'Rudern mit Band': 'Row', 'Y-T-W in Bauchlage': 'Y-T-W', 'Brustdrücken mit Band': 'Press', 'Liegestütze erhöht': 'Push-ups', 'Einbeiniges Wadenheben': 'Calves', 'Wadenheben mit gebeugtem Knie': 'Bent-knee calves', 'Wadenheben mit gebeugtem Knie und Band': 'Bent-knee calves', 'Wadenheben mit gebeugtem Knie und Kurzhantel': 'Bent-knee calves', 'Einbeiniges Kreuzheben': 'SL deadlift', 'Suitcase March': 'March', 'Kettlebell-Swing': 'Swing', 'Kettlebell-Swing (beidarmig)': 'Swing', 'Hüftheben mit Band': 'Bridge', 'Split Squat mit Kurzhanteln': 'Split', 'Einarmiges Rudern mit Kurzhantel': 'Row', 'Floor Press mit Kurzhanteln': 'Floor press', 'Einbeiniges Wadenheben mit Kurzhantel': 'Calves', 'Einbeiniges Kreuzheben mit Kurzhantel': 'SL deadlift', 'Suitcase March mit Kurzhantel': 'March', 'Kurzhantel-Swing': 'Swing' } : { 'Split Squat': 'Split', 'Einarmiges Rudern': 'Rudern', 'Rudern mit Band': 'Rudern', 'Y-T-W in Bauchlage': 'Y-T-W', 'Brustdrücken mit Band': 'Drücken', 'Liegestütze erhöht': 'Liegest.', 'Einbeiniges Wadenheben': 'Waden', 'Wadenheben mit gebeugtem Knie': 'Waden gebeugt', 'Wadenheben mit gebeugtem Knie und Band': 'Waden gebeugt', 'Wadenheben mit gebeugtem Knie und Kurzhantel': 'Waden gebeugt', 'Einbeiniges Kreuzheben': 'EB-Kreuzh.', 'Suitcase March': 'March', 'Kettlebell-Swing': 'Swing', 'Kettlebell-Swing (beidarmig)': 'Swing', 'Hüftheben mit Band': 'Hüftheben', 'Split Squat mit Kurzhanteln': 'Split', 'Einarmiges Rudern mit Kurzhantel': 'Rudern', 'Floor Press mit Kurzhanteln': 'Floor Press', 'Einbeiniges Wadenheben mit Kurzhantel': 'Waden', 'Einbeiniges Kreuzheben mit Kurzhantel': 'EB-Kreuzh.', 'Suitcase March mit Kurzhantel': 'March', 'Kurzhantel-Swing': 'Swing' };
const shortName = n => SHORT[n] || tr(n);
function resultText(e) {
  if (e.mode === 'sets') {
    const parts = e.v >= 3 ? e.sets.map((r, i) => `${shortName((e.names && e.names[i]) || '?')} ${r.map(x => x ?? '–').join('/')}`)
      : Object.entries(e.sets).map(([n, x]) => `${shortName(n)} ${(x.reps || []).map(r => r ?? '–').join('/')}`);
    return parts.join(' · ') + ` · Σ ${e.total} ${T('Wdh.', 'reps')}`;
  }
  if (e.mode === 'tabata' || e.mode === 'emom') { const r = (e.cfg || []).find(c => String(c).startsWith('rounds:')); return T(`${e.total} von ${e.of} ${e.mode === 'emom' ? 'Minuten' : 'Intervallen'}${e.total >= e.of ? ' · komplett' : ''}${r ? ' · ' + r.slice(7) + ' Runden' : ''}`, `${e.total} of ${e.of} ${e.mode === 'emom' ? 'minutes' : 'intervals'}${e.total >= e.of ? ' · complete' : ''}${r ? ' · ' + r.slice(7) + ' rounds' : ''}`); }
  const n = entryCount(e);
  return T(`${Math.floor(e.total / n)} Runden + ${e.total % n} Übungen`, `${Math.floor(e.total / n)} rounds + ${e.total % n} exercises`);
}

/* ---------- Ton, Sprachansagen & Wake Lock ---------- */
let soundEnabled = load(KEYS.sound, true) !== false;
let audioOpt = load(KEYS.audio, {}); if (!isObj(audioOpt)) audioOpt = {};
audioOpt = { voice: audioOpt.voice !== false, loud: audioOpt.loud === true };
// iPhone (Audio Session API): „playback“ klingt auch bei Stummschalter, kann aber laufende Musik unterbrechen – daher nur auf Wunsch
const hasAudioSession = () => 'audioSession' in navigator;
function applyAudioSession() { try { if (hasAudioSession()) navigator.audioSession.type = audioOpt.loud ? 'playback' : 'auto'; } catch (e) { } }
applyAudioSession();
let audioCtx = null;
function audioReady() { if (!soundEnabled) return; applyAudioSession(); try { audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { }); } catch (e) { } primeSpeech(); }
// Sprachansagen nur mit Stimmen, die auf dem Gerät laufen (localService) – Online-Stimmen würden Text an fremde Server schicken
let voice = null, speechPrimed = false, sayTimer = null;
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices().filter(v => v.localService), lang = v => String(v.lang).replace('_', '-').toLowerCase();
    voice = EN ? vs.find(v => lang(v) === 'en-gb' && v.default) || vs.find(v => lang(v).startsWith('en') && v.default) || vs.find(v => lang(v) === 'en-gb') || vs.find(v => lang(v) === 'en-us') || vs.find(v => lang(v).startsWith('en')) || null
      : vs.find(v => lang(v) === 'de-de' && v.default) || vs.find(v => lang(v) === 'de-de') || vs.find(v => lang(v).startsWith('de')) || null;
  } catch (e) { voice = null; }
  if (typeof renderAudioRows === 'function') renderAudioRows();
}
const speechOk = () => 'speechSynthesis' in window && !!voice;
const speakable = t => EN ? String(t)
  .replace(/(\d+):(\d{2})\s*min\b/g, (_, m, s) => `${m} ${m === '1' ? 'minute' : 'minutes'}${s === '00' ? '' : ' ' + Number(s)}`)
  .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 to $2').replace(/\bsec\b/g, 'seconds').replace(/\bmin\b/g, 'minutes').replace(/\breps\b/g, 'reps')
  .replace(/(\d)\s*m\b/g, '$1 metres').replace(/(\d)\s*kg\b/g, '$1 kilos').replace(/\s*×\s*/g, ' times ').replace(/\s*·\s*/g, ', ').replace(/\s&\s/g, ' and ').replace(/([a-z])\/([a-z])/gi, '$1 and $2')
  : String(t)
  .replace(/(\d+):(\d{2})\s*Min\./g, (_, m, s) => `${m} ${m === '1' ? 'Minute' : 'Minuten'}${s === '00' ? '' : ' ' + Number(s)}`)
  .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 bis $2').replace(/\bSek\./g, 'Sekunden').replace(/\bMin\./g, 'Minuten').replace(/\bWdh\./g, 'Wiederholungen')
  .replace(/(\d)\s*m\b/g, '$1 Meter').replace(/(\d)\s*kg\b/g, '$1 Kilo').replace(/\s*×\s*/g, ' mal ').replace(/\s*·\s*/g, ', ').replace(/\s&\s/g, ' und ').replace(/([a-zäöü])\/([a-zäöü])/gi, '$1 und $2');
// iOS spricht erst, nachdem die erste Ansage durch ein Antippen ausgelöst wurde
function primeSpeech() { if (speechPrimed || !audioOpt.voice || !speechOk()) return; try { const u = new SpeechSynthesisUtterance(' '); u.voice = voice; u.volume = 0; speechSynthesis.speak(u); speechPrimed = true; } catch (e) { } }
function say(text, delay = 350) {
  if (!soundEnabled || !audioOpt.voice || !speechOk() || !text) return;
  const go = () => { try { if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(speakable(text)); u.voice = voice; u.lang = voice.lang; u.rate = 1.05; speechSynthesis.speak(u); } catch (e) { } };
  clearTimeout(sayTimer);
  if (delay > 0) sayTimer = setTimeout(go, delay); else go();
}
if ('speechSynthesis' in window) { pickVoice(); try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) { } }
function tone(freq, dur = 0.11, delay = 0, vol = 0.2) {
  if (!soundEnabled || !audioCtx) return;
  const t = audioCtx.currentTime + delay, o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + dur + 0.01);
}
function cue(kind) {
  if (!soundEnabled) return;
  if (kind === 'count') tone(760, 0.085);
  else if (kind === 'step') { tone(900, 0.11); tone(1120, 0.15, 0.13); }
  else if (kind === 'phase') { tone(760, 0.13); tone(980, 0.13, 0.18); tone(1180, 0.2, 0.36); }
  else if (kind === 'work') { tone(880, 0.12); tone(1320, 0.22, 0.14); }
  else if (kind === 'rest') tone(520, 0.3);
  else if (kind === 'finish') { tone(740, 0.15); tone(930, 0.15, 0.2); tone(1175, 0.4, 0.42); }
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on) { if (!wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } }
    else if (wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); }
  } catch (e) { wakeLock = null; }
}

/* ---------- Trainingszustand ---------- */
let plan = PLANS[load(KEYS.plan, 'wed')] ? load(KEYS.plan, 'wed') : 'wed';
let phase = 0, elapsed = 0, running = false, startedAt = 0, completions = 0, sessionSaved = false, timed = null, emom = null, rest = null, runReps = {}, tabataDone = 0, tbBlock = -1;
let lastScene = null, lastSecond = null, phaseCueSecond = null, timedPick = {};

function parseStep(label) { const m = label.match(/^(\d+):(\d+)(?:\s*×\s*(\d+))?/); return { seconds: Number(m[1]) * 60 + Number(m[2]), times: Number(m[3] || 1) }; }
function buildSteps(items) {
  let at = 0; const out = [];
  items.forEach(([d, name], group) => { const p = parseStep(d); for (let part = 0; part < p.times; part++) { out.push({ name: tr(name) + (p.times === 2 ? (part === 0 ? T(' · links', ' · left') : T(' · rechts', ' · right')) : ''), base: name, group, part, parts: p.times, start: at, end: at + p.seconds }); at += p.seconds; } });
  return out;
}
const STEPS = Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, { warmup: buildSteps(p.warmup), cooldown: buildSteps(p.cooldown) }]));
const durationSecs = () => phaseSecs(plan, phase);
// Welche Übung das Intervall gerade zeigt: Arbeit = diese, Pause = die nächste (Tabata-Zirkel), Rundenpause = die erste
const segShown = sg => sg.type === 'work' ? sg.block : sg.type === 'blockrest' ? (isTabata() ? 0 : sg.block + 1) : isTabata() ? sg.block + 1 : sg.block;
function currentSeg() { const t = secNow(), sg = segments(); return sg.find(x => t < x.end) || sg.at(-1); }
const workDoneAt = t => segments().filter(x => x.type === 'work' && x.end <= t + 0.01).length;
const secNow = () => running ? elapsed + (Date.now() - startedAt) / 1000 : elapsed;
const isFinished = () => phase === 2 && !running && elapsed >= durationSecs();
/* Satzpause statt Gesamt-Timer (ab 1.15): Im Sätze-Plan (Läufer, Highlight) läuft im Kraftteil keine Gesamtzeit mehr ab – er endet erst mit
   „Cooldown →“. Nach jedem eingetragenen Satz startet die Pause des Blocks: Kraft (3 Sätze) 90 Sek., sonst 45 Sek. (Schoenfeld 2016:
   längere Pausen bringen mehr Kraft). Die Pause läuft auf der Trainingsuhr – „Ⅱ“ hält sie mit an. */
const openMain = () => isSets() && phase === 1;
const restOf = sl => sl.emom ? 0 : sl.rest || (sl.sets >= 3 ? 90 : 45);
const restLeft = () => rest ? Math.max(0, rest.start + rest.secs - secNow()) : 0;
let lastRest = 90;
function startRest(secs) {
  if (!secs || !openMain() || !running || emom || sessionSaved) return;
  audioReady(); lastRest = secs; rest = { start: secNow(), secs }; lastSecond = null; cue('rest');
  persistSession(); renderControls(); updateClock();
}
function endRest(early) {
  if (!rest) return;
  rest = null; lastSecond = null;
  if (!early) { cue('work'); say(T('Pause vorbei. Nächster Satz.', 'Rest over. Next set.')); }
  persistSession(); renderControls(); updateClock();
}
function currentStep() { const st = phase === 0 ? STEPS[plan].warmup : STEPS[plan].cooldown, t = secNow(); return st.find(s => t < s.end) || st[st.length - 1]; }
function emptyReps(pk) { return isSets(pk) ? Object.fromEntries(PLANS[pk].slots.map(sl => [sl.id, Array(sl.sets).fill('')])) : {}; }
const hasReps = () => Object.values(runReps).some(a => a.some(v => v !== ''));
const sessionActive = () => !sessionSaved && (running || elapsed > 0 || phase > 0 || completions > 0 || hasReps());
const mainName = () => isTabata() ? 'Tabata' : isEmomPlan() ? 'EMOM' : isSets() ? T('Kraftteil', 'Strength part') : T('Zirkel', 'Circuit');
function resetCues() { lastScene = null; lastSecond = null; phaseCueSecond = null; }
function resetState() { tabataDone = 0; tbBlock = -1; phase = 0; elapsed = 0; running = false; startedAt = 0; completions = 0; sessionSaved = false; timed = null; emom = null; rest = null; runReps = emptyReps(plan); resetCues(); keepAwake(false); }
runReps = emptyReps(plan);

// Laufende Einheit sichern, damit ein Neuladen oder Schließen der App nichts verliert
// Je Tab eine Kennung (ab 1.15): Ein zweiter, untätiger Tab löscht beim Schließen nicht mehr die laufende Einheit des ersten
const TAB_ID = uid(); let sessionTab = null; // sessionTab: Einheit, die dieser Tab beim Laden übernommen hat
function persistSession() {
  if (!sessionActive()) { try { const cur = load(KEYS.session, null); if (sessionSaved || !isObj(cur) || !cur.tab || cur.tab === TAB_ID || cur.tab === sessionTab) localStorage.removeItem(KEYS.session); } catch (e) { } return; }
  store(KEYS.session, { plan, phase, elapsed, running, startedAt, completions, timed, emom, rest, runReps, tabataDone, tab: TAB_ID, at: Date.now() });
}
/* Unterbrechung (ab 1.15): War die App länger als 20 Sek. im Hintergrund (Bildschirm gesperrt, Anruf, App-Wechsel) oder wurde sie beendet,
   läuft die Uhr nicht einfach weiter – sonst galten Tabata/EMOM danach als „komplett“ und wurden automatisch gespeichert. Die Einheit
   pausiert an der Stelle, an der du weg warst; „▶ Weiter“ setzt fort. */
const AWAY_MAX = 20e3;
let awayAt = null;
function restoreSession() {
  const s = load(KEYS.session, null);
  if (!isObj(s) || !PLANS[s.plan] || Date.now() - Number(s.at || 0) > 6 * 3600e3) return false;
  plan = s.plan; phase = [0, 1, 2].includes(s.phase) ? s.phase : 0; elapsed = Number(s.elapsed) || 0; running = !!s.running; startedAt = Number(s.startedAt) || Date.now(); sessionTab = s.tab || null;
  // beendet und später wieder geöffnet: an der Stelle des letzten Speicherns pausieren statt die Zwischenzeit mitzuzählen
  if (running && Date.now() - Number(s.at || 0) > AWAY_MAX) { elapsed = Math.max(0, elapsed + (Number(s.at) - startedAt) / 1000); running = false; startedAt = Date.now(); }
  completions = Number.isInteger(s.completions) ? s.completions : 0; timed = isObj(s.timed) ? s.timed : null; emom = isObj(s.emom) ? s.emom : null; rest = isObj(s.rest) && s.rest.secs > 0 ? s.rest : null;
  tabataDone = Number.isInteger(s.tabataDone) ? s.tabataDone : 0;
  runReps = emptyReps(plan);
  if (isObj(s.runReps)) for (const k of Object.keys(runReps)) if (Array.isArray(s.runReps[k])) runReps[k] = runReps[k].map((_, i) => String(s.runReps[k][i] ?? ''));
  return sessionActive();
}

/* ---------- Ablauf ---------- */
// Ansagen: Phase mit erster Übung, jeder Schritt, Seitenwechsel, Rundenende
const stepSpeech = s => s.part === 1 ? T('Seitenwechsel', 'Switch sides') : tr(s.base) + (s.parts === 2 ? T(', links beginnen', ', start left') : '');
function phaseSpeech() {
  if (phase === 1) {
    const x = exList()[0];
    if (isTabata()) return T(`Tabata. ${x.name}. Los!`, `Tabata. ${tr(x.name)}. Go!`);
    if (isEmomPlan()) return T(`EMOM, ${Math.round(durationSecs() / 60)} Minuten. Erste Übung: ${x.name}, ${x.reps}.`, `EMOM, ${Math.round(durationSecs() / 60)} minutes. First exercise: ${tr(x.name)}, ${tr(x.reps)}.`);
    if (isSets()) return T(`Kraftteil. Erste Übung: ${x.name}, ${x.reps}.`, `Strength part. First exercise: ${tr(x.name)}, ${tr(x.reps)}.`);
    return T(`Zirkel, ${Math.round(durationSecs() / 60)} Minuten. Erste Übung: ${x.name}, ${x.reps}.`, `Circuit, ${Math.round(durationSecs() / 60)} minutes. First exercise: ${tr(x.name)}, ${tr(x.reps)}.`);
  }
  return (phase === 0 ? T('Aufwärmen. ', 'Warm-up. ') : 'Cooldown. ') + stepSpeech(currentStep());
}
function signalCountdown(id, remaining, speech) {
  if (lastScene !== id) { if (lastScene !== null) { cue('step'); if (speech) say(speech); } lastScene = id; lastSecond = null; }
  const sec = Math.ceil(remaining);
  if (sec !== lastSecond) { lastSecond = sec; if (running && sec >= 1 && sec <= 3) cue('count'); }
}
function tick() {
  if (!running) return;
  let guard = 0;
  while (running && !openMain() && secNow() >= durationSecs() && guard++ < 4) {
    const over = secNow() - durationSecs();
    if (phase === 2) { elapsed = durationSecs(); running = false; timed = null; emom = null; rest = null; cue('finish'); keepAwake(false); persistSession(); renderPhase(); if (isInterval()) { say(T('Training geschafft.', 'Workout done.'), 900); saveSession(localDay()); } else { say(T('Training geschafft. Jetzt speichern.', 'Workout done. Save it now.'), 900); toast(T('Training geschafft – jetzt speichern.', 'Workout done – save it now.')); } return; }
    if (phase === 1 && isInterval()) tabataDone = workTotal();
    phase++; timed = null; emom = null; rest = null; elapsed = Math.max(0, over); startedAt = Date.now(); resetCues(); cue('phase'); say(phaseSpeech(), 650);
    toast(phase === 1 ? T(mainName() + ' läuft.', mainName() + ' running.') : T('Jetzt Cooldown.', 'Cooldown now.'));
    persistSession(); renderPhase(); renderList();
  }
  if (phase !== 1) { const s = currentStep(); signalCountdown(phase + '-' + s.group + '-' + s.start, s.end - secNow(), stepSpeech(s)); }
  else if (isInterval()) {
    const sg = currentSeg(), id = 'tb-' + sg.start;
    if (lastScene !== id) {
      if (lastScene !== null) {
        cue(sg.type === 'work' ? 'work' : 'rest');
        const ex = exList(), last = intervalCfg().rounds - 1;
        if (isEmomPlan()) say((sg.block === 0 ? (sg.round === last ? T('Letzte Runde. ', 'Last round. ') : T(`Runde ${sg.round + 1}. `, `Round ${sg.round + 1}. `)) : '') + `${tr(ex[sg.block].name)}, ${tr(ex[sg.block].reps)}`);
        else if (sg.type === 'blockrest') say((sg.round + 1 === last ? T('Pause. Letzte Runde. ', 'Rest. Last round. ') : T(`Pause. Runde ${sg.round + 2}. `, `Rest. Round ${sg.round + 2}. `)) + T('Als Nächstes: ', 'Next: ') + tr(ex[0].name));
        else if (sg.type === 'rest') say(T('Als Nächstes: ', 'Next: ') + tr(ex[sg.block + 1].name));
        else if (sg.type === 'work') say(T('Los!', 'Go!'));
      }
      lastScene = id; lastSecond = null; if (sg.block !== tbBlock) { tbBlock = sg.block; renderList(); }
    }
    const sec = Math.ceil(sg.end - secNow());
    if (sec !== lastSecond) { lastSecond = sec; if (sec >= 1 && sec <= 3) cue('count'); }
  }
  else {
    const rem = Math.ceil(durationSecs() - secNow());
    if (openMain()) { if (rest) { const left = restLeft(); if (left <= 0) endRest(false); else { const sec = Math.ceil(left); if (sec !== lastSecond) { lastSecond = sec; if (sec >= 1 && sec <= 3) cue('count'); } } } }
    else if (rem !== phaseCueSecond) { phaseCueSecond = rem; if (rem >= 1 && rem <= 3) cue('count'); if (rem === 60) say(T('Noch eine Minute.', 'One minute left.'), 0); }
    if (timed) {
      const pr = Math.max(0, secNow() - timed.start), seg = Math.min(timed.sides - 1, Math.floor(pr / timed.seconds));
      if (pr >= timed.seconds * timed.sides) { cue('step'); timed = null; finishExercise(true); toast(T('✓ Zeitübung geschafft und gezählt.', '✓ Timed exercise done and counted.')); }
      else signalCountdown('t-' + timed.index + '-' + seg, (seg + 1) * timed.seconds - pr, T('Seitenwechsel', 'Switch sides'));
    }
    if (emom) {
      const pr = Math.max(0, secNow() - emom.start);
      if (pr >= emom.minutes * 60) { emom = null; cue('finish'); say(T('EMOM fertig. Wiederholungen eintragen.', 'EMOM done. Enter your reps.'), 900); toast(T('✓ EMOM fertig – Wiederholungen eintragen.', '✓ EMOM done – enter your reps.')); persistSession(); renderEmom(); }
      else { const m = Math.floor(pr / 60); signalCountdown('e-' + m, (m + 1) * 60 - pr, T('Minute ', 'Minute ') + (m + 1)); }
    }
  }
  updateClock(); guideSync();
}
function play() {
  if (sessionSaved) return;
  if (isFinished()) { saveSession(localDay()); return; }
  if (running) { elapsed = secNow(); running = false; keepAwake(false); toast(T('Pausiert.', 'Paused.')); }
  else { audioReady(); startedAt = Date.now(); running = true; if (elapsed === 0 && phase === 0) { cue('phase'); say(phaseSpeech(), 650); } keepAwake(true); }
  persistSession(); renderControls(); renderCurrent(); renderEmom(); tick();
}
function skip() {
  if (sessionSaved || isFinished()) return;
  audioReady();
  if (phase === 2) { elapsed = durationSecs(); running = false; timed = null; emom = null; rest = null; cue('finish'); keepAwake(false); persistSession(); renderPhase(); toast(T('Training beendet – jetzt speichern.', 'Workout finished – save it now.')); return; }
  if (phase === 1 && isInterval()) tabataDone = workDoneAt(secNow());
  phase++; elapsed = 0; startedAt = Date.now(); timed = null; emom = null; rest = null; resetCues(); cue('phase'); if (running) say(phaseSpeech(), 650);
  toast(phase === 1 ? T(mainName() + ' gestartet.', mainName() + ' started.') : T('Jetzt kommt das Cooldown.', 'Cooldown is next.'));
  persistSession(); renderPhase(); renderList();
}
function resetTraining() {
  if (sessionActive() && !confirm(T('Aktuelles Training zurücksetzen? Nicht gespeicherte Fortschritte gehen verloren.', 'Reset the current workout? Unsaved progress will be lost.'))) return;
  resetState(); persistSession(); renderAll();
}
function setPlan(p) {
  if (p === plan || !PLANS[p]) return;
  if (sessionActive() && !confirm(T('Zum anderen Plan wechseln? Der aktuelle, nicht gespeicherte Durchgang geht verloren.', 'Switch to the other plan? The current unsaved session will be lost.'))) return;
  plan = p; store(KEYS.plan, p); resetState(); persistSession(); renderAll(); window.scrollTo({ top: 0 });
}
function finishExercise(fromTimer) {
  if (isSets() || isInterval() || phase !== 1 || sessionSaved || (timed && !fromTimer)) return;
  completions++; resetCues();
  const ex = exList(), n = ex.length, nx = ex[completions % n];
  if (!fromTimer) toast(completions % n === 0 ? T('🎉 Runde ' + completions / n + ' geschafft!', '🎉 Round ' + completions / n + ' done!') : '✓ ' + tr(ex[(completions - 1) % n].name));
  say((completions % n === 0 ? T(`Runde ${completions / n} geschafft. `, `Round ${completions / n} done. `) : '') + `${tr(nx.name)}, ${tr(nx.reps)}`, fromTimer ? 350 : 0);
  persistSession(); renderList(); renderCurrent(); renderControls(); renderStats();
}
function undo() {
  if (isSets() || isInterval() || completions < 1 || sessionSaved || timed) return;
  completions--; persistSession(); renderList(); renderCurrent(); renderControls(); renderStats(); toast(T('Letzte Übung zurückgenommen.', 'Last exercise undone.'));
}
function timedParams(reps) { const m = String(reps).match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*Sek\./); return m ? { min: Number(m[1]), max: Number(m[2] || m[1]), sides: /je Seite/.test(reps) ? 2 : 1 } : null; }
function startTimed() {
  if (phase !== 1 || !running || timed || isSets()) return;
  const ex = exList(), off = completions % ex.length, tp = timedParams(ex[off].reps); if (!tp) return;
  audioReady();
  const secs = tp.min === tp.max ? tp.min : Number($('timedlength').value) || tp.max;
  timed = { index: completions, seconds: secs, sides: tp.sides, start: secNow() }; resetCues(); cue('step'); say(tp.sides === 2 ? T('Los, links beginnen', 'Go, start left') : T('Los', 'Go'));
  persistSession(); renderCurrent(); renderControls();
}
function startEmom() { if (!isSets() || phase !== 1 || !running || emom) return; audioReady(); rest = null; emom = { start: secNow(), minutes: 3 }; resetCues(); cue('step'); say(T('Minute 1', 'Minute 1')); persistSession(); renderEmom(); }
function buildSetsEntry(date) {
  const ex = exList();
  const sets = ex.map(x => runReps[x.slot.id].map(v => v === '' ? null : Math.max(0, Math.round(Number(String(v).replace(',', '.'))) || 0)));
  const units = ex.map(x => /Sek\./.test(x.reps) ? 'Sek.' : 'Wdh.');
  const total = sets.reduce((sum, r, i) => units[i] === 'Sek.' ? sum : sum + r.reduce((a, b) => a + (b || 0), 0), 0);
  return { v: 3, id: uid(), date, plan, mode: 'sets', total: Math.min(total, 9999), cfg: ex.map(x => x.cfg), names: ex.map(x => x.name), stages: PLANS[plan].slots.map(sl => stageOf(plan, sl) || ''), units, sets, at: new Date().toISOString() };
}
function saveSession(date, opts = {}) {
  const manual = !!opts.manual;
  let entry;
  if (isSets()) {
    if (!hasReps() && !confirm(T('Du hast noch keine Sätze eingetragen. Trotzdem speichern?', "You haven't entered any sets yet. Save anyway?"))) return false;
    entry = buildSetsEntry(date);
  } else if (isInterval()) {
    const of = workTotal(), total = manual ? of : (phase === 1 ? workDoneAt(secNow()) : tabataDone);
    entry = { v: 3, id: uid(), date, plan, mode: PLANS[plan].mode, total, of, cfg: currentCfg(), names: exList().map(x => x.name), at: new Date().toISOString() };
  } else {
    const total = manual ? opts.total : completions;
    if (total === 0 && !confirm(T('Du hast noch keine Übung erfasst. Trotzdem speichern?', "You haven't logged any exercise yet. Save anyway?"))) return false;
    const ex = exList();
    entry = { v: 3, id: uid(), date, plan, total, cfg: currentCfg(), names: ex.map(x => x.name), at: new Date().toISOString() };
  }
  if (manual) entry.manual = true;
  const sig = entrySig(entry), prev = saved.filter(e => e.plan === entry.plan && entrySig(e) === sig);
  saved.push(entry); const ok = persistEntries();
  if (!ok) {
    // ab 1.15: nicht „Gespeichert“ melden und die laufende Einheit nicht verwerfen – sie bleibt offen und lässt sich später speichern
    saved.pop(); renderAll();
    alert(T('Speichern fehlgeschlagen – der Speicher des Browsers ist voll. Die Einheit bleibt offen: Exportiere unter Mehr → Daten ein Backup, lösche alte Daten oder andere Seiten-Daten dieser Adresse und speichere dann noch einmal.', 'Saving failed – the browser storage is full. The session stays open: export a backup under More → Data, delete old data or other site data for this address and then save again.'));
    return false;
  }
  if (!manual) { sessionSaved = true; running = false; timed = null; emom = null; keepAwake(false); }
  if (isSets()) runReps = emptyReps(plan);
  persistSession(); renderAll();
  toast(isInterval() && !manual ? T(`✓ ${mainName()} geschafft und gespeichert.`, `✓ ${mainName()} done and saved.`) : T('✓ Gespeichert. Du findest die Einheit im Verlauf.', '✓ Saved. You will find the session in the history.'));
  openRate(entry.id, progressNotes(entry, prev));
  return true;
}

/* ---------- Fortschritt: Bestwerte und Hinweise zur Steigerung ---------- */
const byNewest = (a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || ''));
const rpeOf = e => Number.isInteger(e.rpe) && e.rpe >= 1 && e.rpe <= 10 ? e.rpe : null;
const repTop = reps => { const m = String(reps).match(/(\d+)\s*[–-]\s*(\d+)/) || String(reps).match(/(\d+)/); return m ? Number(m[2] || m[1]) : null; };
const totalText = e => e.mode === 'sets' ? e.total + T(' Wdh.', ' reps') : T(`${Math.floor(e.total / entryCount(e))} Runden + ${e.total % entryCount(e)}`, `${Math.floor(e.total / entryCount(e))} rounds + ${e.total % entryCount(e)}`);
// Doppelte Progression: Erst wenn alle Sätze die Obergrenze erreichen, wird es schwerer (Stufe, Gewicht, Band)
// Stelle der Übung in einem älteren Eintrag: gleicher Aufbau → gleiche Stelle; sonst (z. B. neue Übung im Plan) über den Namen
function lastIdx(e, i) {
  const ex = exList(), names = Array.isArray(e.names) ? e.names : [], nm = ex[i] && ex[i].name;
  if ((e.cfg || []).length === ex.length) return i;
  return nm && names.filter(n => n === nm).length === 1 ? names.indexOf(nm) : -1;
}
function setsAdvice(e, i) {
  const ex = exList(), x = ex[i];
  if (!x || !e || e.mode !== 'sets' || e.plan !== plan || !Array.isArray(e.sets)) return null;
  const j = lastIdx(e, i), st = stageOf(plan, x.slot) || '';
  if (j < 0 || (e.cfg || [])[j] !== x.cfg || ((e.stages || [])[j] || '') !== st) return null;
  const top = repTop(x.reps), r = e.sets[j];
  if (!top || !Array.isArray(r) || r.length < x.slot.sets || !r.every(v => typeof v === 'number' && v >= top)) return null;
  const sl = x.slot, k = sl.stages ? sl.stages.indexOf(st) : -1;
  if (sl.stages && k >= 0 && k < sl.stages.length - 1) return { text: T('Nächste Stufe: ', 'Next stage: ') + tr(sl.stages[k + 1]), stage: sl.stages[k + 1] };
  if (x.lvls && x.lvl !== 'schwer') { const to = x.lvl === 'leicht' ? 'mittel' : 'schwer'; return { text: T('Nächste Stufe: ', 'Next level: ') + LVL_LABEL[to], lvl: to }; }
  const heavier = x.g === 'kb' ? T('Schwerere Kugel', 'Heavier bell') : T('Schwerere Hantel', 'Heavier dumbbell'), weighted = x.g === 'kb' || x.g === 'db';
  // ab 1.15: schwerste eigene Kugel/Hantel erreicht – „Mehr Gewicht“ geht zu Hause nicht. Schweres Krafttraining verbessert die Laufökonomie
  // am deutlichsten (Blagrove et al. 2018) – dafür ins Gym, oder eine schwerere Kugel
  const own = x.g === 'kb' ? profile.kit.kb : x.g === 'db' ? profile.kit.db : [], maxed = weighted && own.length > 0 && x.kg >= Math.max(...own);
  if (maxed && !/Sek\./.test(x.reps)) return { text: (sl.stages ? '' : T('3 Sek. absenken und ', 'Lower over 3 sec and ')) + T(`schwer im Gym (Geräte oder Hanteln) – oder eine schwerere ${x.g === 'kb' ? 'Kugel' : 'Hantel'}. Zu Hause geht’s nicht schwerer.`, `go heavy at the gym (machines or weights) – or get a heavier ${x.g === 'kb' ? 'bell' : 'dumbbell'}. At home it doesn’t get heavier.`), gym: true };
  if (sl.emom) return { text: weighted ? heavier : x.g === 'band' ? T('Stärkeres Band', 'Stronger band') : T('Oben 2 Sek. halten', 'Hold 2 sec at the top') };
  if (/Sek\./.test(x.reps)) return { text: weighted ? heavier + T(' oder länger halten', ' or hold longer') : T('Länger halten', 'Hold longer') };
  return { text: weighted ? T('Mehr Gewicht', 'More weight') + (sl.stages ? '' : T(' oder 3 Sek. absenken', ' or lower over 3 sec')) : x.g === 'band' ? T('Stärkeres Band', 'Stronger band') : T('Schwerere Variante oder 3 Sek. absenken', 'Harder variant or lower over 3 sec') };
}
function intervalAdvice() {
  if (!isInterval()) return null;
  const sig = currentSig(plan), rows = saved.filter(e => e.plan === plan && entrySig(e) === sig).sort(byNewest).slice(0, 3);
  const ready = rows.length >= 3 && rows.every(e => e.total >= e.of && !(rpeOf(e) >= 9));
  if (isEmomPlan()) {
    const c = emomCfg(), nx = emomRounds().find(v => v > c.rounds), n = PLANS[plan].slots.length;
    return ready && nx ? { text: T(`3 × in Folge komplett mit ${c.rounds} Runden – bereit für ${nx} Runden (${nx * n} Min.).`, `3 × in a row complete with ${c.rounds} rounds – ready for ${nx} rounds (${nx * n} min).`), patch: { rounds: nx }, btn: T(`Auf ${nx} Runden`, `Go to ${nx} rounds`) } : null;
  }
  const c = tabataCfg(), nx = TABATA_ROUNDS.find(v => v > c.rounds); if (!nx && c.blockRest <= 60) return null;
  if (!ready) return null;
  return nx ? { text: T(`3 × in Folge komplett mit ${c.rounds} Runden – bereit für ${nx} Runden.`, `3 × in a row complete with ${c.rounds} rounds – ready for ${nx} rounds.`), patch: { rounds: nx }, btn: T(`Auf ${nx} Runden`, `Go to ${nx} rounds`) }
    : { text: T(`3 × in Folge komplett mit ${c.rounds} Runden – bereit für 60 Sek. Pause zwischen den Runden.`, `3 × in a row complete with ${c.rounds} rounds – ready for 60 sec rest between rounds.`), patch: { blockRest: 60 }, btn: T('Auf 60 Sek.', 'Go to 60 sec') };
}
function progressNotes(e, prev) {
  const out = [];
  if (e.mode === 'tabata' || e.mode === 'emom') { if (e.total >= e.of) out.push(T(`✓ Alle ${e.of} ${e.mode === 'emom' ? 'Minuten' : 'Intervalle'} geschafft.`, `✓ All ${e.of} ${e.mode === 'emom' ? 'minutes' : 'intervals'} done.`)); }
  else if (!prev.length) out.push(T('Erste Einheit mit diesem Aufbau – ab jetzt wird verglichen.', 'First session with this setup – from now on it will be compared.'));
  else { const best = prev.reduce((a, b) => b.total > a.total ? b : a); if (e.total > best.total) out.push(T(`🏆 Neuer Bestwert: ${totalText(e)} (vorher ${totalText(best)}).`, `🏆 New best: ${totalText(e)} (before ${totalText(best)}).`)); }
  if (e.mode === 'sets' && !strengthHold()) exList().forEach((x, i) => { const a = setsAdvice(e, i); if (a) out.push(`↑ ${tr(x.name)}: ${a.text}`); });
  const t = strengthHold() ? null : intervalAdvice(); if (t) out.push('↑ ' + t.text);
  return out;
}
function renderPlanHint() {
  const sst = sessionActive() ? null : sickState(), h = sessionActive() ? null : sst ? (sst.phase === 'sick' && sst.level === 'body' ? T('Krank gemeldet: heute lieber kein Training – Erholung geht vor.', 'Reported sick: better no training today – recovery comes first.') : sst.phase === 'sick' && sst.level === 'leg' ? T('Verletzt am Bein: nur Pläne ohne Beinarbeit, z. B. Oberkörper – und nur, was schmerzfrei geht.', 'Injured leg: only plans without leg work, e.g. upper body – and only what is pain-free.') : sst.phase === 'sick' && sst.level === 'upper' ? T('Verletzt an Schulter, Arm oder Rücken: Übungen, die die Stelle belasten, weglassen – z. B. Miniband für die Beine.', 'Injured shoulder, arm or back: leave out exercises that load the injured spot – e.g. mini band for the legs.') : T('Erkältet oder Wiedereinstieg: nur leicht, z. B. Büro oder Stand-Core, kein Tabata oder AMRAP.', 'A cold or easing back in: only light, e.g. office or standing core, no Tabata or AMRAP.')) : strengthHold(), a = sessionActive() || h ? null : intervalAdvice(), el = $('planhint');
  el.classList.toggle('hide', !a && !h);
  el.innerHTML = h ? `<span>${esc(h)}</span>` : a ? `<span>↑ ${esc(a.text)}</span><button class="btn small primary" type="button" id="planhintbtn">${esc(a.btn)}</button>` : '';
}
/* Vor dem Rennen halten statt steigern (ab 1.14): Tapering, Rennwoche und erste Woche danach bei jedem A-Rennen,
   beim Jahreshighlight schon ab der spezifischen Phase – dann keine „bereit für mehr“-Vorschläge. */
function strengthHold() {
  const x = mod('laufen') ? weekOf(localDay()) : null; if (!x || !x.target) return null;
  const n = x.target.name;
  if (x.a) return T(`Rennwoche ${n}: Kraft nur leicht, Beine schonen – nicht steigern.`, `Race week ${n}: strength light only, spare your legs – no increases.`);
  if (x.phase === 'taper') return T(`Tapering vor ${n}: ohne schwere Beinübungen, nicht steigern.`, `Taper before ${n}: no heavy leg exercises, no increases.`);
  if (x.phase === 'recover' && x.k === 0) return T(`Erholung nach ${n}: erst mal leicht und ohne schwere Beine.`, `Recovery after ${n}: light and without heavy legs for now.`);
  if (x.phase === 'spec' && isTop(x.target)) return T(`Spezifische Phase vor deinem Jahreshighlight ${n}: Kraft halten – gleiches Gewicht, je Übung 1 Satz weniger, nicht steigern.`, `Specific phase before your season highlight ${n}: maintain strength – same weight, 1 set less per exercise, no increases.`);
  return null;
}

/* ---------- Darstellung ---------- */
let toastTimer = null;
let failUntil = 0;
function saveFail() { const el = $('toast'); failUntil = 0; toast(T('Speichern im Browser nicht möglich – Speicher voll? Bitte jetzt unter Mehr → Daten ein Backup exportieren.', 'Saving in the browser failed – storage full? Please export a backup now under More → Data.')); failUntil = Date.now() + 6000; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 6000); }
function toast(t) { if (Date.now() < failUntil) return; const el = $('toast'); el.textContent = t; el.classList.remove('act'); undoFn = null; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200); }
// Löschen ohne Rückfrage, dafür ein paar Sekunden „Rückgängig“ im Hinweis (wie in Mail-Apps)
let undoFn = null;
function toastUndo(t, undo) {
  const el = $('toast'); el.innerHTML = `<span>${esc(t)}</span><button type="button" class="tundo" id="toastundo">${T('Rückgängig', 'Undo')}</button>`;
  el.classList.add('show', 'act'); undoFn = undo; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.classList.remove('show', 'act'); undoFn = null; }, 6000);
}
$('toast').addEventListener('click', e => { if (e.target.id !== 'toastundo' || !undoFn) return; const f = undoFn; undoFn = null; f(); toast(T('Wiederhergestellt.', 'Restored.')); });

function renderTabs() {
  const t = $('tabs');
  // bis 10 Pläne zwei Reihen, mehr (z. B. mit dem Highlight-Plan) drei – sonst werden die Namen abgeschnitten
  const list = PLAN_ORDER.filter(planOwned), maxCols = Math.max(3, Math.floor((Math.min(window.innerWidth || 390, 700) - 32) / 86));
  const rows = Math.max(list.length > 10 ? 3 : 2, Math.ceil(list.length / maxCols)), cols = Math.ceil(list.length / rows); // ab 1.15: ab ca. 86 px je Reiter, sonst eine Reihe mehr
  t.style.setProperty('--cols', cols);
  t.innerHTML = list.map((k, i) => `<button role="tab" type="button" data-plan="${k}" aria-selected="${k === plan}" class="${(i + 1) % cols === 0 || i === list.length - 1 ? 'rowend' : ''}${i >= cols ? ' row2' : ''}">${esc(PLANS[k].tab)}</button>`).join('');
  fitTabs();
}
// Passen alle Pläne in eine Zeile (iPad, Rechner, ohne Kettlebell weniger Pläne), bleibt es einzeilig; sonst zwei Zeilen statt Wischen
function fitTabs() {
  const t = $('tabs'); if (!t.offsetParent) return; // Bereich nicht sichtbar: beim Öffnen von Kraft erneut prüfen
  t.classList.remove('wrap');
  if (t.scrollWidth > t.clientWidth + 1) t.classList.add('wrap');
}
// Was für den Plan bereitliegen sollte – aus den Übungen, die er gerade nutzt (Gewichte, Bänder, Matte usw.)
function planNeeds(pk = plan) {
  const ex = exList(pk), kgsOf = g => [...new Set(ex.filter(x => x.g === g).map(x => x.kg))].sort((a, b) => a - b), kgs = kgsOf('kb'), dbs = kgsOf('db');
  // Kurzhanteln: je Gewicht ein Paar, sobald eine Übung damit zwei Hanteln braucht
  const dbNeed = dbs.map(k => (ex.some(x => x.g === 'db' && x.kg === k && dbPair(x.name)) ? '2 × ' : '') + kgText(k) + ' kg').join(' + ');
  const bands = [...new Set(ex.filter(x => x.g === 'band').map(x => x.band))];
  const names = ex.map(x => x.name).concat((PLANS[pk].warmup || []).concat(PLANS[pk].cooldown || []).map(w => w[1]));
  const has = list => names.some(n => list.includes(n)), bulg = ex.some(x => x.slot.stages && /^Bulgarian/.test(stageOf(pk, x.slot) || ''));
  return [PLANS[pk].miniOnly ? `Miniband ${miniLevel()}` : '', kgs.length ? `Kettlebell ${kgs.map(k => kgText(k)).join(' + ')} kg` : '', dbs.length ? T('Kurzhanteln ', 'Dumbbells ') + dbNeed : '', bands.length ? bands.map(b => bandLabel(b)).join(', ') : '',
    has(PREP.mat) ? T('Matte', 'Mat') : '', has(PREP.support) || bulg ? T('Stuhl, Bank oder Sofa', 'Chair, bench or sofa') : '', has(PREP.towel) ? T('Handtuch', 'Towel') : ''].filter(Boolean);
}
const needsLine = () => { const n = planNeeds(); return n.length ? `<p class="needs"><b>${T('Du brauchst', 'You need')}:</b> ${esc(n.join(' · '))}</p>` : ''; };
function renderGear() {
  if (PLANS[plan].miniOnly) { const ml = miniLevel(); $('gearbar').innerHTML = `<span class="lbl">${T('Band-Stärke für alle Übungen', 'Band strength for all exercises')}</span>` + MINI_LEVELS.map(l => `<button class="chip" type="button" data-minilevel="${l}" aria-pressed="${l === ml}">${l}</button>`).join('') + needsLine(); return; }
  if (PLANS[plan].kbOnly) { $('gearbar').innerHTML = `<span class="lbl">${T(`${esc(PLANS[plan].tab)} ist fest mit Kettlebell – die Geräte-Auswahl gilt hier nicht.`, `${esc(tr(PLANS[plan].tab))} is kettlebell only – the equipment choice does not apply here.`)}</span>` + needsLine(); return; }
  const pg = planGear();
  const vac = vacation();
  $('gearbar').innerHTML = `<span class="lbl">${vac ? T(`🏖 Urlaub bis ${dateShort(vac.to)} – Geräte für alle Pläne`, `🏖 Holiday until ${dateShort(vac.to)} – equipment for all plans`) : T(`Geräte für ${esc(PLANS[plan].tab)}`, `Equipment for ${esc(tr(PLANS[plan].tab))}`)}</span>` +
    (owns('kb') ? `<button class="chip" type="button" data-gear="kb" aria-pressed="${pg.kb}">Kettlebell</button>` : '') +
    (owns('db') ? `<button class="chip" type="button" data-gear="db" aria-pressed="${pg.db}">${T('Kurzhanteln', 'Dumbbells')}</button>` : '') +
    (owns('band') ? `<button class="chip" type="button" data-gear="band" aria-pressed="${pg.band}">${T('Bänder', 'Bands')}</button>` : '') +
    `<button class="chip" type="button" data-gear="bw" aria-pressed="${pg.bw || !['kb', 'db', 'band'].some(g => pg[g] && owns(g))}">${T('Körpergewicht', 'Body weight')}</button>` +
    (owns('kb') && owns('db') && owns('band') ? '' : `<span class="lbl">${T('Weitere Geräte: Profil → Geräte & Gewichte', 'More equipment: Profile → Equipment & weights')}</span>`) + needsLine();
}
function renderHeader() {
  const p = PLANS[plan], ex = exList();
  $('plan-title').textContent = p.label;
  $('listkicker').textContent = isTabata() ? T('Tabata-Zirkel · ' + tabataCfg().rounds + ' Runden', 'Tabata circuit · ' + tabataCfg().rounds + ' rounds') : isEmomPlan() ? T(`EMOM · ${emomCfg().rounds} Runden · jede Minute eine Übung`, `EMOM · ${emomCfg().rounds} rounds · one exercise per minute`) : isSets() ? T('Sätze', 'Sets') : T('Zirkel', 'Circuit');
  const ca = isSets() ? T('ca. ', 'approx. ') : '';
  $('workoutname').textContent = T(`${ex.length} Übungen · ${ca}${Math.round(phaseSecs(plan, 1) / 60)} Min.`, `${ex.length} exercises · ${ca}${Math.round(phaseSecs(plan, 1) / 60)} min`);
  $('intro').textContent = tr(p.intro) + T(' Übung antippen für Anleitung und Skizze.', ' Tap an exercise for instructions and sketch.');
  $('sound').textContent = soundEnabled ? '🔊' : '🔇'; $('sound').setAttribute('aria-pressed', String(soundEnabled)); $('sound').setAttribute('aria-label', soundEnabled ? T('Ton ausschalten', 'Mute sound') : T('Ton einschalten', 'Unmute sound'));
  renderAudioRows();
}
function renderPhase() {
  const p = PLANS[plan];
  const names = [T('Aufwärmen', 'Warm-up'), isInterval() ? mainName() : isSets() ? T('Kraft', 'Strength') : T('Zirkel', 'Circuit'), 'Cooldown'];
  $('phase-badge').textContent = sessionSaved ? T('Gespeichert', 'Saved') : isFinished() ? T('Geschafft', 'Done') : names[phase];
  $('timeline').innerHTML = names.map((n, i) => `<span class="${i === phase && !sessionSaved ? 'on' : ''}">${n} ${isSets() && i === 1 ? '~' : ''}${Math.round(phaseSecs(plan, i) / 60)}′</span>`).join('');
  $('timehint').textContent = sessionSaved ? T('Diese Einheit ist gespeichert. „Training zurücksetzen“ startet eine neue.', 'This session is saved. “Reset workout” starts a new one.')
    : phase === 0 ? T('Die Aufwärmübungen laufen automatisch mit Countdown und Seitenwechsel.', 'The warm-up runs automatically with countdown and side changes.')
      : phase === 1 ? (isTabata() ? T('Läuft automatisch: 20 Sek. Arbeit, 10 Sek. Pause, Ton bei jedem Wechsel und 3-2-1 vorher. Einfach mitmachen.', 'Runs automatically: 20 sec work, 10 sec rest, a sound at every change and 3-2-1 beforehand. Just follow along.') : isEmomPlan() ? T('Läuft automatisch: Jede Minute beginnt die nächste Übung – Wiederholungen machen, im Rest der Minute Pause. Ton und Ansage bei jedem Wechsel, 3-2-1 vorher.', 'Runs automatically: every minute the next exercise starts – do the reps, rest for the rest of the minute. Sound and voice at every change, 3-2-1 beforehand.') : isSets() ? T('Keine Gesamtzeit: Nach jedem eingetragenen Satz startet die Satzpause (steht über jedem Block) mit Ton und 3-2-1. Fertig? ⏭ führt zum Cooldown.', 'No overall time: after every set you enter, the rest starts (shown above each block) with a sound and 3-2-1. Done? ⏭ goes to the cool-down.') : T('Übungen der Reihe nach abhaken. Bei Zeitübungen den Übungs-Timer starten.', 'Tick off the exercises in order. For timed exercises start the exercise timer.'))
        : T('Die Dehnungen und Seitenwechsel werden automatisch per Ton angesagt.', 'Stretches and side changes are announced automatically with a sound.');
  renderStepsList(); renderCurrent(); renderControls(); renderStats(); updateClock();
}
function updateClock() {
  const done = sessionSaved || isFinished(), tb = isInterval() && phase === 1 && !done, sg = tb ? currentSeg() : null, open = openMain() && !done;
  const frac = done ? 1 : tb ? Math.min(1, (secNow() - sg.start) / (sg.end - sg.start)) : open ? (rest ? Math.min(1, (secNow() - rest.start) / rest.secs) : 0) : Math.min(1, secNow() / durationSecs());
  $('timer').textContent = done ? '00:00' : tb ? clock(sg.end - secNow()) : open ? (rest ? clock(restLeft()) : '–:–') : clock(durationSecs() - secNow());
  $('ringprog').classList.toggle('rest', (!!sg && sg.type !== 'work') || (open && !!rest));
  $('ringprog').style.strokeDashoffset = String(552.9 * (1 - frac)); $('ringprog').style.opacity = frac > 0.002 ? '1' : '0';
  if (tb && isEmomPlan()) { const ex = exList(); $('phase-badge').textContent = `${T('Minute', 'Minute')} ${sg.round * ex.length + sg.block + 1}/${workTotal()}`; $('ringsub').textContent = T(`Runde ${sg.round + 1}/${emomCfg().rounds} · ${ex[sg.block].reps}`, `Round ${sg.round + 1}/${emomCfg().rounds} · ${tr(ex[sg.block].reps)}`); }
  else if (tb) { const ex = exList(), c = tabataCfg(); $('phase-badge').textContent = sg.type === 'work' ? T('Arbeit', 'Work') : sg.type === 'rest' ? T('Pause', 'Rest') : T('Rundenpause', 'Round rest'); $('ringsub').textContent = sg.type === 'blockrest' ? T(`Runde ${sg.round + 2}/${c.rounds} · gleich: `, `Round ${sg.round + 2}/${c.rounds} · next: `) + tr(ex[0].name) : sg.type === 'rest' ? T('gleich: ', 'next: ') + tr(ex[sg.block + 1].name) : T(`Übung ${sg.block + 1}/${ex.length} · Runde ${sg.round + 1}/${c.rounds}`, `Exercise ${sg.block + 1}/${ex.length} · Round ${sg.round + 1}/${c.rounds}`); }
  else if (open) { $('phase-badge').textContent = rest ? T('Satzpause', 'Rest') : T('Kraft', 'Strength'); $('ringsub').textContent = !running ? T('pausiert', 'paused') : rest ? T('dann nächster Satz', 'then next set') : T('Satz eintragen → Pause', 'enter set → rest'); }
  else $('ringsub').textContent = done ? (sessionSaved ? T('Einheit gespeichert', 'Session saved') : T('Jetzt speichern', 'Save now')) : running ? T('verbleibend', 'remaining') : (elapsed > 0 || phase > 0 ? T('pausiert', 'paused') : T('bereit', 'ready'));
  const showStep = (phase !== 1 || tb) && !done;
  $('stepstatus').classList.toggle('hide', !showStep);
  if (tb) {
    const ex = exList(), nx = sg.type === 'work' ? null : ex[segShown(sg)];
    $('steplabel').textContent = sg.type === 'work' ? T('Jetzt', 'Now') : T('Gleich', 'Up next');
    $('stepname').textContent = tr(sg.type === 'work' ? ex[sg.block].name : nx.name);
    $('stepdesc').textContent = isEmomPlan() ? T(`${ex[sg.block].reps} · danach ${sg.end >= durationSecs() ? 'Cooldown' : ex[(sg.block + 1) % ex.length].name} · antippen für Anleitung`, `${tr(ex[sg.block].reps)} · then ${sg.end >= durationSecs() ? 'cooldown' : tr(ex[(sg.block + 1) % ex.length].name)} · tap for instructions`) : T('Tabata gesamt noch ', 'Tabata total ') + clock(durationSecs() - secNow()) + T(' · antippen für Anleitung', ' left · tap for instructions');
    $('stepclock').textContent = clock(sg.end - secNow());
  } else if (showStep) {
    const s = currentStep(), list = phase === 0 ? PLANS[plan].warmup : PLANS[plan].cooldown;
    $('steplabel').textContent = (phase === 0 ? T('Aufwärmen', 'Warm-up') : 'Cooldown') + T(` · ${s.group + 1} von ${list.length}`, ` · ${s.group + 1} of ${list.length}`);
    $('stepname').textContent = s.name; $('stepdesc').textContent = T('Antippen für Anleitung', 'Tap for instructions');
    $('stepclock').textContent = clock(s.end - secNow());
    for (const type of ['warmup', 'cooldown']) for (const item of $(type).children) {
      const active = (phase === 0 && type === 'warmup') || (phase === 2 && type === 'cooldown'), i = Number(item.dataset.group);
      item.classList.toggle('focus', active && i === s.group); item.classList.toggle('done', active && i < s.group);
    }
  }
  if (timed) {
    const pr = Math.max(0, secNow() - timed.start), part = Math.min(timed.sides - 1, Math.floor(pr / timed.seconds));
    $('timedclock').textContent = clock((part + 1) * timed.seconds - pr);
    $('timedinfo').textContent = timed.sides === 2 ? T(`${part === 0 ? 'Linke' : 'Rechte'} Seite · ${part + 1} von 2`, `${part === 0 ? 'Left' : 'Right'} side · ${part + 1} of 2`) : T('Position halten bis zum Signal.', 'Hold the position until the signal.');
  }
  if (emom) renderEmomClock();
  renderLivePill();
}
function renderStepsList() {
  for (const type of ['warmup', 'cooldown']) $(type).innerHTML = PLANS[plan][type].map((s, i) => `<button type="button" class="row" data-group="${i}" data-guide-name="${esc(s[1])}"><span class="dur">${esc(tr(s[0]))}</span><span class="txt"><b>${esc(tr(s[1]))}</b>${parseStep(s[0]).times > 1 ? `<small>${T('links und rechts, Wechsel per Ton', 'left and right, change on the sound')}</small>` : ''}</span><span class="chev"></span></button>`).join('');
}
function renderCurrent() {
  const ex = exList(), cur = $('current'), tw = $('timerwork');
  if (isSets() || isInterval() || sessionSaved || isFinished()) { cur.classList.add('hide'); tw.classList.add('hide'); return; }
  const n = ex.length, off = completions % n, x = ex[off];
  cur.classList.remove('hide');
  $('currentlabel').textContent = phase === 1 ? T('Jetzt', 'Now') : T('Erste Übung', 'First exercise');
  $('currentname').textContent = tr(x.name); $('currentrep').textContent = `${tr(x.reps)} · ${x.gearText}`;
  $('roundbadge').textContent = T('Runde ', 'Round ') + (Math.floor(completions / n) + 1);
  cur.dataset.index = off;
  const tp = timedParams(x.reps), show = phase === 1 && !!tp;
  tw.classList.toggle('hide', !show);
  if (!show) return;
  const sel = $('timedlength'), key = plan + '-' + off;
  sel.classList.toggle('hide', tp.min === tp.max);
  if (tp.min !== tp.max) {
    sel.innerHTML = [tp.min, tp.max].map(v => `<option value="${v}">${v} ${T('Sek.', 'sec')}${tp.sides === 2 ? T(' je Seite', ' per side') : ''}</option>`).join('');
    sel.value = String(timedPick[key] || tp.max);
  }
  const btn = $('timedstart');
  btn.disabled = !!timed || !running; btn.textContent = timed ? T('● Timer läuft', '● Timer running') : T('▶ Übungs-Timer', '▶ Exercise timer');
  if (!timed) {
    $('timedclock').textContent = clock(tp.min === tp.max ? tp.min : Number(sel.value));
    $('timedinfo').textContent = (running ? '' : T('Erst den Haupt-Timer starten. ', 'Start the main timer first. ')) + (tp.sides === 2 ? T('Links und rechts nacheinander, ', 'Left and right one after the other, ') : '') + T('nach Ablauf automatisch gezählt.', 'counted automatically when it ends.');
  }
}
function renderControls() {
  const busy = sessionActive(); $('banners').classList.toggle('hide', busy); $('installbar').classList.toggle('hide', busy); $('gearbar').classList.toggle('hide', busy);
  const main = $('btnMain'), done = $('btnDone'), undoB = $('btnUndo'), next = $('btnNext'), circuit = !isSets() && !isInterval();
  if (sessionSaved) { main.textContent = T('✓ Gespeichert', '✓ Saved'); main.disabled = true; }
  else if (isFinished()) { main.textContent = T('💾 Speichern', '💾 Save'); main.disabled = false; }
  else { main.textContent = running ? 'Ⅱ Pause' : (elapsed > 0 || phase > 0 ? T('▶ Weiter', '▶ Resume') : T('▶ Starten', '▶ Start')); main.disabled = false; }
  const restCtl = openMain() && !sessionSaved && !isFinished(), showDone = (circuit && phase === 1 && !sessionSaved && !isFinished()) || restCtl;
  main.setAttribute('aria-label', main.textContent.replace(/^[^A-Za-zÄÖÜ]+/, ''));
  if (showDone && !sessionSaved && !isFinished()) main.textContent = running ? 'Ⅱ' : '▶';
  main.classList.toggle('compact', showDone);
  next.classList.toggle('compact', showDone);
  done.classList.toggle('hide', !showDone);
  done.disabled = !running || !!timed || (restCtl && !!emom);
  done.textContent = restCtl ? (rest ? T('Pause beenden', 'End rest') : T('⏱ Satzpause', '⏱ Rest')) : timed ? T('● Zeitübung läuft', '● Timed exercise running') : T('✓ Erledigt', '✓ Done');
  undoB.classList.toggle('hide', !(circuit && phase >= 1 && completions > 0 && !sessionSaved && !isFinished()));
  undoB.disabled = !!timed;
  next.classList.toggle('hide', sessionSaved || isFinished());
  next.textContent = phase === 2 ? T('Beenden ✓', 'Finish ✓') : phase === 0 ? T('Zum ' + mainName() + ' →', mainName() + ' →') : 'Cooldown →';
  next.setAttribute('aria-label', next.textContent.replace(/[→✓]/g, '').trim());
  if (showDone) next.textContent = '⏭';
  renderPlanHint();
}
function renderStats() {
  const ex = exList(), n = ex.length, all = saved.filter(e => e.plan === plan), comp = all.filter(comparable);
  const parts = [], week = `<span>${T('Diese Woche', 'This week')} <b>${saved.filter(e => weekStart(e.date) === weekStart(localDay())).length}</b></span>`;
  renderPlanHint();
  if (isInterval()) {
    parts.push(`<span>${T('Einheiten', 'Sessions')} <b>${comp.length}</b>${comp.length !== all.length ? T(' von ' + all.length + ' vergleichbar', ' of ' + all.length + ' comparable') : ''}</span>`);
    parts.push(`<span>Komplett <b>${comp.filter(e => e.total >= e.of).length}</b></span>`);
    parts.push(isTabata() ? `<span>${T('Arbeit', 'Work')} <b>${Math.round(workTotal() * 20 / 60)} ${T('Min.', 'min')}</b></span>` : `<span>${T('Dauer', 'Duration')} <b>${workTotal()} ${T('Min.', 'min')}</b></span>`);
    $('statsline').innerHTML = parts.join('') + week; return;
  }
  let best = null; if (comp.length) best = Math.max(...comp.map(e => e.total));
  if (!isSets()) parts.push(`<span>${T('Runden', 'Rounds')} <b>${Math.floor(completions / n)}</b> + <b>${completions % n}</b></span>`);
  parts.push(`<span>${T('Bestwert', 'Best')} <b>${best === null ? '–' : isSets() ? best + T(' Wdh.', ' reps') : Math.floor(best / n) + 'R +' + best % n}</b></span>`);
  parts.push(`<span>${T('Einheiten', 'Sessions')} <b>${comp.length}</b>${comp.length !== all.length ? T(' von ' + all.length + ' vergleichbar', ' of ' + all.length + ' comparable') : ''}</span>`);
  $('statsline').innerHTML = parts.join('') + week;
}
function lastSetsEntry() { return saved.filter(e => e.plan === plan && e.mode === 'sets' && e.v >= 3).sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')))[0]; }
function renderList() {
  const ex = exList(), wl = $('worklist');
  if (isInterval()) {
    wl.className = 'group';
    const c = intervalCfg(), em = isEmomPlan(), cur = phase === 1 && !sessionSaved && !isFinished() ? currentSeg().block : phase === 0 && !sessionSaved ? 0 : -1;
    wl.innerHTML = ex.map((x, i) => { const d = (phase === 1 && !em && i < cur) || (phase === 2 && !sessionSaved); return `<button type="button" class="row ${i === cur ? 'focus' : ''} ${d ? 'done' : ''}" data-ex="${i}"><span class="num">${d ? '✓' : i + 1}</span><span class="txt"><b>${esc(tr(x.name))}</b><small>${esc(x.gearText)} · ${esc(x.note)}</small></span><span class="val">${em ? esc(tr(x.reps)) : c.rounds + ' × 20″'}</span><span class="chev"></span></button>`; }).join('');
    return;
  }
  if (!isSets()) {
    wl.className = 'group';
    const n = ex.length, off = completions % n, active = phase <= 1 && !sessionSaved;
    wl.innerHTML = ex.map((x, i) => { const d = active && phase === 1 && i < off; return `<button type="button" class="row ${active && i === off ? 'focus' : ''} ${d ? 'done' : ''}" data-ex="${i}"><span class="num">${d ? '✓' : i + 1}</span><span class="txt"><b>${esc(tr(x.name))}</b><small>${esc(x.gearText)} · ${esc(x.note)}</small></span><span class="val">${esc(tr(x.reps))}</span><span class="chev"></span></button>`; }).join('');
    return;
  }
  wl.className = '';
  const last = lastSetsEntry(); let html = '', blk = null;
  ex.forEach((x, i) => {
    const sl = x.slot;
    if (sl.block !== blk) { const rs = restOf(sl); html += (blk === null ? '' : '</div>') + `<div class="header" style="margin-top:${blk === null ? 4 : 22}px">${esc(sl.block)}${rs ? T(` · ${rs} Sek. Pause`, ` · ${rs} sec rest`) : ''}</div><div class="group">`; blk = sl.block; }
    const st = stageOf(plan, sl);
    const stageSel = sl.stages ? `<select class="stagesel" data-stage="${sl.id}" aria-label="${T('Stufe', 'Stage')} ${esc(tr(x.name))}">${sl.stages.map(s => `<option value="${esc(s)}" ${s === st ? 'selected' : ''}>${esc(tr(s))}</option>`).join('')}</select>` : '';
    const inputs = runReps[sl.id].map((v, k) => `<label class="setin"><span>${sl.setLabel ? tr(sl.setLabel) : T('Satz', 'Set')} ${k + 1}</span><input type="number" inputmode="numeric" min="0" max="${/Sek\./.test(x.reps) ? 600 : 200}" step="1" data-slot="${sl.id}" data-idx="${k}" value="${esc(v)}" placeholder="${/Sek\./.test(x.reps) ? T('Sek.', 'sec') : T('Wdh.', 'reps')}"></label>`).join('');
    let lastTxt = T('Noch kein Eintrag', 'No entry yet');
    const j = last ? lastIdx(last, i) : -1;
    if (j >= 0 && Array.isArray(last.sets) && last.sets[j]) lastTxt = `${T('Zuletzt', 'Last')} (${esc(dateGerman(last.date))}): ${esc(last.sets[j].map(r => r ?? '–').join(' / '))}${last.stages && last.stages[j] ? ' · ' + esc(tr(last.stages[j])) : ''} · ${esc(cfgText(last.cfg[j]))}${last.names && last.names[j] !== x.name ? ' · ' + esc(tr(last.names[j])) : ''}`;
    const adv = strengthHold() ? null : setsAdvice(last, i); // vor dem Rennen halten statt steigern
    const advHtml = adv ? `<div class="advice"><span>${T('↑ Alle Sätze an der Obergrenze – bereit für mehr:', '↑ All sets at the upper limit – ready for more:')} <b>${esc(adv.text)}</b></span>${adv.stage ? `<button type="button" class="btn small" data-advance="${sl.id}" data-to="${esc(adv.stage)}">${T('Übernehmen', 'Apply')}</button>` : adv.lvl ? `<button type="button" class="btn small" data-lvlup="${sl.id}" data-to="${adv.lvl}">${T('Übernehmen', 'Apply')}</button>` : ''}</div>` : '';
    const em = sl.emom ? '<div class="timedctl" style="padding:8px 0 0"><button type="button" class="btn small primary" id="emomstart">' + T('▶ EMOM starten', '▶ Start EMOM') + '</button><strong class="stepclock" id="emomclock">03:00</strong></div><p class="tiny" id="emominfo"></p>' : '';
    html += `<div class="setcard"><div class="sethead"><button type="button" class="setname" data-ex="${i}">${esc(tr(sl.stages && /^Bulgarian/.test(st) ? 'Bulgarian Split Squat' : x.name))} <span class="info">ⓘ</span></button><span class="setmeta">${esc(tr(x.reps))}</span></div><div class="setmeta">${esc(x.gearText)} · ${esc(x.note)}</div>${stageSel}<div class="setrow">${inputs}</div><div class="setmeta">${lastTxt}</div>${advHtml}${em}</div>`;
  });
  wl.innerHTML = html + '</div>';
  renderEmom();
}
function renderEmom() {
  const b = document.getElementById('emomstart'); if (!b) return;
  b.disabled = !!emom || !running || phase !== 1; b.textContent = emom ? T('● EMOM läuft', '● EMOM running') : T('▶ EMOM starten', '▶ Start EMOM');
  renderEmomClock();
}
function renderEmomClock() {
  const c = document.getElementById('emomclock'), info = document.getElementById('emominfo'); if (!c) return;
  if (emom) { const pr = Math.max(0, secNow() - emom.start), m = Math.min(emom.minutes - 1, Math.floor(pr / 60)); c.textContent = clock((m + 1) * 60 - pr); info.textContent = T(`Minute ${m + 1} von ${emom.minutes} · danach bei Min. ${m + 1} eintragen.`, `Minute ${m + 1} of ${emom.minutes} · then enter it under min ${m + 1}.`); }
  else { c.textContent = '03:00'; info.textContent = phase === 1 && running ? T('Zu Beginn jeder Minute die Wiederholungen, dann Pause. Ton bei jedem Minutenwechsel.', 'At the start of every minute do the reps, then rest. Sound at every minute change.') : T('Startbar in der Kraftphase bei laufendem Timer.', 'Can be started in the strength phase while the timer runs.'); }
}
// Kettlebell- bzw. Kurzhantel-Gewicht: Auswahl aus den eigenen Gewichten (Profil), sonst freie Eingabe
function kgParam(attr, cur, label, own = profile.kit.kb) {
  if (!own.length) return `<label class="param"><input type="number" min="0" max="60" step="0.5" inputmode="decimal" value="${cur}" ${attr} aria-label="${esc(label)}"> kg</label>`;
  const opts = own.includes(cur) ? own : own.concat(cur).sort((a, b) => a - b);
  return `<select ${attr} aria-label="${esc(label)}">${opts.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${kgText(v)} kg${own.includes(v) ? '' : T(' (nicht im Profil)', ' (not in profile)')}</option>`).join('')}</select>`;
}
function renderSettings() {
  const pk = plan;
  // gleiche Reihenfolge wie im Training (nach Position), damit Index und Anleitung zusammenpassen
  const rows = exList(pk).map((r, i) => {
    const sl = r.slot;
    const best = r.avail[0];
    const opts = `<option value="auto" ${r.auto ? 'selected' : ''}>${T('Automatisch', 'Automatic')}: ${esc(tr(sl.v[best][0]))}</option>` + (r.avail.length > 1 ? r.avail.map(g => `<option value="${g}" ${!r.auto && g === r.g ? 'selected' : ''}>${esc(GEAR_LABEL[g])}: ${esc(tr(sl.v[g][0]))}</option>`).join('') : '');
    const param = r.g === 'kb' ? kgParam(`data-kg="${sl.id}"`, r.kg, T(`Gewicht für ${r.name}`, `Weight for ${tr(r.name)}`))
      : r.g === 'db' ? kgParam(`data-dbkg="${sl.id}"`, r.kg, T(`Gewicht je Hantel für ${r.name}`, `Weight per dumbbell for ${tr(r.name)}`), profile.kit.db)
      : r.lvls ? `<select data-lvl="${sl.id}" aria-label="${esc(T(`Stufe für ${r.name}`, `Level for ${tr(r.name)}`))}">${['leicht', 'mittel', 'schwer'].map(v => `<option value="${v}"${v === r.lvl ? ' selected' : ''}>${T('Stufe', 'Level')}: ${esc(LVL_LABEL[v])}</option>`).join('')}</select>`
      : r.g === 'band' ? `<select data-band="${sl.id}" aria-label="${esc(T(`Band für ${r.name}`, `Band for ${tr(r.name)}`))}">${bandOptions().map(b => `<option value="${b}" ${b === r.band ? 'selected' : ''}>${esc(bandLabel(b).replace(/^Band /, ''))}</option>`).join('')}</select>` : '<span class="param">–</span>';
    const why = sl.why && r.auto && !r.fallback && r.avail.length > 1 ? tr(r.g === 'db' ? DB_WHY : sl.why) : r.fallback ? T('Mit deinen Geräten gibt es hier keine Variante – Körpergewicht als Ersatz.', 'There is no variant for your equipment here – body weight as a substitute.') : !r.auto ? T('Manuell gewählt.', 'Chosen manually.') : '';
    // Name antippen: dieselbe Anleitung mit Skizze und Stufen wie in der Übungsliste – ohne hochzuscrollen
    return `<div class="srow"><div class="sname"><button type="button" class="sguide" data-sguide="${i}" aria-label="${esc(T(`Anleitung: ${r.name}`, `Instructions: ${tr(r.name)}`))}"><b>${esc(tr(r.name))}</b><span class="infoi" aria-hidden="true">i</span></button>${why ? `<small>${esc(why)}</small>` : ''}</div>${r.avail.length < 2 && r.auto ? '' : `<select data-pref="${sl.id}" aria-label="${T('Variante', 'Variant')}">${opts}</select>`}${param}</div>`;
  }).join('');
  const tbRows = isTabata() ? (() => { const c = tabataCfg(); return `<div class="srow"><div class="sname"><b>${T('Runden (Zirkel)', 'Rounds (circuit)')}</b><small>${T('alle Übungen hintereinander · Empfehlung: 3', 'all exercises in a row · recommended: 3')}</small></div><select data-tabata="rounds" aria-label="${T('Runden', 'Rounds')}">${TABATA_ROUNDS.map(v => `<option value="${v}" ${v === c.rounds ? 'selected' : ''}>${v} ${T('Runden', 'rounds')}</option>`).join('')}</select><span class="param">20″ / 10″</span></div><div class="srow"><div class="sname"><b>${T('Pause zwischen Runden', 'Rest between rounds')}</b><small>${T('Empfehlung: 60 Sek.', 'Recommended: 60 sec')}</small></div><select data-tabata="blockRest" aria-label="${T('Pause zwischen Runden', 'Rest between rounds')}">${TABATA_RESTS.map(v => `<option value="${v}" ${v === c.blockRest ? 'selected' : ''}>${v} ${T('Sek.', 'sec')}</option>`).join('')}</select><span class="param">${Math.round(phaseSecs('tabata', 1) / 60)} ${T('Min.', 'min')}</span></div>`; })() : '';
  const emRows = isEmomPlan() ? (() => { const c = emomCfg(), n = PLANS[pk].slots.length, d = emomDefault(pk); return `<div class="srow"><div class="sname"><b>${T('Runden', 'Rounds')}</b><small>${T(`Empfehlung zum Einstieg: ${d} (${d * n} Min.)`, `Recommended to start: ${d} (${d * n} min)`)}</small></div><select data-icfg="rounds" aria-label="${T('Runden', 'Rounds')}">${emomRounds(pk).map(v => `<option value="${v}" ${v === c.rounds ? 'selected' : ''}>${T(`${v} Runden · ${v * n} Min.`, `${v} rounds · ${v * n} min`)}</option>`).join('')}</select><span class="param">${T('1 Übung je Min.', '1 exercise per min')}</span></div>`; })() : '';
  const info = PLANS[pk].miniOnly ? T('Dieser Plan ist fest mit Miniband – die Band-Stärke wählst du oben für alle Übungen.', 'This plan is mini band only – choose the band strength above for all exercises.') : PLANS[pk].kbOnly ? T('Dieser Plan ist fest auf Kettlebell – die Geräte-Auswahl gilt hier nicht. Das Gewicht stellst du je Übung ein.', 'This plan is kettlebell only – the equipment choice does not apply here. You set the weight per exercise.') : T('Die App wählt je Übung automatisch die wirksamste Variante aus den Geräten, die oben für diesen Plan gewählt sind; du kannst sie hier je Übung überschreiben.', 'For each exercise the app automatically picks the most effective variant for the equipment chosen above for this plan; you can override it here per exercise.');
  $('settings').innerHTML = tbRows + emRows + `<p class="tiny">${T(`Gilt für „${esc(PLANS[pk].tab)}“.`, `Applies to “${esc(tr(PLANS[pk].tab))}”.`)} ${info} ${T('Einheiten mit anderen Varianten oder Gewichten zählen nicht in den Bestwert.', 'Sessions with other variants or weights do not count towards the best.')} ${T('Übungsnamen antippen für Anleitung, Skizze und Stufen.', 'Tap an exercise name for instructions, sketch and levels.')}</p>${rows}
  ${owns('kb') ? `<div class="srow"><div class="sname"><b>${T('Alle Kettlebell-Übungen', 'All kettlebell exercises')}</b><small>${T('dieses Plans auf ein Gewicht setzen', 'of this plan set to one weight')}</small></div>${kgParam('id="allkg"', profile.kit.kbDefault, T('Gewicht für alle Kettlebell-Übungen', 'Weight for all kettlebell exercises'))}<button class="btn small" type="button" id="allkgbtn">${T('Übernehmen', 'Apply')}</button></div>` : ''}
  ${owns('db') && !PLANS[pk].kbOnly && PLANS[pk].slots.some(sl => sl.v.db) ? `<div class="srow"><div class="sname"><b>${T('Alle Kurzhantel-Übungen', 'All dumbbell exercises')}</b><small>${T('dieses Plans auf ein Gewicht je Hantel setzen', 'of this plan set to one weight per dumbbell')}</small></div>${kgParam('id="alldbkg"', profile.kit.dbDefault, T('Gewicht für alle Kurzhantel-Übungen', 'Weight for all dumbbell exercises'), profile.kit.db)}<button class="btn small" type="button" id="alldbkgbtn">${T('Übernehmen', 'Apply')}</button></div>` : ''}
  ${planGear(pk).band && owns('band') && !PLANS[pk].kbOnly ? `<p class="tiny">${esc(tr(BAND_TEXT))}</p>` : ''}`;
}
function settingsLocked() { return isInterval() ? sessionActive() : !isSets() && !sessionSaved && (running || completions > 0); }
function updateChoice(slotId, patch) {
  const k = plan + '.' + slotId; choices[k] = Object.assign({}, isObj(choices[k]) ? choices[k] : {}, patch); store(KEYS.choice, choices);
}

/* ---------- Verlauf ---------- */
function renderHistory() {
  const rows = saved.filter(e => e.plan === plan).sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')));
  const comp = rows.filter(comparable);
  $('sessioncount').textContent = comp.length === rows.length ? String(rows.length) : `${comp.length}/${rows.length}`;
  $('historyhint').textContent = isInterval() ? T(`Balken: geschaffte ${isEmomPlan() ? 'Minuten' : 'Intervalle'}. Blass: anderer Aufbau (Runden, Varianten oder Gewichte).`, `Bars: completed ${isEmomPlan() ? 'minutes' : 'intervals'}. Faded: different setup (rounds, variants or weights).`) : isSets() ? T('Balken: Summe der Wiederholungen. Blass: anderer Aufbau (Variante, Stufe oder Gewicht).', 'Bars: total reps. Faded: different setup (variant, stage or weight).') : T('Balken: abgeschlossene Übungen in der festen Zirkelzeit. Blass: anderer Aufbau (Übungen, Geräte oder Gewichte).', 'Bars: exercises completed in the fixed circuit time. Faded: different setup (exercises, equipment or weights).');
  const best = comp.length && !isInterval() ? Math.max(...comp.map(e => e.total)) : null;
  $('history').innerHTML = rows.length ? rows.map(e => {
    const r = rpeOf(e), note = typeof e.note === 'string' ? e.note.trim() : '';
    return `<tr><td>${esc(dateGerman(e.date))}</td><td><button type="button" class="cellbtn" data-rate="${esc(e.id)}" aria-label="${esc(T(`Anstrengung und Notiz für ${dateGerman(e.date)} bearbeiten`, `Edit effort and note for ${dateGerman(e.date)}`))}">${esc(resultText(e))}${best !== null && comparable(e) && e.total === best ? ' 🏆' : ''}${comparable(e) ? '' : ` <span class="tag">${T('· anderer Aufbau', '· different setup')}</span>`}${e.manual ? ` <span class="tag">${T('· nachgetragen', '· logged later')}</span>` : ''}<small>${r ? T(`Anstrengung ${r}/10`, `Effort ${r}/10`) : `<span class="ratehint">${T('Anstrengung eintragen ›', 'Add effort ›')}</span>`}${note ? ' · ' + esc(note) : ''}</small></button></td><td><button class="btn small danger" type="button" data-delete="${esc(e.id)}" aria-label="${esc(T(`Eintrag vom ${dateGerman(e.date)} löschen`, `Delete entry of ${dateGerman(e.date)}`))}">${T('Löschen', 'Delete')}</button></td></tr>`;
  }).join('') : `<tr><td colspan="3" class="tag">${T('Noch keine Einheit gespeichert.', 'No session saved yet.')}</td></tr>`;
  const box = $('chartbox');
  if (!rows.length) { box.innerHTML = `<div class="empty">${T('Nach der ersten gespeicherten Einheit erscheint hier dein Fortschritt.', 'Your progress appears here after the first saved session.')}</div>`; return; }
  const data = rows.slice(0, 12).reverse(), max = Math.max(1, ...data.map(x => x.total)), w = 380, base = 120, l = 6, plotW = w - l * 2, plotH = base - 20, step = plotW / data.length, barW = Math.min(30, step * 0.62);
  const bars = data.map((x, i) => { const xx = l + step * i + (step - barW) / 2, hh = Math.max(1, x.total / max * plotH), yy = base - hh, c = comparable(x); return `<rect class="bar" x="${xx}" y="${yy}" width="${barW}" height="${hh}" rx="6" opacity="${c ? 1 : 0.3}"><title>${esc(dateGerman(x.date))}: ${esc(resultText(x))}${c ? '' : T(' (anderer Aufbau)', ' (different setup)')}</title></rect><text class="val" x="${xx + barW / 2}" y="${Math.max(yy - 5, 10)}" text-anchor="middle" font-size="12">${x.total}</text><text class="lbl" x="${xx + barW / 2}" y="137" text-anchor="middle" font-size="11">${esc(x.date.slice(5).split('-').reverse().join('.'))}</text>`; }).join('');
  box.innerHTML = `<svg class="chart" viewBox="0 0 ${w} 142" role="img" aria-label="${T(`Balkendiagramm der letzten ${data.length} Einheiten`, `Bar chart of the last ${data.length} sessions`)}"><line class="axis" x1="${l}" y1="${base}" x2="${w - 4}" y2="${base}"/>${bars}</svg>`;
}
function renderManual() {
  const sets = isSets(), tb = isInterval(), n = exList().length;
  $('manualroundfield').classList.toggle('hide', sets || tb); $('manualextrafield').classList.toggle('hide', sets || tb);
  $('manualextra').max = String(n - 1);
  $('manualhint').textContent = tb ? mainName() + T(': speichert eine vollständige Einheit mit den aktuellen Einstellungen und dem gewählten Datum.', ': saves a complete session with the current settings and the chosen date.') : sets ? T('Lauftraining: Sätze oben im Plan eintragen und hier mit dem gewählten Datum speichern.', 'Runner training: enter sets in the plan above and save them here with the chosen date.') : T(`Für „${PLANS[plan].tab}“ mit den aktuell eingestellten Varianten und Gewichten.`, `For “${tr(PLANS[plan].tab)}” with the currently set variants and weights.`);
}
/* ---------- Bauchumfang ---------- */
function validWaist(e) { return isObj(e) && typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && typeof e.cm === 'number' && Number.isFinite(e.cm) && e.cm >= 40 && e.cm <= 250; }
const waistLoaded = loadList(KEYS.waist, validWaist);
let waist = waistLoaded.ok; const waistKeep = waistLoaded.keep;
function persistWaist() { if (!store(KEYS.waist, waist.concat(waistKeep))) saveFail(); renderBackupBanner(); }
const waistSorted = () => [...waist].sort((a, b) => a.date.localeCompare(b.date));
// Körpermaße: Gewicht und Bauchumfang werden getrennt gespeichert, aber gemeinsam angezeigt und eingetragen
function renderWaist() { renderMeasures(); }
// Liniendiagramm für Messwerte (Bauchumfang, Körpergewicht)
function measureChart(data, val, fmt, name, unit) {
  const w = 380, h = 184, left = 40, right = 14, top = 16, bottom = 156, pw = w - left - right;
  let lo = Math.min(...data.map(val)), hi = Math.max(...data.map(val)); const m = Math.max(1, (hi - lo) * 0.25);
  lo = Math.floor((lo - m) * 2) / 2; hi = Math.ceil((hi + m) * 2) / 2; if (hi <= lo) hi = lo + 2;
  const y = v => bottom - ((v - lo) / (hi - lo)) * (bottom - top), x = i => left + (data.length === 1 ? pw / 2 : i * pw / (data.length - 1));
  const grid = [0, .25, .5, .75, 1].map(f => { const yy = top + (bottom - top) * f, v = hi - (hi - lo) * f; return `<line class="axis" x1="${left}" y1="${yy}" x2="${w - right}" y2="${yy}" stroke-dasharray="4 5"/><text class="lbl" x="${left - 6}" y="${yy + 4}" text-anchor="end" font-size="10.5">${fmt(v)}</text>`; }).join('');
  const path = data.map((e, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(val(e)).toFixed(1)}`).join(' ');
  const dots = data.map((e, i) => `<circle class="dot" cx="${x(i)}" cy="${y(val(e))}" r="4.5" stroke-width="2"><title>${dateGerman(e.date)}: ${fmt(val(e))} ${unit}</title></circle>`).join('');
  const labels = data.map((e, i) => i === 0 || i === data.length - 1 || data.length <= 5 ? `<text class="lbl" x="${x(i)}" y="${h - 8}" text-anchor="middle" font-size="10.5">${e.date.slice(5).split('-').reverse().join('.')}</text>` : '').join('');
  return `<svg class="chart" role="img" aria-label="${T(`${name} der letzten ${data.length} Messungen, von ${fmt(val(data[0]))} bis ${fmt(val(data.at(-1)))} ${unit}`, `${name} of the last ${data.length} measurements, from ${fmt(val(data[0]))} to ${fmt(val(data.at(-1)))} ${unit}`)}" viewBox="0 0 ${w} ${h}">${grid}<path class="line" d="${path}" fill="none" stroke-width="2.5" stroke-linejoin="round"/>${dots}${labels}</svg>`;
}

/* ---------- Körpergewicht ---------- */
const validWeight = e => isObj(e) && isDay(e.date) && typeof e.kg === 'number' && Number.isFinite(e.kg) && e.kg >= 30 && e.kg <= 350;
const weightLoaded = loadList(KEYS.weight, validWeight);
// VO2max (z. B. Cardio-Fitness der Uhr): ein Wert je Tag, für den Verlauf unter Laufen → Läufe → Fortschritt
const validVo2 = e => isObj(e) && isDay(e.date) && typeof e.v === 'number' && Number.isFinite(e.v) && e.v >= 10 && e.v <= 95;
const vo2Loaded = loadList(KEYS.vo2, validVo2);
let vo2s = vo2Loaded.ok.sort((a, b) => a.date.localeCompare(b.date)); const vo2Keep = vo2Loaded.keep;
function persistVo2() { vo2s.sort((a, b) => a.date.localeCompare(b.date)); if (!store(KEYS.vo2, vo2s.concat(vo2Keep))) saveFail(); }
let weights = weightLoaded.ok; const weightKeep = weightLoaded.keep;
// Version kbt-v23 bis v27 hielt gespeicherte Gewichte beim Laden fälschlich für unlesbar und legte sie unter
// „…-unlesbar-…“ ab. Diese Kopien zurückholen (vorhandene Tage bleiben) und danach entfernen.
(() => {
  let keys = []; try { keys = Object.keys(localStorage).filter(k => k.startsWith(KEYS.weight + '-unlesbar-')); } catch (e) { return; }
  if (!keys.length) return;
  const have = new Set(weights.map(e => e.date)), read = []; let n = 0;
  for (const k of keys) { let v = null; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
    if (!Array.isArray(v)) continue; read.push(k);
    for (const e of v) if (validWeight(e) && !have.has(e.date)) { weights.push({ date: e.date, kg: e.kg }); have.add(e.date); n++; } }
  if (!read.length) return;
  weights.sort((a, b) => a.date.localeCompare(b.date));
  if (store(KEYS.weight, weights.concat(weightKeep))) for (const k of read) try { localStorage.removeItem(k); } catch (e) { }
  const i = loadIssues.indexOf(KEYS.weight); if (i >= 0 && n) loadIssues.splice(i, 1);
})();
function persistWeight() { weights.sort((a, b) => a.date.localeCompare(b.date)); if (!store(KEYS.weight, weights.concat(weightKeep))) saveFail(); renderBackupBanner(); }
weights.sort((a, b) => a.date.localeCompare(b.date));
const kgOne = v => NUM1F.format(Number(v));
// Ø Veränderung pro Woche: erster und letzter Wert der letzten 28 Tage, mindestens 7 Tage auseinander
function weightRate(today = localDay()) {
  const win = weights.filter(e => e.date >= addDays(today, -28) && e.date <= today);
  if (win.length < 2) return null;
  const a = win[0], b = win.at(-1), days = Math.round((new Date(b.date + 'T12:00:00') - new Date(a.date + 'T12:00:00')) / 864e5);
  return days >= 7 ? (b.kg - a.kg) / days * 7 : null;
}
let measureView = null;
function renderWeight() { renderMeasures(); }
function renderMeasures() {
  const W = weights, B = waistSorted(), nw = W.at(-1), nb = B.at(-1);
  const delta = (rows, f, fmt, unit) => rows.length < 2 ? '–' : ((rows.at(-1)[f] - rows[0][f]) > 0 ? '+' : '') + fmt(rows.at(-1)[f] - rows[0][f]) + ' ' + unit;
  const tint = (el, rows, f) => { const d = rows.length < 2 ? 0 : rows.at(-1)[f] - rows[0][f]; el.style.color = d < 0 ? 'var(--accent-ink)' : d > 0 ? 'var(--orange)' : ''; };
  $('weightlatest').textContent = nw ? kgOne(nw.kg) + ' kg' : '–'; $('weightlastdate').textContent = nw ? dateGerman(nw.date) : T('Noch keine Messung', 'No measurement yet');
  $('waistlatest').textContent = nb ? cmString(nb.cm) + ' cm' : '–'; $('waistlastdate').textContent = nb ? dateGerman(nb.date) : T('Noch keine Messung', 'No measurement yet');
  // Kurzfassung in der zugeklappten Zeile: letzte Werte
  { const last = [nw, nb].filter(Boolean).map(x => x.date).sort().at(-1); $('sum-measure').textContent = nw || nb ? [nw ? kgOne(nw.kg) + ' kg' : '', nb ? cmString(nb.cm) + ' cm' : ''].filter(Boolean).join(' · ') + ` (${dateShort(last)})` : T('Noch keine Messung', 'No measurement yet'); }
  $('weightdelta').textContent = delta(W, 'kg', kgOne, 'kg'); tint($('weightdelta'), W, 'kg');
  $('waistdelta').textContent = delta(B, 'cm', cmString, 'cm'); tint($('waistdelta'), B, 'cm');
  const rate = weightRate(); $('weightrate').textContent = rate === null ? '–' : (rate > 0 ? '+' : '') + kgOne(rate) + ' kg';
  const days = [...new Set(W.map(e => e.date).concat(B.map(e => e.date)))].sort();
  const last = days.at(-1), r = $('waistreminder'); r.classList.remove('due');
  if (!last) r.textContent = T('Noch keine Messung: morgens vor dem Frühstück wiegen und messen und den ersten Wert eintragen.', 'No measurement yet: weigh and measure in the morning before breakfast and enter the first value.');
  else { const nd = addDays(last, 7), due = localDay() >= nd; r.classList.toggle('due', due); r.textContent = due ? T(`📏 Zeit für die nächste Messung – die letzte war am ${dateGerman(last)}.`, `📏 Time for the next measurement – the last one was on ${dateGerman(last)}.`) : T(`✓ Letzte Messung am ${dateGerman(last)}. Nächste ab ${dateGerman(nd)}.`, `✓ Last measurement on ${dateGerman(last)}. Next from ${dateGerman(nd)}.`); }
  $('measurehistory').innerHTML = days.length ? days.slice().reverse().map(d => {
    const w = W.find(e => e.date === d), b = B.find(e => e.date === d), note = (b && b.note) || (w && w.note) || '';
    return `<tr><td>${dateGerman(d)}</td><td>${w ? `<b>${kgOne(w.kg)} kg</b>` : '–'}</td><td>${b ? `<b>${cmString(b.cm)} cm</b>` : '–'}</td><td>${esc(note || '–')}</td><td><button class="btn small danger" type="button" data-measure-delete="${esc(d)}" aria-label="${T(`Messung vom ${dateGerman(d)} löschen`, `Delete measurement of ${dateGerman(d)}`)}">${T('Löschen', 'Delete')}</button></td></tr>`;
  }).join('') : `<tr><td colspan="5" class="tag">${T('Noch keine Messung gespeichert.', 'No measurement saved yet.')}</td></tr>`;
  const view = measureView || (W.length || !B.length ? 'weight' : 'waist');
  for (const t of $('measuretabs').children) t.setAttribute('aria-selected', String(t.dataset.measure === view));
  const rows = view === 'weight' ? W : B;
  $('measurechart').innerHTML = rows.length ? (view === 'weight' ? measureChart(W.slice(-12), e => e.kg, kgOne, T('Körpergewicht', 'Body weight'), 'kg') : measureChart(B.slice(-12), e => e.cm, cmString, T('Bauchumfang', 'Waist'), 'cm'))
    : `<div class="empty">${T(`Nach der ersten ${view === 'weight' ? 'Gewichts' : 'Bauchumfang'}-Messung erscheint hier der Verlauf.`, `The history appears here after the first ${view === 'weight' ? 'weight' : 'waist'} measurement.`)}</div>`;
}
function saveMeasureFromForm() {
  const date = $('measuredate').value, kg = kmNum($('measurekg').value), cm = kmNum($('measurecm').value), note = $('measurenote').value.trim().slice(0, 120);
  for (const id of ['measurekg', 'measurecm']) $(id).removeAttribute('aria-invalid');
  if (!isDay(date) || date > localDay()) { toast(T('Bitte ein Datum bis heute wählen.', 'Please choose a date up to today.')); return; }
  const badKg = kg !== null && (Number.isNaN(kg) || kg < 30 || kg > 350), badCm = cm !== null && (Number.isNaN(cm) || cm < 40 || cm > 250);
  if (badKg) $('measurekg').setAttribute('aria-invalid', 'true'); if (badCm) $('measurecm').setAttribute('aria-invalid', 'true');
  if (badKg || badCm) { toast(badKg ? T('Gewicht bitte in kg, z. B. 98,4.', 'Weight in kg please, e.g. 98.4.') : T('Bauchumfang bitte in cm zwischen 40 und 250.', 'Waist in cm please, between 40 and 250.')); return; }
  if (kg === null && cm === null) { toast(T('Bitte Gewicht oder Bauchumfang eintragen.', 'Please enter weight or waist.')); return; }
  if (kg !== null) { const o = { date, kg }; if (note && cm === null) o.note = note; weights = weights.filter(e => e.date !== date).concat(o); persistWeight(); }
  if (cm !== null) { const v = { id: uid(), date, cm, note, at: new Date().toISOString() }, i = waist.findIndex(x => x.date === date); if (i >= 0) { v.id = waist[i].id; waist[i] = v; } else waist.push(v); persistWaist(); }
  if (kg !== null && cm === null) measureView = 'weight'; else if (cm !== null && kg === null) measureView = 'waist';
  renderMeasures(); for (const id of ['measurekg', 'measurecm', 'measurenote']) $(id).value = '';
  toast(T(`✓ ${[kg !== null ? kgOne(kg) + ' kg' : '', cm !== null ? cmString(cm) + ' cm' : ''].filter(Boolean).join(' · ')} am ${dateGerman(date)} gespeichert.`, `✓ ${[kg !== null ? kgOne(kg) + ' kg' : '', cm !== null ? cmString(cm) + ' cm' : ''].filter(Boolean).join(' · ')} saved for ${dateGerman(date)}.`));
}

/* ---------- Profil-Oberfläche ---------- */
const wdSelect = (id, cur, none) => `<select id="${id}">${none ? `<option value=""${cur === null ? ' selected' : ''}>${esc(none)}</option>` : ''}${WEEK_ORDER.map(d => `<option value="${d}"${d === cur ? ' selected' : ''}>${WD_LONG[d]}</option>`).join('')}</select>`;
// Hinweise zur Woche: gleiche Tage, harte Tage direkt hintereinander
const NO_LEGS = ['sun', 'core', 'sitcore', 'standcore', 'office']; // Kraftpläne ohne schwere Beinarbeit
function weekWarnings(w = profile.week) {
  const out = [], next = d => d === null ? null : (d + 1) % 7;
  if (w.long === null) out.push(T('Ohne Longrun fehlt die wichtigste Einheit für Halbmarathon und Marathon. Fällt er nur einmal aus, besser in der Plan-Übersicht „Entfällt“ tippen.', 'Without a long run the most important session for half marathon and marathon is missing. If it is only skipped once, better tap “Skip” in the plan overview.'));
  if (w.quality === null) out.push(T('Ohne Qualitätseinheit läuft der Plan nur locker – für 5 und 10 km fehlt dann das Tempo.', 'Without a quality session the plan is easy running only – for 5 and 10 km the speed is then missing.'));
  if (w.quality !== null && w.quality === w.long) out.push(T('Qualität und Longrun liegen am selben Tag.', 'Quality session and long run are on the same day.'));
  if (w.group !== null && w.quality !== null && w.group === w.quality) out.push(T('Laufgruppe und Qualitätseinheit liegen am selben Tag – die Laufgruppe ist als lockerer Lauf gedacht.', 'Running group and quality session are on the same day – the running group is meant as an easy run.'));
  if (w.quality !== null && w.long !== null && next(w.quality) === w.long) out.push(T(`Qualität am ${WD_LONG[w.quality]} direkt vor dem Longrun: zwei harte Tage hintereinander. Besser mindestens einen Tag Abstand.`, `Quality on ${WD_LONG[w.quality]} right before the long run: two hard days in a row. Better leave at least one day in between.`));
  { const p = w.quality !== null ? (w.quality + 6) % 7 : null; if (p !== null && w.strengthPlan[p] === 'gym' && w.gymHard.includes(p) && w.strength.includes(p)) out.push(T(`Qualität am ${WD_LONG[w.quality]} direkt nach hartem Training (${w.gymNames[p] || 'Gym/Kurs'}, ${WD_LONG[p]}) – der Plan legt dort nur einen lockeren Lauf hin. Besser die Qualität auf einen anderen Tag legen.`, `Quality on ${WD_LONG[w.quality]} right after a hard session (${w.gymNames[p] || 'gym/class'}, ${WD_LONG[p]}) – the plan only puts an easy run there. Better move the quality session to another day.`)); }
  // Kraft zu Hause mit Beinen am Vortag (frei = zuletzt genutzter Plan, zählt mit); Oberkörper, Core, Büro und Kurse nicht – harte Kurse warnen oben
  { const p = w.quality !== null ? (w.quality + 6) % 7 : null, k = p !== null && w.strength.includes(p) ? w.strengthPlan[p] : null;
    if (p !== null && w.strength.includes(p) && k !== 'gym' && k !== 'rot' && !NO_LEGS.includes(k)) out.push(T(`Qualität am ${WD_LONG[w.quality]} direkt nach Kraft (${WD[p]}${PLANS[k] ? ', ' + PLANS[k].tab : ''}) – die Beine sind dann selten frisch. Am Vortag besser Oberkörper oder Core – oder die Qualität auf einen anderen Tag.`, `Quality on ${WD_LONG[w.quality]} right after strength (${WD[p]}${PLANS[k] ? ', ' + PLANS[k].tab : ''}) – the legs are rarely fresh then. Better upper body or core the day before – or move the quality session.`)); }
  if (w.quality !== null && w.long !== null && next(w.long) === w.quality) out.push(T(`Qualität am ${WD_LONG[w.quality]} direkt nach dem Longrun – die Beine sind dann selten frisch.`, `Quality on ${WD_LONG[w.quality]} right after the long run – the legs are rarely fresh then.`));
  // zweite Qualität: nicht direkt neben Qualität oder Longrun; zwei Läufe am selben Tag vermeiden
  const hard = [[w.quality, T('Qualität', 'Quality')], [w.long, T('Longrun', 'Long run')]].concat(w.extras.filter(e => e.type === 'quality').map(e => [e.d, e.name || T('2. Qualität', '2nd quality')])).filter(([d]) => d !== null);
  for (const e of w.extras.filter(e => e.type === 'quality')) for (const [d, n] of hard) if (d !== e.d && (next(d) === e.d || next(e.d) === d)) { out.push(T(`${e.name || '2. Qualität'} am ${WD_LONG[e.d]} liegt direkt neben ${n} (${WD_LONG[d]}) – zwei harte Tage hintereinander. Besser einen lockeren Tag dazwischen.`, `${e.name || '2nd quality'} on ${WD_LONG[e.d]} is right next to ${n} (${WD_LONG[d]}) – two hard days in a row. Better an easy day in between.`)); break; }
  const runDays = [w.quality, w.long, w.group, ...w.extras.filter(e => e.type !== 'other').map(e => e.d)].filter(d => d !== null);
  if (new Set(runDays).size < runDays.length) out.push(T('Zwei Läufe am selben Tag – gemeint ist meist ein Lauf. Sonst plant die App beide ein.', 'Two runs on the same day – usually one run is meant. Otherwise the app plans both.'));
  if (w.long !== null && w.strength.includes(w.long) && w.strengthPlan[w.long] !== 'rot') out.push(T('Kraft am Longrun-Tag: nur Oberkörper oder nach dem Lauf leicht.', 'Strength on long-run day: upper body only or light after the run.'));
  /* ab 1.15 die Belastung der ganzen Woche: harte Kurse erkennen, harte Einheiten zählen (meist 2–3, der Rest locker – Seiler),
     ein Ruhetag, und Beine nicht zwei Tage hintereinander (etwa 48 Std. für dieselben Muskeln, ACSM). */
  const kraft = mod('kraft'), lauf = mod('laufen'), gymDays = kraft ? w.strength.filter(d => w.strengthPlan[d] === 'gym') : [], gymName = d => w.gymNames[d] || T('Gym/Kurs', 'Gym/class');
  const hardGym = d => gymDays.includes(d) && w.gymHard.includes(d);
  for (const d of gymDays) if (!w.gymHard.includes(d) && HARD_GYM.test(w.gymNames[d] || '')) out.push(T(`${gymName(d)} am ${WD_LONG[d]} ist nicht als hart markiert – dann schützt die App den Tag danach nicht. Bei den Kraft-Tagen „hart“ antippen.`, `${gymName(d)} on ${WD_LONG[d]} is not marked as hard – then the app doesn’t protect the next day. Tap “hard” at the strength days.`));
  if (lauf && w.long !== null && hardGym((w.long + 6) % 7)) { const p = (w.long + 6) % 7; out.push(T(`Longrun am ${WD_LONG[w.long]} direkt nach hartem Training (${gymName(p)}, ${WD_LONG[p]}) – bewusst locker laufen, notfalls kürzer. Besser einen Tag Abstand.`, `Long run on ${WD_LONG[w.long]} right after hard training (${gymName(p)}, ${WD_LONG[p]}) – run it truly easy, shorter if needed. Better leave a day in between.`)); }
  for (const d of gymDays) { const n = (d + 1) % 7; if (gymDays.includes(n) && (hardGym(d) || hardGym(n))) out.push(T(`${gymName(d)} (${WD[d]}) und ${gymName(n)} (${WD[n]}) direkt hintereinander, einer davon hart – beide Male Beine. Besser einen Tag Abstand oder einen der Kurse locker nehmen.`, `${gymName(d)} (${WD[d]}) and ${gymName(n)} (${WD[n]}) back to back, one of them hard – legs both times. Better a day in between or take one class easy.`)); }
  if (kraft) for (const d of w.strength) { const k = w.strengthPlan[d]; if (!PLANS[k] || NO_LEGS.includes(k) || k === 'mini') continue; const adj = [(d + 6) % 7, (d + 1) % 7].find(x => gymDays.includes(x)); if (adj !== undefined) out.push(T(`${tr(PLANS[k].tab)} am ${WD_LONG[d]} direkt neben ${gymName(adj)} (${WD_LONG[adj]}) – dieselben Muskeln zwei Tage hintereinander. Besser Oberkörper oder Core, die Beine brauchen etwa 48 Stunden.`, `${tr(PLANS[k].tab)} on ${WD_LONG[d]} right next to ${gymName(adj)} (${WD_LONG[adj]}) – the same muscles two days in a row. Better upper body or core, legs need about 48 hours.`)); }
  const hardList = [...(lauf && w.quality !== null ? [T('Qualität', 'Quality')] : []), ...(lauf ? w.extras.filter(e => e.type === 'quality').map(e => e.name || T('2. Qualität', '2nd quality')) : []),
    ...gymDays.filter(hardGym).map(gymName), ...(kraft ? w.strength.filter(d => ['tabata', 'amrap'].includes(w.strengthPlan[d])).map(d => tr(PLANS[w.strengthPlan[d]].tab)) : [])];
  if (hardList.length > 3) out.push(T(`${hardList.length} harte Einheiten pro Woche (${hardList.join(', ')}). Mehr als 2–3 bremsen eher, als sie bringen – die Ausdauer wächst vor allem mit lockeren Kilometern. Eine davon streichen oder locker machen.`, `${hardList.length} hard sessions per week (${hardList.join(', ')}). More than 2–3 tend to slow you down – endurance grows mostly with easy kilometres. Drop one or make it easy.`));
  const busy = new Set([...(kraft ? w.strength : []), ...(lauf ? [w.quality, w.long, w.group, ...w.extras.map(e => e.d)] : [])].filter(d => d !== null));
  if (busy.size === 7) out.push(T('Kein Ruhetag: an allen 7 Tagen Training. Plane mindestens einen Tag ohne Kraft und Lauf – Spazierengehen, Mobility und Sauna sind in Ordnung.', 'No rest day: training on all 7 days. Plan at least one day without strength and running – walking, mobility and sauna are fine.'));
  return out;
}
const mod = k => !profile.modules || profile.modules[k] !== false;
const strengthDays = () => mod('kraft') ? profile.week.strength : [];
const MOD_LABEL = () => ({ kraft: T('Kraft', 'Strength'), laufen: T('Laufen', 'Running'), mobility: 'Mobility' });
const modChips = () => `<p class="tiny">${T('Was machst du? Abgewähltes verschwindet aus Leiste, Startseite und Profil.', 'What do you do? Deselected parts disappear from the bar, home screen and profile.')}</p><div class="chips" role="group" aria-label="${T('Bereiche', 'Areas')}">${['kraft', 'laufen', 'mobility'].map(k => `<button type="button" class="chip" data-modtoggle="${k}" aria-pressed="${mod(k)}">${MOD_LABEL()[k]}</button>`).join('')}</div>`;
// Profil: welche Pläne im Wechsel sind – der, der am längsten her ist, zuerst
function rotHint() {
  const pool = rotPool(), last = rotLast(addDays(localDay(), 1)), top = mod('laufen') ? races.find(r => isTop(r) && r.date >= localDay() && planTargets().includes(r)) : null;
  if (!pool.length) return T('Wechselnd: Jeder Plan, den du machen kannst, steht schon fest an einem Tag – dort gilt „frei“.', 'Rotating: every plan you can do is already fixed on a day – “free” applies there.');
  // im Block des Highlights: die Pläne dieser Woche nach Phase statt der Reihenfolge
  const x = weekOf(localDay());
  if (prepTop(x)) { const days = WEEK_ORDER.filter(wd => strengthDays().includes(wd) && profile.week.strengthPlan[wd] === 'rot').map(wd => { const pk = dayPlan(wd, addDays(x.week, dayIdx(wd))); return `${WD[wd]} ${pk ? tr(PLANS[pk].tab) : '–'}`; }).join(', ');
    return T(`Wechselnd – Vorbereitung auf ${x.target.name} (${SEASON.phase[phaseKey(x)][0]}): diese Woche ${days}. Grundlage Kraft aufbauen, Aufbau Läufer-Kraft zuerst, spezifisch halten, Tapering und Rennwoche ohne Beine; danach wieder der Reihe nach.`, `Rotating – preparation for ${x.target.name} (${SEASON.phase[phaseKey(x)][0]}): this week ${days}. Foundation builds strength, build puts runner strength first, specific maintains, taper and race week without legs; afterwards back to the usual rotation.`); }
  const order = pool.slice().sort((a, b) => (last[a] || '').localeCompare(last[b] || '')).map(pk => tr(PLANS[pk].tab)).join(' → ');
  return T(`Wechselnd: immer der Plan, der am längsten her ist – als Nächstes ${order}, dann von vorn. Fällt einer aus, bleibt er vorne und kommt am nächsten Wechseltag.`, `Rotating: always the plan you did longest ago – next ${order}, then from the start. If one is skipped, it stays at the front and comes on the next rotating day.`)
    + (mod('laufen') ? T(' Am Tag vor der Qualität und an Tagen mit Qualität oder Longrun nur Pläne ohne schwere Beinarbeit.', ' On the day before the quality session and on days with quality or long run only plans without heavy leg work.') : '')
    + (top ? T(` Im Block deines Jahreshighlights ${top.name} wählt der Wechsel gezielt nach Phase: Grundlage Kraft aufbauen (Läufer, Ganzkörper, Oberkörper, Zirkel, Hüfte, Rumpf), Aufbau Läufer-Kraft zuerst, spezifisch halten, Tapering und Rennwoche ohne Beine.`, ` In the block of your season highlight ${top.name} the rotation picks by phase: foundation builds strength (runner, full body, upper body, circuit, hips, core), build puts runner strength first, specific maintains, taper and race week without legs.`) : '');
}
// Routine für einen Mobility-Tag: festgelegt, sonst die zuletzt genutzte, sonst die erste
function mobRoutineOn(wd) { const id = profile.week.mobilityPlan[wd], last = getMobLog().at(-1); return MOBILITY.routines.find(r => r.id === id) || (last && MOBILITY.routines.find(r => r.title === last.t)) || MOBILITY.routines[0]; }
// Leiste und Profil-Bereiche nach dem, was du machst
function applyModules() {
  for (const b of $('tabbar').children) if (['kraft', 'laufen', 'mobility'].includes(b.dataset.area)) b.classList.toggle('hide', !mod(b.dataset.area));
  $('sect-hr').classList.toggle('hide', !mod('laufen')); $('sect-kit').classList.toggle('hide', !mod('kraft'));
  if (['kraft', 'laufen', 'mobility'].includes(area) && !mod(area)) showArea('start');
}
function renderProfile() {
  const w = profile.week, h = profile.hr, k = profile.kit;
  // Kurzfassungen in den zugeklappten Zeilen
  const days = a => a.length ? WEEK_ORDER.filter(d => a.includes(d)).map(d => WD[d]).join(', ') : T('keine', 'none');
  $('sum-week').textContent = [w.runner === 'beginner' ? T('Lauf-Einstieg', 'Running starter') : '', w.quality !== null ? `${T('Qualität', 'Quality')} ${WD[w.quality]}` : '', w.long !== null ? `${T('Longrun', 'Long run')} ${WD[w.long]}` : '', `${T('Kraft', 'Strength')} ${days(w.strength)}`].filter(Boolean).join(' · ');
  $('sum-hr').textContent = h.z ? `Zone 2: ${zoneRange(2)}` : T('Noch keine Zonen', 'No zones yet');
  $('sum-kit').textContent = (k.kb.length || k.db.length || k.bands.length ? [k.kb.length ? `Kettlebell ${k.kb.map(kgText).join(' · ')} kg` : '', k.db.length ? T(`Kurzhanteln ${k.db.map(kgText).join(' · ')} kg`, `Dumbbells ${k.db.map(kgText).join(' · ')} kg`) : '', k.bands.length ? T(`${k.bands.length} ${k.bands.length === 1 ? 'Band' : 'Bänder'}`, `${k.bands.length} ${k.bands.length === 1 ? 'band' : 'bands'}`) : ''].filter(Boolean).join(' · ') : T('Noch keine Geräte – nur Körpergewicht', 'No equipment yet – body weight only')) + (k.vacation && localDay() <= k.vacation.to ? ' · 🏖 ' + T('Urlaub ', 'holiday ') + vacStatus() : '');
  $('weekpanel').innerHTML = `${modChips()}${mod('laufen') ? `<div class="raceform" style="padding:0">
      <div class="field wide"><label for="wklevel">${T('Laufniveau', 'Running level')}</label><select id="wklevel">${w.runner === null ? `<option value="" selected>${T('Noch nicht festgelegt', 'Not set yet')}</option>` : ''}<option value="beginner"${w.runner === 'beginner' ? ' selected' : ''}>${T('Einsteiger – Lauf-Einstieg (9 Wochen)', 'Beginner – running starter (9 weeks)')}</option><option value="runner"${w.runner === 'runner' ? ' selected' : ''}>${T('Läufer – Saisonplan', 'Runner – season plan')}</option></select></div>
      <div class="field"><label for="wkquality">${T('Qualität (Intervall/Tempo)', 'Quality (intervals/tempo)')}</label>${wdSelect('wkquality', w.quality, T('keine', 'none'))}</div>
      <div class="field"><label for="wklong">${T('Longrun', 'Long run')}</label>${wdSelect('wklong', w.long, T('keine', 'none'))}</div>
      <div class="field"><label for="wkgroup">${T('Laufgruppe (locker)', 'Running group (easy)')}</label>${wdSelect('wkgroup', w.group, T('keine', 'none'))}</div>
    </div>
    <p class="tiny">${T('Weitere Einheiten – z. B. ein zweiter lockerer Lauf, eine zweite Qualität oder Rad, Kurs, Regeneration', 'Other sessions – e.g. a second easy run, a second quality session or cycling, a class, recovery')}</p>
    <div id="wkextras">${w.extras.map((e, i) => `<div class="raceform extrarow" style="padding:0">
      <div class="field"><label for="wkxd${i}">${T('Tag', 'Day')}</label>${wdSelect('wkxd' + i, e.d, null).replace('<select ', `<select data-xday="${i}" `)}</div>
      <div class="field"><label for="wkxt${i}">${T('Art', 'Type')}</label><select id="wkxt${i}" data-xtype="${i}">${[['easy', T('Lockerer Lauf', 'Easy run')], ['recovery', T('Regeneration', 'Recovery run')], ['quality', T('Intervall/Tempo (2. Qualität)', 'Intervals/tempo (2nd quality)')], ['other', T('Anderes (Rad, Kurs …)', 'Other (cycling, class …)')]].map(([v, l]) => `<option value="${v}"${e.type === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="field wide"><label for="wkxn${i}">${T('Name (optional)', 'Name (optional)')}</label><div class="kitadd" style="margin:0"><input id="wkxn${i}" data-xname="${i}" type="text" maxlength="30" autocomplete="off" placeholder="${e.type === 'other' ? T('z. B. Radfahren, Blaze', 'e.g. cycling, class') : T('z. B. Feierabendrunde', 'e.g. after-work run')}" value="${esc(e.name)}"><button type="button" class="btn small danger" data-xdel="${i}" aria-label="${T('Einheit entfernen', 'Remove session')}">${T('Entfernen', 'Remove')}</button></div></div>
    </div>`).join('')}</div>
    ${w.extras.length < 4 ? `<div class="chips"><button type="button" class="chip" id="wkxadd">＋ ${T('Weitere Einheit', 'Other session')}</button></div>` : ''}
` : ''}${mod('kraft') ? `    <p class="tiny">${T('Kraft-Tage', 'Strength days')}</p><div class="chips days" role="group" aria-label="${T('Kraft-Tage', 'Strength days')}">${WEEK_ORDER.map(d => `<button type="button" class="chip" data-strength="${d}" aria-pressed="${w.strength.includes(d)}">${WD[d]}</button>`).join('')}</div>
    ${w.strength.length ? `<p class="tiny">${T('Plan je Krafttag – „frei“ nimmt den zuletzt genutzten, „wechselnd“ der Reihe nach alle', 'Plan per strength day – “free” uses the last one you used, “rotating” goes through all of them')}</p><div class="dayplans">${WEEK_ORDER.filter(d => w.strength.includes(d)).map(d => `<label class="dayplan${w.strengthPlan[d] === 'gym' ? ' gym' : ''}"><span>${WD[d]}</span><select data-wkplan="${d}" aria-label="${T(`Kraft-Plan am ${WD_LONG[d]}`, `Strength plan on ${WD_LONG[d]}`)}"><option value="">${T('frei', 'free')}</option><option value="rot"${w.strengthPlan[d] === 'rot' ? ' selected' : ''}>${T('wechselnd', 'rotating')}</option>${PLAN_ORDER.filter(pk => planOwned(pk) && !PLANS[pk].vacationOnly).map(pk => `<option value="${pk}"${w.strengthPlan[d] === pk ? ' selected' : ''}>${esc(tr(PLANS[pk].tab))}</option>`).join('')}<option value="gym"${w.strengthPlan[d] === 'gym' ? ' selected' : ''}>${T('Gym/Kurs', 'Gym/class')}</option></select>${w.strengthPlan[d] === 'gym' ? `<input type="text" data-wkgym="${d}" maxlength="30" autocomplete="off" value="${esc(w.gymNames[d] || '')}" placeholder="${T('z. B. Blaze', 'e.g. Blaze')}" aria-label="${T(`Name des Kurses am ${WD_LONG[d]}`, `Name of the class on ${WD_LONG[d]}`)}"><button type="button" class="chip" data-wkgymhard="${d}" aria-pressed="${w.gymHard.includes(d)}" title="${T('Hartes Training – zählt wie eine Qualitätseinheit, am Tag danach kein Tempolauf', 'Hard session – counts like a quality session, no hard run the next day')}">${T('hart', 'hard')}</button>` : ''}</label>`).join('')}</div>${Object.values(w.strengthPlan).includes('rot') ? `<p class="tiny" id="rothint">${esc(rotHint())}</p>` : ''}` : ''}
    ${w.strength.length ? `<p class="tiny">${T('Feste Krafttage – beim Nachholen kommt dort kein Lauf dazu', 'Fixed strength days – no run is added there when catching up')}</p><div class="chips days" role="group" aria-label="${T('Feste Krafttage', 'Fixed strength days')}">${WEEK_ORDER.filter(d => w.strength.includes(d)).map(d => `<button type="button" class="chip" data-strengthfix="${d}" aria-pressed="${w.strengthFixed.includes(d)}">${WD[d]}</button>`).join('')}</div>` : ''}
` : ''}${mod('mobility') ? `    <p class="tiny">${T('Mobility-Tage', 'Mobility days')}</p><div class="chips days" role="group" aria-label="${T('Mobility-Tage', 'Mobility days')}">${WEEK_ORDER.map(d => `<button type="button" class="chip" data-mobday="${d}" aria-pressed="${w.mobility.includes(d)}">${WD[d]}</button>`).join('')}</div>
    ${w.mobility.length ? `<p class="tiny">${T('Routine je Mobility-Tag – „frei“ nimmt die zuletzt genutzte', 'Routine per mobility day – “free” uses the last one you used')}</p><div class="dayplans">${WEEK_ORDER.filter(d => w.mobility.includes(d)).map(d => `<label class="dayplan"><span>${WD[d]}</span><select data-wkmob="${d}" aria-label="${T(`Mobility-Routine am ${WD_LONG[d]}`, `Mobility routine on ${WD_LONG[d]}`)}"><option value="">${T('frei', 'free')}</option>${MOBILITY.routines.map(r => `<option value="${r.id}"${w.mobilityPlan[d] === r.id ? ' selected' : ''}>${esc(tr(r.label))}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
    <p class="tiny">${T('Sauna-Tage', 'Sauna days')}</p><div class="chips days" role="group" aria-label="${T('Sauna-Tage', 'Sauna days')}">${WEEK_ORDER.map(d => `<button type="button" class="chip" data-saunaday="${d}" aria-pressed="${w.sauna.includes(d)}">${WD[d]}</button>`).join('')}</div>
` : ''}    ${weekWarnings().map(t => `<div class="alert due">${esc(t)}</div>`).join('')}
    <p class="tiny">${T('Optional: im Plan abhaken, was erledigt ist, und Verpasstes in derselben Woche auf einen freien Tag verschieben.', 'Optional: tick off in the plan what is done and move missed sessions to a free day in the same week.')}</p><div class="chips"><button type="button" class="chip" data-wktrack aria-pressed="${w.track}">${T('Abhaken & nachholen', 'Tick off & catch up')}</button></div>${mod('laufen') ? `
    <p class="tiny">${T('Optional: am Morgen nach jedem Lauf kurz den Schmerz eintragen (0–10). Ist er zu hoch oder steigt er, hält der Plan den Umfang bzw. nimmt das Tempo raus.', 'Optional: the morning after each run briefly enter the pain (0–10). If it is too high or rising, the plan holds the volume or takes out the speed.')}</p><div class="chips"><button type="button" class="chip" data-wkpain aria-pressed="${w.painCheck}">${T('Schmerz-Check nach Läufen', 'Pain check after runs')}</button></div>` : ''}`;
  const zr = n => zoneRange(n);
  $('hrpanel').innerHTML = `<div class="raceform" style="padding:0">
      <div class="field"><label for="hrmax">${T('Maximale HF', 'Max HR')}</label><input id="hrmax" type="text" inputmode="numeric" autocomplete="off" placeholder="${T('z. B. 184', 'e.g. 184')}" value="${h.max ?? ''}"></div>
      <div class="field"><label for="hrrest">${T('Ruhe-HF', 'Resting HR')}</label><input id="hrrest" type="text" inputmode="numeric" autocomplete="off" placeholder="${T('z. B. 60', 'e.g. 60')}" value="${h.rest ?? ''}"></div>
      <div class="raceactions"><button type="button" class="btn small" id="hrcalc">${T('Zonen berechnen', 'Calculate zones')}</button></div>
    </div>
    <details class="hrest" id="hrestimate"><summary class="tiny">${T('Kein Testwert? Maximale HF schätzen', 'No test value? Estimate max HR')}</summary>
      <div class="raceform" style="padding:8px 0 0"><div class="field"><label for="hrage">${T('Alter', 'Age')}</label><input id="hrage" type="text" inputmode="numeric" autocomplete="off" placeholder="${T('z. B. 43', 'e.g. 43')}"></div>
        <div class="raceactions"><button type="button" class="btn small" id="hrestbtn">${T('Schätzen', 'Estimate')}</button></div></div>
      <div id="hrestout"></div>
      <p class="tiny">${T('Am genauesten ist ein gemessener Wert: der höchste Puls am Ende eines harten Rennens über 5–10 km mit Endspurt, oder ein Feldtest – nach gutem Aufwärmen 3 × 3 Min. bergauf so hart wie möglich mit 2 Min. Pause, der höchste Wert im letzten Abschnitt. Formeln liegen bei Einzelnen oft ±10 Schläge daneben, „220 − Alter“ noch mehr. Maximal belasten nur, wenn es gesundheitlich passt – im Zweifel vorher ärztlich abklären.', 'Most accurate is a measured value: the highest heart rate at the end of a hard 5–10 km race with a finishing sprint, or a field test – after a good warm-up 3 × 3 min uphill as hard as possible with 2 min rest, the highest value in the last section. Formulas are often ±10 beats off for individuals, “220 − age” even more. Only go all-out if your health allows it – if in doubt, check with a doctor first.')}</p>
    </details>
    <p class="tiny">${T('Berechnet nach Karvonen aus der Herzfrequenzreserve (Zone 1 ab 50 %, Zone 2 ab 60 %, Zone 3 ab 70 %, Zone 4 ab 80 %, Zone 5 ab 90 %). Hat deine Uhr andere Grenzen, trag sie unten direkt ein.', 'Calculated with Karvonen from the heart rate reserve (zone 1 from 50 %, zone 2 from 60 %, zone 3 from 70 %, zone 4 from 80 %, zone 5 from 90 %). If your watch uses other limits, enter them directly below.')}</p>
    <div class="zonegrid">${[1, 2, 3, 4, 5].map(n => `<label class="kmin"><span>${T(`Zone ${n} ab`, `Zone ${n} from`)}</span><input type="text" inputmode="numeric" autocomplete="off" data-zone="${n}" value="${h.z ? h.z[n - 1] : ''}" aria-label="${T(`Zone ${n} ab bpm`, `Zone ${n} from bpm`)}"></label>`).join('')}</div>
    ${h.z ? `<div class="zonelist">${[1, 2, 3, 4, 5].map(n => `<span class="ph-z${n}"><b>Zone ${n}</b>${zr(n)}</span>`).join('')}</div>` : `<p class="tiny">${T('Noch keine Zonen gespeichert.', 'No zones saved yet.')}</p>`}`;
  const kbChips = k.kb.map(v => `<span class="chip on">${kgText(v)} kg<button type="button" class="chipx" data-kbdel="${v}" aria-label="${T(`${kgText(v)} kg entfernen`, `Remove ${kgText(v)} kg`)}">×</button></span>`).join('') || `<span class="tiny">${T('keine', 'none')}</span>`;
  const dbChips = k.db.map(v => `<span class="chip on">${kgText(v)} kg<button type="button" class="chipx" data-dbdel="${v}" aria-label="${T(`Kurzhantel ${kgText(v)} kg entfernen`, `Remove dumbbell ${kgText(v)} kg`)}">×</button></span>`).join('') || `<span class="tiny">${T('keine', 'none')}</span>`;
  const bandChips = k.bands.map(v => `<span class="chip on">${v} kg<button type="button" class="chipx" data-banddel="${v}" aria-label="${T(`Band ${v} kg entfernen`, `Remove band ${v} kg`)}">×</button></span>`).join('') || `<span class="tiny">${T('keine', 'none')}</span>`;
  $('kitpanel').innerHTML = `<p class="tiny" style="margin-top:0">Kettlebells</p><div class="chips">${kbChips}</div>
    <div class="kitadd"><input type="text" inputmode="decimal" autocomplete="off" id="kbnew" placeholder="${T('Gewicht in kg, z. B. 16', 'Weight in kg, e.g. 16')}" aria-label="${T('Kettlebell-Gewicht hinzufügen', 'Add kettlebell weight')}"><button type="button" class="btn small" id="kbadd">${T('Hinzufügen', 'Add')}</button></div>
    ${k.kb.length ? `<div class="field"><label for="kbdefault">${T('Standardgewicht für Kettlebell-Übungen', 'Default weight for kettlebell exercises')}</label><select id="kbdefault">${k.kb.map(v => `<option value="${v}"${v === k.kbDefault ? ' selected' : ''}>${kgText(v)} kg</option>`).join('')}</select></div>` : ''}
    <p class="tiny">${T('Verstellbare Kettlebell: jede Stufe einzeln eintragen.', 'Adjustable kettlebell: enter each setting separately.')}</p>
    <p class="tiny">${T('Kurzhanteln (Gewicht je Hantel)', 'Dumbbells (weight per dumbbell)')}</p><div class="chips">${dbChips}</div>${k.db.length ? `<div class="alert" id="dbhint">${DB_PAIR_HINT}</div>` : ''}
    <div class="kitadd"><input type="text" inputmode="decimal" autocomplete="off" id="dbnew" placeholder="${T('Gewicht in kg, z. B. 8', 'Weight in kg, e.g. 8')}" aria-label="${T('Kurzhantel-Gewicht hinzufügen', 'Add dumbbell weight')}"><button type="button" class="btn small" id="dbadd">${T('Hinzufügen', 'Add')}</button></div>
    ${k.db.length ? `<div class="field"><label for="dbdefault">${T('Standardgewicht für Kurzhantel-Übungen', 'Default weight for dumbbell exercises')}</label><select id="dbdefault">${k.db.map(v => `<option value="${v}"${v === k.dbDefault ? ' selected' : ''}>${kgText(v)} kg</option>`).join('')}</select></div>` : ''}
    <p class="tiny">${T('Verstellbare Kurzhanteln: jede Stufe einzeln eintragen.', 'Adjustable dumbbells: enter each setting separately.')}</p>
    <p class="tiny">${T('Widerstandsbänder (Zugkraft)', 'Resistance bands (pull force)')}</p><div class="chips">${bandChips}</div>
    <div class="kitadd"><input type="text" inputmode="numeric" autocomplete="off" id="bandnew" placeholder="${T('Stärke in kg, z. B. 40', 'Strength in kg, e.g. 40')}" aria-label="${T('Band hinzufügen', 'Add band')}"><button type="button" class="btn small" id="bandadd">${T('Hinzufügen', 'Add')}</button></div>
    <p class="tiny">${T('In den Übungen stehen die Bänder einzeln und je zwei kombiniert zur Auswahl.', 'In the exercises the bands are available singly and combined in pairs.')}</p>
    <p class="tiny">${T('Miniband (kurze Gummischlaufe für Beine und Hüfte)', 'Mini band (short rubber loop for legs and hips)')}</p><div class="chips"><button type="button" class="chip" id="minitoggle" aria-pressed="${k.mini === true}">${k.mini ? T('Vorhanden', 'Have one') : T('Nicht vorhanden', 'None')}</button></div>
    <p class="tiny">${T('Kraft bietet nur an, was hier eingetragen ist: ohne Kettlebell keine Kettlebell-Übungen und keine reinen Kettlebell-Pläne (AMRAP, Core, Finisher, Stand-Core), ohne Kurzhanteln keine Hantel-Übungen, ohne Bänder keine Band-Übungen, ohne Miniband kein Miniband-Plan.', 'Strength only offers what is entered here: without a kettlebell no kettlebell exercises and no kettlebell-only plans (AMRAP, Core, Finisher, Standing core), without dumbbells no dumbbell exercises, without bands no band exercises, without a mini band no mini band plan.')}</p>
    <p class="tiny" style="margin-top:14px"><b>${T('Urlaub', 'Holiday')}</b> – ${vacStatus()}</p>
    <div class="raceform" style="padding:0"><div class="field"><label for="vacfrom">${T('Von', 'From')}</label><input id="vacfrom" type="date" value="${k.vacation ? k.vacation.from : ''}"></div><div class="field"><label for="vacto">${T('Bis', 'Until')}</label><input id="vacto" type="date" value="${k.vacation ? k.vacation.to : ''}"></div>
      ${k.vacation ? `<div class="raceactions"><button type="button" class="btn small danger" id="vacclear">${T('Urlaub löschen', 'Delete holiday')}</button></div>` : ''}</div>
    <p class="tiny">${T('In dieser Zeit ist in allen Plänen nur Körpergewicht vorgewählt, AMRAP, Core und Finisher sind ausgeblendet. Nimmst du doch Bänder mit, schalte sie in Kraft dazu – das gilt nur für den Urlaub. Danach gelten wieder deine Geräte je Plan.', 'During this time all plans are preset to body weight only, AMRAP, Core and Finisher are hidden. If you do take bands, switch them on in Strength – that only applies to the holiday. Afterwards your equipment per plan applies again.')}</p>`;
}
const intNum = v => { const t = String(v ?? '').trim(); if (t === '') return null; return /^\d{2,3}$/.test(t) ? Number(t) : NaN; };
function vacStatus() {
  const v = profile.kit.vacation, d = localDay();
  return !v ? T('nur Körpergewicht für einen Zeitraum', 'body weight only for a period') : vacation() ? T(`läuft bis ${dateGerman(v.to)}`, `on until ${dateGerman(v.to)}`) : v.from > d ? T(`geplant ${dateGerman(v.from)} bis ${dateGerman(v.to)}`, `planned ${dateGerman(v.from)} to ${dateGerman(v.to)}`) : T(`vorbei (${dateGerman(v.to)})`, `over (${dateGerman(v.to)})`);
}
function profileChanged(what) {
  persistProfile(); renderProfile();
  if (what === 'kit') renderAll();
  renderRun();
}
function onProfileClick(e) {
  const t = e.target;
  const gh = t.closest('[data-wkgymhard]'); if (gh) { const d = Number(gh.dataset.wkgymhard), f = profile.week.gymHard; profile.week.gymHard = f.includes(d) ? f.filter(x => x !== d) : f.concat(d); persistProfile(); renderProfile(); renderRun(); toast(profile.week.gymHard.includes(d) ? T(`${WD_LONG[d]}: hartes Training – am Tag danach plant der Laufplan nur locker.`, `${WD_LONG[d]}: hard session – the running plan only plans easy the next day.`) : T(`${WD_LONG[d]}: nicht mehr als hart markiert.`, `${WD_LONG[d]}: no longer marked as hard.`)); return; }
  const sf = t.closest('[data-strengthfix]'); if (sf) { const d = Number(sf.dataset.strengthfix), f = profile.week.strengthFixed; profile.week.strengthFixed = f.includes(d) ? f.filter(x => x !== d) : f.concat(d); persistProfile(); renderProfile(); renderRun(); return; }
  const xd = t.closest('[data-xdel]'); if (xd) { profile.week.extras.splice(Number(xd.dataset.xdel), 1); persistProfile(); renderProfile(); renderRun(); return; }
  if (t.id === 'wkxadd') { const used = [profile.week.quality, profile.week.long, profile.week.group, ...profile.week.extras.map(e => e.d)], d = WEEK_ORDER.find(x => !used.includes(x)); profile.week.extras.push({ d: d ?? 6, type: 'easy', name: '' }); persistProfile(); renderProfile(); renderRun(); return; }
  if (t.closest('[data-wktrack]')) { profile.week.track = !profile.week.track; persistProfile(); renderProfile(); renderRun(); return; }
  if (t.closest('[data-wkpain]')) { profile.week.painCheck = !profile.week.painCheck; persistProfile(); renderProfile(); toast(profile.week.painCheck ? T('Schmerz-Check an: am Morgen nach einem Lauf fragt die Startseite nach.', 'Pain check on: the morning after a run the home screen asks.') : T('Schmerz-Check aus.', 'Pain check off.')); return; }
  const mt = t.closest('[data-modtoggle]');
  if (mt) { const k = mt.dataset.modtoggle, on = !mod(k); if (!on && ['kraft', 'laufen', 'mobility'].filter(mod).length === 1) { toast(T('Mindestens ein Bereich bleibt an.', 'At least one area stays on.')); return; } profile.modules[k] = on; profileChanged('week'); applyModules(); renderStart(); return; }
  const mdy = t.closest('[data-mobday]');
  if (mdy) { const d = Number(mdy.dataset.mobday), m = profile.week.mobility; profile.week.mobility = m.includes(d) ? m.filter(x => x !== d) : m.concat(d); profileChanged('week'); return; }
  const sdy = t.closest('[data-saunaday]');
  if (sdy) { const d = Number(sdy.dataset.saunaday), m = profile.week.sauna; profile.week.sauna = m.includes(d) ? m.filter(x => x !== d) : m.concat(d); profileChanged('week'); return; }
  const sd = t.closest('[data-strength]');
  if (sd) { const d = Number(sd.dataset.strength), s = profile.week.strength; profile.week.strength = s.includes(d) ? s.filter(x => x !== d) : s.concat(d); profileChanged('week'); return; }
  // Max. HF schätzen: Tanaka (2001, Metaanalyse) und Nes (2013, HUNT-Studie, trainierte Erwachsene) statt „220 − Alter“; das Alter wird nicht gespeichert
  if (t.id === 'hrestbtn') {
    const a = intNum($('hrage').value);
    if (!okNum(a, 15, 99)) { $('hrage').setAttribute('aria-invalid', 'true'); toast(T('Bitte das Alter eingeben (15–99).', 'Please enter your age (15–99).')); return; }
    $('hrage').removeAttribute('aria-invalid');
    const tan = Math.round(208 - 0.7 * a), nes = Math.round(211 - 0.64 * a), old = 220 - a;
    $('hrestout').innerHTML = `<div class="group" style="margin:8px 0"><div class="row"><span class="txt"><b>Tanaka · ${tan} bpm</b><small>208 − 0,7 × ${a}</small></span><button type="button" class="btn small" data-hrset="${tan}">${T('Übernehmen', 'Use')}</button></div>
      <div class="row"><span class="txt"><b>Nes (HUNT) · ${nes} bpm</b><small>211 − 0,64 × ${a}${T(' · aus einer Studie mit trainierten Erwachsenen', ' · from a study with trained adults')}</small></span><button type="button" class="btn small" data-hrset="${nes}">${T('Übernehmen', 'Use')}</button></div>
      <div class="row"><span class="txt"><small>${T(`Zum Vergleich „220 − Alter“: ${old} bpm – die ungenaueste Formel`, `For comparison “220 − age”: ${old} bpm – the least accurate formula`)}</small></span></div></div>`;
    return;
  }
  const hs = t.closest('[data-hrset]');
  // nur die max. HF setzen – eigene Zonen (z. B. von der Uhr) bleiben, bis „Zonen berechnen“ getippt wird
  if (hs) { const v = Number(hs.dataset.hrset); profile.hr.max = v; profileChanged('hr'); toast(T(`Max. HF ${v} übernommen – jetzt ${profile.hr.rest ? '' : 'Ruhe-HF eintragen und '}„Zonen berechnen“ tippen.`, `Max HR ${v} applied – now ${profile.hr.rest ? '' : 'enter your resting HR and '}tap “Calculate zones”.`)); return; }
  if (t.id === 'hrcalc') {
    const max = intNum($('hrmax').value), rest = intNum($('hrrest').value);
    if (!okNum(max, 100, 230) || !okNum(rest, 30, 120) || rest >= max) { toast(T('Bitte maximale HF (100–230) und Ruhe-HF (30–120) eingeben.', 'Please enter max HR (100–230) and resting HR (30–120).')); return; }
    profile.hr = { max, rest, z: hrZonesFrom(max, rest) }; profileChanged('hr'); toast(T('Zonen berechnet.', 'Zones calculated.')); return;
  }
  if (t.id === 'minitoggle') { profile.kit.mini = !profile.kit.mini; profileChanged('kit'); toast(profile.kit.mini ? T('Miniband eingetragen.', 'Mini band added.') : T('Miniband entfernt.', 'Mini band removed.')); return; }
  if (t.id === 'kbadd' || t.id === 'dbadd') { // Kettlebell bzw. Kurzhantel (Gewicht je Hantel)
    const g = t.id.slice(0, 2), v = kmNum($(g + 'new').value);
    if (v === null || Number.isNaN(v) || v < 0.5 || v > 60) { toast(T('Bitte ein Gewicht zwischen 0,5 und 60 kg eingeben.', 'Please enter a weight between 0.5 and 60 kg.')); return; }
    profile.kit[g] = profile.kit[g].concat(Math.round(v * 2) / 2); if (profile.kit[g].length === 1) profile.kit[g + 'Default'] = profile.kit[g][0]; profileChanged('kit'); return;
  }
  if (t.id === 'bandadd') {
    const v = kmNum($('bandnew').value);
    if (v === null || Number.isNaN(v) || v < 1 || v > 200) { toast(T('Bitte die Bandstärke in kg eingeben.', 'Please enter the band strength in kg.')); return; }
    if (profile.kit.bands.length >= 6 && !profile.kit.bands.includes(Math.round(v))) { toast(T('Höchstens 6 Bänder.', 'At most 6 bands.')); return; }
    profile.kit.bands = profile.kit.bands.concat(Math.round(v)); profileChanged('kit'); return;
  }
  if (t.id === 'vacclear') { profile.kit.vacation = null; profileChanged('kit'); toast(T('Urlaub gelöscht – wieder deine Geräte je Plan.', 'Holiday deleted – your equipment per plan again.')); return; }
  const kd = t.closest('[data-kbdel]'); if (kd) { profile.kit.kb = profile.kit.kb.filter(v => v !== Number(kd.dataset.kbdel)); profileChanged('kit'); return; }
  const dd = t.closest('[data-dbdel]'); if (dd) { profile.kit.db = profile.kit.db.filter(v => v !== Number(dd.dataset.dbdel)); profileChanged('kit'); return; }
  const bd = t.closest('[data-banddel]'); if (bd) { profile.kit.bands = profile.kit.bands.filter(v => v !== Number(bd.dataset.banddel)); profileChanged('kit'); return; }
  const ms = t.closest('[data-measure]'); if (ms && ms.dataset.measure) { measureView = ms.dataset.measure; renderMeasures(); return; }
  const md = t.closest('[data-measure-delete]');
  if (md) { const d = md.dataset.measureDelete, ow = weights.filter(x => x.date === d), oa = waist.filter(x => x.date === d); weights = weights.filter(x => x.date !== d); waist = waist.filter(x => x.date !== d); persistWeight(); persistWaist(); renderMeasures();
    toastUndo(T(`Messung vom ${dateGerman(d)} gelöscht.`, `Measurement of ${dateGerman(d)} deleted.`), () => { weights = weights.concat(ow); waist = waist.concat(oa).sort((a, b) => a.date.localeCompare(b.date)); persistWeight(); persistWaist(); renderMeasures(); }); return; }
}
function onProfileChange(e) {
  const t = e.target, wk = profile.week, val = t.value === '' ? null : Number(t.value);
  if (t.id === 'wkquality') wk.quality = val; else if (t.id === 'wklong') wk.long = val; else if (t.id === 'wkgroup') wk.group = val;
  else if (t.dataset.xday !== undefined) wk.extras[Number(t.dataset.xday)].d = val;
  else if (t.dataset.xtype !== undefined) wk.extras[Number(t.dataset.xtype)].type = t.value;
  else if (t.dataset.xname !== undefined) wk.extras[Number(t.dataset.xname)].name = t.value.trim().slice(0, 30);
  else if (t.id === 'wklevel') wk.runner = t.value === 'beginner' || t.value === 'runner' ? t.value : null;
  else if (t.dataset.wkplan !== undefined) { const d = t.dataset.wkplan; if (PLANS[t.value] || t.value === 'gym' || t.value === 'rot') wk.strengthPlan[d] = t.value; else delete wk.strengthPlan[d]; if (t.value !== 'gym') delete wk.gymNames[d]; }
  else if (t.dataset.wkmob !== undefined) { const d = t.dataset.wkmob; if (MOBILITY.routines.some(r => r.id === t.value)) wk.mobilityPlan[d] = t.value; else delete wk.mobilityPlan[d]; }
  else if (t.dataset.wkgym !== undefined) {
    const d = t.dataset.wkgym, n = t.value.trim().slice(0, 30), was = wk.gymNames[d] || ''; if (n) wk.gymNames[d] = n; else delete wk.gymNames[d];
    if (n && n !== was && HARD_GYM.test(n) && !wk.gymHard.includes(Number(d))) { wk.gymHard.push(Number(d)); toast(T(`${n} am ${WD_LONG[d]} als hart markiert – abwählbar über „hart“.`, `${n} on ${WD_LONG[d]} marked as hard – untick “hard” to change.`)); }
  }
  else if (t.id === 'kbdefault' || t.id === 'dbdefault') { profile.kit[t.id.slice(0, 2) + 'Default'] = Number(t.value); profileChanged('kit'); return; }
  else if (t.id === 'vacfrom' || t.id === 'vacto') {
    const f = $('vacfrom').value, u = $('vacto').value; if (!isDay(f) || !isDay(u)) return; // erst speichern, wenn beide Daten stehen
    if (f > u) { $('vacto').setAttribute('aria-invalid', 'true'); toast(T('„Bis“ liegt vor „Von“.', '“Until” is before “From”.')); return; }
    const old = profile.kit.vacation; profile.kit.vacation = { from: f, to: u, gear: old ? old.gear : { kb: false, db: false, band: false, bw: true } };
    profileChanged('kit'); toast(T(`🏖 Urlaub ${dateGerman(f)} bis ${dateGerman(u)}: nur Körpergewicht.`, `🏖 Holiday ${dateGerman(f)} to ${dateGerman(u)}: body weight only.`)); return;
  }
  else if (t.id === 'hrmax' || t.id === 'hrrest') {
    const v = intNum(t.value), ok = v === null || (t.id === 'hrmax' ? okNum(v, 100, 230) : okNum(v, 30, 120));
    t.setAttribute('aria-invalid', String(!ok)); if (!ok) return;
    profile.hr[t.id === 'hrmax' ? 'max' : 'rest'] = v; persistProfile(); return;
  } else if (t.dataset.zone) {
    const z = [1, 2, 3, 4, 5].map(n => intNum(document.querySelector(`[data-zone="${n}"]`).value));
    if (z.every(v => v === null)) { profile.hr.z = null; profileChanged('hr'); return; }
    if (!okZones(z)) { t.setAttribute('aria-invalid', 'true'); toast(T('Zonen bitte aufsteigend in bpm eintragen (30–230).', 'Please enter zones in ascending bpm (30–230).')); return; }
    profile.hr.z = z; profileChanged('hr'); return;
  } else return;
  profileChanged('week');
}

/* ---------- Laufumfang: einzelne Läufe, Wochensummen, langer Lauf und Zielbereich der Woche ---------- */
// Eingaben mit Komma oder Punkt; leer = nicht eingetragen (nicht 0)
const kmNum = v => { const t = String(v ?? '').trim().replace(',', '.'); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 && n <= 1000 ? Math.round(n * 10) / 10 : NaN; };
const kmText = n => NUM1.format(Number(n));
const distText = km => km < 1 ? `${Math.round(km * 1000)} m` : `${kmText(km)} km`;
const rd1 = x => Math.round(x * 10) / 10;
const okKm = v => v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1000);
const validRunWeek = e => isObj(e) && isDay(e.week) && okKm(e.km) && okKm(e.long);
const validRun = e => isObj(e) && typeof e.id === 'string' && isDay(e.date) && typeof e.km === 'number' && Number.isFinite(e.km) && e.km > 0 && e.km <= 300;
const runWeeksLoaded = loadList(KEYS.runweeks, validRunWeek), runLogLoaded = loadList(KEYS.runlog, validRun);
let runWeeks = runWeeksLoaded.ok, runLog = runLogLoaded.ok; const runWeeksKeep = runWeeksLoaded.keep, runLogKeep = runLogLoaded.keep;
function persistRunWeeks() { if (!store(KEYS.runweeks, runWeeks.concat(runWeeksKeep))) saveFail(); renderBackupBanner(); }
function persistRunLog() { if (!store(KEYS.runlog, runLog.concat(runLogKeep))) saveFail(); renderBackupBanner(); }
/* Rennen füllen Lücken im Umfang: ein Ergebnis (Bestzeiten, Wings for Life, Pace-Race-Level) zählt als Lauf an Tagen ohne eingetragenen Lauf.
   Nur ab dem ersten eingetragenen Lauf bzw. der ersten Wochensumme (davor wäre die Woche unvollständig) und nicht in Wochen, die über ihre
   Wochensumme zählen (die enthält das Rennen schon). Nichts wird gespeichert: ein später eingetragener Lauf am selben Tag ersetzt das Rennen. */
function raceRuns() {
  const today = localDay(), days = new Set(runLog.map(r => r.date)), runWk = new Set(runLog.map(r => weekStart(r.date)));
  const sumWk = new Set(runWeeks.filter(e => !runWk.has(e.week)).map(e => e.week)), first = [runLog[0] && runLog[0].date, runWeeks[0] && runWeeks[0].week].filter(Boolean).sort()[0];
  if (!first) return [];
  const by = new Map(), put = (date, km, name, id) => {
    if (!(km >= 0.5) || date < first || date > today || days.has(date) || sumWk.has(weekStart(date))) return;
    const o = by.get(date); if (!o || km > o.km) by.set(date, { id: 'race-' + id, date, km: rd1(km), race: true, name: name || '' });
  };
  results.forEach(r => put(r.date, r.km, r.name, r.id));
  races.forEach(r => { if (r.fmt === 'pace' && typeof r.level === 'number') put(r.date, r.level, r.name, r.id); });
  return [...by.values()];
}
let runsMemo = { key: null, list: null };
const allRuns = () => {
  const key = [storeRev, localDay(), runLog, runLog.length, results, results.length, races, races.length, runWeeks, runWeeks.length];
  if (runsMemo.key && runsMemo.key.every((v, i) => v === key[i])) return runsMemo.list;
  const list = runLog.concat(raceRuns()).sort((a, b) => a.date.localeCompare(b.date)); runsMemo = { key, list }; return list;
};
const ranOn = d => allRuns().some(r => r.date === d);
const weekRuns = w => { const e = addDays(w, 6); return allRuns().filter(r => r.date >= w && r.date <= e); };
const manualKm = (w, f = 'km') => { const e = runWeeks.find(x => x.week === w); return e && typeof e[f] === 'number' ? e[f] : null; };
// Wochenwert: aus den einzelnen Läufen, sonst die eingetragene Wochensumme (bleibt gespeichert, falls Läufe gelöscht werden)
const weekKm = (w, f = 'km') => { const rs = weekRuns(w); if (!rs.length) return manualKm(w, f); return f === 'km' ? rd1(rs.reduce((a, r) => a + r.km, 0)) : Math.max(...rs.map(r => r.km)); };
function setWeekKm(w, f, v) {
  let e = runWeeks.find(x => x.week === w);
  if (!e) { if (v === null) return; e = { week: w, km: null, long: null }; runWeeks.push(e); }
  e[f] = v;
  if (e.km === null && e.long === null) runWeeks = runWeeks.filter(x => x !== e);
  runWeeks.sort((a, b) => a.week.localeCompare(b.week)); persistRunWeeks();
}
// Optional zum Lauf: Zeit (s), Ø-Puls und Art der geplanten Einheit (für die Auswertung) – nur gültige Werte
const RUN_KIND_SET = ['easy', 'recovery', 'long', 'group', 'quality'];
/* Schmerz-Check (ab 1.15): je Lauf optional der höchste Schmerz nach dem Lauf (bis abends) und am nächsten Morgen, 0–10.
   Ampel angelehnt an das Schmerz-Monitoring-Modell der Sportphysiotherapie (Silbernagel et al. 2007, dort bis 5/10 bei Sehnen) –
   für Leiste und Knochen vorsichtiger: bis 3 und am Morgen weg = grün; 4–5, am Morgen noch da oder von Lauf zu Lauf steigend = gelb
   (Umfang halten); ab 6 oder am Morgen ab 4 = rot (kein Tempo, abklären). Gilt 7 Tage ab dem letzten Lauf mit Angabe. */
const painOk = v => Number.isInteger(v) && v >= 0 && v <= 10;
function painStatus(today = localDay()) {
  const rs = runLog.filter(r => r.date <= today && r.date >= addDays(today, -21) && (painOk(r.pain) || painOk(r.painAm)));
  const recent = rs.filter(r => r.date >= addDays(today, -7)); if (!recent.length) return null;
  const last = recent.at(-1), p = rs.filter(r => painOk(r.pain)).slice(-3).map(r => r.pain);
  const rising = p.length === 3 && p[0] < p[1] && p[1] < p[2] && p[2] >= 2;
  const red = recent.some(r => r.pain >= 6 || r.painAm >= 4);
  return { level: red ? 'red' : last.pain >= 4 || last.painAm >= 1 || rising ? 'yellow' : 'green', last, rising };
}
/* Krank (ab 1.16) nach der „Hals-Regel“ der Sportmedizin: nur oberhalb des Halses (Schnupfen, Halskratzen) → locker und kurz geht, kein
   Tempo; Fieber, Gliederschmerzen, Husten oder Magen-Darm → kein Training (mit Fieber belastet Sport das Herz, Gefahr einer
   Herzmuskelentzündung). Danach locker wieder einsteigen: nach „Fieber/Körper“ so viele lockere Tage, wie du krank warst (2–7), nach „Hals“
   halb so viele (1–3). In dieser Zeit kein Tempo, Longrun etwa zwei Drittel, Kraft leicht, und der Plan steigert nicht.
   Verletzt (auch ab 1.16): Bein/Fuß/Hüfte → kein Laufen (Ersatz ohne Laufen), Kraft ohne Beine; Wiedereinstieg so viele Tage wie verletzt (3–14),
   mit Schmerz-Check. Schulter/Arm/Rücken → Laufen bleibt, Kraft ohne die Stelle (Miniband), danach halb so viele Tage leichte Kraft (1–7). */
const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const LIGHT_PLANS = ['office', 'standcore', 'sitcore', 'mini'];
function sickState(d = localDay()) {
  const sk = profile.week.sick; if (!sk || d < sk.from) return null;
  if (!sk.to || d <= sk.to) return { phase: 'sick', level: sk.level, day: dayDiff(sk.from, d) + 1 };
  const n = dayDiff(sk.from, sk.to) + 1, h = Math.ceil(n / 2), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), day = dayDiff(sk.to, d);
  const of = { body: cl(n, 2, 7), neck: cl(h, 1, 3), leg: cl(n, 3, 14), upper: cl(h, 1, 7) }[sk.level];
  return day <= of ? { phase: 'return', level: sk.level, day, of } : null;
}
function sickText(st) {
  if (!st) return '';
  if (st.phase === 'return' && st.level === 'leg') return T(`Wieder laufen, Tag ${st.day} von ${st.of}: erst locker und kurz – kein Tempo, Longrun etwa zwei Drittel. Beim Laufen höchstens 3/10 Schmerz und am nächsten Morgen weg, sonst einen Schritt zurück. Der Schmerz-Check fragt so lange nach.`, `Running again, day ${st.day} of ${st.of}: easy and short at first – no speed, long run about two thirds. At most 3/10 pain while running and gone the next morning, otherwise take a step back. The pain check asks meanwhile.`);
  if (st.phase === 'return' && st.level === 'upper') return T(`Wieder einsteigen, Tag ${st.day} von ${st.of}: Kraft erst leicht, die Stelle langsam wieder belasten – höchstens leichter Schmerz (3/10), am nächsten Tag weg.`, `Easing back in, day ${st.day} of ${st.of}: light strength first, load the injured spot again gradually – at most mild pain (3/10), gone the next day.`);
  if (st.level === 'leg') return T('Verletzt am Bein: Laufen und Beintraining pausieren. Ausdauer ohne Laufen, wenn schmerzfrei: Rad, Crosstrainer, Schwimmen oder Aquajogging. Kraft nur ohne Beine, Sauna erst, wenn nichts mehr geschwollen ist. Wieder laufen, wenn 30 Min. zügiges Gehen, 20 × einbeiniges Wadenheben und 10 einbeinige Kniebeugen schmerzfrei gehen. Ärztlich abklären bei starker Schwellung, Schmerz in Ruhe oder nachts, Druckschmerz an einer Stelle des Knochens oder wenn es nach einer Woche nicht besser wird.', 'Injured leg: pause running and leg training. Cardio without running if pain-free: bike, cross trainer, swimming or aqua jogging. Strength only without legs, sauna only once nothing is swollen any more. Run again when 30 min of brisk walking, 20 single-leg calf raises and 10 single-leg squats are pain-free. See a doctor with marked swelling, pain at rest or at night, pain when pressing one spot on the bone or if it is not better after a week.');
  if (st.level === 'upper') return T('Verletzt an Schulter, Arm oder Rücken: Laufen geht, solange es die Stelle nicht stört. Kraft nur ohne die verletzte Stelle, z. B. Miniband für die Beine. Ärztlich abklären bei starker Schwellung, Taubheit, Kraftverlust oder wenn es nach einer Woche nicht besser wird.', 'Injured shoulder, arm or back: running is fine as long as it does not bother the injured spot. Strength only without the injured spot, e.g. mini band for the legs. See a doctor with marked swelling, numbness, loss of strength or if it is not better after a week.');
  if (st.phase === 'return') return T(`Wieder einsteigen, Tag ${st.day} von ${st.of}: noch locker – kein Tempo, Longrun etwa zwei Drittel, Kraft leicht. Kommen Symptome zurück, wieder krank melden.`, `Easing back in, day ${st.day} of ${st.of}: still easy – no speed, long run about two thirds, light strength. If symptoms come back, report sick again.`);
  if (st.level === 'neck') return T('Erkältet, nur oberhalb des Halses: locker und kurz geht, kein Tempo, keine Intervalle, keine Sauna. Kommen Fieber, Gliederschmerzen oder Husten dazu: Pause.', 'A cold, only above the neck: easy and short is fine, no speed, no intervals, no sauna. If fever, aching limbs or a cough come on top: rest.');
  return T('Krank: kein Training, auch keine Sauna. Mit Fieber belastet Sport das Herz (Gefahr einer Herzmuskelentzündung). Viel trinken und schlafen, ein kurzer Spaziergang ist okay. Bei hohem Fieber, Atemnot oder Brustschmerzen ärztlich abklären.', 'Sick: no training, no sauna either. With a fever exercise strains the heart (risk of myocarditis). Drink and sleep a lot, a short walk is fine. With high fever, shortness of breath or chest pain see a doctor.');
}
const painHold = () => { const st = painStatus(); return !!st && st.level !== 'green'; };
function painText(st) {
  if (!st) return '';
  if (st.level === 'red') return T('Schmerz-Check rot: kein Tempo und nicht steigern – nur locker oder Pause, bis es nach dem Lauf höchstens 3/10 ist und am Morgen weg. Bleibt es so, ärztlich abklären. Sofort pausieren bei Schmerz beim Gehen, in Ruhe oder nachts, bei Hinken oder wenn Hüpfen auf einem Bein wehtut.', 'Pain check red: no speed and no increase – only easy or rest until it is at most 3/10 after the run and gone in the morning. If it stays like this, get it checked by a doctor. Stop right away if it hurts when walking, at rest or at night, if you limp or if hopping on one leg hurts.');
  if (st.level === 'yellow') return T(`Schmerz-Check gelb${st.rising ? ' (steigt von Lauf zu Lauf)' : ''}: Umfang diese und nächste Woche halten, nicht steigern. Grün wird es, wenn es nach dem Lauf höchstens 3/10 ist und am nächsten Morgen weg.`, `Pain check yellow${st.rising ? ' (rising from run to run)' : ''}: hold the volume this week and next, no increase. It turns green when it is at most 3/10 after the run and gone the next morning.`);
  return T('Schmerz-Check grün: weiter wie geplant.', 'Pain check green: carry on as planned.');
}
const painSel = (id, v) => `<select id="${id}"><option value="">–</option>${Array.from({ length: 11 }, (_, i) => `<option value="${i}"${v === i ? ' selected' : ''}>${i}</option>`).join('')}</select>`;
const PAIN_SCALE = () => T('0 = nichts, 3 = spürbar, aber kein Problem, 6 = stark, 10 = unerträglich.', '0 = nothing, 3 = noticeable but no problem, 6 = strong, 10 = unbearable.');
/* Intervalle einer Qualitätseinheit (ab 1.6): je Wiederholung Strecke (km), Zeit (s) und Max-Puls – jeweils optional, nur gültige Werte.
   Der ganze Lauf (km, Zeit, Ø-Puls) steht wie bisher am Lauf selbst – inklusive Ein- und Auslaufen. */
const cleanReps = a => Array.isArray(a) ? a.slice(0, 40).map(x => isObj(x) ? Object.assign({}, typeof x.km === 'number' && x.km >= 0.05 && x.km <= 20 ? { km: Math.round(x.km * 1000) / 1000 } : {},
  Number.isInteger(x.sec) && x.sec >= 5 && x.sec <= 7200 ? { sec: x.sec } : {}, Number.isInteger(x.max) && x.max >= 60 && x.max <= 230 ? { max: x.max } : {}) : {}).filter(x => Object.keys(x).length) : [];
const runExtra = e => { const reps = cleanReps(e.reps); return Object.assign({}, Number.isInteger(e.sec) && e.sec >= 60 && e.sec <= 86400 ? { sec: e.sec } : {}, Number.isInteger(e.hr) && e.hr >= 40 && e.hr <= 230 ? { hr: e.hr } : {}, RUN_KIND_SET.includes(e.kind) ? { kind: e.kind } : {}, reps.length ? { reps } : {}, painOk(e.pain) ? { pain: e.pain } : {}, painOk(e.painAm) ? { painAm: e.painAm } : {}); };
function addRun(date, km, extra = {}) { const r = Object.assign({ id: uid(), date, km }, runExtra(extra)); runLog.push(r); runLog.sort((a, b) => a.date.localeCompare(b.date)); persistRunLog(); return r; }
function deleteRun(id) { runLog = runLog.filter(r => r.id !== id); persistRunLog(); }
// Längster Lauf der 30 Tage bis „day“ (before: nur die Tage davor – zum Prüfen eines Laufs).
// Einzelne Läufe zählen taggenau; Wochen ohne Einzelläufe über ihren „längsten Lauf“, wenn die ganze Woche im Zeitraum liegt.
function longestIn(day, before = false, skip = null) {
  const from = addDays(day, -30), cand = allRuns().filter(r => r.id !== (skip && skip.id) && r.date >= from && (before ? r.date < day : r.date <= day)).map(r => ({ km: r.km, date: r.date }));
  for (let w = weekStart(day); w >= from; w = addDays(w, -7)) {
    if (before && addDays(w, 6) >= day) continue;
    const v = weekRuns(w).length ? null : manualKm(w, 'long');
    if (v !== null) cand.push({ km: v, week: w });
  }
  if (!cand.length) return null;
  const best = cand.reduce((a, b) => b.km > a.km ? b : a);
  return Object.assign({ max: rd1(best.km * (1 + LOAD.longPlus)) }, best);
}
// Sprung: wie viel % ein Lauf über dem längsten der 30 Tage davor lag (nur über 10 %)
const runSpike = r => { const ref = longestIn(r.date, true, r); if (!ref || !ref.km) return null; const p = r.km / ref.km - 1; return p > LOAD.longPlus + 1e-9 ? Math.round(p * 100) : null; };
// Für die Woche w: Schnitt der 4 Wochen davor und Zielbereich
function loadFor(w) {
  const prev = [1, 2, 3, 4].map(i => weekKm(addDays(w, -7 * i))).filter(v => v !== null);
  const avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : null;
  return { n: prev.length, avg: avg === null ? null : rd1(avg), cur: weekKm(w),
    keep: avg ? rd1(avg * LOAD.keep) : null, build: avg ? rd1(avg * LOAD.build) : null, cap: avg ? rd1(avg * LOAD.cap) : null };
}
function loadStatus(L) {
  if (L.n === 0) return T('Trag zuerst deine km der letzten Wochen ein. Nach einer längeren Pause: klein anfangen und 3–4 Wochen auf gleichem Niveau laufen, bevor du steigerst.', 'First enter your km of the last weeks. After a longer break: start small and run 3–4 weeks at the same level before increasing.');
  if (!L.avg) return T('Die letzten Wochen stehen auf 0 km. Nach einer Pause klein anfangen und 3–4 Wochen auf gleichem Niveau laufen, bevor du steigerst.', 'The last weeks show 0 km. After a break start small and run 3–4 weeks at the same level before increasing.');
  const cur = L.cur || 0;
  if (cur < L.keep) return T(`Bisher ${kmText(cur)} km. Noch ${kmText(L.keep - cur)} km bis zum Erhalt (${kmText(L.keep)}–${kmText(L.build)} km), Aufbau bis ${kmText(L.cap)} km.`, `${kmText(cur)} km so far. ${kmText(L.keep - cur)} km more to maintain (${kmText(L.keep)}–${kmText(L.build)} km), build up to ${kmText(L.cap)} km.`);
  if (cur < L.build) return T(`Im Erhalt. Für Aufbau ${kmText(L.build)}–${kmText(L.cap)} km – noch bis zu ${kmText(L.cap - cur)} km diese Woche.`, `Maintaining. To build ${kmText(L.build)}–${kmText(L.cap)} km – up to ${kmText(L.cap - cur)} km more this week.`);
  if (cur <= L.cap) return T(`Im Aufbau. Obergrenze ${kmText(L.cap)} km – noch ${kmText(L.cap - cur)} km diese Woche.`, `Building. Upper limit ${kmText(L.cap)} km – ${kmText(L.cap - cur)} km more this week.`);
  return T(`Über der Obergrenze von ${kmText(L.cap)} km (${kmText(cur / L.avg)} × Schnitt). Den Rest der Woche locker oder Pause.`, `Above the upper limit of ${kmText(L.cap)} km (${kmText(cur / L.avg)} × average). Easy or rest for the rest of the week.`);
}
// Zielbereich als Balken: unter Erhalt · Erhalt · Aufbau · zu viel, mit Markierung „bisher“
function loadBar(L) {
  if (!L.avg) return '';
  const cur = L.cur || 0, W = 360, l = 8, rgt = 8, max = Math.max(L.cap * 1.25, Math.min(cur * 1.08, L.cap * 1.6)), x = v => l + Math.min(v, max) / max * (W - l - rgt), y0 = 34, h = 20;
  const zone = (a, b, cls) => `<rect class="${cls}" x="${x(a)}" y="${y0}" width="${Math.max(0, x(b) - x(a))}" height="${h}"/>`;
  const tick = v => `<line class="axis" x1="${x(v)}" y1="${y0 + h}" x2="${x(v)}" y2="${y0 + h + 5}"/><text class="lbl" x="${x(v)}" y="${y0 + h + 18}" text-anchor="middle" font-size="12">${kmText(v)}</text>`;
  const mid = (a, b, t) => `<text class="lbl" x="${(x(a) + x(b)) / 2}" y="${y0 - 6}" text-anchor="middle" font-size="12" font-weight="600">${t}</text>`;
  const mx = x(cur), anchor = mx < 50 ? 'start' : mx > W - 50 ? 'end' : 'middle';
  return `<svg class="chart" viewBox="0 0 ${W} 96" role="img" aria-label="${T(`Zielbereich diese Woche: Erhalt ${kmText(L.keep)} bis ${kmText(L.build)} km, Aufbau bis ${kmText(L.cap)} km, bisher ${kmText(cur)} km`, `Target range this week: maintain ${kmText(L.keep)} to ${kmText(L.build)} km, build up to ${kmText(L.cap)} km, so far ${kmText(cur)} km`)}">
    <clipPath id="loadclip"><rect x="${l}" y="${y0}" width="${W - l - rgt}" height="${h}" rx="7"/></clipPath>
    <g clip-path="url(#loadclip)">${zone(0, L.keep, 'zlow')}${zone(L.keep, L.build, 'zkeep')}${zone(L.build, L.cap, 'zbuild')}${zone(L.cap, max, 'zover')}</g>
    ${mid(L.keep, L.build, T('Erhalt', 'Maintain'))}${mid(L.build, L.cap, T('Aufbau', 'Build'))}${tick(L.keep)}${tick(L.build)}${tick(L.cap)}
    <line class="zmark" x1="${mx}" y1="${y0 - 4}" x2="${mx}" y2="${y0 + h + 4}" stroke-width="3" stroke-linecap="round"/>
    <text class="val" x="${mx}" y="${y0 + h + 36}" text-anchor="${anchor}" font-size="13" font-weight="600">${T('bisher', 'so far')} ${kmText(cur)} km</text></svg>`;
}
// Verlauf: Wochen-km der letzten 8 Wochen, dahinter der Zielbereich jeder Woche (sofern 4 Wochen davor eingetragen sind)
function loadChart() {
  const cur = weekStart(localDay()), weeks = Array.from({ length: 8 }, (_, i) => addDays(cur, (i - 7) * 7)), info = weeks.map(w => ({ w, km: weekKm(w), L: loadFor(w) }));
  if (!info.some(d => d.km !== null)) return `<div class="empty">${T('Sobald Wochen eingetragen sind, erscheint hier der Verlauf.', 'The history appears here once weeks are entered.')}</div>`;
  const W = 360, base = 118, l = 4, step = (W - l * 2) / 8, bw = Math.min(26, step * 0.5), top = 22;
  const max = Math.max(1, ...info.map(d => Math.max(d.km || 0, d.L.n === 4 && d.L.avg ? d.L.cap : 0))), y = v => base - v / max * (base - top);
  const bars = info.map((d, i) => {
    const cx = l + step * i + step / 2, band = d.L.n === 4 && d.L.avg ? `<rect class="zkeep" x="${cx - step * 0.43}" y="${y(d.L.build)}" width="${step * 0.86}" height="${y(d.L.keep) - y(d.L.build)}" rx="3"/><rect class="zbuild band" x="${cx - step * 0.43}" y="${y(d.L.cap)}" width="${step * 0.86}" height="${y(d.L.build) - y(d.L.cap)}" rx="3"/>` : '';
    const hh = d.km ? Math.max(3, base - y(d.km)) : 0, over = d.L.n === 4 && d.L.avg && d.km > d.L.cap;
    return `${band}${hh ? `<rect class="bar${over ? ' over' : ''}" x="${cx - bw / 2}" y="${base - hh}" width="${bw}" height="${hh}" rx="5" opacity="${d.w === cur ? 0.6 : 1}"><title>${T('KW', 'Wk')} ${isoWeek(d.w)}: ${kmText(d.km)} km</title></rect>` : ''}<text class="val" x="${cx}" y="${base - hh - 5}" text-anchor="middle" font-size="11.5">${d.km === null ? '' : kmText(d.km)}</text><text class="lbl" x="${cx}" y="134" text-anchor="middle" font-size="10.5"${d.w === cur ? ' font-weight="700"' : ''}>KW${isoWeek(d.w)}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} 140" role="img" aria-label="${T('Wochen-km der letzten 8 Wochen: ', 'Weekly km of the last 8 weeks: ')}${info.map(d => d.km === null ? T('keine Angabe', 'no entry') : kmText(d.km)).join(', ')}"><line class="axis" x1="${l}" y1="${base}" x2="${W - l}" y2="${base}"/>${bars}</svg>
    <p class="tiny">${T('Balken: km je Woche, die laufende Woche heller. Fläche: Zielbereich der Woche (hell Erhalt, kräftig Aufbau). Orange: über der Obergrenze.', 'Bars: km per week, the current week lighter. Area: target range of the week (light maintain, strong build). Orange: above the upper limit.')}</p>`;
}
const dayLabel = d => `${WEEKDAY[new Date(d + 'T12:00:00').getDay()]} ${dateShort(d)}`;
let runEdit = null, runAll = false; // Lauf bearbeiten (Antippen in „Letzte Läufe“), alle Läufe der 30 Tage zeigen
// Intervall-Raster im Formular „Lauf eintragen“: bei Art „Intervall/Tempo“ oder „nach Plan“ an einem Qualitätstag, vorbelegt aus dem Plan
const qualityOn = d => plannedRunsOn(d).find(p => runKindOf(p) === 'quality') || null;
const formQuality = (d, k) => k === 'quality' || (k === '' && !!qualityOn(d) && runKindOf(plannedRunsOn(d)[0]) === 'quality');
const repPlanOn = d => (q => q ? repPlan(q.detail) : null)(qualityOn(d));
/* Fortschritt unter Läufe: VO2max (z. B. Cardio-Fitness der Uhr) und Intervalle je Aufbau – Ø-Tempo und Ø Max-Puls über die Zeit */
const vo2Text = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', EN ? '.' : ',');
function repGroups() {
  const g = new Map();
  for (const r of runLog) if (r.reps && r.reps.length) { const st = repStats(r); if (!st.pace && !st.max) continue; const k = st.k.key; if (!g.has(k)) g.set(k, { label: st.k.label, list: [] }); g.get(k).list.push(Object.assign({ date: r.date, id: r.id }, st)); }
  return [...g.values()].sort((a, b) => b.list.at(-1).date.localeCompare(a.list.at(-1).date));
}
function progressSummary() {
  const v = vo2s.at(-1), g = repGroups()[0], p = g && g.list.filter(x => x.pace).at(-1);
  return [v ? `VO2max ${vo2Text(v.v)}` : '', p ? `${g.label} Ø ${hms(p.pace)} /km` : ''].filter(Boolean).join(' · ') || T('VO2max und Intervalle im Verlauf', 'VO2max and intervals over time');
}
function progressHtml() {
  const today = localDay(), V = vo2s, f = V[0], l = V.at(-1), d = f && l && V.length > 1 ? Math.round((l.v - f.v) * 10) / 10 : null;
  const vo2 = `<div class="progblock"><p class="progtitle"><b>VO2max</b>${l ? ` <span class="prognum">${vo2Text(l.v)}</span><small>${d !== null ? `${d > 0 ? '+' : d < 0 ? '−' : '±'}${vo2Text(Math.abs(d))} ${T(`seit ${dateGerman(f.date)}`, `since ${dateGerman(f.date)}`)}` : dateGerman(l.date)}</small>` : ''}</p>
    ${V.length > 1 ? measureChart(V.slice(-60), e => e.v, vo2Text, 'VO2max', 'ml/kg/min') : ''}
    <div class="vo2add"><input type="date" id="vo2date" value="${today}" max="${today}" aria-label="${T('Datum', 'Date')}"><input type="text" inputmode="decimal" autocomplete="off" id="vo2val" placeholder="${T('z. B. 38,5', 'e.g. 38.5')}" aria-label="VO2max"><button type="button" class="btn small primary" id="vo2save">${T('Eintragen', 'Add')}</button></div>
    ${V.length ? `<p class="tiny">${V.slice(-3).reverse().map(e => `${dateShort(e.date)} ${vo2Text(e.v)} <button type="button" class="linkbtn" data-vo2del="${e.date}" aria-label="${T(`VO2max vom ${dateGerman(e.date)} löschen`, `Delete VO2max of ${dateGerman(e.date)}`)}">✕</button>`).join(' · ')}</p>` : `<p class="tiny">${T('Den Wert zeigt die Uhr als Cardio-Fitness bzw. VO2max. Einmal pro Woche reicht – entscheidend ist der Verlauf, nicht der einzelne Wert.', 'Your watch shows it as cardio fitness or VO2max. Once a week is enough – what matters is the trend, not a single value.')} <button type="button" class="linkbtn" data-watchhelp data-os-only="ios">${T('Wo? Mehr → Apple Watch', 'Where? More → Apple Watch')}</button></p>`}</div>`;
  const G = repGroups().slice(0, 3);
  const reps = G.length ? G.map(g => { const P = g.list.filter(x => x.pace), H = g.list.filter(x => x.max), a = P[0], b = P.at(-1), ha = H[0], hb = H.at(-1);
    const dp = a && b && P.length > 1 ? Math.round(b.pace - a.pace) : null;
    return `<div class="progblock"><p class="progtitle"><b>${esc(g.label)}</b><small>${T(`${g.list.length}× seit ${dateGerman(g.list[0].date)}`, `${g.list.length}× since ${dateGerman(g.list[0].date)}`)}</small></p>
      <p class="progline">${b ? `Ø ${P.length > 1 ? `${hms(a.pace)} → ` : ''}<b>${hms(b.pace)} /km</b>${dp ? ` <span class="${dp < 0 ? 'chkok' : 'chkwarn'}">(${dp < 0 ? '−' : '+'}${Math.abs(dp)} s)</span>` : ''}` : ''}${hb ? `${b ? ' · ' : ''}${T('Max-Puls', 'Max HR')} Ø ${H.length > 1 ? `${ha.max} → ` : ''}<b>${hb.max}</b>` : ''}</p>
      ${P.length > 1 ? measureChart(P.slice(-12), e => -e.pace, v => hms(-v), T(`Ø-Tempo ${g.label}`, `Avg pace ${g.label}`), '/km') : ''}</div>`; }).join('')
    : `<div class="progblock"><p class="progtitle"><b>${T('Intervalle', 'Intervals')}</b></p><p class="tiny">${T('Trag bei Intervall- und Tempoläufen die einzelnen Intervalle ein (Strecke, Zeit, Max-Puls). Gleich aufgebaute Einheiten werden hier verglichen – so siehst du, ob du schneller wirst.', 'Enter the individual intervals for interval and tempo runs (distance, time, max HR). Sessions with the same structure are compared here – so you can see whether you get faster.')}</p></div>`;
  return vo2 + reps;
}
function renderUmfang() {
  const today = localDay(), cur = weekStart(today), e = runLog.find(r => r.id === runEdit) || null;
  return `<div class="header">${e ? T('Lauf bearbeiten', 'Edit run') : T('Lauf eintragen', 'Add a run')}</div><div class="group"><div class="runadd"><input type="date" id="rundate" value="${e ? e.date : today}" max="${today}" aria-label="${T('Datum des Laufs', 'Date of the run')}"><input type="text" inputmode="decimal" autocomplete="off" id="runkm" placeholder="km" value="${e ? esc(kmText(e.km)) : ''}" aria-label="${T('Kilometer des Laufs', 'Kilometres of the run')}"><button type="button" class="btn small primary" id="runaddbtn">${e ? T('Speichern', 'Save') : T('Hinzufügen', 'Add')}</button></div>
      <div class="runadd2"><span class="ra-time"><label>${T('Zeit (optional)', 'Time (optional)')}</label>${timeFields('runtime', e && e.sec ? e.sec : null, T('Zeit', 'Time'))}</span><span><label for="runhr">${T('Ø Puls', 'Avg HR')}</label><input type="text" inputmode="numeric" maxlength="3" autocomplete="off" id="runhr" placeholder="${T('optional', 'optional')}" value="${e && e.hr ? e.hr : ''}"></span>
      <span><label for="runkind">${T('Art', 'Type')}</label><select id="runkind">${[['', T('nach Plan', 'from plan')], ['easy', T('Locker', 'Easy')], ['recovery', T('Regeneration', 'Recovery')], ['long', T('Longrun', 'Long run')], ['group', T('Laufgruppe', 'Running group')], ['quality', T('Intervall/Tempo', 'Intervals/tempo')]].map(([v, l]) => `<option value="${v}"${e && e.kind === v ? ' selected' : ''}>${l}</option>`).join('')}</select></span></div>
      ${painOn() || (e && (painOk(e.pain) || painOk(e.painAm))) ? `<div class="runadd2"><span><label for="runpain">${T('Schmerz nach dem Lauf', 'Pain after the run')}</label>${painSel('runpain', e && e.pain)}</span><span><label for="runpainam">${T('am nächsten Morgen', 'next morning')}</label>${painSel('runpainam', e && e.painAm)}</span></div><p class="tiny">${esc(PAIN_SCALE())}</p>` : ''}
      ${repsHtml('runreps', e && e.reps, repPlanOn(e ? e.date : today), formQuality(e ? e.date : today, e ? e.kind || '' : ''))}
      ${e ? `<div class="raceactions runeditact"><button type="button" class="btn small danger" data-rundel="${esc(e.id)}">${T('Löschen', 'Delete')}</button><button type="button" class="btn small" id="runcancel">${T('Abbrechen', 'Cancel')}</button></div>` : ''}<div id="runfb"></div></div>
    <div class="header">${T('Letzte Läufe', 'Recent runs')}</div><div class="group" id="runlist"></div>
    <div class="group sectgroup">${sectHtml('laufen', 'sect-progress', '📈', '#30d158', T('Fortschritt', 'Progress'), progressSummary(), progressHtml())}</div>
    <div class="header">${T('Diese Woche · KW ', 'This week · wk ')}${isoWeek(cur)}</div><div class="group"><div class="panel" style="border:0;padding-top:12px" id="loadresult"></div></div>
    <div class="header">${T('Nächster langer Lauf', 'Next long run')}</div><div class="group"><div class="panel" style="border:0;padding-top:12px" id="longresult"></div></div>

    <div class="group sectgroup">${sectHtml('umfang', 'sect-csv', '⇅', 'var(--accent)', T('Läufe aus CSV', 'Runs from CSV'), T('Import aus Uhr oder Tabelle, Vorlage zum Ausfüllen', 'import from a watch or spreadsheet, template to fill in'), `
      <button type="button" class="row" id="runcsvbtn"><span class="icon" style="background:var(--accent)">⇧</span><span class="txt"><b>${T('Läufe aus CSV importieren', 'Import runs from CSV')}</b><small>${T('Spalten Datum und km, z. B. aus Strava oder deiner Uhr', 'Columns date and km, e.g. from Strava or your watch')}</small></span><span class="chev"></span></button>
      <button type="button" class="row" id="runcsvtpl"><span class="icon" style="background:var(--blue)">⇩</span><span class="txt"><b>${T('CSV-Vorlage herunterladen', 'Download CSV template')}</b><small>${T('Zum Ausfüllen in Numbers, Excel oder Google Tabellen', 'To fill in with Numbers, Excel or Google Sheets')}</small></span><span class="chev"></span></button>
      <input type="file" accept=".csv,text/csv,text/plain" id="runcsvfile" class="hide">
    <div id="runcsvresult"></div>
    <p class="footer">${T('Eine Zeile pro Lauf. Datum als 26.10.2026 oder 2026-10-26, km mit Komma oder Punkt. Läufe mit gleichem Datum und gleichen km werden übersprungen.', 'One line per run. Date as 26.10.2026 or 2026-10-26, km with comma or point. Runs with the same date and km are skipped.')}</p>
    <p class="footer">${T('Mit Datum rechnet die App die 30 Tage exakt und markiert Läufe, die mehr als 10 % über dem längsten der 30 Tage davor lagen. Wochen mit eingetragenen Läufen werden automatisch zusammengezählt.', 'With dates the app calculates the 30 days exactly and marks runs that were more than 10 % above the longest of the 30 days before. Weeks with entered runs are added up automatically.')}</p>`)}</div>
    <div class="group sectgroup">${sectHtml('umfang', 'sect-weeks', '∑', '#5e5ce6', T('Wochensummen', 'Weekly totals'), T('für Wochen ohne einzelne Läufe', 'for weeks without single runs'), `<div style="padding:0 16px" id="kmweeks"></div><p class="footer">${T('Für Wochen ohne einzelne Läufe: km von Montag bis Sonntag und den längsten Lauf, z. B. aus deiner Uhr. Pausenwoche: 0. Alles bleibt nur auf diesem Gerät und ist im Backup enthalten.', 'For weeks without single runs: km from Monday to Sunday and the longest run, e.g. from your watch. Rest week: 0. Everything stays on this device only and is included in the backup.')}</p>`)}</div>
    <div class="header">${T('Verlauf · 8 Wochen', 'History · 8 weeks')}</div><div class="group"><div class="panel" style="border:0;padding-top:4px" id="loadchart"></div></div>
    <p class="footer">${esc(tr(LOAD_NOTE))}</p>`;
}
// Wochenzeilen nur nach Hinzufügen/Löschen neu zeichnen – beim Tippen bleibt der Fokus im Feld
function renderWeekRows() {
  const box = $('kmweeks'); if (!box) return;
  const cur = weekStart(localDay());
  const inp = (w, f, label, n) => { const v = weekKm(w, f); return `<label class="kmin"><span>${label}</span><input type="text" inputmode="decimal" autocomplete="off" data-wk="${w}" data-f="${f}" value="${v === null ? '' : esc(kmText(v))}" placeholder="${f === 'km' && w !== cur ? T('fehlt', 'missing') : '–'}" ${n ? 'disabled' : ''} aria-label="${label} ${T('KW', 'wk')} ${isoWeek(w)}"></label>`; };
  box.innerHTML = [0, 1, 2, 3, 4].map(i => addDays(cur, -7 * i)).map((w, i) => { const n = weekRuns(w).length; return `<div class="kmrow"><div class="sname"><b>${T('KW ', 'Wk ')}${isoWeek(w)}${i === 0 ? T(' · diese Woche', ' · this week') : ''}</b><small>${dateShort(w)}–${dateShort(addDays(w, 6))}${n ? T(` · aus ${n} ${n === 1 ? 'Lauf' : 'Läufen'}`, ` · from ${n} ${n === 1 ? 'run' : 'runs'}`) : ''}</small></div>${inp(w, 'km', T('km gesamt', 'km total'), n)}${inp(w, 'long', T('längster Lauf', 'longest run'), n)}</div>`; }).join('');
}
function renderLoad() {
  const box = $('loadresult'); if (!box) return;
  const today = localDay(), L = loadFor(weekStart(today)), R = longestIn(today);
  $('longresult').innerHTML = R ? `<div class="longnext"><b>${T(`höchstens ${kmText(R.max)} km`, `at most ${kmText(R.max)} km`)}</b><span>${T(`Längster Lauf der letzten 30 Tage: ${kmText(R.km)} km ${R.date ? 'am ' + dayLabel(R.date) : `(KW ${isoWeek(R.week)}, aus der Wochensumme)`} – plus 10 %.`, `Longest run of the last 30 days: ${kmText(R.km)} km ${R.date ? 'on ' + dayLabel(R.date) : `(wk ${isoWeek(R.week)}, from the weekly total)`} – plus 10 %.`)}</span></div>`
    : `<p class="loadstatus">${T('Trag Läufe mit Datum ein (oder bei den Wochensummen den längsten Lauf) – dann steht hier, wie lang dein nächster langer Lauf höchstens sein sollte.', 'Enter runs with a date (or the longest run in the weekly totals) – then this shows the maximum length of your next long run.')}</p>`;
  const recent = allRuns().filter(r => r.date >= addDays(today, -30) && r.date <= today).reverse();
  // Rennen aus dem Ergebnis: ohne Löschen – ein eingetragener Lauf am selben Tag ersetzt es
  if ($('runfb')) $('runfb').innerHTML = runFeedback ? feedbackCard(runFeedback) : '';
  $('runlist').innerHTML = recent.length ? (runAll ? recent : recent.slice(0, 5)).map(r => { const sp = runSpike(r), tag = r.race ? 'div' : 'button'; return `<${tag}${r.race ? '' : ` type="button" data-runedit="${esc(r.id)}"`} class="row${r.race ? ' racerun' : ''}${r.id === runEdit ? ' editing' : ''}"><span class="dur">${dayLabel(r.date)}</span><span class="txt"><b>${kmText(r.km)} km</b>${r.race ? `<small>🏁 ${esc(r.name || T('Rennen', 'Race'))} · ${T('aus dem Ergebnis', 'from the result')}</small>` : ''}${r.sec || r.hr ? (() => { const v = runVerdict(runCheck(r)); return `<small>${esc(runStats(r).split(' · ').slice(1).join(' · '))}${v.short ? ` · <span class="${v.ok ? 'chkok' : 'chkwarn'}">${esc(v.short)}</span>` : ''}</small>`; })() : ''}${r.reps ? `<small class="repmini">${esc(repShort(repStats(r)))}</small>` : ''}${sp ? `<small class="spike">${T(`+${sp} % gegenüber dem längsten der 30 Tage davor`, `+${sp} % over the longest of the 30 days before`)}</small>` : ''}${painOk(r.pain) || painOk(r.painAm) ? `<small>${T('Schmerz', 'Pain')} ${painOk(r.pain) ? r.pain : '–'}/10${painOk(r.painAm) ? T(` · morgens ${r.painAm}/10`, ` · morning ${r.painAm}/10`) : ''}</small>` : ''}</span>${r.race ? '' : '<span class="chev"></span>'}</${tag}>`; }).join('')
      + (recent.length > 5 ? `<button type="button" class="row morerow" data-runall><span class="txt"><small>${runAll ? T('Weniger anzeigen', 'Show fewer') : T(`Alle ${recent.length} Läufe der letzten 30 Tage`, `All ${recent.length} runs of the last 30 days`)}</small></span></button>` : '')
      + (recent.some(r => r.race) ? `<p class="footer">${T('Rennen zählen automatisch an Tagen ohne eingetragenen Lauf – trägst du für den Tag einen Lauf ein (z. B. mit den km deiner Uhr), zählt nur der.', 'Races count automatically on days without an entered run – if you enter a run for that day (e.g. with your watch’s km), only that one counts.')}</p>` : '')
    : `<div class="row"><span class="txt"><small>${T('Noch keine einzelnen Läufe in den letzten 30 Tagen.', 'No single runs in the last 30 days yet.')}</small></span></div>`;
  box.innerHTML = (L.n ? `<div class="metrics two">
      <div class="metric"><span>${T('Schnitt 4 Wochen', 'Average 4 weeks')}</span><b>${L.avg === null ? '–' : kmText(L.avg) + ' km'}</b><small>${L.n < 4 ? T(`vorläufig: ${L.n} von 4 Wochen`, `provisional: ${L.n} of 4 weeks`) : T('Basis für diese Woche', 'basis for this week')}</small></div>
      <div class="metric"><span>${T('Diese Woche', 'This week')}</span><b>${kmText(L.cur || 0)} km</b><small>${L.avg ? kmText((L.cur || 0) / L.avg) + T(' × Schnitt', ' × average') : '–'}</small></div>
    </div>` : '') + loadBar(L) + `<p class="loadstatus">${esc(loadStatus(L))}</p>`;
  $('loadchart').innerHTML = loadChart();
}
/* ---------- Läufe als CSV: Vorlage und Import ---------- */
const RUN_CSV_TEMPLATE = T('\ufeffDatum;km\r\n# Beispiele – diese Zeilen mit # werden beim Import ignoriert:\r\n# 26.10.2026;10,5\r\n# 2026-10-28;6\r\n', '\ufeffdate,km\r\n# Examples – lines starting with # are ignored on import:\r\n# 2026-10-26,10.5\r\n# 2026-10-28,6\r\n');
// Eine CSV-Zeile mit Anführungszeichen aufteilen
function csvSplit(line, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out.map(x => x.trim());
}
function csvDay(t) {
  t = String(t || '').trim().split(/[ T]/)[0];
  let y, m, d, x;
  if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) [, y, m, d] = x;
  else if ((x = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(t))) { [, d, m, y] = x; if (y.length === 2) y = '20' + y; }
  else return null;
  const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, dt = new Date(day + 'T12:00:00');
  return !Number.isNaN(dt.getTime()) && localDay(dt) === day ? day : null;
}
// Ergebnis: { added, dup, bad: [Zeilennummern] }
function parseRunCsv(text, today = localDay()) {
  const lines = String(text).replace(/^\ufeff/, '').split(/\r\n|\n|\r/);
  const first = lines.find(l => l.trim() && !l.trim().startsWith('#')) || '';
  const sep = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
  let di = 0, ki = 1, start = 0;
  const head = csvSplit(first, sep).map(h => h.toLowerCase());
  if (!csvDay(head[0])) {
    const fd = head.findIndex(h => /datum|date/.test(h)), fk = head.findIndex(h => /^km$|kilometer|distanz|distance|strecke/.test(h));
    if (fd >= 0) di = fd; if (fk >= 0) ki = fk;
    start = lines.indexOf(first) + 1;
  }
  const have = new Set(runLog.map(r => r.date + '|' + r.km)), add = [], bad = []; let dup = 0;
  for (let i = start; i < lines.length; i++) {
    const l = lines[i].trim(); if (!l || l.startsWith('#')) continue;
    const c = csvSplit(l, sep), day = csvDay(c[di]), km = kmNum(String(c[ki] ?? '').replace(/\s*km$/i, ''));
    if (!day || day > today || km === null || Number.isNaN(km) || km <= 0 || km > 300) { bad.push(i + 1); continue; }
    const key = day + '|' + km; if (have.has(key)) { dup++; continue; }
    have.add(key); add.push({ id: uid(), date: day, km });
  }
  return { add, dup, bad };
}
function importRunCsv(file) {
  const r = new FileReader();
  r.onload = () => {
    const res = parseRunCsv(r.result);
    if (res.add.length) { runLog = runLog.concat(res.add).sort((a, b) => a.date.localeCompare(b.date)); persistRunLog(); }
    renderWeekRows(); renderLoad();
    const box = $('runcsvresult'), b = res.bad;
    if (box) box.innerHTML = `<div class="alert${b.length || !res.add.length ? ' due' : ''}" id="runcsvmsg">${T(`${res.add.length} ${res.add.length === 1 ? 'Lauf' : 'Läufe'} importiert${res.dup ? `, ${res.dup} doppelt übersprungen` : ''}.${b.length ? ` ${b.length} ${b.length === 1 ? 'Zeile' : 'Zeilen'} nicht lesbar (Zeile ${b.slice(0, 8).join(', ')}${b.length > 8 ? ' …' : ''}) – Datum bis heute und km größer 0 prüfen.` : ''}`, `${res.add.length} ${res.add.length === 1 ? 'run' : 'runs'} imported${res.dup ? `, ${res.dup} duplicates skipped` : ''}.${b.length ? ` ${b.length} ${b.length === 1 ? 'line' : 'lines'} not readable (line ${b.slice(0, 8).join(', ')}${b.length > 8 ? ' …' : ''}) – check date up to today and km above 0.` : ''}`)}</div>`;
    toast(T(`✓ ${res.add.length} ${res.add.length === 1 ? 'Lauf' : 'Läufe'} importiert.`, `✓ ${res.add.length} ${res.add.length === 1 ? 'run' : 'runs'} imported.`));
  };
  r.onerror = () => toast(T('Die Datei konnte nicht gelesen werden.', 'The file could not be read.'));
  r.readAsText(file);
}
// Zeit und Ø-Puls lesen (beides optional); NaN = ungültig, null = leer
function readRunExtras(timeId, hrId) {
  const sec = readTime(timeId), hrT = String($(hrId).value).trim(), hr = hrT === '' ? null : /^\d{2,3}$/.test(hrT) ? Number(hrT) : NaN;
  if (Number.isNaN(sec)) { markTime(timeId, true); toast(T('Bitte die Zeit prüfen (Minuten und Sekunden höchstens 59) – oder leer lassen.', 'Please check the time (minutes and seconds at most 59) – or leave it empty.')); return null; }
  if (hr !== null && !(hr >= 40 && hr <= 230)) { $(hrId).setAttribute('aria-invalid', 'true'); toast(T('Bitte den Ø-Puls zwischen 40 und 230 eintragen – oder leer lassen.', 'Please enter an average HR between 40 and 230 – or leave it empty.')); return null; }
  return { sec: sec || undefined, hr: hr || undefined };
}
/* ---------- Intervalle (ab 1.6): eintragen, auswerten, vergleichen ----------
   Eingabe je Wiederholung: Strecke (400 oder 0,4 = 400 m, 1,02 = 1,02 km), Zeit (4:05 oder 4,05) und Max-Puls. Vorbelegt aus dem Plan:
   „4 × 6 Min.“ → 4 Zeilen mit 6:00, „12 × 400 m“ → 12 Zeilen mit 400 m – eingetragen wird, was dazukommt. Vergleich nur zwischen
   gleich aufgebauten Einheiten (gleiche Anzahl, gleich lange Zeit bzw. Strecke): Ø-Tempo der Intervalle und Ø Max-Puls. */
function repPlan(text) {
  const m = String(text || '').match(/(\d{1,2})\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(km|m|Min\.?|min|Sek\.?|s)(?![a-zäöü])/i); if (!m) return null;
  const n = Number(m[1]), v = parseFloat(m[2].replace(',', '.')), u = m[3].toLowerCase();
  if (!(n >= 1 && n <= 30) || !(v > 0)) return null;
  return u === 'km' ? { n, km: v } : u === 'm' ? { n, km: v / 1000 } : u.startsWith('min') ? { n, sec: Math.round(v * 60) } : { n, sec: Math.round(v) };
}
const repKmIn = t => { t = String(t || '').trim().replace(',', '.').replace(/\s*(km|m)$/i, ''); if (t === '') return null; const v = Number(t); return !Number.isFinite(v) || v <= 0 ? NaN : v >= 50 ? v / 1000 : v; };
/* Zeit je Intervall: 1:40, 1,40 oder 1.40 – und ohne Trennzeichen (iPhone-Ziffernblock hat keinen Doppelpunkt): bis 2 Ziffern = Minuten
   (6 = 6:00), 3–4 Ziffern = die letzten zwei sind Sekunden (140 = 1:40, 1230 = 12:30). Beim Verlassen des Felds steht dort 1:40. */
const repSecIn = t => { t = String(t || '').trim(); if (t === '') return null;
  let m = t.match(/^(\d{1,3})[:.,](\d{2})$/), mm, ss;
  if (m) { mm = Number(m[1]); ss = Number(m[2]); }
  else if ((m = t.match(/^\d{1,4}$/))) { if (t.length <= 2) { mm = Number(t); ss = 0; } else { mm = Number(t.slice(0, -2)); ss = Number(t.slice(-2)); } }
  else return NaN;
  const sec = mm * 60 + ss; return ss < 60 && sec >= 5 ? sec : NaN; };
const repKmOut = v => v ? v < 1 ? String(Math.round(v * 1000)) : String(Math.round(v * 100) / 100).replace('.', EN ? '.' : ',') : ''; // 400 (m) bzw. 1,05 (km) – zwei Nachkommastellen
function repRow(id, i, r) {
  return `<span class="repno">${i + 1}</span><input type="text" inputmode="decimal" autocomplete="off" data-rep="${id}" data-f="km" value="${esc(repKmOut(r.km))}" placeholder="m / km" aria-label="${T(`Strecke Intervall ${i + 1}`, `Distance interval ${i + 1}`)}"><input type="text" inputmode="decimal" autocomplete="off" data-rep="${id}" data-f="sec" value="${r.sec ? hms(r.sec) : ''}" placeholder="m:ss" aria-label="${T(`Zeit Intervall ${i + 1}`, `Time interval ${i + 1}`)}"><input type="text" inputmode="numeric" autocomplete="off" maxlength="3" data-rep="${id}" data-f="max" value="${r.max || ''}" placeholder="bpm" aria-label="${T(`Max-Puls Intervall ${i + 1}`, `Max HR interval ${i + 1}`)}">`;
}
function repsHtml(id, reps, plan, show) {
  const list = reps && reps.length ? reps : plan ? Array.from({ length: plan.n }, () => ({ km: plan.km, sec: plan.sec })) : [{}, {}, {}, {}];
  // data-plan: womit vorbelegt wurde (gespeicherte Intervalle: keins) – siehe repsFresh
  return `<div class="reps${show ? '' : ' hide'}" id="${id}"${reps && reps.length ? '' : ` data-plan="${esc(JSON.stringify([list.length, repKmOut(list[0].km), list[0].sec ? hms(list[0].sec) : '']))}"`}><div class="repshead"><b>${T('Intervalle', 'Intervals')}</b><label for="${id}-n">${T('Anzahl', 'Count')}</label><input type="number" inputmode="numeric" min="1" max="30" id="${id}-n" data-repn="${id}" value="${list.length}"></div>
    <div class="repgrid" id="${id}-g"><span></span><span>${T('Strecke', 'Distance')}</span><span>${T('Zeit', 'Time')}</span><span>${T('Max-Puls', 'Max HR')}</span>${list.map((r, i) => repRow(id, i, r)).join('')}</div>
    <p class="repsum" id="${id}-sum">${(st => st ? esc(repLine(st)) : '')(repStats({ reps: cleanReps(list) }))}</p><p class="tiny">${T('Strecke als 400 (m) oder 1,02 (km). Zeit ohne Doppelpunkt: 140 = 1:40, 605 = 6:05, 6 = 6:00. Leer lassen, was du nicht hast. Die Felder oben gelten für die ganze Einheit inkl. Ein- und Auslaufen.', 'Distance as 400 (m) or 1.02 (km). Time without colon: 140 = 1:40, 605 = 6:05, 6 = 6:00. Leave empty what you don’t have. The fields above are for the whole session incl. warm-up and cool-down.')}</p></div>`;
}
// Raster noch so, wie es vorbelegt wurde? Dann ist nichts eingetragen: nicht speichern (sonst sähe der Plan wie gelaufen aus)
function repsFresh(box) {
  if (!box || !box.dataset.plan) return false;
  const [n, km, sec] = JSON.parse(box.dataset.plan), want = { km, sec, max: '' }, ins = [...box.querySelectorAll('[data-rep]')];
  return ins.length === 3 * n && ins.every(i => i.value.trim() === want[i.dataset.f]);
}
// Hinweis beim Speichern: im sichtbaren Raster steht nur der Plan
function repsHint(box) {
  if (!box || box.classList.contains('hide') || !repsFresh(box)) return '';
  const [, km, sec] = JSON.parse(box.dataset.plan);
  return km || sec ? T(' Intervalle unverändert vom Plan – nicht gespeichert. Trag Strecke, Zeit oder Max-Puls ein.', ' Intervals unchanged from the plan – not saved. Enter distance, time or max HR.') : '';
}
// Werte aus dem Raster lesen; raw = ohne Prüfung (beim Ändern der Anzahl), sonst null bei Fehlern (Feld markiert, Hinweis)
function repsRead(id, raw = false) {
  const box = $(id); if (!box || (!raw && repsFresh(box))) return [];
  const out = [], ins = [...box.querySelectorAll('[data-rep]')];
  for (let i = 0; i < ins.length; i += 3) {
    const [a, b, c] = ins.slice(i, i + 3), km = repKmIn(a.value), sec = repSecIn(b.value), mt = c.value.trim(), max = mt === '' ? null : /^\d{2,3}$/.test(mt) ? Number(mt) : NaN;
    if (raw) { out.push({ km: Number.isNaN(km) ? null : km, sec: Number.isNaN(sec) ? null : sec, max: Number.isNaN(max) ? null : max, t: [a.value, b.value, c.value] }); continue; }
    const bad = [[a, km !== null && (Number.isNaN(km) || km < 0.05 || km > 20)], [b, Number.isNaN(sec) || sec > 7200], [c, max !== null && (Number.isNaN(max) || max < 60 || max > 230)]];
    for (const [el, x] of bad) x ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid');
    if (bad.some(x => x[1])) { toast(T(`Intervall ${i / 3 + 1} prüfen: Strecke 400 oder 1,02 · Zeit 140 (= 1:40) · Max-Puls 60–230 – oder leer lassen.`, `Check interval ${i / 3 + 1}: distance 400 or 1.02 · time 140 (= 1:40) · max HR 60–230 – or leave empty.`)); bad.find(x => x[1])[0].focus(); return null; }
    out.push(Object.assign({}, km ? { km } : {}, sec ? { sec } : {}, max ? { max } : {}));
  }
  return out.filter(x => Object.keys(x).length);
}
// Anzahl ändern: Zeilen hinten anfügen (mit Strecke/Zeit der letzten) oder entfernen – vorhandene Felder bleiben, damit der Fokus nicht verloren geht
function repsResize(id) {
  const n = Math.max(1, Math.min(30, Math.round(Number($(id + '-n').value) || 1))), g = $(id + '-g'), nos = [...g.querySelectorAll('.repno')], ins = [...g.querySelectorAll('[data-rep]')], cur = nos.length;
  if (n < cur) for (let i = n; i < cur; i++) { nos[i].remove(); ins.slice(i * 3, i * 3 + 3).forEach(el => el.remove()); }
  else if (n > cur) { const last = repsRead(id, true).at(-1) || {}; g.insertAdjacentHTML('beforeend', Array.from({ length: n - cur }, (_, k) => repRow(id, cur + k, { km: last.km, sec: last.sec })).join('')); }
  if ($(id + '-n').value !== String(n)) $(id + '-n').value = n;
  repsLive(id);
}
function repsLive(id) {
  const el = $(id + '-sum'); if (!el) return;
  const rows = repsRead(id, true), reps = rows.map(r => Object.assign({}, r.km ? { km: r.km } : {}, r.sec ? { sec: r.sec } : {}, r.max ? { max: r.max } : {})).filter(x => Object.keys(x).length), st = repStats({ reps });
  el.textContent = !st ? '' : reps.length < rows.length ? T(`${reps.length} von ${rows.length} Intervallen ausgefüllt`, `${reps.length} of ${rows.length} intervals filled`) + (st.pace ? ` · Ø ${hms(st.pace)} /km` : '') : repLine(st);
}
const avgOf = a => a.reduce((x, y) => x + y, 0) / a.length;
// Aufbau der Einheit zum Vergleichen: gleich lange Zeiten → „4 × 6 Min.“, gleich lange Strecken → „12 × 400 m“
function repKey(reps) {
  const n = reps.length, ss = reps.map(x => x.sec).filter(Boolean), ks = reps.map(x => x.km).filter(Boolean);
  const spread = a => a.length === n ? (Math.max(...a) - Math.min(...a)) / avgOf(a) : Infinity;
  // Gleichstand (alle Zeiten und alle Strecken gleich): runde Strecke ohne runde Zeit → Strecken-Intervalle, sonst Zeit
  const sS = spread(ss), sK = spread(ks), round = (v, q) => Math.abs(v / q - Math.round(v / q)) < 0.02;
  const byKm = sS === sK && ks.length === n && n && round(avgOf(ks), 0.05) && !round(avgOf(ss), 15);
  if (n && sS <= 0.05 && (sS < sK || (sS === sK && !byKm))) { const t = Math.round(avgOf(ss) / 15) * 15; return { key: `${n}x${t}s`, label: `${n} × ${t % 60 ? hms(t) : T(`${t / 60} Min.`, `${t / 60} min`)}` }; }
  if (n && spread(ks) <= 0.05) { const k = Math.round(avgOf(ks) * 20) / 20; return { key: `${n}x${k}km`, label: `${n} × ${distText(k)}` }; }
  return { key: `${n}x`, label: T(`${n} Intervalle`, `${n} intervals`) };
}
function repStats(r) {
  const reps = r.reps || []; if (!reps.length) return null;
  const both = reps.filter(x => x.km && x.sec), maxes = reps.filter(x => x.max).map(x => x.max);
  return { n: reps.length, km: reps.reduce((a, x) => a + (x.km || 0), 0), sec: reps.reduce((a, x) => a + (x.sec || 0), 0), pace: both.length ? both.reduce((a, x) => a + x.sec, 0) / both.reduce((a, x) => a + x.km, 0) : null,
    max: maxes.length ? Math.round(avgOf(maxes)) : null, top: maxes.length ? Math.max(...maxes) : null, k: repKey(reps) };
}
const repShort = st => [st.k.label, st.pace ? `Ø ${hms(st.pace)} /km` : '', st.max ? T(`Max-Puls Ø ${st.max}`, `max HR avg ${st.max}`) : ''].filter(Boolean).join(' · ');
const repLine = st => [st.k.label, st.km ? `${kmText(Math.round(st.km * 100) / 100)} km` : '', st.sec ? hms(st.sec) : '', st.pace ? `Ø ${hms(st.pace)} /km` : '', st.max ? T(`Max-Puls Ø ${st.max}${st.top > st.max ? ` (bis ${st.top})` : ''}`, `max HR avg ${st.max}${st.top > st.max ? ` (up to ${st.top})` : ''}`) : ''].filter(Boolean).join(' · ');
// die letzte gleich aufgebaute Einheit davor
const repPrev = r => { const k = repKey(r.reps).key; return runLog.filter(x => x.id !== r.id && x.reps && x.reps.length && (x.date < r.date || (x.date === r.date && x.id < r.id)) && repKey(x.reps).key === k).at(-1) || null; };
function repCompare(r) {
  const a = repStats(r), p = repPrev(r), b = p && repStats(p); if (!a || !b) return null;
  const dp = a.pace && b.pace ? Math.round(a.pace - b.pace) : null, dh = a.max && b.max ? a.max - b.max : null;
  const parts = [dp === null ? '' : dp < 0 ? T(`${-dp} s/km schneller`, `${-dp} s/km faster`) : dp > 0 ? T(`${dp} s/km langsamer`, `${dp} s/km slower`) : T('gleiches Tempo', 'same pace'),
    dh === null ? '' : dh < 0 ? T(`Max-Puls ${-dh} niedriger`, `max HR ${-dh} lower`) : dh > 0 ? T(`Max-Puls ${dh} höher`, `max HR ${dh} higher`) : T('gleicher Max-Puls', 'same max HR')].filter(Boolean);
  // Fortschritt: schneller bei höchstens gleichem Puls (±1) – oder gleich schnell bei niedrigerem Puls
  const good = dp !== null && ((dp < 0 && (dh === null || dh <= 1)) || (dp === 0 && dh !== null && dh < 0));
  const prev = repLine(b).split(' · ').slice(1).join(' · ');
  return { p, b, good, text: T(`Letztes Mal (${dateGerman(p.date)}): ${prev}`, `Last time (${dateGerman(p.date)}): ${prev}`), delta: parts.join(', ') };
}
const RUN_KIND_LABEL = () => ({ easy: T('Lockerer Lauf', 'Easy run'), recovery: T('Regenerationslauf', 'Recovery run'), long: T('Longrun', 'Long run'), group: T('Laufgruppe', 'Running group'), quality: T('Intervall/Tempo', 'Intervals/tempo') });
let runFeedback = null;
function addRunFromForm() {
  const d = $('rundate').value, today = localDay(), km = kmNum($('runkm').value);
  if (!isDay(d) || d > today) { toast(T('Bitte ein Datum bis heute wählen.', 'Please choose a date up to today.')); return; }
  if (km === null || Number.isNaN(km) || km <= 0 || km > 300) { $('runkm').setAttribute('aria-invalid', 'true'); toast(T('Bitte die Kilometer des Laufs eingeben.', 'Please enter the kilometres of the run.')); return; }
  const ex = readRunExtras('runtime', 'runhr'); if (!ex) return;
  // Bearbeiten: Datum, km, Zeit, Puls und Art des angetippten Laufs ersetzen (Zeit/Puls leer = entfernen)
  const was = runEdit && runLog.find(r => r.id === runEdit);
  // Intervalle nur, wenn das Raster zu sehen ist (Art Intervall/Tempo bzw. „nach Plan“ am Qualitätstag)
  const rv = $('runreps') && !$('runreps').classList.contains('hide'), hint = repsHint($('runreps')), reps = rv ? repsRead('runreps') : []; if (reps === null) return;
  if (reps.length) ex.reps = reps;
  const pf = $('runpain'), pv = id => $(id).value === '' ? undefined : Number($(id).value);
  if (pf) { ex.pain = pv('runpain'); ex.painAm = pv('runpainam'); }
  if (was) {
    const kind = $('runkind').value || was.kind || 'easy';
    for (const k of ['sec', 'hr', 'kind', 'reps'].concat(pf ? ['pain', 'painAm'] : [])) delete was[k];
    Object.assign(was, { date: d, km }, runExtra(Object.assign(ex, { kind })));
    runLog.sort((a, b) => a.date.localeCompare(b.date)); persistRunLog(); runEdit = null; runFeedback = null;
    renderRun(); toast(T(`✓ Lauf vom ${dayLabel(d)} gespeichert.`, `✓ Run of ${dayLabel(d)} saved.`) + hint); return;
  }
  // Art: gewählt, sonst die geplante Einheit des Tages, sonst locker
  const planned = plannedRunsOn(d)[0], kind = $('runkind').value || (planned ? runKindOf(planned) : 'easy');
  const run = addRun(d, km, Object.assign(ex, { kind }));
  if (planned) { const wp = curWeekPlan(weekStart(d)); if (wp && !wp.done.includes(planned.key)) { wp.done.push(planned.key); storeWeekPlan(); } }
  runFeedback = run.sec || run.hr || run.reps ? { id: run.id, title: `${dayLabel(d)} · ${planned && !$('runkind').value ? planned.title : RUN_KIND_LABEL()[kind]}`, box: 'runfb' } : null;
  $('runkm').value = ''; $('runhr').value = ''; document.querySelectorAll('#runtime input').forEach(i => { i.value = ''; }); $('runkm').removeAttribute('aria-invalid');
  if (rv) $('runreps').outerHTML = repsHtml('runreps', null, repPlanOn(d), true);
  renderWeekRows(); renderLoad(); toast(T(`✓ ${kmText(km)} km am ${dayLabel(d)} gespeichert.`, `✓ ${kmText(km)} km saved for ${dayLabel(d)}.`) + hint);
}

/* ---------- Laufen → Plan: Rennen und Saisonplan ---------- */
const validRace = e => isObj(e) && typeof e.id === 'string' && typeof e.name === 'string' && e.name.length <= 60 && isDay(e.date)
  && Object.prototype.hasOwnProperty.call(SEASON.dist, e.dist) && ['A', 'M', 'B'].includes(e.prio)
  && (e.goal === null || e.goal === undefined || (Number.isInteger(e.goal) && e.goal >= 60 && e.goal <= 86400))
  && (e.km === null || e.km === undefined || okNum(e.km, 1, 100))
  && (e.fmt === undefined || (e.fmt === 'wfl' && okNum(e.km, 1, 100)) || (e.fmt === 'pace' && Number.isInteger(e.km) && e.km >= 1 && e.km <= PACE_RACE.levels))
  && (e.dns === undefined || e.dns === true) && (e.level === undefined || (e.fmt === 'pace' && okNum(e.level, 0, PACE_RACE.levels)))
  && (e.top === undefined || e.top === true) && (e.trail === undefined || e.trail === true) && (e.hm === undefined || (Number.isInteger(e.hm) && e.hm >= 0 && e.hm <= 9999)) && (e.dark === undefined || e.dark === true);
// Eigene Distanz (z. B. 20 km): geplant wird nach der nächstliegenden Kategorie, angezeigt und gerechnet mit den echten km
const distForKm = km => km <= 7.5 ? '5k' : km <= 15 ? '10k' : km <= 30 ? 'hm' : 'marathon';
const raceKm = r => r.km || SEASON.dist[r.dist].km;
/* Trail und Dunkelheit (ab 1.13): Wer aufpassen muss, ist langsamer – deshalb als Bereich [schnell, langsam].
   Trail: wie bei der ITRA zählen 100 Höhenmeter bergauf wie 1 km mehr („km-effort“), dazu bis zu 10 % für den Untergrund (Wurzeln, Sand, enge Pfade).
   Im Dunkeln: auf dem Trail mit Stirnlampe noch einmal 10–20 % (Erfahrungswerte aus Nachtabschnitten bei Trailrennen: 15–25 %, dort mit Müdigkeit),
   auf der Straße bis zu 5 % (Bordsteine, Laub, Kanten). Faustwerte, keine Messung. */
const RACE_SLOW = { trail: [0, 0.1], darkTrail: [0.1, 0.2], dark: [0, 0.05] };
const effortKm = r => raceKm(r) + (r.trail ? (r.hm || 0) / 100 : 0);
// Prognose aus der Form: [schnell, langsam] in Sekunden – auf der Straße bei Tageslicht beide gleich; null ohne Ergebnis
const racePred = (r, tp = trainingPaces()) => {
  if (!tp) return null;
  const ek = effortKm(r), lr = ek >= 15 && !r.trail ? longRef() : null, t = Math.max(riegel(tp.ref.t10, 10, ek), lr ? riegel(lr.r.time, lr.km, ek) : 0), f = [r.trail && RACE_SLOW.trail, r.dark && (r.trail ? RACE_SLOW.darkTrail : RACE_SLOW.dark)].filter(Boolean);
  return [0, 1].map(i => f.reduce((a, x) => a * (1 + x[i]), t));
};
// Bereich auf Minuten: „55–61 Min.“, „1:02–1:08 h“, „58 Min. – 1:04 h“; ohne Bereich wie bisher auf die Sekunde
const predText = p => {
  if (p[1] - p[0] < 30) return hms(p[0]);
  const [a, b] = p.map(v => Math.round(v / 60)), h = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, mn = T('Min.', 'min');
  return a >= 60 ? `${h(a)}–${h(b)} h` : b < 60 ? `${a}–${b} ${mn}` : `${a} ${mn} – ${h(b)} h`;
};
// Woher der Bereich kommt: „11 km mit 120 Hm zählen wie 12,2 km auf der Straße …“
const trailWhy = r => [r.trail ? (r.hm ? T(`${kmText(raceKm(r))} km mit ${r.hm} Hm zählen wie ${kmText(Math.round(effortKm(r) * 10) / 10)} km auf der Straße, dazu bis zu 10 % für den Untergrund.`, `${kmText(raceKm(r))} km with ${r.hm} m of climbing count like ${kmText(Math.round(effortKm(r) * 10) / 10)} km on the road, plus up to 10 % for the terrain.`)
  : T('Ohne Höhenmeter nur mit Aufschlag für den Untergrund – mit den Höhenmetern aus der Ausschreibung oder der Strecken-App wird’s genauer.', 'Without elevation only with a surcharge for the terrain – with the climbing from the race info or your route app it gets more precise.')) : '',
  r.dark ? (r.trail ? T('Im Dunkeln mit Stirnlampe noch einmal 10–20 % dazu.', 'In the dark with a headlamp another 10–20 % on top.') : T('Im Dunkeln bis zu 5 % dazu.', 'In the dark up to 5 % on top.')) : ''].filter(Boolean).join(' ');
// Wo man sich etwas brechen kann: lieber langsamer
const safeTip = r => r.trail ? T(`Bergab${r.dark ? ' und im Dunkeln' : ''}: kurze Schritte, Blick 3–5 m voraus – lieber eine Minute verlieren als umknicken.`, `Downhill${r.dark ? ' and in the dark' : ''}: short steps, look 3–5 m ahead – better lose a minute than twist an ankle.`)
  : r.dark ? T('Im Dunkeln: Bordsteine, Kanten und nasses Laub im Blick – lieber etwas langsamer als stürzen.', 'In the dark: watch kerbs, edges and wet leaves – better a bit slower than a fall.') : '';
/* Rennformate ohne feste Distanz: km ist das Ziel (Wings for Life: Strecke, Pace Race: Level = Runden à 1 km).
   Die Zielzeit wird daraus gerechnet, nicht gespeichert. */
// Wings for Life: Sekunden ab Start, bis das Catcher Car bei km d ist
function carTime(d) {
  let t = WFL.head, pos = 0;
  for (let i = 0; ; i++) {
    const v = WFL.kmh[Math.min(i, WFL.kmh.length - 1)], seg = i < WFL.kmh.length - 1 ? v * WFL.every / 3600 : Infinity;
    if (pos + seg >= d) return t + (d - pos) / v * 3600;
    pos += seg; t += WFL.every;
  }
}
// Pace Race: Zeitlimit von Level n in Sekunden je 1.000 m, und die Zeit bis zum Ende von Runde n (Zeitlimits plus 60 Sek. Pause)
const paceCut = n => n <= PACE_RACE.cut.length ? PACE_RACE.cut[n - 1] : PACE_RACE.cut.at(-1) - PACE_RACE.step * (n - PACE_RACE.cut.length);
const paceTotal = n => { let t = 0; for (let i = 1; i <= n; i++) t += paceCut(i); return t + PACE_RACE.rest * (n - 1); };
// Zielzeit für Plan-Stufe und Notlösung beim Renntempo. Pace Race: das 5-km-Tempo, das zum Level-Tempo passt (grobe Schätzung), per Riegel auf n km
const raceGoal = r => r.fmt === 'wfl' ? Math.round(carTime(r.km)) : r.fmt === 'pace' ? Math.round(riegel(5 * paceCut(r.km), 5, r.km)) : r.goal;
const raceLabel = r => r.fmt === 'wfl' ? T(`Wings for Life, Ziel ${kmText(r.km)} km`, `Wings for Life, goal ${kmText(r.km)} km`)
  : r.fmt === 'pace' ? T(`Pace Race, Ziel Level ${r.km}`, `Pace Race, goal level ${r.km}`)
  : (r.km ? kmText(r.km) + ' km' : SEASON.dist[r.dist].label) + (r.trail ? ' · Trail' + (r.hm ? ` · ${r.hm} Hm` : '') : '') + (r.dark ? T(' · im Dunkeln', ' · in the dark') : '');
// Plan-Einheiten: Pace Race hat eigene (1-km-Wiederholungen), sonst die der Distanz
const planKey = r => r.fmt === 'pace' ? 'pace' : r.dist;
const racesLoaded = loadList(KEYS.races, validRace);
let races = racesLoaded.ok; const racesKeep = racesLoaded.keep;
/* Prioritäten: A = Hauptziel (gewinnt immer), B = Zwischenziel, C = Trainingslauf. Gespeichert wird B als 'M' und C als 'B' –
   so behalten ältere Einträge, Backups und Sync-Dateien ihre Bedeutung (früher gab es nur A und B = Trainingslauf). */
const PRIO_SHOW = { A: 'A', M: 'B', B: 'C' }, prioText = p => PRIO_SHOW[p] || p, PRIO_RANK = { A: 0, M: 1, B: 2 };
/* AA = Jahreshighlight (ab 1.14): gespeichert als A mit top: true – so bleibt ein Eintrag auch für ältere Versionen ein gültiges A-Rennen.
   Nur eines je Kalenderjahr. Ein anderes A-Rennen, das in Vorbereitung, Tapering oder Erholung des Highlights fällt, plant die App dort
   wie ein B-Rennen mit – das Highlight gewinnt, so wie A gegen B gewinnt. */
const isTop = r => r.prio === 'A' && r.top === true;
// nächstes Jahreshighlight (für den eigenen Kraftplan); beim Laden vor `races` noch keins
function topRace() { try { const today = localDay(); return races.find(r => isTop(r) && r.date >= today && !r.dns) || null; } catch (e) { return null; } }
const prioBadge = r => isTop(r) ? 'AA' : prioText(r.prio), prioCls = r => isTop(r) ? 'AA' : r.prio;
// Vorbereitung (ab dem ersten Grundlagen-Wochenstart) bis Ende der Erholung eines Rennens; überlappt das Rennen samt seiner Erholung damit?
const blockSpan = a => { const d = SEASON.dist[a.dist], aw = weekStart(a.date), ph = d.phases; return [addDays(aw, -7 * (ph.base + ph.build + ph.spec + ph.taper - 1)), addDays(aw, 7 * d.recover.length)]; };
const overlapsBlock = (m, a) => { const dm = SEASON.dist[m.dist], mw = weekStart(m.date), [from, to] = blockSpan(a); return addDays(mw, 7 * dm.recover.length) >= from && mw <= to; };
const inTopBlock = r => SEASON.dist[r.dist] && races.some(t => t.id !== r.id && isTop(t) && SEASON.dist[t.dist] && overlapsBlock(r, t));
// Priorität für die Planung: A im Block des Jahreshighlights wird B
const planPrio = r => r.prio === 'A' && !isTop(r) && inTopBlock(r) ? 'M' : r.prio;
// je Jahr nur ein Highlight – bleiben nach Import oder Sync zwei übrig, gilt das frühere
function oneTopPerYear() { const seen = new Set(); for (const r of races) if (r.top !== undefined) { const y = r.date.slice(0, 4); if (!isTop(r) || seen.has(y)) delete r.top; else seen.add(y); } }
const sortRaces = () => races.sort((a, b) => a.date.localeCompare(b.date) || (PRIO_RANK[a.prio] ?? 9) - (PRIO_RANK[b.prio] ?? 9));
function persistRaces() { sortRaces(); oneTopPerYear(); if (!store(KEYS.races, races.concat(racesKeep))) saveFail(); renderBackupBanner(); }
sortRaces(); oneTopPerYear();
// Zeit in drei Feldern (Std/Min/Sek): auf dem iPhone reicht der Ziffernblock, der hat keinen Doppelpunkt
function timeFields(id, sec, label) {
  const v = sec ? [Math.floor(sec / 3600), Math.floor(sec % 3600 / 60), sec % 60] : null;
  return `<div class="timein" id="${id}" role="group" aria-label="${esc(label)}">${(EN ? ['h', 'min', 'sec'] : ['Std.', 'Min.', 'Sek.']).map((l, i) => `<label><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="2" data-tpart="${i}" placeholder="${i ? '00' : '0'}" value="${v ? (i ? String(v[i]).padStart(2, '0') : (v[0] || '')) : ''}" aria-label="${esc(label)} ${l}"><span>${l}</span></label>`).join('<b aria-hidden="true">:</b>')}</div>`;
}
// leer → null, ungültig → NaN, sonst Sekunden
function readTime(id) {
  const box = $(id), p = [...box.querySelectorAll('[data-tpart]')].map(i => i.value.trim());
  if (p.every(x => x === '')) return null;
  if (!p.every(x => x === '' || /^\d{1,2}$/.test(x))) return NaN;
  const [h, m, x] = p.map(v => v === '' ? 0 : Number(v));
  if (m > 59 || x > 59) return NaN;
  const t = h * 3600 + m * 60 + x; return t >= 60 && t <= 86400 ? t : NaN;
}
const markTime = (id, bad) => { for (const i of $(id).querySelectorAll('[data-tpart]')) bad ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); };
const hms = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0'); };
const paceText = (sec, km) => hms(sec / km) + ' /km';
// Ziel-Longrun und Wochenspitze: aus der Zielzeit, sonst die Standardwerte der Distanz
// Im gemeinsamen Block zählt das jeweils höhere Ziel beider Rennen
const bothPeaks = x => { const a = peaks(x.target); if (!x.with) return a; const b = peaks(x.with); return { long: Math.max(a.long, b.long), week: Math.max(a.week, b.week), fromGoal: a.fromGoal || b.fromGoal }; };
function peaks(r) {
  const d = SEASON.dist[r.dist], goal = raceGoal(r);
  if (!goal) return { long: d.longPeak, week: d.weekPeak, fromGoal: false };
  const g = r.km ? goal * Math.pow(d.km / r.km, 1.06) : goal; // Riegel: Zeit auf die Kategorie-Distanz umrechnen
  const l = SEASON.levels[r.dist].find(x => g <= x.upTo);
  return { long: l.long, week: l.week, fromGoal: true };
}
const weeksBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 6048e5);

// A gewinnt: Ein B-Rennen (gespeichert 'M') läuft im Block eines A-Rennens mit, wenn es selbst oder seine Erholung in dessen
// Vorbereitung, Tapering oder Erholung fällt – sonst bekommt es einen eigenen Block wie ein A-Rennen.
function inABlock(m) {
  const dm = SEASON.dist[m.dist]; if (!dm) return false;
  const mw = weekStart(m.date), mEnd = addDays(mw, 7 * dm.recover.length);
  return races.some(a => {
    const d = a.id !== m.id && planPrio(a) === 'A' && SEASON.dist[a.dist]; if (!d) return false;
    const aw = weekStart(a.date), ph = d.phases, from = addDays(aw, -7 * (ph.base + ph.build + ph.spec + ph.taper - 1)), to = addDays(aw, 7 * d.recover.length);
    return mEnd >= from && mw <= to;
  });
}
const planTargets = () => races.filter(r => SEASON.dist[r.dist] && (planPrio(r) === 'A' || (planPrio(r) === 'M' && !inABlock(r))));
/* Entlastungswoche nach dem tatsächlichen Training (ab 1.8): wie viele Wochen am Stück vor `start` normal oder mehr gelaufen wurde.
   Eine Woche zählt als Entlastung (und beendet die Zählung), wenn ihre km höchstens 80 % (SEASON.cutShare) des Schnitts der vier
   Wochen davor waren – Entlastungswoche, Tapering, Erholung, Krankheit, Urlaub – oder wenn nichts eingetragen ist.
   Vorher zählte der Plan die Aufbauwochen immer ab der laufenden Woche: Die Entlastung lag so stets drei Wochen in der Zukunft und kam nie. */
function buildStreak(start) {
  let n = 0;
  for (let i = 1; i <= 8; i++) {
    const w = addDays(start, -7 * i), km = weekKm(w), avg = loadFor(w).avg;
    if (km === null || !avg || km <= avg * SEASON.cutShare) break;
    n++;
  }
  return n;
}
// Saisonplan ab der laufenden Woche bis zum letzten A-Rennen (bzw. B-Rennen mit eigenem Block).
// start/L0/W0 nur für Tests überschreibbar; sonst aus Umfang: längster Lauf der 30 Tage und Schnitt der 4 Wochen.
function seasonPlan(today = localDay(), opt = {}) {
  const start = weekStart(today), D = k => SEASON.dist[k];
  const A = planTargets();
  const prev = A.filter(r => weekStart(r.date) < start).at(-1) || null, next = A.filter(r => weekStart(r.date) >= start);
  const warn = [], note = [], mix = [];
  if (!next.length) return { weeks: [], warn, note, races: next };
  const end = weekStart(next.at(-1).date), n = weeksBetween(start, end) + 1;
  const weeks = Array.from({ length: n }, (_, i) => ({ week: addDays(start, 7 * i), phase: 'basis', target: null, b: [], a: null }));
  const idx = w => weeksBetween(start, w);
  const setW = (w, patch) => { const i = idx(w); if (i >= 0 && i < n) Object.assign(weeks[i], patch); };
  let last = prev;
  for (const r of next) {
    const d = D(r.dist), rw = weekStart(r.date), ph = d.phases, total = ph.base + ph.build + ph.spec + ph.taper;
    if (last) { const ld = D(last.dist), lw = weekStart(last.date); ld.recover.forEach((_, k) => { const w = addDays(lw, 7 * (k + 1)); if (w < rw) setW(w, { phase: 'recover', k, target: last }); }); }
    const earliest = last ? addDays(weekStart(last.date), 7 * (D(last.dist).recover.length + 1)) : null;
    let from = addDays(rw, -7 * (total - 1));
    if (earliest && from < earliest) from = earliest > rw ? rw : earliest;
    const avail = weeksBetween(from, rw) + 1;
    // Zwei A-Rennen zu dicht: das zweite liegt in der Erholung des ersten oder das erste im Tapering des zweiten
    const gap = last ? weeksBetween(weekStart(last.date), rw) : null;
    if (last && (gap <= D(last.dist).recover.length || gap < ph.taper)) warn.push(T(`${r.name} liegt nur ${gap} ${gap === 1 ? 'Woche' : 'Wochen'} nach ${last.name} – zwei A-Rennen so dicht sind zu viel: Erholung und Tapering überschneiden sich. Eines davon als B-Rennen eintragen, das läuft dann locker mit.`, `${r.name} is only ${gap} ${gap === 1 ? 'week' : 'weeks'} after ${last.name} – two A races this close are too much: recovery and taper overlap. Enter one of them as a B race, it then runs along easily.`));
    // Nah beieinander, aber machbar: gemeinsamer Block – vorher wechseln sich die Qualitätseinheiten für beide ab
    else if (earliest && avail < d.minWeeks) mix.push({ r, last, gap, avail });
    else if (earliest && avail < total) warn.push(T(`${r.name}: Block auf ${avail} statt ${total} Wochen gekürzt, weil ${last.name} davor liegt – die Grundlage fällt kürzer aus.`, `${r.name}: block shortened to ${avail} instead of ${total} weeks because ${last.name} comes before it – the foundation is shorter.`));
    const fromStart = weeksBetween(start, rw) + 1;
    if (!earliest && fromStart < d.minWeeks) warn.push(T(`${r.name}: nur noch ${fromStart} ${fromStart === 1 ? 'Woche' : 'Wochen'} – für ${raceLabel(r)} sind mindestens ${d.minWeeks} sinnvoll. Ziel eher locker angehen.`, `${r.name}: only ${fromStart} ${fromStart === 1 ? 'week' : 'weeks'} left – for ${raceLabel(r)} at least ${d.minWeeks} make sense. Approach the goal rather easily.`));
    // rückwärts ab der Rennwoche: Tapering, spezifisch, Aufbau, Grundlage
    const seq = [].concat(Array(ph.base).fill('base'), Array(ph.build).fill('build'), Array(ph.spec).fill('spec'), Array(ph.taper).fill('taper'));
    for (let i = 0; i < avail; i++) {
      const w = addDays(rw, -7 * i), p = seq[seq.length - 1 - i];
      setW(w, { phase: p, target: r, k: p === 'taper' ? ph.taper - 1 - i : undefined });
    }
    setW(rw, { a: r });
    last = r;
  }
  // Basis-Wochen: Ziel ist das nächste A-Rennen
  for (const x of weeks) if (!x.target) x.target = next.find(r => weekStart(r.date) >= x.week) || next.at(-1);
  // Gemeinsamer Block: Wochen im eigentlichen Vorbereitungsfenster des späteren Rennens, die noch dem früheren gehören
  // (Grundlage, Aufbau, spezifisch – nicht Tapering oder Erholung), bereiten das spätere mit vor
  // Nicht in Wochen eines Rennens, das selbst nur einen gekürzten Block hat – dessen wenige Wochen gehören ihm
  const mixed = new Set(mix.map(m => m.r));
  for (const { r } of mix) {
    const ph = D(r.dist).phases, rw = weekStart(r.date), from = addDays(rw, -7 * (ph.base + ph.build + ph.spec + ph.taper - 1));
    for (const x of weeks) if (!x.with && x.week >= from && x.week < rw && x.target !== r && !mixed.has(x.target) && ['base', 'build', 'spec'].includes(x.phase)) x.with = r;
  }
  for (const { r, last, gap, avail } of mix) {
    const wk = n => n === 1 ? T('1 Woche', '1 week') : T(`${n} Wochen`, `${n} weeks`), n = weeks.filter(x => x.with === r && mixFor(x)).length;
    if (planKey(r) === planKey(last)) note.push(T(`${r.name} kommt ${gap} Wochen nach ${last.name}: Die Vorbereitung auf ${last.name} zählt auch für ${r.name}. Danach Erholung und ${wk(avail)} gezielt für ${r.name}.`, `${r.name} comes ${gap} weeks after ${last.name}: the preparation for ${last.name} also counts for ${r.name}. Then recovery and ${wk(avail)} targeted at ${r.name}.`));
    else if (n) note.push(T(`${r.name} kommt ${gap} Wochen nach ${last.name}: Der Plan bereitet beide zusammen vor. Vorher gilt jede zweite Qualitätseinheit schon ${r.name} (${n} × ⇄ im Saisonplan), Longrun und Wochen-km richten sich nach dem längeren Rennen. Nach der Erholung bleiben ${wk(avail)} gezielt für ${r.name}.`, `${r.name} comes ${gap} weeks after ${last.name}: the plan prepares both together. Before that every second quality session is already for ${r.name} (${n} × ⇄ in the season plan), long run and weekly km follow the longer race. After recovery ${wk(avail)} remain targeted at ${r.name}.`));
    else warn.push(T(`${r.name} kommt ${gap} Wochen nach ${last.name}: Nach der Erholung bleiben nur ${wk(avail)} für ${r.name}, davor ist kein Platz für eigene Einheiten. Besser eines der Rennen als B-Rennen eintragen – dann bekommt das andere einen richtigen Block.`, `${r.name} comes ${gap} weeks after ${last.name}: after recovery only ${wk(avail)} remain for ${r.name}, before that there is no room for its own sessions. Better enter one of the races as a B race – then the other gets a proper block.`));
  }
  for (const r of races.filter(x => x.prio === 'B' || (planPrio(x) === 'M' && inABlock(x)))) { const i = idx(weekStart(r.date)); if (i >= 0 && i < n) weeks[i].b.push(r); }

  // Vorwärts: Longrun (L) und Wochen-km (W) mit höchstens +10 % pro Woche und Entlastung nach drei Aufbauwochen
  const R = longestIn(today), Ld = loadFor(start);
  let L = opt.L0 !== undefined ? opt.L0 : R ? R.km : null, W = opt.W0 !== undefined ? opt.W0 : Ld.avg;
  // Aufbauwochen zählen ab der letzten tatsächlichen Entlastung (aus den eingetragenen Läufen), nicht ab heute
  let streak = opt.streak !== undefined ? opt.streak : buildStreak(start), peakL = L, peakW = W;
  const hold = start === weekStart(localDay()) && (painHold() || (!!sickState() && sickState().level !== 'upper')) ? 2 : 0; // Schmerz-Check gelb/rot, krank oder Bein verletzt: nicht steigern
  const grow = (v, cap) => v === null ? null : v >= cap ? v : Math.min(cap, v * (1 + SEASON.grow));
  weeks.forEach((x, i) => {
    const d = D(x.target.dist), p = x.phase, nextPh = weeks[i + 1] && weeks[i + 1].phase;
    if (p === 'recover') {
      const f = D(x.target.dist).recover[x.k];
      x.long = peakL === null || !f.long ? null : peakL * f.long; x.km = peakW === null ? null : peakW * f.wk;
      x.noLong = !f.long; if (x.long !== null) L = x.long; if (x.km !== null) W = x.km; streak = 0; return;
    }
    if (p === 'taper') {
      if (x.k === 0 || peakL === null) { peakL = L; peakW = W; }
      const f = d.taper[x.k];
      // Rennwoche (ab 1.15): wk gilt fürs Training ohne das Rennen, die Renn-km kommen dazu – vorher stand beim Marathon „Woche 25 km“
      x.long = L === null || !f.long ? null : peakL * f.long; x.km = W === null ? null : peakW * f.wk + (x.a ? raceKm(x.a) : 0); streak = 0; return;
    }
    const pk = bothPeaks(x), share = SEASON.cap[p], capL = Math.max(8, pk.long * share), capW = Math.max(15, pk.week * share);
    // laufende Woche schon normal gelaufen (über 90 % der Wochen-km, SEASON.cutDone)? Dann zählt sie als Aufbau, die Entlastung kommt nächste Woche
    const doneNormal = i === 0 && W !== null && Ld.cur !== null && Ld.cur > W * SEASON.cutDone;
    if (streak >= SEASON.cutEvery && nextPh !== 'taper' && !doneNormal) {
      x.cut = true; x.cutAfter = streak; streak = 0;
      x.long = L === null ? null : L * SEASON.cutLong; x.km = W === null ? null : W * SEASON.cutWeek; return;
    }
    if (i < hold) { x.long = L; x.km = W; x.painHold = true; streak++; peakL = L; peakW = W; return; }
    const Ln = grow(L, capL); W = grow(W, capW);
    // Longrun höchstens halb so lang wie die Woche (ab 1.15) – sonst bleibt für Qualität und lockere Läufe kaum etwas; wächst dann mit der Woche
    const capShare = W === null ? null : Math.max(8, W * SEASON.longShare); // bis 8 km darf er auch bei kleinem Umfang wachsen
    L = Ln !== null && capShare !== null && Ln > capShare ? Math.max(L, capShare) : Ln;
    x.long = L; x.km = W; streak++; peakL = L; peakW = W;
  });
  // B-Rennen: ersetzt die Qualitätseinheit, ab Halbmarathon bzw. ab 80 % des geplanten Longruns auch den Longrun, und zählt in die Wochen-km
  for (const x of weeks) for (const b of x.b) {
    if (x.a) continue;
    const bk = raceKm(b), planned = x.long;
    x.bRace = b;
    x.bLong = b.dist === 'hm' || b.dist === 'marathon' || (planned !== null && planned !== undefined && bk >= planned * 0.8);
    // ersetzt das Rennen den Longrun: Rennen + übrige Läufe; sonst ersetzt es nur die Qualität: mindestens Rennen + Longrun
    if (x.km !== null && x.km !== undefined) x.km = Math.max(x.km, x.bLong ? bk + Math.max(0, x.km - (planned || 0)) : bk + (planned || 0));
    if (planned && bk > planned * (1 + SEASON.grow)) {
      x.bSpike = Math.round(planned);
      warn.push(T(`${b.name} (${raceLabel(b)}): deutlich länger als dein Longrun zu der Zeit (ca. ${Math.round(planned)} km). Locker laufen, nicht auf Zeit – und die Longruns davor möglichst heranführen.`, `${b.name} (${raceLabel(b)}): clearly longer than your long run at that time (about ${Math.round(planned)} km). Run it easy, not for time – and build the long runs up to it if possible.`));
    }
  }
  // B-Rennen im A-Block: Woche davor etwas weniger (Longrun ca. 75 %, Wochen-km ca. 85 %), ab 15 km danach eine lockere Woche
  // (keine Qualität, Longrun ca. 60 %, Wochen-km ca. 70 %). Im Tapering oder in der Erholung des A-Rennens nur locker mit.
  const free = y => y && !y.a && !y.b.length && ['basis', 'base', 'build', 'spec'].includes(y.phase);
  weeks.forEach((x, i) => {
    const m = x.b.find(b => planPrio(b) === 'M'); if (!m || x.a || x.bSpike || ['taper', 'recover'].includes(x.phase)) return;
    x.mRace = m;
    const pre = weeks[i - 1], post = weeks[i + 1];
    if (free(pre)) { pre.mPre = m; if (pre.long) pre.long *= 0.75; if (pre.km) pre.km *= 0.85; }
    if (free(post) && raceKm(m) >= 15) { post.mPost = m; if (post.long) post.long *= 0.6; if (post.km) post.km *= 0.7; }
  });
  // Machbarkeit: erreicht der Longrun vor dem Tapering das Ziel?
  for (const r of next) {
    const pk = peaks(r), i0 = weeks.findIndex(x => x.target === r && x.phase === 'taper');
    // Rennen dicht nach einem anderen: dessen Block und das Rennen selbst zählen mit – die Ausdauer ist ja schon da
    const m = mix.find(c => c.r === r), mine = x => x.target === r || x.with === r || (m && x.target === m.last);
    const longs = weeks.slice(0, i0 < 0 ? 0 : i0).filter(x => mine(x) && x.long !== null && x.long !== undefined).map(x => x.long);
    const pre = longs.length ? { long: Math.max(...longs, m ? raceKm(m.last) : 0) } : null;
    if (pre && pre.long < pk.long * 0.9) warn.push(T(`${r.name}: Mit +10 % pro Woche schaffst du bis zum Tapering einen Longrun von etwa ${Math.round(pre.long)} km – das Ziel sind ${pk.long} km. Mehr Vorlauf einplanen oder das Ziel locker angehen.`, `${r.name}: with +10 % per week you reach a long run of about ${Math.round(pre.long)} km by the taper – the target is ${pk.long} km. Plan more lead time or approach the goal easily.`));
  }
  markTests(weeks, today);
  return { weeks, warn, note, races: next, hasData: L !== null || W !== null, start };
}
const phaseKey = x => x.cut ? 'cut' : x.phase;
/* Aufklappbare Bereiche (Akkordeon): je Gruppe (data-acc) ist höchstens einer offen; welcher, merkt sich das Gerät.
   Zugeklappt wird nur Nachschlagewissen und selten Genutztes – was man jedes Mal braucht, bleibt sichtbar. */
let sectState = load(KEYS.sections, {}); if (!isObj(sectState)) sectState = {};
const sectOpen = (acc, id, def = false) => Object.prototype.hasOwnProperty.call(sectState, acc) ? sectState[acc] === id : def;
const sectHtml = (acc, id, icon, color, title, sub, body, def = false) => `<details class="sect" data-acc="${acc}" id="${id}"${sectOpen(acc, id, def) ? ' open' : ''}><summary class="row"><span class="icon" style="background:${color}">${icon}</span><span class="txt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="chev"></span></summary><div class="sectbody">${body}</div></details>`;
function applySections() { document.querySelectorAll('details.sect[data-acc]').forEach(d => { const o = sectOpen(d.dataset.acc, d.id, d.hasAttribute('data-default-open')); if (d.open !== o) d.open = o; }); }
/* Trainingstempos aus der besten Leistung der letzten 12 Monate (Bestzeiten): per Riegel auf 10 km umgerechnet.
   Locker = 10-km-Pace + 60–90 s, Schwelle = Renntempo 15 km bis HM, Intervall ≈ 5-km-Renntempo, Marathontempo per Riegel. */
// Aktuelle Form: das neueste Ergebnis, solange es höchstens 3 % langsamer ist als das beste der letzten 12 Monate – sonst das beste
const FORM_TOLERANCE = 0.03, TEST_EVERY_DAYS = 56;
function fitnessRef(today = localDay()) {
  const from = addDays(today, -365), list = [];
  for (const r of results) {
    if (r.date < from || r.date > today || r.trail) continue; // Trail-Zeiten sagen nichts über das Tempo auf der Straße
    const km = groupKm(resultGroup(r)); if (!(km >= 3 && km <= 43)) continue;
    list.push({ t10: riegel(r.time, km, 10), r, km });
  }
  if (!list.length) return null;
  const best = list.reduce((a, b) => b.t10 < a.t10 ? b : a), newest = list.reduce((a, b) => b.r.date > a.r.date ? b : a);
  const ref = newest.t10 <= best.t10 * (1 + FORM_TOLERANCE) ? newest : best;
  return Object.assign({}, ref, { newest: newest.r.date, stale: newest.r.date < addDays(today, -TEST_EVERY_DAYS) });
}
/* Testläufe: Ist das letzte Ergebnis oder Rennen 8 Wochen her (oder gibt es noch keins), wird in der nächsten passenden Woche
   (Basis, Grundlage, Aufbau; keine Entlastungs- oder Rennwoche) die Qualitätseinheit zum 5-km-Testlauf. Danach wieder 8 Wochen. */
// Einen Testlauf gibt es nur, wenn 5 km schon machbar sind: in der laufenden Woche, wenn der längste Lauf der letzten 30 Tage
// mindestens 5 km war, danach, wenn der geplante Longrun der Woche mindestens 5 km lang ist. Im Lauf-Einstieg nie.
const TEST_MIN_KM = 5;
function markTests(weeks, today = localDay()) {
  if (runnerLevel() === 'beginner') return;
  // Nur eingetragene Ergebnisse zählen; ein vergangenes Rennen ohne Ergebnis ändert die Tempos nicht. Geplante Rennen zählen als künftiger Wert.
  let last = results.filter(r => !r.trail).map(r => r.date).filter(d => d <= today).sort().at(-1) || null;
  const R = longestIn(today), ready = (x, i) => i === 0 ? !!R && R.km >= TEST_MIN_KM : typeof x.long === 'number' && x.long >= TEST_MIN_KM - 1e-9;
  weeks.forEach((x, i) => {
    if (x.a || x.b.length) { last = x.week; return; }
    const due = !last || x.week >= weekStart(addDays(last, TEST_EVERY_DAYS));
    if (due && ['basis', 'base', 'build'].includes(x.phase) && !x.cut && ready(x, i)) { x.test = true; last = x.week; }
  });
}
const r5 = v => Math.round(v / 5) * 5;
const EASY_ADAPT = { step: 10, back: 5, minKm: 3, maxShift: 30 }, EASY_KINDS = ['easy', 'long', 'group'];
// Toleranz lockerer Läufe: bis 5 s/km schneller bzw. 2 bpm über der Zone zählt noch als im Bereich – fürs Nachrücken und für die Auswertung
const RUN_TOL = { pace: 5, hr: 2 };
function trainingPaces(today = localDay()) {
  const ref = fitnessRef(today); if (!ref) return null;
  const at = d => riegel(ref.t10, 10, d) / d, p10 = ref.t10 / 10, base = [r5(p10 + 60), r5(p10 + 90)], adapt = easyFromRuns(ref, base, today);
  return { ref, easy: adapt ? adapt.easy : base, easyBase: base, adapt, marathon: at(42.195), threshold: [r5(at(15)), r5(at(21.0975))], interval: at(5) };
}
/* Lockeres Tempo folgt deinen Läufen – in beide Richtungen, langsam, Schritt für Schritt. Es zählen lockere Läufe (locker, Longrun,
   Laufgruppe; ab 3 km, mit Zeit und Ø-Puls) seit dem letzten Ergebnis, der Reihe nach:
   - Puls in Zone 2 (oder darunter) und schneller als der Bereich → 10 s/km schneller, nie schneller als tatsächlich gelaufen.
   - Puls in Zone 2 und langsamer als der Bereich → 10 s/km langsamer, nie langsamer als tatsächlich gelaufen.
     (Puls unter Zone 2 und langsam heißt nur: ganz ruhig gelaufen – das ändert nichts.)
   - Puls über Zone 2, obwohl im Bereich oder langsamer gelaufen → 5 s/km langsamer. War der Lauf zu schnell, ändert das nichts (zu schnell gelaufen).
   Insgesamt höchstens 30 s/km schneller oder langsamer als aus der Bestzeit (mehr spricht eher für falsch eingetragene Pulswerte).
   Beispiele: 6:00–6:30, Lauf in 5:50 mit Puls in Zone 2 → 5:50–6:20. Dreimal 7:10 mit Puls in Zone 2 → 6:10, 6:20, 6:30 → 6:30–7:00.
   Nur das lockere Tempo: Schwelle, Intervall und Renntempo bleiben bei der Bestzeit – die misst der Testlauf, nicht der Puls beim lockeren Laufen.
   Abgeleitet, nicht gespeichert: Mit einem neuen Ergebnis beginnt es wieder bei der Bestzeit. */
function easyFromRuns(ref, base, today) {
  const z = profile.hr.z; if (!z) return null;
  const w = base[1] - base[0], min = base[0] - EASY_ADAPT.maxShift, max = base[0] + EASY_ADAPT.maxShift;
  let lo = base[0], up = 0, down = 0;
  for (const r of runLog) {
    if (r.date <= ref.r.date || r.date > today || !EASY_KINDS.includes(r.kind) || !r.sec || !r.hr || r.km < EASY_ADAPT.minKm) continue;
    const pace = r.sec / r.km, high = r.hr > z[2] + 1, inZone = !high && r.hr >= z[1];
    let n = lo;
    if (high) { if (pace >= lo - RUN_TOL.pace) n = Math.min(lo + EASY_ADAPT.back, max); }
    else if (pace < lo - RUN_TOL.pace) n = Math.max(lo - EASY_ADAPT.step, r5(pace), min);
    else if (inZone && pace > lo + w + 5) n = Math.min(lo + EASY_ADAPT.step, r5(pace) - w, max);
    if (n < lo) up++; else if (n > lo) down++;
    lo = n;
  }
  return lo !== base[0] ? { easy: [lo, lo + w], shift: base[0] - lo, up, down } : null;
}
const paceRange = ([a, b]) => `${hms(a)}–${hms(b)} /km`;
// Renntempo aus der aktuellen Form; nur ohne jedes Ergebnis als Notlösung aus der Zielzeit
// Pace Race: das Level-Tempo (Zeitlimit der Zielrunde), aber nie schneller als das aktuelle 5-km-Tempo – wie sonst: Tempo aus der Form
const racePace = r => {
  const tp = trainingPaces(), g = raceGoal(r);
  if (r.fmt === 'pace') return tp ? Math.max(paceCut(r.km), riegel(tp.ref.t10, 10, 5) / 5) : paceCut(r.km);
  return tp ? riegel(tp.ref.t10, 10, raceKm(r)) / raceKm(r) : g ? g / raceKm(r) : null;
};
// Wie weit bzw. bis zu welchem Level die aktuelle Form etwa reicht (null ohne Ergebnis)
function formReach(fmt) {
  const tp = trainingPaces(); if (!tp) return null;
  if (fmt === 'pace') { const p5 = riegel(tp.ref.t10, 10, 5) / 5; let n = 0; while (n < PACE_RACE.levels && paceCut(n + 1) >= p5) n++; return { level: n, p5, ref: tp.ref }; }
  // Strecke, auf der die Riegel-Prognose so lang dauert wie das Catcher Car bis dorthin (Halbierung, vorne ist man schneller als das Auto)
  let lo = 0.5, hi = 150;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (riegel(tp.ref.t10, 10, m) <= carTime(m)) lo = m; else hi = m; }
  return { km: lo, ref: tp.ref };
}
// Bei Tempo-Abschnitten das Renntempo dahinterschreiben, bei Schwelle den Schwellenbereich aus der Bestzeit
const withPace = (txt, r) => {
  const p = /tempo|pace/i.test(txt) ? racePace(r) : null, tp = /Schwelle|threshold/i.test(txt) ? trainingPaces() : null;
  return txt + (p ? ` (${hms(p)} /km)` : '') + (tp ? ` (${paceRange(tp.threshold)})` : '');
};
// Lockere Einheiten: Bereich aus der Bestzeit anhängen
const easyPace = () => { const tp = trainingPaces(); return tp ? ` · ${paceRange(tp.easy)}` : ''; };
// Rennen der letzten 3 Wochen ohne eingetragenes Ergebnis: daran erinnern, damit die Tempos aktuell werden
function missingResultHint() {
  const today = localDay(), r = races.filter(x => x.date <= today && x.date >= addDays(today, -21) && x.fmt !== 'pace' && !x.dns && !results.some(e => e.race === x.id || (e.date === x.date && Math.abs((e.km || 0) - raceKm(x)) < 0.5))).at(-1);
  return r ? `<div class="alert">${T(`Wie lief <b>${esc(r.name)}</b>? Ergebnis unter <b>Bestzeiten</b> eintragen („Aus deinen Rennen übernehmen“) – dann passen die Tempos.`, `How did <b>${esc(r.name)}</b> go? Enter the result under <b>Best times</b> (“Take from your races”) – then the paces fit.`)}</div>` : '';
}
function renderPaces() {
  const tp = trainingPaces();
  if (!tp) return `<div class="header">${T('Trainingstempos', 'Training paces')}</div>${missingResultHint()}<div class="group"><div class="row"><span class="txt"><small>${T('Unter <b>Bestzeiten</b> ein Ergebnis der letzten 12 Monate eintragen (3 bis 42 km) – dann stehen hier deine Tempos für locker, Schwelle, Intervall und Marathon.', 'Enter a result from the last 12 months under <b>Best times</b> (3 to 42 km) – then your paces for easy, threshold, intervals and marathon appear here.')}</small></span></div></div>`;
  const r = tp.ref.r, stale = missingResultHint() || (tp.ref.stale ? `<div class="alert due">${T(`Letztes Ergebnis vom ${dateGerman(tp.ref.newest)} – Zeit für einen Testlauf (5 km) oder ein B-Rennen. Danach unter <b>Bestzeiten</b> eintragen, dann passen die Tempos wieder.`, `Last result from ${dateGerman(tp.ref.newest)} – time for a time trial (5 km) or a B race. Then enter it under <b>Best times</b> so the paces fit again.`)}</div>` : ''), rows = [[T('Locker & Longrun', 'Easy & long run'), paceRange(tp.easy), tp.adapt ? (tp.adapt.shift > 0 ? T(`an deine Läufe angepasst: ${tp.adapt.shift} s/km schneller als aus der Bestzeit (${paceRange(tp.easyBase)}), weil lockere Läufe mit Puls in Zone 2 schneller waren`, `adjusted to your runs: ${tp.adapt.shift} s/km faster than from your best time (${paceRange(tp.easyBase)}), because easy runs were faster with HR in zone 2`) : T(`an deine Läufe angepasst: ${-tp.adapt.shift} s/km langsamer als aus der Bestzeit (${paceRange(tp.easyBase)}), weil der Puls in Zone 2 erst bei langsamerem Tempo lag`, `adjusted to your runs: ${-tp.adapt.shift} s/km slower than from your best time (${paceRange(tp.easyBase)}), because your HR only stayed in zone 2 at a slower pace`)) : T('Gesprächstempo, Zone 2', 'conversational, zone 2')],
    [T('Marathontempo', 'Marathon pace'), hms(tp.marathon) + ' /km', T('lange Abschnitte im Marathonblock', 'long segments in a marathon block')],
    [T('Schwelle', 'Threshold'), paceRange(tp.threshold), T('kontrolliert hart, etwa eine Stunde haltbar', 'controlled hard, sustainable for about an hour')],
    [T('Intervall', 'Intervals'), '≈ ' + hms(tp.interval) + ' /km', T('etwa 5-km-Renntempo, 400–1000 m', 'about 5 km race pace, 400–1000 m')]];
  const mmss = v => hms(v), sum = `${T('locker', 'easy')} ${mmss(tp.easy[0])}–${mmss(tp.easy[1])} · ${T('Schwelle', 'threshold')} ${mmss(tp.threshold[0])}–${mmss(tp.threshold[1])} /km`;
  return `${stale}<div class="group sectgroup">${sectHtml('runplan', 'sect-paces', '⏱', 'var(--accent)', T('Trainingstempos', 'Training paces'), sum, `<div id="planpaces">${rows.map(([n, v, d]) => `<div class="row"><span class="txt"><b>${esc(n)}</b><small>${esc(d)}</small></span><span class="val">${esc(v)}</span></div>`).join('')}</div>
    <p class="footer">${T(`Aus deinem Ergebnis ${esc(groupLabel(resultGroup(r)))} in ${hms(r.time)} am ${dateGerman(r.date)}, mit Riegel umgerechnet. Es zählt das neueste Ergebnis, solange es höchstens 3 % langsamer ist als dein bestes der letzten 12 Monate – so werden die Tempos mit jedem Testlauf oder Rennen aktuell, nicht aus der Zielzeit. Richtwerte – bei Hitze, Wind, Hügeln oder müden Beinen langsamer.`, `From your result ${esc(groupLabel(resultGroup(r)))} in ${hms(r.time)} on ${dateGerman(r.date)}, converted with Riegel. Your newest result counts as long as it is at most 3 % slower than your best of the last 12 months – so the paces follow every time trial or race, not the goal time. Guidelines – slower in heat, wind, hills or with tired legs.`)}</p>`)}</div>`;
}
// Gemeinsamer Block: in geraden Kalenderwochen gilt die Qualitätseinheit dem späteren Rennen – nur, wenn es andere Einheiten hat
// Wochenwechsel A/B und „jede dritte Woche“ (ab 1.15): fortlaufend gezählt statt nach Kalenderwoche – sonst kommt nach KW 53 (z. B. 2026)
// in KW 1 dieselbe Einheit noch einmal. Gezählt ab KW 1/2026, damit 2026 alles bleibt, wie es war.
const weekNo = w => weeksBetween('2025-12-29', w) + 1;
const mixFor = x => x.with && planKey(x.with) !== planKey(x.target) && !(weekNo(x.week) % 2) ? x.with : null;
// Entlastungswoche: etwa ein Drittel weniger Wiederholungen bei gleichem Tempo (5 × 1 km → 3 × 1 km), mindestens 2; Bereiche ganz (8–10 × → 5–7 ×); ohne „n ×“ null (dann nur „kürzer“)
function fewerReps(txt) {
  const m = txt.match(/(?:(\d{1,2})–)?(\d{1,2})\s*×/); if (!m) return null;
  const cut = v => Math.max(2, Math.round(v * SEASON.cutReps)), lo = m[1] ? Number(m[1]) : null, n = Number(m[2]), k = cut(n); if (k >= n) return null;
  return { txt: txt.replace(m[0], `${lo && cut(lo) < k ? `${cut(lo)}–` : ''}${k} ×`), n: lo ? `${lo}–${n}` : n };
}
function weekKey(x, alt = false) {
  const odd = weekNo(x.week) % 2, mix = mixFor(x), r = mix || x.target;
  const t = SEASON.key[x.phase] || SEASON.key.basis, list = t[planKey(r)] || t[r.dist] || t.all;
  // im gemeinsamen Block: ungerade KW die erste Einheit fürs aktuelle Ziel, gerade KW die erste fürs spätere Rennen
  // alt: zweite Qualität der Woche – die jeweils andere Einheit des Paars
  // jede dritte KW in Grundlage und Aufbau: schnelle Intervalle statt Schwelle (SEASON.vo2) – nur die erste Qualität, nicht im gemeinsamen Block
  const vo2 = !mix && !alt && SEASON.vo2[x.phase] && weekNo(x.week) % SEASON.vo2.every === 0 ? SEASON.vo2[x.phase] : null;
  const txt = vo2 || (mix ? list[alt ? 1 : 0] : list[(odd ? 0 : 1) ^ (alt ? 1 : 0)]), tp = /^(Intervall|Intervals):/.test(txt) ? trainingPaces() : null;
  const less = x.cut ? fewerReps(txt) : null;
  return (x.cut ? T('kürzer: ', 'shorter: ') : '') + withPace(less ? less.txt : txt, r) + (less ? T(` – statt ${less.n} ×`, ` – instead of ${less.n} ×`) : '') + (tp ? ` (≈ ${hms(tp.interval)} /km)` : '') + (x.phase === 'recover' ? easyPace() : '') + (mix ? T(` · für ${mix.name}`, ` · for ${mix.name}`) : '');
}
/* Schlüssel-Longruns vor Halbmarathon und Marathon (ab 1.14, nach einem Video zum Sub-4-Marathon): jeder zweite Longrun bleibt locker,
   dazwischen drei Formen mit Renntempo – Wechsel-km, Sandwich und zuletzt die Generalprobe. Die km im Renntempo richten sich nach dem
   Longrun der Woche, und der folgt deinem Trainingsstand (Longruns der letzten Wochen, Entlastung, selbst gesetzte km): kürzerer Longrun →
   kürzere Abschnitte. Gezählt ab der letzten Woche vor dem Tapering: 1 = Generalprobe, 3 = Sandwich, 5 = Wechsel-km; 2 und 4 locker.
   Video-Werte beim Marathon: 20 km mit 8 × 1 km, 24 km mit 2 × 5 km, 26 km mit 2 × 8 km. Beim HM kürzer, weil das Tempo härter ist. */
const KEY_LONG = { hm: { alt: 6, sand: [0.15, 4], probe: [0.25, 5] }, marathon: { alt: 8, sand: [5 / 24, 6], probe: [8 / 26, 10] } };
function keyLong(x) {
  const r = x.target, k = r && !r.fmt && !r.trail && !x.with && KEY_LONG[r.dist], L = kmRound(longSet[x.week] || x.long);
  if (!k || !L || !['spec', 'build'].includes(x.phase)) return null;
  const n = weeksBetween(x.week, weekStart(r.date)) + 1 - SEASON.dist[r.dist].phases.taper, rp = r.dist === 'hm' ? T('HM-Tempo', 'half marathon pace') : T('Marathontempo', 'marathon pace');
  if (x.phase === 'spec' && n % 2 === 0) return T('komplett locker in Zone 2 – jeder zweite Longrun bleibt locker', 'completely easy in zone 2 – every other long run stays easy');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), w = L >= 16 ? 4 : 3;
  if (n === 1) { let b = clamp(Math.round(L * k.probe[0]), 3, k.probe[1]); while (b > 3 && L - 2 * b - 2 < w) b--; if (L - 2 * b - 2 < 2) return null;
    return T(`Generalprobe: ${w} km einlaufen, dann 2 × ${b} km im ${rp} mit 2 km locker dazwischen, Rest locker – Schuhe, Frühstück und Verpflegung wie im Rennen`, `Dress rehearsal: ${w} km warm-up, then 2 × ${b} km at ${rp} with 2 km easy in between, rest easy – shoes, breakfast and fuelling as on race day`); }
  if (n === 3) { const b = clamp(Math.round(L * k.sand[0]), 2, k.sand[1]); if (L - 2 * b < 4) return null;
    return T(`Sandwich: die ersten ${b} km im ${rp}, dann locker, die letzten ${b} km wieder im ${rp} – erst frische, dann müde Beine`, `Sandwich: the first ${b} km at ${rp}, then easy, the last ${b} km at ${rp} again – fresh legs first, then tired legs`); }
  if (n === 5) { const m = Math.min(k.alt, Math.floor((L - w) / 2)); if (m < 3) return null;
    return T(`Wechsel-km: ${w} km einlaufen, dann ${m} × 1 km im ${rp}, dazwischen je 1 km locker, Rest locker`, `Alternating km: ${w} km warm-up, then ${m} × 1 km at ${rp}, 1 km easy between each, rest easy`); }
  return null;
}
function weekLongNote(x) { const s = weekLongNoteBase(x), g = gelTest(x); return g ? (s ? `${s} · ${g}` : g) : s; }
function weekLongNoteBase(x) {
  if (x.a) return T('kein Longrun – Rennwoche', 'no long run – race week');
  if (x.bLong) return T(`${x.bRace.name} ersetzt den Longrun`, `${x.bRace.name} replaces the long run`);
  if (x.noLong) return T('kein Longrun', 'no long run');
  if (x.mPost) return hrize(T(`kürzer und locker – Erholung nach ${x.mPost.name}`, `shorter and easy – recovery after ${x.mPost.name}`)) + easyPace();
  const key = !x.mPre && keyLong(x);
  if (key) return hrize(withPace(key, x.target)) + easyPace();
  const t = SEASON.long[x.phase];
  if (x.mPre) return T(`etwas kürzer – nächste Woche ${x.mPre.name}. `, `a little shorter – ${x.mPre.name} next week. `) + hrize(withPace(typeof t === 'string' ? t : t[planKey(x.target)] || t[x.target.dist], x.target)) + easyPace(); return hrize(withPace(typeof t === 'string' ? t : t[planKey(x.target)] || t[x.target.dist], x.target)) + easyPace();
}
// Fester Kraft-Plan eines Wochentags (nur, wenn die Geräte dafür eingetragen sind), sonst null
// Im Urlaub ist jeder Krafttag ein Hotel-Tag (auch ein Kurs-Tag); „Gym/Kurs“ hat keinen App-Plan
// „wechselnd“ (ab 1.13) braucht das Datum: dann kommt der Plan dran, der am längsten her ist
const dayPlan = (d, date) => { const day = date || addDays(weekStart(localDay()), dayIdx(d)); return sickPlan(dayPlanBase(d, day), day); };
// ab 1.16: krank → kein Plan; Bein verletzt → ohne Beine; Oberkörper verletzt → Miniband (falls vorhanden); erkältet oder Wiedereinstieg → leicht
function sickPlan(pk, day) {
  const st = pk ? sickState(day) : null; if (!st) return pk;
  if (st.phase === 'sick' && st.level === 'body') return null;
  if (st.phase === 'sick' && st.level === 'leg') return NO_LEGS.includes(pk) ? pk : NO_LEGS.find(k => planOwned(k)) || null;
  if (st.phase === 'sick' && st.level === 'upper') return planOwned('mini') ? 'mini' : pk;
  return LIGHT_PLANS.includes(pk) ? pk : LIGHT_PLANS.find(k => planOwned(k)) || pk;
}
const dayPlanBase = (d, day) => {
  if (vacation()) return 'hotel'; const pk = profile.week.strengthPlan[d];
  if (pk === 'rot') return rotPlan(day);
  if (!(pk && PLANS[pk] && planOwned(pk))) return null;
  // ab 1.15: in Tapering, Rennwoche und erster Erholungswoche auch feste Beinpläne gegen einen Plan ohne Beine tauschen
  if (!NO_LEGS.includes(pk) && pk !== 'mini' && legsRest(weekOf(day))) return NO_LEGS.find(k => planOwned(k)) || pk;
  return pk;
};
/* Krafttage „wechselnd“: alle Pläne, die du machen kannst, der Reihe nach – an jedem dieser Tage der, der am längsten nicht dran war
   (nie gemacht zuerst, bei Gleichstand in der Reihenfolge der Reiter). Was du sonst trainierst, zählt mit; ein verpasster Plan bleibt vorne.
   Pläne, die an einem anderen Tag fest stehen, sind nicht dabei. Am Tag vor einer Qualität und an Tagen mit Qualität oder Longrun nur Pläne ohne schwere Beinarbeit.
   Ab heute werden die Wechseltage bis zum gefragten Datum durchgespielt; ist an einem Tag schon etwas eingetragen, gilt das. */
const rotPool = () => PLAN_ORDER.filter(pk => planOwned(pk) && !PLANS[pk].vacationOnly && !Object.values(profile.week.strengthPlan).includes(pk));
function rotLast(before) { const last = {}; for (const e of saved) if (e.date < before && !(last[e.plan] >= e.date)) last[e.plan] = e.date; return last; }
/* Phase einer Woche im Saisonplan – für Kraft reicht, was aus den Rennen folgt (Phase, Ziel, Rennwoche, Erholungswoche k).
   Einmal je Stand der Rennen und Tag gerechnet: dayPlan läuft für jeden Krafttag jeder Woche (Wochenplan, Kalender-Export). */
let phaseMemo = { key: '', S: null };
function weekOf(date) {
  const key = JSON.stringify([localDay(), races.map(r => [r.id, r.date, r.dist, r.prio, r.top, r.km, r.fmt])]);
  if (phaseMemo.key !== key) phaseMemo = { key, S: seasonPlan() };
  const wk = weekStart(date), x = phaseMemo.S.weeks.find(w => w.week === wk);
  if (x) return x;
  // nach dem letzten Rennen endet der Plan – die Erholungswochen gibt es trotzdem
  const r = planTargets().filter(t => weekStart(t.date) < wk).at(-1), k = r ? weeksBetween(weekStart(r.date), wk) - 1 : -1;
  return r && k < SEASON.dist[r.dist].recover.length ? { week: wk, phase: 'recover', k, target: r, b: [], a: null } : null;
}
// Kraft ohne schwere Beine: Tapering, Rennwoche und erste Woche nach einem A-Rennen (jedes Ziel des Plans)
const legsRest = x => !!x && mod('laufen') && (x.phase === 'taper' || !!x.a || (x.phase === 'recover' && x.k === 0));
/* Explizite Vorbereitung aufs Jahreshighlight (ab 1.14): In dessen Block wählt „wechselnd“ die Pläne nach der Phase statt nach „am längsten her“.
   Je Woche der Reihe nach aus der Liste der Phase (feste Pläne anderer Tage und fehlende Geräte fallen raus, was in der Woche schon gemacht
   ist, auch); an Tagen ohne schwere Beine der erste passende ohne Beinarbeit. Läufer-Kraft vorne, Konditionszirkel nur in der Grundlage. */
const PREP_PLANS = {
  base: ['run', 'wed', 'sun', 'amrap', 'mini', 'core'],      // Grundlage: Kraft aufbauen – Läufer, Ganzkörper, Oberkörper, ein Zirkel, Hüfte, Rumpf
  build: ['run', 'sun', 'mini', 'core', 'wed'],              // Aufbau: mehr km – Läufer-Kraft zuerst, Ganzkörper seltener
  spec: ['run', 'core', 'sun', 'sitcore'],                   // spezifisch: halten – die Härte kommt vom Laufen
  taper: ['sun', 'core', 'standcore'],                       // Tapering: ohne Beine
  race: ['office', 'standcore'],                             // Rennwoche: leicht, Haltung und Rumpf
  rec0: ['office', 'sun', 'core'],                           // erste Woche danach: ohne Beine
  recover: ['sun', 'wed', 'mini', 'core']                    // danach langsam wieder aufbauen
};
const prepKey = x => x.a ? 'race' : x.phase === 'recover' ? (x.k === 0 ? 'rec0' : 'recover') : PREP_PLANS[x.phase] ? x.phase : null;
const prepTop = x => !!x && mod('laufen') && !!x.target && isTop(x.target) && !!prepKey(x);
function prepWeek(x, noLegs) {
  // der eigene Plan fürs Highlight ersetzt „Läufer“
  const w = profile.week, pool = rotPool(), list = PREP_PLANS[prepKey(x)].map(pk => pk === 'run' && pool.includes('aa') ? 'aa' : pk).filter(pk => pool.includes(pk)), out = {};
  if (!list.length) return null;
  const today = localDay(), doneWeek = new Set(saved.filter(e => e.date >= x.week && e.date < addDays(x.week, 7) && e.date <= today).map(e => e.plan));
  let left = list.filter(pk => !doneWeek.has(pk)); if (!left.length) left = list.slice();
  for (const wd of WEEK_ORDER) {
    if (!strengthDays().includes(wd) || w.strengthPlan[wd] !== 'rot') continue;
    if (!left.length) left = list.slice();
    const easy = noLegs(wd, addDays(x.week, dayIdx(wd))) ? left.find(pk => NO_LEGS.includes(pk)) || list.find(pk => NO_LEGS.includes(pk)) : null, pk = easy || left[0];
    out[wd] = pk; left = left.filter(p => p !== pk);
  }
  return out;
}
function rotPlan(date) {
  const w = profile.week, pool = rotPool(), today = localDay(), start = date < today ? date : today, last = rotLast(start), prep = {};
  if (!pool.length) return null;
  const q = mod('laufen') ? [w.quality, ...w.extras.filter(e => e.type === 'quality').map(e => e.d)].filter(d => d !== null) : [];
  // ab 1.15 auch am Tag vor dem Longrun und direkt neben einem Kurs (Beine etwa 48 Std. Pause)
  const gymD = x => w.strength.includes(x) && !!gymOn(x);
  const noLegs = (wd, d) => q.includes(wd) || q.includes((wd + 1) % 7) || (mod('laufen') && (w.long === wd || w.long === (wd + 1) % 7)) || gymD((wd + 6) % 7) || gymD((wd + 1) % 7) || legsRest(weekOf(d));
  for (let d = start; ; d = addDays(d, 1)) {
    const wd = new Date(d + 'T12:00:00').getDay(), done = d <= today ? saved.filter(e => e.date === d).sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))) : [];
    let pk = null;
    if (strengthDays().includes(wd) && w.strengthPlan[wd] === 'rot') {
      const x = weekOf(d), wk = weekStart(d);
      if (prepTop(x) && !(wk in prep)) prep[wk] = prepWeek(x, noLegs);
      const easy = noLegs(wd, d) ? pool.filter(p => NO_LEGS.includes(p)) : [], cand = easy.length ? easy : pool;
      pk = done.length ? done[0].plan : prep[wk] && prep[wk][wd] ? prep[wk][wd] : cand.reduce((a, b) => (last[b] || '') < (last[a] || '') ? b : a);
      last[pk] = d;
    }
    for (const e of done) last[e.plan] = d;
    if (d >= date) return pk;
  }
}
const gymOn = d => !vacation() && profile.week.strengthPlan[d] === 'gym' ? (profile.week.gymNames[d] || T('Gym/Kurs', 'Gym/class')) : null;
// Kurse, die fast immer hart sind (ab 1.15): Hyrox, Blaze, Cyclone & Co. – beim Eintragen des Namens gleich „hart“, abwählbar.
// Zur Einordnung: im simulierten Hyrox-Rennen ca. 80 % der Zeit über 90 % HFmax (Brandt et al. 2025); Blaze mit Phasen in der roten Zone.
const HARD_GYM = /hyrox|blaze|cyclone|hiit|spinning|cycling|bootcamp|crossfit|tabata/i;
// harter Kurs am Vortag? (week: Wochenstart – ein heute getauschter Kurs zählt nicht)
const hardGymBefore = (d, week) => { const p = (d + 6) % 7, s = week ? daySwap[addDays(week, dayIdx(p))] : null; return gymOn(p) && profile.week.gymHard.includes(p) && !(s && s.from === 'strength-' + p) ? gymOn(p) : null; };
const strengthTitle = (d, date) => { const g = gymOn(d); if (g) return `${T('Kurs', 'Class')} · ${g}`; const pk = dayPlan(d, date); return pk ? `${T('Kraft', 'Strength')} · ${tr(PLANS[pk].tab)}` : T('Kraft', 'Strength'); };
// Einheiten der Woche auf die Tage aus dem Profil verteilt, Montag bis Sonntag
const dayIdx = d => WEEK_ORDER.indexOf(d);
/* Was ein B-Rennen in der Woche ersetzt und wie man es läuft – gemessen am A-Rennen des Blocks:
   deutlich kürzer (5/10 km im HM- oder Marathonblock) = Tempoeinheit, ab HM bzw. Longrun-Länge = Longrun, sonst Formtest.
   Erholung, Tapering oder deutlich länger als der Longrun: locker, nicht auf Zeit. */
function bRole(x) {
  const b = x.bRace, a = x.target;
  if (x.bSpike || x.phase === 'recover' || x.phase === 'taper') return T(' · locker, nicht auf Zeit', ' · easy, not for time');
  if (planPrio(b) === 'M') return x.bLong ? T(' · Zwischenziel – ersetzt Qualität und Longrun, voll laufen', ' · intermediate goal – replaces quality session and long run, race it') : T(' · Zwischenziel – ersetzt die Qualität, voll laufen', ' · intermediate goal – replaces the quality session, race it');
  const bk = raceKm(b), ak = a ? raceKm(a) : null, an = a ? a.name : '';
  if (b.fmt === 'pace') return T(' · ersetzt die Qualität – zählt wie eine Intervalleinheit', ' · replaces the quality session – counts like an interval session');
  const CAT = ['5k', '10k', 'hm', 'marathon'], cb = CAT.indexOf(distForKm(bk)), short = ak && cb <= 1 && cb < CAT.indexOf(distForKm(ak)); // 5/10 km vor einem längeren A-Rennen
  if (x.bLong) return short ? T(' · ersetzt Qualität und Longrun – als Tempoeinheit voll laufen', ' · replaces quality session and long run – race it as your speed session')
    : ak && bk < ak * 0.9 ? T(` · ersetzt Qualität und Longrun – als Formtest voll laufen oder im Renntempo für ${an}`, ` · replaces quality session and long run – race it as a fitness test or run it at race pace for ${an}`) : T(' · ersetzt Qualität und Longrun – voll laufen', ' · replaces quality session and long run – race it');
  if (short) return T(' · ersetzt die Qualität: deine Tempoeinheit der Woche – voll laufen', ' · replaces the quality session: your speed session of the week – race it');
  return T(' · ersetzt die Qualität – als Formtest voll laufen, danach passen deine Tempos', ' · replaces the quality session – race it as a fitness test, then your paces update');
}
// ab 1.16 krank/verletzt im Plan: Fieber/Körper → alles entfällt; Bein verletzt → Läufe entfallen (Ersatz ohne Laufen), Kurs eher auslassen;
// Oberkörper → Läufe bleiben; nur Hals oder Wiedereinstieg → locker, kurz, ohne Tempo, Kraft leicht, Kurs eher auslassen
function sickAdjust(it, st, gym) {
  if (!st || it.done || it.kind === 'race') return;
  const note = t => { it.detail = [it.detail, t].filter(Boolean).join(' · '); };
  if (st.phase === 'sick' && st.level === 'body') { it.skip = true; it.sick = true; return; }
  if (st.level === 'upper') { if (it.kind === 'strength' && gym) note(T('verletzt: nur, was die Stelle nicht belastet', 'injured: only what does not load the injured spot')); return; }
  if (st.phase === 'sick' && st.level === 'leg') { if (RUN(it)) { it.skip = true; it.injured = true; } else if (it.kind === 'strength' && gym) note(T('verletzt: Kurs lieber auslassen oder nur Oberkörper', 'injured: better skip the class or do upper body only')); return; }
  const sn = st.phase === 'sick' ? T('erkältet', 'a cold') : T('Wiedereinstieg', 'easing back in');
  if (['quality', 'quality2'].includes(it.kind)) Object.assign(it, { title: T('Locker laufen', 'Easy run'), detail: hrize(T(`locker, Zone 2, höchstens 30–40 Min. – ${sn}: kein Tempo`, `easy, Zone 2, at most 30–40 min – ${sn}: no speed`)), easy: true, sickEasy: true });
  else if (it.kind === 'long' && it.km) Object.assign(it, { km: Math.round(it.km * 2 / 3 * 2) / 2, title: T(`Longrun ca. ${kmText(Math.round(it.km * 2 / 3 * 2) / 2)} km`, `Long run approx. ${kmText(Math.round(it.km * 2 / 3 * 2) / 2)} km`), detail: hrize(T(`locker, Zone 2 – ${sn}: etwa zwei Drittel`, `easy, Zone 2 – ${sn}: about two thirds`)), sickEasy: true });
  else if (RUN(it)) note(T(`${sn}: locker und kurz`, `${sn}: easy and short`));
  else if (it.kind === 'strength' && gym) note(T(`${sn}: Kurs lieber auslassen oder nur locker mitmachen`, `${sn}: better skip the class or join in only lightly`));
}
function weekSchedule(x) {
  const w = profile.week, out = [], rd = x.a ? dayIdx(new Date(x.a.date + 'T12:00:00').getDay()) : 9;
  const add = (d, kind, title, detail, extra = {}) => out.push(Object.assign({ d, kind, title, detail, plan: kind === 'strength' ? dayPlan(d, addDays(x.week, dayIdx(d))) : null }, extra));
  const before = (d, gap = 1) => dayIdx(d) <= rd - gap;
  if (x.a) add(new Date(x.a.date + 'T12:00:00').getDay(), 'race', T(`Rennen: ${x.a.name}`, `Race: ${x.a.name}`), raceLabel(x.a) + goalLine(x.a), { warm: x.a.dist });
  if (x.bRace) add(new Date(x.bRace.date + 'T12:00:00').getDay(), 'brace', T(`${prioText(planPrio(x.bRace))}-Rennen: ${x.bRace.name}`, `${prioText(planPrio(x.bRace))} race: ${x.bRace.name}`), raceLabel(x.bRace) + goalLine(x.bRace) + bRole(x), { warm: x.bRace.dist });
  const hg = w.quality !== null && x.phase !== 'recover' ? hardGymBefore(w.quality, x.week) : null;
  const pr = x.week === weekStart(localDay()) && (painStatus() || {}).level === 'red';
  if (pr && w.quality !== null && (!x.a || before(w.quality, 2)) && !x.bRace) add(w.quality, 'quality', T('Locker laufen', 'Easy run'), hrize(T('locker, Zone 2 – Schmerz-Check rot: kein Tempo', 'easy, Zone 2 – pain check red: no speed')) + easyPace(), { easy: true });
  else if (hg && (!x.a || before(w.quality, 2)) && !x.bRace) add(w.quality, 'quality', T('Locker laufen', 'Easy run'), hrize(T(`locker, Zone 2 – gestern ${hg} (hart), daher heute keine Qualität`, `easy, Zone 2 – ${hg} yesterday (hard), so no quality today`)) + easyPace(), { easy: true, afterHard: hg });
  else if (w.quality !== null && (!x.a || before(w.quality, 2)) && !x.bRace) add(w.quality, 'quality', x.phase === 'recover' || x.mPost ? T('Locker laufen', 'Easy run') : x.test ? T('Testlauf 5 km', 'Time trial 5 km') : T('Qualität', 'Quality'), x.mPost ? hrize(T(`locker, Zone 2 – Erholung nach ${x.mPost.name}`, `easy, Zone 2 – recovery after ${x.mPost.name}`)) + easyPace() : x.test ? T('nach 15 Min. Einlaufen 5 km so schnell, wie du gleichmäßig durchhalten kannst – danach unter Bestzeiten eintragen, dann passen die Tempos', 'after a 15 min warm-up run 5 km as fast as you can hold evenly – then enter it under Best times so the paces update') : weekKey(x) + (x.mPre ? T(` · etwas kürzer, nächste Woche ${x.mPre.name}`, ` · a little shorter, ${x.mPre.name} next week`) : ''), { easy: x.phase === 'recover' || !!x.mPost, test: !!x.test && x.phase !== 'recover' && !x.mPost });
  if (w.group !== null && (!x.a || before(w.group))) add(w.group, 'group', T('Laufgruppe', 'Running group'), hrize(x.a ? T('ganz locker, Zone 2', 'very easy, Zone 2') : T('locker, Zone 2', 'easy, Zone 2')) + easyPace());
  if (!x.a && !x.bLong && w.long !== null) {
    const sug = kmRound(x.long), own = x.noLong ? null : longSet[x.week] || null, lv = own || sug;
    const hl = x.noLong ? null : hardGymBefore(w.long, x.week);
    add(w.long, 'long', x.noLong ? T('Locker oder frei', 'Easy or rest') : own ? T(`Longrun ${kmText(own)} km · selbst gesetzt`, `Long run ${kmText(own)} km · set by you`) : lv ? T(`Longrun ca. ${lv} km`, `Long run approx. ${lv} km`) : T('Longrun', 'Long run'), weekLongNote(x) + (hl ? T(` · gestern ${hl} (hart) – bewusst locker, notfalls kürzer`, ` · ${hl} yesterday (hard) – keep it truly easy, shorter if needed`) : '') + (pr ? T(' · Schmerz-Check rot: kürzer und locker oder Pause', ' · pain check red: shorter and easy or rest') : ''), x.noLong ? {} : { km: lv || null, suggested: sug || null, own: !!own, week: x.week, afterHard: hl || undefined });
  }
  for (const d of strengthDays()) if (!x.a || before(d, 2)) add(d, 'strength', strengthTitle(d, addDays(x.week, dayIdx(d))), x.a ? T('leicht, keine schweren Beinübungen', 'light, no heavy leg exercises') : x.phase === 'taper' ? T('ohne schwere Beinübungen', 'without heavy leg exercises') : x.phase === 'recover' ? (x.k === 0 ? T('leicht, ohne schwere Beinübungen', 'light, without heavy leg exercises') : T('leicht', 'light')) : x.phase === 'spec' && isTop(x.target) ? T('halten: gleiches Gewicht, je Übung 1 Satz weniger, nicht steigern', 'maintain: same weight, 1 set less per exercise, no increases') : '');
  // Weitere Einheiten: lockerer Lauf, zweite Qualität (die andere Einheit der Woche; in Erholung, Tapering und B-Rennwoche locker) oder anderes
  w.extras.forEach((e, i) => {
    const key = 'x' + i;
    if (x.a && !before(e.d, e.type === 'quality' ? 2 : 1)) return;
    if (e.type === 'easy') add(e.d, 'easy', extraTitle(e), hrize(T('locker, Zone 2', 'easy, Zone 2')) + easyPace(), { key });
    else if (e.type === 'recovery') add(e.d, 'easy', extraTitle(e), recoveryDetail(), { key, recovery: true });
    else if (e.type === 'quality') { const hq = hardGymBefore(e.d, x.week); if (['recover', 'taper'].includes(x.phase) || x.bRace || x.mPost || x.test || hq || pr) add(e.d, 'quality2', e.name || T('Lockerer Lauf', 'Easy run'), hrize(hq ? T(`locker statt Tempo, Zone 2 – gestern ${hq} (hart)`, `easy instead of speed, Zone 2 – ${hq} yesterday (hard)`) : T('locker statt Tempo, Zone 2', 'easy instead of speed, Zone 2')) + easyPace(), { key, easy: true }); else add(e.d, 'quality2', e.name || T('Qualität 2', 'Quality 2'), weekKey(x, true), { key }); }
    else add(e.d, 'extra', extraTitle(e), '', { key });
  });
  const skip = weekSkip[x.week] || [], wp = curWeekPlan(x.week), mv = weekMoves(x.week);
  for (const it of out) {
    it.key = it.key || (it.kind === 'strength' ? 'strength-' + it.d : it.kind); it.skip = skip.includes(it.key);
    if (wp) it.done = wp.done.includes(it.key);
    if (isWd(mv[it.key])) { it.from = it.d; it.d = mv[it.key]; }
  }
  for (let i = 0; i < 7; i++) { swapIn(out, addDays(x.week, i), x); addIn(out, addDays(x.week, i)); }
  // Kraft und Laufen am selben Tag gehen parallel: Kraft nach dem Lauf, nach Qualität oder Longrun ohne schwere Beinübungen
  for (const it of out) if (it.kind === 'strength' && !it.skip) {
    const runs = out.filter(o => o !== it && !o.skip && o.d === it.d && RUN(o)); if (!runs.length) continue;
    it.sameDay = runs.some(HARD) ? 'hard' : 'easy'; it.base = it.detail;
    const tip = it.sameDay === 'hard' ? T('am selben Tag wie ein harter Lauf: danach, ohne schwere Beinübungen', 'same day as a hard run: afterwards, no heavy leg exercises') : T('am selben Tag wie ein Lauf: danach oder mit ein paar Stunden Abstand', 'same day as a run: afterwards or a few hours apart');
    it.detail = it.detail ? `${it.detail} · ${tip}` : tip;
  }
  for (const it of out) sickAdjust(it, sickState(addDays(x.week, dayIdx(it.d))), gymOn(it.d));
  return out.sort((a, b) => dayIdx(a.d) - dayIdx(b.d));
}
/* Abhaken & nachholen (optional, Profil → Trainingswoche): gilt nur für die laufende Woche.
   Gespeichert wird { week, done: [Schlüssel], moved: { Schlüssel: Wochentag } }; in der nächsten Woche ist alles wieder frei. */
let weekPlan = load(KEYS.weekplan, null);
function curWeekPlan(week) {
  if (!profile.week.track || week !== weekStart(localDay())) return null;
  if (!isObj(weekPlan) || weekPlan.week !== week) weekPlan = { week, done: [], moved: {} };
  if (!Array.isArray(weekPlan.done)) weekPlan.done = []; if (!isObj(weekPlan.moved)) weekPlan.moved = {};
  delete weekPlan.autoSkip; // bis v52: Kraft fiel für einen nachgeholten Lauf aus – jetzt laufen beide parallel
  return weekPlan;
}
const storeWeekPlan = () => store(KEYS.weekplan, weekPlan);
// Verschoben wird auch ohne „Abhaken & nachholen“ – über „Nicht geschafft“ auf der Startseite (ab 1.13)
const weekMoves = week => isObj(weekPlan) && weekPlan.week === week && isObj(weekPlan.moved) ? weekPlan.moved : {};
function setMove(week, key, to) {
  if (!isObj(weekPlan) || weekPlan.week !== week) weekPlan = { week, done: [], moved: {} };
  if (!isObj(weekPlan.moved)) weekPlan.moved = {};
  if (to === null) delete weekPlan.moved[key]; else weekPlan.moved[key] = to;
  storeWeekPlan();
}
// Nächster passender Tag ab morgen (bzw. ab heute für Einheiten von gestern und früher), höchstens bis Sonntag:
// harte Einheiten (Qualität, Longrun) nicht neben einer anderen harten Einheit oder einem Rennen, nichts am Renntag;
// bevorzugt ein Tag ohne andere Einheit, sonst ein Tag ohne weiteren Lauf.
// Kraft und Laufen gehen parallel: Ein Lauf darf auf einen Krafttag rücken (die Kraft bleibt, außer an festen Krafttagen kommt dort kein Lauf dazu),
// verpasste Kraft auf einen freien Tag oder zu einem lockeren Lauf – nicht zu Qualität, Longrun oder Rennen.
const HARD = it => ['quality', 'quality2', 'long', 'race', 'brace'].includes(it.kind) && !(['quality', 'quality2'].includes(it.kind) && it.easy);
const RUN = it => ['quality', 'quality2', 'long', 'group', 'easy', 'race', 'brace'].includes(it.kind);
// Feste Krafttage (Profil): beim Nachholen kommt dort kein Lauf dazu
const fixedStrength = o => o.kind === 'strength' && profile.week.strengthFixed.includes(o.from !== undefined ? o.from : o.d);
function catchUpDay(it, items) {
  const today = dayIdx(new Date(localDay() + 'T12:00:00').getDay()), start = dayIdx(it.d) < today ? today : today + 1;
  const others = items.filter(o => o !== it && !o.skip), race = others.find(o => o.kind === 'race');
  const ok = (i, strict) => {
    if (race && i >= dayIdx(race.d) - (HARD(it) ? 1 : 0)) return false;
    const same = others.filter(o => dayIdx(o.d) === i);
    if (strict && same.length) return false; // zuerst ganz freie Tage
    if (!RUN(it) && same.some(o => !(it.kind === 'strength' && RUN(o) && !HARD(o)))) return false; // Kraft: frei oder zu einem lockeren Lauf; Weiteres nur auf freie Tage
    if (RUN(it) && same.some(o => RUN(o) || fixedStrength(o))) return false; // Lauf: kein zweiter Lauf, kein fester Krafttag
    if (HARD(it) && others.some(o => HARD(o) && Math.abs(dayIdx(o.d) - i) <= 1)) return false;
    return true;
  };
  for (const strict of [true, false]) for (let i = start; i <= 6; i++) if (ok(i, strict)) return WEEK_ORDER[i];
  return null;
}
// „Entfällt“ je Woche, z. B. wenn die Laufgruppe ausfällt; alte Wochen werden aufgeräumt
/* Longrun selbst gesetzt (Startseite → Heute dran → „anpassen“): z. B. „heute nur 10“ oder „heute 25“. Gilt für die Woche, der Vorschlag des Plans
   bleibt sichtbar und lässt sich zurückholen. Gespeichert { Wochenstart: km }, ältere als 8 Wochen fallen weg; im Backup und Sync. */
let longSet = load(KEYS.longset, {});
longSet = isObj(longSet) ? Object.fromEntries(Object.entries(longSet).filter(([k, v]) => isDay(k) && okNum(v, 1, 60))) : {};
function setLong(week, km) {
  if (km === null) delete longSet[week]; else longSet[week] = km;
  const limit = addDays(weekStart(localDay()), -56); for (const k of Object.keys(longSet)) if (k < limit) delete longSet[k];
  store(KEYS.longset, longSet);
}
/* Heute tauschen (Startseite → Heute dran → „Heute stattdessen …“): nur für heute statt der geplanten Einheit locker laufen,
   Intervall/Tempo, Testlauf, Kraft zu Hause (Plan wählbar), Mobility oder Ruhetag – z. B. Home Workout statt Kurs, wenn die Hand weh tut,
   oder Intervalle, wenn die Laufgruppe ausfällt. Die getauschte Einheit fällt an dem Tag aus (ohne „nachholen“). Wird heute Qualität
   oder ein Testlauf gelaufen, ist die reguläre Qualität später in der Woche nur noch locker – eine harte Einheit statt zwei. Gespeichert { Tag: { from: Schlüssel, to, plan? } },
   ältere als 14 Tage fallen weg; im Backup und Sync. */
const SWAP_TO = ['run', 'quality', 'test', 'kraft', 'mob', 'rest'];
const okSwap = v => isObj(v) && typeof v.from === 'string' && SWAP_TO.includes(v.to) && (v.plan === undefined || typeof v.plan === 'string');
let daySwap = load(KEYS.swap, {});
daySwap = isObj(daySwap) ? Object.fromEntries(Object.entries(daySwap).filter(([k, v]) => isDay(k) && okSwap(v))) : {};
function setSwap(day, v) {
  if (v) daySwap[day] = v; else delete daySwap[day];
  const limit = addDays(localDay(), -14); for (const k of Object.keys(daySwap)) if (k < limit) delete daySwap[k];
  store(KEYS.swap, daySwap);
}
// Getauschte Einheit eines Tages in einer Liste von Einheiten (mit Schlüssel): ausfallen lassen, die andere dazu
const TEST_DETAIL = () => T('nach 15 Min. Einlaufen 5 km so schnell, wie du gleichmäßig durchhalten kannst – danach unter Bestzeiten eintragen, dann passen die Tempos', 'after a 15 min warm-up run 5 km as fast as you can hold evenly – then enter it under Best times so the paces update');
function swapIn(list, day, x = null) {
  const s = daySwap[day]; if (!s) return;
  const d = new Date(day + 'T12:00:00').getDay(), from = list.find(o => o && o.key === s.from && (o.d === undefined || o.d === d) && !o.skip); if (!from) return;
  from.skip = true; from.swapped = true;
  const was = swapWas(from, d);
  if (s.to === 'run') list.push({ d, kind: 'easy', key: 'swap', swap: true, title: T('Locker laufen', 'Easy run'), detail: hrize(T(`locker, Zone 2 – heute statt ${was}`, `easy, Zone 2 – today instead of ${was}`)) + easyPace() });
  else if (s.to === 'kraft') list.push({ d, kind: 'strength', key: 'swap', swap: true, plan: PLANS[s.plan] ? s.plan : PLANS[plan] ? plan : 'wed', detail: T(`heute statt ${was}`, `today instead of ${was}`) });
  else if (s.to === 'quality' || s.to === 'test') {
    const inst = T(` – heute statt ${was}`, ` – today instead of ${was}`);
    list.push(s.to === 'test' ? { d, kind: 'quality2', key: 'swap', swap: true, test: true, title: T('Testlauf 5 km', 'Time trial 5 km'), detail: TEST_DETAIL() + inst }
      : { d, kind: 'quality2', key: 'swap', swap: true, title: T('Qualität', 'Quality'), detail: (x ? weekKey(x) : T('Intervall oder Tempo', 'Intervals or tempo')) + inst });
    // die reguläre Qualität später in der Woche wird locker
    for (const o of list) if (o && o.key === 'quality' && !o.skip && !o.done && !o.easy && o.d !== undefined && dayIdx(o.d) > dayIdx(d)) {
      Object.assign(o, { easy: true, test: false, title: T('Locker laufen', 'Easy run'), detail: hrize(T(`locker, Zone 2 – Qualität schon am ${WD_LONG[d]} gelaufen`, `easy, Zone 2 – quality already done on ${WD_LONG[d]}`)) + easyPace() });
    }
  }
  // Mobility und Ruhetag stehen nur auf der Startseite (todayItems), im Wochenplan fällt die Einheit einfach aus
}
/* „Nicht geschafft“ (Startseite, ab 1.13): die Einheit von heute rückt auf den nächsten passenden Tag dieser Woche – nach denselben Regeln wie
   „Abhaken & nachholen“ (harte Einheiten nicht nebeneinander, Läufe nicht auf feste Krafttage …). Ist keiner mehr frei, entfällt sie diese Woche.
   Krafttage „wechselnd“ brauchen nichts weiter: Was ausfällt, bleibt vorne. Mobility und Sauna hängen an nichts, die fallen einfach weg. */
function missToday(key) {
  const today = localDay(), wk = weekStart(today), x = seasonPlan().weeks[0];
  const items = x && x.week === wk ? weekSchedule(x) : [], it = items.find(o => o.key === key && !o.skip);
  if (!it) return;
  const was = weekMoves(wk)[key], to = catchUpDay(it, items);
  const undo = () => { if (to !== null) setMove(wk, key, isWd(was) ? was : null); else toggleSkip(wk, key); renderStart(); };
  if (to !== null) setMove(wk, key, to); else toggleSkip(wk, key);
  swapOpen = null; renderStart();
  // kurz halten, sonst schiebt der Text „Rückgängig“ aus dem Bild
  toastUndo(to !== null ? T(`Auf ${WD_LONG[to]} verschoben.`, `Moved to ${WD_LONG[to]}.`) : T('Entfällt diese Woche – kein Tag mehr frei.', 'Skipped this week – no day left.'), undo);
}
const swapWas = (o, d) => o.kind === 'strength' ? gymOn(d) || T('Kraft', 'strength') : o.title;
/* Heute zusätzlich (Startseite → Heute dran → „+ Heute zusätzlich …“): einen lockeren Lauf, Kraft (Plan wählbar) oder Mobility
   für heute dazuplanen – nur, was es heute noch nicht gibt (ein Lauf pro Tag). Gespeichert { Tag: { to, plan? } }, 14 Tage, Backup und Sync. */
const okAdd = v => isObj(v) && ['run', 'kraft', 'mob'].includes(v.to) && (v.plan === undefined || typeof v.plan === 'string');
let dayAdd = load(KEYS.dayadd, {});
dayAdd = isObj(dayAdd) ? Object.fromEntries(Object.entries(dayAdd).filter(([k, v]) => isDay(k) && okAdd(v))) : {};
function setAdd(day, v) {
  if (v) dayAdd[day] = v; else delete dayAdd[day];
  const limit = addDays(localDay(), -14); for (const k of Object.keys(dayAdd)) if (k < limit) delete dayAdd[k];
  store(KEYS.dayadd, dayAdd);
}
function addIn(list, day) {
  const a = dayAdd[day]; if (!a) return;
  const d = new Date(day + 'T12:00:00').getDay();
  if (a.to === 'run' && !list.some(o => o && !o.skip && RUN(o) && (o.d === undefined || o.d === d))) list.push({ d, kind: 'easy', key: 'add', extraAdd: true, title: T('Locker laufen', 'Easy run'), detail: hrize(T('locker, Zone 2 – heute zusätzlich', 'easy, Zone 2 – extra today')) + easyPace() });
  else if (a.to === 'kraft' && !list.some(o => o && !o.skip && o.kind === 'strength' && (o.d === undefined || o.d === d))) list.push({ d, kind: 'strength', key: 'add', extraAdd: true, plan: PLANS[a.plan] ? a.plan : PLANS[plan] ? plan : 'wed', detail: T('heute zusätzlich', 'extra today') });
}
let weekSkip = load(KEYS.skip, {});
weekSkip = isObj(weekSkip) ? Object.fromEntries(Object.entries(weekSkip).filter(([k, v]) => isDay(k) && Array.isArray(v)).map(([k, v]) => [k, v.filter(x => typeof x === 'string')])) : {};
// Mobility und Sauna ausfallen lassen (ab 1.13): gilt nur für den Tag – gemerkt in weekSkip als „mob-3“ bzw. „sauna-3“
const optKey = (kind, d) => `${kind}-${new Date(d + 'T12:00:00').getDay()}`;
const optOff = (kind, d) => (weekSkip[weekStart(d)] || []).includes(optKey(kind, d));
const mobPlanned = d => mod('mobility') && profile.week.mobility.includes(new Date(d + 'T12:00:00').getDay()) && !optOff('mob', d);
function toggleSkip(week, key) {
  const cur = weekSkip[week] || [];
  weekSkip[week] = cur.includes(key) ? cur.filter(k => k !== key) : cur.concat(key);
  const limit = addDays(weekStart(localDay()), -7 * 8);
  for (const k of Object.keys(weekSkip)) if (!weekSkip[k].length || k < limit) delete weekSkip[k];
  store(KEYS.skip, weekSkip);
}
const peakText = r => { const p = peaks(r); return T(`Longrun bis ${p.long} km, Woche bis ${p.week} km${p.fromGoal ? '' : ' (Standard)'}`, `long run up to ${p.long} km, week up to ${p.week} km${p.fromGoal ? '' : ' (default)'}`); };
const kmRound = v => v === null || v === undefined ? null : Math.round(v);
// Ziel in Worten; bei Wings for Life und Pace Race aus dem Ziel gerechnet
function goalInfo(r) {
  if (r.fmt === 'wfl') { const t = carTime(r.km); return T(`Catcher Car bei km ${kmText(r.km)} nach ${hms(t)} → mind. ${paceText(t, r.km)}`, `Catcher Car at km ${kmText(r.km)} after ${hms(t)} → at least ${paceText(t, r.km)}`); }
  if (r.fmt === 'pace') return T(`Runde ${r.km} in höchstens ${hms(paceCut(r.km))} Min.`, `lap ${r.km} in at most ${hms(paceCut(r.km))} min`);
  return r.goal ? T(`Ziel ${hms(r.goal)} = ${paceText(r.goal, raceKm(r))}`, `goal ${hms(r.goal)} = ${paceText(r.goal, raceKm(r))}`) : '';
}
function goalLine(r) { const g = goalInfo(r); return g ? ' · ' + g : ''; }
const hoursText = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h` : T(`${m} Min.`, `${m} min`); };
// Rechnung im Formular, sobald Format und Ziel stehen
function raceFmtInfo(fmt, v) {
  if (fmt === 'wfl') {
    if (!(v >= 1 && v <= 100)) return T('Ziel in km eintragen (1–100) – die App rechnet, wann dich das Catcher Car dort einholt.', 'Enter the goal in km (1–100) – the app calculates when the Catcher Car catches you there.');
    const t = carTime(v), f = formReach('wfl');
    return T(`Das Catcher Car ist bei km ${kmText(v)} nach <b>${hms(t)}</b> – du brauchst im Schnitt mindestens <b>${paceText(t, v)}</b>.`, `The Catcher Car reaches km ${kmText(v)} after <b>${hms(t)}</b> – you need at least <b>${paceText(t, v)}</b> on average.`)
      + (f ? T(` Deine Form (${esc(groupLabel(resultGroup(f.ref.r)))} in ${hms(f.ref.r.time)}) reicht für etwa <b>${kmText(Math.floor(f.km * 2) / 2)} km</b>.`, ` Your form (${esc(groupLabel(resultGroup(f.ref.r)))} in ${hms(f.ref.r.time)}) is good for about <b>${kmText(Math.floor(f.km * 2) / 2)} km</b>.`) : '');
  }
  if (!(Number.isInteger(v) && v >= 1 && v <= PACE_RACE.levels)) return T(`Ziel-Level eintragen (1–${PACE_RACE.levels}) – Level 1 hat 8:00 Min. für 1.000 m, Level ${PACE_RACE.levels} nur noch ${hms(paceCut(PACE_RACE.levels))}.`, `Enter the goal level (1–${PACE_RACE.levels}) – level 1 allows 8:00 min for 1,000 m, level ${PACE_RACE.levels} only ${hms(paceCut(PACE_RACE.levels))}.`);
  const f = formReach('pace');
  return T(`Level ${v} = ${v} km, die ${v}. Runde in höchstens <b>${hms(paceCut(v))}</b>, mit Pausen etwa ${hoursText(paceTotal(v))}.`, `Level ${v} = ${v} km, lap ${v} in at most <b>${hms(paceCut(v))}</b>, with breaks about ${hoursText(paceTotal(v))}.`)
    + (f ? (f.level ? T(` Deine Form (5-km-Tempo ${hms(f.p5)}) reicht grob für <b>Level ${f.level}</b>`, ` Your form (5 km pace ${hms(f.p5)}) is roughly good for <b>level ${f.level}</b>`) : T(` Mit deiner Form (5-km-Tempo ${hms(f.p5)}) ist schon Level 1 knapp`, ` With your form (5 km pace ${hms(f.p5)}) even level 1 is tight`))
      + (paceCut(v) < f.p5 ? T(` – die Wiederholungen im Plan laufen erst mal in ${hms(f.p5)} /km.`, ` – the repeats in the plan start at ${hms(f.p5)} /km.`) : '.') : '');
}
// Zeilen der Wochenplanung; mit „Abhaken & nachholen“ zusätzlich Haken, Nachholen-Vorschlag und Rückgängig
let schedPick = null;
function schedRows(x) {
  const items = weekSchedule(x), track = !!curWeekPlan(x.week), today = dayIdx(new Date(localDay() + 'T12:00:00').getDay());
  return items.map(it => {
    const race = it.kind === 'race' || it.kind === 'brace', open = track && !race && !it.done && !it.skip;
    const to = open && dayIdx(it.d) <= today ? catchUpDay(it, items) : null;
    const none = open && to === null && dayIdx(it.d) < today ? `<small class="moved">${T('kein passender Tag mehr frei – diese Woche einfach ausfallen lassen', 'no suitable day left – just skip it this week')}</small>` : '';
    const note = it.sick ? `<small>${T('krank – entfällt', 'sick – skipped')}</small>` : it.injured ? `<small>${T('verletzt – entfällt · Ersatz: Rad, Crosstrainer oder Aquajogging', 'injured – skipped · instead: bike, cross trainer or aqua jogging')}</small>` : it.skip ? `<small>${T('entfällt diese Woche', 'skipped this week')}</small>` : none + (it.from !== undefined ? `<small class="moved">${T(`verschoben von ${WD[it.from]}`, `moved from ${WD[it.from]}`)} · <button type="button" class="linkbtn" data-unmove="${it.key}">${T('rückgängig', 'undo')}</button></small>` : '') + (it.detail ? `<small>${esc(it.detail)}</small>` : '');
    const check = track && !race ? `<button type="button" class="schedcheck" data-done="${it.key}" aria-pressed="${!!it.done}" aria-label="${esc(it.title)} ${T('erledigt', 'done')}">${it.done ? '✓' : ''}</button>` : '';
    // „Entfällt“ erst nach Antippen der Zeile; „Wieder rein“ und der Nachhol-Vorschlag bleiben sichtbar
    const btns = race ? '' : (to !== null ? `<button type="button" class="btn small" data-move="${it.key}" data-to="${to}" aria-label="${T(`Auf ${WD_LONG[to]} verschieben`, `Move to ${WD_LONG[to]}`)}">${T(`→ ${WD[to]}`, `→ ${WD[to]}`)}</button>` : '') + (it.done || !(it.skip || schedPick === it.key) ? '' : `<button type="button" class="btn small" data-skip="${it.key}" data-week="${x.week}">${it.skip ? T('Wieder rein', 'Restore') : T('Entfällt', 'Skip')}</button>`);
    return `<div class="row sched-${it.kind}${it.skip ? ' skipped' : ''}${it.done ? ' done' : ''}${race ? '' : ' schedpick'}"${race ? '' : ` data-schedpick="${it.key}"`}>${check}<span class="dur">${WD[it.d]}</span><span class="txt"><b>${esc(it.title)}</b>${note}${btns ? `<span class="schedbtns">${btns}</span>` : ''}</span></div>`;
  }).join('');
}
function renderPlanWeek(S) {
  const x = S.weeks[0], [pl, pt] = SEASON.phase[phaseKey(x)];
  const nxt = S.races[0], wk = weeksBetween(x.week, weekStart(nxt.date));
  const R = longestIn(localDay()), longVal = kmRound(x.long === null || x.long === undefined ? null : (R ? Math.min(x.long, R.max) : x.long));
  const kmVal = kmRound(x.km);
  // Rennwoche und Erholungswochen: wie lange die Erholung nach dieser Distanz etwa dauert
  const rec = x.a || (x.phase === 'recover' ? x.target : null), recNote = rec && SEASON.recoverNote[rec.dist] ? `<div class="alert">${esc(SEASON.recoverNote[rec.dist])}</div>` : '';
  const bs = x.b.map(b => `<div class="alert"><b>${esc(b.name)}</b> (${esc(raceLabel(b))}, ${dayLabel(b.date)}): ${esc(x.phase === 'taper' ? SEASON.bInTaper : x.phase === 'recover' ? SEASON.bInRecover : b.prio === 'M' ? SEASON.mRace : SEASON.bRace)}</div>`).join('');
  return `<div class="header">${T('Diese Woche · KW ', 'This week · wk ')}${isoWeek(x.week)}</div><div class="group"><div class="panel" style="border:0;padding-top:12px" id="planweek">
    <div class="phasebadge ph-${phaseKey(x)}">${esc(pl)}</div>
    <p class="loadstatus">${wk === 0 ? T(`Rennwoche: <b>${esc(nxt.name)}</b> am ${dayLabel(nxt.date)}`, `Race week: <b>${esc(nxt.name)}</b> on ${dayLabel(nxt.date)}`) : T(`Noch ${wk} ${wk === 1 ? 'Woche' : 'Wochen'} bis <b>${esc(nxt.name)}</b> (${esc(raceLabel(nxt))}, ${dateGerman(nxt.date)})`, `${wk} ${wk === 1 ? 'week' : 'weeks'} to <b>${esc(nxt.name)}</b> (${esc(raceLabel(nxt))}, ${dateGerman(nxt.date)})`)}${esc(goalLine(nxt))}</p>
    <p class="tiny" style="margin-top:2px">${esc(pt)}</p>
    <p class="tiny" style="margin-top:2px" id="planpeaks">${T(`Ziel für ${esc(nxt.name)}: `, `Target for ${esc(nxt.name)}: `)}${esc(peakText(nxt))}${nxt.fmt === 'wfl' ? T(` – aus dem Ziel ${kmText(nxt.km)} km`, ` – from the goal of ${kmText(nxt.km)} km`) : nxt.fmt === 'pace' ? T(` – aus dem Ziel Level ${nxt.km}`, ` – from the goal level ${nxt.km}`) : nxt.goal ? T(` – aus der Zielzeit ${hms(nxt.goal)}`, ` – from the goal time ${hms(nxt.goal)}`) : T(' – Zielzeit eintragen für passende Werte', ' – enter a goal time for matching values')}.</p>
    <div class="metrics two">
      <div class="metric"><span>${T('Longrun', 'Long run')}</span><b>${x.a || x.noLong || x.bLong ? '–' : longVal === null ? '?' : T('ca. ', 'approx. ') + longVal + ' km'}</b><small>${esc(weekLongNote(x))}</small></div>
      <div class="metric"><span>${T('Woche', 'Week')}</span><b>${kmVal === null ? '?' : T('ca. ', 'approx. ') + kmVal + ' km'}</b><small>${x.cut ? T('Entlastungswoche', 'deload week') : x.phase === 'taper' ? T('reduziert', 'reduced') : T('höchstens +10 %', 'at most +10 %')}</small></div>
    </div>
    <div class="planrows" id="planschedule">${schedRows(x)}</div>
    <p class="tiny">${T('Einheit antippen, wenn sie diese Woche entfällt. Tage stellst du unter <b>Profil → Trainingswoche</b> ein.', 'Tap a session if it’s skipped this week. Set the days under <b>Profile → Training week</b>.')}</p>
    ${x.cut ? `<div class="alert" id="plancut">${T(`<b>Entlastungswoche</b> nach ${x.cutAfter} Wochen Aufbau: ca. 25 % weniger km, Longrun und Qualität kürzer – das Tempo bleibt. Kraft mit gleichem Gewicht, je Übung 1 Satz weniger. Nächste Woche geht es normal weiter.`, `<b>Deload week</b> after ${x.cutAfter} weeks of building: about 25 % fewer km, long run and quality shorter – the pace stays. Strength with the same weight, 1 set less per exercise. Next week continues as normal.`)}</div>` : ''}${recNote}${bs}
    ${S.hasData ? '' : `<p class="tiny">${T('Für Longrun und Wochen-km: unter <b>Umfang</b> deine Läufe oder Wochensummen der letzten Wochen eintragen.', 'For long run and weekly km: enter your runs or weekly totals of the last weeks under <b>Volume</b>.')}</p>`}
    ${!x.a && !x.bLong && x.long && x.km && x.long > (SEASON.longShare + 0.05) * x.km ? `<div class="alert due" id="planratio">${T(`Der Longrun ist ${Math.round(x.long / x.km * 100)} % deiner Wochen-km – für Qualität und lockere Läufe bleibt kaum etwas. Fehlen unter <b>Umfang</b> Läufe? Dann dort nachtragen, der Plan rechnet sofort neu.`, `The long run is ${Math.round(x.long / x.km * 100)} % of your weekly km – hardly anything is left for quality and easy runs. Are runs missing under <b>Volume</b>? Add them there, the plan recalculates immediately.`)}</div>` : ''}
    ${R && !x.a && !x.noLong && !x.bLong && x.long > R.max ? `<p class="tiny">${T(`Longrun auf ${kmText(R.max)} km begrenzt: längster Lauf der letzten 30 Tage plus 10 %.`, `Long run capped at ${kmText(R.max)} km: longest run of the last 30 days plus 10 %.`)}</p>` : ''}
  </div></div>`;
}
function renderPlanSeason(S) {
  const SHOW = 8, row = (x, i) => {
    const [pl] = SEASON.phase[phaseKey(x)], lv = kmRound(x.long), kv = kmRound(x.km);
    const marks = (x.a ? [`🏁 ${esc(x.a.name)} · ${prioBadge(x.a)}`] : []).concat(x.b.map(b => `${esc(b.name)} · ${prioText(planPrio(b))}`), x.test ? [`⏱ ${T('Testlauf', 'Time trial')}`] : [], mixFor(x) ? [`⇄ ${esc(x.with.name)}`] : []).join(' · ');
    const nums = [x.a ? T('Rennen', 'Race') : x.bLong ? T(`Rennen ${raceLabel(x.bRace)} statt Longrun`, `race ${raceLabel(x.bRace)} instead of long run`) : x.noLong ? T('kein Longrun', 'no long run') : lv === null || lv === undefined ? '' : T(`Longrun ${lv} km`, `long run ${lv} km`), kv === null || kv === undefined ? '' : x.a ? T(`Woche ${kv} km mit Rennen`, `week ${kv} km incl. race`) : T(`Woche ${kv} km`, `week ${kv} km`)].filter(Boolean).join(' · ');
    return `<div class="row planweek${i === 0 ? ' now' : ''}${x.a ? ' race' : ''}"><span class="dur">${T('KW', 'Wk')} ${isoWeek(x.week)}<small>${dateShort(x.week)}</small></span><span class="txt"><b><span class="phasedot ph-${phaseKey(x)}"></span>${esc(pl)}${marks ? ` · ${marks}` : ''}</b>${nums ? `<small>${nums}</small>` : ''}</span></div>`;
  };
  const rest = S.weeks.length - SHOW;
  const nx = S.weeks[1], seasonSum = nx ? T(`nächste Woche: ${esc(SEASON.phase[phaseKey(nx)][0])}`, `next week: ${esc(SEASON.phase[phaseKey(nx)][0])}`) + (nx.test ? T(' · Testlauf', ' · time trial') : '') + (nx.b.length ? ' · ' + T('B-Rennen', 'B race') : '') : '';
  return `<div class="group sectgroup">${sectHtml('runplan', 'sect-season', '📆', '#5e5ce6', T(`Saison · ${S.weeks.length} Wochen`, `Season · ${S.weeks.length} weeks`), seasonSum, `<div id="planseason">${S.weeks.slice(0, SHOW).map(row).join('')}${rest > 0 ? `<details id="planmore"><summary class="row"><span class="txt"><b>${T(`Weitere ${rest} Wochen`, `${rest} more weeks`)}</b><small>${T(`bis ${esc(S.races.at(-1).name)} am ${dateGerman(S.races.at(-1).date)}`, `until ${esc(S.races.at(-1).name)} on ${dateGerman(S.races.at(-1).date)}`)}</small></span><span class="chev"></span></summary>${S.weeks.slice(SHOW).map((x, i) => row(x, i + SHOW)).join('')}</details>` : ''}</div><p class="footer">${T('Spätere Wochen sind eine Vorschau: Jede Woche rechnet der Plan mit deinem echten Umfang neu.', 'Later weeks are a preview: every week the plan recalculates with your real volume.')}</p>`)}</div>
  <div class="group" style="margin-top:12px"><button type="button" class="row" id="planics"><span class="icon" style="background:var(--red)">▦</span><span class="txt"><b>${T('In Kalender exportieren', 'Export to calendar')}</b><small>${T('Wochen, Longruns und Rennen als Kalenderdatei', 'Weeks, long runs and races as a calendar file')}</small></span><span class="chev"></span></button>
    <div class="row" id="icsremindrow"><span class="txt"><b>${T('Erinnerung', 'Reminder')}</b><small>${T('am Trainingstag, vom Kalender', 'on training days, from your calendar')}</small></span><input type="time" id="icstime" value="${esc(icsRemind.time)}" ${icsRemind.on ? '' : 'disabled'} aria-label="${T('Uhrzeit der Erinnerung', 'Reminder time')}"><button type="button" class="chip" id="icsremind" aria-pressed="${icsRemind.on}">${icsRemind.on ? T('An', 'On') : T('Aus', 'Off')}</button></div></div>
  <p class="footer">${T('Am besten in einen eigenen Kalender „Laufplan“ importieren. Bei einem späteren Export diesen Kalender leeren und neu importieren – der Plan rechnet jede Woche mit deinem echten Umfang neu.', 'Best import into a separate “Running plan” calendar. For a later export empty this calendar and import again – the plan recalculates every week with your real volume.')}</p>`;
}
let raceEdit = null;
// Vergangene Rennen: Ergebnis, Level oder „nicht gelaufen“ statt nur „vorbei“
const pastText = r => { const x = raceResult(r); return r.dns ? T(' · nicht gelaufen', ' · not run') : r.level !== undefined ? T(` · geschafft: Level ${levelText(r.level)}`, ` · reached: level ${levelText(r.level)}`) : x ? T(` · gelaufen: ${r.fmt === 'wfl' ? kmText(x.km) + ' km in ' : ''}${hms(x.time)}`, ` · ran: ${r.fmt === 'wfl' ? kmText(x.km) + ' km in ' : ''}${hms(x.time)}`) : T(' · vorbei', ' · past'); };
const raceKmLabel = sel => sel === 'wfl' ? T('Ziel in km', 'Goal in km') : sel === 'pace' ? T(`Ziel-Level (1–${PACE_RACE.levels})`, `Goal level (1–${PACE_RACE.levels})`) : T('Distanz in km', 'Distance in km');
const fmtVal = (fmt, s) => { const v = kmNum(s); return v === null || Number.isNaN(v) ? null : v; };
// Erholung und Tapering: Liegt ein Rennen in der Erholung nach einem A-Rennen oder dieses im Tapering davor, ist es zu dicht dran
// form: im Formular zuerst sagen, dass das Jahreshighlight gewinnt; sonst (Rennplan) mit der Planungs-Priorität rechnen
function raceClash(c, form = true) {
  if (!isDay(c.date) || !SEASON.dist[c.dist]) return null;
  const cw = weekStart(c.date), cp = form ? c.prio : planPrio(c);
  for (const o of races) {
    if (o.id === c.id || o.prio !== 'A' || !SEASON.dist[o.dist] || (!form && planPrio(o) !== 'A')) continue;
    if (form && c.prio === 'A' && (isTop(c) !== isTop(o)) && (isTop(o) ? overlapsBlock(c, o) : overlapsBlock(o, c))) return { o, kind: 'top' }; // das Highlight gewinnt
    const ow = weekStart(o.date), gap = weeksBetween(ow, cw), rec = SEASON.dist[o.dist].recover.length, tap = SEASON.dist[c.dist].phases.taper;
    const g2 = -gap, tapO = SEASON.dist[o.dist].phases.taper, recC = SEASON.dist[c.dist].recover.length;
    if (gap === 0 && c.date < o.date) return { o, kind: 'before', n: tapO }; // gleiche Woche, aber davor: Rennwoche = letzte Tapering-Woche
    if (gap >= 0 && gap <= rec) return { o, kind: 'recover', n: rec };
    if (cp === 'A' && gap > 0 && gap < tap) return { o, kind: 'taper', n: tap }; // das andere liegt im Tapering dieses Rennens
    if (g2 > 0 && g2 < tapO) return { o, kind: 'before', n: tapO }; // dieses Rennen liegt im Tapering des anderen
    if (cp === 'A' && g2 > 0 && g2 <= recC) return { o, kind: 'after', n: recC }; // das andere liegt in der Erholung nach diesem
  }
  return null;
}
function raceClashText(c, k) {
  if (k.kind === 'top') return isTop(c) ? T(`${k.o.name} (${dateGerman(k.o.date)}) liegt im Block des Jahreshighlights – die App plant es dort wie ein B-Rennen mit.`, `${k.o.name} (${dateGerman(k.o.date)}) lies in the season highlight’s block – the app plans it there like a B race.`)
    : T(`Liegt im Block des Jahreshighlights ${k.o.name} (${dateGerman(k.o.date)}) – die App plant es dort wie ein B-Rennen mit.`, `Lies in the block of the season highlight ${k.o.name} (${dateGerman(k.o.date)}) – the app plans it there like a B race.`);
  const wk = n => n === 1 ? T('1 Woche', '1 week') : T(`${n} Wochen`, `${n} weeks`), on = `${k.o.name} (${dateGerman(k.o.date)})`;
  const why = k.kind === 'recover' ? T(`Es fällt in die Erholung nach ${on}, die dauert etwa ${wk(k.n)}.`, `It falls into the recovery after ${on}, which takes about ${wk(k.n)}.`)
    : k.kind === 'after' ? T(`${on} fällt in die Erholung danach, die dauert etwa ${wk(k.n)}.`, `${on} falls into the recovery afterwards, which takes about ${wk(k.n)}.`)
    : k.kind === 'before' ? T(`Es fällt ins Tapering vor ${on} (${wk(k.n)}).`, `It falls into the taper before ${on} (${wk(k.n)}).`)
    : T(`${on} fällt ins Tapering davor (${wk(k.n)}).`, `${on} falls into the taper before it (${wk(k.n)}).`);
  const cp = races.includes(c) ? planPrio(c) : c.prio; // gespeichertes Rennen (Rennplan): Planungs-Priorität
  return cp === 'A' ? T(`Zu dicht für zwei A-Rennen: ${why} Eines davon besser als B-Rennen (Zwischenziel) eintragen – das bereitet der Plan im Block des anderen mit vor.`, `Too close for two A races: ${why} Better enter one of them as a B race (intermediate goal) – the plan then prepares it within the other one's block.`)
    : T(`${why} Als ${prioText(cp)}-Rennen nur locker mitlaufen, nicht auf Zeit.`, `${why} As a ${prioText(cp)} race just run along easily, not for time.`);
}
// Formular an die Auswahl anpassen: Feld für km bzw. Level, Zielzeit nur bei fester Distanz, Rechnung bei Wings for Life und Pace Race
function syncRaceForm(focus) {
  const sel = $('racedist').value, fmt = sel === 'wfl' || sel === 'pace' ? sel : null, showKm = sel === 'custom' || !!fmt, km = $('racekm');
  $('racekmfield').classList.toggle('hide', !showKm); $('racekmlabel').textContent = raceKmLabel(sel);
  km.inputMode = sel === 'pace' ? 'numeric' : 'decimal'; km.placeholder = sel === 'pace' ? T('z. B. 12', 'e.g. 12') : T('z. B. 20', 'e.g. 20');
  $('racegoalfield').classList.toggle('hide', !!fmt);
  const info = $('racefmtinfo'); info.classList.toggle('hide', !fmt); info.innerHTML = fmt ? raceFmtInfo(fmt, fmtVal(fmt, km.value)) : '';
  const pv = $('raceprio').value, kv = fmtVal(fmt, km.value), c = Object.assign({ id: raceEdit, date: $('racedate').value, prio: pv === 'AA' ? 'A' : pv, dist: sel === 'custom' || fmt ? (kv >= 1 ? distForKm(kv) : null) : sel }, pv === 'AA' ? { top: true } : {});
  // nur ein Jahreshighlight: sagen, welches dann zu A wird
  const old = pv === 'AA' && isDay(c.date) ? races.find(r => r.id !== raceEdit && isTop(r) && r.date.slice(0, 4) === c.date.slice(0, 4)) : null, ti0 = $('racetopinfo');
  ti0.classList.toggle('hide', pv !== 'AA'); ti0.textContent = pv !== 'AA' ? '' : old ? T(`Es gibt nur ein Jahreshighlight: ${old.name} wird dann zu A.`, `There is only one season highlight: ${old.name} then becomes A.`) : T('Dein wichtigstes Rennen des Jahres – nur eines je Jahr. Andere A-Rennen in seinem Block plant die App wie B-Rennen mit.', 'Your most important race of the year – only one per year. Other A races in its block are planned like B races.');
  const k = raceClash(c), w = $('racewarn'); w.classList.toggle('hide', !k); w.textContent = k ? raceClashText(c, k) : '';
  // Trail: Höhenmeter-Feld und gleich die realistische Zeit
  const trail = !fmt && $('racesurf').value === 'trail', dark = !fmt && $('racedark').value === 'dark', hv = $('racehm').value.trim(), ti = $('racetrailinfo');
  $('racesurffield').classList.toggle('hide', !!fmt); $('racedarkfield').classList.toggle('hide', !!fmt); $('racehmfield').classList.toggle('hide', !trail);
  const tc = (trail || dark) && c.dist && (sel !== 'custom' || kv >= 1) ? Object.assign({}, c, { km: sel === 'custom' ? kv : null }, trail ? { trail: true } : {}, dark ? { dark: true } : {}, trail && /^\d{1,4}$/.test(hv) ? { hm: Number(hv) } : {}) : null, tp = tc && racePred(tc);
  ti.classList.toggle('hide', !tc); ti.textContent = !tc ? '' : tp ? T(`Realistisch ca. ${predText(tp)}. `, `Realistic about ${predText(tp)}. `) + trailWhy(tc) : T('Mit einem Ergebnis unter Bestzeiten steht hier eine realistische Zeit.', 'With a result under Best times a realistic time shows here.');
  if (focus && showKm) km.focus();
}
function renderRaces() {
  const today = localDay(), e = races.find(r => r.id === raceEdit) || null;
  const opt = (v, l, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
  const cur = e ? e.fmt || (e.km ? 'custom' : e.dist) : 'hm', fmt = cur === 'wfl' || cur === 'pace' ? cur : null;
  const list = races.length ? races.map(r => `<button type="button" class="row${r.date < today ? ' past' : ''}" data-raceedit="${esc(r.id)}"><span class="dur">${dateGerman(r.date)}</span><span class="txt"><b>${esc(r.name)} <span class="prio prio-${prioCls(r)}">${prioBadge(r)}</span></b><small>${esc(raceLabel(r))}${r.km ? T(` (geplant wie ${esc(SEASON.dist[r.dist].label)})`, ` (planned like ${esc(SEASON.dist[r.dist].label)})`) : ''}${esc(goalLine(r))}${r.date < today ? esc(pastText(r)) : planPrio(r) === 'A' || (planPrio(r) === 'M' && !inABlock(r)) ? '<br>' + esc(peakText(r)) : planPrio(r) !== r.prio ? '<br>' + esc(T('Im Block des Jahreshighlights – wird wie ein B-Rennen mit vorbereitet.', 'In the season highlight’s block – prepared like a B race.')) : ''}</small></span><span class="chev"></span></button>`).join('')
    : `<div class="row"><span class="txt"><small>${T('Noch keine Rennen eingetragen.', 'No races entered yet.')}</small></span></div>`;
  const form = `<div class="header">${e ? T('Rennen bearbeiten', 'Edit race') : T('Rennen eintragen', 'Add race')}</div><div class="group"><div class="raceform">
      <div class="field wide"><label for="racename">${T('Name', 'Name')}</label><input id="racename" type="text" maxlength="60" autocomplete="off" placeholder="${T('z. B. Berliner Halbmarathon', 'e.g. Berlin Half Marathon')}" value="${e ? esc(e.name) : ''}"></div>
      <div class="field"><label for="racedate">${T('Datum', 'Date')}</label><input id="racedate" type="date" value="${e ? e.date : ''}"></div>
      <div class="field"><label for="racedist">${T('Distanz', 'Distance')}</label><select id="racedist">${Object.entries(SEASON.dist).map(([k, d]) => opt(k, d.label, cur)).join('')}${opt('custom', T('Andere Distanz', 'Other distance'), cur)}${opt('wfl', 'Wings for Life World Run', cur)}${opt('pace', 'Pace Race', cur)}</select></div>
      <div class="field${e && e.km ? '' : ' hide'}" id="racekmfield"><label for="racekm" id="racekmlabel">${raceKmLabel(cur)}</label><input id="racekm" type="text" inputmode="${cur === 'pace' ? 'numeric' : 'decimal'}" autocomplete="off" placeholder="${cur === 'pace' ? T('z. B. 12', 'e.g. 12') : T('z. B. 20', 'e.g. 20')}" value="${e && e.km ? esc(kmText(e.km)) : ''}"></div>
      <div class="field${fmt ? ' hide' : ''}" id="racesurffield"><label for="racesurf">${T('Untergrund', 'Surface')}</label><select id="racesurf">${opt('road', T('Straße', 'Road'), e && e.trail ? 'trail' : 'road')}${opt('trail', 'Trail', e && e.trail ? 'trail' : 'road')}</select></div>
      <div class="field${e && e.trail && !fmt ? '' : ' hide'}" id="racehmfield"><label for="racehm">${T('Höhenmeter bergauf', 'Climbing (m)')}</label><input id="racehm" type="text" inputmode="numeric" autocomplete="off" placeholder="${T('z. B. 150', 'e.g. 150')}" value="${e && e.hm !== undefined ? e.hm : ''}"></div>
      <div class="field${fmt ? ' hide' : ''}" id="racedarkfield"><label for="racedark">${T('Licht', 'Light')}</label><select id="racedark">${opt('', T('hell', 'daylight'), e && e.dark ? 'dark' : '')}${opt('dark', T('im Dunkeln', 'in the dark'), e && e.dark ? 'dark' : '')}</select></div>
      <p class="tiny hide" id="racetrailinfo"></p>
      <div class="field wide"><label for="raceprio">${T('Priorität', 'Priority')}</label><select id="raceprio">${opt('AA', T('AA – Jahreshighlight', 'AA – season highlight'), e ? (isTop(e) ? 'AA' : e.prio) : 'A')}${opt('A', T('A – Hauptziel', 'A – main goal'), e ? (isTop(e) ? 'AA' : e.prio) : 'A')}${opt('M', T('B – Zwischenziel', 'B – intermediate goal'), e ? e.prio : 'A')}${opt('B', T('C – Trainingslauf', 'C – training race'), e ? e.prio : 'A')}</select></div>
      <p class="tiny hide" id="racetopinfo"></p>
      <p class="tiny racefmtinfo${fmt ? '' : ' hide'}" id="racefmtinfo">${fmt ? raceFmtInfo(fmt, fmtVal(fmt, e && e.km ? kmText(e.km) : '')) : ''}</p>
      <p class="alert due racewarn hide" id="racewarn"></p>
      <div class="field wide${fmt ? ' hide' : ''}" id="racegoalfield"><label>${T('Zielzeit (optional)', 'Goal time (optional)')}</label>${timeFields('racegoal', e && !e.fmt && e.goal, T('Zielzeit', 'Goal time'))}</div>
      <div class="raceactions">${e ? `<button type="button" class="btn small danger" id="racedel">${T('Löschen', 'Delete')}</button><button type="button" class="btn small" id="racecancel">${T('Abbrechen', 'Cancel')}</button>` : ''}<button type="button" class="btn small primary" id="racesave">${e ? T('Speichern', 'Save') : T('Hinzufügen', 'Add')}</button></div>
    </div></div>
`;
  const own = `<div class="header">${T('Deine Rennen', 'Your races')}</div><div class="group" id="racelist">${list}</div>
    <p class="footer">${T('A = Hauptziel · B = Zwischenziel · C = Trainingslauf. Antippen zum Bearbeiten.', 'A = main goal · B = intermediate goal · C = training race. Tap to edit.')}</p>`;
  return e ? form + own : own + form; // beim Bearbeiten das Formular oben
}
function saveRaceFromForm() {
  const name = $('racename').value.trim(), date = $('racedate').value, sel = $('racedist').value, pv = $('raceprio').value, prio = pv === 'AA' ? 'A' : pv, goal = readTime('racegoal');
  for (const id of ['racename', 'racedate', 'racekm', 'racehm']) $(id).removeAttribute('aria-invalid'); markTime('racegoal', false);
  const fmt = sel === 'wfl' || sel === 'pace' ? sel : null, km = sel === 'custom' || fmt ? kmNum($('racekm').value) : null;
  if (sel === 'pace' && !(Number.isInteger(km) && km >= 1 && km <= PACE_RACE.levels)) { $('racekm').setAttribute('aria-invalid', 'true'); toast(T(`Bitte das Ziel-Level eingeben (1–${PACE_RACE.levels}).`, `Please enter the goal level (1–${PACE_RACE.levels}).`)); return; }
  if ((sel === 'custom' || sel === 'wfl') && (km === null || Number.isNaN(km) || km < 1 || km > 100)) { $('racekm').setAttribute('aria-invalid', 'true'); toast(sel === 'wfl' ? T('Bitte das Ziel in km eingeben (1–100).', 'Please enter the goal in km (1–100).') : T('Bitte die Distanz in km eingeben (1–100).', 'Please enter the distance in km (1–100).')); return; }
  const dist = sel === 'custom' || fmt ? distForKm(km) : sel;
  if (!name) { $('racename').setAttribute('aria-invalid', 'true'); toast(T('Bitte einen Namen eingeben.', 'Please enter a name.')); return; }
  if (!isDay(date)) { $('racedate').setAttribute('aria-invalid', 'true'); toast(T('Bitte ein Datum wählen.', 'Please choose a date.')); return; }
  if (!fmt && Number.isNaN(goal)) { markTime('racegoal', true); toast(T('Zielzeit prüfen: Minuten und Sekunden höchstens 59, z. B. 1 : 59 : 00.', 'Check the goal time: minutes and seconds at most 59, e.g. 1 : 59 : 00.')); return; }
  const trail = !fmt && $('racesurf').value === 'trail', hv = $('racehm').value.trim();
  if (trail && hv && !/^\d{1,4}$/.test(hv)) { $('racehm').setAttribute('aria-invalid', 'true'); toast(T('Höhenmeter als ganze Zahl eingeben, z. B. 150.', 'Enter the climbing as a whole number, e.g. 150.')); return; }
  const r = { id: raceEdit || uid(), name: name.slice(0, 60), date, dist, prio, goal: fmt ? null : goal, km };
  if (fmt) r.fmt = fmt;
  if (trail) { r.trail = true; if (hv) r.hm = Number(hv); }
  if (!fmt && $('racedark').value === 'dark') r.dark = true;
  // Jahreshighlight: ein anderes im selben Jahr wird zu A
  const was = pv === 'AA' ? races.find(x => x.id !== r.id && isTop(x) && x.date.slice(0, 4) === date.slice(0, 4)) : null;
  if (pv === 'AA') { r.top = true; if (was) delete was.top; }
  races = races.filter(x => x.id !== r.id).concat(r); persistRaces();
  toast(was ? T(`✓ ${name} ist dein Jahreshighlight – ${was.name} ist jetzt A.`, `✓ ${name} is your season highlight – ${was.name} is now A.`) : raceEdit ? T('✓ Rennen gespeichert.', '✓ Race saved.') : T(`✓ ${name} eingetragen.`, `✓ ${name} added.`)); raceEdit = null; renderRun();
}
function renderPlanGuide() {
  const dists = Object.entries(SEASON.dist);
  return `<div class="header">${T('Renntempo-Rechner', 'Race pace calculator')}</div><div class="group"><div class="raceform">
      <div class="field"><label for="pcdist">${T('Distanz', 'Distance')}</label><select id="pcdist">${dists.map(([k, d]) => `<option value="${k}"${k === 'hm' ? ' selected' : ''}>${esc(d.label)}</option>`).join('')}<option value="custom">${T('Andere Distanz', 'Other distance')}</option></select></div>
      <div class="field hide" id="pckmfield"><label for="pckm">${T('Distanz in km', 'Distance in km')}</label><input id="pckm" type="text" inputmode="decimal" autocomplete="off" placeholder="${T('z. B. 20', 'e.g. 20')}"></div>
      <div class="field wide"><label>${T('Zielzeit', 'Goal time')}</label>${timeFields('pctime', null, T('Zielzeit', 'Goal time'))}</div>
    </div><div class="panel" id="pcout"></div></div>
    <div class="header">${T('Wissen', 'Knowledge')}</div><div class="group manual">${SEASON_GUIDE.map(g => `<details data-acc="wissen"><summary class="row"><span class="txt"><b>${esc(g.title)}</b><small>${esc(g.sub)}</small></span><span class="chev"></span></summary><div class="panel"><ul>${g.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></details>`).join('')}</div>
    <p class="footer">${esc(SEASON.note)}</p>`;
}
function renderPace() {
  const out = $('pcout'); if (!out) return;
  const dist = $('pcdist').value, s = readTime('pctime'), ckm = dist === 'custom' ? kmNum($('pckm').value) : null;
  $('pckmfield').classList.toggle('hide', dist !== 'custom');
  markTime('pctime', Number.isNaN(s));
  if (dist === 'custom' && (ckm === null || Number.isNaN(ckm) || ckm < 1 || ckm > 100)) { out.innerHTML = `<p class="tiny">${T('Distanz in km eingeben, z. B. 20.', 'Enter the distance in km, e.g. 20.')}</p>`; return; }
  const d = dist === 'custom' ? { km: ckm, label: kmText(ckm) + ' km' } : SEASON.dist[dist];
  if (s === null || Number.isNaN(s)) { out.innerHTML = `<p class="tiny">${Number.isNaN(s) ? T('Minuten und Sekunden höchstens 59.', 'Minutes and seconds at most 59.') : T('Zielzeit eingeben, z. B. 1 : 59 : 00 oder 0 : 24 : 30.', 'Enter a goal time, e.g. 1 : 59 : 00 or 0 : 24 : 30.')}</p>`; return; }
  const marks = { '5k': [1, 2, 3, 4, 5], '10k': [2, 4, 5, 6, 8, 10], hm: [5, 10, 15, 20, d.km], marathon: [5, 10, 15, 20, 21.0975, 25, 30, 35, 40, d.km] }[dist]
    || [...Array.from({ length: Math.floor((d.km - 0.01) / 5) }, (_, i) => 5 * (i + 1)), d.km];
  out.innerHTML = `<div class="longnext"><b>${paceText(s, d.km)}</b><span>${esc(d.label)} in ${hms(s)} · ${kmText(Math.round(d.km / (s / 3600) * 10) / 10)} km/h · ${T('erste 2–3 km etwa', 'first 2–3 km about')} ${hms(s / d.km + 7)} /km</span></div>
    <div class="splits">${marks.map(k => `<span><small>${k === d.km ? T('Ziel', 'Finish') : k === 21.0975 ? T('Halbzeit', 'Halfway') : kmText(k) + ' km'}</small>${hms(s / d.km * k)}</span>`).join('')}</div>`;
}

/* ---------- Laufen → Plan → Bestzeiten: Ergebnisse je Distanz, Verlauf und Prognose ---------- */
const validResult = e => isObj(e) && typeof e.id === 'string' && isDay(e.date) && okNum(e.km, 0.4, 100)
  && Number.isInteger(e.time) && e.time >= 60 && e.time <= 86400 && (e.dist === null || e.dist === undefined || Object.prototype.hasOwnProperty.call(SEASON.dist, e.dist))
  && (e.name === undefined || (typeof e.name === 'string' && e.name.length <= 60)) && (e.trail === undefined || e.trail === true);
const resultsLoaded = loadList(KEYS.results, validResult);
let results = resultsLoaded.ok; const resultsKeep = resultsLoaded.keep;
function persistResults() { results.sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time); if (!store(KEYS.results, results.concat(resultsKeep))) saveFail(); renderBackupBanner(); }
results.sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
// Gruppe: Standarddistanz oder eigene km (auf 0,1 km)
const resultGroup = r => r.trail ? 'tr' + Math.round(r.km * 10) / 10 : r.dist || 'km' + Math.round(r.km * 10) / 10; // Trail: eigene Gruppe je km
const groupLabel = g => g === 'wfl' ? 'Wings for Life' : g === 'pace' ? 'Pace Race' : SEASON.dist[g] ? SEASON.dist[g].label : (g.startsWith('tr') ? 'Trail ' : '') + kmText(Number(g.slice(2))) + ' km';
// Wings for Life und Pace Race: eigene Reiter unter Bestzeiten (weiteste Strecke bzw. bestes Level), nicht als Zeit über eine Distanz
const wflResult = r => !!r.race && races.some(x => x.id === r.race && x.fmt === 'wfl');
const paceLevels = () => races.filter(r => r.fmt === 'pace' && r.level !== undefined).sort((a, b) => a.date.localeCompare(b.date));
const groupKm = g => SEASON.dist[g] ? SEASON.dist[g].km : Number(g.slice(2));
/* Riegel-Exponent je Distanz (ab 1.15): bis 10 km 1,06, Halbmarathon 1,09, Marathon 1,13, dazwischen linear. 1,06 für alle Distanzen
   unterschätzt bei Hobbyläufern die Zeit auf langen Strecken deutlich (Vickers & Vertosick 2016) – zu schneller Start, Einbruch hinten raus. */
const riegelExp = km => km <= 10 ? 1.06 : km <= 21.0975 ? 1.06 + 0.03 * (km - 10) / 11.0975 : Math.min(1.13, 1.09 + 0.04 * (km - 21.0975) / 21.0975);
const riegel = (t, from, to) => t * Math.pow(to / from, riegelExp(Math.max(from, to)));
// Für lange Rennen zählt ein aktuelles langes Ergebnis mit (ab 1.15): Prognose = die langsamere aus Form (10-km-Wert) und letztem
// Ergebnis ab 15 km der letzten 120 Tage – wer hinten raus einbricht, soll nicht nach der 10-km-Form planen
function longRef(today = localDay()) {
  const from = addDays(today, -120), l = results.filter(r => !r.trail && r.date >= from && r.date <= today).map(r => ({ r, km: groupKm(resultGroup(r)) })).filter(x => x.km >= 15 && x.km <= 43);
  return l.length ? l.reduce((a, b) => b.r.date > a.r.date ? b : a) : null;
}
let bestView = load(KEYS.bestview, null); if (!isObj(bestView)) bestView = {};
// Zeile über der eingeklappten Bestzeiten-Liste unter „Rennen“: je Distanz die beste Zeit (höchstens drei)
function bestsSummary() {
  const gs = bestGroups().filter(g => g !== 'wfl' && g !== 'pace').slice(0, 3);
  if (!gs.length) return T('Ergebnisse eintragen – daraus rechnet der Plan deine Tempos', 'Enter results – the plan derives your paces from them');
  return gs.map(g => { const b = results.filter(r => !wflResult(r) && resultGroup(r) === g).sort((a, c) => a.time - c.time)[0]; return `${groupLabel(g)} ${hms(b.time)}`; }).join(' · ');
}
function bestGroups() {
  const order = Object.keys(SEASON.dist), gs = [...new Set(results.filter(r => !wflResult(r)).map(resultGroup))];
  return gs.sort((a, b) => groupKm(a) - groupKm(b) || order.indexOf(a) - order.indexOf(b)).concat(results.some(wflResult) ? ['wfl'] : [], paceLevels().length ? ['pace'] : []);
}
function fmtBestCard(g) {
  const wfl = g === 'wfl', list = wfl ? results.filter(wflResult).sort((a, b) => a.date.localeCompare(b.date)) : paceLevels();
  const val = x => wfl ? x.km : x.level, best = list.reduce((a, b) => val(b) > val(a) ? b : a), first = list[0], gain = val(best) - val(first);
  const show = x => wfl ? `${kmText(x.km)} km` : `Level ${levelText(x.level)}`;
  return `<div class="group"><div class="panel" style="border:0;padding-top:12px" id="bestcard">
      <div class="longnext"><b>${esc(show(best))}</b><span>${wfl ? T('Weiteste Strecke', 'Furthest distance') + ` · ${hms(best.time)}` : T('Bestes Level', 'Best level')} · ${dateGerman(best.date)}${best.name ? ' · ' + esc(best.name) : ''}</span></div>
      <div class="metrics two">
        <div class="metric"><span>${T('Verbesserung', 'Improvement')}</span><b>${gain > 0 ? '+' + (wfl ? kmText(Math.round(gain * 10) / 10) + ' km' : levelText(Math.round(gain * 1000) / 1000)) : '–'}</b><small>${gain > 0 ? T(`seit ${dateGerman(first.date)}`, `since ${dateGerman(first.date)}`) : T('erstes Ergebnis', 'first result')}</small></div>
        <div class="metric"><span>${T('Ergebnisse', 'Results')}</span><b>${list.length}</b><small>${T('gesamt', 'total')}</small></div>
      </div>
      <p class="tiny">${wfl ? T('Die Zeit ist die des Catcher Cars bis dorthin. Wings for Life zählt für deine Trainingstempos mit (Riegel).', 'The time is the Catcher Car’s time to that point. Wings for Life counts for your training paces (Riegel).') : T('Level = geschaffte Runden, die Nachkommastellen zeigen die Meter der letzten Runde. Zählt wegen der Pausen nicht für die Trainingstempos.', 'Level = completed laps, the decimals show the metres of the last lap. Does not count for the training paces because of the breaks.')}</p>
    </div></div>
    <div class="header">${T('Ergebnisse', 'Results')} · ${esc(groupLabel(g))}</div><div class="group" id="bestlist">${list.slice().reverse().map(x => `<div class="row"><span class="dur">${dateGerman(x.date)}</span><span class="txt"><b>${esc(show(x))}${x === best ? ' 🏆' : ''}</b><small>${esc([wfl ? hms(x.time) : '', x.name || ''].filter(Boolean).join(' · '))}</small></span><button type="button" class="btn small danger" ${wfl ? `data-bestdel="${esc(x.id)}"` : `data-leveldel="${esc(x.id)}"`} aria-label="${T(`Ergebnis vom ${dateGerman(x.date)} löschen`, `Delete result of ${dateGerman(x.date)}`)}">${T('Löschen', 'Delete')}</button></div>`).join('')}</div>`;
}
// Bestzeiten im Zeitverlauf: jedes Ergebnis, das schneller war als alle davor
function pbSteps(list) { let best = Infinity; return list.filter(r => r.time < best ? (best = r.time, true) : false); }
function bestChart(list) {
  if (!list.length) return '';
  const W = 380, H = 200, l = 54, r = 14, top = 14, bottom = 166, pw = W - l - r;
  const t0 = new Date(list[0].date + 'T12:00:00').getTime(), t1 = new Date(list.at(-1).date + 'T12:00:00').getTime(), span = Math.max(1, t1 - t0);
  const x = e => list.length === 1 || t1 === t0 ? l + pw / 2 : l + (new Date(e.date + 'T12:00:00').getTime() - t0) / span * pw;
  let lo = Math.min(...list.map(e => e.time)), hi = Math.max(...list.map(e => e.time)); const pad = Math.max(30, (hi - lo) * 0.15); lo -= pad; hi += pad;
  const y = t => top + (t - lo) / (hi - lo) * (bottom - top); // schneller = oben
  const ticks = [0, 1 / 3, 2 / 3, 1].map(f => lo + (hi - lo) * f);
  const grid = ticks.map(t => `<line class="axis" x1="${l}" y1="${y(t)}" x2="${W - r}" y2="${y(t)}" stroke-dasharray="4 5"/><text class="lbl" x="${l - 6}" y="${y(t) + 4}" text-anchor="end" font-size="10.5">${hms(t)}</text>`).join('');
  const pb = pbSteps(list);
  let path = ''; pb.forEach((e, i) => { path += i ? ` H ${x(e).toFixed(1)} V ${y(e.time).toFixed(1)}` : `M ${x(e).toFixed(1)} ${y(e.time).toFixed(1)}`; });
  if (pb.length) path += ` H ${(list.length > 1 ? W - r : x(pb.at(-1)) ).toFixed(1)}`;
  const isPb = new Set(pb.map(e => e.id));
  const dots = list.map(e => `<circle class="dot${isPb.has(e.id) ? '' : ' other'}" cx="${x(e).toFixed(1)}" cy="${y(e.time).toFixed(1)}" r="${isPb.has(e.id) ? 5 : 4}" stroke-width="2"><title>${dateGerman(e.date)}: ${hms(e.time)}${e.name ? ' · ' + esc(e.name) : ''}</title></circle>`).join('');
  const first = list[0], last = list.at(-1);
  const labels = `<text class="lbl" x="${x(first)}" y="${H - 8}" text-anchor="${list.length > 1 ? 'start' : 'middle'}" font-size="10.5">${dateGerman(first.date)}</text>${list.length > 1 ? `<text class="lbl" x="${x(last)}" y="${H - 8}" text-anchor="end" font-size="10.5">${dateGerman(last.date)}</text>` : ''}`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${T(`Zeiten über ${esc(groupLabel(resultGroup(first)))} von ${dateGerman(first.date)} bis ${dateGerman(last.date)}, Bestzeit ${hms(Math.min(...list.map(e => e.time)))}`, `Times over ${esc(groupLabel(resultGroup(first)))} from ${dateGerman(first.date)} to ${dateGerman(last.date)}, best ${hms(Math.min(...list.map(e => e.time)))}`)}">${grid}<path class="line" d="${path}" fill="none" stroke-width="2.5" stroke-linejoin="round"/>${dots}${labels}<text class="lbl" x="${W - r}" y="${top - 2}" text-anchor="end" font-size="10.5">${T('schneller ↑', 'faster ↑')}</text></svg>`;
}
function renderBests() {
  const today = localDay(), gs = bestGroups(), g = gs.includes(bestView.group) ? bestView.group : gs[0];
  const own = !!g && /^km/.test(g); // eigene km vorbelegen – nicht bei Wings for Life / Pace Race
  const past = races.filter(r => r.date <= today && r.fmt !== 'pace' && !results.some(x => x.race === r.id)).slice(-12).reverse(); // Pace Race: Pausen verfälschen die Tempos
  const opt = (v, t, sel) => `<option value="${v}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`;
  let html = `<div class="header">${T('Ergebnis eintragen', 'Add result')}</div><div class="group"><div class="raceform">
      ${past.length ? `<div class="field wide"><label for="bestfrom">${T('Aus deinen Rennen übernehmen', 'Take from your races')}</label><select id="bestfrom"><option value="">${T('– auswählen –', '– choose –')}</option>${past.map(r => `<option value="${esc(r.id)}">${esc(dateGerman(r.date) + ' · ' + r.name + ' (' + raceLabel(r) + ')')}</option>`).join('')}</select></div>` : ''}
      <div class="field wide"><label for="bestname">${T('Name (optional)', 'Name (optional)')}</label><input id="bestname" type="text" maxlength="60" autocomplete="off" placeholder="${T('z. B. Berliner Halbmarathon oder Testlauf', 'e.g. Berlin Half Marathon or time trial')}"></div>
      <div class="field"><label for="bestdate">${T('Datum', 'Date')}</label><input id="bestdate" type="date" value="${today}" max="${today}"></div>
      <div class="field"><label for="bestdist">${T('Distanz', 'Distance')}</label><select id="bestdist">${Object.entries(SEASON.dist).map(([k, d]) => opt(k, d.label, SEASON.dist[g] ? g : '10k')).join('')}${opt('custom', T('Andere Distanz', 'Other distance'), own ? 'custom' : '')}</select></div>
      <div class="field${own ? '' : ' hide'}" id="bestkmfield"><label for="bestkm">${T('Distanz in km', 'Distance in km')}</label><input id="bestkm" type="text" inputmode="decimal" autocomplete="off" placeholder="${T('z. B. 20', 'e.g. 20')}" value="${own ? esc(kmText(groupKm(g))) : ''}"></div>
      <div class="field wide"><label>${T('Zeit', 'Time')}</label>${timeFields('besttime', null, T('Zeit', 'Time'))}</div>
      <div class="raceactions"><button type="button" class="btn small primary" id="bestsave">${T('Hinzufügen', 'Add')}</button></div>
    </div></div>
    <p class="footer">${T('Alle Ergebnisse eintragen, nicht nur Bestzeiten – die App erkennt neue Bestzeiten selbst und zeigt den Verlauf.', 'Enter all results, not only best times – the app detects new best times itself and shows the history.')}</p>`;
  if (!gs.length) return html + `<div class="group" style="margin-top:12px"><div class="row"><span class="txt"><b>${T('Noch keine Ergebnisse', 'No results yet')}</b><small>${T('Trag oben dein erstes Ergebnis ein.', 'Enter your first result above.')}</small></span></div></div>`;
  const tabs = `<div class="header">${T('Deine Bestzeiten', 'Your best times')}</div><div class="segmented" role="tablist" id="bestgroups" style="flex-wrap:wrap">${gs.map(x => `<button role="tab" type="button" data-bestgroup="${esc(x)}" aria-selected="${x === g}">${esc(groupLabel(x))}</button>`).join('')}</div>`;
  if (g === 'wfl' || g === 'pace') return html + tabs + fmtBestCard(g);
  const list = results.filter(r => resultGroup(r) === g && !wflResult(r)), pb = list.reduce((a, b) => b.time < a.time ? b : a), first = list[0], km = groupKm(g);
  const steps = pbSteps(list), gain = first.time - pb.time, isPb = new Set(steps.map(e => e.id));
  html += `${tabs}
    <div class="group"><div class="panel" style="border:0;padding-top:12px" id="bestcard">
      <div class="longnext"><b>${hms(pb.time)}</b><span>${T('Bestzeit', 'Best time')} ${esc(groupLabel(g))} · ${paceText(pb.time, km)} · ${dateGerman(pb.date)}${pb.name ? ' · ' + esc(pb.name) : ''}</span></div>
      <div class="metrics">
        <div class="metric"><span>${T('Verbesserung', 'Improvement')}</span><b>${gain > 0 ? '−' + hms(gain) : '–'}</b><small>${gain > 0 ? T(`seit ${dateGerman(first.date)}`, `since ${dateGerman(first.date)}`) : T('erste Bestzeit', 'first best time')}</small></div>
        <div class="metric"><span>${T('Bestzeiten', 'Best times')}</span><b>${steps.length}</b><small>${T('neue Bestwerte', 'new bests')}</small></div>
        <div class="metric"><span>${T('Ergebnisse', 'Results')}</span><b>${list.length}</b><small>${T('gesamt', 'total')}</small></div>
      </div>
      <div style="margin-top:10px" id="bestchart">${bestChart(list)}</div>
      <p class="tiny">${T('Punkte: alle Ergebnisse, kräftig = neue Bestzeit. Linie: Verlauf deiner Bestzeit.', 'Dots: all results, solid = new best time. Line: history of your best time.')}</p>
    </div></div>
    ${g.startsWith('tr') ? `<p class="footer">${T('Trail-Zeiten hängen an Höhenmetern und Untergrund – sie zählen nicht für deine Tempos und geben keine Prognose für die Straße.', 'Trail times depend on climbing and terrain – they don’t count for your paces and give no prediction for the road.')}</p>` : `<div class="header">${T('Prognose aus dieser Bestzeit', 'Prediction from this best time')}</div><div class="group"><div class="splits" style="padding:12px 16px" id="bestpred">${Object.entries(SEASON.dist).filter(([k]) => k !== g).map(([k, d]) => `<span><small>${esc(d.label)}</small>${hms(riegel(pb.time, km, d.km))}</span>`).join('')}</div></div>
    <div class="group" style="margin-top:12px"><details id="bestcalc"><summary class="row"><span class="txt"><b>${T('So wird gerechnet', 'How it is calculated')}</b><small>${T('Riegel-Formel mit deiner Bestzeit', 'Riegel formula with your best time')}</small></span><span class="chev"></span></summary><div class="panel">
      <p class="tiny">${T('Zeit₂ = Zeit₁ × (Distanz₂ ÷ Distanz₁)<sup>e</sup> – e = 1,06 bis 10 km, 1,09 Halbmarathon, 1,13 Marathon (für Hobbyläufer realistischer als überall 1,06)', 'time₂ = time₁ × (distance₂ ÷ distance₁)<sup>e</sup> – e = 1.06 up to 10 km, 1.09 half marathon, 1.13 marathon (more realistic for recreational runners than 1.06 everywhere)')}</p>
      <ul class="notes">${Object.entries(SEASON.dist).filter(([k]) => k !== g).map(([k, d]) => `<li>${esc(d.label)}: ${hms(pb.time)} × (${kmText(Math.round(d.km * 10000) / 10000)} ÷ ${kmText(km)})<sup>${riegelExp(Math.max(d.km, km)).toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</sup> = ${hms(pb.time)} × ${kmText(Math.round(riegel(1, km, d.km) * 1000) / 1000)} ≈ <b>${hms(riegel(pb.time, km, d.km))}</b> (${paceText(riegel(pb.time, km, d.km), d.km)})</li>`).join('')}</ul>
      <p class="tiny">${T('Fehlt der Umfang für die längere Distanz, wird es trotzdem schwer – beim ersten Marathon lieber noch etwas Puffer einplanen. Mehr unter <b>Laufen → Wissen → Tempo &amp; Tipps</b>.', 'If the volume for the longer distance is missing, it will still be tough – for a first marathon better plan some extra buffer. More under <b>Running → Knowledge → Pace &amp; tips</b>.')}</p>
    </div></details></div>`}
    <div class="header">${T('Ergebnisse', 'Results')} · ${esc(groupLabel(g))}</div><div class="group" id="bestlist">${list.slice().reverse().map(r => `<div class="row"><span class="dur">${dateGerman(r.date)}</span><span class="txt"><b>${hms(r.time)}${isPb.has(r.id) ? ' 🏆' : ''}</b><small>${paceText(r.time, r.km)}${r.name ? ' · ' + esc(r.name) : ''}</small></span><button type="button" class="btn small danger" data-bestdel="${esc(r.id)}" aria-label="${T(`Ergebnis vom ${dateGerman(r.date)} löschen`, `Delete result of ${dateGerman(r.date)}`)}">${T('Löschen', 'Delete')}</button></div>`).join('')}</div>`;
  return html;
}
function saveBestFromForm() {
  const date = $('bestdate').value, sel = $('bestdist').value, time = readTime('besttime'), name = $('bestname').value.trim().slice(0, 60);
  $('bestkm').removeAttribute('aria-invalid'); markTime('besttime', false);
  if (!isDay(date) || date > localDay()) { toast(T('Bitte ein Datum bis heute wählen.', 'Please choose a date up to today.')); return; }
  const km = sel === 'custom' ? kmNum($('bestkm').value) : SEASON.dist[sel].km;
  if (sel === 'custom' && (km === null || Number.isNaN(km) || km < 0.4 || km > 100)) { $('bestkm').setAttribute('aria-invalid', 'true'); toast(T('Bitte die Distanz in km eingeben.', 'Please enter the distance in km.')); return; }
  if (time === null || Number.isNaN(time)) { markTime('besttime', true); toast(T('Bitte die Zeit eintragen (Minuten und Sekunden höchstens 59).', 'Please enter the time (minutes and seconds at most 59).')); return; }
  const r = { id: uid(), date, km, time, dist: sel === 'custom' ? null : sel };
  if (name) r.name = name;
  const from = $('bestfrom') && $('bestfrom').value; if (from) r.race = from;
  storeResult(r); renderRun();
}
// Ergebnis speichern (Bestzeiten oder Startseite): neue Bestzeit erkennen, Ansicht auf die Distanz stellen
function storeResult(r) {
  const g = resultGroup(r), before = results.filter(x => resultGroup(x) === g), wasPb = before.length && before.every(x => r.time < x.time);
  results.push(r); persistResults(); const after = raceVolNote(r.date); bestView.group = wflResult(r) ? 'wfl' : g; store(KEYS.bestview, bestView);
  if (wflResult(r)) { toast(T(`✓ ${r.name}: ${kmText(r.km)} km gespeichert (${hms(r.time)})`, `✓ ${r.name}: ${kmText(r.km)} km saved (${hms(r.time)})`) + after); return; }
  toast((wasPb ? T(`🏆 Neue Bestzeit über ${groupLabel(g)}: ${hms(r.time)} (−${hms(Math.min(...before.map(x => x.time)) - r.time)})`, `🏆 New best time over ${groupLabel(g)}: ${hms(r.time)} (−${hms(Math.min(...before.map(x => x.time)) - r.time)})`) : T(`✓ ${hms(r.time)} über ${groupLabel(g)} gespeichert`, `✓ ${hms(r.time)} over ${groupLabel(g)} saved`)) + after);
}
function bestPrefill(id) {
  const r = races.find(x => x.id === id); if (!r) return;
  $('bestname').value = r.name; $('bestdate').value = r.date;
  $('bestdist').value = r.km ? 'custom' : r.dist; $('bestkmfield').classList.toggle('hide', !r.km); $('bestkm').value = r.km ? kmText(r.km) : '';
  const f = $('besttime').querySelector('[data-tpart="0"]'); if (f) f.focus();
}

/* ---------- Startseite „Heute“: beim Öffnen der App, ohne untere Leiste ----------
   Oben offene Einträge und was heute dran ist (mit Start), darunter die Woche (mit Jahresziel), „Rennbereit?“ und „Mehr“. Die Bereiche über die Leiste. */
// Mobility: bis zum Ende geführte Routinen zählen für die Woche (nur Datum und Titel)
const normMobLog = v => Array.isArray(v) ? v.filter(e => isObj(e) && isDay(e.d) && typeof e.t === 'string').map(e => ({ d: e.d, t: e.t.slice(0, 60) })).sort((a, b) => a.d.localeCompare(b.d)).slice(-2000) : [];
const getMobLog = () => normMobLog(load(KEYS.moblog, []));
const putMobLog = v => store(KEYS.moblog, normMobLog(v));
// Kurs-/Gym-Tage abhaken (z. B. Blaze): Tag + Name, zählt in der Woche als Kraft-Einheit
const normGymLog = v => Array.isArray(v) ? v.filter(e => isObj(e) && isDay(e.d) && typeof e.n === 'string').map(e => ({ d: e.d, n: e.n.slice(0, 30) })).sort((a, b) => a.d.localeCompare(b.d)).slice(-2000) : [];
const getGymLog = () => normGymLog(load(KEYS.gymlog, []));
const putGymLog = v => store(KEYS.gymlog, normGymLog(v));
const gymDone = d => getGymLog().some(e => e.d === d);
/* Sauna (ab 1.7, Mobility → Recovery): ein Eintrag je Tag { d, g? } mit optional der Anzahl Gänge (1–6), im Backup und Sync.
   Sauna-Tage aus Profil → Trainingswoche stehen in „Heute dran“ – mit einem Hinweis passend zum Training (saunaHint). */
const normSaunaLog = v => { if (!Array.isArray(v)) return []; const m = new Map(); for (const e of v) if (isObj(e) && isDay(e.d)) m.set(e.d, Object.assign({ d: e.d }, Number.isInteger(e.g) && e.g >= 1 && e.g <= 6 ? { g: e.g } : {})); return [...m.values()].sort((a, b) => a.d.localeCompare(b.d)).slice(-2000); };
const getSaunaLog = () => normSaunaLog(load(KEYS.saunalog, []));
const putSaunaLog = v => store(KEYS.saunalog, normSaunaLog(v));
const saunaOn = d => getSaunaLog().find(e => e.d === d) || null;
const gaengeText = g => g ? T(`${g} ${g === 1 ? 'Gang' : 'Gänge'}`, `${g} ${g === 1 ? 'round' : 'rounds'}`) : '';
/* Hinweis für einen Sauna-Tag, wichtigster zuerst: Rennen heute oder morgen → lieber keine Sauna (Flüssigkeit, frische Beine,
   nach Halbmarathon und Marathon zusätzlich Kreislauf). Harter Lauf heute → erst laufen, dann Sauna; morgen → heute mild. Krafttag → danach. */
function saunaHint(day) {
  const next = addDays(day, 1), wd = new Date(day + 'T12:00:00').getDay(), race = d => races.find(r => r.date === d && !r.dns);
  const hard = d => { if (!mod('laufen') || runnerLevel() === 'beginner') return null; const it = plannedRunsOn(d).find(o => o.kind === 'long' || ((o.kind === 'quality' || o.kind === 'quality2') && !o.easy)); return it ? it.title : null; };
  const r0 = race(day), r1 = race(next);
  if (r0) return { warn: true, text: T(`Heute ${r0.name}: danach keine Sauna – frühestens morgen, dann kurz und mild.`, `${r0.name} today: no sauna afterwards – tomorrow at the earliest, then short and mild.`) };
  if (r1) return { warn: true, text: T(`Morgen ${r1.name}: heute lieber keine Sauna – sie kostet Flüssigkeit und frische Beine.`, `${r1.name} tomorrow: better skip the sauna today – it costs fluid and fresh legs.`) };
  const h0 = hard(day); if (h0) return { text: T(`Erst ${h0}, dann Sauna – vorher trinken und etwas essen, dann 2–3 Gänge.`, `${h0} first, then sauna – drink and eat something first, then 2–3 rounds.`) };
  const h1 = hard(next); if (h1) return { text: T(`Morgen ${h1}: heute mild – 2 Gänge und viel trinken.`, `${h1} tomorrow: keep it mild today – 2 rounds and plenty to drink.`) };
  if (mod('kraft') && strengthDays().includes(wd)) return { text: gymOn(wd) ? T(`Nach ${gymOn(wd)}: erst trinken, dann 2–3 Gänge.`, `After ${gymOn(wd)}: drink first, then 2–3 rounds.`) : T('Nach dem Krafttraining: erst trinken, dann 2–3 Gänge.', 'After strength training: drink first, then 2–3 rounds.') };
  return { text: T('2–3 Gänge à 8–12 Min., dazwischen abkühlen und ruhen, viel trinken.', '2–3 rounds of 8–12 min, cool down and rest in between, drink plenty.') };
}
function logMobility(title) { putMobLog(getMobLog().concat({ d: localDay(), t: String(title) })); if (area === 'start') renderStart(); }
const daysAgo = d => { const n = Math.round((new Date(localDay() + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5); return n <= 0 ? T('heute', 'today') : n === 1 ? T('gestern', 'yesterday') : T(`vor ${n} Tagen`, `${n} days ago`); };
const daysTo = d => Math.round((new Date(d + 'T12:00:00') - new Date(localDay() + 'T12:00:00')) / 864e5);
const START_ICON = {
  kraft: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  laufen: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2v5M11 15l1.5-5L9 11 7 14M12.5 10l3 2.5 3-1"/>',
  mobility: '<circle cx="12" cy="4.5" r="1.8"/><path d="M5 9l7 1.5L19 9M12 10.5V15l-4 6M12 15l4 6"/>',
  profil: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c1.2-4 4.1-6 7.5-6s6.3 2 7.5 6"/>',
  mehr: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3.2"/>',
  sauna: '<path d="M8 20c-1.6-1.8 1.6-3.4 0-5.2S9.6 11.4 8 9.6M12 20c-1.6-1.8 1.6-3.4 0-5.2s1.6-3.4 0-5.2M16 20c-1.6-1.8 1.6-3.4 0-5.2s1.6-3.4 0-5.2M5 5.5h14"/>'
};
const startIcon = (k, cls = '') => `<span class="sicon si-${k}${cls}" aria-hidden="true"><svg viewBox="0 0 24 24">${START_ICON[k]}</svg></span>`;
// Was heute dran ist: aus dem Saisonplan (mit Abhaken/Verschieben), sonst aus den Tagen im Profil; dazu der Lauf-Einstieg
function todayItems() {
  const today = localDay(), wd = new Date(today + 'T12:00:00').getDay(), w = profile.week, out = [], sk = sickState(today);
  out.sick = sk; if (sk && sk.phase === 'sick' && sk.level === 'body') return out; // ab 1.16: krank → heute nichts
  const kraft = (pk = plan) => { const ex = exList(pk); return { kind: 'strength', title: `${T('Kraft', 'Strength')} · ${tr(PLANS[pk].tab)}`, detail: `${ex.length} ${T("Übungen", "exercises")} · ${Math.round(phaseSecs(pk, 1) / 60)} ${T("Min.", "min")}`, act: 'kraft', plan: pk, need: planNeeds(pk) }; };
  // Mobility-Tag: Routine des Tages
  // Sauna-Tag (oder heute schon eingetragen): mit Hinweis passend zum Training
  const saunaItem = () => { const s = saunaOn(today); if (!mod('mobility') || (sk && sk.phase === 'sick' && !INJURY(sk.level) && !s) || !((w.sauna.includes(wd) && !optOff('sauna', today)) || s)) return null; return { kind: 'sauna', key: 'sauna', drop: 'sauna', title: 'Sauna', detail: s ? gaengeText(s.g) : '', tip: s ? '' : saunaHint(today).text, act: 'sauna', done: !!s }; };
  const hurt = sk && sk.phase === 'sick' && INJURY(sk.level), legHurt = hurt && sk.level === 'leg';
  const mobItem = () => { const done = getMobLog().some(e => e.d === today); if (!mod('mobility') || !w.mobility.includes(wd) || (optOff('mob', today) && !done)) return null; const r = mobRoutineOn(wd); return { kind: 'mobility', title: `Mobility · ${tr(r.title)}`, detail: [tr(r.time), hurt ? T('nur schmerzfrei', 'pain-free only') : ''].filter(Boolean).join(' · '), act: 'mob', mob: MOBILITY.routines.indexOf(r), done, drop: 'mob' }; };
  if (runnerLevel() === 'beginner' || !mod('laufen')) {
    const s = getStarter(), doneToday = s.log.some(x => x.d === today);
    if (mod('laufen') && (doneToday || (s.done < STARTER_N && !legHurt))) out.push({ kind: 'starter', title: T(`Lauf-Einstieg · Woche ${s.week + 1}`, `Running starter · week ${s.week + 1}`), detail: starterSummary(s.week), act: 'starter', done: doneToday });
    const mi = mobItem(); if (mi) out.push(mi);
    if (strengthDays().includes(wd)) out.push(gymOn(wd) ? { kind: 'strength', gym: gymOn(wd), title: `${T('Kurs', 'Class')} · ${gymOn(wd)}`, detail: T('im Studio', 'at the gym'), act: 'gym', done: gymDone(today) } : kraft(dayPlan(wd, today) || sickPlan(plan, today) || plan));
    const si = saunaItem(); if (si) out.push(si);
    return out;
  }
  const S = seasonPlan(), x = S.weeks[0];
  const all = x ? weekSchedule(x).filter(o => o.d === wd) : null, items = all ? all.filter(o => !o.skip) : [
    w.quality === wd && { kind: 'quality', key: 'quality', title: T('Qualität', 'Quality'), detail: T('Intervall oder Tempo', 'Intervals or tempo') },
    w.long === wd && { kind: 'long', key: 'long', title: T('Longrun', 'Long run'), detail: hrize(T('locker, Zone 2', 'easy, Zone 2')) },
    w.group === wd && { kind: 'group', key: 'group', title: T('Laufgruppe', 'Running group'), detail: hrize(T('locker, Zone 2', 'easy, Zone 2')) },
    strengthDays().includes(wd) && { kind: 'strength', key: 'strength-' + wd, plan: dayPlan(wd, today), base: '', sameDay: [w.quality, w.long].includes(wd) ? 'hard' : w.group === wd ? 'easy' : null },
    ...w.extras.map((e, i) => ({ e, i })).filter(({ e }) => e.d === wd).map(({ e, i }) => ({ kind: extraKind(e), key: 'x' + i, recovery: e.type === 'recovery', title: extraTitle(e), detail: e.type === 'easy' ? hrize(T('locker, Zone 2', 'easy, Zone 2')) : e.type === 'recovery' ? recoveryDetail() : e.type === 'quality' ? T('Intervall oder Tempo', 'Intervals or tempo') : '' }))].filter(Boolean);
  const swapped = all ? all.find(o => o.swapped) : (swapIn(items, today), addIn(items, today), items.find(o => o.swapped));
  if (!x) items.forEach(o => sickAdjust(o, sk, gymOn(wd)));
  const injRun = (all || items).some(o => o.injured); // Bein verletzt: statt des Laufs Ausdauer ohne Laufen
  if (!x) items.splice(0, items.length, ...items.filter(o => !o.skip));
  // Kraft am Lauftag: der Hinweis steht kurz in einer eigenen Zeile (im Wochenplan ausführlicher)
  const tip = it => !it.sameDay || injRun ? '' : it.base && /Beinübungen|leg exercises/.test(it.base) ? T('Nach dem Lauf', 'After the run') : it.sameDay === 'hard' ? T('Nach dem Lauf, ohne schwere Beinübungen', 'After the run, no heavy leg exercises') : T('Nach dem Lauf oder mit ein paar Stunden Abstand', 'After the run or a few hours apart');
  // ein heute eingetragener Lauf hakt den geplanten Lauf ab (auch ohne Saisonplan)
  const ranToday = ranOn(today);
  // Entlastungswoche: Kraft mit gleichem Gewicht, aber weniger Sätzen; Kurs lockerer
  const deload = pk => { const m = PLANS[pk] && PLANS[pk].mode; return m === 'sets' ? T('Entlastungswoche: gleiches Gewicht, je Übung 1 Satz weniger', 'Deload week: same weight, 1 set less per exercise') : m === 'tabata' || m === 'emom' ? T('Entlastungswoche: eine Runde weniger einstellen', 'Deload week: set one round less') : T('Entlastungswoche: gleiches Gewicht, den Zirkel nach etwa zwei Dritteln der Zeit beenden (⏭)', 'Deload week: same weight, end the circuit after about two thirds of the time (⏭)'); };
  const cutTip = (it, gym) => [tip(it), x && x.cut ? (gym ? T('Entlastungswoche: etwas lockerer als sonst', 'Deload week: a bit easier than usual') : deload(it.plan || plan)) : ''].filter(Boolean).join(' · ');
  const gymItem = it => ({ kind: 'strength', gym: gymOn(wd), key: it.key || 'strength-' + wd, title: `${T('Kurs', 'Class')} · ${gymOn(wd)}`, detail: it.sameDay ? it.base : it.detail || T('im Studio', 'at the gym'), act: 'gym', done: it.done || gymDone(today), tip: cutTip(it, true) });
  for (const it of items) out.push(Object.assign(it.kind === 'strength' && !it.swap && !it.extraAdd && gymOn(wd) ? gymItem(it) : it.kind === 'strength' ? Object.assign(kraft(it.plan || sickPlan(plan, today) || plan), { key: it.key, swap: it.swap, extraAdd: it.extraAdd, done: it.done, note: it.sameDay ? it.base : it.detail, tip: cutTip(it, false) }) : Object.assign({}, it, { act: RUN(it) ? 'plan' : null, done: it.done || (RUN(it) && ranToday) }), { sched: !!all }));
  if (injRun) out.push({ kind: 'rest', key: 'inj', title: T('Ausdauer ohne Laufen', 'Cardio without running'), detail: T('statt des Laufs: Rad, Crosstrainer, Schwimmen oder Aquajogging – locker, etwa so lange wie der Lauf, nur schmerzfrei', 'instead of the run: bike, cross trainer, swimming or aqua jogging – easy, about as long as the run, pain-free only') });
  const mi = mobItem(); if (mi) out.push(mi);
  // getauscht zu Mobility oder Ruhetag (Lauf und Kraft kommen schon aus dem Plan)
  const sw = daySwap[today];
  if (swapped && sw && sw.to === 'mob' && !mi) { const r = mobRoutineOn(wd); out.push({ kind: 'mobility', key: 'swap', swap: true, title: `Mobility · ${tr(r.title)}`, detail: `${tr(r.time)} · ${T(`heute statt ${swapWas(swapped, wd)}`, `today instead of ${swapWas(swapped, wd)}`)}`, act: 'mob', mob: MOBILITY.routines.indexOf(r), done: getMobLog().some(e => e.d === today) }); }
  const ad = dayAdd[today];
  if (ad && ad.to === 'mob' && !out.some(o => o.kind === 'mobility')) { const r = mobRoutineOn(wd); out.push({ kind: 'mobility', key: 'add', extraAdd: true, title: `Mobility · ${tr(r.title)}`, detail: `${tr(r.time)} · ${T('heute zusätzlich', 'extra today')}`, act: 'mob', mob: MOBILITY.routines.indexOf(r), done: getMobLog().some(e => e.d === today) }); }
  if (swapped && sw && sw.to === 'rest') out.push({ kind: 'rest', key: 'swap', swap: true, title: T('Ruhetag', 'Rest day'), detail: T(`heute statt ${swapWas(swapped, wd)}`, `today instead of ${swapWas(swapped, wd)}`) });
  const si = saunaItem(); if (si) out.push(si);
  out.deload = !!(x && x.cut); // für die Überschrift „Heute dran · Entlastungswoche“
  return out;
}
/* Jahresziel: gelaufene km im Jahr (einzelne Läufe und Rennen nach Datum, Wochensummen nach dem Donnerstag ihrer Woche),
   Soll bis heute linear, Hochrechnung aus dem bisherigen Schnitt. Vorschlag: Vorjahr (bei Lücken aus den Wochen mit Einträgen
   hochgerechnet) + 5 %, höchstens + 10 %; plant der Saisonplan für die A-Rennen mehr, gilt der höhere Wert. */
function yearKm(y) {
  const runs = allRuns().filter(r => r.date.startsWith(y + '-')), runWk = new Set(runLog.map(r => weekStart(r.date)));
  const sums = runWeeks.filter(e => !runWk.has(e.week) && addDays(e.week, 3).startsWith(y + '-') && typeof e.km === 'number');
  const weeks = new Set(runs.map(r => weekStart(r.date)).concat(sums.map(e => e.week)));
  return { km: rd1(runs.reduce((a, r) => a + r.km, 0) + sums.reduce((a, e) => a + e.km, 0)), weeks: weeks.size };
}
const yearDays = y => (new Date(`${Number(y) + 1}-01-01T12:00:00`) - new Date(`${y}-01-01T12:00:00`)) / 864e5;
function yearSuggest(y) {
  const prev = yearKm(Number(y) - 1), r50 = v => Math.max(50, Math.round(v / 50) * 50);
  const base = prev.weeks >= 8 ? (prev.weeks < 50 ? prev.km / prev.weeks * 52 : prev.km) : null;
  const S = seasonPlan(), today = localDay(), done = yearKm(y).km;
  const planned = S.weeks.filter(x => x.week >= weekStart(today) && addDays(x.week, 3).startsWith(y + '-') && typeof x.km === 'number');
  const rest = Math.max(0, Math.round((new Date(`${Number(y) + 1}-01-01T12:00:00`) - new Date(today + 'T12:00:00')) / 6048e5) - planned.length);
  const avg = loadFor(weekStart(today)).avg || 0, plan = planned.length ? done + planned.reduce((a, x) => a + x.km, 0) + rest * avg : null;
  if (base === null && plan === null) return avg ? { km: r50(avg * 52), why: T('aus deinem Schnitt der letzten 4 Wochen', 'from your average of the last 4 weeks') } : null;
  const up = base === null ? null : Math.min(base * 1.05, base * 1.1);
  if (plan !== null && (up === null || plan > up)) return { km: r50(plan), why: T('aus dem Saisonplan für deine Rennen', 'from the season plan for your races') };
  return { km: r50(up), why: prev.weeks < 50 ? T(`Vorjahr ${kmText(prev.km)} km, hochgerechnet aus ${prev.weeks} Wochen, + 5 %`, `last year ${kmText(prev.km)} km, projected from ${prev.weeks} weeks, + 5 %`) : T(`Vorjahr ${kmText(prev.km)} km + 5 %`, `last year ${kmText(prev.km)} km + 5 %`) };
}
/* Wochenleiste Mo–So: Punkt gefüllt = trainiert (Lauf, Kraft, Kurs, Mobility), Ring = geplant, gedämpft = geplant und vorbei ohne Eintrag */
function weekStrip() {
  const today = localDay(), wk = weekStart(today), w = profile.week, x = runnerLevel() === 'beginner' ? null : seasonPlan().weeks[0];
  const items = x ? weekSchedule(x).filter(o => !o.skip) : null, mob = getMobLog();
  const planned = (wd, d) => mobPlanned(d) || (items ? items.some(o => o.d === wd && (RUN(o) ? mod('laufen') : o.kind !== 'strength' || mod('kraft'))) : strengthDays().includes(wd) || (mod('laufen') && ([w.quality, w.long, w.group].includes(wd) || w.extras.some(e => e.d === wd))));
  return `<div class="sstrip" role="group" aria-label="${T('Woche', 'Week')}">${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = addDays(wk, i), wd = new Date(d + 'T12:00:00').getDay(), done = d <= today && (ranOn(d) || saved.some(e => e.date === d) || gymDone(d) || mob.some(e => e.d === d)), pl = planned(wd, d);
    const cls = done ? 'done' : pl ? (d < today ? 'miss' : 'plan') : 'rest', st = done ? T('trainiert', 'trained') : pl ? (d < today ? T('geplant, nichts eingetragen', 'planned, nothing logged') : T('geplant', 'planned')) : T('frei', 'rest');
    return `<button type="button" class="sday ${cls}${d === today ? ' today' : ''}${d === stripDay ? ' sel' : ''}" data-stripday="${d}" aria-pressed="${d === stripDay}" aria-label="${esc(`${WD_LONG[wd]} ${dateGerman(d)}: ${st}`)}"><small>${WD[wd]}</small><b>${Number(d.slice(8))}</b><i></i></button>`;
  }).join('')}</div>${stripDay ? stripInfo(stripDay) : ''}`;
}
// Angetippter Tag: was geplant war bzw. ist, was erledigt ist – und bei einem offenen Lauf „Eintragen“ für genau diesen Tag
let stripDay = null, logPick = null;
function stripInfo(d) {
  const today = localDay(), wd = new Date(d + 'T12:00:00').getDay(), runs = mod('laufen') ? plannedRunsOn(d) : [], ran = ranOn(d), rows = [];
  if (mod('mobility') && profile.week.mobility.includes(wd)) { const done = getMobLog().some(e => e.d === d); if (done || !optOff('mob', d)) rows.push(`<li>${esc('Mobility · ' + tr(mobRoutineOn(wd).title))}${done ? ' <span class="chkok">✓</span>' : ''}</li>`); }
  if (strengthDays().includes(wd)) { const done = saved.some(e => e.date === d) || gymDone(d); rows.push(`<li>${esc(strengthTitle(wd, d))}${done ? ' <span class="chkok">✓</span>' : ''}</li>`); }
  for (const it of runs) rows.push(`<li>${esc(it.title)}${ran ? ' <span class="chkok">✓</span>' : d <= today ? ` <button type="button" class="btn small primary" data-logpick="${d}|${esc(it.key)}">${T('Eintragen', 'Log')}</button>` : ''}</li>`);
  if (ran && !runs.length) rows.push(`<li>${T('Lauf', 'Run')} <span class="chkok">✓</span></li>`);
  return `<div class="sstripinfo"><b>${esc(dayLabel(d))}</b>${rows.length ? `<ul>${rows.join('')}</ul>` : `<p>${T('Nichts geplant – Ruhetag.', 'Nothing planned – rest day.')}</p>`}</div>`;
}
/* Lauf-Adventskalender (ab 1.11, Idee aus einem Insta-Post; Ziel und Texte eigene): 24 Türchen vom 1. bis 24. Dezember.
   Ziel sind nicht feste 100 km, sondern die km deines Plans bis Heiligabend (Wochen-km je Tag anteilig, auf 5 gerundet) – so treibt
   der Kalender nicht über den Plan hinaus. Ein Türchen ist geschafft, wenn du an dem Tag trainiert hast oder nichts geplant war:
   Pause zählt mit. Ab 25. November ein Vorgeschmack, am 25. und 26. Dezember die Bilanz. ✕ blendet ihn für dieses Jahr aus (nur dieses Gerät). */
let adventPick = null;
function adventCard() {
  if (!mod('laufen') || runnerLevel() === 'beginner') return '';
  const today = localDay(), y = today.slice(0, 4), d1 = `${y}-12-01`, d24 = `${y}-12-24`;
  if (today < `${y}-11-25` || today > `${y}-12-26` || load(KEYS.advent, null) === y) return '';
  // Wochen-km aus dem Plan: ab dieser Woche aus dem heutigen Plan, vergangene Dezemberwochen aus dem Plan jener Woche
  const S = seasonPlan(), wkKm = {}, kmOf = wk => {
    if (!(wk in wkKm)) { const x = S.weeks.find(w => w.week === wk) || (wk < weekStart(today) ? seasonPlan(wk).weeks[0] : null); wkKm[wk] = x && typeof x.km === 'number' ? x.km : null; }
    return wkKm[wk];
  };
  const days = Array.from({ length: 24 }, (_, i) => addDays(d1, i)), perDay = days.map(d => kmOf(weekStart(d)));
  const known = perDay.every(k => k !== null), goal = known ? Math.max(20, Math.round(perDay.reduce((a, k) => a + k / 7, 0) / 5) * 5) : 100;
  const ran = allRuns().filter(r => r.date >= d1 && r.date <= d24 && r.date <= today).reduce((a, r) => a + (Number(r.km) || 0), 0);
  const soll = known ? Math.round(days.filter(d => d <= today).reduce((a, d, i) => a + perDay[i] / 7, 0)) : null;
  const w = profile.week, mob = getMobLog(), cache = {};
  const trained = d => ranOn(d) || saved.some(e => e.date === d) || gymDone(d) || mob.some(e => e.d === d);
  const planned = d => { const wd = new Date(d + 'T12:00:00').getDay(); return plannedRunsOn(d, cache).length > 0 || (mod('kraft') && strengthDays().includes(wd)) || mobPlanned(d); };
  const door = (d, i) => {
    const n = i + 1, st = d > today ? 'closed' : trained(d) ? 'done' : d === today ? 'open' : planned(d) ? 'miss' : 'rest';
    const lab = { closed: T(`Türchen ${n}: noch zu`, `Door ${n}: still closed`), done: T(`Türchen ${n}: trainiert`, `Door ${n}: trained`), open: T(`Türchen ${n}: heute`, `Door ${n}: today`), miss: T(`Türchen ${n}: ausgelassen`, `Door ${n}: skipped`), rest: T(`Türchen ${n}: Pause`, `Door ${n}: rest`) }[st];
    return `<button type="button" class="advdoor ${st}${d === today ? ' today' : ''}${adventPick === n ? ' sel' : ''}"${st === 'closed' ? ' disabled' : ` data-advent="${n}"`} aria-label="${esc(lab)}">${st === 'done' || st === 'rest' ? '✓' : n}</button>`;
  };
  const tip = adventPick && days[adventPick - 1] <= today ? `<p class="advtip"><b>${T(`Türchen ${adventPick}`, `Door ${adventPick}`)}</b> ${esc(ADVENT_TIPS[adventPick - 1])}</p>` : '';
  const head = today < d1 ? T(`Ab 1. Dezember: 24 Türchen bis Heiligabend. Dein Ziel: ca. ${goal} km – so viel sieht dein Plan bis dahin vor.`, `From 1 December: 24 doors until Christmas Eve. Your goal: about ${goal} km – as much as your plan has until then.`)
    : today > d24 ? T(`${kmText(Math.round(ran * 10) / 10)} km seit dem 1. Dezember – frohe Weihnachten!`, `${kmText(Math.round(ran * 10) / 10)} km since 1 December – merry Christmas!`)
    : `<b>${kmText(Math.round(ran * 10) / 10)}</b> ${T(`von ${goal} km bis Heiligabend`, `of ${goal} km until Christmas Eve`)}${soll !== null ? ` · ${T(`Plan bis heute ca. ${soll} km`, `plan until today about ${soll} km`)}` : ''}`;
  return `<div class="scard" id="advent"><p class="skicker">${T('Lauf-Adventskalender', 'Running advent calendar')}<button type="button" class="advhide" data-adventhide aria-label="${T('Adventskalender ausblenden', 'Hide advent calendar')}">✕</button></p>
    <p class="advhead">${head}</p>${today >= d1 && today <= d24 ? `<span class="sbar"><span class="b-run" style="width:${Math.min(100, Math.round(ran / goal * 100))}%"></span></span>` : ''}
    <div class="advgrid">${days.map(door).join('')}</div>${tip}
    ${today <= d24 ? `<p class="tiny">${T('Ein Türchen ist geschafft, wenn du an dem Tag trainiert hast – oder nichts geplant war. Pause zählt mit.', 'A door counts when you trained that day – or nothing was planned. Rest counts too.')}</p>` : ''}</div>`;
}
/* Rennbereit? (Startseite, nur A-Rennen): Würdest du das Rennen mit deinem aktuellen Training schaffen – und, mit Zielzeit, in dieser Zeit?
   Schaffen (Faustregeln für Hobbyläufer): längster Lauf im Zeitraum und Ø km pro Woche der letzten 4 vollen Wochen –
   5 km: Lauf ≥ 4 km (4 Wochen) · 10 km: ≥ 8 km (4 Wochen), Ø 15 km · HM: ≥ 16 km (6 Wochen), Ø 25 km · Marathon: ≥ 28 km (8 Wochen), Ø 40 km;
   andere Strecken dazwischen umgerechnet. Zielzeit: Prognose aus der aktuellen Form (Riegel, wie die Trainingstempos) höchstens die Zielzeit.
   Pace Race: Form reicht bis zum Ziel-Level. Wings for Life: Form reicht bis zu den Ziel-km. Mit Ziel, aber ohne Ergebnis: keine Prognose → „noch nicht“. */
const READY_PTS = [[5, 4, 0, 28], [10, 8, 15, 28], [21.0975, 16, 25, 42], [42.195, 28, 40, 56]]; // [km, längster Lauf, Ø km/Woche, Tage]
function readyNeed(km) {
  const P = READY_PTS;
  if (km <= P[0][0]) return { long: Math.max(1, Math.round(km * 0.8)), week: 0, days: 28 };
  for (let i = 0; i < P.length - 1; i++) if (km <= P[i + 1][0]) {
    const f = (km - P[i][0]) / (P[i + 1][0] - P[i][0]), L = j => P[i][j] + f * (P[i + 1][j] - P[i][j]);
    return { long: Math.round(L(1)), week: Math.round(L(2)), days: Math.round(L(3) / 7) * 7 };
  }
  return { long: 30, week: 45, days: 56 };
}
function readiness(km, today = localDay()) {
  const n = readyNeed(km), from = addDays(today, -n.days), runs = allRuns().filter(r => r.date > from && r.date <= today), w0 = weekStart(today);
  const long = runs.length ? Math.max(...runs.map(r => r.km)) : 0, week = Math.round([1, 2, 3, 4].reduce((a, i) => a + (weekKm(addDays(w0, -7 * i)) || 0), 0) / 4 * 10) / 10;
  return { ok: long >= n.long && week >= n.week, long, week, need: n };
}
function raceReady(r) {
  const km = raceKm(r), x = Object.assign({ km }, readiness(effortKm(r))); // Trail: Umfang und Longrun wie für die km-effort
  if (r.fmt === 'pace') { const fr = formReach('pace'); x.level = fr ? fr.level : null; x.time = fr ? fr.level >= r.km : null; }
  else if (r.fmt === 'wfl') { const fr = formReach('wfl'); x.reach = fr ? fr.km : null; x.time = fr ? fr.km >= r.km : null; }
  else if (r.goal) { const p = racePred(r); x.pred = p; x.time = p ? (p[0] + p[1]) / 2 <= r.goal : null; } // Trail: Mitte des Bereichs
  else x.time = true;
  x.ready = x.ok && x.time === true;
  return x;
}
function readyWhy(r, x) {
  const out = [];
  if (x.long < x.need.long) out.push(T(`längster Lauf ${kmText(x.long)}/${x.need.long} km`, `longest run ${kmText(x.long)}/${x.need.long} km`));
  if (x.week < x.need.week) out.push(T(`Ø ${kmText(x.week)}/${x.need.week} km pro Woche`, `avg ${kmText(x.week)}/${x.need.week} km per week`));
  const noRes = T('für die Prognose ein Ergebnis eintragen', 'enter a result for a prediction');
  if (r.fmt === 'pace') out.push(x.level === null ? noRes : T(`Ziel Level ${r.km} · Form reicht bis ${x.level}`, `goal level ${r.km} · form reaches ${x.level}`));
  else if (r.fmt === 'wfl') out.push(x.reach === null ? noRes : T(`Ziel ${kmText(r.km)} km · Form reicht bis ca. ${kmText(Math.round(x.reach))} km`, `goal ${kmText(r.km)} km · form reaches about ${kmText(Math.round(x.reach))} km`));
  else if (r.goal) out.push(T(`Ziel ${hms(r.goal)}`, `goal ${hms(r.goal)}`) + (x.pred ? T(` · Prognose ${predText(x.pred)}`, ` · prediction ${predText(x.pred)}`) : ' · ' + noRes));
  else out.push(T('Ziel: ankommen', 'goal: finish'));
  return out.join(' · ');
}
/* Erfolge: „ready“ je Strecke (nur schaffen, ohne Zeit). Gemerkt wird der Tag, an dem du es zum ersten Mal warst – ein Erfolg bleibt,
   auch wenn der Trainingsstand später sinkt (dafür gibt es „Rennbereit?“). Nur auf diesem Gerät, 14 Tage lang als „Neu“. */
const BADGES = [['5k', 5, '5 km'], ['10k', 10, '10 km'], ['hm', 21.0975, T('Halbmarathon', 'Half marathon')], ['marathon', 42.195, 'Marathon']];
function badgesNow(today = localDay()) {
  let got = load(KEYS.badges, {}), changed = false; if (!isObj(got)) got = {};
  for (const [k, km] of BADGES) if (!isDay(got[k]) && readiness(km, today).ok) { got[k] = today; changed = true; }
  if (changed) store(KEYS.badges, got);
  return got;
}
const raceWhen = r => { const n = daysTo(r.date); return n === 0 ? T('heute', 'today') : n === 1 ? T('morgen', 'tomorrow') : T(`in ${n} Tagen`, `in ${n} days`); };
/* Rennplan zum Eintragen in die Uhr: Abschnitte mit Tempo-Bereich und Pulsgrenze.
   Ab wann (bis zum Renntag): A-Rennen und B mit eigenem Block ab Beginn des Taperings (5/10 km: Rennwoche, HM: 1 Woche davor,
   Marathon: 2 Wochen davor) – dann kommt kein Testlauf mehr, die Werte bleiben stehen. B im A-Block ab der Woche davor,
   C-Rennen 7 Tage vorher. Pace Race (Runden mit Zeitlimit) ohne Plan.
   Tempo: Plan auf die Prognose aus der Form (Riegel); mit Zielzeit auf die langsamere von beiden – ein Ziel, das die Form noch nicht
   hergibt, rächt sich hinten raus. Start etwas ruhiger, die Mitte gleicht das aus (Schluss mit 5 s/km schneller gerechnet).
   Puls (mit Zonen im Profil): Obergrenze als Anteil der Herzfrequenzreserve, zwischen den Zonengrenzen gerechnet – Richtwerte als Bremse.
   C-Rennen im Tapering/in der Erholung des A-Rennens, zu dicht dran oder deutlich länger als der Longrun: locker, Zone 2. */
const RP = {
  '5k': { cut: [1, 4], start: [0, 10], hr: {} },
  '10k': { cut: [2, 8], start: [5, 15], hr: { start: 0.87 } },
  hm: { cut: [5, 15, 18], start: [5, 15], hr: { start: 0.82, mid: 0.87, hold: 0.9 } },
  marathon: { cut: [5, 30, 37], start: [10, 20], hr: { start: 0.75, mid: 0.8, hold: 0.85 } }
};
const ownBlock = r => planPrio(r) === 'A' || (planPrio(r) === 'M' && !inABlock(r));
const racePlanFrom = r => ownBlock(r) ? addDays(weekStart(r.date), -7 * (SEASON.dist[r.dist].phases.taper - 1)) : r.prio === 'M' ? addDays(weekStart(r.date), -7) : addDays(r.date, -7);
// Puls bei Anteil f der Herzfrequenzreserve: Zone 1–5 beginnen bei 50/60/70/80/90 % – dazwischen linear (auch bei eigenen Zonen)
function hrAt(f) {
  const z = profile.hr.z; if (!Array.isArray(z) || z.length !== 5 || z.some(v => !Number.isFinite(v))) return null;
  const i = Math.min(3, Math.max(0, Math.floor((f - 0.5) / 0.1 + 1e-9)));
  return Math.round(z[i] + (f - 0.5 - 0.1 * i) / 0.1 * (z[i + 1] - z[i]));
}
/* Verpflegung im Rennen (ab 1.16), nach den Empfehlungen von ACSM und IOC: bis ca. 75 Min. unterwegs nichts nötig; 75–150 Min. 30–60 g
   Kohlenhydrate pro Stunde – ein Gel (ca. 25 g) alle 25 Min., das erste nach 25 Min., keins mehr in den letzten 20 Min.; ab 150 Min. 60–90 g
   pro Stunde – alle 20 Min. Koffein wirkt nach 30–60 Min.: aufs Gel bei etwa 60 % der Zeit, spätestens 40 Min. vor dem Ziel.
   Auffüllen: ab 75 Min. am Vortag ca. 7 g pro kg, ab 150 Min. zwei Tage je 8–10 g pro kg – gerechnet mit höchstens 80 kg. Die g/kg-Werte
   stammen von schlanken Athleten; mit dem vollen Gewicht schwerer Läufer kämen unrealistische Mengen heraus (Faustwert). */
const FUEL = { gel: 25, every: 25, everyLong: 20, mid: 75, long: 150, last: 20, cafBefore: 40, refMax: 80 };
// geplante Rennzeit in Sekunden: Prognose (langsames Ende) bzw. Ziel – das Langsamere; Pace Race ohne Plan
function raceSecs(r, tp = trainingPaces()) {
  if (r.fmt === 'pace' || !SEASON.dist[r.dist]) return null;
  const rp = racePred(r, tp), pred = rp ? rp[1] : null, goal = r.fmt === 'wfl' ? carTime(raceKm(r)) : r.goal || null;
  return pred && goal ? Math.max(pred, goal) : pred || goal;
}
function fuelPlan(km, secs) {
  if (!(km > 0 && secs > 0)) return null;
  const min = secs / 60, w = weights.length ? weights.at(-1).kg : null, ref = w ? Math.min(w, FUEL.refMax) : null;
  const kind = min < FUEL.mid ? 'short' : min < FUEL.long ? 'mid' : 'long', every = kind === 'long' ? FUEL.everyLong : FUEL.every, ts = [];
  if (kind !== 'short') for (let t = every; t <= min - FUEL.last; t += every) ts.push(t);
  const ok = ts.filter(t => t <= min - FUEL.cafBefore), caf = ok.length ? ok.reduce((a, t) => Math.abs(t - min * 0.6) < Math.abs(a - min * 0.6) ? t : a) : null;
  const at = t => Math.max(1, Math.round(t * 60 / (secs / km))), r10 = v => Math.round(v / 10) * 10;
  return { kind, min, every, gels: ts.map(at), caf: caf === null ? null : at(caf), gph: ts.length ? Math.round(ts.length * FUEL.gel / (min / 60)) : 0,
    carbs: ref ? (kind === 'long' ? [r10(ref * 8), r10(ref * 10)] : kind === 'mid' ? [r10(ref * 7)] : null) : null };
}
function fuelHtml(f, n) {
  if (!f) return '';
  const li = (h, t) => `<li><b>${h}</b> ${t}</li>`, perKg = g => T(`ca. ${g} g pro kg Körpergewicht (über 80 kg mit 80 rechnen)`, `about ${g} g per kg body weight (above 80 kg count 80)`);
  const day = f.kind === 'long' ? (n === 2 ? T('Ab heute, 2 Tage:', 'From today, 2 days:') : n === 1 ? T('Heute, 2. Tag:', 'Today, day 2:') : T('2 Tage vorher:', '2 days before:')) : n === 1 ? T('Heute (Vortag):', 'Today (day before):') : T('Vortag:', 'Day before:');
  const out = [];
  if (f.kind === 'short') {
    out.push(li(day, T('normal essen, abends ruhig Nudeln oder Reis – Auffüllen ist nicht nötig, hungern aber auch nicht.', 'eat normally, pasta or rice in the evening is fine – no need to load, but don’t go hungry either.')));
    out.push(li(T('Frühstück:', 'Breakfast:'), T('2–3 h vor dem Start, kohlenhydratreich und bekannt – z. B. Toast mit Honig und eine Banane.', '2–3 h before the start, carb-rich and familiar – e.g. toast with honey and a banana.')));
    out.push(li(T('Unterwegs:', 'During:'), T('nichts nötig, Wasser nach Durst. Koffein, wenn du es gewohnt bist: Kaffee oder Koffein-Gel 45–60 Min. vor dem Start.', 'nothing needed, water to thirst. Caffeine if you are used to it: coffee or a caffeine gel 45–60 min before the start.')));
  } else {
    const g = f.carbs ? (f.carbs[1] ? T(`je ca. ${f.carbs[0]}–${f.carbs[1]}\u00a0g`, `about ${f.carbs[0]}–${f.carbs[1]}\u00a0g each`) : T(`ca. ${f.carbs[0]}\u00a0g`, `about ${f.carbs[0]}\u00a0g`)) : perKg(f.kind === 'long' ? '8–10' : 7);
    out.push(li(day, T(`Kohlenhydrate auffüllen, ${g} – z. B. Brötchen mit Marmelade, mittags und abends eine große Portion Nudeln oder Reis, dazu Bananen, Milchreis, Saftschorle. Abends wenig Ballaststoffe und Fett, kein Kaloriendefizit.`, `load up on carbs, ${g} – e.g. rolls with jam, a big portion of pasta or rice for lunch and dinner, plus bananas, rice pudding, juice spritzer. Little fibre and fat in the evening, no calorie deficit.`)));
    out.push(li(T('Frühstück:', 'Breakfast:'), f.kind === 'long' ? T('3 h vor dem Start 150–200 g Kohlenhydrate, nur Bekanntes – z. B. 4 Toast mit Honig, Banane, Saft, dazu ein Milchreis.', '3 h before the start 150–200 g carbs, only familiar food – e.g. 4 slices of toast with honey, banana, juice, plus a rice pudding.') : T('2,5–3 h vor dem Start 100–150 g Kohlenhydrate, nur Bekanntes – z. B. 4 Toast mit Honig, eine Banane, ein Glas Saft.', '2.5–3 h before the start 100–150 g carbs, only familiar food – e.g. 4 slices of toast with honey, a banana, a glass of juice.')));
    out.push(li(T('Unterwegs:', 'During:'), f.gels.length ? T(`${f.gels.length} Gels (je ca. 25 g) bei km ${f.gels.join(', ')} – etwa ${f.gph} g pro Stunde.${f.caf ? ` Das bei km ${f.caf} mit Koffein: Es wirkt nach 30–60 Min., also dann, wenn es zäh wird.` : ''} Wasser nach Durst.${f.kind === 'long' ? ' Statt Gels geht auch Sportgetränk. So viel verträgt nur ein geübter Magen – sonst lieber alle 25–30 Min.' : ''}`, `${f.gels.length} gels (about 25 g each) at km ${f.gels.join(', ')} – about ${f.gph} g per hour.${f.caf ? ` The one at km ${f.caf} with caffeine: it kicks in after 30–60 min, right when it gets tough.` : ''} Water to thirst.${f.kind === 'long' ? ' Sports drink instead of gels works too. Only a trained gut handles this much – otherwise every 25–30 min.' : ''}`) : T('Wasser nach Durst.', 'Water to thirst.')));
    out.push(li(T('Vorher testen:', 'Test first:'), T('dieselben Gels und dasselbe Frühstück bei 2–3 Longruns – nichts Neues am Renntag. Nach dem Auffüllen zeigt die Waage 1–2 kg mehr: Wasser, das mit den Kohlenhydraten gespeichert wird, kein Fett.', 'the same gels and breakfast on 2–3 long runs – nothing new on race day. After loading the scale shows 1–2 kg more: water stored with the carbs, not fat.')));
  }
  return `<div class="rpfuel"><p class="rpfuelh">${T('Verpflegung', 'Fuelling')}</p><ul>${out.join('')}</ul></div>`;
}
/* Longruns ab ca. 75 Min. vor einem Rennen mit Gels: Verpflegung üben – der Darm gewöhnt sich in 2–4 Wochen an mehr Kohlenhydrate
   (Cox 2010, Costa 2017), aber nicht auf einmal: im Aufbau 10 Min. seltener als im Rennen, ab der spezifischen Phase wie im Rennen.
   Marathon (ab 150 Min.) schon in der Grundlagenphase, 20 Min. seltener – dort dauern die Longruns schon deutlich über 90 Min. */
const GEL_STEP = { base: [null, 20], build: [10, 10], spec: [0, 0], taper: [0, 0] }; // [75–150 Min., ab 150 Min.] Rennen
function gelTest(x) {
  if (!x || x.a || x.bLong || x.noLong || !x.target || !GEL_STEP[x.phase]) return '';
  const tp = trainingPaces(), L = kmRound(longSet[x.week] || x.long), rs = tp ? raceSecs(x.target, tp) : null;
  if (!L || !rs || L * tp.easy[1] < FUEL.mid * 60) return '';
  const f = fuelPlan(raceKm(x.target), rs); if (!f || !f.gels.length) return '';
  const step = GEL_STEP[x.phase][f.kind === 'long' ? 1 : 0]; if (step === null) return '';
  return step ? T(`Verpflegung üben: alle ${f.every + step} Min. ein Gel – im Rennen alle ${f.every}`, `practise fuelling: a gel every ${f.every + step} min – every ${f.every} in the race`)
    : T(`Verpflegung üben: alle ${f.every} Min. ein Gel, wie im Rennen`, `practise fuelling: a gel every ${f.every} min, as in the race`);
}
function racePlan(r, today = localDay()) {
  if (r.fmt === 'pace' || !SEASON.dist[r.dist]) return null;
  const km = raceKm(r), tp = trainingPaces(today), z = profile.hr.z, wfl = r.fmt === 'wfl';
  // locker statt voll?
  let easy = null;
  if (!ownBlock(r)) {
    const k = planPrio(r) === 'A' ? null : raceClash(r, false);
    if (k) easy = raceClashText(r, k);
    else {
      const x = seasonPlan(today).weeks.find(w => w.b.includes(r));
      if (x && x.phase === 'taper') easy = T('Liegt im Tapering deines A-Rennens – locker mitlaufen, nicht auf Zeit.', 'Falls into the taper of your A race – run it easy, not for time.');
      else if (x && x.phase === 'recover') easy = T('Liegt in der Erholung nach deinem A-Rennen – locker mitlaufen, nicht auf Zeit.', 'Falls into the recovery after your A race – run it easy, not for time.');
      else if (x && x.bSpike) easy = T(`Deutlich länger als dein Longrun zu der Zeit (ca. ${x.bSpike} km) – locker mitlaufen, nicht auf Zeit.`, `Clearly longer than your long run at that time (about ${x.bSpike} km) – run it easy, not for time.`);
    }
  }
  if (easy) return { r, km, easy, segs: [{ from: 0, to: km, kind: 'easy', pace: tp && !r.trail ? tp.easy : null, hr: z ? z[2] - 1 : null }] };
  const rp = racePred(r, tp), pred = rp ? rp[1] : null, goal = wfl ? carTime(km) : r.goal || null; // im Dunkeln aufs langsame Ende
  const time = pred && goal ? Math.max(pred, goal) : pred || goal;
  if (!time) return { r, km, none: true };
  const def = RP[r.dist], f = km / SEASON.dist[r.dist].km, cuts = [];
  for (const c of def.cut) { const v = Math.max((cuts.at(-1) || 0) + 1, Math.round(c * f)); if (v >= km) break; cuts.push(v); }
  const b = [0, ...cuts, km], n = b.length - 1, P = time / km;
  const kind = i => n === 1 ? 'mid' : i === 0 ? 'start' : i === n - 1 ? (wfl ? 'wfl' : 'end') : i === 1 ? 'mid' : 'hold';
  // Trail: kein Tempo je km (Anstiege, Untergrund) – realistische Zeit als Bereich, Abschnitte nur mit Pulsgrenze
  if (r.trail) return { r, km, trail: true, tr: racePred(r, tp), goal, segs: b.slice(0, -1).map((from, i) => { const k = kind(i), cap = def.hr[k]; return { from, to: b[i + 1], kind: k, hr: cap && z ? hrAt(cap) : null, pace: null }; }) };
  const len = i => b[i + 1] - b[i], so = (def.start[0] + def.start[1]) / 2, eo = wfl ? 0 : 5;
  const midLen = b.slice(0, -1).reduce((a, _, i) => a + (['mid', 'hold'].includes(kind(i)) ? len(i) : 0), 0);
  // Mitte gleicht den ruhigeren Start und den schnelleren Schluss aus, damit die Endzeit stimmt
  const Pm = midLen && n > 1 ? P - (len(0) * so - (kind(n - 1) === 'end' ? len(n - 1) * eo : 0)) / midLen : P;
  const segs = b.slice(0, -1).map((from, i) => {
    const k = kind(i), cap = def.hr[k], s = { from, to: b[i + 1], kind: k, hr: cap && z ? hrAt(cap) : null };
    s.pace = k === 'start' ? [P + def.start[0], P + def.start[1]] : k === 'end' ? [null, Pm + 5] : [Pm - 5, Pm + 5];
    s.pace = s.pace.map(v => v === null ? null : Math.round(v));
    return s;
  });
  return { r, km, time, pred, goal, segs };
}
function racePlanHtml(p) {
  const r = p.r, kmR = v => kmText(Math.round(v * 10) / 10), note = {
    start: T('ruhig anlaufen – nicht mitreißen lassen', 'start calmly – don’t get carried away'), mid: T('Zieltempo, gleichmäßig', 'goal pace, steady'),
    hold: T('Tempo halten – ab hier wird’s zäh', 'hold the pace – this is where it gets tough'), end: T('frei – wenn noch was geht, jetzt', 'free – if there’s anything left, now'),
    wfl: T('Tempo halten, bis das Catcher Car kommt', 'hold the pace until the Catcher Car comes'), easy: T('Gesprächstempo, nicht auf Zeit', 'conversational pace, not for time') };
  let head;
  if (p.none) head = T('Für den Rennplan unter <b>Bestzeiten</b> ein Ergebnis oder beim Rennen eine Zielzeit eintragen.', 'For the race plan enter a result under <b>Best times</b> or a goal time for the race.');
  else if (p.easy) head = `<b>${T('Locker mitlaufen', 'Run it easy')}</b> · ${esc(p.easy)}`;
  else if (p.trail) {
    const tr = p.tr, goal = p.goal ? (tr && p.goal < tr[0] ? T(` Ziel ${hms(p.goal)} ist da sportlich – lauf nach Puls, nicht auf die Uhr.`, ` Goal ${hms(p.goal)} is ambitious there – run by heart rate, not by the clock.`) : tr ? T(` Ziel ${hms(p.goal)} passt dazu.`, ` Goal ${hms(p.goal)} fits.`) : '') : '';
    head = (tr ? `<b>${T(`Realistisch ${predText(tr)}`, `Realistic ${predText(tr)}`)}</b> · ${esc(trailWhy(r) + goal)}` : `<b>${T(`Ziel ${hms(p.goal)}`, `Goal ${hms(p.goal)}`)}</b> · ${T('Für eine realistische Zeit unter <b>Bestzeiten</b> ein Ergebnis eintragen.', 'For a realistic time enter a result under <b>Best times</b>.')}`)
      + ' ' + T('Nach Puls und Gefühl statt Tempo: steile Anstiege zügig gehen.', 'By heart rate and feel instead of pace: walk steep climbs briskly.') + ' ' + esc(safeTip(r));
  } else {
    const why = r.fmt === 'wfl' ? (p.pred && p.pred > p.goal ? T(`Deine Form reicht noch nicht ganz bis ${kmText(p.km)} km – Plan auf dein Formtempo.`, `Your form doesn’t quite reach ${kmText(p.km)} km yet – plan at your form pace.`) : T(`So eingeteilt, dass dich das Catcher Car erst bei ${kmText(p.km)} km einholt.`, `Paced so the Catcher Car only catches you at ${kmText(p.km)} km.`))
      : p.pred && p.goal ? (p.pred > p.goal ? T(`Ziel ${hms(p.goal)} gibt deine Form noch nicht her (Prognose ${hms(p.pred)}) – der Plan läuft auf die Prognose, sonst wird’s hinten raus zäh.`, `Your form doesn’t support the goal ${hms(p.goal)} yet (prediction ${hms(p.pred)}) – the plan uses the prediction, otherwise the end gets tough.`) : T(`Auf dein Ziel – die Form gibt ${hms(p.pred)} her, das ist Reserve für den Schluss.`, `At your goal – your form supports ${hms(p.pred)}, that’s reserve for the end.`))
      : p.pred ? T('Prognose aus deiner aktuellen Form.', 'Prediction from your current form.') : T('Aus deiner Zielzeit – mit einem Ergebnis unter Bestzeiten rechnet der Plan mit deiner Form.', 'From your goal time – with a result under Best times the plan uses your form.');
    head = `<b>${T(`Plan auf ${hms(p.time)} · Ø ${hms(p.time / p.km)} /km`, `Plan for ${hms(p.time)} · avg ${hms(p.time / p.km)} /km`)}</b> · ${why}${r.dark ? ' ' + esc(trailWhy(r) + ' ' + safeTip(r)) : ''}`;
  }
  if (p.trail) Object.assign(note, { mid: T('gleichmäßige Anstrengung – bergauf kleine Schritte', 'steady effort – short steps uphill'), hold: T('Anstrengung halten – ab hier wird’s zäh', 'hold the effort – this is where it gets tough') });
  const segs = p.segs ? `<ol class="rpsegs">${p.segs.map(s => `<li><span class="rpkm">km ${kmR(s.from)}–${kmR(s.to)}</span><span class="rpval"><span><b>${s.pace ? s.pace[0] === null ? T(`schneller als ${hms(s.pace[1])}`, `faster than ${hms(s.pace[1])}`) : `${hms(s.pace[0])}–${hms(s.pace[1])}` : T('nach Gefühl', 'by feel')}${s.pace ? ' /km' : ''}</b>${s.hr ? ` · <b>${T('Puls', 'HR')} ≤ ${s.hr}</b>` : ''}</span><small>${esc(note[s.kind])}</small></span></li>`).join('')}</ol>` : '';
  const secs = p.none ? null : p.easy ? (p.segs[0].pace ? p.km * p.segs[0].pace[1] : null) : p.trail ? (p.tr ? p.tr[1] : p.goal) : p.time;
  return `<div class="rprace"><p class="rptitle"><b>${esc(r.name)}</b> <span class="prio prio-${prioCls(r)}">${prioBadge(r)}</span><small>${esc(raceWhen(r))} · ${esc(raceLabel(r))}</small></p><p class="rphead">${head}</p>${segs}${fuelHtml(fuelPlan(p.km, secs), daysTo(r.date))}</div>`;
}
function racePlanCard(today = localDay()) {
  if (!mod('laufen')) return '';
  const list = races.filter(r => !r.dns && r.date >= today && r.fmt !== 'pace' && SEASON.dist[r.dist] && racePlanFrom(r) <= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
  const plans = list.map(r => racePlan(r, today)).filter(Boolean); if (!plans.length) return '';
  const hasHr = plans.some(p => p.segs && p.segs.some(s => s.hr)), hrHint = !profile.hr.z ? `<p>${T('Mit deiner max. HF unter Profil → Herzfrequenz kommen Pulsgrenzen dazu.', 'With your max HR under Profile → Heart rate, HR limits are added.')}</p>` : '';
  return `<div class="scard" id="raceplan"><p class="skicker">${T('Rennplan', 'Race plan')}</p>${plans.map(racePlanHtml).join('')}
    <div class="rpwatch"><p>${hasHr ? T('Der Puls ist die Bremse: Liegt er über der Grenze, ans langsame Ende des Bereichs. ', 'Heart rate is the brake: if it is above the limit, go to the slow end of the range. ') : ''}${T('Stand heute – ändert sich nur, wenn du ein neues Ergebnis oder eine andere Zielzeit einträgst. Puls und Tempo sind Richtwerte; bei Hitze oder Wind langsamer.', 'As of today – changes only if you enter a new result or another goal time. HR and pace are guidelines; slower in heat or wind.')}</p>${hrHint}
    ${document.documentElement.dataset.os === 'android' ? `<p>${T('Auf die Uhr: ein eigenes Lauftraining anlegen, je Abschnitt eine Distanz und den Tempo-Bereich als Warnung. Die Uhr misst meist etwas mehr als die vermessene Strecke (Kurven, Hochhäuser) – für die Zielzeit eher in der schnelleren Hälfte bleiben.', 'On your watch: create a custom running workout, one distance per section and the pace range as an alert. Your watch usually measures a bit more than the measured course (corners, tall buildings) – for your goal time stay in the faster half.')}</p>` : `<button type="button" class="linkbtn" data-watchhelp>⌚ ${T('Auf die Uhr übertragen: Mehr → Apple Watch', 'Put it on your watch: More → Apple Watch')}</button>`}</div></div>`;
}
function readyCard() {
  if (!mod('laufen')) return '';
  const today = localDay(), got = badgesNow(today), ico = startIcon('laufen');
  // A- und B-Rennen (Haupt- und Zwischenziel); C-Rennen = Trainingsläufe laufen ohne Bereitschafts-Prüfung mit
  const list = races.filter(r => (planPrio(r) === 'A' || planPrio(r) === 'M') && r.date >= today && !r.dns).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const when = raceWhen;
  // eine Zeile je Rennen; woran es hängt, steht nach dem Antippen
  const rows = list.map(r => { const x = raceReady(r); return `<details class="srdyrow"><summary class="srowt">${ico}<span class="txt"><b>${esc(r.name)}</b><small>${esc(when(r))}</small></span><span class="spill ${x.ready ? 'yes' : 'no'}">${x.ready ? T('✓ bereit', '✓ ready') : T('noch nicht', 'not yet')}</span></summary><p class="sline srdywhy">${esc(readyWhy(r, x))}</p></details>`; }).join('');
  const earned = BADGES.filter(([k]) => isDay(got[k])), newest = earned.slice().sort((a, b) => got[b[0]].localeCompare(got[a[0]]) || b[1] - a[1])[0];
  const isNew = newest && got[newest[0]] >= addDays(today, -14), next = BADGES.find(([k]) => !isDay(got[k]));
  const head = newest ? `<span class="sbadge got">★ ${isNew ? T('Neu: ', 'New: ') : ''}${esc(newest[2])} ready</span>` : `<span class="sbadge open">☆ ${T('Nächstes', 'Next')}: ${esc(next[2])}</span>`;
  const all = BADGES.map(([k, km, l]) => isDay(got[k]) ? `<span class="sbadge got">★ ${esc(l)} <small>${T('seit', 'since')} ${esc(dateGerman(got[k]).slice(0, 6))}</small></span>` : `<span class="sbadge open">☆ ${esc(l)}</span>`).join('');
  const nx = next ? (n => `<p class="sbadgehint">${T(`Für ${esc(next[2])} ready: Lauf ≥ ${n.long} km in ${n.days / 7} Wochen${n.week ? `, Ø ${n.week} km pro Woche` : ''}.`, `For ${esc(next[2])} ready: a run ≥ ${n.long} km within ${n.days / 7} weeks${n.week ? `, avg ${n.week} km per week` : ''}.`)}</p>`)(readyNeed(next[1])) : '';
  return `<div class="scard srdy" id="readycard"><p class="skicker">${T('Rennbereit?', 'Race ready?')}</p>${rows}
    <details class="sbadges" id="badges"><summary>${head}<span class="more">${earned.length ? T(`${earned.length} ${earned.length === 1 ? 'Erfolg' : 'Erfolge'}`, `${earned.length} ${earned.length === 1 ? 'badge' : 'badges'}`) : T('Erfolge', 'Badges')} ▾</span></summary><div class="sbadgelist">${all}</div>${nx}</details></div>`;
}
let yearEdit = false;
function yearCard() {
  if (runnerLevel() === 'beginner' || !mod('laufen')) return '';
  const today = localDay(), y = today.slice(0, 4), goal = profile.yearKm[y], cur = yearKm(y), sug = goal && !yearEdit ? null : yearSuggest(y);
  if (!goal && !sug && !cur.km) return '';
  const form = `<div class="syear"><input type="text" inputmode="numeric" id="yeargoal" maxlength="5" autocomplete="off" value="${goal || (sug ? sug.km : '')}" aria-label="${T(`Jahresziel ${y} in km`, `Year goal ${y} in km`)}"><span>km</span><button type="button" class="btn small primary" id="yearsave">${T('Übernehmen', 'Apply')}</button></div>${sug ? `<small class="tiny">${T('Vorschlag', 'Suggestion')}: ${esc(kmText(sug.km))} km – ${esc(sug.why)}</small>` : ''}`;
  // in „Diese Woche“: eine Zeile, Details und Eingabe zum Aufklappen
  if (!goal || yearEdit) return `<details class="syd" id="yearcard"${yearEdit ? ' open' : ''}><summary><span class="sydl">${T(`Jahresziel ${y}`, `Year goal ${y}`)}</span><span class="sydv">${T('festlegen', 'set')}</span><span class="chev"></span></summary><p class="sline">${T(`Wie viele km willst du ${y} laufen?`, `How many km do you want to run in ${y}?`)}${cur.km ? T(` Bisher ${kmText(cur.km)} km.`, ` So far ${kmText(cur.km)} km.`) : ''}</p>${form}</details>`;
  const day = Math.round((new Date(today + 'T12:00:00') - new Date(`${y}-01-01T12:00:00`)) / 864e5) + 1, n = yearDays(y);
  const soll = Math.round(goal * day / n), proj = day >= 14 ? Math.round(cur.km / day * n) : null, ahead = Math.round(cur.km - soll);
  const pct = Math.min(100, Math.round(cur.km / goal * 100)), sp = Math.min(100, Math.round(soll / goal * 100));
  return `<details class="syd" id="yearcard"><summary><span class="sydl">${T(`Jahr ${y}`, `Year ${y}`)}</span><span class="sydv syearnum"><b>${esc(kmText(Math.round(cur.km)))}</b> / ${esc(kmText(goal))} km</span>
    <span class="ybar" role="img" aria-label="${esc(T(`${pct} % geschafft, Soll bis heute ${sp} %`, `${pct} % done, target to date ${sp} %`))}"><span class="yfill" style="width:${pct}%"></span><span class="ysoll" style="left:${sp}%"></span></span><span class="chev"></span></summary>
    <p class="sline"><small class="tiny">${T(`Soll bis heute ${kmText(soll)} km`, `Target to date ${kmText(soll)} km`)} · <span class="${ahead >= 0 ? 'chkok' : 'chkwarn'}">${ahead >= 0 ? T(`${kmText(ahead)} km voraus`, `${kmText(ahead)} km ahead`) : T(`${kmText(-ahead)} km zurück`, `${kmText(-ahead)} km behind`)}</span>${proj ? T(` · Hochrechnung ca. ${kmText(proj)} km`, ` · projection about ${kmText(proj)} km`) : ''}</small>
    <button type="button" class="slink" id="yearedit">${T('Ziel ändern', 'Change goal')}</button></p></details>`;
}
/* Startseite: nach einem A- oder B-Rennen nach dem Ergebnis fragen – ab dem Tag danach, bis es eingetragen ist –, damit es nicht vergessen wird.
   Normal: Zeit → Bestzeiten. Wings for Life: geschaffte km, die Zeit ist die des Catcher Cars. Pace Race: Level – nur beim Rennen,
   nicht unter Bestzeiten (Pausen). „Nicht gelaufen“ merkt sich das Rennen, dann fragt die App nicht mehr. */
const raceResult = r => results.find(e => e.race === r.id) || (r.fmt ? null : results.find(e => e.date === r.date && Math.abs((e.km || 0) - raceKm(r)) < 0.5)) || null;
const raceAnswered = r => !!r.dns || (r.fmt === 'pace' ? r.level !== undefined : !!raceResult(r));
const levelText = v => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 3 }).format(v);
function pendingResults() {
  const today = localDay(); if (!mod('laufen')) return [];
  return races.filter(r => r.date < today && !raceAnswered(r)).sort((a, b) => a.date.localeCompare(b.date));
}
// Mehrere offene Einträge: der erste behält die festen IDs, die weiteren bekommen eine Nummer
const sfx = i => i ? '-' + i : '';
function resultCard(r, i = 0) {
  const s = sfx(i);
  const field = r.fmt === 'wfl' ? `<label for="sreskm${s}">${T('Geschafft bis km', 'Reached km')}</label><input id="sreskm${s}" data-wflkm="${s}" type="text" inputmode="decimal" autocomplete="off" placeholder="${T('z. B. 18,4', 'e.g. 18.4')}"><small class="tiny" id="sresinfo${s}">${T('Die Zeit rechnet die App aus dem Catcher Car.', 'The app takes the time from the Catcher Car.')}</small>`
    : r.fmt === 'pace' ? `<label for="sreslevel${s}">${T('Geschafftes Level', 'Level reached')}</label><input id="sreslevel${s}" type="text" inputmode="decimal" autocomplete="off" placeholder="${T('z. B. 11,753', 'e.g. 11.753')}">`
    : `<label>${T('Deine Zeit', 'Your time')}</label>${timeFields('srestime' + s, null, T('Zeit', 'Time'))}`;
  return `<div class="scard sres" id="startresult${s}"><p class="skicker">${T('Ergebnis eintragen', 'Enter result')} · <b class="sago">${agoText(r.date)}</b>${i === 0 ? `<button type="button" class="linkbtn skclose" data-pendclose aria-label="${T('Schließen', 'Close')}">✕</button>` : ''}</p>
    <div class="srowt">${startIcon('laufen')}<span class="txt"><b>${T(`Wie lief ${esc(r.name)}?`, `How did ${esc(r.name)} go?`)}</b><small>${esc(dateGerman(r.date) + ' · ' + raceLabel(r))}</small></span></div>
    <div class="sresin">${field}</div>
    <div class="sresact"><button type="button" class="btn small" data-resdns="${esc(r.id)}">${T('Nicht gelaufen', 'Did not run')}</button><button type="button" class="btn small primary" data-ressave="${esc(r.id)}" data-i="${i}">${T('Speichern', 'Save')}</button></div></div>`;
}
// Hinweis im Toast, ob das Rennen in die Wochen-km zählt (siehe raceRuns)
const raceVolNote = date => { const x = raceRuns().find(r => r.date === date); return x ? T(` – ${kmText(x.km)} km im Umfang.`, ` – ${kmText(x.km)} km in volume.`) : '.'; };
function saveStartResult(id, i = 0) {
  const r = races.find(x => x.id === id), s = sfx(i); if (!r) return;
  if (r.fmt === 'pace') {
    const t = String($('sreslevel' + s).value).trim().replace(',', '.'), v = t === '' ? NaN : Number(t);
    if (!(Number.isFinite(v) && v > 0 && v <= PACE_RACE.levels)) { $('sreslevel' + s).setAttribute('aria-invalid', 'true'); toast(T(`Bitte das Level eintragen (bis ${PACE_RACE.levels}), z. B. 11,753.`, `Please enter the level (up to ${PACE_RACE.levels}), e.g. 11.753.`)); return; }
    r.level = Math.round(v * 1000) / 1000; persistRaces(); bestView.group = 'pace'; store(KEYS.bestview, bestView); renderStart();
    toast(T(`✓ ${r.name}: Level ${levelText(r.level)} gespeichert`, `✓ ${r.name}: level ${levelText(r.level)} saved`) + raceVolNote(r.date)); return;
  }
  let km = raceKm(r), time;
  if (r.fmt === 'wfl') {
    km = kmNum($('sreskm' + s).value);
    if (km === null || Number.isNaN(km) || km < 1 || km > 100) { $('sreskm' + s).setAttribute('aria-invalid', 'true'); toast(T('Bitte die geschafften km eintragen, z. B. 18,4.', 'Please enter the km you reached, e.g. 18.4.')); return; }
    time = Math.round(carTime(km));
  } else {
    time = readTime('srestime' + s);
    if (time === null || Number.isNaN(time)) { markTime('srestime' + s, true); toast(T('Bitte die Zeit eintragen (Minuten und Sekunden höchstens 59).', 'Please enter the time (minutes and seconds at most 59).')); return; }
  }
  storeResult(Object.assign({ id: uid(), date: r.date, km, time, dist: r.km || r.fmt ? null : r.dist, name: r.name, race: r.id }, r.trail ? { trail: true } : {}));
  renderStart();
}
/* Startseite: ab dem Tag nach einem geplanten Lauf nach den km fragen, bis er eingetragen ist, damit die Wochen-km stimmen.
   Erledigt, sobald an dem Tag ein Lauf (oder ein Rennen) eingetragen ist, die Woche eine eigene Wochensumme hat oder die Einheit „entfällt“.
   Damit nicht jedes Mal die ganze Vergangenheit geprüft wird, merkt sich die App den ersten noch offenen Tag. */
const RUN_ASK_DAYS = 7, RUN_KINDS = ['quality', 'quality2', 'long', 'group', 'easy'];
function plannedRunsOn(day, cache = {}) {
  const w = profile.week, wd = new Date(day + 'T12:00:00').getDay(), wk = weekStart(day), skip = weekSkip[wk] || [];
  if (!(wk in cache)) { const S = seasonPlan(wk === weekStart(localDay()) ? localDay() : wk); cache[wk] = S.weeks[0] && S.weeks[0].week === wk ? weekSchedule(S.weeks[0]) : null; }
  const items = cache[wk] ? cache[wk].filter(o => o.d === wd && RUN_KINDS.includes(o.kind))
    : [w.quality === wd && { kind: 'quality', key: 'quality', title: T('Qualität', 'Quality'), detail: '' }, w.long === wd && { kind: 'long', key: 'long', title: T('Longrun', 'Long run'), detail: '' },
      w.group === wd && { kind: 'group', key: 'group', title: T('Laufgruppe', 'Running group'), detail: '' },
      ...w.extras.map((e, i) => ({ e, i })).filter(({ e }) => e.d === wd && e.type !== 'other').map(({ e, i }) => ({ kind: extraKind(e), key: 'x' + i, title: extraTitle(e), detail: '', recovery: e.type === 'recovery' }))].filter(Boolean);
  return items.filter(o => !o.skip && !skip.includes(o.key));
}
// Ohne gemerkten Tag (neues Gerät, erste Nutzung) wird eine Woche zurück gefragt
function pendingRuns() {
  if (runnerLevel() === 'beginner' || !mod('laufen')) return [];
  const today = localDay(), cache = {}, out = [], done = new Set(allRuns().map(r => r.date));
  let from = load(KEYS.runask, null); if (!isDay(from) || from > today) from = addDays(today, -RUN_ASK_DAYS);
  for (let d = from; d < today; d = addDays(d, 1)) {
    if (done.has(d) || manualKm(weekStart(d)) !== null) continue;
    const it = plannedRunsOn(d, cache)[0]; if (it) out.push({ day: d, item: it });
  }
  const next = out.length ? out[0].day : today; if (next !== from) store(KEYS.runask, next);
  return out;
}
// Art der geplanten Einheit für die Auswertung: locker (Zone 2), Regeneration (Zone 1), Longrun, Laufgruppe oder Qualität (ohne Wertung)
const runKindOf = it => it.recovery ? 'recovery' : it.kind === 'quality' || it.kind === 'quality2' ? (it.easy ? 'easy' : 'quality') : it.kind;
// „heute“, „gestern“, „vor 3 Tagen“ – damit klar ist, für welchen Tag die Karte fragt
const agoText = d => { const n = Math.round((new Date(localDay() + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5); return n <= 0 ? T('heute', 'today') : n === 1 ? T('gestern', 'yesterday') : T(`vor ${n} Tagen`, `${n} days ago`); };
function runSuggest(p) {
  if (p.item.km) return { km: p.item.km, why: T('wie geplant', 'as planned') };
  const k = runKindOf(p.item), last = runLog.filter(r => r.kind === k && r.date < p.day).at(-1);
  return last ? { km: last.km, why: T('wie letztes Mal', 'like last time') } : null;
}
// Schmerz-Check auf der Startseite: Lauf von gestern oder vorgestern ohne Morgenwert → nachfragen; sonst bei Gelb/Rot der Hinweis
const painOn = () => profile.week.painCheck || (!!sickState() && sickState().level === 'leg'); // ab 1.16: Bein verletzt → Schmerz-Check an
function painPending() {
  if (!painOn() || !mod('laufen')) return null;
  const today = localDay();
  return runLog.filter(r => r.date >= addDays(today, -2) && r.date < today && !painOk(r.painAm)).at(-1) || null;
}
function painCard() {
  const r = painPending(), st = painStatus();
  if (r) return `<div class="scard" id="paincard"><p class="skicker">${T('Schmerz-Check', 'Pain check')} · ${T('Lauf', 'run')} ${esc(agoText(r.date))} · ${esc(kmText(r.km))} km</p><p class="tiny">${esc(PAIN_SCALE())}</p>
    <div class="sres2"><span><label for="painmax">${T('Nach dem Lauf (höchster Wert)', 'After the run (highest)')}</label>${painSel('painmax', painOk(r.pain) ? r.pain : 0)}</span><span><label for="painam">${T('Heute Morgen', 'This morning')}</label>${painSel('painam', 0)}</span></div>
    <div class="sresact"><button type="button" class="btn small" data-painnone="${esc(r.id)}">${T('Keine Schmerzen', 'No pain')}</button><button type="button" class="btn small primary" data-painsave="${esc(r.id)}">${T('Speichern', 'Save')}</button></div></div>`;
  if (st && st.level !== 'green' && mod('laufen')) return `<div class="scard" id="painstatus"><p class="skicker">${T('Schmerz-Check', 'Pain check')} · <b class="${st.level === 'red' ? 'painred' : 'painyellow'}">${st.level === 'red' ? T('rot', 'red') : T('gelb', 'yellow')}</b></p><p class="tiny">${esc(painText(st))}</p></div>`;
  return '';
}
function runCard(p, i = 0) {
  const it = p.item, s = sfx(i), today = p.day === localDay(), when = dayLabel(p.day), ref = `${p.day}|${it.key}`;
  const kind = runKindOf(it), kinds = RUN_KIND_LABEL();
  return `<div class="scard sres" id="startrun${s}"><p class="skicker">${today ? T('Lauf eintragen · heute', 'Log run · today') : `${T('Lauf nachtragen', 'Log run')} · <b class="sago">${agoText(p.day)}</b>`}${i === 0 && !today ? `<button type="button" class="linkbtn skclose" data-pendclose aria-label="${T('Schließen', 'Close')}">✕</button>` : ''}</p>
    <div class="srowt">${startIcon('laufen')}<span class="txt"><b>${esc(`${when} · ${it.title}`)}</b>${it.detail ? `<small>${esc(it.detail)}</small>` : ''}</span></div>
    <div class="sresin"><div class="sres2"><span><label for="srunkm${s}">${T('Gelaufen (km)', 'Ran (km)')}</label><input id="srunkm${s}" type="text" inputmode="decimal" autocomplete="off" placeholder="${T('z. B. 8,5', 'e.g. 8.5')}"></span>
      <span><label for="srunhr${s}">${T('Ø Puls (optional)', 'Avg HR (optional)')}</label><input id="srunhr${s}" type="text" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="${T('z. B. 142', 'e.g. 142')}"></span></div>
      <label>${T('Zeit (optional)', 'Time (optional)')}</label>${timeFields('sruntime' + s, null, T('Zeit', 'Time'))}
      <label for="srunkind${s}">${T('Art – anders gelaufen? Hier ändern', 'Type – ran something else? Change it here')}</label><select id="srunkind${s}">${RUN_KIND_SET.map(k => `<option value="${k}"${k === kind ? ' selected' : ''}>${esc(kinds[k])}</option>`).join('')}</select>
      ${repsHtml('srunreps' + s, null, repPlan(it.detail), kind === 'quality')}</div>
    ${(sg => sg ? `<button type="button" class="btn primary squick" data-runquick="${esc(kmText(sg.km))}">✓ ${esc(kmText(sg.km))} km · ${esc(sg.why)}</button>` : '')((kind === 'quality' ? null : runSuggest(p)))}
    <div class="sresact">${today || i === 91 ? `<button type="button" class="btn small" data-logcancel>${T('Abbrechen', 'Cancel')}</button>` : `<button type="button" class="btn small" data-runskip="${esc(ref)}">${T('Nicht gelaufen', 'Did not run')}</button>`}<button type="button" class="btn small${(kind === 'quality' ? null : runSuggest(p)) ? '' : ' primary'}" data-runsave="${esc(ref)}" data-i="${i}" data-kind="${runKindOf(it)}" data-title="${esc(`${when} · ${it.title}`)}">${T('Speichern', 'Save')}</button></div></div>`;
}
/* Auswertung eines Laufs gegen den Zielbereich der Einheit: lockere Läufe nach Puls (Zone 2, Regeneration Zone 1) und Tempo.
   Langsamer bzw. niedriger ist bei lockeren Läufen kein Fehler. Intervall/Tempo: keine Wertung – der Schnitt mischt schnelle Abschnitte, Pausen und Ein-/Auslaufen.
   Toleranz RUN_TOL: der Balken zeigt sie als hellgrünen Streifen, der Text sagt „knapp“ (Jan: 6:17 bei 6:20–6:50 stand im Orange, Text „alles im Bereich“). */
const RUN_ZONE = { easy: 2, long: 2, group: 2, recovery: 1 };
function runCheck(r) {
  const zone = RUN_ZONE[r.kind] || null, z = profile.hr.z, tp = trainingPaces(), pace = r.sec ? r.sec / r.km : null, out = { zone, pace, hr: r.hr || null, p: null, h: null };
  if (!zone) return out;
  if (pace && tp) out.p = { lo: tp.easy[0], hi: tp.easy[1], st: pace < tp.easy[0] - RUN_TOL.pace ? 'fast' : pace > tp.easy[1] ? 'slow' : 'ok' };
  if (r.hr && z) out.h = { lo: z[zone - 1], hi: z[zone] - 1, st: r.hr > z[zone] - 1 + RUN_TOL.hr ? 'high' : r.hr < z[zone - 1] ? 'low' : 'ok' };
  // knapp: in der Toleranz, aber außerhalb der angezeigten Spanne (Tempo gerundet wie in der Anzeige)
  if (out.p) out.p.near = out.p.st === 'ok' && Math.round(pace) < out.p.lo ? out.p.lo - Math.round(pace) : 0;
  if (out.h) out.h.near = out.h.st === 'ok' && r.hr > out.h.hi ? r.hr - out.h.hi : 0;
  return out;
}
function runVerdict(c) {
  if (!c.zone) return { ok: null, short: '', text: c.pace || c.hr ? T('Bei Intervall- und Tempoeinheiten sagt der Durchschnitt wenig – entscheidend sind die schnellen Abschnitte.', 'For interval and tempo sessions the average says little – what counts are the fast parts.') : '' };
  const zn = `Zone ${c.zone}`, H = c.h && c.h.st === 'high', P = c.p && c.p.st === 'fast';
  if (!c.p && !c.h) return { ok: null, short: '', text: c.hr && !profile.hr.z ? T('Für die Puls-Auswertung unter Profil → Herzfrequenz deine max. HF eintragen.', 'For the heart rate check enter your max HR under Profile → Heart rate.') : c.pace ? T('Für die Tempo-Auswertung unter Bestzeiten ein Ergebnis eintragen.', 'For the pace check enter a result under Best times.') : '' };
  if (H && P) return { ok: false, short: T('Puls und Tempo zu hoch', 'HR and pace too high'), text: T('Puls und Tempo lagen über dem lockeren Bereich – beim nächsten Mal langsamer starten und mehr auf den Puls achten.', 'Heart rate and pace were above the easy range – next time start slower and watch your heart rate more.') };
  if (H) return { ok: false, short: T(`Puls über ${zn}`, `HR above ${zn}`), text: c.p ? T(`Das Tempo passte, der Puls lag trotzdem über ${zn} – Hitze, Hügel oder Müdigkeit? Beim nächsten Mal mehr auf den Puls achten und dafür langsamer laufen.`, `The pace was fine, but your heart rate was above ${zn} – heat, hills or fatigue? Next time watch your heart rate more and run slower for it.`) : T(`Puls über ${zn} – beim nächsten Mal mehr auf den Puls achten und etwas ruhiger laufen.`, `Heart rate above ${zn} – next time watch your heart rate more and run a bit easier.`) };
  if (P && c.h) return { ok: true, short: T('✓ Puls im Bereich', '✓ HR in range'), text: T('Puls im Bereich, das Tempo war schneller als geplant – passt. Die App rückt dein lockeres Tempo schrittweise nach (höchstens 10 s/km pro Lauf, insgesamt 30 s/km).', 'Heart rate in range, the pace was faster than planned – fine. The app moves your easy pace up step by step (at most 10 s/km per run, 30 s/km in total).') };
  if (P) return { ok: false, short: T('schneller als locker', 'faster than easy'), text: T('Schneller als das lockere Tempo – beim nächsten Mal mehr auf die Zeit achten. Mit Ø-Puls sieht die App auch, ob es trotzdem locker war.', 'Faster than the easy pace – next time watch the time more. With the average heart rate the app also sees whether it was still easy.') };
  const nP = c.p && c.p.near, nH = c.h && c.h.near, fine = text => ({ ok: true, short: T('✓ im Bereich', '✓ in range'), text });
  if (nP && nH) return fine(T('Passt – Tempo und Puls lagen nur knapp über dem Bereich.', 'Fine – pace and heart rate were only just above the range.'));
  if (nP) return fine(c.h ? T(`Passt – nur ${nP} s/km schneller als locker, und der Puls lag in ${zn}.`, `Fine – only ${nP} s/km faster than easy, and your heart rate was in ${zn}.`) : T(`Passt – nur ${nP} s/km schneller als locker, das liegt in der Messgenauigkeit der Uhr.`, `Fine – only ${nP} s/km faster than easy, that is within the watch’s accuracy.`));
  if (nH) return fine(T(`Passt – der Puls lag nur ${nH} bpm über ${zn}.`, `Fine – your heart rate was only ${nH} bpm above ${zn}.`));
  return fine(T('Super – alles im empfohlenen Bereich.', 'Great – everything in the recommended range.'));
}
// Balken: Zielbereich in der Mitte, Markierung für deinen Wert. Tempo: rechts schneller (zu schnell = orange), Puls: rechts höher.
// tol: Toleranz auf der „zu viel“-Seite (Tempo unter lo, Puls über hi) als hellgrüner Streifen – genau so weit, wie die Wertung „im Bereich“ sagt
function checkBar(v, lo, hi, fmt, pace, label, tol = 0) {
  const W = 320, l = 6, r = 6, y0 = 22, h = 12, span = Math.max(hi - lo, 4), a = Math.min(lo - span, v - span * 0.2), b = Math.max(hi + span, v + span * 0.2);
  const x = t => { const f = (Math.min(Math.max(t, a), b) - a) / (b - a); return l + (pace ? 1 - f : f) * (W - l - r); };
  const seg = (p, q, cls) => { const x1 = Math.min(x(p), x(q)), x2 = Math.max(x(p), x(q)); return x2 > x1 ? `<rect class="${cls}" x="${x1}" y="${y0}" width="${x2 - x1}" height="${h}"/>` : ''; };
  const L = pace ? lo - tol : lo, H = pace ? hi : hi + tol; // Toleranz-Streifen zwischen L und lo bzw. hi und H
  const mx = x(v), anchor = mx < 40 ? 'start' : mx > W - 40 ? 'end' : 'middle', tick = t => `<text class="lbl" x="${x(t)}" y="${y0 + h + 15}" text-anchor="middle" font-size="11.5">${fmt(t)}</text>`;
  return `<svg class="chart chk" viewBox="0 0 ${W} 54" role="img" aria-label="${esc(`${label}: ${fmt(v)}, ${T('Zielbereich', 'target range')} ${fmt(pace ? hi : lo)}–${fmt(pace ? lo : hi)}`)}">
    <clipPath id="chk${label.length}${Math.round(v)}"><rect x="${l}" y="${y0}" width="${W - l - r}" height="${h}" rx="6"/></clipPath>
    <g clip-path="url(#chk${label.length}${Math.round(v)})">${seg(a, L, pace ? 'zover' : 'zlow')}${seg(L, lo, 'zbuild tol')}${seg(lo, hi, 'zbuild band')}${seg(hi, H, 'zbuild tol')}${seg(H, b, pace ? 'zlow' : 'zover')}</g>
    ${tick(lo)}${tick(hi)}<line class="zmark" x1="${mx}" y1="${y0 - 4}" x2="${mx}" y2="${y0 + h + 4}" stroke-width="3" stroke-linecap="round"/>
    <text class="val" x="${mx}" y="${y0 - 8}" text-anchor="${anchor}" font-size="12.5" font-weight="600">${fmt(v)}</text></svg>`;
}
const runStats = r => [`${kmText(r.km)}\u00a0km`, r.sec ? hms(r.sec) : '', r.sec ? `${hms(Math.round(r.sec / r.km))}\u00a0/km` : '', r.hr ? T(`Ø\u00a0${r.hr}\u00a0bpm`, `avg\u00a0${r.hr}\u00a0bpm`) : ''].filter(Boolean).join(' · ');
// Startseite: Auswertung direkt nach dem Nachtragen (bis „OK“ oder zum nächsten Öffnen)
let startFeedback = null, sickPick = false;
// Krank (ab 1.16): Karte oben auf der Startseite, solange krank oder im Wiedereinstieg; sonst unten in „Heute dran“ „Krank melden“
function sickCard() {
  const st = sickState();
  if (!st) return '';
  const inj = INJURY(st.level), icon = st.phase === 'return' ? '💪' : inj ? '🩹' : st.level === 'neck' ? '🤧' : '🤒';
  const head = st.phase === 'return' ? (st.level === 'leg' ? T('Wieder laufen', 'Running again') : T('Wieder einsteigen', 'Easing back in')) : st.level === 'leg' ? T(`Verletzt · Bein · Tag ${st.day}`, `Injured · leg · day ${st.day}`) : st.level === 'upper' ? T(`Verletzt · Oberkörper · Tag ${st.day}`, `Injured · upper body · day ${st.day}`) : st.level === 'neck' ? T(`Erkältet · Tag ${st.day}`, `A cold · day ${st.day}`) : T(`Krank · Tag ${st.day}`, `Sick · day ${st.day}`);
  const btns = st.phase === 'return' ? `<button type="button" class="btn small" data-sick="pick">${inj ? T('Wieder Beschwerden', 'Hurts again') : T('Wieder krank', 'Sick again')}</button><button type="button" class="btn small primary" data-sick="done">${T('Wieder voll dabei', 'Fully back')}</button>`
    : inj ? `<button type="button" class="btn small" data-sick="pick">${T('Ändern', 'Change')}</button><button type="button" class="btn small primary" data-sick="well">${T('Wieder fit', 'Fit again')}</button>`
    : `<button type="button" class="btn small" data-sick="${st.level === 'neck' ? 'body' : 'neck'}">${st.level === 'neck' ? T('Doch Fieber/Körper', 'Fever/body after all') : T('Nur noch Schnupfen', 'Only a cold now')}</button><button type="button" class="btn small primary" data-sick="well">${T('Wieder gesund', 'Well again')}</button>`;
  return `<div class="scard" id="sickcard"><p class="skicker">${icon} ${head}</p><p class="tiny">${esc(sickText(st))}</p><div class="sresact">${btns}</div></div>`;
}
function sickPickHtml() {
  if (!sickPick) return sickState() ? '' : `<div class="sickrow"><button type="button" class="btn small" data-sick="pick">🤒 ${T('Krank oder verletzt', 'Sick or injured')}</button></div>`;
  return `<div class="sickpick" id="sickpick"><p class="tiny"><b>${T('Krank?', 'Sick?')}</b> ${T('Die Hals-Regel: Beschwerden nur oberhalb des Halses → locker geht; alles darunter oder Fieber → Pause.', 'The neck rule: symptoms only above the neck → easy is fine; anything below or fever → rest.')}</p>
    <div class="sresact sickopts"><button type="button" class="btn small" data-sick="neck">🤧 ${T('Nur Schnupfen oder Halskratzen', 'Just a runny nose or sore throat')}</button><button type="button" class="btn small" data-sick="body">🤒 ${T('Fieber, Gliederschmerzen, Husten oder Magen-Darm', 'Fever, aching limbs, cough or stomach bug')}</button></div>
    <p class="tiny"><b>${T('Verletzt?', 'Injured?')}</b> ${T('Wo?', 'Where?')}</p>
    <div class="sresact sickopts"><button type="button" class="btn small" data-sick="leg">🩹 ${T('Bein, Fuß oder Hüfte', 'Leg, foot or hip')}</button><button type="button" class="btn small" data-sick="upper">🩹 ${T('Schulter, Arm oder Rücken', 'Shoulder, arm or back')}</button><button type="button" class="btn small" data-sick="cancel">${T('Abbrechen', 'Cancel')}</button></div></div>`;
}
// Intervalle in der Auswertung: Aufbau, je Wiederholung Strecke · Zeit · Tempo · Max-Puls, Vergleich mit der letzten gleichen Einheit
function repFeedback(r, st, cmp) {
  const rows = r.reps.map((x, i) => `<li><span>${i + 1}</span><span>${x.km ? esc(repKmOut(x.km)) + (x.km < 1 ? ' m' : ' km') : '–'}</span><span>${x.sec ? hms(x.sec) : '–'}</span><span>${x.km && x.sec ? hms(x.sec / x.km) : '–'}</span><span>${x.max || '–'}</span></li>`).join('');
  return `<div class="repfb"><p class="repfbhead"><b>${esc(st.k.label)}</b> · ${esc(repLine(st).split(' · ').slice(1).join(' · '))}</p>
    <ol class="reptab"><li class="rephd"><span>#</span><span>${T('Strecke', 'Distance')}</span><span>${T('Zeit', 'Time')}</span><span>/km</span><span>${T('Max', 'Max')}</span></li>${rows}</ol>
    <p class="sfbtext${cmp && cmp.good ? ' good' : ''}">${cmp ? `${cmp.good ? '✓ ' : ''}${esc(cmp.delta)}<br><small>${esc(cmp.text)}</small>` : esc(T(`Beim nächsten Mal ${st.k.label} siehst du hier den Vergleich.`, `Next time you do ${st.k.label} you’ll see the comparison here.`))}</p></div>`;
}
function feedbackCard(f) {
  const r = runLog.find(x => x.id === f.id); if (!r) return '';
  const c = runCheck(r), v = runVerdict(c), bpm = t => `${Math.round(t)}`, zn = `Zone ${c.zone}`, st = repStats(r), cmp = st && repCompare(r);
  return `<div class="scard sfb" id="${f.box ? f.box + 'card' : 'startfb'}"><p class="skicker">${T('Auswertung', 'Review')}</p>
    <div class="srowt">${startIcon('laufen')}<span class="txt"><b>${esc(f.title)}</b><small>${esc(runStats(r))}</small></span></div>
    ${c.p ? `<div class="chkrow"><span>${T('Tempo', 'Pace')} <small>${T('locker', 'easy')}</small></span>${checkBar(c.pace, c.p.lo, c.p.hi, t => hms(Math.round(t)), true, 'Tempo', RUN_TOL.pace)}</div>` : ''}
    ${c.h ? `<div class="chkrow"><span>${T('Puls', 'HR')} <small>${zn}</small></span>${checkBar(c.hr, c.h.lo, c.h.hi, bpm, false, 'Puls', RUN_TOL.hr)}</div>` : ''}
    ${st ? repFeedback(r, st, cmp) : ''}
    ${v.text && !st ? `<p class="sfbtext${v.ok === true ? ' good' : v.ok === false ? ' warn' : ''}">${v.ok === true ? '✓ ' : ''}${esc(v.text)}</p>` : ''}
    ${f.easy ? `<p class="sfbtext" id="sfbeasy">${f.easy[1][0] < f.easy[0][0] ? T(`Lockeres Tempo angepasst: ${paceRange(f.easy[0])} → <b>${paceRange(f.easy[1])}</b> – Puls in Zone 2 bei schnellerem Tempo. Die App rückt höchstens 10 s/km pro Lauf nach.`, `Easy pace adjusted: ${paceRange(f.easy[0])} → <b>${paceRange(f.easy[1])}</b> – HR in zone 2 at a faster pace. The app moves at most 10 s/km per run.`) : T(`Lockeres Tempo angepasst: ${paceRange(f.easy[0])} → <b>${paceRange(f.easy[1])}</b> – ${f.easy[2] ? 'Puls über Zone 2' : 'Puls in Zone 2 erst bei langsamerem Tempo'}. Die App passt höchstens 10 s/km pro Lauf an.`, `Easy pace adjusted: ${paceRange(f.easy[0])} → <b>${paceRange(f.easy[1])}</b> – ${f.easy[2] ? 'HR above zone 2' : 'HR only in zone 2 at a slower pace'}. The app adjusts at most 10 s/km per run.`)}</p>` : ''}
    <div class="sresact"><button type="button" class="btn small" data-fbclose>OK</button></div></div>`;
}
/* Offene Einträge: Rennen zuerst, dann Läufe, jeweils das älteste zuerst. Der erste steht offen da, weitere sind eingeklappt
   (bleiben nach dem Speichern aufgeklappt, wenn sie es waren). */
let pendOpen = null, logToday = null;
/* Offene Nachträge (Läufe der letzten Tage, Rennergebnisse) als kompakte Zeilen unter „Heute dran“; antippen öffnet das Formular
   (darüber, mit ✕ zum Schließen). Neueste zuerst, am selben Tag das Rennen vor dem Lauf. */
const pendKey = p => p.r ? 'res:' + p.r.id : `${p.day}|${p.item.key}`;
function pendingHtml() {
  const list = pendingResults().map(r => ({ r, day: r.date })).concat(pendingRuns()).sort((a, b) => b.day.localeCompare(a.day) || (b.r ? 1 : 0) - (a.r ? 1 : 0));
  if (!list.length) return '';
  const open = list.find(p => pendKey(p) === pendOpen), rest = list.filter(p => p !== open), runs = list.filter(p => !p.r).length;
  const row = p => `<button type="button" class="srowt spend" data-pendopen="${esc(pendKey(p))}">${startIcon('laufen')}<span class="txt"><b>${esc(p.r ? T(`Wie lief ${p.r.name}?`, `How did ${p.r.name} go?`) : `${dayLabel(p.day)} · ${p.item.title}`)}</b><small>${esc(agoText(p.day))}</small></span><span class="spendgo">${p.r ? T('Ergebnis', 'Result') : T('Nachtragen', 'Log')}</span></button>`;
  return (open ? open.r ? resultCard(open.r, 0) : runCard(open, 0) : '') + (rest.length ? `<div class="scard" id="startpend"><p class="skicker">${T('Offen', 'Open')} · ${rest.length}</p>${rest.map(row).join('')}${runs > 1 ? `<div class="smoreact"><button type="button" class="btn small" data-runskipall>${T(`Alle ${runs} offenen Läufe: nicht gelaufen`, `All ${runs} open runs: did not run`)}</button></div>` : ''}</div>` : '');
}
// Heute tauschen: „Heute stattdessen …“ unter Kraft/Kurs und Läufen öffnet die Auswahl (nur, was es heute nicht schon gibt)
let swapOpen = null;
function swapChoices(it, items) {
  const has = k => items.some(o => o !== it && (k === 'run' ? RUN(o) : o.kind === k));
  const runOk = mod('laufen') && !has('run'), isQ = RUN(it) && ['quality', 'quality2'].includes(it.kind) && !it.easy, R = longestIn(localDay());
  return [
    runOk && !(RUN(it) && (['easy', 'group'].includes(it.kind) || it.easy)) && ['run', T('Locker laufen', 'Easy run')],
    runOk && !(isQ && !it.test) && ['quality', T('Intervall/Tempo', 'Intervals/tempo')],
    runOk && !it.test && !!R && R.km >= TEST_MIN_KM && ['test', T('Testlauf 5 km', 'Time trial 5 km')],
    mod('kraft') && !has('strength') && !(it.kind === 'strength' && !it.gym) && ['kraft', T('Kraft', 'Strength')],
    mod('mobility') && !has('mobility') && ['mob', 'Mobility'],
    ['rest', T('Ruhetag', 'Rest day')]].filter(Boolean);
}
function swapCtl(it, items) {
  if (it.done) return '';
  if (it.extraAdd) return `<small class="sswap"><button type="button" class="linkbtn" data-addundo>${T('Wieder entfernen', 'Remove again')}</button></small>`;
  if (it.swap) return `<small class="sswap"><button type="button" class="linkbtn" data-swapundo>${T('Tausch zurücknehmen', 'Undo swap')}</button></small>`;
  if (it.drop) return `<small class="sswap"><button type="button" class="linkbtn" data-dropday="${it.drop}">${T('Nicht geschafft', 'Not done')}</button></small>`;
  if (daySwap[localDay()] || !it.key || !(it.kind === 'strength' || (RUN(it) && !['race', 'brace'].includes(it.kind)))) return '';
  if (swapOpen !== it.key) return `<small class="sswap"><button type="button" class="linkbtn" data-swapopen="${esc(it.key)}">${T('Heute stattdessen …', 'Instead today …')}</button>${it.sched ? `<button type="button" class="linkbtn" data-missed="${esc(it.key)}">${T('Nicht geschafft', 'Not done')}</button>` : ''}</small>`;
  const ch = swapChoices(it, items);
  return `<span class="sswapbox">${ch.map(([to, l]) => `<button type="button" class="btn small" data-swap="${to}" data-from="${esc(it.key)}">${esc(l)}</button>`).join('')}
    ${ch.some(([to]) => to === 'kraft') ? planPick('swapplan') : ''}
    <button type="button" class="linkbtn" data-swapclose>${T('Abbrechen', 'Cancel')}</button></span>`;
}
const planPick = id => `<label class="sswapplan"><span>${T('Kraft-Plan', 'Strength plan')}</span><select id="${id}">${PLAN_ORDER.filter(k => PLANS[k] && (k !== 'hotel' || vacation())).map(k => `<option value="${k}"${k === plan ? ' selected' : ''}>${esc(tr(PLANS[k].label))}</option>`).join('')}</select></label>`;
let addOpen = false;
function addCtl(items) {
  const sk = sickState(), off = sk && sk.phase === 'sick' && sk.level === 'body', noRun = sk && sk.phase === 'sick' && sk.level === 'leg';
  if (dayAdd[localDay()] || runnerLevel() === 'beginner' || off) return '';
  const ch = [mod('laufen') && !noRun && !items.some(o => RUN(o)) && ['run', T('Locker laufen', 'Easy run')], mod('kraft') && !items.some(o => o.kind === 'strength') && ['kraft', T('Kraft', 'Strength')], mod('mobility') && !items.some(o => o.kind === 'mobility') && ['mob', 'Mobility']].filter(Boolean);
  if (!ch.length) return '';
  if (!addOpen) return `<div class="saddrow"><button type="button" class="linkbtn" data-addopen>+ ${T('Heute zusätzlich …', 'Extra today …')}</button></div>`;
  return `<div class="saddrow"><span class="sswapbox">${ch.map(([to, l]) => `<button type="button" class="btn small" data-add="${to}">${esc(l)}</button>`).join('')}
    ${ch.some(([to]) => to === 'kraft') ? planPick('addplan') : ''}<button type="button" class="linkbtn" data-addclose>${T('Abbrechen', 'Cancel')}</button></span></div>`;
}
/* Warm-up direkt an der harten Einheit in „Heute dran“, nach dem Eintragen der Cooldown: Qualität und Testlauf → Intervall-Warm-up
   (kurze schnelle Stücke 200–400 m → Speed), Rennen → Renntag-Warm-up der Strecke. Lockere Läufe brauchen keins. Startet den geführten Ablauf. */
const warmFor = it => it.easy || it.recovery ? null : it.kind === 'race' || it.kind === 'brace' ? (RUN_GUIDE.race.some(r => r.id === it.warm) ? it.warm : '10k')
  : it.kind === 'quality' || it.kind === 'quality2' ? (/\d+ × (?:(?:200|300|400) m|30 (?:Sek|s))\b/.test(it.detail || '') ? 'speed' : 'interval') : null;
function warmCtl(it) {
  const id = warmFor(it), g = id && WARMUPS.find(r => r.id === id); if (!g) return '';
  const k = it.done ? 'cooldown' : 'warmup', m = g.intro.match(/(?:etwa|about) (\d+(?:–\d+)?) (?:Minuten|minutes)/);
  return `<small class="slong swarm"><button type="button" class="linkbtn" data-warmgo="${id}|${k}">▶ ${k === 'warmup' ? 'Warm-up' : 'Cooldown'}${k === 'warmup' && m ? T(` · ca. ${m[1]} Min.`, ` · approx. ${m[1]} min`) : ''}</button></small>`;
}
/* ⌚ Für die Uhr (ab 1.10): die Einheit von heute als eigenes Training der Fitness-App (iPhone ab iOS 26, Uhr ab watchOS 26).
   Aufwärmen und Cool-down offen (mit Doppeltippen weiter), Intervalle mit Zeit oder Strecke und dem Tempo aus dem Plan als Ziel,
   lockere Läufe mit der Puls-Zone als Ziel. Wie man es anlegt, steht einmal unter Mehr → Apple Watch. Nicht auf Android. */
const watchTime = s => s < 60 ? T(`${s} Sek.`, `${s} s`) : T(`${hms(s)} Min.`, `${hms(s)} min`);
function watchSteps(it) {
  if (!RUN_KINDS.includes(it.kind)) return null; // Rennen: Rennplan auf der Startseite
  const warm = T('Aufwärmen: Offen – mit Doppeltippen weiter', 'Warm-up: Open – double-tap to move on'), cool = T('Cool-down: Offen', 'Cooldown: open');
  if (it.test) return [T('Aufwärmen: Zeit 15:00 Min.', 'Warm-up: time 15:00 min'), T('Training: Strecke 5 km, ohne Ziel – so schnell, wie du gleichmäßig durchhältst', 'Work: distance 5 km, no target – as fast as you can hold evenly'), cool];
  const d = it.detail || '', kind = runKindOf(it), p = kind === 'quality' ? repPlan(d) : null;
  const work = km => T(`Training: ${km ? `Strecke ${kmText(km)} km` : 'Offen'}`, `Work: ${km ? `distance ${kmText(km)} km` : 'open'}`);
  // Tempo-Ziel aus dem Plan: Bereich „(5:40–5:45 /km)“ oder ein Wert „(≈ 5:17 /km)“ → ±5 s
  const [, a, b] = d.match(/\((?:≈ )?(\d+:\d\d)(?:–(\d+:\d\d))? \/km\)/) || [], s = a && repSecIn(a), pace = a && paceRange(b ? [s, repSecIn(b)] : [s - 5, s + 5]);
  const paceGoal = pace ? T(`, Ziel Tempo ${pace}`, `, target pace ${pace}`) : '';
  if (kind === 'quality' && !p) {
    // Tempolauf am Stück („8 km im Marathontempo nach 3 km Einlaufen“); ohne feste Strecke („Intervall oder Tempo“) keine Schritte
    const m = d.match(/(\d+) km (?:im|at) /), w = d.match(/(\d+) km (?:Einlaufen|warm-up)/);
    return m ? [w ? T(`Aufwärmen: Strecke ${w[1]} km`, `Warm-up: distance ${w[1]} km`) : warm, work(Number(m[1])) + paceGoal, cool] : null;
  }
  if (!p) {
    const zn = RUN_ZONE[kind] || 2, hr = zoneRange(zn) || `Zone ${zn}`, hrGoal = T(`, Ziel Herzfrequenz ${hr}`, `, target heart rate ${hr}`), km = kind === 'long' && it.km;
    if (kind !== 'long' || !/zügig|brisk|tempo\b|at [^,]*pace\b|level pace/i.test(d)) return [work(km) + hrGoal];
    // Schlüssel-Longruns (ab 1.14): Wechsel-km und Generalprobe als Wiederholung, Sandwich als drei Abschnitte
    const alt = d.match(/^(?:Wechsel-km|Alternating km): (\d+) km .*?(\d+) × 1 km/), probe = d.match(/^(?:Generalprobe|Dress rehearsal): (\d+) km .*?2 × (\d+) km/), sand = d.match(/^Sandwich: (?:die ersten|the first) (\d+) km/);
    const wu = n => T(`Aufwärmen: Strecke ${n} km`, `Warm-up: distance ${n} km`) + hrGoal, rep = (n, b, r) => T(`${n} × wiederholen: Training Strecke ${b} km`, `Repeat ${n} ×: work distance ${b} km`) + paceGoal + T(` · Erholung Strecke ${r} km`, ` · recovery distance ${r} km`);
    if (alt) return [wu(alt[1]), rep(alt[2], 1, 1), cool];
    if (probe) return [wu(probe[1]), rep(2, probe[2], 2), cool];
    if (sand) { const b = Number(sand[1]); return [work(b) + paceGoal, work(km > 2 * b ? km - 2 * b : 0) + hrGoal, work(b) + paceGoal]; }
    // Longrun mit schnellem Ende: „die letzten 5–8 km im …“ als eigener Schritt (untere Grenze), sonst ohne Puls-Ziel – die Uhr würde im schnellen Teil warnen
    const last = Number((d.match(/(?:letzten|last) (\d+)(?:–\d+)? km/) || [])[1]);
    // „die letzten 10 Min. zügig“: Strecke davor aus dem Marathontempo geschätzt (auf 0,5 km), ohne Tempo oder km offen
    const min = Number((d.match(/(?:letzten|last) (\d+) [Mm]in/) || [])[1]);
    if (min) {
      const tp = trainingPaces(), part = tp ? Math.round(min * 120 / tp.marathon) / 2 : 0, before = part && km > part ? km - part : 0;
      return [work(before) + hrGoal + (before ? '' : T(` – ${min} Min. vor Schluss doppeltippen`, ` – double-tap ${min} min before the end`)), T(`Training: Zeit ${watchTime(min * 60)}, ohne Ziel – zügig`, `Work: time ${watchTime(min * 60)}, no target – brisk`)];
    }
    return last && km > last ? [work(km - last) + hrGoal, work(last) + paceGoal] : [work(km) + T(', ohne Ziel – schneller Teil laut Plan', ', no target – faster part as planned')];
  }
  // zu kurze Stücke ohne Ziel (GPS hinkt nach); gilt das Tempo nur am Ende („die letzten 3 im Level-Tempo“), nicht als Ziel für alle
  const end = d.match(/(?:die letzten|the last) (\d+) /);
  const target = p.sec <= 60 || p.km <= 0.2 ? T(', ohne Ziel (zu kurz fürs GPS)', ', no target (too short for GPS)')
    : end ? T(`, ohne Ziel (nur die letzten ${end[1]}${pace ? `: ${pace}` : ' schnell'})`, `, no target (only the last ${end[1]}${pace ? `: ${pace}` : ' fast'})`) : paceGoal;
  // ohne genannte Pause: Erholung offen, sonst liefen die Wiederholungen ohne Unterbrechung durch
  const rest = d.match(/(\d+)\s*(Sek|sec|s|Min)\.?\s*(?:Trabpause|Stehpause|traben|jog|standing rest)/i), restTime = rest && watchTime(Number(rest[1]) * (/^m/i.test(rest[2]) ? 60 : 1));
  const strides = d.match(/(\d+) × 100 m (?:Steigerung|strides)/), range = d.match(/^[^×]*?(\d{1,2})–(\d{1,2})\s*×/), n = range ? range[1] : p.n;
  const plan = range ? T(` (Plan ${range[1]}–${range[2]})`, ` (plan ${range[1]}–${range[2]})`) : ''; // die Uhr braucht eine feste Zahl: die kleinere
  return [warm,
    T(`${n} × wiederholen${plan}: Training ${p.sec ? `Zeit ${watchTime(p.sec)}` : `Strecke ${distText(p.km)}`}`, `Repeat ${n} ×${plan}: work ${p.sec ? `time ${watchTime(p.sec)}` : `distance ${distText(p.km)}`}`) + target + (rest ? T(` · Erholung Zeit ${restTime}`, ` · recovery time ${restTime}`) : T(' · Erholung Offen', ' · recovery open')),
    cool + (strides ? T(` – darin ${strides[1]} × 100 m Steigerung`, ` – with ${strides[1]} × 100 m strides in it`) : '')];
}
function watchCtl(it) {
  const s = it.done ? null : watchSteps(it); if (!s) return '';
  return `<details class="swatch" data-os-only="ios"><summary>⌚ ${T('Für die Uhr', 'For your watch')}</summary><ol>${s.map(l => `<li>${esc(l)}</li>`).join('')}</ol><button type="button" class="linkbtn" data-watchhelp>${T('So legst du es an: Mehr → Apple Watch', 'How to set it up: More → Apple Watch')}</button></details>`;
}
// Verweise „Mehr → Apple Watch“ (Startseite, Laufen, Profil)
document.addEventListener('click', e => { if (e.target.closest('[data-watchhelp]')) openMehr('sect-watch'); });
// Longrun heute selbst setzen: „km anpassen“ unter dem Longrun in „Heute dran“ (Vorschlag bleibt zurückholbar)
let longEdit = false;
function longCtl(it) {
  if (it.kind !== 'long' || !it.suggested || it.done) return '';
  if (!longEdit) return `<small class="slong">${it.own ? T(`Vorschlag des Plans: ${kmText(it.suggested)} km · `, `Plan suggestion: ${kmText(it.suggested)} km · `) : ''}<button type="button" class="linkbtn" data-longedit>${T('km anpassen', 'adjust km')}</button></small>`;
  return `<span class="slongedit"><input id="slongkm" type="text" inputmode="decimal" autocomplete="off" value="${esc(kmText(it.km))}" aria-label="${T('Longrun in km', 'Long run in km')}"> km
    <button type="button" class="btn small primary" data-longsave="${it.week}" data-sug="${it.suggested}">OK</button>${it.own ? `<button type="button" class="btn small" data-longreset="${it.week}" data-sug="${it.suggested}">${T(`Vorschlag ${kmText(it.suggested)} km`, `Suggestion ${kmText(it.suggested)} km`)}</button>` : ''}</span>`;
}
function renderStart() {
  const today = localDay(), wk = weekStart(today), items = todayItems();
  $('startdate').textContent = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(today + 'T12:00:00'));
  const logBtn = it => RUN(it) && it.key && !ranOn(today) ? `<button type="button" class="btn small primary sgo" data-logtoday="${esc(it.key)}">${T('Eintragen', 'Log')}</button>` : '';
  const btn = it => it.done ? `<span class="sdone">✓ ${T('erledigt', 'done')}</span>` : it.act === 'mob' ? `<button type="button" class="btn small primary sgo" data-startmob="${it.mob}">▶ ${T('Starten', 'Start')}</button>` : it.act === 'gym' ? `<button type="button" class="btn small primary sgo" data-gymdone="${esc(it.gym)}">✓ ${T('Abhaken', 'Check off')}</button>` : it.act === 'sauna' ? `<button type="button" class="btn small primary sgo" data-saunadone>✓ ${T('Abhaken', 'Check off')}</button>` : it.act === 'kraft' || it.act === 'starter' ? `<button type="button" class="btn small primary sgo" data-startact="${it.act}"${it.plan ? ` data-startplan="${it.plan}"` : ''}>▶ ${T('Starten', 'Start')}</button>` : it.act ? `<span class="sbtns"><button type="button" class="btn small sgo" data-startact="${it.act}">${T('Details', 'Details')}</button>${logBtn(it)}</span>` : '';
  const ico = it => startIcon(it.kind === 'strength' ? 'kraft' : it.kind === 'mobility' || it.kind === 'rest' ? 'mobility' : it.kind === 'sauna' ? 'sauna' : it.kind === 'extra' ? 'mehr' : 'laufen');
  // ab 1.15: Antippen der Einheit öffnet die Detailansicht (Mobility-Routine, Kraft-Plan, Laufplan, Sauna) – ohne zu starten
  const detailOf = it => it.act === 'mob' ? 'mob:' + it.mob : it.act === 'kraft' ? 'kraft:' + (it.plan || '') : it.act === 'sauna' ? 'sauna' : it.act === 'starter' || it.act === 'plan' ? 'plan' : null;
  const rows = items.length ? items.map(it => `<div class="srowt${it.done ? ' isdone' : ''}">${ico(it)}<span class="txt"${detailOf(it) ? ` data-startdetail="${detailOf(it)}"` : ''}><b>${esc(it.title)}${detailOf(it) ? '<span class="schev" aria-hidden="true">›</span>' : ''}</b>${it.detail || it.note ? `<small>${esc([it.detail, it.note].filter(Boolean).join(' · '))}</small>` : ''}${it.need && it.need.length && !it.done ? `<small class="sneed"><b>${T('Du brauchst', 'You need')}:</b> ${esc(it.need.join(' · '))}</small>` : ''}${it.tip ? `<small class="stip">${esc(it.tip)}</small>` : ''}${longCtl(it)}${warmCtl(it)}${watchCtl(it)}${swapCtl(it, items)}</span>${swapOpen && swapOpen === it.key && !it.swap ? '' : btn(it)}</div>`).join('')
    : items.sick ? `<div class="srowt">${startIcon('mobility')}<span class="txt"><b>${T('Heute Pause', 'Rest today')}</b><small>${T('Gute Besserung – das Training läuft dir nicht weg.', 'Get well soon – training will still be there.')}</small></span></div>`
    : `<div class="srowt">${startIcon('mobility')}<span class="txt"><b>${T('Heute ist nichts geplant', 'Nothing planned today')}</b><small>${T('Ruhetag – oder eine kurze Mobility-Routine', 'Rest day – or a short mobility routine')}</small></span><button type="button" class="btn small sgo" data-go="mobility">Mobility</button></div>`;
  // Diese Woche: Kraft gegen die Krafttage im Profil, Laufen gegen den Plan bzw. den Schnitt der letzten 4 Wochen, Mobility als Anzahl
  const nK = saved.filter(e => e.date >= wk && e.date <= today).length + getGymLog().filter(e => e.d >= wk && e.d <= today).length;
  // getauschte Tage: Kraft statt Lauf zählt dazu, Lauf statt Kraft fällt weg
  const sw = Object.entries(daySwap).filter(([d]) => weekStart(d) === wk).map(([, s]) => s), adds = Object.entries(dayAdd).filter(([d]) => weekStart(d) === wk).map(([, a]) => a.to), pK = Math.max(0, strengthDays().length + adds.filter(t => t === 'kraft').length + sw.filter(s => s.to === 'kraft' && !/^strength-/.test(s.from)).length - sw.filter(s => s.to !== 'kraft' && /^strength-/.test(s.from)).length);
  const bar = (v, max, cls) => max > 0 ? `<span class="sbar"><span class="${cls}" style="width:${Math.min(100, Math.round(v / max * 100))}%"></span></span>` : '';
  let run;
  if (runnerLevel() === 'beginner') { const s = getStarter(); run = [`${s.done} ${T('von', 'of')} ${STARTER_N}`, bar(s.done, STARTER_N, 'b-run'), T('Einstieg', 'Starter')]; }
  else { const S = seasonPlan(), x = S.weeks[0], cur = weekKm(wk) || 0, tgt = x && typeof x.km === 'number' ? x.km : loadFor(wk).avg; run = [tgt ? `${kmText(cur)} / ${Math.round(tgt)} km` : `${kmText(cur)} km`, tgt ? bar(cur, tgt, 'b-run') : '', T('Laufen', 'Running')]; }
  const nM = getMobLog().filter(e => e.d >= wk && e.d <= today).length;
  const pM = mod('mobility') ? profile.week.mobility.length + sw.filter(s => s.to === 'mob').length + adds.filter(t => t === 'mob').length : 0;
  const week = [mod('kraft') && [T('Kraft', 'Strength'), pK ? `${nK} ${T('von', 'of')} ${pK}` : `${nK} ×`, bar(nK, pK, 'b-kraft')], mod('laufen') && [run[2], run[0], run[1]], mod('mobility') && ['Mobility', pM ? `${nM} ${T('von', 'of')} ${pM}` : `${nM} ×`, bar(nM, pM, 'b-mob')]].filter(Boolean);
  // Bereiche erreicht man über die Leiste unten; „Mehr“ hat dort keinen Platz → eine Zeile am Ende (mit Version und Sicherungsstand)
  const lastB = load(KEYS.backup, null), bTxt = `Version ${APP_VERSION} · ` + (lastB ? T(`Sicherung ${daysAgo(lastB)}`, `backup ${daysAgo(lastB)}`) : T('noch keine Sicherung', 'no backup yet'));
  const lt = logToday && items.find(it => it.key === logToday && RUN(it));
  const lp = logPick && plannedRunsOn(logPick.day).find(it => it.key === logPick.key);
  const syncPause = autoOn() && autoPaused ? `<div class="scard" id="syncresume"><div class="srowt">${startIcon('mehr')}<span class="txt"><b>${T('Sync pausiert', 'Sync paused')}</b><small>${T('Der Browser fragt wieder nach dem Zugriff auf die Sync-Datei.', 'The browser asks for access to the sync file again.')}</small></span><button type="button" class="btn small primary sgo" data-syncresume>${T('Fortsetzen', 'Resume')}</button></div></div>` : '';
  $('startcontent').innerHTML = `${syncPause}${startFeedback ? feedbackCard(startFeedback) : ''}${sickCard()}${painCard()}${lt ? runCard({ day: today, item: lt }, 90) : lp ? runCard({ day: logPick.day, item: lp }, 91) : ''}<div class="scard"><p class="skicker">${T('Heute dran', 'On today')}${items.sick ? ` · <b>${items.sick.phase === 'return' ? T('Wiedereinstieg', 'Easing back in') : INJURY(items.sick.level) ? T('verletzt', 'injured') : T('krank', 'sick')}</b>` : items.deload ? ` · <b>${T('Entlastungswoche', 'Deload week')}</b>` : ''}</p>${rows}${addCtl(items)}${sickPickHtml()}</div>${pendingHtml()}
    ${racePlanCard()}${adventCard()}<div class="scard"><p class="skicker">${T('Diese Woche', 'This week')}</p>${weekStrip()}<div class="sweek">${week.map(([l, v, b]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b>${b}</div>`).join('')}</div>${yearCard()}</div>${readyCard()}
    <button type="button" class="scard smorerow" data-go="mehr">${startIcon('mehr')}<span class="txt"><b>${T('Mehr', 'More')}</b><small>${esc(T('Neuigkeiten, Sync, Daten', 'News, sync, data') + ' · ' + bTxt)}</small></span><span class="chev"></span></button>`;
}
$('startcontent').addEventListener('input', e => {
  const t = e.target; tpartJump(t); t.removeAttribute('aria-invalid'); if (t.closest && t.closest('.timein')) markTime(t.closest('.timein').id, false);
  if (t.dataset.wflkm !== undefined) { const km = kmNum(t.value); $('sresinfo' + t.dataset.wflkm).textContent = km >= 1 && km <= 100 ? T(`Catcher Car bei km ${kmText(km)} nach ${hms(carTime(km))} – das wird deine Zeit.`, `Catcher Car at km ${kmText(km)} after ${hms(carTime(km))} – that will be your time.`) : T('Die Zeit rechnet die App aus dem Catcher Car.', 'The app takes the time from the Catcher Car.'); }
});
$('startcontent').addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { showArea(g.dataset.go); return; }
  const adv = e.target.closest('[data-advent]'); if (adv) { const n = Number(adv.dataset.advent); adventPick = adventPick === n ? null : n; renderStart(); return; }
  if (e.target.closest('[data-adventhide]')) { const y = localDay().slice(0, 4); store(KEYS.advent, y); renderStart();
    toastUndo(T('Adventskalender ausgeblendet.', 'Advent calendar hidden.'), () => { localStorage.removeItem(KEYS.advent); renderStart(); }); return; }
  if (e.target.closest('[data-fbclose]')) { startFeedback = null; renderStart(); return; }
  if (e.target.closest('[data-syncresume]')) { syncAuto(true); return; }
  const sw = e.target.closest('[data-swap]');
  if (sw) { const to = sw.dataset.swap, pk = to === 'kraft' && $('swapplan') ? $('swapplan').value : undefined; setSwap(localDay(), Object.assign({ from: sw.dataset.from, to }, PLANS[pk] ? { plan: pk } : {})); swapOpen = null; renderStart(); toast(T('Für heute getauscht.', 'Swapped for today.')); return; }
  const ms = e.target.closest('[data-missed]'); if (ms) { missToday(ms.dataset.missed); return; }
  const dr = e.target.closest('[data-dropday]'); if (dr) {
    const k = dr.dataset.dropday, d = localDay(), wk = weekStart(d), flip = () => { toggleSkip(wk, optKey(k, d)); renderStart(); };
    flip(); toastUndo(k === 'mob' ? T('Mobility fällt heute aus.', 'Mobility skipped today.') : T('Sauna fällt heute aus.', 'Sauna skipped today.'), flip); return;
  }
  const so = e.target.closest('[data-swapopen]'); if (so) { swapOpen = so.dataset.swapopen; addOpen = false; renderStart(); return; }
  const ad = e.target.closest('[data-add]');
  if (ad) { const to = ad.dataset.add, pk = to === 'kraft' && $('addplan') ? $('addplan').value : undefined; setAdd(localDay(), Object.assign({ to }, PLANS[pk] ? { plan: pk } : {})); addOpen = false; renderStart(); toast(T('Für heute dazugeplant.', 'Added for today.')); return; }
  if (e.target.closest('[data-addopen]')) { addOpen = true; swapOpen = null; renderStart(); return; }
  if (e.target.closest('[data-addclose]')) { addOpen = false; renderStart(); return; }
  if (e.target.closest('[data-addundo]')) { setAdd(localDay(), null); renderStart(); toast(T('Wieder entfernt.', 'Removed.')); return; }
  if (e.target.closest('[data-swapclose]')) { swapOpen = null; renderStart(); return; }
  if (e.target.closest('[data-swapundo]')) { setSwap(localDay(), null); renderStart(); toast(T('Wieder wie geplant.', 'Back to plan.')); return; }
  const wg = e.target.closest('[data-warmgo]'); if (wg) { const [id, k] = wg.dataset.warmgo.split('|'), g = WARMUPS.find(r => r.id === id); if (g && g[k]) startRoutine(`${g.label} · ${k === 'warmup' ? 'Warm-up' : 'Cooldown'}`, g[k]); return; }
  if (e.target.closest('[data-longedit]')) { longEdit = true; renderStart(); const f = $('slongkm'); if (f) { f.focus(); f.select(); } return; }
  const ls = e.target.closest('[data-longsave]'), lr = e.target.closest('[data-longreset]');
  if (ls) {
    const km = kmNum($('slongkm').value), sug = Number(ls.dataset.sug);
    if (km === null || Number.isNaN(km) || km < 1 || km > 60) { $('slongkm').setAttribute('aria-invalid', 'true'); toast(T('Bitte die km zwischen 1 und 60 eintragen.', 'Please enter between 1 and 60 km.')); return; }
    const v = Math.round(km * 2) / 2; setLong(ls.dataset.longsave, v === sug ? null : v); longEdit = false; renderStart();
    toast(v > sug * 1.5 ? T(`Longrun ${kmText(v)} km – deutlich mehr als geplant (${kmText(sug)} km). Locker bleiben, bei Beschwerden abbrechen.`, `Long run ${kmText(v)} km – much more than planned (${kmText(sug)} km). Keep it easy, stop if anything hurts.`) : T(`Longrun ${kmText(v)} km.`, `Long run ${kmText(v)} km.`));
    return;
  }
  if (lr) { setLong(lr.dataset.longreset, null); longEdit = false; renderStart(); toast(T(`Wieder der Vorschlag: ${kmText(Number(lr.dataset.sug))} km.`, `Back to the suggestion: ${kmText(Number(lr.dataset.sug))} km.`)); return; }
  const lg = e.target.closest('[data-logtoday]'); if (lg) { logToday = lg.dataset.logtoday; renderStart(); window.scrollTo(0, 0); const f = $('srunkm-90'); if (f) f.focus(); return; }
  if (e.target.closest('[data-logcancel]')) { logToday = null; logPick = null; renderStart(); return; }
  const sb = e.target.closest('[data-sick]');
  if (sb) {
    const a = sb.dataset.sick, today = localDay(), sk = profile.week.sick, cur = sickState();
    if (a === 'pick') sickPick = true;
    else if (a === 'cancel') sickPick = false;
    else if (SICK_LEVELS.includes(a)) {
      // Stufe wechseln (krank ↔ krank, verletzt ↔ verletzt) zählt die Tage weiter; von krank zu verletzt (oder umgekehrt) beginnt neu
      profile.week.sick = cur && cur.phase === 'sick' && INJURY(cur.level) === INJURY(a) ? Object.assign({}, sk, { level: a }) : { from: today, to: null, level: a };
      sickPick = false; persistProfile(); toast(a === 'body' ? T('Gute Besserung! Bis du gesund bist, ist Pause.', 'Get well soon! Rest until you are well.') : a === 'neck' ? T('Gute Besserung! Nur locker und kurz, kein Tempo.', 'Get well soon! Only easy and short, no speed.') : a === 'leg' ? T('Gute Besserung! Laufen pausiert, Kraft ohne Beine.', 'Get well soon! Running paused, strength without legs.') : T('Gute Besserung! Laufen geht, Kraft ohne die verletzte Stelle.', 'Get well soon! Running is fine, strength without the injured spot.'));
    } else if (a === 'well' && sk) {
      // heute erst gemeldet → war ein Versehen; sonst war gestern der letzte kranke Tag, ab heute Wiedereinstieg
      profile.week.sick = sk.from >= today ? null : Object.assign({}, sk, { to: addDays(today, -1) }); persistProfile();
      const st = sickState(); toast(st ? T(`Schön! Jetzt ${st.of} ${st.of === 1 ? 'Tag' : 'Tage'} locker wieder einsteigen.`, `Great! Now ease back in for ${st.of} ${st.of === 1 ? 'day' : 'days'}.`) : T('Schön, dass es dir besser geht.', 'Glad you are feeling better.'));
    } else if (a === 'done') { profile.week.sick = null; persistProfile(); toast(T('Wieder voll dabei – der Plan läuft normal weiter.', 'Fully back – the plan continues as normal.')); }
    renderAll(); if (area === 'laufen') renderRun(); return;
  }
  const pn = e.target.closest('[data-painnone], [data-painsave]');
  if (pn) {
    const r = runLog.find(x => x.id === (pn.dataset.painnone || pn.dataset.painsave)); if (!r) return;
    const v = id => { const n = Number($(id).value); return painOk(n) ? n : 0; };
    Object.assign(r, pn.dataset.painnone ? { pain: 0, painAm: 0 } : { pain: v('painmax'), painAm: v('painam') }); persistRunLog();
    renderStart(); toast(painText(painStatus())); return;
  }
  const dt = e.target.closest('[data-startdetail]');
  if (dt && !e.target.closest('button, input, select, label, a, summary')) {
    const [k, v] = dt.dataset.startdetail.split(':');
    if (k === 'mob') { const x = MOBILITY.routines[Number(v)]; if (x) { mobView.tab = x.tab; mobView[x.tab] = x.id; store(KEYS.mob, mobView); } showArea('mobility'); renderMobility(); }
    else if (k === 'sauna') { mobView.tab = 'recovery'; store(KEYS.mob, mobView); showArea('mobility'); renderMobility(); }
    else if (k === 'kraft') { if (v && PLANS[v] && v !== plan && !sessionActive()) setPlan(v); showArea('kraft'); }
    else if (k === 'plan') { runView.tab = 'woche'; store(KEYS.run, runView); showArea('laufen'); renderRun(); }
    window.scrollTo(0, 0); return;
  }
  const sm = e.target.closest('[data-startmob]'); if (sm) { const x = MOBILITY.routines[Number(sm.dataset.startmob)]; if (x) startRoutine('Mobility · ' + x.title, x.steps, () => { logMobility(x.title); renderStart(); }); return; }
  const sd = e.target.closest('[data-stripday]'); if (sd) { stripDay = stripDay === sd.dataset.stripday ? null : sd.dataset.stripday; renderStart(); return; }
  const lk = e.target.closest('[data-logpick]'); if (lk) { const [day, key] = lk.dataset.logpick.split('|'); if (day === localDay()) logToday = key; else logPick = { day, key }; renderStart(); window.scrollTo(0, 0); return; }
  if (e.target.closest('#yearedit')) { yearEdit = true; renderStart(); const f = $('yeargoal'); if (f) f.focus(); return; }
  if (e.target.closest('#yearsave')) { const v = Number(String($('yeargoal').value).replace(/\D/g, '')), y = localDay().slice(0, 4);
    if (!(Number.isInteger(v) && v >= 50 && v <= 20000)) { $('yeargoal').setAttribute('aria-invalid', 'true'); toast(T('Bitte ein Ziel zwischen 50 und 20.000 km eintragen.', 'Please enter a goal between 50 and 20,000 km.')); return; }
    profile.yearKm[y] = v; yearEdit = false; persistProfile(); renderStart(); toast(T(`✓ Jahresziel ${y}: ${kmText(v)} km`, `✓ Year goal ${y}: ${kmText(v)} km`)); return; }
  if (e.target.closest('[data-saunadone]')) { const d = localDay(); if (!saunaOn(d)) putSaunaLog(getSaunaLog().concat({ d })); renderStart(); if (area === 'mobility') renderMobility();
    toastUndo(T('✓ Sauna abgehakt.', '✓ Sauna checked off.'), () => { putSaunaLog(getSaunaLog().filter(x => x.d !== d)); renderStart(); }); return; }
  const gd = e.target.closest('[data-gymdone]'); if (gd) { const d = localDay(); if (!gymDone(d)) putGymLog(getGymLog().concat({ d, n: gd.dataset.gymdone })); renderStart(); toast(T(`✓ ${gd.dataset.gymdone} abgehakt.`, `✓ ${gd.dataset.gymdone} checked off.`)); return; }
  const po = e.target.closest('[data-pendopen]'); if (po) { pendOpen = po.dataset.pendopen; renderStart(); const c = document.querySelector('#startrun, #startresult'); if (c) { c.scrollIntoView({ block: 'nearest' }); const f = c.querySelector('input'); if (f) f.focus({ preventScroll: true }); } return; }
  if (e.target.closest('[data-pendclose]')) { pendOpen = null; renderStart(); return; }
  const rs = e.target.closest('[data-ressave]'); if (rs) { saveStartResult(rs.dataset.ressave, Number(rs.dataset.i) || 0); return; }
  const skipRun = (day, key) => { const wk = weekStart(day); weekSkip[wk] = [...new Set((weekSkip[wk] || []).concat(key))]; };
  if (e.target.closest('[data-runskipall]')) { const l = pendingRuns(); l.forEach(p => skipRun(p.day, p.item.key)); store(KEYS.skip, weekSkip); renderStart(); toast(T(`Notiert: ${l.length} Läufe nicht gelaufen.`, `Noted: ${l.length} runs not run.`)); return; }
  // „✓ 12 km wie geplant“: km eintragen und wie „Speichern“ (Zeit und Puls, falls schon eingetippt, kommen mit)
  const rq = e.target.closest('[data-runquick]'); if (rq) { const card = rq.closest('.sres'), inp = card.querySelector('input[id^="srunkm"]'); if (!inp.value.trim()) inp.value = rq.dataset.runquick; card.querySelector('[data-runsave]').click(); return; }
  const ru = e.target.closest('[data-runsave]'), rk = e.target.closest('[data-runskip]');
  if (ru || rk) {
    const [day, key] = (ru || rk).dataset[ru ? 'runsave' : 'runskip'].split('|'), wk = weekStart(day), s = sfx(Number(ru && ru.dataset.i) || 0), f = 'srunkm' + s;
    if (rk) { skipRun(day, key); store(KEYS.skip, weekSkip); pendOpen = null; renderStart(); toast(T(`Notiert: ${dayLabel(day)} nicht gelaufen.`, `Noted: ${dayLabel(day)} not run.`)); return; }
    const km = kmNum($(f).value);
    if (km === null || Number.isNaN(km) || km < 0.5 || km > 100) { $(f).setAttribute('aria-invalid', 'true'); toast(T('Bitte die km eintragen, z. B. 8,5.', 'Please enter the km, e.g. 8.5.')); return; }
    const sec = readTime('sruntime' + s), hrT = String($('srunhr' + s).value).trim(), hr = hrT === '' ? null : /^\d{2,3}$/.test(hrT) ? Number(hrT) : NaN;
    if (Number.isNaN(sec)) { markTime('sruntime' + s, true); toast(T('Bitte die Zeit prüfen (Minuten und Sekunden höchstens 59) – oder leer lassen.', 'Please check the time (minutes and seconds at most 59) – or leave it empty.')); return; }
    if (hr !== null && !(hr >= 40 && hr <= 230)) { $('srunhr' + s).setAttribute('aria-invalid', 'true'); toast(T('Bitte den Ø-Puls zwischen 40 und 230 eintragen – oder leer lassen.', 'Please enter an average HR between 40 and 230 – or leave it empty.')); return; }
    const easyBefore = (trainingPaces() || {}).easy;
    const kSel = $('srunkind' + s), kind = kSel && RUN_KIND_SET.includes(kSel.value) ? kSel.value : ru.dataset.kind;
    const rb = $('srunreps' + s), hint = repsHint(rb), reps = rb && !rb.classList.contains('hide') ? repsRead('srunreps' + s) : []; if (reps === null) return;
    const run = addRun(day, km, { sec: sec || undefined, hr: hr || undefined, kind, reps }); const wp = curWeekPlan(wk); if (wp && !wp.done.includes(key)) { wp.done.push(key); storeWeekPlan(); }
    if (run.sec || run.hr || run.reps) startFeedback = { id: run.id, title: kind === ru.dataset.kind ? ru.dataset.title : `${dayLabel(day)} · ${RUN_KIND_LABEL()[kind]}` };
    pendOpen = null;
    if (day === localDay()) logToday = null; if (logPick && logPick.day === day) logPick = null;
    const easyNow = (trainingPaces() || {}).easy, easyMoved = easyBefore && easyNow && easyNow[0] !== easyBefore[0];
    if (startFeedback && easyMoved) startFeedback.easy = [easyBefore, easyNow, !!(run.hr && profile.hr.z && run.hr > profile.hr.z[2] + 1)]; // Hinweis in der Auswertung (Toast wäre zu lang)
    renderStart(); toast(T(`✓ ${kmText(km)} km am ${dayLabel(day)} eingetragen.`, `✓ ${kmText(km)} km on ${dayLabel(day)} logged.`) + hint); if (startFeedback) window.scrollTo(0, 0); return;
  }
  const rd = e.target.closest('[data-resdns]'); if (rd) { const r = races.find(x => x.id === rd.dataset.resdns); if (r) { r.dns = true; persistRaces(); renderStart(); toast(T(`Notiert: ${r.name} nicht gelaufen.`, `Noted: ${r.name} not run.`)); } return; }
  const a = e.target.closest('[data-startact]'); if (!a) return;
  const k = a.dataset.startact;
  if (k === 'kraft') { if (!sessionActive() && a.dataset.startplan && a.dataset.startplan !== plan) setPlan(a.dataset.startplan); showArea('kraft'); if (!sessionActive()) $('btnMain').click(); return; }
  if (k === 'starter') { onStarter('go'); return; }
  if (k === 'plan') { runView.tab = 'woche'; store(KEYS.run, runView); showArea('laufen'); renderRun(); }
});

/* ---------- Lauf-Einstieg: für alle, die mit dem Laufen beginnen ----------
   Laufniveau im Profil: „beginner“ zeigt statt des Saisonplans den Einstieg (9 Wochen × 3 Einheiten), „runner“ den Saisonplan.
   Nicht festgelegt: wer schon Läufe, Ergebnisse oder Rennen eingetragen hat, gilt als Läufer, sonst fragt die Übersicht einmal. */
const STARTER_N = 3;
const runnerLevel = () => profile.week.runner || (runLog.length || runWeeks.length || results.length || races.length ? 'runner' : null);
const normStarter = v => {
  v = isObj(v) ? v : {}; const n = STARTER.weeks.length;
  return { week: Number.isInteger(v.week) && v.week >= 0 && v.week < n ? v.week : 0, done: Number.isInteger(v.done) && v.done >= 0 && v.done <= STARTER_N ? v.done : 0,
    log: Array.isArray(v.log) ? v.log.filter(x => isObj(x) && isDay(x.d) && Number.isInteger(x.w)).slice(-60) : [] };
};
// Immer frisch aus dem Speicher – so kommt auch ein per Sync übernommener Stand sofort an
const getStarter = () => normStarter(load(KEYS.starter, null));
const putStarter = v => store(KEYS.starter, normStarter(v));
const mmss = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const minTxt = n => (n % 60 ? mmss(n) : String(n / 60)) + T(' Min.', ' min');
// Ablauf einer Einheit für den geführten Timer: 5 Min. gehen, die Wechsel der Woche, 5 Min. gehen
function starterItems(w) {
  const x = STARTER.weeks[w], out = [['5:00 Min.', 'Locker gehen', T('zügig gehen zum Aufwärmen', 'brisk walk to warm up')]];
  for (let i = 0; i < x.reps; i++) {
    out.push([mmss(x.run) + ' Min.', 'Locker laufen', (x.reps > 1 ? T(`Lauf ${i + 1} von ${x.reps} · `, `run ${i + 1} of ${x.reps} · `) : '') + T('Gesprächstempo', 'conversational pace')]);
    if (x.walk && (i < x.reps - 1 || x.tail)) out.push([mmss(x.walk) + ' Min.', 'Locker gehen', T('Gehpause', 'walking break')]);
  }
  if (x.tail) out.push([mmss(x.tail) + ' Min.', 'Locker laufen', T('letzter Abschnitt', 'last stretch')]);
  out.push(['5:00 Min.', 'Locker gehen', T('ausklingen lassen, nicht abrupt stehen bleiben', 'cool down, don’t stop abruptly')]);
  return out;
}
function starterSummary(w) {
  const x = STARTER.weeks[w];
  if (x.reps === 1 && !x.tail) return T(`${minTxt(x.run)} am Stück laufen`, `run ${minTxt(x.run)} non-stop`);
  const core = x.reps === 1 ? T(`${minTxt(x.run)} laufen · ${minTxt(x.walk)} gehen`, `run ${minTxt(x.run)} · walk ${minTxt(x.walk)}`)
    : T(`${x.reps} × (${minTxt(x.run)} laufen · ${minTxt(x.walk)} gehen)`, `${x.reps} × (run ${minTxt(x.run)} · walk ${minTxt(x.walk)})`);
  return core + (x.tail ? T(` · ${minTxt(x.tail)} laufen`, ` · run ${minTxt(x.tail)}`) : '');
}
const starterMinutes = w => Math.round(starterItems(w).reduce((a, it) => a + (routineStep(it).secs || 0), 0) / 60);
function starterLog() {
  const s = getStarter(); if (s.done >= STARTER_N) return;
  s.done++; s.log.push({ d: localDay(), w: s.week }); putStarter(s); if (area === 'start') renderStart();
  toast(s.done >= STARTER_N ? T(`Woche ${s.week + 1} geschafft!`, `Week ${s.week + 1} done!`) : T(`Einheit ${s.done} von ${STARTER_N} geschafft.`, `Session ${s.done} of ${STARTER_N} done.`));
  renderRun();
}
function setRunnerLevel(v) { profile.week.runner = v; persistProfile(); renderProfile(); renderRun(); }
// Einmalige Frage in der Übersicht, solange das Laufniveau offen ist und noch nichts eingetragen wurde
const renderLevelAsk = () => `<div class="group" id="levelask"><div class="row"><span class="txt"><b>${T('Neu beim Laufen?', 'New to running?')}</b><small>${T('Der Lauf-Einstieg bringt dich in 9 Wochen mit Wechseln aus Laufen und Gehen zu 30 Minuten am Stück – ohne Testlauf und ohne Tempovorgaben.', 'The running starter takes you to 30 minutes non-stop in 9 weeks by alternating running and walking – no time trial and no pace targets.')}</small></span></div>
  <div class="row"><span class="txt"></span><button type="button" class="btn small" data-level="runner">${T('Ich laufe schon', 'I already run')}</button><button type="button" class="btn small primary" data-level="beginner">${T('Einstieg starten', 'Start the starter')}</button></div></div>`;
// Rennen schon geplant: erst der Einstieg, dann der Rennblock – reicht die Zeit danach noch?
function starterRaceNote(s) {
  const today = localDay(), r = planTargets().filter(x => x.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!r) return '';
  const left = STARTER.weeks.length - s.week - (s.done >= STARTER_N ? 1 : 0), after = weeksBetween(weekStart(today), weekStart(r.date)) + 1 - left, need = SEASON.dist[r.dist].minWeeks;
  const base = T(`Dein Rennen <b>${esc(r.name)}</b> (${esc(raceLabel(r))}) am ${dayLabel(r.date)}: Erst der Einstieg (noch ${left} ${left === 1 ? 'Woche' : 'Wochen'}), danach plant die App den Rennblock`, `Your race <b>${esc(r.name)}</b> (${esc(raceLabel(r))}) on ${dayLabel(r.date)}: first the starter (${left} ${left === 1 ? 'week' : 'weeks'} left), then the app plans the race block`);
  if (after >= need) return `<div class="alert">${base}${T(` – dafür bleiben ${after} Wochen.`, ` – ${after} weeks remain for it.`)}</div>`;
  return `<div class="alert due">${base}${after > 0 ? T(` – dafür bleiben nur ${after} ${after === 1 ? 'Woche' : 'Wochen'}, sinnvoll sind mindestens ${need}.`, ` – only ${after} ${after === 1 ? 'week' : 'weeks'} remain, at least ${need} make sense.`) : T(' – das Rennen liegt aber noch vor dem Ende des Einstiegs.', ' – but the race comes before the starter ends.')} ${T('Besser eine kürzere Distanz wählen oder das Rennen mit Gehpausen locker angehen.', 'Better pick a shorter distance or run the race easily with walking breaks.')}</div>`;
}
function renderStarter() {
  const s = getStarter(), n = STARTER.weeks.length, w = s.week, full = s.done >= STARTER_N, last = full && w === n - 1;
  const dots = Array.from({ length: STARTER_N }, (_, i) => `<span class="sdot${i < s.done ? ' on' : ''}"></span>`).join('');
  const act = last
    ? `<div class="alert" id="starterdone">${esc(STARTER.done)}</div><div class="starteract"><button type="button" class="btn small" data-starter="repeat">${T('Woche wiederholen', 'Repeat week')}</button><button type="button" class="btn small primary" data-starter="graduate">${T('Als Läufer weiterplanen', 'Continue as a runner')}</button></div>`
    : full
      ? `<div class="alert" id="starterweekdone">${T(`Woche ${w + 1} geschafft! Fühlte sich die letzte Einheit machbar an, geht es weiter – sonst die Woche einfach wiederholen.`, `Week ${w + 1} done! If the last session felt manageable, move on – otherwise simply repeat the week.`)}</div><div class="starteract"><button type="button" class="btn small" data-starter="repeat">${T('Woche wiederholen', 'Repeat week')}</button><button type="button" class="btn small primary" data-starter="next">${T(`Weiter mit Woche ${w + 2}`, `Go to week ${w + 2}`)}</button></div>`
      : `<button type="button" class="btn primary wide" data-starter="go">${T('▶ Einheit geführt starten', '▶ Start guided session')}</button><p class="tiny">${esc(STARTER.screen)}</p><div class="starteract"><button type="button" class="btn small" data-starter="done">${T('✓ Ohne Führung erledigt', '✓ Done without guidance')}</button></div>`;
  return `<div class="intro">${esc(STARTER.intro)}</div>${starterRaceNote(s)}
    <div class="header">${T('Lauf-Einstieg', 'Running starter')}</div><div class="group"><div class="panel" id="starter" style="border:0;padding-top:12px">
      <div class="phasebadge ph-base">${T(`Woche ${w + 1} von ${n}`, `Week ${w + 1} of ${n}`)}</div>
      <p class="loadstatus" id="startersum"><b>${esc(starterSummary(w))}</b></p>
      <p class="tiny" style="margin-top:2px">${T(`Vorher und nachher je 5 Min. gehen · insgesamt etwa ${starterMinutes(w)} Min.`, `Walk 5 min before and after · about ${starterMinutes(w)} min in total`)}</p>
      <div class="sdots" role="img" aria-label="${T(`${s.done} von ${STARTER_N} Einheiten dieser Woche erledigt`, `${s.done} of ${STARTER_N} sessions this week done`)}">${dots}<span class="tiny">${full ? T('Woche erledigt', 'Week done') : T(`Einheit ${s.done + 1} von ${STARTER_N}`, `Session ${s.done + 1} of ${STARTER_N}`)}</span>${s.done ? `<button type="button" class="linkbtn" data-starter="undo">${T('zurücknehmen', 'undo')}</button>` : ''}</div>
      ${act}
    </div></div>
    <div class="group"><div class="row"><span class="txt"><b>${T('Tempo & Sicherheit', 'Pace & safety')}</b><small>${esc(hrize(STARTER.pace + (profile.hr.z ? ' ' + T('Richtwert: Zone 2.', 'Guide: zone 2.') : '')))} ${esc(STARTER.health)}</small></span></div>
      <div class="row"><label class="txt" for="starterweek"><b>${T('Woche wählen', 'Choose week')}</b><small>${T('Schon fitter oder lieber zurück? Die Einheiten der Woche beginnen dann von vorn.', 'Already fitter or rather step back? The week’s sessions then start over.')}</small></label><select id="starterweek">${STARTER.weeks.map((x, i) => `<option value="${i}"${i === w ? ' selected' : ''}>${T(`Woche ${i + 1}`, `Week ${i + 1}`)}</option>`).join('')}</select></div>
      <div class="row"><span class="txt"><b>${T('Ich laufe schon regelmäßig', 'I already run regularly')}</b><small>${T('Zum Saisonplan mit Umfang, Rennen und Tempos. Umstellbar im Profil unter Trainingswoche.', 'Switch to the season plan with volume, races and paces. Changeable in Profile under Training week.')}</small></span><button type="button" class="btn small" data-starter="runner">${T('Wechseln', 'Switch')}</button></div></div>`;
}
function renderPlan() {
  if (runnerLevel() === 'beginner') { $('runcontent').innerHTML = renderStarter(); return; }
  const ask = runnerLevel() === null ? renderLevelAsk() : '';
  const S = seasonPlan();
  if (!S.weeks.length) {
    // Kein A-Rennen mehr geplant, aber eines liegt kurz zurück: Erholung trotzdem anzeigen (Rennwoche + Erholungswochen der Distanz)
    const today = localDay(), lastA = planTargets().filter(r => r.date <= today).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    const sinceW = lastA ? weeksBetween(weekStart(lastA.date), weekStart(today)) : 99;
    const recBox = lastA && sinceW <= SEASON.dist[lastA.dist].recover.length && SEASON.recoverNote[lastA.dist]
      ? `<div class="header">${T('Erholung', 'Recovery')}</div><div class="group"><div class="panel" style="border:0;padding-top:12px" id="planrecover"><div class="phasebadge ph-recover">${esc(SEASON.phase.recover[0])}</div><p class="loadstatus">${T(`<b>${esc(lastA.name)}</b> am ${dayLabel(lastA.date)}`, `<b>${esc(lastA.name)}</b> on ${dayLabel(lastA.date)}`)}</p><p class="tiny" style="margin-top:2px">${esc(SEASON.phase.recover[1])}</p><div class="alert">${esc(SEASON.recoverNote[lastA.dist])}</div></div></div>` : '';
    $('runcontent').innerHTML = `${ask}<div class="intro">${esc(SEASON.intro)}</div>${recBox}<div class="group"><div class="row"><span class="txt"><b>${T('Noch kein A-Rennen geplant', 'No A race planned yet')}</b><small>${T('Unter „Rennen“ ein Hauptrennen mit Datum und Distanz eintragen.', 'Enter a main race with date and distance under “Races”.')}</small></span><button type="button" class="btn small primary" data-runsub-go="rennen">${T('Rennen eintragen', 'Add race')}</button></div></div>`;
    $('runcontent').insertAdjacentHTML('beforeend', renderPaces());
    return;
  }
  const pst = painStatus(), sst = sickState(), painAlert = (sst ? `<div class="alert due" id="sickplan">${esc(sickText(sst))}</div>` : '') + (pst && pst.level !== 'green' ? `<div class="alert due" id="painplan">${esc(painText(pst))}</div>` : '');
  $('runcontent').innerHTML = ask + painAlert + (S.warn.length ? S.warn.map(w => `<div class="alert due">${esc(w)}</div>`).join('') : '') + (S.note.length ? S.note.map(w => `<div class="alert planmix">${esc(w)}</div>`).join('') : '') + renderPlanWeek(S) + renderPaces() + renderPlanSeason(S) + `<p class="footer">${esc(SEASON.note)}</p>`;
}

/* ---------- Sync zwischen Geräten über eine Datei (iCloud Drive, Google Drive, OneDrive, Dropbox …) ----------
   Jeder Eintrag hat einen Änderungszeitpunkt, gelöschte Einträge eine Löschmarke. Beim Laden gewinnt je Eintrag der neuere
   Stand; nichts wird blind überschrieben. Änderungen erkennt die App beim Speichern im Browser (store) über einen Prüfwert. */
const SYNC_META = KEY_NS + 'jan-kb-sync-v1', SYNC_FILE = KEY_NS ? 'kb-tracker-test-sync.json' : 'kb-tracker-sync.json', SYNC_MSG = KEY_NS + 'jan-kb-sync-msg';
const SYNC_COLLS = {
  entries: { key: KEYS.entries, id: e => isObj(e) && e.plan && e.date ? String(e.id || `legacy-${e.plan}-${e.date}-${e.total}-${e.at || ''}`) : null },
  waist: { key: KEYS.waist, id: e => isObj(e) && isDay(e.date) ? e.date : null },
  runweeks: { key: KEYS.runweeks, id: e => isObj(e) && isDay(e.week) ? e.week : null },
  runlog: { key: KEYS.runlog, id: e => isObj(e) && typeof e.id === 'string' ? e.id : null },
  races: { key: KEYS.races, id: e => isObj(e) && typeof e.id === 'string' ? e.id : null },
  weight: { key: KEYS.weight, id: e => isObj(e) && isDay(e.date) ? e.date : null },
  vo2: { key: KEYS.vo2, id: e => isObj(e) && isDay(e.date) ? e.date : null },
  results: { key: KEYS.results, id: e => isObj(e) && typeof e.id === 'string' ? e.id : null },
  // Mobility-Routinen und Kurs-Tage je Eintrag (bis 1.1 als Ganzes unter „Einstellungen“ – dort übersprang der Abgleich Listen)
  moblog: { key: KEYS.moblog, id: e => isObj(e) && isDay(e.d) && typeof e.t === 'string' ? `${e.d}|${e.t}` : null },
  gymlog: { key: KEYS.gymlog, id: e => isObj(e) && isDay(e.d) && typeof e.n === 'string' ? `${e.d}|${e.n}` : null },
  saunalog: { key: KEYS.saunalog, id: e => isObj(e) && isDay(e.d) ? e.d : null } // ab 1.7
};
// Einstellungen, die zwischen Geräten gleich sein sollen (Ton, Stimme und Sprache bleiben je Gerät). Erfolge: je Strecke das früheste Datum.
const SYNC_SETTINGS = { choices: KEYS.choice, stages: KEYS.stage, profile: KEYS.profile, gear: KEYS.gear, weekSkip: KEYS.skip, longSet: KEYS.longset, daySwap: KEYS.swap, dayAdd: KEYS.dayadd, weekPlan: KEYS.weekplan, starter: KEYS.starter, badges: KEYS.badges };
const SYNC_TRACKED = new Set(Object.values(SYNC_COLLS).map(c => c.key).concat(Object.values(SYNC_SETTINGS)));
const syncHash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
const rawGet = k => { try { const r = localStorage.getItem(k); return r === null ? null : JSON.parse(r); } catch (e) { return null; } };
const rawSet = (k, v) => { if (wiping) return false; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
function syncMetaLoad() {
  const m = rawGet(SYNC_META);
  return isObj(m) && isObj(m.mod) && isObj(m.del) && isObj(m.h) ? m : { device: uid(), init: false, mod: {}, del: {}, h: {}, lastSave: null, lastLoad: null, dirty: false };
}
let syncMeta = syncMetaLoad();
const syncSaveMeta = () => rawSet(SYNC_META, syncMeta);
// Vergleicht den Stand im Browser mit den Prüfwerten: neu/geändert → Zeitstempel, verschwunden → Löschmarke.
// Beim allerersten Lauf bekommen vorhandene Daten den Zeitstempel 0, damit sie fremde, neuere Änderungen nicht überstimmen.
function syncTrack() {
  if (wiping) return false;
  // Zeitstempel nie kleiner als der größte bekannte: geht die Uhr eines anderen Geräts vor, gewinnt eine spätere Änderung hier trotzdem
  const m = syncMeta, now = Math.max(Date.now(), ...Object.values(m.mod).concat(Object.values(m.del)).filter(Number.isFinite).map(t => t + 1)), first = !m.init; let changed = false;
  const mark = (k, h) => { if (m.h[k] === h) return; m.h[k] = h; m.mod[k] = first ? 0 : now; delete m.del[k]; if (!first) changed = true; };
  for (const [c, d] of Object.entries(SYNC_COLLS)) {
    const arr = rawGet(d.key), seen = new Set();
    for (const e of Array.isArray(arr) ? arr : []) { const id = d.id(e); if (id === null) continue; const k = c + ':' + id; seen.add(k); mark(k, syncHash(JSON.stringify(e))); }
    for (const k of Object.keys(m.h)) if (k.startsWith(c + ':') && !seen.has(k)) { delete m.h[k]; delete m.mod[k]; m.del[k] = now; changed = true; }
  }
  for (const [n, key] of Object.entries(SYNC_SETTINGS)) { const v = rawGet(key); if (v !== null) mark('set:' + n, syncHash(JSON.stringify(v))); }
  m.init = true; if (changed) m.dirty = true;
  syncSaveMeta();
  return changed;
}
/* Zwei Tabs (oder App und Browser-Tab) teilen sich den Speicher, jeder hat seine Listen im Arbeitsspeicher. Vor dem Schreiben: Hat ein anderer Tab
   seit dem letzten Lesen etwas geändert, gilt je Eintrag die Änderung – seine, wenn dieser Tab den Eintrag nicht angefasst hat, sonst die eigene. */
const SYNC_LISTS = {
  [KEYS.entries]: [SYNC_COLLS.entries, validEntry, savedKeep, a => { saved = a; }],
  [KEYS.waist]: [SYNC_COLLS.waist, validWaist, waistKeep, a => { waist = a; }, 'date'],
  [KEYS.weight]: [SYNC_COLLS.weight, validWeight, weightKeep, a => { weights = a; }, 'date'],
  [KEYS.vo2]: [SYNC_COLLS.vo2, validVo2, vo2Keep, a => { vo2s = a; }, 'date'],
  [KEYS.runweeks]: [SYNC_COLLS.runweeks, validRunWeek, runWeeksKeep, a => { runWeeks = a; }, 'week'],
  [KEYS.runlog]: [SYNC_COLLS.runlog, validRun, runLogKeep, a => { runLog = a; }, 'date'],
  [KEYS.races]: [SYNC_COLLS.races, validRace, racesKeep, a => { races = a; }, 'date'],
  [KEYS.results]: [SYNC_COLLS.results, validResult, resultsKeep, a => { results = a; }, 'date']
};
// Einstellungen feldweise (Profil, Gewichte und Varianten, Wochenplan …): v wird direkt ergänzt, damit der Arbeitsspeicher dieses Tabs mitkommt
const SYNC_OBJS = new Set(Object.values(SYNC_SETTINGS).filter(k => k !== KEYS.badges && k !== KEYS.starter));
for (const k of [...Object.keys(SYNC_LISTS), ...SYNC_OBJS]) listSeen[k] = localStorage.getItem(k);
function mergeObj(mine, was, now) {
  const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const f of new Set([...Object.keys(mine), ...Object.keys(was), ...Object.keys(now)])) {
    if (eq(was[f], now[f])) continue;
    if (isObj(mine[f]) && isObj(now[f])) mergeObj(mine[f], isObj(was[f]) ? was[f] : {}, now[f]);
    else if (eq(mine[f], was[f])) { if (now[f] === undefined) delete mine[f]; else mine[f] = now[f]; }
  }
  return mine;
}
mergeHook = (k, mine) => {
  const L = SYNC_LISTS[k], raw = L || SYNC_OBJS.has(k) ? localStorage.getItem(k) : null; if (raw === null || raw === listSeen[k]) return mine;
  if (!L) { const obj = r => { try { const v = JSON.parse(r); return isObj(v) ? v : null; } catch (e) { return null; } }, now = obj(raw); return isObj(mine) && now ? mergeObj(mine, obj(listSeen[k]) || {}, now) : mine; }
  const parse = r => { try { const v = JSON.parse(r); return Array.isArray(v) ? v : null; } catch (e) { return null; } }, theirs = parse(raw); if (!theirs) return mine;
  const [c, valid, keep, set, by] = L, idOf = e => c.id(e) || JSON.stringify(e), map = a => new Map(a.map(e => [idOf(e), e])), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const was = map(parse(listSeen[k]) || []), now = map(theirs), ids = new Set(mine.map(idOf));
  const out = mine.map(e => { const id = idOf(e), b = was.get(id), t = now.get(id); return !same(b, t) && same(b, e) ? t : e; }).filter(e => e !== undefined)
    .concat(theirs.filter(e => !ids.has(idOf(e)) && !same(was.get(idOf(e)), e)));
  if (by) out.sort((x, y) => String(x && x[by]).localeCompare(String(y && y[by])));
  keep.splice(0, keep.length, ...out.filter(e => !valid(e))); set(out.filter(valid));
  return out;
};
let syncTimer = null;
syncHook = k => { if (SYNC_TRACKED.has(k)) { clearTimeout(syncTimer); syncTimer = setTimeout(() => { syncTrack(); renderSyncStatus(); syncAutoSoon(); }, 250); } };
function syncPayload() {
  syncTrack();
  const m = syncMeta, colls = {}, settings = {};
  for (const [c, d] of Object.entries(SYNC_COLLS)) {
    const arr = rawGet(d.key);
    colls[c] = (Array.isArray(arr) ? arr : []).map(e => { const id = d.id(e); return id === null ? null : { k: id, ts: m.mod[c + ':' + id] || 0, v: e }; }).filter(Boolean);
  }
  for (const [n, key] of Object.entries(SYNC_SETTINGS)) { const v = rawGet(key), ts = m.mod['set:' + n] || 0; if (v !== null && ts >= 0) settings[n] = { ts, v }; else if (isObj(m.held) && m.held[n]) settings[n] = m.held[n]; }
  return { kind: 'kb-tracker-sync', version: 1, savedAt: new Date().toISOString(), device: m.device, colls, del: m.del, settings };
}
// Abgleich: Rückgabe { changed, added, updated, removed }
function syncMerge(remote) {
  if (!isObj(remote) || remote.kind !== 'kb-tracker-sync' || !isObj(remote.colls)) throw Error(T('Das ist keine Sync-Datei von Tagwerk.', 'This is not a Tagwerk sync file.'));
  syncTrack();
  const m = syncMeta, rdel = isObj(remote.del) ? remote.del : {}, res = { added: 0, updated: 0, removed: 0 };
  const okTs = t => typeof t === 'number' && Number.isFinite(t) && t >= 0;
  for (const [c, d] of Object.entries(SYNC_COLLS)) {
    let arr = rawGet(d.key); arr = Array.isArray(arr) ? arr : [];
    let touched = false;
    const idx = new Map(arr.map((e, i) => [d.id(e), i]));
    for (const r of Array.isArray(remote.colls[c]) ? remote.colls[c] : []) {
      if (!isObj(r) || !okTs(r.ts) || !isObj(r.v) || d.id(r.v) !== String(r.k)) continue;
      const k = c + ':' + r.k, h = syncHash(JSON.stringify(r.v));
      if (idx.has(String(r.k))) {
        const lts = m.mod[k] || 0;
        if (m.h[k] === h) { if (r.ts > lts) m.mod[k] = r.ts; continue; }
        if (r.ts > lts || (r.ts === lts && h > (m.h[k] || ''))) { arr[idx.get(String(r.k))] = r.v; m.h[k] = h; m.mod[k] = r.ts; res.updated++; touched = true; }
      } else if (!(m.del[k] >= r.ts)) { idx.set(String(r.k), arr.length); arr.push(r.v); m.h[k] = h; m.mod[k] = r.ts; delete m.del[k]; res.added++; touched = true; }
    }
    for (const [k, ts] of Object.entries(rdel)) {
      if (!k.startsWith(c + ':') || !okTs(ts)) continue;
      const id = k.slice(c.length + 1);
      if (idx.has(id) && ts > (m.mod[k] || 0)) { arr = arr.filter(e => d.id(e) !== id); idx.clear(); arr.forEach((e, i) => idx.set(d.id(e), i)); delete m.h[k]; delete m.mod[k]; res.removed++; touched = true; }
      if (!idx.has(id)) m.del[k] = Math.max(m.del[k] || 0, ts);
    }
    if (touched) { if (d.key === KEYS.runlog || d.key === KEYS.weight || d.key === KEYS.races || d.key === KEYS.results) arr.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if ([KEYS.moblog, KEYS.gymlog, KEYS.saunalog].includes(d.key)) arr.sort((a, b) => String(a.d).localeCompare(String(b.d)));
      rawSet(d.key, arr); }
  }
  for (const [n, key] of Object.entries(SYNC_SETTINGS)) {
    const r = isObj(remote.settings) ? remote.settings[n] : null, k = 'set:' + n;
    if (!isObj(r) || !okTs(r.ts) || !isObj(r.v)) continue;
    if (n === 'badges') { // Erfolge zusammenführen, je Strecke das früheste Datum – kein Gerät verliert einen Erfolg
      const cur = rawGet(key), u = Object.assign({}, isObj(cur) ? cur : {}); let ch = false;
      for (const [b, d] of Object.entries(r.v)) if (isDay(d) && (!isDay(u[b]) || d < u[b])) { u[b] = d; ch = true; }
      if (ch) { rawSet(key, u); m.h[k] = syncHash(JSON.stringify(u)); m.mod[k] = Math.max(r.ts, m.mod[k] || 0); res.updated++; }
      continue;
    }
    const h = syncHash(JSON.stringify(r.v));
    if (m.h[k] !== h && (r.ts > (m.mod[k] || 0) || (r.ts === (m.mod[k] || 0) && h > (m.h[k] || '')))) { rawSet(key, r.v); m.h[k] = h; m.mod[k] = r.ts; res.updated++; }
  }
  // Hat dieses Gerät Neueres als die Datei? Dann bleibt „Änderungen seit dem letzten Speichern“ stehen
  const rts = {}; for (const [c, list] of Object.entries(remote.colls)) if (Array.isArray(list)) for (const r of list) if (isObj(r)) rts[c + ':' + r.k] = r.ts;
  if (isObj(remote.settings)) for (const [n, r] of Object.entries(remote.settings)) if (isObj(r)) rts['set:' + n] = r.ts;
  m.dirty = Object.keys(m.h).some(k => !(m.mod[k] < 0) && (!(k in rts) || (m.mod[k] || 0) > rts[k])) || Object.keys(m.del).some(k => !(k in rdel));
  m.lastLoad = new Date().toISOString(); syncSaveMeta();
  res.changed = res.added + res.updated + res.removed > 0;
  return res;
}
// Datei-Zugriff: Chrome/Edge am Mac/PC merken sich die Datei (z. B. im Google-Drive-Ordner), sonst Teilen bzw. Dateiauswahl
const canHandle = () => !!(window.showSaveFilePicker && window.showOpenFilePicker && window.indexedDB);
// IndexedDB für den gemerkten Sync-Datei-Griff: Testversion und echte App getrennt (auch beim Zurücksetzen)
const IDB_NAME = KEY_NS ? 'kb-tracker-test' : 'kb-tracker';
function idb(mode, fn) {
  return new Promise((ok, fail) => {
    const rq = indexedDB.open(IDB_NAME, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onerror = () => fail(rq.error);
    rq.onsuccess = () => { const tx = rq.result.transaction('kv', mode), st = tx.objectStore('kv'), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => fail(tx.error); };
  });
}
// window.__kbtHandle: nur für Tests (nachgebauter Datei-Griff, IndexedDB kann keine Funktionen speichern)
const handleGet = () => window.__kbtHandle ? Promise.resolve(window.__kbtHandle) : canHandle() ? idb('readonly', st => st.get('syncHandle')).catch(() => null) : Promise.resolve(null);
const handleSet = h => idb('readwrite', st => h ? st.put(h, 'syncHandle') : st.delete('syncHandle')).catch(() => null);
async function handleReady(h, write) {
  const o = { mode: write ? 'readwrite' : 'read' };
  if (await h.queryPermission(o) === 'granted') return true;
  return await h.requestPermission(o) === 'granted';
}
// Sync-Datei einmal festlegen (Chrome/Edge am Mac/PC): vorhandene Datei wählen oder neu anlegen
async function syncPick() {
  const types = [{ description: 'Tagwerk Sync', accept: { 'application/json': ['.json'] } }], prev = await handleGet();
  try {
    let h;
    if (confirm(T('Gibt es die Sync-Datei schon (z. B. von einem anderen Gerät)?\n\nOK = vorhandene Datei auswählen', 'Does the sync file already exist (e.g. from another device)?\n\nOK = choose the existing file'))) [h] = await window.showOpenFilePicker(Object.assign({ types }, prev ? { startIn: prev } : {}));
    else if (confirm(T('Neue Sync-Datei anlegen?', 'Create a new sync file?'))) h = await window.showSaveFilePicker(Object.assign({ suggestedName: SYNC_FILE, types }, prev ? { startIn: prev } : {}));
    else return null;
    if (!(await handleReady(h, true))) { toast(T('Ohne Schreibrecht kann die App die Datei nicht aktualisieren.', 'Without write permission the app cannot update the file.')); return null; }
    await handleSet(h); renderSyncStatus(); toast(T(`Sync-Datei festgelegt: „${h.name}“.`, `Sync file set: “${h.name}”.`)); return h;
  } catch (e) { if (e && e.name !== 'AbortError') toast(T('Die Datei konnte nicht festgelegt werden.', 'The file could not be set.')); return null; }
}
// Sync-Datei enthält alle Daten → zählt auch als Sicherung (Backup-Erinnerung wird zurückgesetzt)
function syncDone(how) {
  syncMeta.lastSave = new Date().toISOString(); syncMeta.dirty = false; syncSaveMeta(); markBackup(); renderSyncStatus(); renderBackupBanner();
  // noch kein Ort gemerkt: einmal fragen, dann steht er in jeder Erinnerung
  if (!syncMeta.place) { toast(how + ' ' + T('Wohin hast du sie gelegt? Unter „Speicherort“ einmal eintragen, dann steht es in der Erinnerung.', 'Where did you put it? Enter it once under “Location” and it shows in the reminder.'));
    const f = $('syncplace'); if (f && f.offsetParent) { f.setAttribute('aria-invalid', 'false'); f.classList.add('ask'); f.focus({ preventScroll: true }); } return; }
  toast(how);
}
async function syncSave() {
  const json = JSON.stringify(syncPayload());
  try {
    if (canHandle()) {
      let h = await handleGet();
      if (h && !(await handleReady(h, true))) h = null;
      if (!h) { h = await syncPick(); if (!h) return; }
      // Erst den Stand in der Datei übernehmen (falls ein anderes Gerät gespeichert hat), dann den gemeinsamen Stand zurückschreiben
      const old = (await (await h.getFile()).text()).trim();
      let res = null;
      if (old) { let x; try { x = JSON.parse(old); } catch (e) { throw Error(T('Die gewählte Datei ist keine Sync-Datei.', 'The chosen file is not a sync file.')); } res = syncMerge(x); }
      const w = await h.createWritable(); await w.write(JSON.stringify(syncPayload())); await w.close();
      syncDone(T(`Sync gespeichert in „${h.name}“.`, `Sync saved to “${h.name}”.`));
      if (res && res.changed) { sessionStorage.setItem(SYNC_MSG, syncText(res) + T(' Sync-Datei aktualisiert.', ' Sync file updated.')); location.reload(); }
      return;
    }
    const file = new File([json], SYNC_FILE, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && document.documentElement.dataset.os !== 'other') {
      await navigator.share({ files: [file], title: 'Tagwerk Sync' }); syncDone(T(`Sync übergeben – ${syncPlaceText()} sichern und die alte Datei ersetzen.`, `Sync handed over – save it ${syncPlaceText()} and replace the old file.`)); return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; if (e && e.message) { toast(e.message); return; } }
  download(SYNC_FILE, json, 'application/json'); syncDone(T(`Sync-Datei heruntergeladen – ${syncPlaceText()} legen und die alte ersetzen.`, `Sync file downloaded – put it ${syncPlaceText()} and replace the old one.`));
}
const syncText = r => r.changed ? T(`Abgeglichen: ${r.added} neu, ${r.updated} geändert, ${r.removed} gelöscht.`, `Merged: ${r.added} new, ${r.updated} changed, ${r.removed} deleted.`) : T('Schon auf dem gleichen Stand.', 'Already up to date.');
function syncApply(text) {
  let remote; try { remote = JSON.parse(text); } catch (e) { toast(T('Die Datei ist keine Sync-Datei.', 'The file is not a sync file.')); return; }
  let res; try { res = syncMerge(remote); } catch (e) { logError(e && e.message, 'Sync', e && e.stack); toast(e.message); return; }
  if (res.changed) { sessionStorage.setItem(SYNC_MSG, syncText(res)); location.reload(); return; }
  renderSyncStatus(); toast(syncText(res));
}
async function syncLoad() {
  if (canHandle()) {
    try {
      let h = await handleGet();
      if (h && !(await handleReady(h, false))) h = null;
      if (!h) { h = await syncPick(); if (!h) return; }
      syncApply(await (await h.getFile()).text()); return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (syncMeta.place) toast(T(`Datei aus „${syncMeta.place}“ wählen.`, `Choose the file from “${syncMeta.place}”.`));
  $('syncfile').click();
}
/* Automatisch abgleichen (Haken unter Geräte-Sync, je Gerät gemerkt) – nur wo die App eine Datei dauerhaft öffnen darf: Chrome/Edge am Mac/PC
   und Chrome auf Android. Beim Öffnen, beim Zurückkehren in die App, beim Verlassen und kurz nach jeder Änderung: Datei lesen, zusammenführen
   (je Eintrag gewinnt der neuere Stand), Neueres zurückschreiben. Nicht während eines Trainings und nicht, während du etwas eintippst.
   Fragt der Browser (z. B. nach einem Neustart) wieder nach dem Zugriff, pausiert der Abgleich, bis du einmal „Fortsetzen“ tippst.
   iPhone/iPad: Safari erlaubt Web-Apps keinen dauerhaften Dateizugriff – dort weiter „Sync laden“ und „Sync speichern“. */
let autoBusy = false, autoTimer = null, autoPaused = false, autoErr = false;
const autoOn = () => !!syncMeta.auto && canHandle();
function syncAutoSoon(ms = 3000) { if (!autoOn()) return; clearTimeout(autoTimer); autoTimer = setTimeout(() => syncAuto(), ms); }
async function syncAuto(ask = false) {
  if (!autoOn() || autoBusy || wiping) return;
  if (sessionActive() || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) { syncAutoSoon(10000); return; }
  const h = await handleGet(); if (!h) return;
  autoBusy = true;
  try {
    const o = { mode: 'readwrite' };
    if (await h.queryPermission(o) !== 'granted' && !(ask && await h.requestPermission(o) === 'granted')) { if (!autoPaused) { autoPaused = true; renderSyncAuto(); } return; }
    if (autoPaused) { autoPaused = false; renderSyncAuto(); }
    const text = (await (await h.getFile()).text()).trim();
    let res = null;
    if (text) { let x; try { x = JSON.parse(text); } catch (e) { throw Error(T('Die Sync-Datei ist beschädigt oder keine Sync-Datei.', 'The sync file is damaged or not a sync file.')); } res = syncMerge(x); }
    else syncTrack();
    if (!text || syncMeta.dirty) { const w = await h.createWritable(); await w.write(JSON.stringify(syncPayload())); await w.close(); syncMeta.lastSave = new Date().toISOString(); syncMeta.dirty = false; syncSaveMeta(); markBackup(); }
    autoErr = false;
    if (res && res.changed) { sessionStorage.setItem(SYNC_MSG, syncText(res)); location.reload(); return; }
    renderSyncStatus();
  } catch (e) {
    logError(e && e.message, 'Auto-Sync', e && e.stack);
    if (!autoErr) { autoErr = true; toast(T('Automatischer Sync: ', 'Automatic sync: ') + ((e && e.message) || T('Datei nicht erreichbar.', 'file not reachable.'))); }
  } finally { autoBusy = false; }
}
// Ohne dauerhaften Dateizugriff (iPhone/iPad, Firefox …): Zeile bleibt sichtbar, erklärt warum und lässt sich nicht einschalten
const autoNoText = () => document.documentElement.dataset.os === 'ios'
  ? T('Auf iPhone/iPad nicht möglich: Safari erlaubt Web-Apps keinen dauerhaften Zugriff auf eine Datei. Bitte „Sync laden“ und „Sync speichern“ nutzen.', 'Not possible on iPhone/iPad: Safari doesn\'t give web apps lasting access to a file. Please use “Load sync” and “Save sync”.')
  : T('In diesem Browser nicht möglich – er erlaubt keinen dauerhaften Dateizugriff. Geht in Chrome oder Edge am Mac/PC und in Chrome auf Android; sonst „Sync laden“ und „Sync speichern“.', 'Not possible in this browser – it doesn\'t allow lasting file access. Works in Chrome or Edge on Mac/PC and in Chrome on Android; otherwise use “Load sync” and “Save sync”.');
function renderSyncAuto() {
  const row = $('syncauto'); if (!row) return;
  const ok = canHandle(); row.setAttribute('aria-disabled', String(!ok)); row.classList.toggle('dim', !ok);
  $('syncautoval').textContent = !ok ? '' : !syncMeta.auto ? T('Aus', 'Off') : autoPaused ? T('Pausiert', 'Paused') : T('An', 'On');
  $('syncautohint').textContent = !ok ? autoNoText() : autoPaused ? T('Der Browser fragt wieder nach dem Zugriff – tippen zum Fortsetzen', 'The browser asks for access again – tap to resume')
    : T('Beim Öffnen und nach jeder Änderung, ohne Knopfdruck – je Eintrag gewinnt der neuere Stand', 'On opening and after every change, no button needed – the newer state wins per entry');
  if (area === 'start') renderStart();
}
const syncPlaceText = () => syncMeta.place ? T(`in „${syncMeta.place}“`, `in “${syncMeta.place}”`) : T('in deinen Cloud-Ordner', 'in your cloud folder');
async function renderSyncStatus() {
  const el = $('syncstatus'); if (!el) return;
  const m = syncMeta, t = iso => iso ? `${dateGerman(localDay(new Date(iso)))} ${new Date(iso).toTimeString().slice(0, 5)}` : T('noch nie', 'never');
  const h = await handleGet();
  $('syncpick').classList.toggle('hide', !canHandle());
  const pl = $('syncplace'); if (pl && document.activeElement !== pl) pl.value = m.place || '';
  el.innerHTML = `${T('Datei', 'File')}: <b>${esc(h ? h.name : SYNC_FILE)}</b>${m.place ? ` ${T('in', 'in')} <b>${esc(m.place)}</b>` : ''}<br>${T('Zuletzt geladen', 'Last loaded')}: <b>${t(m.lastLoad)}</b> · ${T('gespeichert', 'saved')}: <b>${t(m.lastSave)}</b>${m.dirty ? `<br><span class="spike">${T('Änderungen seit dem letzten Speichern', 'Changes since the last save')}</span>` : ''}${h ? `<br>${T('Fest verbunden – Laden und Speichern ohne Auswahl.', 'Connected – load and save without choosing.')} <button type="button" class="linkbtn" id="syncforget">${T('Verbindung lösen', 'Disconnect')}</button>` : ''}`;
}

/* ---------- Einstellungen zurücksetzen: Daten bleiben ---------- */
const SETTING_KEYS = ['sound', 'gear', 'choice', 'stage', 'plan', 'area', 'run', 'audio', 'mob', 'profile', 'skip', 'hint', 'bestview', 'notes', 'weekplan', 'icsremind', 'sections'].map(k => KEYS[k]).concat(LANG_KEY);
function settingsReset() {
  if (sessionActive()) { alert(T('Bitte das laufende Training zuerst beenden oder zurücksetzen.', 'Please finish or reset the current workout first.')); return; }
  if (!confirm(T('Einstellungen zurücksetzen?\n\nZurück auf den Ausgangszustand: Profil (Trainingswoche, Herzfrequenz, Geräte & Gewichte), Übungs-Varianten und Gewichte, Stufen, „Entfällt“, Ton und Ansichten.\n\nTrainings, Läufe, Wochensummen, Rennen, Gewicht und Bauchumfang bleiben erhalten. Gilt nur für dieses Gerät.', 'Reset settings?\n\nBack to the defaults: profile (training week, heart rate, equipment & weights), exercise variants and weights, stages, “Skip”, sound and views.\n\nWorkouts, runs, weekly totals, races, weight and waist are kept. Applies to this device only.'))) return;
  const resetNames = Object.keys(SYNC_SETTINGS).filter(n => SETTING_KEYS.includes(SYNC_SETTINGS[n])), keep = syncPayload().settings, wasAuto = !!syncMeta.auto;
  syncMeta.held = Object.fromEntries(resetNames.filter(n => keep[n]).map(n => [n, keep[n]]));
  syncMeta.auto = false; // sonst holt der nächste automatische Abgleich alles sofort zurück
  wiping = true; clearTimeout(syncTimer);
  try { for (const k of SETTING_KEYS) localStorage.removeItem(k); localStorage.setItem(KEYS.profile, JSON.stringify(normProfile(null))); } catch (e) { }
  // Sync: Prüfwerte der Einstellungen vergessen – „Sync laden“ holt sie bei Bedarf aus der Datei zurück. Das leere Profil ist keine Änderung:
  // Zeitstempel -1 heißt „älter als jeder Stand“. In die Sync-Datei kommt weiter der bisherige Stand (held), bis hier wieder etwas eingestellt wird.
  for (const n of resetNames) { delete syncMeta.h['set:' + n]; delete syncMeta.mod['set:' + n]; }
  syncMeta.h['set:profile'] = syncHash(JSON.stringify(normProfile(null))); syncMeta.mod['set:profile'] = -1;
  try { localStorage.setItem(SYNC_META, JSON.stringify(syncMeta)); sessionStorage.setItem(SYNC_MSG, T('Einstellungen zurückgesetzt – deine Daten sind unverändert.', 'Settings reset – your data is unchanged.') + (wasAuto ? T(' Automatischer Sync ist jetzt aus.', ' Automatic sync is now off.') : '')); } catch (e) { }
  location.reload();
}

/* ---------- Werkseinstellung: alle Daten dieses Geräts löschen ---------- */
const APP_KEY = k => k.startsWith(KEY_NS + 'jan-kb') || k.startsWith(KEY_NS + 'jan-kettlebell');
async function factoryReset() {
  if (sessionActive() && !confirm(T('Es läuft gerade ein Training. Trotzdem fortfahren?', 'A workout is running. Continue anyway?'))) return;
  if (!confirm(T('Werkseinstellung: Alle Daten auf diesem Gerät werden gelöscht – Trainings, Läufe, Wochensummen, Rennen, Gewicht, Bauchumfang, Profil und Einstellungen.\n\nDie Sync-Datei in deiner Cloud und andere Geräte bleiben unberührt.\n\nFortfahren?', 'Factory reset: all data on this device will be deleted – workouts, runs, weekly totals, races, weight, waist, profile and settings.\n\nThe sync file in your cloud and other devices are not affected.\n\nContinue?'))) return;
  const has = saved.length + waist.length + runWeeks.length + runLog.length + races.length + weights.length + results.length + vo2s.length > 0;
  if (has && confirm(T('Vorher ein Backup speichern?\n\nOK = Backup speichern\nAbbrechen = ohne Backup weiter', 'Save a backup first?\n\nOK = save backup\nCancel = continue without backup'))) await exportBackup();
  const word = prompt(T('Zum Bestätigen LÖSCHEN eingeben:', 'Type DELETE to confirm:'));
  if (word === null) return;
  if (!['LÖSCHEN', 'DELETE'].includes(word.trim().toUpperCase())) { toast(T('Nicht bestätigt – es wurde nichts gelöscht.', 'Not confirmed – nothing was deleted.')); return; }
  wiping = true; clearTimeout(syncTimer);
  try { for (const k of Object.keys(localStorage)) if (APP_KEY(k)) localStorage.removeItem(k); } catch (e) { }
  try { sessionStorage.removeItem(SYNC_MSG); } catch (e) { }
  try { indexedDB.deleteDatabase(IDB_NAME); } catch (e) { }
  try { sessionStorage.setItem(SYNC_MSG, T('Auf Werkseinstellung zurückgesetzt – alle Daten auf diesem Gerät wurden gelöscht.', 'Factory reset done – all data on this device was deleted.')); } catch (e) { }
  location.reload();
}

/* ---------- Overlays: Hintergrund scrollt nicht mit ---------- */
// Gilt für alle <dialog>: sobald eines offen ist, wird die Seite an ihrer Position festgehalten; beim Schließen geht es dort weiter.
let scrollLockY = null;
function syncScrollLock() {
  const open = !!document.querySelector('dialog[open]'), b = document.body;
  if (open && scrollLockY === null) { scrollLockY = window.scrollY; b.style.top = `-${scrollLockY}px`; document.documentElement.classList.add('locked'); }
  else if (!open && scrollLockY !== null) { const y = scrollLockY; scrollLockY = null; document.documentElement.classList.remove('locked'); b.style.top = ''; window.scrollTo(0, y); }
}
new MutationObserver(syncScrollLock).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });

/* ---------- Neuigkeiten: beim ersten Start nach einem Update, danach unter Mehr ---------- */
const notesDlg = $('notes');
let notesOpt = load(KEYS.notes, null); if (!isObj(notesOpt)) notesOpt = { seen: null, auto: true };
// Ein Eintrag pro Tag, der im Lauf des Tages wachsen kann: „gesehen“ merkt sich id und Anzahl der Punkte (z. B. „2026-11-03@5“)
const noteStamp = c => c.id + '@' + c.items.length;
function seenIndex() {
  const [sid, n] = String(notesOpt.seen || '').split('@'), i = CHANGELOG.findIndex(c => c.id === sid || (c.aka || []).includes(sid));
  if (i < 0) return -1;
  const c = CHANGELOG[i], full = c.id === sid && (n === undefined ? !c.aka : Number(n) === c.items.length);
  return full ? i : i + 1; // derselbe Tag mit neuen Punkten (oder nur ein früherer Teil davon gesehen) zählt als neu
}
function renderNotesRows() {
  $('noteshint').textContent = CHANGELOG.length ? `${T('Stand', 'As of')} ${dateGerman(CHANGELOG[0].date)}: ${CHANGELOG[0].title}` : '';
  $('appversion').textContent = `Tagwerk · Version ${APP_VERSION}` + (KEY_NS ? T(' · Testversion', ' · test version') : '');
  $('notesautoval').textContent = notesOpt.auto !== false ? T('An', 'On') : T('Aus', 'Off');
}
// Steht das Thema schon am Textanfang („Android: …“, „„Heute dabei“: …“), wird es nicht doppelt gezeigt.
const noteText = (t, d) => { const m = d.match(/^[„“”"]?([^:„“”"]{1,40})[“”"]?:\s+/); return m && m[1] === t ? d.slice(m[0].length) : d; };
const notesEntry = c => `<h3>${esc(c.title)}</h3><p class="tiny" style="margin-top:0">${c.version ? `Version ${esc(c.version)} · ` : ''}${dateGerman(c.date)}</p>` + NOTE_KINDS.map(([k, de, en]) => {
  const items = c.items.filter(it => it[2] === k);
  return items.length ? `<p class="noteskind">${T(de, en)}</p><ul class="notes">${items.map(([t, d]) => `<li><b>${esc(t)}:</b> ${esc(noteText(t, d))}</li>`).join('')}</ul>` : '';
}).join('');
function openNotes(all) {
  // Gesehenen Eintrag kennt die App: alles Neuere. Noch nie etwas gesehen (oder unbekannt): die letzten Updates plus Grundstand (ältester Eintrag).
  const NEW_FOR_NEWCOMERS = 3, i = seenIndex(), base = CHANGELOG.at(-1);
  const updates = CHANGELOG.slice(0, -1), skipped = i < 0 && updates.length > NEW_FOR_NEWCOMERS;
  const fresh = all ? CHANGELOG : i >= 0 ? CHANGELOG.slice(0, Math.max(1, i)) : updates.slice(0, NEW_FOR_NEWCOMERS).concat(base);
  $('notes-title').textContent = all ? T('Neuigkeiten', 'News') : T('Neu in der App', 'New in the app');
  $('notes-body').innerHTML = fresh.map((c, k) => (skipped && c === base ? `<p class="tiny">${T(`… ${updates.length - NEW_FOR_NEWCOMERS} ältere Updates unter <b>Mehr → Was ist neu?</b>`, `… ${updates.length - NEW_FOR_NEWCOMERS} older updates under <b>More → What's new?</b>`)}</p>` : '') + notesEntry(c)).join('')
    + (all ? '' : `<p class="tiny">${T('Alle Neuigkeiten findest du jederzeit unter <b>Mehr → Was ist neu?</b>', 'You can find all news any time under <b>More → What\'s new?</b>')}</p>`);
  if (!notesDlg.open) notesDlg.showModal();
}
notesDlg.addEventListener('close', () => { if (CHANGELOG.length) { notesOpt.seen = noteStamp(CHANGELOG[0]); store(KEYS.notes, notesOpt); } });
$('notes-close').addEventListener('click', () => notesDlg.close());
$('notesbtn').addEventListener('click', () => openNotes(true));
// Sprache: Automatisch nach Gerätesprache (Deutsch → Deutsch, sonst Englisch) oder fest. Wechsel lädt die App neu.
function renderLang() {
  const dev = deviceLang() === 'de' ? 'Deutsch' : 'English';
  $('langsel').innerHTML = [['auto', `Auto (${dev})`], ['de', 'Deutsch'], ['en', 'English']].map(([v, l]) => `<option value="${v}"${v === LANG_PREF ? ' selected' : ''}>${esc(l)}</option>`).join('');
  $('langhint').textContent = T('Auto: nach Gerätesprache', 'Auto: by device language');
}
renderLang();
$('langsel').addEventListener('change', e => {
  const v = e.target.value;
  if (sessionActive() && !confirm(T('Das laufende Training bleibt erhalten. Jetzt neu laden?', 'The current workout is kept. Reload now?'))) { renderLang(); return; }
  persistSession();
  try { if (v === 'auto') localStorage.removeItem(LANG_KEY); else localStorage.setItem(LANG_KEY, JSON.stringify(v)); } catch (err) { }
  location.reload();
});
$('notesauto').addEventListener('click', () => { notesOpt.auto = notesOpt.auto === false; store(KEYS.notes, notesOpt); renderNotesRows(); toast(notesOpt.auto ? T('Neuigkeiten werden nach Updates angezeigt.', 'News will be shown after updates.') : T('Neuigkeiten nur noch unter Mehr.', 'News only under More.')); });

/* ---------- Dateien: Backup, CSV, Kalender ---------- */
function download(name, content, type) { const blob = new Blob([content], { type }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); }
function backupJson() { return JSON.stringify({ version: 3, entries: saved.concat(savedKeep), waist: waist.concat(waistKeep), runWeeks: runWeeks.concat(runWeeksKeep), runLog: runLog.concat(runLogKeep), races: races.concat(racesKeep), weights: weights.concat(weightKeep), vo2: vo2s.concat(vo2Keep), results: results.concat(resultsKeep), weekSkip, longSet, daySwap, dayAdd, badges: load(KEYS.badges, {}), starter: getStarter(), mobLog: getMobLog(), gymLog: getGymLog(), saunaLog: getSaunaLog(), settings: { gear, choices, stages, audio: audioOpt, profile: Object.assign({}, profileExtra, profile) }, exportedAt: new Date().toISOString() }, null, 2); }
function schemaCheck() {
  const prev = load(SCHEMA_KEY, null);
  if (prev === SCHEMA || (typeof prev === 'number' && prev > SCHEMA)) return; // neuere Daten mit älterer App: nichts verändern
  if (saved.length + savedKeep.length + waist.length + waistKeep.length + runWeeks.length + runWeeksKeep.length + runLog.length + runLogKeep.length + races.length + racesKeep.length + weights.length + weightKeep.length + results.length + resultsKeep.length + vo2s.length > 0) store(PRE_UPDATE_KEY, { savedAt: new Date().toISOString(), fromSchema: prev, json: backupJson() });
  store(SCHEMA_KEY, SCHEMA);
}
function renderPreUpdate() {
  const b = load(PRE_UPDATE_KEY, null), row = $('preupdate');
  row.classList.toggle('hide', !isObj(b) || typeof b.json !== 'string');
  if (isObj(b) && b.savedAt) $('preupdatehint').textContent = T('Automatisch angelegt am ', 'Created automatically on ') + dateGerman(localDay(new Date(b.savedAt)));
}
function markBackup() { store(KEYS.backup, localDay()); renderBackupBanner(); }
// Sicherung als lokale Datei: Teilen-Menü (iPhone: „In Dateien sichern“), Dateidialog oder Download – nie ein Server.
// Android lädt direkt herunter (Ordner „Downloads“): im Teilen-Menü fehlt dort je nach Gerät ein „Auf dem Gerät speichern“.
// Ergebnis: 'share' (Teilen-Menü), 'picker' (Dateidialog), 'download' oder null (abgebrochen)
async function saveFile(name, content, type, title) {
  try {
    const file = new File([content], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && document.documentElement.dataset.os === 'ios') { await navigator.share({ files: [file], title }); return 'share'; }
    if (window.showSaveFilePicker) {
      const ext = name.slice(name.lastIndexOf('.'));
      const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: ext.slice(1).toUpperCase(), accept: { [type]: [ext] } }] });
      const w = await h.createWritable(); await w.write(content); await w.close(); return 'picker';
    }
  } catch (e) { if (e && e.name === 'AbortError') return null; }
  download(name, content, type); return 'download';
}
async function exportBackup() {
  const how = await saveFile(`tagwerk-backup-${localDay()}.json`, backupJson(), 'application/json', 'Tagwerk Backup');
  if (!how) return;
  markBackup();
  toast(how === 'share' ? T('Sicherung übergeben.', 'Backup handed over.') : how === 'picker' ? T('In Datei gesichert.', 'Saved to file.') : T('Download gestartet – die Sicherung liegt gleich im Ordner „Downloads“.', 'Download started – the backup will be in your “Downloads” folder.'));
}
/* Fehlerprotokoll (Mitschreiben siehe platform.js): als Textdatei für die Fehlersuche – mit Version, Gerät und Bildschirm, ohne Trainingsdaten */
async function errLogText() {
  const list = readErrLog(); let cache = '';
  try { cache = (await caches.keys()).filter(k => /kbt-v\d+$/.test(k)).join(', '); } catch (e) { }
  const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  const lines = ['Tagwerk Fehlerprotokoll', `Erstellt: ${new Date().toISOString()}`,
    `Version: ${APP_VERSION}${cache ? ` (${cache})` : ''}${KEY_NS ? ' · Testversion' : ''}`,
    `Gerät: ${navigator.userAgent}`,
    `Bildschirm: ${screen.width}×${screen.height} @${window.devicePixelRatio || 1} · installiert: ${standalone ? 'ja' : 'nein'} · Sprache: ${LANG}`,
    `Bereich: ${area} · Plan: ${plan}`];
  if (loadIssues.length) lines.push(`Unlesbare Daten beim Start: ${loadIssues.join(', ')}`);
  lines.push(`Einträge: ${list.length}`, '');
  list.forEach((e, i) => {
    lines.push(`[${i + 1}] ${e.t}${e.n > 1 ? ` (×${e.n})` : ''} · v${e.v || '?'}${e.area ? ` · ${e.area}${e.plan ? '/' + e.plan : ''}` : ''}`, `    ${e.msg}`, `    ${e.where}`);
    if (e.stack) lines.push(...String(e.stack).split('\n').slice(0, 8).map(l => '    ' + l.trim()));
    lines.push('');
  });
  return lines.join('\n');
}
function renderErrLog() {
  const l = readErrLog(), n = l.reduce((s, e) => s + (e.n || 1), 0), last = l[l.length - 1];
  $('errhint').textContent = l.length ? T(`${n} ${n === 1 ? 'Fehler' : 'Fehler'}, zuletzt ${dateGerman(localDay(new Date(last.t)))} – Datei für die Fehlersuche`, `${n} ${n === 1 ? 'error' : 'errors'}, last on ${dateGerman(localDay(new Date(last.t)))} – file for troubleshooting`) : T('Keine Fehler aufgezeichnet – Datei für die Fehlersuche', 'No errors recorded – file for troubleshooting');
  $('errclear').classList.toggle('hide', !l.length);
}
$('errexport').addEventListener('click', async () => {
  const how = await saveFile(`tagwerk-fehler-${localDay()}.txt`, await errLogText(), 'text/plain', 'Tagwerk Fehlerprotokoll');
  if (how) toast(how === 'download' ? T('Fehlerprotokoll liegt gleich im Ordner „Downloads“.', 'The error log will be in your “Downloads” folder.') : T('Fehlerprotokoll gespeichert.', 'Error log saved.'));
});
$('errclear').addEventListener('click', () => {
  const old = readErrLog(); try { localStorage.removeItem(ERRLOG_KEY); } catch (e) { }
  renderErrLog(); toastUndo(T('Fehlerprotokoll geleert.', 'Error log cleared.'), () => { try { localStorage.setItem(ERRLOG_KEY, JSON.stringify(old)); } catch (e) { } renderErrLog(); });
});
$('sect-data').addEventListener('toggle', () => { if ($('sect-data').open) renderErrLog(); });
// Felder, die diese Version nicht kennt (z. B. aus einer neueren Sicherung), beim Import mitnehmen
const extraKeys = (e, known) => Object.fromEntries(Object.entries(e).filter(([k]) => !known.includes(k) && !['__proto__', 'constructor', 'prototype'].includes(k)));
function importBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const x = JSON.parse(r.result);
      // Sync-Datei gewählt: richtig abgleichen (inkl. Änderungen und Löschungen) statt nur Fehlendes zu ergänzen
      if (isObj(x) && x.kind === 'kb-tracker-sync') { syncApply(r.result); return; }
      let entries = Array.isArray(x) ? x : isObj(x) && Array.isArray(x.entries) ? x.entries : [];
      let wl = isObj(x) && Array.isArray(x.waist) ? x.waist : [];
      entries = entries.filter(validEntry).map(e => Object.assign({}, e, { id: String(e.id || `legacy-${e.plan}-${e.date}-${e.total}-${e.at || ''}`) }));
      wl = wl.filter(validWaist).map(e => Object.assign({}, e, { note: String(e.note || '').slice(0, 120) }));
      const rw = isObj(x) && Array.isArray(x.runWeeks) ? x.runWeeks.filter(validRunWeek) : [];
      const rl = isObj(x) && Array.isArray(x.runLog) ? x.runLog.filter(validRun) : [];
      const rc = isObj(x) && Array.isArray(x.races) ? x.races.filter(validRace) : [];
      const wg = isObj(x) && Array.isArray(x.weights) ? x.weights.filter(validWeight) : [];
      const vo = isObj(x) && Array.isArray(x.vo2) ? x.vo2.filter(validVo2) : [];
      const rs = isObj(x) && Array.isArray(x.results) ? x.results.filter(validResult) : [];
      if (isObj(x) && isObj(x.weekSkip)) { for (const [k, v] of Object.entries(x.weekSkip)) if (isDay(k) && Array.isArray(v)) weekSkip[k] = [...new Set((weekSkip[k] || []).concat(v.filter(y => typeof y === 'string')))]; store(KEYS.skip, weekSkip); }
      if (isObj(x) && isObj(x.badges)) { const g = load(KEYS.badges, {}), u = isObj(g) ? g : {}; for (const [k, v] of Object.entries(x.badges)) if (isDay(v) && (!isDay(u[k]) || v < u[k])) u[k] = v; store(KEYS.badges, u); }
      if (isObj(x) && isObj(x.longSet)) { for (const [k, v] of Object.entries(x.longSet)) if (isDay(k) && okNum(v, 1, 60) && !(k in longSet)) longSet[k] = v; store(KEYS.longset, longSet); }
      if (isObj(x) && isObj(x.daySwap)) { for (const [k, v] of Object.entries(x.daySwap)) if (isDay(k) && okSwap(v) && !(k in daySwap)) daySwap[k] = Object.assign({ from: v.from, to: v.to }, v.plan ? { plan: v.plan } : {}); store(KEYS.swap, daySwap); }
      if (isObj(x) && isObj(x.dayAdd)) { for (const [k, v] of Object.entries(x.dayAdd)) if (isDay(k) && okAdd(v) && !(k in dayAdd)) dayAdd[k] = Object.assign({ to: v.to }, v.plan ? { plan: v.plan } : {}); store(KEYS.dayadd, dayAdd); }
      // Lauf-Einstieg: der Stand mit mehr erledigten Einheiten gewinnt
      if (isObj(x) && isObj(x.starter)) { const a = normStarter(x.starter); if (a.log.length > getStarter().log.length) putStarter(a); }
      if (isObj(x) && Array.isArray(x.gymLog)) { const a = normGymLog(x.gymLog), have = new Set(getGymLog().map(e => e.d)); putGymLog(getGymLog().concat(a.filter(e => !have.has(e.d)))); }
      if (isObj(x) && Array.isArray(x.saunaLog)) { const a = normSaunaLog(x.saunaLog), have = new Set(getSaunaLog().map(e => e.d)); putSaunaLog(getSaunaLog().concat(a.filter(e => !have.has(e.d)))); }
      if (isObj(x) && Array.isArray(x.mobLog)) { const a = normMobLog(x.mobLog), have = new Set(getMobLog().map(e => e.d + '|' + e.t)); putMobLog(getMobLog().concat(a.filter(e => !have.has(e.d + '|' + e.t)))); }
      const settings = isObj(x) && isObj(x.settings) ? x.settings : null;
      if (!entries.length && !wl.length && !rw.length && !rl.length && !rc.length && !wg.length && !rs.length && !vo.length && !settings) throw Error(T('Keine gültigen Daten gefunden', 'No valid data found'));
      const ids = new Set(saved.map(e => String(e.id))); let added = 0, addedW = 0;
      for (const e of entries) if (!ids.has(e.id)) { saved.push(e); ids.add(e.id); added++; }
      const days = new Set(waist.map(e => e.date));
      for (const e of wl) if (!days.has(e.date)) { waist.push(e); days.add(e.date); addedW++; }
      // Laufwochen: vorhandene Wochen behalten, fehlende ergänzen
      const have = new Set(runWeeks.map(e => e.week)); let addedR = 0;
      for (const e of rw) if (!have.has(e.week)) { runWeeks.push(Object.assign(extraKeys(e, ['week', 'km', 'long']), { week: e.week, km: e.km ?? null, long: e.long ?? null })); have.add(e.week); addedR++; }
      runWeeks.sort((a, b) => a.week.localeCompare(b.week));
      const runIds = new Set(runLog.map(e => e.id)); let addedL = 0;
      for (const e of rl) if (!runIds.has(e.id)) { runLog.push(Object.assign(extraKeys(e, ['id', 'date', 'km', 'sec', 'hr', 'kind', 'reps', 'pain', 'painAm']), { id: e.id, date: e.date, km: e.km }, runExtra(e))); runIds.add(e.id); addedL++; }
      runLog.sort((a, b) => a.date.localeCompare(b.date));
      const raceIds = new Set(races.map(e => e.id)); let addedC = 0;
      for (const e of rc) if (!raceIds.has(e.id)) { races.push(Object.assign(extraKeys(e, ['id', 'name', 'date', 'dist', 'prio', 'goal', 'km', 'fmt', 'dns', 'level']), { id: e.id, name: e.name, date: e.date, dist: e.dist, prio: e.prio, goal: e.goal ?? null, km: e.km ?? null }, ...['fmt', 'dns', 'level'].filter(k => e[k] !== undefined).map(k => ({ [k]: e[k] })))); raceIds.add(e.id); addedC++; }
      const wdays = new Set(weights.map(e => e.date)); let addedG = 0;
      for (const e of wg) if (!wdays.has(e.date)) { weights.push(Object.assign(extraKeys(e, ['date', 'kg']), { date: e.date, kg: e.kg })); wdays.add(e.date); addedG++; }
      const vdays = new Set(vo2s.map(e => e.date)); let addedV = 0;
      for (const e of vo) if (!vdays.has(e.date)) { vo2s.push(Object.assign(extraKeys(e, ['date', 'v']), { date: e.date, v: e.v })); vdays.add(e.date); addedV++; }
      persistEntries(); persistWaist(); if (addedR) persistRunWeeks(); if (addedL) persistRunLog(); if (addedC) persistRaces(); if (addedG) persistWeight(); if (addedV) persistVo2();
      const resIds = new Set(results.map(e => e.id)); let addedS = 0;
      for (const e of rs) if (!resIds.has(e.id)) { const o = Object.assign(extraKeys(e, ['id', 'date', 'km', 'time', 'dist', 'name', 'race']), { id: e.id, date: e.date, km: e.km, time: e.time, dist: e.dist ?? null }); if (e.name) o.name = e.name; if (typeof e.race === 'string') o.race = e.race; results.push(o); resIds.add(e.id); addedS++; }
      if (addedS) persistResults();
      if (settings && confirm(T('Das Backup enthält auch Einstellungen (Geräte, Varianten, Gewichte). Übernehmen?', 'The backup also contains settings (equipment, variants, weights). Apply them?'))) {
        if (isObj(settings.gear)) { gear = { kb: settings.gear.kb !== false, db: settings.gear.db !== false, band: settings.gear.band !== false, bw: settings.gear.bw !== false }; ensureGear(); store(KEYS.gear, gear); }
        if (isObj(settings.choices)) { choices = settings.choices; store(KEYS.choice, choices); }
        if (isObj(settings.stages)) { stages = settings.stages; store(KEYS.stage, stages); }
        if (isObj(settings.profile)) { Object.assign(profileExtra, extraKeys(settings.profile, ['hr', 'kit', 'week', 'yearKm', 'modules'])); profile = normProfile(settings.profile); persistProfile(); }
        if (isObj(settings.audio)) { audioOpt = { voice: settings.audio.voice !== false, loud: settings.audio.loud === true }; store(KEYS.audio, audioOpt); applyAudioSession(); }
        if (!sessionActive()) runReps = emptyReps(plan);
      }
      renderAll(); renderWaist(); renderWeight(); renderProfile(); renderRun();
      const skippedAny = entries.length - added + wl.length - addedW + rw.length - addedR + rl.length - addedL + rc.length - addedC + wg.length - addedG + rs.length - addedS > 0;
      alert(T(`${added} Trainings-, ${addedW} Bauchumfang-, ${addedR} Laufwochen- und ${addedL} Lauf-Einträge${addedC ? ` sowie ${addedC} Rennen` : ''}${addedG ? `, ${addedG} Gewichtswerte` : ''}${addedV ? `, ${addedV} VO2max-Werte` : ''}${addedS ? `, ${addedS} Laufergebnisse` : ''} importiert.${skippedAny ? ' Bereits vorhandene Einträge wurden übersprungen.' : ''}`, `Imported ${added} workout, ${addedW} waist, ${addedR} run-week and ${addedL} run entries${addedC ? ` plus ${addedC} races` : ''}${addedG ? `, ${addedG} weight values` : ''}${addedV ? `, ${addedV} VO2max values` : ''}${addedS ? `, ${addedS} run results` : ''}.${skippedAny ? ' Existing entries were skipped.' : ''}`));
    } catch (e) { logError(e && e.message, 'Import', e && e.stack); alert(T('Import fehlgeschlagen: ', 'Import failed: ') + e.message); }
  };
  r.onerror = () => alert(T('Die Datei konnte nicht gelesen werden.', 'The file could not be read.'));
  r.readAsText(file);
}
function exportCsv() {
  const head = EN ? ['Date', 'Plan', 'Rounds', 'Extra exercises', 'Exercises or reps total', 'Comparable with current setup', 'Details', 'Effort (1-10)', 'Note'] : ['Datum', 'Plan', 'Runden', 'Weitere Übungen', 'Übungen bzw. Wdh. gesamt', 'Vergleichbar mit aktuellem Aufbau', 'Details', 'Anstrengung (1-10)', 'Notiz'];
  const rows = saved.slice().sort((a, b) => a.date.localeCompare(b.date)).map(e => {
    const cmp = comparable(e) ? T('ja', 'yes') : T('nein', 'no'), tail = [rpeOf(e) ?? '', typeof e.note === 'string' ? e.note : ''];
    if (e.mode === 'sets') {
      const det = e.v >= 3 ? e.sets.map((r, i) => `${(e.names || [])[i] || '?'}${e.stages && e.stages[i] ? ' (' + e.stages[i] + ')' : ''} ${cfgText((e.cfg || [])[i])}: ${r.map(v => v ?? '-').join('/')}`).join(' | ') : resultText(e);
      return [e.date, PLANS[e.plan].short, '', '', e.total, cmp, det, ...tail];
    }
    if (e.mode === 'tabata' || e.mode === 'emom') return [e.date, PLANS[e.plan].short, '', '', e.total, cmp, resultText(e) + ' | ' + (e.names || []).join(' | '), ...tail];
    const n = entryCount(e), det = e.v >= 3 ? (e.names || []).map((nm, i) => `${nm} ${cfgText((e.cfg || [])[i])}`).join(' | ') : '';
    return [e.date, PLANS[e.plan].short, Math.floor(e.total / n), e.total % n, e.total, cmp, det, ...tail];
  });
  // Freitext nie als Formel interpretieren lassen (Tabellenprogramme)
  const cell = c => { const s = String(c).replace(/;/g, ',').replace(/\r?\n/g, ' '); return typeof c === 'string' && /^[=+\-@]/.test(s) ? "'" + s : s; };
  download(T('trainingstagebuch.csv', 'workout-log.csv'), '﻿' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
function exportWaistCsv() {
  const days = [...new Set(weights.map(e => e.date).concat(waist.map(e => e.date)))].sort(), clean = t => String(t || '').replace(/;/g, ',').replace(/\r?\n/g, ' ');
  const rows = [EN ? ['Date', 'Weight (kg)', 'Waist (cm)', 'Note'] : ['Datum', 'Gewicht (kg)', 'Bauchumfang (cm)', 'Notiz'], ...days.map(d => { const w = weights.find(e => e.date === d), b = waist.find(e => e.date === d); return [d, w ? kgOne(w.kg) : '', b ? cmString(b.cm) : '', clean((b && b.note) || (w && w.note))]; })];
  download(T('koerpermasse.csv', 'body-measurements.csv'), '﻿' + rows.map(r => r.join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
function exportWaistReminder() {
  const now = new Date(), next = new Date(now); next.setHours(8, 0, 0, 0); next.setDate(next.getDate() + (8 - next.getDay()) % 7); if (next <= now) next.setDate(next.getDate() + 7);
  const stamp = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  const until = new Date(next); until.setMinutes(until.getMinutes() + 5);
  const utc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tagwerk//Koerpermasse//DE', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:jan-bauchumfang-montag-0800@kb-tracker.local', 'DTSTAMP:' + utc, 'DTSTART:' + stamp(next), 'DTEND:' + stamp(until), // ab 1.15 ohne TZID: Ortszeit des Geräts, auch auf Reisen
    'RRULE:FREQ=WEEKLY;BYDAY=MO', 'SUMMARY:' + T('Körpermaße messen', 'Measure body'), 'DESCRIPTION:' + T('Morgens vor dem Frühstück wiegen\\, Bauchumfang auf Nabelhöhe messen und in Tagwerk unter Profil eintragen.', 'Weigh yourself before breakfast\\, measure the waist at navel height and enter it in Tagwerk under Profile.'),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:' + T('Körpermaße messen', 'Measure body'), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  download('koerpermasse-erinnerung.ics', lines.map(icsFold).join('\r\n') + '\r\n', 'text/calendar;charset=utf-8');
}
// iCalendar: Zeilen nach 75 Bytes umbrechen, Text escapen
function icsFold(line) { const enc = new TextEncoder(); let out = '', cur = '', limit = 75; for (const ch of line) { if (enc.encode(cur + ch).length > limit) { out += cur + '\r\n '; cur = ''; limit = 74; } cur += ch; } return out + cur; }
const icsText = t => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDay = d => d.replace(/-/g, '');
// Saisonplan als Kalender: Woche ganztägig Mo–So, Longrun am Sonntag, Rennen am Renntag (A und B)
// Erinnerung für den Kalender-Export (je Gerät): aus oder Uhrzeit am Trainingstag; ganztägige Termine → Alarm relativ zu 0:00
let icsRemind = load(KEYS.icsremind, null);
icsRemind = { on: isObj(icsRemind) && icsRemind.on === true, time: isObj(icsRemind) && /^([01]\d|2[0-3]):[0-5]\d$/.test(icsRemind.time) ? icsRemind.time : '17:00' };
const icsAlarm = text => { if (!icsRemind.on) return []; const [h, m] = icsRemind.time.split(':').map(Number); return ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:PT${h}H${m}M`, 'DESCRIPTION:' + icsText(text), 'END:VALARM']; };
function planIcs(S = seasonPlan()) {
  const utc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'), ev = [], today = localDay();
  const add = (uid, from, to, summary, desc, alarm = false) => ev.push('BEGIN:VEVENT', `UID:${uid}@kb-tracker.local`, 'DTSTAMP:' + utc, 'DTSTART;VALUE=DATE:' + icsDay(from), 'DTEND;VALUE=DATE:' + icsDay(to),
    'SUMMARY:' + icsText(summary), 'DESCRIPTION:' + icsText(desc), 'TRANSP:TRANSPARENT', ...(alarm ? icsAlarm(summary) : []), 'END:VEVENT');
  for (const x of S.weeks) {
    const [pl, pt] = SEASON.phase[phaseKey(x)], kv = kmRound(x.km), lv = kmRound(x.long);
    const sched = weekSchedule(x);
    add(`kb-plan-${x.week}`, x.week, addDays(x.week, 7), T(`Laufplan: ${pl}${kv ? ` · ca. ${kv} km` : ''}`, `Running plan: ${pl}${kv ? ` · approx. ${kv} km` : ''}`),
      [`${pl} – ${pt}`, ...sched.map(it => `${WD[it.d]}: ${it.title}${it.skip ? T(' (entfällt)', ' (skipped)') : it.detail ? ' – ' + it.detail : ''}`), T(`Ziel: ${x.target.name} am ${dateGerman(x.target.date)}`, `Goal: ${x.target.name} on ${dateGerman(x.target.date)}`)].join('\n'));
    for (const it of sched) {
      const day = addDays(x.week, dayIdx(it.d));
      if (it.kind === 'race' || it.kind === 'brace' || it.skip || day < today) continue;
      add(`kb-${/^x[1-9]/.test(it.key) ? it.kind + '-' + it.key : it.kind}-${day}`, day, addDays(day, 1), (it.kind === 'quality' || it.kind === 'quality2') && !it.easy && !x.test ? T(`Qualität: ${it.detail}`, `Quality: ${it.detail}`) : it.title, it.detail, true);
    }
  }
  for (const r of races.filter(r => r.date >= today)) add(`kb-race-${r.id}`, r.date, addDays(r.date, 1), `🏁 ${r.name} (${raceLabel(r)})`,
    [isTop(r) ? T('Jahreshighlight (AA)', 'Season highlight (AA)') : T(`${prioText(r.prio)}-Rennen`, `${prioText(r.prio)} race`), r.fmt ? goalInfo(r) : r.goal ? T(`Zielzeit ${hms(r.goal)} = ${paceText(r.goal, raceKm(r))}`, `Goal time ${hms(r.goal)} = ${paceText(r.goal, raceKm(r))}`) : '', T('Warm-up: Tagwerk → Start → ▶ Warm-up', 'Warm-up: Tagwerk → Start → ▶ Warm-up')].filter(Boolean).join('\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tagwerk//Laufplan//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + T('Laufplan', 'Running plan'), ...ev, 'END:VCALENDAR'].map(icsFold).join('\r\n') + '\r\n';
}
function exportPlanIcs() {
  const S = seasonPlan(); if (!S.weeks.length) { toast(T('Zuerst ein A-Rennen eintragen.', 'Enter an A race first.')); return; }
  download(`laufplan-${localDay()}.ics`, planIcs(S), 'text/calendar;charset=utf-8'); toast(T('Kalenderdatei erstellt – in den Kalender „Laufplan“ importieren.', 'Calendar file created – import it into the “Running plan” calendar.'));
}

/* ---------- Hinweise: Backup & Home-Bildschirm ---------- */
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function renderBackupBanner() {
  const last = load(KEYS.backup, null), limit = new Date(); limit.setDate(limit.getDate() - 14);
  const due = saved.length + waist.length > 0 && (!last || last < localDay(limit));
  let html = '';
  // Wer den Sync nutzt, bekommt die Sync-Datei angeboten – mit dem gemerkten Ort, wohin sie gehört
  let sync = false; try { sync = !!(syncMeta.lastSave || syncMeta.place); } catch (e) { } // syncMeta gibt es erst nach dem Laden
  if (due) html += `<div class="banner"><span class="bicon">💾</span><span>${last ? T(`Letzte Sicherung am ${dateGerman(last)}.`, `Last backup on ${dateGerman(last)}.`) : T('Noch keine Sicherung.', 'No backup yet.')} ${sync ? (syncMeta.place ? T(`Sync-Datei speichern nach „${esc(syncMeta.place)}“.`, `Save the sync file to “${esc(syncMeta.place)}”.`) : T('Sync-Datei speichern.', 'Save the sync file.')) : T('Die Daten liegen nur auf diesem Gerät.', 'The data is only on this device.')}</span><button class="btn small primary" type="button" id="${sync ? 'syncnow' : 'backupnow'}">${sync ? T('Sync', 'Sync') : T('Sichern', 'Back up')}</button></div>`;
  // ab 1.15: Speicher fast voll (der Browser gibt einer Adresse etwa 5 Mio. Zeichen – geteilt mit anderen Seiten unter derselben Adresse)
  const used = storageChars(); if (used > 4e6) html += `<div class="banner" id="storagefull"><span class="bicon">⚠️</span><span>${T(`Der Speicher des Browsers ist fast voll (ca. ${Math.round(used / 5e4)} %). Bitte jetzt ein Backup exportieren – sonst kann Speichern fehlschlagen.`, `The browser storage is almost full (approx. ${Math.round(used / 5e4)} %). Please export a backup now – otherwise saving may fail.`)}</span></div>`;
  $('banners').innerHTML = html;
}
function storageChars() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; } } catch (e) { } return n; }
// Im Handy-Browser (nicht als App geöffnet) dauerhaft ganz oben in jedem Bereich: Hinweis zum Installieren mit Link zur Anleitung.
// Nicht wegklickbar – im Browser drohen getrennte bzw. gelöschte Daten. Während eines laufenden Trainings ausgeblendet.
function renderInstallBar() {
  const os = document.documentElement.dataset.os, el = $('installbar');
  if ((os !== 'ios' && os !== 'android') || standalone()) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="banner installbanner" role="note"><span class="bicon">📲</span><span class="itxt"><b>${T('Als App installieren', 'Install as an app')}</b> <small>${os === 'ios'
    ? T('„Teilen“ → „Zum Home-Bildschirm“', '“Share” → “Add to Home Screen”')
    : T('Chrome-Menü ⋮ → „App installieren“', 'Chrome menu ⋮ → “Install app”')} · <button type="button" class="linkbtn" id="installguide">${T('Anleitung', 'Guide')}</button></small></span></div>`;
}
// Verweis auf einen Abschnitt unter Mehr: hinwechseln, aufklappen (auf Wunsch auch einen Eintrag darin), hinscrollen
function openMehr(sect, entry = sect) {
  showArea('mehr');
  const s = $(sect), d = $(entry);
  sectState.mehr = sect; store(KEYS.sections, sectState);
  s.open = true; d.open = true;
  requestAnimationFrame(() => d.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}
async function renderStorageInfo() {
  let txt = standalone() ? T('Läuft als Home-Bildschirm-App.', 'Running as a home screen app.') : T('Läuft im Browser.', 'Running in the browser.');
  try { if (navigator.storage && navigator.storage.persisted) txt += (await navigator.storage.persisted()) ? T(' Speicher ist als dauerhaft markiert.', ' Storage is marked as persistent.') : T(' Speicher ist nicht als dauerhaft markiert – regelmäßig Backups exportieren.', ' Storage is not marked as persistent – export backups regularly.'); } catch (e) { }
  $('storageinfo').textContent = txt;
}

/* ---------- Anleitung ---------- */
const guide = $('guide'); let guideOrigin = null;
/* Anleitung während des Trainings: folgt der aktuellen Übung (auch wenn die Zeit weiterschaltet – Aufwärmen, Cooldown,
   Halteübungen, Intervalle) und hat unten „Erledigt – weiter“ bzw. „Nächste Übung“, ohne die Anleitung erst zu schließen. */
let guideFollow = false, guideKey = '', guideIdx = null;
function guideTarget() {
  if (!sessionActive() || sessionSaved || isFinished()) return null;
  if (phase === 1 && isInterval()) { const sg = currentSeg(); return { kind: 'ex', i: segShown(sg), auto: true }; }
  if (phase === 1) return isSets() ? null : { kind: 'ex', i: Number($('current').dataset.index || 0) };
  const s = currentStep(); return s ? { kind: 'step', s } : null;
}
const guideKeyOf = t => !t ? '' : t.kind === 'ex' ? `ex${t.i}:${(exList()[t.i] || {}).name}` : `st${phase}:${t.s.group}:${t.s.base}`;
function guideFootHtml(t) {
  if (!t) return '';
  if (t.kind === 'ex' && t.auto) return `<p class="guideauto">${T('Läuft automatisch weiter – die Anleitung zeigt immer die aktuelle Übung.', 'Moves on automatically – the guide always shows the current exercise.')}</p>`;
  if (t.kind === 'ex' && timed) return `<p class="guideauto">${T('● Zeitübung läuft – geht automatisch zur nächsten Übung.', '● Timed exercise running – moves to the next exercise automatically.')}</p>`;
  if (t.kind === 'ex') return `<button type="button" class="btn primary" data-gact="done"${running ? '' : ' disabled'}>${T('✓ Erledigt – nächste Übung', '✓ Done – next exercise')}</button>${running ? '' : `<p class="guideauto">${T('Erst das Training starten (▶).', 'Start the workout first (▶).')}</p>`}`;
  return `<button type="button" class="btn" data-gact="step">${T('Nächste Übung →', 'Next exercise →')}</button>`;
}
function guideSync() {
  if (!guideFollow || !guide.open) return;
  const t = guideTarget(); if (!t) { $('guide-foot').innerHTML = ''; return; }
  const k = guideKeyOf(t);
  if (k !== guideKey) { if (t.kind === 'ex') openExerciseGuide(t.i, guideOrigin); else openGuide(t.s.base, 'bw', { origin: guideOrigin }); return; }
  const f = guideFootHtml(t); if ($('guide-foot').dataset.html !== f) { $('guide-foot').innerHTML = f; $('guide-foot').dataset.html = f; }
}
// Aufwärmen/Cooldown: zum Ende des aktuellen Schritts springen (Schritt-Anleitung hat keinen Übungs-Index)
function skipStep() { const s = currentStep(); if (!s) return; const left = Math.max(0, s.end - secNow()); if (running) startedAt -= left * 1000; else elapsed += left; tick(); }
function openGuide(name, g, opts = {}) {
  const info = GUIDES[name]; if (!info) return;
  guideOrigin = opts.origin || guideOrigin || null;
  $('guide-title').textContent = tr(name);
  let extra = '';
  const sl = opts.slot;
  if (opts.lvls) extra += `<h3>${T('Leichter oder schwerer', 'Easier or harder')}</h3><ol class="stagelist">${[['leicht', tr(opts.lvls[0])], ['mittel', T('Ausführung wie oben beschrieben', 'As described above')], ['schwer', tr(opts.lvls[1])]].map(([v, t]) => `<li class="${v === opts.lvl ? 'cur' : ''}"><b>${esc(LVL_LABEL[v])}${v === opts.lvl ? T(' (gewählt)', ' (selected)') : ''}</b> – ${esc(t)}</li>`).join('')}</ol><p>${T('Die Stufe stellst du unter <b>Übungen &amp; Varianten</b> ein. Schaffst du die Wiederholungen sauber und locker, eine Stufe hoch; klappt die Übung nicht sauber, eine runter.', 'Set the level under <b>Exercises &amp; variants</b>. If the reps feel clean and easy, go up a level; if the exercise does not work cleanly, go down one.')}</p>`;
  if (sl && sl.stages) extra += `<h3>${T('Stufen &amp; Progression', 'Stages &amp; progression')}</h3><ol class="stagelist">` + sl.stages.map(s => `<li class="${s === opts.stage ? 'cur' : ''}"><b>${esc(tr(s))}${s === opts.stage ? T(' (gewählt)', ' (selected)') : ''}</b> – ${esc(STAGE_INFO[s] || '')}</li>`).join('') + `</ol><p>${T('Erst eine Stufe weiter, wenn alle Sätze mit 15 sauberen Wiederholungen klappen. Auf der neuen Stufe wieder bei etwa 8 Wiederholungen beginnen.', 'Only move up a stage when all sets work with 15 clean reps. On the new stage start again at about 8 reps.')}</p>`;
  if (sl && sl.stages && sl.stages.some(s => /Tempo/.test(s))) extra += `<h3>${T('Was heißt Tempo 3-1-1?', 'What does tempo 3-1-1 mean?')}</h3><p class="guidecue">${esc(tr(TEMPO_TEXT))}</p>`;
  if (sl && sl.emom) extra += `<h3>${T('Was heißt EMOM?', 'What does EMOM mean?')}</h3><p>${esc(tr(EMOM_TEXT))}</p>`;
  if (g === 'band') extra += `<h3>${T('Bänder', 'Bands')}</h3><p>${esc(tr(BAND_TEXT))}</p>`;
  if (opts.emomPlan) extra += `<h3>${T('So läuft EMOM', 'How EMOM works')}</h3><p>${esc(tr(EMOM_PLAN_TEXT))}</p>`;
  if (opts.tabata) extra += `<h3>${T('So läuft Tabata', 'How Tabata works')}</h3><p>${esc(tr(TABATA_TEXT))}</p><p class="guidecue">${T('In 20 Sekunden zählt Qualität: lieber eine Wiederholung weniger als eine unsaubere.', 'In 20 seconds quality counts: better one rep less than a sloppy one.')}</p>`;
  $('guide-body').innerHTML = (opts.gearText ? `<span class="guidegear">${esc(opts.gearText)}${opts.reps ? ' · ' + esc(tr(opts.reps)) : ''}</span>` : '') + renderFigure(name, g || 'kb') +
    `<p class="guidecaption">${T('Schematische Skizze. Maßgeblich sind die Hinweise unten.', 'Schematic sketch. The notes below are what counts.')}</p><h3>${T('So geht’s', 'How to')}</h3><ol>` + info.steps.map(t => `<li>${esc(t)}</li>`).join('') +
    `</ol><h3>${T('Das trainierst du', 'What it trains')}</h3><p>${esc(info.effect)}</p><h3>${T('Darauf achten', 'Watch out for')}</h3><p class="guidecue">${esc(info.cue)}</p>${extra}<p class="guidecaption">${T('Ruhig weiteratmen. Kontrolliert und im angenehmen Umfang ausführen; bei Schmerzen abbrechen.', 'Keep breathing calmly. Move under control and within a comfortable range; stop if it hurts.')}</p>`;
  const t = guideFollow ? guideTarget() : null; guideKey = guideKeyOf(t);
  const f = guideFootHtml(t); $('guide-foot').innerHTML = f; $('guide-foot').dataset.html = f;
  if (!guide.open) { guide.showModal(); $('guide-title').focus(); }
  guide.scrollTop = 0; $('guide-body').scrollTop = 0;
}
function openExerciseGuide(i, origin) {
  const x = exList()[i]; if (!x) return; guideIdx = i;
  const st = stageOf(plan, x.slot), name = x.slot.stages && /^Bulgarian/.test(st || '') ? 'Bulgarian Split Squat' : x.name;
  openGuide(name, x.g, { origin, slot: x.slot, stage: st, lvls: x.lvls, lvl: x.lvl, gearText: x.gearText, reps: isTabata() ? tabataCfg().rounds + T(' × 20 Sek.', ' × 20 sec') : x.reps, tabata: isTabata(), emomPlan: isEmomPlan() });
}

// Plan ohne passende Geräte (z. B. Kettlebell entfernt): zurück zum Ganzkörper-Plan, sofern gerade nichts läuft
function ensurePlanOwned() { if (!planOwned(plan) && !sessionActive()) { plan = 'wed'; store(KEYS.plan, plan); resetState(); } }
function renderAll() {
  ensurePlanOwned(); applyModules(); renderTabs(); renderGear(); renderHeader(); renderPhase(); renderList(); renderSettings(); renderHistory(); renderManual(); renderBackupBanner(); renderInstallBar(); renderWeek(); if (area === 'start') renderStart();
}

/* ---------- Bereiche: Kraft, Laufen, Mobility, Mehr ---------- */
const AREAS = ['start', 'kraft', 'laufen', 'mobility', 'profil', 'mehr'];
let area = AREAS.includes(load(KEYS.area, 'kraft')) ? load(KEYS.area, 'kraft') : 'kraft';
// Warm-up: Renntag (5 km bis Marathon) und Training (Intervall, Speed, Longrun) in einem Reiter; frühere Auswahl „Wettkampf“/„Training“ wird übernommen
const WARMUPS = RUN_GUIDE.race.concat(RUN_GUIDE.training);
let runView = load(KEYS.run, null); if (!isObj(runView)) runView = {};
/* Laufen hat seit 1.4 eine Reiterzeile: Woche · Rennen (mit Bestzeiten) · Läufe · Wissen (Warm-up, Lauf-ABC, Tempo & Tipps).
   Frühere Auswahl wird übernommen: Plan → Übersicht/Rennen/Bestzeiten/Wissen, Warm-up (auch „Wettkampf“/„Training“), Lauf-ABC, Umfang. */
const RUN_TABS = ['woche', 'rennen', 'laeufe', 'wissen'], RUN_WISSEN = ['warmup', 'abc', 'tipps'];
{ const t = runView.tab, p = runView.plan, old = t === 'training' ? runView.training : t === 'race' ? runView.race : null;
  let tab = t, wissen = runView.wissen;
  if (t === 'plan') { tab = p === 'rennen' || p === 'bestzeiten' ? 'rennen' : p === 'wissen' ? 'wissen' : 'woche'; if (p === 'wissen') wissen = 'tipps'; }
  else if (['race', 'training', 'warmup', 'abc'].includes(t)) { tab = 'wissen'; wissen = t === 'abc' ? 'abc' : 'warmup'; }
  else if (t === 'umfang') tab = 'laeufe';
  runView = { tab: RUN_TABS.includes(tab) ? tab : 'woche', wissen: RUN_WISSEN.includes(wissen) ? wissen : 'warmup', warmup: WARMUPS.some(w => w.id === (old || runView.warmup)) ? (old || runView.warmup) : '5k' }; }
function showArea(a, scroll = true) {
  area = a; store(KEYS.area, a);
  for (const x of AREAS) $('area-' + x).classList.toggle('hide', x !== a);
  // Mehr hat keinen eigenen Reiter (Zeile am Ende der Startseite) – dort ist „Start“ markiert
  for (const b of $('tabbar').children) b.setAttribute('aria-selected', String(b.dataset.area === (a === 'mehr' ? 'start' : a)));
  document.body.classList.toggle('onstart', a === 'start');
  if (a === 'start') renderStart();
  if (a === 'laufen') renderRun(); // aktuell zeigen, was auf der Startseite eingetragen wurde (Umfang, angepasste Tempos)
  const bar = a === 'kraft';
  $('actionbar').classList.toggle('hide', !bar);
  document.body.style.setProperty('--actbar', bar ? '66px' : '0px');
  renderLivePill();
  if (scroll) window.scrollTo({ top: 0 });
  if (a === 'kraft') fitTabs();
}
function renderLivePill() {
  const pill = $('livepill'), show = area !== 'kraft' && sessionActive();
  pill.classList.toggle('hide', !show);
  document.body.style.setProperty('--actbar', area === 'kraft' ? '66px' : show ? '52px' : '0px');
  if (show) pill.textContent = (running ? '● ' : 'Ⅱ ') + PLANS[plan].tab + ' · ' + (isFinished() ? T('speichern', 'save') : openMain() ? (rest ? T('Pause ', 'Rest ') + clock(restLeft()) : T('Kraftteil', 'Strength part')) : clock(durationSecs() - secNow()));
}
const stepRow = (dur, name, detail) => {
  const has = !!GUIDES[name];
  return `<${has ? 'button type="button"' : 'div'} class="row" ${has ? `data-guide-name="${esc(name)}"` : ''}><span class="dur">${esc(tr(dur))}</span><span class="txt"><b>${esc(tr(name))}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</span>${has ? '<span class="chev"></span>' : ''}</${has ? 'button' : 'div'}>`;
};
function renderRun() {
  const tabs = [['woche', T('Woche', 'Week')], ['rennen', T('Rennen', 'Races')], ['laeufe', T('Läufe', 'Runs')], ['wissen', T('Wissen', 'Knowledge')]];
  $('runtabs').innerHTML = tabs.map(([k, l]) => `<button role="tab" type="button" data-runtab="${k}" aria-selected="${runView.tab === k}">${l}</button>`).join('');
  const sub = $('runsub');
  sub.classList.toggle('hide', runView.tab !== 'wissen');
  if (runView.tab === 'woche') { renderPlan(); return; }
  if (runView.tab === 'rennen') { $('runcontent').innerHTML = renderRaces() + `<div class="group sectgroup">${sectHtml('rennen', 'sect-bests', '⏱', '#ff9f0a', T('Bestzeiten', 'Best times'), bestsSummary(), renderBests())}</div>`; if (raceEdit) syncRaceForm(false); return; }
  if (runView.tab === 'laeufe') { $('runcontent').innerHTML = renderUmfang(); renderWeekRows(); renderLoad(); return; }
  sub.innerHTML = [['warmup', 'Warm-up'], ['abc', T('Lauf-ABC', 'Drills')], ['tipps', T('Tempo & Tipps', 'Pace & tips')]].map(([k, l]) => `<button role="tab" type="button" data-runsub="${k}" aria-selected="${runView.wissen === k}">${l}</button>`).join('');
  if (runView.wissen === 'tipps') { $('runcontent').innerHTML = renderPlanGuide(); renderPace(); return; }
  if (runView.wissen === 'abc') {
    $('runcontent').innerHTML = `<div class="intro">${esc(RUN_GUIDE.abc.intro)}</div><div class="header">${T('Übungen', 'Exercises')}<button type="button" class="hdrbtn" data-routine="abc">${T('▶ Geführt', '▶ Guided')}</button></div><div class="group">${RUN_GUIDE.abc.drills.map(d => stepRow(...d)).join('')}</div><p class="footer">${T('Bei Beschwerden in Fuß oder Wade Sprungübungen (Hopserlauf, Seitgalopp) auslassen.', 'With foot or calf complaints skip the jumping drills (bounding skips, side gallop).')}</p>`;
    return;
  }
  const cur = runCurrent(), o = r => `<option value="${r.id}"${r.id === cur.id ? ' selected' : ''}>${esc(r.label)}</option>`;
  $('runcontent').innerHTML = `<div class="field wide warmpick"><label for="warmpick">${T('Warm-up für', 'Warm-up for')}</label><select id="warmpick"><optgroup label="Training">${RUN_GUIDE.training.map(o).join('')}</optgroup><optgroup label="${T('Renntag', 'Race day')}">${RUN_GUIDE.race.map(o).join('')}</optgroup></select></div>
    <div class="header">Warm-up<button type="button" class="hdrbtn" data-routine="warmup">${T('▶ Geführt', '▶ Guided')}</button></div><div class="group">${cur.warmup.map(x => stepRow(...x)).join('')}</div>
    <div class="header">Cooldown<button type="button" class="hdrbtn" data-routine="cooldown">${T('▶ Geführt', '▶ Guided')}</button></div><div class="group">${cur.cooldown.map(x => stepRow(...x)).join('')}</div>
    <p class="footer">${T('Zeiten sind Richtwerte. „Geführt“ startet einen Ablauf mit Countdown und Ansage; Strecken und Wiederholungen hakst du selbst ab. Am Wettkampftag nichts Neues ausprobieren – den Ablauf vorher im Training testen.', 'Times are guidelines. “Guided” starts a sequence with countdown and voice; you tick off distances and reps yourself. Try nothing new on race day – test the sequence in training first.')}</p>`;
}
// Reiter wie bei Laufen: oben Läufer / Alltag / Übungen, darunter das Programm bzw. der Körperbereich
const mobOptions = tab => tab === 'uebungen' ? MOBILITY.regions.map(([id, label]) => ({ id, label })) : tab === 'recovery' ? [{ id: 'sauna', label: 'Sauna' }] : MOBILITY.routines.filter(r => r.tab === tab);
let mobView = load(KEYS.mob, null); if (!isObj(mobView)) mobView = {};
mobView.tab = MOBILITY.tabs.some(t => t[0] === mobView.tab) ? mobView.tab : MOBILITY.tabs[0][0];
for (const [t] of MOBILITY.tabs) if (!mobOptions(t).some(o => o.id === mobView[t])) mobView[t] = mobOptions(t)[0].id;
function renderMobility() {
  const tab = mobView.tab, opts = mobOptions(tab), cur = opts.find(o => o.id === mobView[tab]) || opts[0];
  $('mobtabs').innerHTML = MOBILITY.tabs.map(([k, l]) => `<button role="tab" type="button" data-mobtab="${k}" aria-selected="${tab === k}">${l}</button>`).join('');
  $('mobsub').innerHTML = opts.map(o => `<button role="tab" type="button" data-mobsub="${o.id}" aria-selected="${o.id === cur.id}">${esc(o.label)}</button>`).join('');
  $('mobsub').classList.toggle('hide', opts.length < 2);
  let h;
  if (tab === 'recovery') h = renderSauna();
  else if (tab === 'uebungen') {
    h = MOBILITY.groups.filter(g => g.region === cur.id).map((g, i) => `<div class="header"${i ? '' : ' style="margin-top:6px"'}>${esc(g.title)}</div><div class="group">${g.items.map(s => stepRow(s[0], s[1], '')).join('')}</div>`).join('');
    h += `<p class="footer">${T('Dehnen und mobilisieren im angenehmen Bereich – ziehen ja, Schmerz nein. Ruhig weiteratmen.', 'Stretch and mobilise within a comfortable range – pulling yes, pain no. Keep breathing calmly.')}</p>`;
  } else {
    const i = MOBILITY.routines.indexOf(cur);
    h = `<div class="intro">${esc(cur.intro)}</div><div class="group" style="margin-top:12px"><div class="row"><span class="txt"><b style="font-weight:600">${esc(cur.title)}</b><small>${esc(tr(cur.time))} · ${T('Countdown, Seitenwechsel und Ansage', 'countdown, side changes and voice')}</small></span><button type="button" class="btn small primary" data-mob="${i}">${T('▶ Starten', '▶ Start')}</button></div>${cur.steps.map(s => stepRow(s[0], s[1], '')).join('')}</div>`;
    h += `<p class="footer">${T('Zeiten laufen automatisch weiter, Wiederholungen hakst du mit „Erledigt“ ab. Ziehen ja, Schmerz nein – ruhig weiteratmen.', 'Timed steps continue automatically, you tick off reps with “Done”. Pulling yes, pain no – keep breathing calmly.')}</p>`;
  }
  $('mobcontent').innerHTML = h;
}

/* Mobility → Recovery → Sauna: heute (Hinweis passend zum Training), eintragen auch nachträglich, Verlauf, Anleitung */
function renderSauna() {
  const today = localDay(), L = getSaunaLog(), s = L.find(e => e.d === today), plan = WEEK_ORDER.filter(d => profile.week.sauna.includes(d));
  const n28 = L.filter(e => e.d > addDays(today, -28) && e.d <= today), withG = n28.filter(e => e.g), avgG = withG.length ? withG.reduce((a, e) => a + e.g, 0) / withG.length : null;
  const tips = [[T('Ablauf', 'How'), T('2–3 Gänge à 8–12 Min. Raus, sobald es unangenehm wird – die Zeit ist kein Ziel. Am Anfang unten sitzen, da ist es kühler.', '2–3 rounds of 8–12 min. Get out as soon as it gets uncomfortable – the time is not a target. Sit low at first, it is cooler there.')],
    [T('Abkühlen und ruhen', 'Cool down and rest'), T('Erst ein paar Minuten an die frische Luft, dann kühl abduschen – von den Füßen Richtung Herz. Danach mindestens so lange ruhen, wie der Gang gedauert hat.', 'First a few minutes in fresh air, then a cool shower – from the feet towards the heart. Then rest at least as long as the round lasted.')],
    [T('Trinken', 'Drink'), T('Wasser oder Schorle in den Pausen, kein Alkohol. Nach dem Training schon vorher trinken.', 'Water or juice spritzer in the breaks, no alcohol. After training drink before you go in.')],
    [T('Nach dem Training', 'After training'), T('Erst trinken und etwas essen, bis der Puls ruhig ist. Nicht vor einem Lauf – Hitze macht müde und kostet Flüssigkeit. Nach harten Einheiten lieber 2 Gänge.', 'Drink and eat something first, until your heart rate has settled. Not before a run – heat makes you tired and costs fluid. After hard sessions rather 2 rounds.')],
    [T('Für Läufer', 'For runners'), T('Regelmäßig nach dem Laufen gewöhnt die Sauna den Körper an Hitze (mehr Blutplasma) – das hilft vor einem warmen Rennen. Belegt ist das in kleinen Studien; das Training ersetzt sie nicht.', 'Regular sauna after running gets the body used to heat (more blood plasma) – that helps before a warm race. Small studies show this; it does not replace training.')],
    [T('Lieber nicht', 'Better not'), T('Am Tag vor einem Rennen, am Tag eines Halbmarathons oder Marathons, bei Erkältung oder Fieber und nach Alkohol. Bei Herz-Kreislauf-Problemen oder Blutdruck-Medikamenten vorher ärztlich abklären.', 'The day before a race, on the day of a half marathon or marathon, with a cold or fever and after alcohol. With heart or circulation problems or blood pressure medication, check with a doctor first.')]];
  return `<div class="intro">${T('Sauna nach dem Training hilft beim Abschalten – und regelmäßig nach dem Laufen gewöhnt sie den Körper an Hitze.', 'A sauna after training helps you switch off – and regularly after running it gets the body used to heat.')}</div>
    <div class="group" style="margin-top:12px" id="saunatoday"><div class="row"><span class="txt"><b style="font-weight:600">${s ? T('Heute in der Sauna ✓', 'Sauna today ✓') : T('Heute', 'Today')}</b><small>${esc(s ? gaengeText(s.g) || T('ohne Anzahl Gänge', 'without number of rounds') : saunaHint(today).text)}</small></span></div>
    <div class="saunaadd"><input type="date" id="saunadate" value="${today}" max="${today}" aria-label="${T('Datum', 'Date')}"><select id="saunag" aria-label="${T('Gänge', 'Rounds')}"><option value="">${T('Gänge', 'Rounds')}</option>${[1, 2, 3, 4, 5].map(g => `<option value="${g}"${s && s.g === g ? ' selected' : ''}>${g}</option>`).join('')}</select><button type="button" class="btn small primary" id="saunasave">${T('Eintragen', 'Add')}</button></div>
    <p class="tiny">${plan.length ? T(`Sauna-Tage: ${plan.map(d => WD[d]).join(', ')} – stehen in „Heute dran“. Ändern unter Profil → Trainingswoche.`, `Sauna days: ${plan.map(d => WD[d]).join(', ')} – shown in “On today”. Change under Profile → Training week.`) : T('Feste Sauna-Tage legst du unter Profil → Trainingswoche fest – dann steht die Sauna in „Heute dran“, mit Hinweis passend zum Training.', 'Set fixed sauna days under Profile → Training week – then the sauna appears in “On today”, with a tip that fits your training.')}</p></div>
    <div class="header">${T('Verlauf', 'History')}</div><div class="group" id="saunalist">${L.length ? `<div class="row"><span class="txt"><b>${T(`${n28.length} × in 4 Wochen`, `${n28.length} × in 4 weeks`)}</b><small>${avgG ? T(`Ø ${NUM1.format(avgG)} Gänge · `, `avg ${NUM1.format(avgG)} rounds · `) : ''}${T('zuletzt', 'last')} ${daysAgo(L.at(-1).d)}</small></span></div>${L.slice(-6).reverse().map(e => `<div class="row"><span class="txt">${esc(dayLabel(e.d))}${e.g ? ` · ${esc(gaengeText(e.g))}` : ''}</span><button type="button" class="linkbtn" data-saunadel="${e.d}" aria-label="${T(`Sauna vom ${dateGerman(e.d)} löschen`, `Delete sauna of ${dateGerman(e.d)}`)}">✕</button></div>`).join('')}` : `<div class="row"><span class="txt"><small>${T('Noch keine Sauna eingetragen.', 'No sauna logged yet.')}</small></span></div>`}</div>
    <div class="header">${T('So geht’s', 'How it works')}</div><div class="group">${tips.map(([b, t]) => `<div class="row"><span class="txt"><b style="font-weight:600">${esc(b)}</b><small>${esc(t)}</small></span></div>`).join('')}</div>
    <p class="footer">${T('Richtwerte für Gesunde. Wer sich unwohl fühlt, geht raus.', 'Guidelines for healthy people. If you feel unwell, get out.')}</p>`;
}
$('mobcontent').addEventListener('click', e => {
  if (e.target.closest('#saunasave')) {
    const d = $('saunadate').value, old = isDay(d) ? saunaOn(d) : null, g = Number($('saunag').value) || (old && old.g) || null; // ohne Auswahl bleiben eingetragene Gänge
    if (!isDay(d) || d > localDay()) { toast(T('Bitte ein Datum bis heute wählen.', 'Please choose a date up to today.')); return; }
    putSaunaLog(getSaunaLog().filter(x => x.d !== d).concat(Object.assign({ d }, g ? { g } : {}))); renderMobility(); if (area === 'start') renderStart();
    toast(T(`✓ Sauna am ${dateGerman(d)} eingetragen.`, `✓ Sauna on ${dateGerman(d)} logged.`)); return;
  }
  const sd = e.target.closest('[data-saunadel]'); if (sd) { const old = saunaOn(sd.dataset.saunadel); if (!old) return; putSaunaLog(getSaunaLog().filter(x => x.d !== old.d)); renderMobility();
    toastUndo(T('Sauna gelöscht.', 'Sauna deleted.'), () => { putSaunaLog(getSaunaLog().concat(old)); renderMobility(); }); }
});

/* ---------- Routine-Timer für Laufen und Mobility (ohne Tracking) ---------- */
const routineDlg = $('routine'); let rt = null;
// Zeitangaben laufen automatisch (bei Bereichen die kürzere Zeit), Strecken und Wiederholungen werden abgehakt
function routineStep([label, name, detail = '']) {
  const L = String(label || ''), perSide = /je Seite/.test(L), guide = !!GUIDES[name]; let secs = null, m;
  if ((m = L.match(/^(\d+):(\d{2})\s*Min\./))) secs = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = L.match(/^(\d+)(?:\s*[–-]\s*\d+)?\s*Min\./))) secs = Number(m[1]) * 60;
  else if ((m = L.match(/^(\d+)(?:\s*[–-]\s*\d+)?\s*Sek\./))) secs = Number(m[1]);
  if (secs && !guide && secs > 300) secs = null; // z. B. Essen oder Beine hochlegen: nur abhaken
  const sides = perSide || (secs && SIDED.has(name) && secs >= 40) ? 2 : 1;
  return { label: L, name, detail, guide, sides, secs: secs && !perSide && sides === 2 ? Math.round(secs / 2) : secs };
}
const rtStep = () => rt.steps[rt.i];
const rtElapsed = () => rt.acc + (rt.running ? (Date.now() - rt.since) / 1000 : 0);
const rtPart = () => { const s = rtStep(); return Math.min(s.sides - 1, Math.floor(rtElapsed() / s.secs)); };
const rtRemaining = () => { const s = rtStep(), p = rtPart(); return (p === s.sides - 1 ? s.secs * s.sides + rt.extra : (p + 1) * s.secs) - rtElapsed(); };
const durWords = n => { const m = Math.floor(n / 60), s = n % 60; return (m ? (EN ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : `${m} ${m === 1 ? 'Minute' : 'Minuten'}`) : '') + (m && s ? ' ' : '') + (s ? T(`${s} Sekunden`, `${s} seconds`) : ''); };
const rtSpeech = s => tr(s.name) + (s.secs ? ', ' + durWords(s.secs) + (s.sides === 2 ? T(' je Seite, links beginnen', ' per side, start left') : '') : s.label ? ', ' + tr(s.label) : '');
function startRoutine(title, items, onDone = null) {
  if (rt || !items.length) return;
  if (running) { if (!confirm(T('Das Kraft-Training läuft gerade. Pausieren und die Routine starten?', 'The strength workout is running. Pause it and start the routine?'))) return; play(); }
  audioReady();
  rt = { title, steps: items.map(routineStep), i: 0, acc: 0, since: Date.now(), running: true, extra: 0, lastSec: null, lastPart: 0, done: false, onDone };
  keepAwake(true); cue('phase'); say(title + '. ' + rtSpeech(rt.steps[0]), 650);
  routineDlg.showModal(); renderRoutine(); $('rt-title').focus();
}
function rtGo(i) {
  if (!rt) return;
  if (i >= rt.steps.length) { rt.done = true; rt.running = false; cue('finish'); say(T('Geschafft. Gut gemacht!', 'Done. Well done!'), 900); keepAwake(false); renderRoutine(); const f = rt.onDone; rt.onDone = null; if (f) f(); return; }
  Object.assign(rt, { i: Math.max(0, i), acc: 0, since: Date.now(), running: true, extra: 0, lastSec: null, lastPart: 0, done: false });
  keepAwake(true); say(rtSpeech(rtStep())); renderRoutine();
}
function routineTick() {
  if (!rt || rt.done || !rt.running || !rtStep().secs) return;
  const s = rtStep();
  if (rtElapsed() >= s.secs * s.sides + rt.extra) { cue('step'); rtGo(rt.i + 1); return; }
  const p = rtPart();
  if (p !== rt.lastPart) { rt.lastPart = p; cue('step'); say(T('Seitenwechsel', 'Switch sides')); renderRoutine(); }
  const sec = Math.ceil(rtRemaining());
  if (sec !== rt.lastSec) { rt.lastSec = sec; if (sec >= 1 && sec <= 3) cue('count'); }
  renderRoutineClock();
}
function renderRoutineClock() {
  if (!rt || rt.done) return;
  const s = rtStep(); if (!s.secs) return;
  $('rt-clock').textContent = clock(rtRemaining());
  $('rt-side').textContent = s.sides === 2 ? (rtPart() === 0 ? T('Linke Seite', 'Left side') : T('Rechte Seite', 'Right side')) : '';
}
function renderRoutine() {
  if (!rt) return;
  const n = rt.steps.length, s = rtStep(), nx = rt.steps[rt.i + 1], timedStep = !rt.done && !!s.secs;
  $('rt-title').textContent = rt.title;
  $('rt-count').textContent = rt.done ? T(`${n} von ${n} geschafft`, `${n} of ${n} done`) : T(`Schritt ${rt.i + 1} von ${n}`, `Step ${rt.i + 1} of ${n}`);
  $('rt-bar').style.width = (rt.done ? 100 : rt.i / n * 100) + '%';
  $('rt-name').textContent = rt.done ? T('Geschafft!', 'Done!') : tr(s.name);
  $('rt-detail').textContent = rt.done ? T('Routine beendet. Gut gemacht.', 'Routine finished. Well done.') : [tr(s.label), s.detail].filter(Boolean).join(' · ') || ' ';
  $('rt-clock').classList.toggle('hide', !timedStep);
  $('rt-side').classList.toggle('hide', !timedStep || s.sides !== 2);
  $('rt-manual').classList.toggle('hide', rt.done || timedStep);
  $('rt-manual').textContent = T('Im eigenen Tempo – danach „Erledigt“ tippen.', 'At your own pace – then tap “Done”.');
  const main = $('rt-main');
  main.textContent = rt.done ? T('Schließen', 'Close') : !timedStep ? T('✓ Erledigt', '✓ Done') : rt.running ? T('Ⅱ Pause', 'Ⅱ Pause') : T('▶ Weiter', '▶ Resume');
  $('rt-prev').disabled = rt.done || rt.i === 0;
  $('rt-next').disabled = rt.done;
  $('rt-plus').classList.toggle('hide', !timedStep || s.secs * s.sides < 180);
  $('rt-guide').classList.toggle('hide', rt.done || !s.guide);
  $('rt-fig').innerHTML = !rt.done && s.guide ? renderFigure(s.name, 'bw') : '';
  $('rt-next-info').textContent = rt.done ? '' : nx ? T(`Danach: ${nx.name}${nx.label ? ' · ' + nx.label : ''}`, `Next: ${tr(nx.name)}${nx.label ? ' · ' + tr(nx.label) : ''}`) : T('Danach: fertig', 'Next: finished');
  renderRoutineClock();
}
function stopRoutine() { rt = null; if (!running) keepAwake(false); }
const runCurrent = () => runView.tab === 'wissen' && runView.wissen === 'warmup' ? WARMUPS.find(r => r.id === runView.warmup) || WARMUPS[0] : null;

/* ---------- Anstrengung (1–10) & Notiz je Einheit ---------- */
const RPE_TEXT = EN ? ['', 'very easy', 'very easy', 'easy', 'easy', 'moderate', 'challenging', 'hard', 'hard', 'very hard', 'maximal'] : ['', 'sehr leicht', 'sehr leicht', 'leicht', 'leicht', 'mittel', 'fordernd', 'hart', 'hart', 'sehr hart', 'maximal'];
const rateDlg = $('rate'); let rateId = null, rateVal = null;
function openRate(id, notes = null) {
  const e = saved.find(x => String(x.id) === String(id)); if (!e) return;
  rateId = String(e.id); rateVal = rpeOf(e);
  $('rate-title').textContent = notes ? T('Einheit gespeichert', 'Session saved') : T('Einheit bewerten', 'Rate session');
  $('rate-summary').textContent = `${PLANS[e.plan].label} · ${dateGerman(e.date)} · ${resultText(e)}`;
  $('rate-progress').innerHTML = notes && notes.length ? `<ul class="progresslist">${notes.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
  $('ratenote').value = typeof e.note === 'string' ? e.note : '';
  renderRpe();
  if (!rateDlg.open) rateDlg.showModal();
}
function renderRpe() {
  $('rpe').innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map(v => `<button type="button" role="radio" aria-checked="${v === rateVal}" aria-label="${v} – ${RPE_TEXT[v]}" data-rpe="${v}">${v}</button>`).join('');
  $('rpe-text').textContent = rateVal ? `${rateVal} = ${RPE_TEXT[rateVal]}` : T('1 = sehr leicht · 5 = mittel · 8 = hart · 10 = maximal', '1 = very easy · 5 = moderate · 8 = hard · 10 = maximal');
}
function saveRate() {
  const e = saved.find(x => String(x.id) === rateId);
  if (e) {
    if (rateVal) e.rpe = rateVal; else delete e.rpe;
    const n = $('ratenote').value.trim().slice(0, 200); if (n) e.note = n; else delete e.note;
    persistEntries(); renderHistory(); renderStats(); renderWeek();
  }
  rateDlg.close();
}

/* ---------- Wochenübersicht ---------- */
function weekStart(day) { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return localDay(d); }
function isoWeek(day) { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const w1 = new Date(d.getFullYear(), 0, 4, 12); return 1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7); }
const addDays = (day, n) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return localDay(d); };
const WEEKDAY = WD;
function renderWeek() {
  const cur = weekStart(localDay()), byWeek = new Map();
  for (const e of saved) { const w = weekStart(e.date); byWeek.set(w, (byWeek.get(w) || []).concat(e)); }
  const now = (byWeek.get(cur) || []).slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.at || '').localeCompare(String(b.at || '')));
  const rated = now.map(rpeOf).filter(Boolean);
  let streak = 0, w = byWeek.has(cur) ? cur : addDays(cur, -7);
  while (byWeek.has(w)) { streak++; w = addDays(w, -7); }
  $('weekcount').textContent = String(now.length);
  $('weekrange').textContent = `${T('KW', 'Wk')} ${isoWeek(cur)} · ${dateShort(cur)}–${dateShort(addDays(cur, 6))}`;
  $('weekrpe').textContent = rated.length ? NUM1.format(rated.reduce((a, b) => a + b, 0) / rated.length) : '–';
  $('weekstreak').textContent = String(streak);
  $('kweeksum').textContent = T(`Diese Woche ${now.length} · Serie ${streak} ${streak === 1 ? 'Woche' : 'Wochen'}`, `This week ${now.length} · streak ${streak} ${streak === 1 ? 'week' : 'weeks'}`);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(cur, (i - 7) * 7)), counts = weeks.map(x => (byWeek.get(x) || []).length);
  // Kompaktes Diagramm: schmale viewBox, damit die Beschriftung auf dem Handy lesbar bleibt
  const max = Math.max(2, ...counts), wd = 360, base = 112, l = 4, step = (wd - l * 2) / 8, bw = Math.min(30, step * 0.62);
  $('weekchart').innerHTML = `<svg class="chart" viewBox="0 0 ${wd} 134" role="img" aria-label="${T('Einheiten pro Woche, letzte 8 Wochen: ', 'Sessions per week, last 8 weeks: ')}${counts.join(', ')}"><line class="axis" x1="${l}" y1="${base}" x2="${wd - l}" y2="${base}"/>${weeks.map((x, i) => {
    const xx = l + step * i + (step - bw) / 2, hh = counts[i] ? Math.max(4, counts[i] / max * (base - 22)) : 0;
    return `${hh ? `<rect class="bar" x="${xx}" y="${base - hh}" width="${bw}" height="${hh}" rx="5" opacity="${x === cur ? 1 : 0.55}"><title>${T('KW', 'Wk')} ${isoWeek(x)}: ${counts[i]} ${T('Einheiten', 'sessions')}</title></rect>` : ''}<text class="val" x="${xx + bw / 2}" y="${base - hh - 5}" text-anchor="middle" font-size="12">${counts[i] || ''}</text><text class="lbl" x="${xx + bw / 2}" y="129" text-anchor="middle" font-size="10.5"${x === cur ? ' font-weight="700"' : ''}>${T('KW', 'Wk')}${isoWeek(x)}</text>`;
  }).join('')}</svg>`;
  $('weeklist').innerHTML = now.length ? now.map(e => { const d = new Date(e.date + 'T12:00:00'), r = rpeOf(e), note = typeof e.note === 'string' ? e.note.trim() : ''; return `<div class="row"><span class="dur">${WEEKDAY[d.getDay()]} ${dateShort(e.date)}</span><span class="txt"><b>${esc(PLANS[e.plan].label)}</b><small>${esc(resultText(e))}${r ? T(` · Anstrengung ${r}/10`, ` · effort ${r}/10`) : ''}${note ? ' · ' + esc(note) : ''}</small></span></div>`; }).join('')
    : `<div class="row"><span class="txt"><small>${T('Diese Woche noch keine Kraft-Einheit gespeichert.', 'No strength session saved this week yet.')}</small></span></div>`;
}

/* ---------- Einstellungen: Ton & Ansagen ---------- */
function renderAudioRows() {
  const vOk = speechOk();
  $('soundval').textContent = soundEnabled ? T('An', 'On') : T('Aus', 'Off');
  $('voiceval').textContent = vOk ? (audioOpt.voice ? T('An', 'On') : T('Aus', 'Off')) : T('Nicht verfügbar', 'Not available');
  $('voicehint').textContent = vOk ? T(`Übung, Seitenwechsel, Runden · Stimme: ${voice.name}`, `Exercise, side changes, rounds · voice: ${voice.name}`) : T('Keine deutsche Stimme auf dem Gerät gefunden. Online-Stimmen werden aus Datenschutzgründen nicht genutzt.', 'No English voice found on the device. Online voices are not used for privacy reasons.');
  $('voicerow').disabled = !vOk;
  $('sum-tone').textContent = `${T('Ton', 'Sound')} ${soundEnabled ? T('an', 'on') : T('aus', 'off')} · ${T('Ansagen', 'Voice')} ${vOk && audioOpt.voice ? T('an', 'on') : T('aus', 'off')}`;
  $('loudrow').classList.toggle('hide', !hasAudioSession());
  $('loudval').textContent = audioOpt.loud ? T('An', 'On') : T('Aus', 'Off');
}
/* ---------- Ereignisse ---------- */
window.addEventListener('resize', () => fitTabs());
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (b) setPlan(b.dataset.plan); });
$('gearbar').addEventListener('click', e => {
  const ml = e.target.closest('[data-minilevel]');
  if (ml) {
    if (settingsLocked()) { alert(T('Bitte das laufende Training zuerst beenden oder zurücksetzen – sonst passt das Ergebnis nicht mehr zu den Übungen.', 'Please finish or reset the current workout first – otherwise the result no longer matches the exercises.')); return; }
    choices['mini.cfg'] = { level: ml.dataset.minilevel }; store(KEYS.choice, choices); renderAll(); toast(T(`Band-Stärke: ${ml.dataset.minilevel}`, `Band strength: ${ml.dataset.minilevel}`)); return;
  }
  const b = e.target.closest('[data-gear]'); if (!b) return;
  if (settingsLocked()) { alert(T('Bitte das laufende Training zuerst beenden oder zurücksetzen – sonst passt das Ergebnis nicht mehr zu den Übungen.', 'Please finish or reset the current workout first – otherwise the result no longer matches the exercises.')); return; }
  const k = b.dataset.gear, label = { kb: 'Kettlebell', db: T('Kurzhanteln', 'Dumbbells'), band: T('Bänder', 'Bands'), bw: T('Körpergewicht', 'Body weight') }[k];
  // nur Geräte zählen, die man besitzt; ist danach nichts mehr an, bleibt Körpergewicht
  const pg = Object.assign({}, planGear()), on = x => pg[x] && owns(x);
  pg[k] = !on(k); const forced = !on('kb') && !on('db') && !on('band') && !pg.bw; if (forced) pg.bw = true; setPlanGear(plan, pg);
  const tab = vacation() ? T('Urlaub', 'Holiday') : T(PLANS[plan].tab, tr(PLANS[plan].tab));
  renderAll(); toast(forced ? T(`${tab}: ohne Auswahl mit Körpergewicht.`, `${tab}: without a selection, body weight.`) : T(`${tab}: ${label} ${pg[k] ? 'an' : 'aus'} – beste Übungen gewählt.`, `${tab}: ${label} ${pg[k] ? 'on' : 'off'} – best exercises chosen.`));
});
$('btnMain').addEventListener('click', play);
$('btnNext').addEventListener('click', skip);
$('btnDone').addEventListener('click', () => { if (openMain()) { if (rest) endRest(true); else startRest(lastRest); return; } finishExercise(false); });
$('btnUndo').addEventListener('click', undo);
$('reset').addEventListener('click', resetTraining);
$('timedstart').addEventListener('click', startTimed);
$('timedlength').addEventListener('change', e => { timedPick[plan + '-' + (completions % exList().length)] = Number(e.target.value); renderCurrent(); });
const toggleSound = () => { soundEnabled = !soundEnabled; store(KEYS.sound, soundEnabled); renderHeader(); if (soundEnabled) { audioReady(); cue('step'); } toast(soundEnabled ? T('Ton an.', 'Sound on.') : T('Ton aus.', 'Sound off.')); };
$('sound').addEventListener('click', toggleSound);
$('soundrow').addEventListener('click', toggleSound);
$('testsound').addEventListener('click', () => { audioReady(); cue('finish'); say(T('Ton und Ansagen funktionieren.', 'Sound and voice are working.'), 900); });
$('current').addEventListener('click', e => { if (phase === 1 && sessionActive()) guideFollow = true; openExerciseGuide(Number(e.currentTarget.dataset.index || 0), e.currentTarget); });
$('stepstatus').addEventListener('click', e => { guideIdx = null; if (isInterval() && phase === 1) { const sg = currentSeg(); guideFollow = true; openExerciseGuide(segShown(sg), e.currentTarget); return; } if (phase !== 1 && sessionActive()) guideFollow = true; const s = currentStep(); openGuide(s.base, 'bw', { origin: e.currentTarget }); });
for (const id of ['warmup', 'cooldown']) $(id).addEventListener('click', e => { const b = e.target.closest('[data-guide-name]'); if (b) openGuide(b.dataset.guideName, 'bw', { origin: b }); });
$('worklist').addEventListener('click', e => {
  if (e.target.closest('#emomstart')) { startEmom(); return; }
  const lu = e.target.closest('[data-lvlup]');
  if (lu) { updateChoice(lu.dataset.lvlup, { lvl: lu.dataset.to === 'mittel' ? null : lu.dataset.to }); renderAll(); toast(T('Stufe umgestellt: ', 'Level changed: ') + LVL_LABEL[lu.dataset.to]); return; }
  const a = e.target.closest('[data-advance]');
  if (a) { stages[plan + '.' + a.dataset.advance] = a.dataset.to; store(KEYS.stage, stages); renderGear(); renderList(); renderStats(); renderHistory(); toast(T('Stufe umgestellt: ', 'Stage changed: ') + tr(a.dataset.to)); return; }
  const b = e.target.closest('[data-ex]'); if (b) openExerciseGuide(Number(b.dataset.ex), b);
});
$('worklist').addEventListener('input', e => {
  const t = e.target; if (!t.dataset.slot || !runReps[t.dataset.slot]) return;
  const k = Number(t.dataset.idx), was = runReps[t.dataset.slot][k], sl = PLANS[plan].slots.find(x => x.id === t.dataset.slot);
  runReps[t.dataset.slot][k] = t.value.trim(); persistSession();
  if (was === '' && t.value.trim() !== '' && sl) startRest(restOf(sl)); // nur beim ersten Eintrag, nicht beim Korrigieren
});
$('worklist').addEventListener('change', e => {
  const t = e.target; if (!t.dataset.stage) return;
  stages[plan + '.' + t.dataset.stage] = t.value; store(KEYS.stage, stages); renderGear(); renderList(); renderStats(); renderHistory();
});
$('settings').addEventListener('change', e => {
  const t = e.target;
  const ck = t.dataset.tabata || t.dataset.icfg;
  if (ck) {
    if (settingsLocked()) { alert(T('Bitte das laufende Training zuerst beenden oder zurücksetzen.', 'Please finish or reset the current workout first.')); renderSettings(); return; }
    const k = plan + '.cfg'; choices[k] = Object.assign({}, isObj(choices[k]) ? choices[k] : {}, { [ck]: Number(t.value) }); store(KEYS.choice, choices);
    renderAll(); toast(T('Gespeichert.', 'Saved.')); return;
  }
  const id = t.dataset.pref || t.dataset.kg || t.dataset.dbkg || t.dataset.band || t.dataset.lvl; if (!id) return;
  if (settingsLocked()) { alert(T('Bitte das laufende Training zuerst beenden oder zurücksetzen.', 'Please finish or reset the current workout first.')); renderSettings(); return; }
  if (t.dataset.pref) updateChoice(id, { pref: t.value === 'auto' ? null : t.value });
  else if (t.dataset.kg || t.dataset.dbkg) { const v = Number(String(t.value).replace(',', '.')); if (t.value === '' || !Number.isFinite(v) || v < 0 || v > 60) { alert(T('Bitte ein Gewicht zwischen 0 und 60 kg eingeben.', 'Please enter a weight between 0 and 60 kg.')); renderSettings(); return; } updateChoice(id, { [t.dataset.kg ? 'kg' : 'dbkg']: v }); }
  else if (t.dataset.lvl) updateChoice(id, { lvl: t.value === 'mittel' ? null : t.value });
  else updateChoice(id, { band: t.value });
  renderAll(); toast(T('Gespeichert.', 'Saved.'));
});
$('settings').addEventListener('click', e => {
  const sg = e.target.closest('[data-sguide]'); if (sg) { openExerciseGuide(Number(sg.dataset.sguide), sg); return; }
  const id = e.target.id; if (id !== 'allkgbtn' && id !== 'alldbkgbtn') return;
  if (settingsLocked()) { alert(T('Bitte das laufende Training zuerst beenden oder zurücksetzen.', 'Please finish or reset the current workout first.')); return; }
  const g = id === 'allkgbtn' ? 'kb' : 'db', v = Number(String($(g === 'kb' ? 'allkg' : 'alldbkg').value).replace(',', '.')); if (!Number.isFinite(v) || v < 0 || v > 60) { alert(T('Bitte ein Gewicht zwischen 0 und 60 kg eingeben.', 'Please enter a weight between 0 and 60 kg.')); return; }
  for (const sl of PLANS[plan].slots) if (sl.v[g]) updateChoice(sl.id, { [g === 'kb' ? 'kg' : 'dbkg']: v });
  renderAll(); toast(g === 'kb' ? T(`Alle Kettlebell-Übungen: ${kgText(v)} kg.`, `All kettlebell exercises: ${kgText(v)} kg.`) : T(`Alle Kurzhantel-Übungen: ${kgText(v)} kg je Hantel.`, `All dumbbell exercises: ${kgText(v)} kg per dumbbell.`));
});
$('history').addEventListener('click', e => { const rb = e.target.closest('[data-rate]'); if (rb) { openRate(rb.dataset.rate); return; } const b = e.target.closest('[data-delete]'); if (!b) return; const old = saved.find(x => String(x.id) === b.dataset.delete); if (!old) return;
  const redraw = () => { persistEntries(); renderHistory(); renderStats(); renderWeek(); if (isSets()) renderList(); };
  saved = saved.filter(x => x !== old); redraw(); toastUndo(T('Trainingseintrag gelöscht.', 'Workout entry deleted.'), () => { saved.push(old); redraw(); }); });
$('manualdate').value = localDay();
$('manual').addEventListener('submit', e => {
  e.preventDefault(); const date = $('manualdate').value; if (!date) { alert(T('Bitte ein Datum wählen.', 'Please choose a date.')); return; }
  if (isInterval()) { saveSession(date, { manual: true }); return; }
  if (isSets()) { if (!hasReps()) { alert(T('Bitte zuerst oben im Plan die Wiederholungen eintragen.', 'Please enter the reps in the plan above first.')); return; } saveSession(date, { manual: true }); return; }
  const r = Number($('manualround').value), x = Number($('manualextra').value), n = exList().length;
  if (!Number.isInteger(r) || r < 0 || !Number.isInteger(x) || x < 0 || x >= n) { alert(T(`Bitte gültige Werte eingeben. Weitere Übungen: 0 bis ${n - 1}.`, `Please enter valid values. Extra exercises: 0 to ${n - 1}.`)); return; }
  saveSession(date, { manual: true, total: r * n + x }); $('manualround').value = '1'; $('manualextra').value = '0';
});
$('savefile').addEventListener('click', exportBackup);
$('importbtn').addEventListener('click', () => $('importfile').click());
$('importfile').addEventListener('change', e => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ''; });
$('exportcsv').addEventListener('click', exportCsv);
$('banners').addEventListener('click', e => { if (e.target.id === 'kbon') { setPlanGear(plan, Object.assign({}, planGear(), { kb: true })); renderAll(); return; } if (e.target.id === 'backupnow') exportBackup(); if (e.target.id === 'syncnow') syncSave(); });
$('installbar').addEventListener('click', e => { if (e.target.id === 'installguide') openMehr('sect-guide', 'guide-install'); });
$('measuredate').value = localDay();
$('measureform').addEventListener('submit', e => { e.preventDefault(); saveMeasureFromForm(); });
$('area-profil').addEventListener('click', onProfileClick);
$('area-profil').addEventListener('change', onProfileChange);
$('measurecsv').addEventListener('click', exportWaistCsv);
$('waistcalendar').addEventListener('click', exportWaistReminder);
$('guide-close').addEventListener('click', () => guide.close());
/* Wischen: nach links = wie „Weiter“ unten (im Training) bzw. nächste Übung des Plans, nach rechts = vorige Übung (nur außerhalb des Trainings) */
let swipe0 = null;
guide.addEventListener('touchstart', e => { const t = e.touches[0]; swipe0 = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
guide.addEventListener('touchend', e => {
  if (!swipe0) return; const t = e.changedTouches[0], dx = t.clientX - swipe0.x, dy = t.clientY - swipe0.y; swipe0 = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  if (guideFollow) { const b = $('guide-foot').querySelector('[data-gact]'); if (dx < 0 && b && !b.disabled) b.click(); return; }
  if (guideIdx === null) return; const n = exList().length, i = guideIdx + (dx < 0 ? 1 : -1); if (i >= 0 && i < n) openExerciseGuide(i, guideOrigin);
}, { passive: true });
guide.addEventListener('close', () => { guideFollow = false; guideKey = ''; guideIdx = null; $('guide-foot').innerHTML = ''; $('guide-foot').dataset.html = ''; });
$('guide-foot').addEventListener('click', e => {
  const b = e.target.closest('[data-gact]'); if (!b) return;
  if (b.dataset.gact === 'done') finishExercise(false); else skipStep();
  guideSync();
});
guide.addEventListener('click', e => { if (e.target === guide) { const r = guide.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) guide.close(); } });
guide.addEventListener('close', () => { if (guideOrigin && document.contains(guideOrigin)) guideOrigin.focus(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { awayAt = running ? { wall: Date.now(), sec: secNow() } : null; persistSession(); return; }
  if (awayAt && running && Date.now() - awayAt.wall > AWAY_MAX && !sessionSaved) {
    elapsed = awayAt.sec; running = false; startedAt = Date.now(); awayAt = null; keepAwake(false); persistSession(); renderAll();
    toast(T('Pausiert, während die App im Hintergrund war – ▶ Weiter, wenn du weitermachst.', 'Paused while the app was in the background – ▶ Resume when you continue.'));
  }
  awayAt = null; tick(); routineTick(); if (running || (rt && rt.running)) keepAwake(true); renderWeek(); checkDay();
});
// Tageswechsel (ab 1.15): Bleibt die App über Mitternacht offen, zeigt die Startseite sonst weiter den Vortag
let renderedDay = localDay();
function checkDay() { const d = localDay(); if (d === renderedDay) return; renderedDay = d; renderAll(); if (area === 'laufen') renderRun(); if (area === 'mobility') renderMobility(); }
setInterval(checkDay, 30e3);
window.addEventListener('focus', checkDay); window.addEventListener('pageshow', checkDay);
window.addEventListener('pagehide', persistSession);

// nach zwei Ziffern ins nächste Zeitfeld springen
function tpartJump(t) { if (t.dataset && t.dataset.tpart && t.value.length === 2 && t.dataset.tpart !== '2') { const n = t.closest('.timein').querySelector(`[data-tpart="${Number(t.dataset.tpart) + 1}"]`); if (n) { n.focus(); n.select(); } } }
$('tabbar').addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (b) showArea(b.dataset.area); });
$('livepill').addEventListener('click', () => showArea('kraft'));
$('runtabs').addEventListener('click', e => { const b = e.target.closest('[data-runtab]'); if (!b) return; runView.tab = b.dataset.runtab; store(KEYS.run, runView); renderRun(); });
// Intervall-Raster: Anzahl (beim Verlassen des Felds), Summe live, sichtbar je nach Art des Laufs
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.id && !t.dataset) return;
  if (t.dataset && t.dataset.repn) { repsResize(t.dataset.repn); return; }
  if (t.dataset && t.dataset.rep && t.dataset.f === 'sec') { const v = repSecIn(t.value); if (v && !Number.isNaN(v)) { t.value = hms(v); t.removeAttribute('aria-invalid'); } repsLive(t.dataset.rep); return; }
  if (t.id === 'runkind' || t.id === 'rundate') {
    const b = $('runreps'), d = $('rundate').value, show = formQuality(d, $('runkind').value); if (!b) return;
    // anderes Datum: Raster nach dem Plan dieses Tages, solange nichts eingetragen ist
    if (t.id === 'rundate' && repsFresh(b)) b.outerHTML = repsHtml('runreps', null, repPlanOn(d), show);
    else b.classList.toggle('hide', !show);
    return;
  }
  if (t.id && t.id.startsWith('srunkind')) { const b = $('srunreps' + t.id.slice(8)); if (b) b.classList.toggle('hide', t.value !== 'quality'); }
});
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.rep) repsLive(t.dataset.rep); });
$('runsub').addEventListener('click', e => { const b = e.target.closest('[data-runsub]'); if (!b) return; runView.wissen = b.dataset.runsub; store(KEYS.run, runView); renderRun(); });
$('runcontent').addEventListener('change', e => { if (e.target.id !== 'warmpick') return; runView.warmup = e.target.value; store(KEYS.run, runView); renderRun(); });
$('mobtabs').addEventListener('click', e => { const b = e.target.closest('[data-mobtab]'); if (!b) return; mobView.tab = b.dataset.mobtab; store(KEYS.mob, mobView); renderMobility(); });
$('mobsub').addEventListener('click', e => { const b = e.target.closest('[data-mobsub]'); if (!b) return; mobView[mobView.tab] = b.dataset.mobsub; store(KEYS.mob, mobView); renderMobility(); });
// Laufwochen: bei jeder Eingabe speichern und nur Ergebnis und Diagramm neu zeichnen (Fokus bleibt im Feld)
$('runcontent').addEventListener('input', e => {
  const t = e.target;
  tpartJump(t);
  if (t.id === 'bestdist') { $('bestkmfield').classList.toggle('hide', t.value !== 'custom'); return; }
  if (t.id === 'bestfrom') { bestPrefill(t.value); return; }
  if (t.id === 'racedist') { syncRaceForm(true); return; }
  if (['racekm', 'racedate', 'raceprio', 'racesurf', 'racehm', 'racedark'].includes(t.id)) { syncRaceForm(false); return; }
  if (t.closest && t.closest('#pctime') || t.id === 'pcdist' || t.id === 'pckm') { renderPace(); return; }
  if (!t.dataset || !t.dataset.wk) return;
  const v = kmNum(t.value), bad = Number.isNaN(v);
  t.setAttribute('aria-invalid', String(bad)); if (bad) return;
  setWeekKm(t.dataset.wk, t.dataset.f, v); renderLoad();
});
$('runcontent').addEventListener('click', e => {
  if (e.target.closest('#runaddbtn')) { addRunFromForm(); return; }
  if (e.target.closest('[data-fbclose]')) { runFeedback = null; renderLoad(); return; }
  if (e.target.closest('#runcsvbtn')) { $('runcsvfile').click(); return; }
  if (e.target.closest('#runcsvtpl')) { download(T('laeufe-vorlage.csv', 'runs-template.csv'), RUN_CSV_TEMPLATE, 'text/csv;charset=utf-8'); return; }
  const lv = e.target.closest('[data-level]'); if (lv) { setRunnerLevel(lv.dataset.level); toast(lv.dataset.level === 'beginner' ? T('Lauf-Einstieg gestartet – viel Spaß!', 'Running starter started – enjoy!') : T('Saisonplan aktiv.', 'Season plan active.')); return; }
  const st = e.target.closest('[data-starter]'); if (st) { onStarter(st.dataset.starter); return; }
  const go = e.target.closest('[data-runsub-go]'); if (go) { runView.tab = go.dataset.runsubGo; store(KEYS.run, runView); renderRun(); return; }
  if (e.target.closest('#racesave')) { saveRaceFromForm(); return; }
  if (e.target.closest('#planics')) { exportPlanIcs(); return; }
  if (e.target.closest('#icsremind')) { icsRemind.on = !icsRemind.on; store(KEYS.icsremind, icsRemind); renderRun(); toast(icsRemind.on ? T(`Erinnerung um ${icsRemind.time} – gilt für den nächsten Export.`, `Reminder at ${icsRemind.time} – applies to the next export.`) : T('Erinnerung aus – gilt für den nächsten Export.', 'Reminder off – applies to the next export.')); return; }
  if (e.target.closest('#bestsave')) { saveBestFromForm(); return; }
  const bg = e.target.closest('[data-bestgroup]'); if (bg) { bestView.group = bg.dataset.bestgroup; store(KEYS.bestview, bestView); renderRun(); return; }
  const ld = e.target.closest('[data-leveldel]'); if (ld) { const r = races.find(x => x.id === ld.dataset.leveldel); if (r && r.level !== undefined) { const v = r.level; delete r.level; persistRaces(); renderRun(); toastUndo(T('Ergebnis gelöscht.', 'Result deleted.'), () => { r.level = v; persistRaces(); renderRun(); }); } return; }
  const bd = e.target.closest('[data-bestdel]'); if (bd) { const old = results.find(r => r.id === bd.dataset.bestdel); if (old) { results = results.filter(r => r !== old); persistResults(); renderRun(); toastUndo(T('Ergebnis gelöscht.', 'Result deleted.'), () => { results.push(old); persistResults(); renderRun(); }); } return; }
  const sk = e.target.closest('[data-skip]'); if (sk) { schedPick = null; toggleSkip(sk.dataset.week, sk.dataset.skip); renderRun(); return; }
  const spk = e.target.closest('[data-schedpick]'); if (spk && !e.target.closest('button')) { schedPick = schedPick === spk.dataset.schedpick ? null : spk.dataset.schedpick; renderRun(); return; }
  const dn = e.target.closest('[data-done]'), wp = curWeekPlan(weekStart(localDay()));
  if (dn && wp) { const k = dn.dataset.done; wp.done = wp.done.includes(k) ? wp.done.filter(x => x !== k) : wp.done.concat(k); storeWeekPlan(); renderRun(); return; }
  const mv = e.target.closest('[data-move]');
  if (mv && wp) {
    const to = Number(mv.dataset.to);
    wp.moved[mv.dataset.move] = to; storeWeekPlan(); renderRun();
    toast(T(`Auf ${WD_LONG[to]} verschoben.`, `Moved to ${WD_LONG[to]}.`));
    return;
  }
  const um = e.target.closest('[data-unmove]');
  if (um) { setMove(weekStart(localDay()), um.dataset.unmove, null); renderRun(); return; }
  if (e.target.closest('#racecancel')) { raceEdit = null; renderRun(); return; }
  if (e.target.closest('#racedel')) { const old = raceEdit && races.find(r => r.id === raceEdit); if (old) { races = races.filter(r => r !== old); persistRaces(); raceEdit = null; renderRun(); toastUndo(T('Rennen gelöscht.', 'Race deleted.'), () => { races.push(old); persistRaces(); renderRun(); }); } return; }
  const re = e.target.closest('[data-raceedit]'); if (re) { raceEdit = re.dataset.raceedit; renderRun(); $('racename').focus(); window.scrollTo({ top: 0 }); return; }
  if (e.target.closest('#vo2save')) {
    const d = $('vo2date').value, t = String($('vo2val').value).trim().replace(',', '.'), v = Number(t);
    if (!isDay(d) || d > localDay()) { toast(T('Bitte ein Datum bis heute wählen.', 'Please choose a date up to today.')); return; }
    if (t === '' || !Number.isFinite(v) || v < 10 || v > 95) { $('vo2val').setAttribute('aria-invalid', 'true'); toast(T('Bitte die VO2max eintragen, z. B. 38,5.', 'Please enter your VO2max, e.g. 38.5.')); return; }
    vo2s = vo2s.filter(x => x.date !== d).concat({ date: d, v: Math.round(v * 10) / 10 }); persistVo2(); renderRun(); toast(T(`✓ VO2max ${vo2Text(v)} am ${dateGerman(d)} gespeichert.`, `✓ VO2max ${vo2Text(v)} saved for ${dateGerman(d)}.`)); return;
  }
  const vd = e.target.closest('[data-vo2del]'); if (vd) { const old = vo2s.find(x => x.date === vd.dataset.vo2del); if (!old) return; vo2s = vo2s.filter(x => x !== old); persistVo2(); renderRun();
    toastUndo(T('VO2max gelöscht.', 'VO2max deleted.'), () => { vo2s.push(old); persistVo2(); renderRun(); }); return; }
  const ed = e.target.closest('[data-runedit]'); if (ed) { runEdit = ed.dataset.runedit; runFeedback = null; renderRun(); $('runkm').focus(); window.scrollTo({ top: 0 }); return; }
  if (e.target.closest('#runcancel')) { runEdit = null; renderRun(); return; }
  if (e.target.closest('[data-runall]')) { runAll = !runAll; renderLoad(); return; }
  const d = e.target.closest('[data-rundel]');
  if (d) { const old = runLog.find(r => r.id === d.dataset.rundel); if (!old) return; deleteRun(old.id); runEdit = null; renderRun();
    toastUndo(T('Lauf gelöscht.', 'Run deleted.'), () => { runLog.push(old); runLog.sort((a, b) => a.date.localeCompare(b.date)); persistRunLog(); renderRun(); }); }
});
$('runcontent').addEventListener('keydown', e => { if (e.target.id === 'runkm' && e.key === 'Enter') { e.preventDefault(); addRunFromForm(); } if ((e.target.id === 'racename' || e.target.closest('#racegoal')) && e.key === 'Enter') { e.preventDefault(); saveRaceFromForm(); } });
function onStarter(a) {
  const s = getStarter();
  if (a === 'go') { startRoutine(T(`Lauf-Einstieg · Woche ${s.week + 1}`, `Running starter · week ${s.week + 1}`), starterItems(s.week), starterLog); return; }
  if (a === 'done') { starterLog(); return; }
  if (a === 'undo') { if (s.done > 0) { s.done--; const i = s.log.map(x => x.w).lastIndexOf(s.week); if (i >= 0) s.log.splice(i, 1); putStarter(s); toast(T('Einheit zurückgenommen.', 'Session undone.')); } }
  else if (a === 'next') { if (s.week < STARTER.weeks.length - 1) { s.week++; s.done = 0; putStarter(s); } }
  else if (a === 'repeat') { s.done = 0; putStarter(s); toast(T(`Woche ${s.week + 1} noch einmal.`, `Week ${s.week + 1} once more.`)); }
  else if (a === 'graduate' || a === 'runner') { setRunnerLevel('runner'); toast(a === 'graduate' ? T('Glückwunsch! Ab jetzt plant die App wie für Läufer.', 'Congratulations! From now on the app plans like for runners.') : T('Saisonplan aktiv.', 'Season plan active.')); return; }
  renderRun();
}
$('runcontent').addEventListener('change', e => { const t = e.target; if (t.id === 'starterweek') { const s = getStarter(), v = Number(t.value); if (v !== s.week) { s.week = v; s.done = 0; putStarter(s); renderRun(); } return; } if (t.id === 'icstime') { if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t.value)) { icsRemind.time = t.value; store(KEYS.icsremind, icsRemind); toast(T(`Erinnerung um ${t.value}.`, `Reminder at ${t.value}.`)); } return; } if (t.id === 'runcsvfile') { if (t.files[0]) importRunCsv(t.files[0]); t.value = ''; return; } if (t.dataset && t.dataset.wk && t.getAttribute('aria-invalid') !== 'true') { const v = weekKm(t.dataset.wk, t.dataset.f); t.value = v === null ? '' : kmText(v); } });
for (const id of ['runcontent', 'mobcontent']) $(id).addEventListener('click', e => {
  const r = e.target.closest('[data-routine]'), m = e.target.closest('[data-mob]');
  if (r) { const k = r.dataset.routine, cur = runCurrent(); if (k === 'abc') startRoutine(T('Lauf-ABC', 'Running drills'), RUN_GUIDE.abc.drills); else if (cur) startRoutine(`${cur.label} · ${k === 'warmup' ? 'Warm-up' : 'Cooldown'}`, cur[k]); return; }
  if (m) { const x = MOBILITY.routines[Number(m.dataset.mob)]; if (x) startRoutine('Mobility · ' + x.title, x.steps, () => logMobility(x.title)); return; }
  const b = e.target.closest('[data-guide-name]'); if (b) openGuide(b.dataset.guideName, 'bw', { origin: b });
});
$('rt-main').addEventListener('click', () => {
  if (!rt) return;
  if (rt.done) { routineDlg.close(); return; }
  if (!rtStep().secs) { cue('step'); rtGo(rt.i + 1); return; }
  audioReady();
  if (rt.running) { rt.acc = rtElapsed(); rt.running = false; keepAwake(false); } else { rt.since = Date.now(); rt.running = true; keepAwake(true); }
  renderRoutine();
});
$('rt-next').addEventListener('click', () => { if (rt) { audioReady(); rtGo(rt.i + 1); } });
$('rt-prev').addEventListener('click', () => { if (rt && rt.i > 0) { audioReady(); rtGo(rt.i - 1); } });
$('rt-plus').addEventListener('click', () => { if (rt && !rt.done) { rt.extra += 60; rt.lastSec = null; renderRoutine(); toast(T('+1 Minute', '+1 minute')); } });
$('rt-guide').addEventListener('click', e => { if (rt && !rt.done) openGuide(rtStep().name, 'bw', { origin: e.currentTarget }); });
$('rt-close').addEventListener('click', () => routineDlg.close());
routineDlg.addEventListener('close', stopRoutine);
// Ein Tipp auf die Zahl speichert die Bewertung (eine Notiz vorher eintippen, sie kommt mit)
$('rpe').addEventListener('click', e => { const b = e.target.closest('[data-rpe]'); if (!b) return; rateVal = Number(b.dataset.rpe); renderRpe(); saveRate(); });
$('rateform').addEventListener('submit', e => { e.preventDefault(); saveRate(); });
$('rate-skip').addEventListener('click', () => rateDlg.close());
$('planhint').addEventListener('click', e => {
  if (e.target.id !== 'planhintbtn') return;
  const a = intervalAdvice(); if (!a || settingsLocked()) return;
  const k = plan + '.cfg'; choices[k] = Object.assign({}, isObj(choices[k]) ? choices[k] : {}, a.patch); store(KEYS.choice, choices);
  renderAll(); toast(T('Umgestellt – viel Erfolg!', 'Switched – good luck!'));
});
$('voicerow').addEventListener('click', () => { audioOpt.voice = !audioOpt.voice; store(KEYS.audio, audioOpt); renderAudioRows(); if (audioOpt.voice) { audioReady(); say(T('Sprachansagen an.', 'Voice prompts on.'), 0); } toast(audioOpt.voice ? T('Sprachansagen an.', 'Voice prompts on.') : T('Sprachansagen aus.', 'Voice prompts off.')); });
$('loudrow').addEventListener('click', () => { audioOpt.loud = !audioOpt.loud; store(KEYS.audio, audioOpt); applyAudioSession(); renderAudioRows(); audioReady(); cue('step'); toast(audioOpt.loud ? T('Ton auch bei Stummschalter.', 'Sound even in silent mode.') : T('Stummschalter wird wieder beachtet.', 'Silent switch is respected again.')); });

// Aufklappen mit data-acc: öffnet sich ein Eintrag, klappen die anderen derselben Gruppe zu (weniger scrollen).
// toggle blubbert nicht hoch, daher in der Capture-Phase am Dokument; der geöffnete Eintrag bleibt im Blick.
document.addEventListener('toggle', e => {
  const d = e.target; if (!(d instanceof HTMLDetailsElement) || !d.dataset.acc) return;
  const acc = d.dataset.acc;
  if (d.classList.contains('sect') && d.id) {
    if (d.open) sectState[acc] = d.id; else if (sectState[acc] === d.id || !Object.prototype.hasOwnProperty.call(sectState, acc)) sectState[acc] = null;
    store(KEYS.sections, sectState);
  }
  if (!d.open) return;
  let moved = false;
  for (const o of document.querySelectorAll(`details[data-acc="${acc}"][open]`)) if (o !== d) { o.open = false; moved = true; }
  const sum = d.querySelector(':scope > summary');
  if (moved && sum && sum.getBoundingClientRect().top < 0) sum.scrollIntoView({ block: 'start' });
}, true);
applySections();

/* ---------- Start ---------- */
schemaCheck();
const restored = restoreSession();
if (!restored) runReps = emptyReps(plan);
syncTrack();
{ const msg = sessionStorage.getItem(SYNC_MSG); if (msg) { sessionStorage.removeItem(SYNC_MSG); setTimeout(() => toast(msg), 300); } }
$('syncsave').addEventListener('click', syncSave);
$('syncauto').addEventListener('click', async () => {
  if (!canHandle()) { toast(document.documentElement.dataset.os === 'ios' ? T('Auf iPhone/iPad nicht verfügbar.', 'Not available on iPhone/iPad.') : T('In diesem Browser nicht verfügbar.', 'Not available in this browser.')); return; } // Grund steht in der Zeile
  if (syncMeta.auto) { syncMeta.auto = false; syncSaveMeta(); autoPaused = false; renderSyncAuto(); toast(T('Automatischer Sync aus – laden und speichern wieder per Knopf.', 'Automatic sync off – load and save by button again.')); return; }
  let h = await handleGet(); if (h && !(await handleReady(h, true))) h = null;
  if (!h) { h = await syncPick(); if (!h) return; }
  syncMeta.auto = true; syncSaveMeta(); renderSyncAuto(); toast(T(`Automatischer Sync an – „${h.name}“.`, `Automatic sync on – “${h.name}”.`)); await syncAuto(true);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (syncMeta.dirty) syncAuto(); } else syncAutoSoon(500); });
window.addEventListener('focus', () => syncAutoSoon(500));
$('syncpick').addEventListener('click', syncPick);
$('factoryreset').addEventListener('click', factoryReset);
$('settingsreset').addEventListener('click', settingsReset);
$('syncplace').addEventListener('change', e => { syncMeta.place = e.target.value.trim().slice(0, 120); e.target.classList.remove('ask'); syncSaveMeta(); renderSyncStatus(); renderBackupBanner(); toast(T('Speicherort gemerkt – er steht jetzt auch in der Erinnerung.', 'Location saved – it now also shows in the reminder.')); });
$('syncload').addEventListener('click', syncLoad);
$('syncfile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const r = new FileReader(); r.onload = () => syncApply(r.result); r.readAsText(f); });
$('syncstatus').addEventListener('click', e => { if (e.target.id === 'syncforget') { syncMeta.auto = false; autoPaused = false; syncSaveMeta(); handleSet(null).then(() => { renderSyncStatus(); renderSyncAuto(); }); } }); // ohne Datei kein automatischer Abgleich
window.addEventListener('pagehide', () => { clearTimeout(syncTimer); syncTrack(); });
// ab 1.15: ein Fehler beim ersten Darstellen legt den Start nicht mehr lahm – Timer, Startseite und Service Worker laufen trotzdem an
const safeRun = (f, what) => { try { f(); } catch (e) { logError(e && e.message, 'Start ' + what, e && e.stack); } };
for (const [f, n] of [[renderAll, 'renderAll'], [renderWaist, 'renderWaist'], [renderWeight, 'renderWeight'], [renderProfile, 'renderProfile'], [renderStorageInfo, 'renderStorageInfo'], [renderRun, 'renderRun'], [renderSyncStatus, 'renderSyncStatus'], [renderNotesRows, 'renderNotesRows']]) safeRun(f, n);
// Startbildschirm: keine Ladeanzeige – weg, sobald die App bereit ist, aber mindestens SPLASH_MS ab Start, damit er nicht nur flackert. Antippen blendet sofort aus.
const SPLASH_MS = 600, splashLeft = (() => {
  const s = $('splash'); if (!s) return () => 0;
  if (document.documentElement.classList.contains('nosplash')) { s.remove(); return () => 0; }
  $('splashver').textContent = `Version ${APP_VERSION}` + (KEY_NS ? T(' · Testversion', ' · test version') : '');
  const until = Math.max(performance.now(), SPLASH_MS), done = () => { if (!s.isConnected || s.classList.contains('out')) return; s.classList.add('out'); setTimeout(() => s.remove(), 260); };
  s.addEventListener('click', done); setTimeout(done, until - performance.now());
  return () => Math.max(0, until - performance.now());
})();
// Neuigkeiten erst nach dem Startbildschirm (ein Dialog läge sonst darüber)
/* ---------- Einrichtung beim ersten Start: ein paar Fragen statt Profil durchklicken (alles überspringbar, später im Profil änderbar) ---------- */
const SETUP_KB = [4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32], SETUP_DB = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
let setupStep = 'mods', setupAns = {};
const setupDlg = (() => { const d = document.createElement('dialog'); d.className = 'sheet'; d.id = 'setup'; d.setAttribute('aria-labelledby', 'setup-title'); document.body.appendChild(d); return d; })();
const setupWanted = () => !window.__kbtNoSetup && !load(KEYS.setup, null) && profileRaw === null && saved.length + runLog.length + runWeeks.length + races.length + results.length === 0;
function setupOrder() {
  const L = mod('laufen'), K = mod('kraft'), M = mod('mobility'), run = L && setupAns.run === 'runner', kit = setupAns.kit || [], age = !!setupAns.age;
  return ['mods', ...(L ? ['run'] : []), ...(run ? ['long', 'quality', 'group'] : []), ...(K ? ['strength', 'kit', ...['kb', 'db'].filter(g => kit.includes(g))] : []), ...(M ? ['mobility'] : []),
    ...(L ? ['age', ...(age ? ['rest'] : []), 'race'] : []), 'done'];
}
function setupNext() { const o = setupOrder(); setupStep = o[Math.min(o.indexOf(setupStep) + 1, o.length - 1)]; renderSetup(); }
function setupBack() { const o = setupOrder(), i = o.indexOf(setupStep); if (i > 0) { setupStep = o[i - 1]; renderSetup(); } }
function renderSetup() {
  const o = setupOrder(), n = o.length - 1, i = o.indexOf(setupStep), w = profile.week;
  const dayChips = (key, cur, none) => `<div class="setchips">${WEEK_ORDER.map(d => `<button type="button" class="chip" data-setday="${key}" data-v="${d}" aria-pressed="${cur === d}">${WD[d]}</button>`).join('')}${none ? `<button type="button" class="chip" data-setday="${key}" data-v="" aria-pressed="${cur === null}">${esc(none)}</button>` : ''}</div>`;
  const opt = (k, v, label, small) => `<button type="button" class="row setopt" data-setopt="${k}" data-v="${v}"><span class="txt"><b>${esc(label)}</b>${small ? `<small>${esc(small)}</small>` : ''}</span><span class="chev"></span></button>`;
  const multi = (k, list, cur) => `<div class="setchips">${list.map(([v, l]) => `<button type="button" class="chip" data-setmulti="${k}" data-v="${v}" aria-pressed="${cur.includes(v)}">${esc(l)}</button>`).join('')}</div>`;
  const nextBtn = (label = T('Weiter', 'Next')) => `<button type="button" class="btn primary setnext" data-setnext>${esc(label)}</button>`;
  let q = '', body = '';
  if (setupStep === 'mods') { q = T('Was möchtest du machen?', 'What do you want to do?'); body = multi('mods', [['kraft', T('Kraft', 'Strength')], ['laufen', T('Laufen', 'Running')], ['mobility', 'Mobility']], ['kraft', 'laufen', 'mobility'].filter(mod)) + `<p class="tiny">${T('Mehrere möglich. Den Rest blendet die App aus.', 'Several possible. The app hides the rest.')}</p>` + nextBtn(); }
  else if (setupStep === 'run') { q = T('Wie läufst du?', 'How do you run?'); body = `<div class="group">${opt('run', 'runner', T('Regelmäßig', 'Regularly'), T('mit Plan für deine Rennen', 'with a plan for your races'))}${opt('run', 'beginner', T('Ich fange gerade an', 'I am just starting'), T('Lauf-Einstieg in kleinen Schritten', 'running starter in small steps'))}</div>`; }
  else if (setupStep === 'mobility') { q = T('An welchen Tagen machst du Mobility?', 'Which days do you do mobility?'); body = multi('mobility', WEEK_ORDER.map(d => [String(d), WD[d]]), w.mobility.map(String)) + nextBtn(); }
  else if (setupStep === 'long') { q = T('An welchem Tag ist dein langer Lauf?', 'Which day is your long run?'); body = dayChips('long', w.long, T('keiner', 'none')); }
  else if (setupStep === 'quality') { q = T('An welchem Tag läufst du Intervall oder Tempo?', 'Which day do you run intervals or tempo?'); body = dayChips('quality', w.quality, T('keiner', 'none')); }
  else if (setupStep === 'group') { q = T('Läufst du in einer Gruppe? An welchem Tag?', 'Do you run with a group? Which day?'); body = dayChips('group', w.group, T('nein', 'no')); }
  else if (setupStep === 'strength') { q = T('An welchen Tagen machst du Kraft?', 'Which days do you do strength?'); body = multi('strength', WEEK_ORDER.map(d => [String(d), WD[d]]), w.strength.map(String)) + nextBtn(); }
  else if (setupStep === 'kit') { q = T('Was hast du zu Hause?', 'What do you have at home?'); body = multi('kit', [['kb', T('Kettlebell', 'Kettlebell')], ['db', T('Kurzhanteln', 'Dumbbells')], ['band', T('Widerstandsbänder', 'Resistance bands')]], setupAns.kit || []) + `<p class="tiny">${T('Nichts gewählt = nur Körpergewicht.', 'Nothing selected = body weight only.')}</p>` + nextBtn(); }
  else if (setupStep === 'kb') { q = T('Welche Kettlebell-Gewichte hast du?', 'Which kettlebell weights do you have?'); body = multi('kb', SETUP_KB.map(v => [String(v), `${v} kg`]), profile.kit.kb.map(String)) + nextBtn(); }
  else if (setupStep === 'db') { q = T('Welche Kurzhanteln hast du?', 'Which dumbbells do you have?'); body = multi('db', SETUP_DB.map(v => [String(v), `${v} kg`]), profile.kit.db.map(String)) + `<p class="tiny">${T('Gewicht je Hantel. Andere Gewichte trägst du im Profil ein.', 'Weight per dumbbell. Other weights go in the profile.')} ${DB_PAIR_HINT}</p>` + nextBtn(); }
  else if (setupStep === 'age') { q = T('Wie alt bist du?', 'How old are you?'); body = `<p class="tiny">${T('Für deine Pulszonen (max. HF nach Tanaka). Wird nicht gespeichert – nur die max. HF.', 'For your heart rate zones (max HR by Tanaka). Not stored – only the max HR.')}</p><input type="text" inputmode="numeric" maxlength="2" id="setage" autocomplete="off" placeholder="${T('z. B. 43', 'e.g. 43')}">${nextBtn()}<button type="button" class="btn setskip" data-setskip>${T('Überspringen', 'Skip')}</button>`; }
  else if (setupStep === 'rest') { q = T('Wie hoch ist dein Ruhepuls?', 'What is your resting heart rate?'); body = `<p class="tiny">${T('Morgens im Liegen gemessen, z. B. von der Uhr. Damit rechnet die App die Zonen.', 'Measured in the morning lying down, e.g. from your watch. The app uses it for the zones.')}</p><input type="text" inputmode="numeric" maxlength="3" id="setrest" autocomplete="off" placeholder="${T('z. B. 55', 'e.g. 55')}">${nextBtn()}<button type="button" class="btn setskip" data-setskip>${T('Weiß ich nicht', 'I don’t know')}</button>`; }
  else if (setupStep === 'race') { q = T('Hast du ein Rennen geplant?', 'Do you have a race planned?'); body = `<div class="setrace"><input type="text" id="setrname" maxlength="60" autocomplete="off" placeholder="${T('Name, z. B. Berliner Halbmarathon', 'Name, e.g. Berlin Half Marathon')}"><input type="date" id="setrdate" min="${localDay()}"><select id="setrdist">${Object.entries(SEASON.dist).filter(([k]) => ['5k', '10k', 'hm', 'marathon'].includes(k)).map(([k, d]) => `<option value="${k}"${k === 'hm' ? ' selected' : ''}>${esc(tr(d.label))}</option>`).join('')}</select></div>${nextBtn(T('Rennen speichern', 'Save race'))}<button type="button" class="btn setskip" data-setskip>${T('Kein Rennen', 'No race')}</button>`; }
  else { q = T('Fertig – los geht’s!', 'Done – let’s go!'); body = `<p>${T('Alles eingerichtet. Ändern kannst du alles unter Profil.', 'All set. You can change everything under Profile.')}</p>${nextBtn(T('Zur Startseite', 'To the home screen'))}`; }
  setupDlg.innerHTML = `<div class="sheethead"><div class="grabber"></div><div class="rowx"><h2 id="setup-title" tabindex="-1" style="outline:none">${T('Einrichtung', 'Setup')}</h2><button class="btn small" type="button" data-setclose>${setupStep === 'done' ? T('Schließen', 'Close') : T('Später', 'Later')}</button></div></div>
    <div class="sheetbody"><p class="setprog">${i < n ? T(`Frage ${i + 1} von ${n}`, `Question ${i + 1} of ${n}`) : ''}${i > 0 && i < n ? ` · <button type="button" class="slink" data-setback>${T('zurück', 'back')}</button>` : ''}</p><h3 class="setq">${esc(q)}</h3>${body}</div>`;
  if (!setupDlg.open) setupDlg.showModal();
  const f = setupDlg.querySelector('input'); if (f) f.focus(); else $('setup-title').focus();
}
function setupFinish(markOnly) {
  store(KEYS.setup, localDay()); notesOpt.seen = noteStamp(CHANGELOG[0]); store(KEYS.notes, notesOpt);
  if (setupDlg.open) setupDlg.close(); renderAll(); renderProfile(); if (!markOnly) showArea('start');
}
function openSetup() { setupStep = 'mods'; setupAns = {}; renderSetup(); }
setupDlg.addEventListener('cancel', () => setupFinish(true));
setupDlg.addEventListener('click', e => {
  const w = profile.week, b = e.target.closest('button'); if (!b) return;
  if (b.dataset.setclose !== undefined) { setupFinish(setupStep !== 'done' ? true : false); return; }
  if (b.dataset.setback !== undefined) { setupBack(); return; }
  if (b.dataset.setopt === 'run') { const v = b.dataset.v; setupAns.run = v; w.runner = v; if (v !== 'runner') { w.quality = null; w.long = null; w.group = null; } persistProfile(); setupNext(); return; }
  if (b.dataset.setday) { const k = b.dataset.setday, v = b.dataset.v === '' ? null : Number(b.dataset.v); w[k] = v; persistProfile(); setupNext(); return; }
  if (b.dataset.setmulti) {
    const k = b.dataset.setmulti, v = b.dataset.v, on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
    if (k === 'strength') { w.strength = WEEK_ORDER.filter(d => (String(d) === v ? on : w.strength.includes(d))); persistProfile(); }
    else if (k === 'mobility') { w.mobility = WEEK_ORDER.filter(d => (String(d) === v ? on : w.mobility.includes(d))); persistProfile(); }
    else if (k === 'mods') { if (!on && ['kraft', 'laufen', 'mobility'].filter(mod).length === 1) { b.setAttribute('aria-pressed', 'true'); toast(T('Mindestens ein Bereich bleibt an.', 'At least one area stays on.')); return; } profile.modules[v] = on; if (v === 'laufen' && !on) { w.quality = null; w.long = null; w.group = null; } persistProfile(); }
    else if (k === 'kit') { const s = new Set(setupAns.kit || []); if (on) s.add(v); else s.delete(v); setupAns.kit = [...s]; }
    else if (k === 'kb' || k === 'db') { const s = new Set(profile.kit[k]); if (on) s.add(Number(v)); else s.delete(Number(v)); profile.kit[k] = [...s].sort((a, c) => a - c); persistProfile(); } // Standardgewicht ergänzt normProfile
    return;
  }
  if (b.dataset.setskip !== undefined) { if (setupStep === 'age') setupAns.age = null; setupNext(); return; }
  if (b.dataset.setnext !== undefined) {
    if (setupStep === 'kit') { const k = setupAns.kit || []; if (!k.includes('kb')) profile.kit.kb = []; if (!k.includes('db')) profile.kit.db = []; profile.kit.bands = k.includes('band') ? (profile.kit.bands.length ? profile.kit.bands : [10, 20, 30]) : []; persistProfile(); }
    if (setupStep === 'age') { const a = intNum($('setage').value); if (!okNum(a, 10, 99)) { $('setage').setAttribute('aria-invalid', 'true'); toast(T('Bitte ein Alter zwischen 10 und 99 eintragen – oder überspringen.', 'Please enter an age between 10 and 99 – or skip.')); return; } setupAns.age = a; profile.hr.max = Math.round(208 - 0.7 * a); persistProfile(); }
    if (setupStep === 'rest') { const r = intNum($('setrest').value); if (!okNum(r, 30, 120) || r >= profile.hr.max) { $('setrest').setAttribute('aria-invalid', 'true'); toast(T('Bitte einen Ruhepuls zwischen 30 und 120 eintragen.', 'Please enter a resting HR between 30 and 120.')); return; } profile.hr = { max: profile.hr.max, rest: r, z: hrZonesFrom(profile.hr.max, r) }; persistProfile(); }
    if (setupStep === 'race') {
      const r = { id: uid(), name: $('setrname').value.trim().slice(0, 60), date: $('setrdate').value, dist: $('setrdist').value, prio: 'A', goal: null, km: null };
      if (!r.name || !isDay(r.date) || r.date < localDay()) { toast(T('Bitte Name und ein Datum ab heute eintragen – oder „Kein Rennen“.', 'Please enter a name and a date from today – or “No race”.')); return; }
      if (validRace(r)) { races.push(r); persistRaces(); }
    }
    if (setupStep === 'done') { setupFinish(false); return; }
    setupNext();
  }
});
(() => { const sub = document.querySelector('#t-profil'); if (sub) sub.insertAdjacentHTML('afterend', `<button type="button" class="btn small" id="setupstart" style="margin:0 0 12px">${T('Einrichtung: Fragen von vorn', 'Setup: questions from the start')}</button>`); })();
$('setupstart').addEventListener('click', openSetup);
if (setupWanted()) setTimeout(() => { if (!document.querySelector('dialog[open]')) openSetup(); }, splashLeft() + 200);
else if (CHANGELOG.length && notesOpt.auto !== false && notesOpt.seen !== noteStamp(CHANGELOG[0])) setTimeout(() => { if (!document.querySelector('dialog[open]')) openNotes(false); }, splashLeft() + 300); renderMobility();
// Beim Öffnen immer die Startseite – außer ein Training läuft (dann direkt zum Timer). Tests können das abschalten.
if (sessionActive()) area = 'kraft'; else if (!window.__kbtNoStart) area = 'start';
safeRun(() => showArea(area, false), 'showArea');
if (/iPad|iPhone|iPod/.test(navigator.userAgent) || document.documentElement.dataset.os === 'ios') $('savefilehint').textContent = T('Öffnet „Teilen“ → „In Dateien sichern“', 'Opens “Share” → “Save to Files”');
else if (document.documentElement.dataset.os === 'android') $('savefilehint').textContent = T('Landet im Ordner „Downloads“', 'Goes to the “Downloads” folder');
if (restored) { toast(running ? T('Laufendes Training wiederhergestellt.', 'Running workout restored.') : T('Unterbrochenes Training wiederhergestellt.', 'Interrupted workout restored.')); if (running) keepAwake(true); }
setInterval(() => { tick(); routineTick(); }, 200);
try { navigator.storage?.persist?.().then(renderStorageInfo).catch(() => { }); } catch (e) { }
renderPreUpdate(); renderErrLog(); renderSyncAuto(); syncAutoSoon(1500);
if (loadIssues.length) toast(T('Ein Teil der gespeicherten Daten war unlesbar und wurde separat aufbewahrt. Bitte Backup prüfen.', 'Some of the stored data was unreadable and has been kept separately. Please check your backup.'));
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) toast(T('App aktualisiert – deine Daten sind unverändert.', 'App updated – your data is unchanged.')); });
  navigator.serviceWorker.register('./sw.js').catch(() => { });
}
$('preupdate').addEventListener('click', () => { const b = load(PRE_UPDATE_KEY, null); if (isObj(b) && typeof b.json === 'string') download(`tagwerk-sicherung-vor-update-${localDay(new Date(b.savedAt || Date.now()))}.json`, b.json, 'application/json'); });
