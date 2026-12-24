// Notation-only interaction smoke tests against the real app modules.
import { loadApp, APP_MODULES } from './test-harness.js';
import { readFileSync as _rf } from 'fs';

let pass = 0;
let fail = 0;
function assert(cond, message) {
  if (cond) { pass++; }
  else { console.error(`FAIL: ${message}`); fail++; }
}
function assertEq(actual, expected, message) {
  if (actual === expected) { pass++; }
  else { console.error(`FAIL: ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); fail++; }
}

const buildSrc = _rf(new URL('./build.js', import.meta.url), 'utf8');
const buildMods = buildSrc
  .slice(buildSrc.indexOf('const modules = ['), buildSrc.indexOf('];', buildSrc.indexOf('const modules = [')))
  .split('\n').map(line => line.match(/'([^']+)'/)).filter(Boolean).map(match => match[1]);
assertEq(APP_MODULES.length, buildMods.length, 'harness loads the same module count as build.js');
APP_MODULES.forEach((module, i) => assertEq(module, buildMods[i], `harness module ${i} matches build.js`));

const A = loadApp();
const { APP, SCORE, RENDER, AUDIO, UI, _require, pushUndo, undo, redo, _ACTION_MAP,
  toggleTuplet, insertNoteByName, changePitchOfSelected, findNearestNoteIndex,
  yToPitchAccurate, getMeasureBySI,
  copySelection, cutSelection, pasteClipboard, selectAllNotes } = A;

globalThis.window = A.window;
globalThis.document = A.document;
globalThis.localStorage = A.window.localStorage;

assert(APP && SCORE, 'app and score model load');
assert(typeof _ACTION_MAP === 'object', 'action registry is available');
assert(typeof pushUndo === 'function', 'undo stack API is available');
assert(typeof undo === 'function', 'undo is available');
assert(typeof redo === 'function', 'redo is available');

// Visual consistency is checked by the source audit below rather than inline DOM styles.
assert(typeof A.document.querySelector === 'function', 'document supports visual consistency audit');

const score = SCORE.createScore({
  title: 'Smoke Test',
  instruments: ['Piano'],
  ks: 0,
  ts: { num: 4, den: 4 }
});
SCORE.adoptScore(score, { clearHistory: true });
assert(APP.score?.parts?.length === 1, 'notation score can be installed');
assertEq(APP.score.parts[0].staves[0].measures.length, 1, 'new score starts with one measure');

APP.inputMode = true;
try {
  _require({ forbid: ['marking'] });
  pass++;
} catch (e) {
  fail++;
  console.error(`FAIL: input mode guard unexpectedly threw: ${e.message}`);
}
APP.inputMode = false;

APP.markingMode = 'tie';
try {
  _require({ forbid: ['marking'] });
  fail++;
  console.error('FAIL: marking guard did not reject active marking');
} catch (e) {
  assertEq(e.message, 'Complete or cancel current marking first', 'marking guard message');
}
APP.markingMode = null;

pushUndo();
assertEq(APP.undoStack.length, 1, 'undo captures a score change');
undo();
redo();
assert(APP.score != null, 'undo/redo leaves a valid score');

// Direct manipulation / range helpers.
const measure = getMeasureBySI?.(0, 0);
if (measure && typeof findNearestNoteIndex === 'function') {
  const sl = { mi: 0, si: 0, x: 100, w: 300 };
  assertEq(findNearestNoteIndex(100, sl), 0, 'range drag resolves the first note near measure start');
  APP.selectedMeasure = 0;
  APP.selectedStaff = 0;
}

const directScore = SCORE.createScore({ title: 'Direct Manipulation', instruments: ['Piano'], ks: 0, ts: { num: 4, den: 4 } });
SCORE.adoptScore(directScore, { clearHistory: true });
APP.selectedMeasure = 0;
APP.selectedStaff = 0;
APP.selectedNoteIdx = -1;
APP.selStartIdx = -1;
APP.inputMode = true;
APP.curDur = 'q';
APP.curDot = false;
APP.curAcc = null;
APP.curRest = false;

insertNoteByName('C');
assert(APP.curOctave === 4 || typeof APP.curOctave === 'number', 'pitch insertion keeps a valid octave');

const noPitchMeasure = APP.score.parts[0].staves[0].measures[0];
const enteredIndex = noPitchMeasure.notes.findIndex(n => n.type === 'note');
assert(enteredIndex >= 0, 'note-name insertion creates a score entry');

APP.selectedNoteIdx = enteredIndex;
const beforePitch = noPitchMeasure.notes[enteredIndex]?.pitch;
changePitchOfSelected('D');
const afterPitch = noPitchMeasure.notes[enteredIndex]?.pitch;
assert(beforePitch !== undefined && afterPitch !== undefined && afterPitch !== beforePitch, 'selected pitch changes to a new D pitch');

// Triplet entry preserves the 3-note group and exits pending state after 3 entries.
APP.inputMode = true;
APP.curDur = '8';
APP.curDot = false;
APP.curAcc = null;
APP.curRest = false;
APP.curTuplet = null;
APP.tupletPending = 0;
toggleTuplet(3, 2);
assert(APP.curTuplet?.num === 3 && APP.curTuplet?.den === 2, 'triplet toggle activates 3:2 mode');
assertEq(APP.tupletPending, 3, 'triplet starts with three pending notes');
insertNoteByName('C');
insertNoteByName('D');
insertNoteByName('E');
const tripletMeasure = APP.score.parts[0].staves[0].measures[0];
const tripletNotes = tripletMeasure.notes.filter(n => n.type === 'note' && n.tuplet?.num === 3);
assert(tripletNotes.length >= 3, 'three sequential entries carry triplet metadata');
assertEq(APP.tupletPending, 0, 'triplet countdown reaches zero after the group');

// Copy / cut / paste / range selection state.
APP.selStartIdx = 0;
APP.selectedNoteIdx = Math.min(2, tripletMeasure.notes.length - 1);
copySelection();
assert(APP.clipboard?.type === 'notes' || APP.clipboard?.type === 'note', 'range or note copy populates the clipboard');

const beforeCutCount = tripletMeasure.notes.length;
cutSelection();
assert(tripletMeasure.notes.length <= beforeCutCount, 'cut removes or replaces the selected range');

pasteClipboard();
assert(tripletMeasure.notes.length >= beforeCutCount, 'paste restores copied notes into the measure');

selectAllNotes();
assert(APP.selStartIdx === 0 && APP.selectedNoteIdx === tripletMeasure.notes.length - 1, 'select all marks the full note range');

// Startup modal / blank-canvas regressions.
const realRenderScore = RENDER.renderScore;
let renderCalls = 0;
RENDER.renderScore = () => { renderCalls++; };

assert(document.getElementById('btn-rest')?.dataset.action === 'insertRest', 'rest button has btn-rest id');

localStorage.removeItem('pauta_welcome_seen');
UI.makeModal('<div id="existing-modal">Existing dialog</div>');
AUDIO.showWelcomeModal();
assert(!!document.getElementById('existing-modal'), 'welcome does not clobber an existing modal');
assert(!document.getElementById('pauta-welcome-name'), 'welcome does not stack over an existing modal');
UI.closeModal();

localStorage.removeItem('pauta_welcome_seen');
AUDIO.showWelcomeModal();
const welcomeInput = document.getElementById('pauta-welcome-name');
const welcomeStart = document.getElementById('pauta-welcome-go');
assert(!!welcomeInput && !!welcomeStart, 'welcome modal renders name field and Start button');
if (welcomeInput) welcomeInput.value = '';
welcomeStart?.click();
assertEq(localStorage.getItem('pauta_welcome_seen'), '1', 'dismissing welcome with empty name marks it seen');
assert(!document.querySelector('.modal-overlay'), 'welcome closes after Start');

renderCalls = 0;
UI.makeModal('<div id="temp-modal">Temporary dialog</div>');
UI.closeModal();
assertEq(renderCalls, 1, 'closing a modal renders the default score when no score SVG exists');

const scoreSvg = document.getElementById('score-svg');
const fakeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
scoreSvg?.appendChild(fakeSvg);
UI.makeModal('<div id="temp-modal-2">Temporary dialog 2</div>');
UI.closeModal();
assertEq(renderCalls, 1, 'closing a modal does not re-render when score SVG already exists');
fakeSvg.remove();

const mainCss = _rf(new URL('./src/styles/main.css', import.meta.url), 'utf8');
const designSystemCssSource = _rf(new URL('./src/design-system.css', import.meta.url), 'utf8');
assert(!/#palette-body\s*>\s*div:last-child/.test(mainCss), 'palette action row is not hidden by CSS');
assert(/#toast\s*\{[^}]*bottom:56px/.test(mainCss), 'note-input toast sits near the bottom of the screen');

const unguardedWarnings = buildMods.flatMap(name => {
  const source = _rf(new URL(`./src/${name}`, import.meta.url), 'utf8');
  return source.split('\n').filter(line => line.includes('console.warn') && !line.includes('DEBUG'));
});
assertEq(unguardedWarnings.length, 0, 'all console warnings are DEBUG-guarded');

const diagnosticPatterns = ['console.error', 'console.warn'];
const unguardedDiagnostics = buildMods.flatMap(name => {
  const source = _rf(new URL(`./src/${name}`, import.meta.url), 'utf8');
  return source.split('\n').filter(line =>
    diagnosticPatterns.some(pattern => line.includes(pattern)) &&
    !line.includes('DEBUG')
  );
});
assertEq(unguardedDiagnostics.length, 0, 'all console diagnostics are DEBUG-guarded');

const instrumentsCssSource = _rf(new URL('./src/instruments.js', import.meta.url), 'utf8');
assert(instrumentsCssSource.includes("|| 'var(--pauta-text)'"), 'Boomwhacker fallback uses a design token');

const renderingSource = _rf(new URL('./src/rendering.js', import.meta.url), 'utf8');
const playbackSource = _rf(new URL('./src/playback.js', import.meta.url), 'utf8');
assert(renderingSource.includes('class="modal-btn primary"'), 'render failure reload uses a standard primary button');
assert(!renderingSource.includes('border-radius:8px'), 'render failure has no 8px anti-pattern radius');

const uiSource = _rf(new URL('./src/ui.js', import.meta.url), 'utf8');
assert(uiSource.includes('class="modal-btn primary" style="margin-top:18px">Retry'), 'library retry uses a standard primary button');
assert(uiSource.includes('id="nd-more-hint"'), 'New Score Selected parts has a scroll-more hint');

// Overflowing palette controls stay discoverable via explicit scroll affordances.
assert(document.getElementById('palette-scroll-left')?.dataset.action === 'scrollPaletteLeft', 'palette has left scroll control');
assert(document.getElementById('palette-scroll-right')?.dataset.action === 'scrollPaletteRight', 'palette has right scroll control');
assert(typeof _ACTION_MAP.scrollPaletteLeft === 'function', 'left palette scroll action is registered');
assert(typeof _ACTION_MAP.scrollPaletteRight === 'function', 'right palette scroll action is registered');
assert(/\.palette-scroll\[hidden\]/.test(mainCss), 'palette scroll controls have explicit hidden styling');
assert(/#palette\.collapsed \.palette-scroll/.test(mainCss), 'palette scroll controls hide when palette is collapsed');
assert(/@media \(max-width: 600px\)[\s\S]*\.palette-scroll \{[\s\S]*width:32px/.test(mainCss), 'narrow palette scroll controls expand for touch');
assert(/@media \(max-width: 600px\)[\s\S]*\.new-score-setup \{[\s\S]*grid-template-columns:0 minmax\(0,1fr\) 0/.test(mainCss), 'narrow New Score wizard uses a single instrument column');
assert(/@media \(max-width: 600px\)[\s\S]*\.new-score-categories,[\s\S]*display:none/.test(mainCss), 'narrow New Score hides secondary category rail');

// New Score wizard layout: identity fields are side-by-side and scroll containers clip correctly.
assert(/\.new-score-identity\s*\{[^}]*display:flex/.test(mainCss), 'New Score identity uses a flex row');
assert(mainCss.includes('.nd-identity-field'), 'New Score identity fields use shared field wrappers');
assert(/\.new-score-selected\s*\{[^}]*display:flex;[^}]*flex-direction:column/.test(mainCss), 'selected column is a flex column');
assert(!/new-score-selected-list\{height:220px/.test(mainCss), 'selected list has no fixed 220px height');
assert(/\.new-score-selected-list\{flex:1;min-height:0/.test(mainCss), 'selected list flexes to fit its column');
assert(mainCss.includes('.new-score-selected-more.visible{display:flex}'), 'Selected parts scroll hint has a visible state');
// Command palette modal is widened to fit its 680px content.
assert(/\.pauta-modal:has\(\.command-palette\)\{width:min\(680px,92vw\)/.test(mainCss), 'command palette modal is widened to fit its content');
// Menu buttons hide only below 760px (not 820px) so they stay available on compact laptops.
const m820 = mainCss.match(/@media \(max-width: 820px\) \{[\s\S]*?\n\}/);
assert(!m820 || !m820[0].includes('.toolbar-notation .btn-top:not(#btn-input-mode)'), '820px block does not hide notation menu buttons');
assert(/@media \(max-width: 760px\) \{[\s\S]*\.toolbar-notation \.btn-top:not\(#btn-input-mode\)/.test(mainCss), 'menu buttons hide below 760px');

const indexSource = _rf(new URL('./src/index.html', import.meta.url), 'utf8');
assert(!indexSource.includes('border-radius:7px'), 'editor markup has no inline 7px radius');
assert((indexSource.match(/border-radius:var\(--pauta-radius-sm\)/g) || []).length >= 2, 'visible editor controls use the radius token');
assert(indexSource.includes('role="region" aria-label="Notation score canvas"'), 'score canvas is a labeled region');
assert(indexSource.includes('aria-label="Search notation elements"'), 'notation search has an accessible label');

const uiAccessibilitySource = _rf(new URL('./src/ui.js', import.meta.url), 'utf8');
assert(uiAccessibilitySource.includes('aria-label="Search instruments"'), 'New Score instrument search has an accessible label');

// All style-bearing sources use design tokens; raw anti-pattern values are gone.
const antiPatternList = [
  'border-radius:5px', 'border-radius:7px', 'border-radius:8px',
  'padding:10px', 'font-size:13px',
  'var(--pauta-radius-sm,6px)', 'var(--pauta-radius-sm, 6px)',
  'var(--pauta-primary, #b84f57)', 'var(--danger,#d70015)',
  'var(--pauta-border, #d0d5dd)', 'var(--bg-score-area, #e8e8e8)'
];
const styleSources = [mainCss, designSystemCssSource, indexSource, uiSource, playbackSource, renderingSource];
for (const src of styleSources) {
  for (const pat of antiPatternList) {
    assert(!src.includes(pat), `no anti-pattern "${pat}" in style source`);
  }
}

const paletteBody = document.getElementById('palette-body');
const scrollLeftBtn = document.getElementById('palette-scroll-left');
const scrollRightBtn = document.getElementById('palette-scroll-right');
Object.defineProperty(paletteBody, 'clientWidth', { configurable: true, value: 400 });
Object.defineProperty(paletteBody, 'scrollWidth', { configurable: true, value: 1000 });
paletteBody.scrollLeft = 0;
UI.updatePaletteScroll();
assert(scrollLeftBtn.hidden && !scrollRightBtn.hidden, 'palette shows only the forward scroll control at the start');
paletteBody.scrollLeft = 600;
UI.updatePaletteScroll();
assert(!scrollLeftBtn.hidden && scrollRightBtn.hidden, 'palette shows only the back scroll control at the end');
scrollLeftBtn.hidden = false;
scrollRightBtn.hidden = false;
paletteBody.scrollLeft = 0;
_ACTION_MAP.scrollPaletteRight();
assertEq(paletteBody.scrollLeft, 320, 'right scroll action advances one viewport');
assert(!scrollLeftBtn.hidden && !scrollRightBtn.hidden, 'palette shows both scroll controls in the middle');

RENDER.renderScore = realRenderScore;

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
