const LS = { getItem: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, removeItem: k => { try { localStorage.removeItem(k); } catch (e) {} } };
const DEBUG = false;
function debugLog(...args) { if (DEBUG) console.log(...args); }
(function(){
  // ── Event Bus ──────────────────────────────────────────────────
  /** @type {{_listeners: Object<string, Function[]>}} */
  const BUS = {
    _listeners: {},
    /** @param {string} event @param {Function} fn */
    on(event, fn) { (this._listeners[event] ??= []).push(fn); },
    /** @param {string} event @param {*} data */
    emit(event, data) { (this._listeners[event] ?? []).forEach(fn => fn(data)); },
    /** @param {string} event @param {Function} fn */
    off(event, fn) { const arr = this._listeners[event]; if (arr) this._listeners[event] = arr.filter(f => f !== fn); },
  };
  // Make BUS available globally for modules that need it
  window.BUS = BUS;
// ================================================================
//  Pauta — MuseScore-compatible notation editor for iPadOS
//  Supports: .mscz / .mscx open + save, note input, playback
//  v0.28.0 — Invariant checks, annotation audit, mode guards,
//            debug overlay, JSDoc types, scale generator
// ================================================================
//
//  ARCHITECTURE MAP (single-file, top → bottom)
//  ─────────────────────────────────────────────────────
//  1. APP state            — global UI + session state
//  2. Score model          — createScore, repair, validate, MSCX I/O
//     └> SCORE namespace   — score model public API
//     └> THEORY namespace  — pitch/duration/key helpers
//  3. Rendering            — VexFlow layout, SVG overlays
//     └> RENDER namespace  — rendering public API
//  4. Input / controls     — touch, keyboard, palette, panels
//  5. Audio / playback     — MIDI, mic, practice mode
//     └> AUDIO namespace   — playback/undo/export public API
//  6. Exercise engine      — generators, session, scoring
//     └> EXERCISE namespace
//  7. File / boot          — load, save, autosave, boot
//     └> UI namespace      — UI helpers, modals, status bar
//
//  Rule: mutate score only through commitChange() so undo, repair,
//  validate, render, and autosave stay in sync.
//
//  Namespace pattern: each module defines a const (SCORE, THEORY,
//  RENDER, AUDIO, EXERCISE, UI) and assigns its public functions
//  to it after declaration. Cross-module calls use NS.fn() when
//  convenient; existing bare call sites continue to work.
// ================================================================

let VF; // assigned in bootApp() after VexFlow loads dynamically

// ═══════════════════════════════════════════════════════════════════
// MODULE 1: APP State & Configuration
// ═══════════════════════════════════════════════════════════════════
/** @type {{
  score: Score|null,
  selectedMeasure: number, selectedStaff: number, selectedNoteIdx: number,
  selStartIdx: number,
  inputMode: boolean, chordMode: boolean, markingMode: string|null,
  markingStart: ({mi:number, si:number, ni:number}|null),
  curDur: string, curDot: boolean, curRest: boolean, curAcc: string|null,
  curOctave: number, curVoice: number,
  lyricBold: boolean, lyricItalic: boolean, showTempoOnScore: boolean,
  curTuplet: ({num:number, den:number}|null), tupletPending: number, tupletGroupId: number,
  showNoteLabels: boolean, noteLabelMode: string,
  playing: boolean, tempo: number,
  undoStack: Array<{score:Score, ui:object}>, redoStack: Array<{score:Score, ui:object}>, _lastUndoFP: string,
  audioCtx: (AudioContext|null), staveLayout: Array, noteLayout: Array,
  playTimers: Array,
  countIn: boolean, metronome: boolean, metronomeSubdivision: string,
  clipboard: object|null,
  showMeasureNumbers: boolean, showMultiMeasureRests: boolean,
  zoom: number, continuousView: boolean,
  masterVolume: number, metronomeVolume: number
}} */
const APP = {
  score: null,
  selectedMeasure: 0,
  selectedStaff: 0,
  selectedNoteIdx: -1,
  selStartIdx: -1,
  inputMode: false,
  curDur: 'q',
  curDot: false,
  curRest: false,
  curAcc: null,
  curOctave: 4,
  markingMode: null,
  markingStart: null,
  eraserMode: false,
  lyricBold: false,
  lyricItalic: false,
  showTempoOnScore: true,
  chordMode: false,    // when true, next note adds to current note as a chord
  curVoice: 1,         // 1 or 2
  // ── Tuplet state ──────────────────────────────────────────────
  curTuplet: null,     // null | {num:3,den:2} — currently active tuplet ratio
  tupletPending: 0,    // how many more notes remain in the current tuplet group
  tupletGroupId: 0,    // increments each time a tuplet bracket is completed
  // ── Educational labels ────────────────────────────────────────
  showNoteLabels: false,   // toggle solfege labels on all notes
  noteLabelMode: 'solfege',

  playing: false,
  tempo: 120,
  undoStack: [],
  redoStack: [],
  _lastUndoFP: '',
  audioCtx: null,
  staveLayout: [],
  noteLayout: [],   // per-note hit regions for individual selection
  playTimers: [],
  _activeAudioNodes: [], // track oscillators/buffer sources for cleanup
  countIn: false,
  metronome: false,
  metronomeSubdivision: 'quarter', // 'quarter' | 'eighth' | 'triplet' | 'sixteenth'
  clipboard: null,
  showMeasureNumbers: false,
  showMultiMeasureRests: false,
  zoom: 1,
  continuousView: false,
  pageSize: 'letter',        // 'letter' | 'a4' | 'legal'
  pageOrientation: 'portrait', // 'portrait' | 'landscape'
  // ── Mixer (volume) settings ────────────────────────────────────
  masterVolume: 0.65,
  metronomeVolume: 1.0,
};

// ── Mode Validation ────────────────────────────────────────────────
/** Mode constraint rules — each returns { ok, msg } or null to skip. */
const MODE_RULES = [
  // Input mode and marking mode are mutually exclusive
  () => APP.inputMode && APP.markingMode ? { ok: false, msg: 'inputMode + markingMode' } : null,
  // Marking pending is mutually exclusive with note entry
  () => APP.markingMode && APP.inputMode ? { ok: false, msg: 'markingMode + inputMode' } : null,
  // Tuplet pending should have active tuplet
  () => APP.tupletPending > 0 && !APP.curTuplet ? { ok: false, msg: 'tupletPending > 0 but no curTuplet' } : null,
  // Eraser mode is mutually exclusive with editing modes
  () => APP.eraserMode && APP.inputMode ? { ok: false, msg: 'eraserMode + inputMode' } : null,
  () => APP.eraserMode && APP.markingMode ? { ok: false, msg: 'eraserMode + markingMode' } : null,
  () => APP.eraserMode && APP.chordMode ? { ok: false, msg: 'eraserMode + chordMode' } : null,
];

/** Check all mode rules and log warnings for violations. */
function _validateModeState() {
  for (const rule of MODE_RULES) {
    const result = rule();
    if (result && !result.ok) {
      if (DEBUG) console.warn('[Pauta Mode]', result.msg);
    }
  }
}

/**
 * Entry-point guard. Throws if any forbidden mode is active or any required mode is missing.
 * Use at the top of UI handlers that depend on specific mode state.
 *   _require({ require: ['selectedNote'], forbid: ['inputMode', 'markingMode'] });
 *
 * A name that matches no condition is a programming mistake and throws, so a
 * typo cannot silently disable a guard. Both short and full mode names are
 * accepted so call sites can read naturally.
 * @param {{require?:string[], forbid?:string[]}} opts
 */
function _require(opts = {}) {
  const require = opts.require || [];
  const forbid  = opts.forbid  || [];
  function die(msg) { throw new Error(msg); }
  const conditions = {
    selectedNote:      () => APP.selectedNoteIdx >= 0 || die('Select a note first'),
    selection:         () => APP.selectedMeasure >= 0 || die('Select a measure first'),
    score:             () => APP.score || die('No score open'),
    inputMode:         () => APP.inputMode || die('Enter note input mode first'),
    inputModeOff:      () => !APP.inputMode      || die('Exit input mode first'),
    markingModeOff:    () => !APP.markingMode    || die('Complete or cancel current marking first'),
  };
  const forbidName = {
    input: 'inputModeOff', inputmode: 'inputModeOff', inputmodeoff: 'inputModeOff',
    marking: 'markingModeOff', markingmode: 'markingModeOff', markingmodeoff: 'markingModeOff',
  };
  for (const key of require) {
    const cond = conditions[key];
    if (!cond) throw new Error(`_require: unknown requirement "${key}"`);
    cond();
  }
  for (const key of forbid) {
    const cond = conditions[forbidName[String(key).toLowerCase()]];
    if (!cond) throw new Error(`_require: unknown forbiddance "${key}"`);
    cond();
  }
}

// ═══════════════════════════════════════════════════════════════════
// MODULE 2: Score Foundation & Model
// ═══════════════════════════════════════════════════════════════════
// ── Score Foundation (Phase 1) ───────────────────────────────────
// Data contract version — bump when the score JSON shape changes.
const SCORE_FORMAT_VERSION = 1;

/**
 * @typedef {{startMi:number, startNi:number, endMi:number, endNi:number, si:number}} SlurEntry
 * @typedef {{type:string, startMi:number, startNi:number, endMi:number, endNi:number, si:number}} HairpinEntry
 * @typedef {{mi:number, text:string}} StaffTextEntry
 * @typedef {{mi:number, label:string}} RehearsalMarkEntry
 * @typedef {{pitch:number, accidental:string|null}} ExtraPitch

 * @typedef {Object} Note
 * @property {'note'|'rest'} type
 * @property {string} duration  - 'w'|'h'|'q'|'8'|'16'|'32'|'64'
 * @property {number} [pitch]   - MIDI note number (12–120), required for notes
 * @property {number} dots
 * @property {number} voice     - 1 or 2
 * @property {string|null} [accidental]
 * @property {Array<{pitch:number, accidental:string|null}>} [extraPitches] - chord tones
 * @property {boolean} [tieToNext]
 * @property {string|null} [articulation]
 * @property {string|null} [fingering]
 * @property {string|null} [dynamic]
 * @property {string|null} [lyric]
 * @property {string|null} [chordSymbol]
 * @property {string|null} [woodwindFingering]
 * @property {number|null} [stringNum]
 * @property {string|null} [notehead]
 *
 * @typedef {Object} Measure
 * @property {number|null} timeSigNum
 * @property {number|null} timeSigDen
 * @property {number|null} keySig
 * @property {boolean} lineBreak
 * @property {Note[]} notes
 * @property {string} [barline]
 * @property {boolean} [pickup]
 *
 * @typedef {Object} Stave
 * @property {string} clef
 * @property {Measure[]} measures
 *
 * @typedef {Object} Part
 * @property {string} name
 * @property {string} instrument
 * @property {string} osc
 * @property {Stave[]} staves
 * @property {number} [volume]
 * @property {boolean} [muted]
 *
 * @typedef {Object} Score
 * @property {string} title
 * @property {string} composer
 * @property {number} scoreVersion
 * @property {Part[]} parts
 * @property {Array<{si:number, startMi:number, startNi:number, endMi:number, endNi:number}>} slurs
 * @property {Array<{type:string, si:number, startMi:number, startNi:number, endMi:number, endNi:number}>} hairpins
 * @property {Array<{mi:number, label:string}>} rehearsalMarks
 * @property {Array<{mi:number, text:string}>} staffTexts
 * @property {Array<{id:string, title:string, range:{startMi:number, endMi:number}, hidden:string[], hints:{showFirstNote:boolean}}>} assignments
 * @property {Object<string, {answers:Array, submitted:boolean}>} studentAnswers
 * @property {boolean} [showMeasureNumbers]
 * @property {boolean} [showMultiMeasureRests]
 */

const VALID_DURATIONS = new Set(['w', 'h', 'q', '8', '16', '32', '64']);

// Score-level lists whose items reference measure indices (mi / startMi / endMi).
const SCORE_MEASURE_REF_RULES = [
  { key: 'slurs',          range: true,  start: 'startMi', end: 'endMi' },
  { key: 'hairpins',       range: true,  start: 'startMi', end: 'endMi' },
  { key: 'rehearsalMarks', range: false, field: 'mi' },
  { key: 'staffTexts',     range: false, field: 'mi' },
];

// Score-level lists whose items reference a global stave index (si).
const SCORE_STAFF_REF_KEYS = ['slurs', 'hairpins'];

// ── UI Difficulty Profiles ────────────────────────────────────────
function updatePaletteScroll() {
  const body = document.getElementById('palette-body');
  if (!body) return;
  const max = Math.max(0, body.scrollWidth - body.clientWidth);
  const left = document.getElementById('palette-scroll-left');
  const right = document.getElementById('palette-scroll-right');
  if (left) left.hidden = max <= 1 || body.scrollLeft <= 2;
  if (right) right.hidden = max <= 1 || body.scrollLeft >= max - 2;
}

function scrollPalette(direction) {
  const body = document.getElementById('palette-body');
  if (!body) return;
  const max = Math.max(0, body.scrollWidth - body.clientWidth);
  const step = Math.max(220, Math.round(body.clientWidth * 0.8));
  body.scrollLeft = Math.max(0, Math.min(max, body.scrollLeft + direction * step));
  updatePaletteScroll();
}

function togglePalette() {
  const pal = document.getElementById('palette');
  if (!pal) return;
  pal.classList.toggle('collapsed');
  const collapsed = pal.classList.contains('collapsed');
  const lbl = document.getElementById('palette-toggle-label');
  if (lbl) lbl.textContent = collapsed ? 'Show' : 'Palette';
  updatePaletteScroll();
  try { LS.setItem('pauta_palette_collapsed', collapsed ? '1' : ''); } catch(e) { if (DEBUG) console.warn('[Pauta]', e.message); }
}

function setPaletteLayout(layout) {
  const pal = document.getElementById('palette');
  if (!pal) return;
  pal.classList.remove('compact', 'full');
  if (layout === 'compact') pal.classList.add('compact');
  if (layout === 'full') pal.classList.add('full');
  if (layout === 'hidden') pal.classList.add('collapsed');
  else pal.classList.remove('collapsed');
  const lbl = document.getElementById('palette-toggle-label');
  if (lbl) lbl.textContent = layout === 'hidden' ? 'Show' : 'Palette';
  updatePaletteScroll();
  try {
    LS.setItem('pauta_palette_layout', layout);
    LS.setItem('pauta_palette_collapsed', layout === 'hidden' ? '1' : '');
  } catch(e) { if (DEBUG) console.warn('[Pauta]', e.message); }
}

function showPaletteMenu(btn) {
  const pal = document.getElementById('palette');
  const compact = pal?.classList.contains('compact');
  const hidden = pal?.classList.contains('collapsed');
  showDropdown(btn, [
    {label:`${hidden ? '' : '✓ '}Full palette`, fn:() => setPaletteLayout('full')},
    {label:`${compact ? '✓ ' : ''}Compact palette`, fn:() => setPaletteLayout('compact')},
    {label:`${hidden ? '✓ ' : ''}Hide palette`, fn:() => setPaletteLayout('hidden')},
  ]);
}
