/**
 * @namespace SCORE
 * Score model: create, mutate, repair, validate, MSCX I/O.
 * Provides: createScore, addInstrumentToScore, removeInstrumentFromScore, mkNote, mkRest,
 * emptyMeasure, repairScore, validateScore, adoptScore, commitChange,
 * parseMSCX, parseMusicXML, exportMSCX, exportMSCXFromScore.
 */
const SCORE = {};

function createScore(opts={}) {
  const ts         = opts.ts          || {num:4,den:4};
  const ks         = opts.ks          || 0;
  const instrNames = opts.instruments || ['Piano'];

  const parts = [];
  instrNames.forEach(instrName => {
    const instr = instrByName(instrName);
    parts.push({
      name: _nextPartName({parts}, instr.name), instrument: instr.name, osc: instr.osc,
      staves: instr.staves.map(clef => ({
        clef,
        measures: [{timeSigNum:ts.num, timeSigDen:ts.den, keySig:ks, lineBreak:false, notes:[mkRest('w')]}]
      }))
    });
  });
  return {title: opts.title||'Untitled Score', composer: opts.composer||'',
          scoreVersion: SCORE_FORMAT_VERSION,
          slurs:[], hairpins:[], rehearsalMarks:[], staffTexts:[],
          parts};
}
// Global stave index of the first stave owned by part `partIdx`.
function _firstSIOfPart(score, partIdx) {
  return score.parts
    .slice(0, partIdx)
    .reduce((sum, p) => sum + (p.staves || []).length, 0);
}

// Part index owning a global stave index, or -1 when si is out of range.
function _partIndexForSI(score, si) {
  if (!Number.isInteger(si) || si < 0) return -1;
  let idx = 0;
  for (let pi = 0; pi < score.parts.length; pi++) {
    const count = (score.parts[pi].staves || []).length;
    if (si < idx + count) return pi;
    idx += count;
  }
  return -1;
}

// Nudge every si annotation at or past `firstSi` by `delta`.
// `si` is global, so inserting/removing staves mid-score renumbers the rest.
function _shiftStaffRefs(score, firstSi, delta) {
  if (!delta) return;
  for (const key of SCORE_STAFF_REF_KEYS) {
    const arr = score[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (item && typeof item.si === 'number' && item.si >= firstSi) item.si += delta;
    }
  }
}

// Display name for a new part, disambiguating repeats: Violin, Violin (2), …
function _nextPartName(score, instrName) {
  const used = (score.parts || []).filter(p => (p.instrument || p.name) === instrName).length;
  return used === 0 ? instrName : `${instrName} (${used + 1})`;
}

/**
 * Add a new instrument part to a score.
 * @param {Score} score
 * @param {string} instrName
 * @param {{position?: 'below'|'above', refStaff?: number|null}} [opts]
 *   'below' (default) appends to the end. 'above' inserts directly above the
 *   part owning `refStaff` (defaults to APP.selectedStaff) and falls back to
 *   appending when that staff cannot be resolved.
 * @returns {Part|null} the new part, or null if the instrument is unknown
 */
function addInstrumentToScore(score, instrName, opts = {}) {
  const instr = instrByName(instrName);
  if (!instr || !Array.isArray(score?.parts) || !score.parts.length) return null;
  const refS = firstStave(score);
  if (!refS) return null;
  const nM   = refS.measures.length;
  // Mirror the reference stave's signature layout measure for measure, so a
  // new part stays aligned with mid-score time/key changes and a pickup.
  // `null` means "unchanged here" and is preserved rather than defaulted.
  const part = {
    name: _nextPartName(score, instr.name), instrument: instr.name, osc: instr.osc,
    staves: instr.staves.map(clef => ({
      clef,
      measures: Array.from({length: nM}, (_, mi) => {
        const ref = refS.measures[mi] || {};
        const measure = {
          timeSigNum: ref.timeSigNum ?? (mi === 0 ? 4 : null),
          timeSigDen: ref.timeSigDen ?? (mi === 0 ? 4 : null),
          keySig:     ref.keySig     ?? (mi === 0 ? 0 : null),
          lineBreak:  ref.lineBreak === true,
          notes: [mkRest('w')]
        };
        if (ref.pickup) measure.pickup = { ...ref.pickup };
        return measure;
      })
    }))
  };

  const { position = 'below', refStaff = null } = opts;
  let insertAt = score.parts.length;
  if (position === 'above') {
    const owner = _partIndexForSI(score, refStaff ?? APP.selectedStaff);
    if (owner !== -1) insertAt = owner;
  }

  if (insertAt >= score.parts.length) {
    score.parts.push(part);
    return part;
  }
  // Existing staves from here down shift right by the new part's stave count.
  _shiftStaffRefs(score, _firstSIOfPart(score, insertAt), part.staves.length);
  if (typeof APP.selectedStaff === 'number' && APP.selectedStaff >= _firstSIOfPart(score, insertAt)) {
    APP.selectedStaff += part.staves.length;
  }
  score.parts.splice(insertAt, 0, part);
  return part;
}

// Remove a part by index. Refuses to remove the last remaining part.
// Drops annotations on the removed staves, shifts the rest past the gap, and
// remaps the active staff selection. Returns true when the score changed.
/** @param {Score} score @param {number} partIdx @returns {boolean} */
function removeInstrumentFromScore(score, partIdx) {
  if (!score || !Array.isArray(score.parts)) return false;
  if (!Number.isInteger(partIdx) || partIdx < 0 || partIdx >= score.parts.length) return false;
  if (score.parts.length <= 1) return false;

  const removedStaves = (score.parts[partIdx].staves || []).length;
  const firstSi = _firstSIOfPart(score, partIdx);
  score.parts.splice(partIdx, 1);

  for (const key of SCORE_STAFF_REF_KEYS) {
    const arr = score[key];
    if (!Array.isArray(arr)) continue;
    score[key] = arr
      .filter(item => typeof item.si !== 'number'
        || item.si < firstSi
        || item.si >= firstSi + removedStaves)
      .map(item => (typeof item.si === 'number' && item.si > firstSi)
        ? { ...item, si: item.si - removedStaves }
        : item);
  }

  if (typeof APP.selectedStaff === 'number') {
    if (APP.selectedStaff >= firstSi && APP.selectedStaff < firstSi + removedStaves) {
      APP.selectedStaff = Math.max(0, firstSi - 1);
    } else if (APP.selectedStaff >= firstSi + removedStaves) {
      APP.selectedStaff -= removedStaves;
    }
  }
  return true;
}
/** @param {number} pitch @param {string} dur @param {number} [dots] @param {string|null} [acc] @param {number} [voice] @returns {Note} */
function mkNote(pitch, dur, dots=0, acc=null, voice=1) {
  return {type:'note', pitch, duration:dur, dots, accidental:acc, voice, extraPitches:[]};
}
/** @param {string} dur @param {number} [dots] @param {number} [voice] @returns {Note} */
function mkRest(dur, dots=0, voice=1) {
  return {type:'rest', duration:dur, dots, voice};
}
/** @returns {Measure} */
function emptyMeasure() {
  return {timeSigNum:null, timeSigDen:null, keySig:null, lineBreak:false, notes:[mkRest('w')]};
}

// ── Score-wide signature changes ─────────────────────────────────
// Time and key signatures are score-wide in effect but stored per stave,
// and the renderer reads each stave's own measure (see rendering.js).
// A change therefore has to reach every stave of every part, or the
// staves visibly disagree. These live in the model rather than ui.js so
// the cross-stave guarantee is testable and reusable.

/**
 * Set the time signature at measure `mi` on every stave in the score.
 * @returns {Stave[]} the staves whose existing content no longer fits, so
 *   the caller can warn once per measure instead of once per stave.
 */
function setTimeSig(score, mi, num, den) {
  const over = [];
  for (const part of score?.parts || []) {
    for (const stave of part.staves || []) {
      const m = stave.measures?.[mi];
      if (!m) continue;
      m.timeSigNum = num;
      m.timeSigDen = den;
      const cap     = num * (4 / den);
      const isEmpty = isWholeRestPlaceholder(m.notes);
      const used    = isEmpty ? 0 : beatsUsed(m.notes);
      if (used > cap + 0.001) over.push(stave);
    }
  }
  return over;
}

/** Set the key signature at measure `mi` on every stave in the score. */
function setKeySig(score, mi, ks) {
  for (const part of score?.parts || []) {
    for (const stave of part.staves || []) {
      const m = stave.measures?.[mi];
      if (m) m.keySig = ks;
    }
  }
}

/** Navigation markers. These describe the score, not an individual stave. */
const MARKER_KEYS = ['segno', 'coda', 'fine', 'dc', 'ds'];

/**
 * How each marker is spelled in .mscx, so export and import agree on one
 * contract instead of drifting. MuseScore writes these as Marker elements
 * for where-to-play anchors and as Jump elements for the D.C./D.S. family;
 * the system break is a LayoutBreak.
 */
const MARKER_MSCX = {
  segno: { tag: 'Marker', subtype: 'segno' },
  coda:  { tag: 'Marker', subtype: 'coda' },
  fine:  { tag: 'Marker', subtype: 'fine' },
  dc:    { tag: 'Jump',   subtype: 'dc_al_fine' },
  ds:    { tag: 'Jump',   subtype: 'ds_al_fine' },
};

/** LayoutBreak subtypes that mean "start a new system here". */
const LAYOUT_BREAK_MSCX = ['system', 'system-break'];

/**
 * Barline type as the model stores it and as .mscx spells it, so export
 * and import share one contract. 'single' maps to 'normal' rather than
 * being left out: clicking "Normal barline" stores an explicit value, and
 * a round trip should keep it rather than quietly turn it into an absent
 * one. The reverse table accepts both separator spellings.
 */
const BARLINE_MSCX = {
  single:       'normal',
  double:       'double',
  end:          'end',
  repeat_begin: 'start-repeat',
  repeat_end:   'end-repeat',
  repeat_both:  'startend-repeat',
};

const BARLINE_FROM_MSCX = Object.fromEntries(
  Object.entries(BARLINE_MSCX).map(([mine, theirs]) => [theirs, mine])
);

/**
 * MuseScore spells clefs as short codes, not as the readable names Pauta
 * uses. Export maps to the code and import maps back, so a saved file keeps
 * its clef instead of every staff collapsing to treble.
 */
const CLEF_TO_MSCX = { treble:'G', bass:'F', alto:'C3', tenor:'C4', percussion:'percussion' };
function clefFromMSCX(code) {
  const c = (code || '').trim().toLowerCase();
  if (c.includes('percussion')) return 'percussion';
  if (c === 'f' || c.startsWith('f') || c.includes('bass')) return 'bass';
  // C-clefs carry their line: C3 is alto and C4 is tenor, the same codes
  // CLEF_TO_MSCX writes back out. Collapsing every C-clef to alto turned
  // imported tenor staves into alto.
  if (c.startsWith('c4')) return 'tenor';
  if (c.startsWith('c')) return 'alto';
  return 'treble';
}

/**
 * The instrument a part is written for, as MuseScore needs it: a sound id,
 * an instrumentId and a General-MIDI program. MuseScore looks these up to
 * pick the playback sound; an id it does not know still opens the file with
 * a default sound, so the piano entry is a safe fallback.
 */
const MSCX_INSTRUMENT = {
  'Sopranino Recorder':   ['sopranino-recorder', 'wind.flutes.recorder.sopranino', 74],
  'Soprano Recorder':     ['soprano-recorder',   'wind.flutes.recorder',           74],
  'Alto Recorder':        ['alto-recorder',      'wind.flutes.recorder.alto',      74],
  'Tenor Recorder':       ['tenor-recorder',     'wind.flutes.recorder.tenor',     74],
  'Bass Recorder':        ['bass-recorder',      'wind.flutes.recorder.bass',      74],
  'Great Bass Recorder':  ['greatbass-recorder', 'wind.flutes.recorder.greatbass', 74],
  'Trumpet':              ['trumpet',     'brass.trumpet',  56],
  'French Horn':          ['french-horn', 'brass.horn',     60],
  'Trombone':             ['trombone',    'brass.trombone', 57],
  'Euphonium':            ['euphonium',   'brass.euphonium',57],
  'Tuba':                 ['tuba',        'brass.tuba',     58],
  'Flute':                ['flute',       'wind.flutes.flute', 73],
  'Oboe':                 ['oboe',        'wind.reed.oboe',    68],
  'Clarinet':             ['clarinet',    'wind.reed.clarinet',71],
  'Alto Sax':             ['alto-sax',    'wind.reed.saxophone.alto', 65],
  'Tenor Sax':            ['tenor-sax',   'wind.reed.saxophone.tenor',66],
  'Bassoon':              ['bassoon',     'wind.reed.bassoon', 70],
  'Soprano':              ['soprano',        'vocal.solo.soprano', 52],
  'Mezzo-Soprano':        ['mezzo-soprano',  'vocal.solo.mezzo',   52],
  'Alto':                 ['alto',           'vocal.solo.alto',    52],
  'Tenor':                ['tenor',          'vocal.solo.tenor',   52],
  'Baritone':             ['baritone',       'vocal.solo.baritone',52],
  'Bass':                 ['bass-voice',     'vocal.solo.bass',    52],
  'Piano':                ['piano',       'keyboard.piano',      0],
  'Organ':                ['organ',       'keyboard.organ',      19],
  'Harpsichord':          ['harpsichord', 'keyboard.harpsichord',6],
  'Celesta':              ['celesta',     'keyboard.celesta',    8],
  'Violin':               ['violin',      'strings.violin',      40],
  'Viola':                ['viola',       'strings.viola',       41],
  'Cello':                ['cello',       'strings.cello',       42],
  'Double Bass':          ['contrabass',  'strings.contrabass',  43],
  'Guitar':               ['guitar',      'plucked.guitar',      24],
  'Harp':                 ['harp',        'plucked.harp',        46],
  'Orff Soprano Glockenspiel':['glockenspiel','pitched-percussion.glockenspiel',9],
  'Orff Alto Glockenspiel':   ['glockenspiel','pitched-percussion.glockenspiel',9],
  'Orff Soprano Metallophone':['metallophone','pitched-percussion.metallophone',9],
  'Orff Alto Metallophone':   ['metallophone','pitched-percussion.metallophone',9],
  'Orff Bass Metallophone':   ['metallophone','pitched-percussion.metallophone',9],
  'Orff Soprano Xylophone':   ['xylophone','pitched-percussion.xylophone',13],
  'Orff Alto Xylophone':      ['xylophone','pitched-percussion.xylophone',13],
  'Orff Bass Xylophone':      ['xylophone','pitched-percussion.xylophone',13],
  'Orff Timpani':             ['timpani','pitched-percussion.timpani',47],
  'Drum Kit':             ['drumset','drum.group.set',0],
  'Snare Drum':           ['snare-drum','drum.group.snare',0],
  'Bass Drum':            ['bass-drum','pitched-percussion.bass-drum',0],
  'Hi-Hat':               ['hi-hat','drum.hihat.closed',0],
  'Boomwhacker':          ['piano','keyboard.piano',0],
};
const DEFAULT_MSCX_INSTRUMENT = ['piano', 'keyboard.piano', 0];
function mscxInstrumentFor(part) {
  return MSCX_INSTRUMENT[part?.instrument] || MSCX_INSTRUMENT[part?.name] || DEFAULT_MSCX_INSTRUMENT;
}

// The reverse lookup, so an imported file recovers the roster instrument
// behind each instrumentId and a re-export keeps the same sound. Several
// roster names share an instrumentId (the Orff glockenspiels, say), so the
// first one wins.
const MSCX_INSTRUMENT_BY_ID = (() => {
  const byId = {};
  for (const [name, [, instrumentId]] of Object.entries(MSCX_INSTRUMENT)) {
    if (!(instrumentId in byId)) byId[instrumentId] = name;
  }
  return byId;
})();

/**
 * Measure flags that belong to the score rather than to one stave. The
 * first stave — part 1, stave 1 — is authoritative, because that is the
 * one both renderers read and the one every known writer has always
 * written to. Flags found anywhere else cannot come from the app, so they
 * are treated as strays rather than as extra copies.
 *
 * The markers and lineBreak are booleans; barline is a string, and its
 * absence means the default; ending is the list of volta numbers the measure
 * belongs to, and an absent or empty list means it sits outside every volta.
 */
const SCORE_WIDE_MEASURE_FLAGS = [...MARKER_KEYS, 'lineBreak', 'barline', 'ending'];

/**
 * Toggle a navigation marker at measure `mi` on every stave in the score.
 * Rendering only draws markers on the first stave, but the value has to be
 * stored on every stave: a score can be saved and reloaded at any time, and
 * a marker that exists only on part 1 disappears from any view anchored to
 * another stave.
 * @returns {boolean} true if the marker is now set, false if it was cleared
 */
function toggleMarker(score, mi, type) {
  if (!score || !Array.isArray(score.parts)) return false;
  // Decide once from the reference stave (part 1, stave 1 — the copy every
  // renderer reads) and apply that decision to every stave. Deciding per
  // stave left scores that already disagreed internally toggling each stave
  // the opposite way, with the returned flag describing only some of them.
  const refStave = _staveBySI(score, 0);
  const refMeasure = refStave?.measures?.[mi];
  if (!refMeasure) return false;
  const set = !refMeasure[type];
  for (const part of score?.parts || []) {
    for (const stave of part.staves || []) {
      const m = stave.measures?.[mi];
      if (!m) continue;
      if (set) m[type] = true; else delete m[type];
    }
  }
  return set;
}

/** Clear every navigation marker at measure `mi` on every stave. */
function clearMarkers(score, mi) {
  for (const part of score?.parts || []) {
    for (const stave of part.staves || []) {
      const m = stave.measures?.[mi];
      if (!m) continue;
      for (const key of MARKER_KEYS) delete m[key];
    }
  }
}

/**
 * Set the line-break flag at measure `mi` on every stave in the score.
 * Engraving reads it from a single reference stave, so writing it to only
 * part 1 leaves any other stave's copy disagreeing with the layout.
 */
function setLineBreak(score, mi, val) {
  for (const part of score?.parts || []) {
    for (const stave of part.staves || []) {
      const m = stave.measures?.[mi];
      if (m) m.lineBreak = val;
    }
  }
}

/** @param {Score} score @returns {Score} */
function _ensureScoreAnnotationArrays(score) {
  for (const rule of SCORE_MEASURE_REF_RULES) {
    if (!Array.isArray(score[rule.key])) score[rule.key] = [];
  }
  return score;
}

/** @param {*} n @param {number} [voiceDefault] @returns {Note} */
function _repairNote(n, voiceDefault = 1) {
  if (!n || typeof n !== 'object') return mkRest('q', 0, voiceDefault);
  const voice = n.voice === 2 ? 2 : 1;
  if (n.type !== 'note' && n.type !== 'rest') n.type = (n.pitch != null) ? 'note' : 'rest';
  if (!VALID_DURATIONS.has(n.duration)) n.duration = 'q';
  if (typeof n.dots !== 'number' || n.dots < 0) n.dots = n.dots ? 1 : 0;
  n.voice = voice;
  // A tuplet is a ratio plus a group id, and both are trusted downstream:
  // durBeats multiplies by den/num, so a non-numeric pair turns a beat
  // total into NaN, and the renderer brackets by groupId, so two groups
  // left sharing an undefined id would fuse into one bracket. Anything
  // else is dropped rather than patched into something plausible.
  if ('tuplet' in n) {
    const t = n.tuplet;
    const ok = t && typeof t === 'object' &&
      Number.isInteger(t.num) && t.num > 0 &&
      Number.isInteger(t.den) && t.den > 0 &&
      Number.isInteger(t.groupId) && t.groupId >= 0;
    if (ok) n.tuplet = { num: t.num, den: t.den, groupId: t.groupId };
    else delete n.tuplet;
  }
  if (n.type === 'note') {
    if (typeof n.pitch !== 'number') n.pitch = 60;
    n.pitch = Math.max(12, Math.min(120, n.pitch));
    if (!Array.isArray(n.extraPitches)) n.extraPitches = [];
    n.extraPitches = n.extraPitches.filter(ep => ep && typeof ep.pitch === 'number').map(ep => ({
      pitch: Math.max(12, Math.min(120, ep.pitch)),
      accidental: ep.accidental ?? null,
    }));
  } else {
    delete n.pitch;
    delete n.accidental;
    delete n.extraPitches;
  }
  return n;
}

/** @param {*} m @returns {Measure} */
function _repairMeasure(m) {
  if (!m || typeof m !== 'object') return emptyMeasure();
  if (!Array.isArray(m.notes) || !m.notes.length) m.notes = [mkRest('w')];
  else m.notes = m.notes.map(n => _repairNote(n, n?.voice || 1));
  if (m.lineBreak !== true) m.lineBreak = false;
  // A volta is a list of ending numbers. Anything else is dropped here
  // rather than left for the readers to defend against: repairScore's
  // contract is that the measure is well formed when it returns, and this
  // runs on the reference stave too, which _syncScoreWideFlags copies
  // from but never rewrites.
  if ('ending' in m) {
    const ok = Array.isArray(m.ending) && m.ending.length > 0 &&
      m.ending.every(n => Number.isInteger(n) && n > 0);
    if (!ok) delete m.ending;
  }
  return m;
}

/** @param {Score} score @returns {number} */
function _syncMeasureCounts(score) {
  let maxM = 1;
  score.parts.forEach(part => {
    (part.staves || []).forEach(stave => {
      maxM = Math.max(maxM, stave.measures?.length || 0);
    });
  });
  score.parts.forEach(part => {
    if (!Array.isArray(part.staves) || !part.staves.length) {
      const fallback = instrByName(part.instrument || part.name || 'Piano');
      part.staves = fallback.staves.map(clef => ({ clef, measures: [emptyMeasure()] }));
    }
    if (!part.name) part.name = part.instrument || 'Part';
    if (!part.instrument) part.instrument = part.name;
    if (!part.osc) { const fi = instrByName(part.instrument); part.osc = fi ? fi.osc : 'triangle'; }
    part.staves.forEach(stave => {
      if (!stave.clef) stave.clef = 'treble';
      if (!Array.isArray(stave.measures)) stave.measures = [];
      while (stave.measures.length < maxM) stave.measures.push(emptyMeasure());
      stave.measures = stave.measures.map(_repairMeasure);
    });
  });
  return maxM;
}

/**
 * Reconcile score-wide measure flags onto every stave.
 *
 * Part 1, stave 1 is authoritative rather than the union of what every
 * stave claims. That choice is safe because every writer that has ever
 * existed — the old part-1-only marker handler, the old first-stave-of-
 * every-part line-break handler, and the current handlers — writes the
 * reference stave, and the MusicXML importer does not write these flags at
 * all. So a flag found only outside the reference stave cannot have come
 * from the app: it is a stray from an external edit or corruption, and
 * union would have promoted it across the whole score.
 *
 * Erasing it is deliberate. The failure mode this avoids is a marker
 * appearing on every stave where the user never put one; the failure mode
 * it risks — dropping a genuine marker — needs a writer that skips part 1
 * stave 1, and none exists.
 *
 * Idempotent, which matters because repairScore runs after every
 * commitChange and not just on file open.
 */
function _syncScoreWideFlags(score) {
  const staves = [];
  for (const part of score?.parts || []) {
    for (const stave of part.staves || []) staves.push(stave);
  }
  if (staves.length < 2) return score;
  const refMeasures = staves[0].measures || [];
  // Only the reference stave's range is walked: its measures are the
  // authority, so a measure index it does not have is not something we can
  // decide about. repairScore runs _syncMeasureCounts first, which pads
  // every stave to a common length, so that gap does not arise in practice.
  for (let mi = 0; mi < refMeasures.length; mi++) {
    const refM = refMeasures[mi];
    for (let i = 1; i < staves.length; i++) {
      const m = staves[i].measures?.[mi];
      if (!m) continue;
      for (const key of SCORE_WIDE_MEASURE_FLAGS) {
        const v = _normalizeScoreWideFlag(key, refM[key]);
        if (v === undefined) delete m[key]; else m[key] = v;
      }
    }
  }
  return score;
}

/**
 * Score-wide measure flags come in three shapes, and each needs its own
 * normalization when the reference stave's value is copied onto the other
 * staves: markers are booleans that are dropped when absent, the barline is
 * an opaque string, and a volta is a list of ending numbers.
 * @returns the value to store, or undefined to drop the flag
 */
function _normalizeScoreWideFlag(key, value) {
  if (key === 'lineBreak') return value === true;
  if (key === 'barline') return value || undefined;
  if (key === 'ending') return Array.isArray(value) && value.length ? value.slice() : undefined;
  return value === true ? true : undefined;
}

/** Normalize imported, autosaved, or legacy score data to the current contract. @param {*} raw @returns {Score} */
function repairScore(raw) {
  if (!raw || typeof raw !== 'object') return createScore();
  const score = raw;
  score.scoreVersion = SCORE_FORMAT_VERSION;
  if (!score.title) score.title = 'Untitled Score';
  if (score.composer == null) score.composer = '';
  if (!Array.isArray(score.parts) || !score.parts.length) score.parts = createScore().parts;
  // Engraving preferences travel with the score. Repair normalises them to
  // booleans here so adoptScore can sync APP unconditionally, and the
  // exporter can read them off the score it is writing.
  if (typeof score.showMeasureNumbers !== 'boolean') score.showMeasureNumbers = false;
  if (typeof score.showMultiMeasureRests !== 'boolean') score.showMultiMeasureRests = false;
  _ensureScoreAnnotationArrays(score);
  _syncMeasureCounts(score);
  _syncScoreWideFlags(score);
  return score;
}

/** Lightweight validation — repairScore fixes most issues; this catches hard failures. @param {Score} score @returns {{ok:boolean, fatal:string|null, issues:Array}} */
function validateScore(score) {
  const issues = [];
  if (!score || typeof score !== 'object') {
    return { ok: false, fatal: 'Score data is missing', issues };
  }
  if (!Array.isArray(score.parts) || !score.parts.length) {
    issues.push({ level: 'fatal', msg: 'Score has no parts' });
  } else {
    score.parts.forEach((part, pi) => {
      if (!part.staves?.length) {
        issues.push({ level: 'fatal', msg: `Part ${pi + 1} has no staves` });
      }
      part.staves?.forEach((stave, si) => {
        if (!stave.measures?.length) {
          issues.push({ level: 'fatal', msg: `Part ${pi + 1} stave ${si + 1} has no measures` });
        }
        stave.measures?.forEach((m, mi) => {
          if (!m.notes?.length) {
            issues.push({ level: 'warn', msg: `Empty measure at part ${pi + 1}, measure ${mi + 1}` });
          }
        });
      });
    });
  }
  const fatal = issues.find(i => i.level === 'fatal');
  return { ok: !fatal, fatal: fatal?.msg || null, issues };
}

/** Install a score into APP after repair + validation (load, restore, import). @param {*} raw @param {{clearHistory?:boolean, skipAssignmentPrompt?:boolean}} [opts] @returns {Score} */
function adoptScore(raw, opts = {}) {
  const score = repairScore(typeof structuredClone === 'function' ? structuredClone(raw) : JSON.parse(JSON.stringify(raw)));
  const result = validateScore(score);
  if (!result.ok) throw new Error(result.fatal || 'Invalid score data');
  APP.score = score;
  APP._lastUndoFP = _scoreFingerprint(score);
  // Engraving preferences live on the score; APP mirrors them for rendering.
  APP.showMeasureNumbers    = score.showMeasureNumbers;
  APP.showMultiMeasureRests = score.showMultiMeasureRests;
  _checkInvariants(score);
  if (opts.clearHistory !== false) {
    APP.undoStack = [];
    APP.redoStack = [];
  }
  return score;
}

/** Shift measure-indexed annotations when inserting or deleting a measure. @param {Score} score @param {number} mi @param {'insert'|'delete'} mode */
function shiftMeasureRefs(score, mi, mode) {
  _ensureScoreAnnotationArrays(score);
  if (mode === 'insert') {
    const bump = ref => (typeof ref === 'number' && ref >= mi ? ref + 1 : ref);
    for (const rule of SCORE_MEASURE_REF_RULES) {
      const arr = score[rule.key];
      if (rule.range) {
        score[rule.key] = arr.map(item => ({
          ...item,
          [rule.start]: bump(item[rule.start]),
          [rule.end]: bump(item[rule.end]),
        }));
      } else {
        score[rule.key] = arr.map(item => ({
          ...item,
          [rule.field]: bump(item[rule.field]),
        }));
      }
    }
    return;
  }
  if (mode === 'delete') {
    for (const rule of SCORE_MEASURE_REF_RULES) {
      const arr = score[rule.key];
      if (rule.range) {
        score[rule.key] = arr
          .filter(item => item[rule.start] !== mi && item[rule.end] !== mi)
          .map(item => ({
            ...item,
            [rule.start]: item[rule.start] > mi ? item[rule.start] - 1 : item[rule.start],
            [rule.end]: item[rule.end] > mi ? item[rule.end] - 1 : item[rule.end],
          }));
      } else {
        score[rule.key] = arr
          .filter(item => item[rule.field] !== mi)
          .map(item => ({
            ...item,
            [rule.field]: item[rule.field] > mi ? item[rule.field] - 1 : item[rule.field],
          }));
      }
    }
  }
}

/** Validate structural invariants after a score mutation. Logs warnings but does not throw. @param {Score} score */
function _checkInvariants(score) {
  if (!score || typeof score !== 'object') return;
  const warnings = [];

  // 1. Measure count consistency across all staves
  let expectedMeasures = -1;
  if (Array.isArray(score.parts)) {
    score.parts.forEach((part, pi) => {
      if (!Array.isArray(part.staves)) return;
      part.staves.forEach((stave, si) => {
        const mCount = Array.isArray(stave.measures) ? stave.measures.length : 0;
        if (expectedMeasures === -1) {
          expectedMeasures = mCount;
        } else if (mCount !== expectedMeasures) {
          warnings.push(`Part ${pi + 1} stave ${si + 1} has ${mCount} measures; expected ${expectedMeasures}`);
        }
        // Check each measure has required fields
        if (Array.isArray(stave.measures)) {
          stave.measures.forEach((m, mi) => {
            if (!Array.isArray(m.notes)) {
              warnings.push(`Part ${pi + 1} stave ${si + 1} measure ${mi} has no notes array`);
            } else {
              m.notes.forEach((n, ni) => {
                if (n && !VALID_DURATIONS.has(n.duration)) {
                  warnings.push(`Part ${pi + 1} stave ${si + 1} measure ${mi} note ${ni} has invalid duration: '${n.duration}'`);
                }
                if (n && n.type === 'note' && typeof n.pitch !== 'number') {
                  warnings.push(`Part ${pi + 1} stave ${si + 1} measure ${mi} note ${ni} is type 'note' but has no pitch`);
                }
              });
            }
          });
        }
      });
    });
  }

  // 2. Annotation measure reference validity
  if (expectedMeasures > 0) {
    for (const rule of SCORE_MEASURE_REF_RULES) {
      const arr = score[rule.key];
      if (!Array.isArray(arr)) continue;
      arr.forEach((item, idx) => {
        if (rule.range) {
          const start = item[rule.start];
          const end = item[rule.end];
          if (typeof start !== 'number' || start < 0 || start >= expectedMeasures) {
            warnings.push(`${rule.key}[${idx}].${rule.start}=${start} out of range [0,${expectedMeasures - 1}]`);
          }
          if (typeof end !== 'number' || end < (start || 0) || end >= expectedMeasures) {
            warnings.push(`${rule.key}[${idx}].${rule.end}=${end} invalid (start=${start}, max=${expectedMeasures - 1})`);
          }
        } else {
          const mi = item[rule.field];
          if (typeof mi !== 'number' || mi < 0 || mi >= expectedMeasures) {
            warnings.push(`${rule.key}[${idx}].${rule.field}=${mi} out of range [0,${expectedMeasures - 1}]`);
          }
        }
      });
    }
  }

  // 3. Annotation cross-references — no duplicated slurs pointing at same pair
  if (Array.isArray(score.slurs)) {
    const seen = new Set();
    score.slurs.forEach((s, idx) => {
      const key = `${s.startMi}:${s.startNoteIdx}:${s.endMi}:${s.endNoteIdx}`;
      if (seen.has(key)) warnings.push(`slurs[${idx}] duplicates existing slur at ${key}`);
      seen.add(key);
    });
  }

  // 4. Selection validity
  if (typeof APP.selectedMeasure === 'number' && APP.selectedMeasure >= expectedMeasures) {
    warnings.push(`APP.selectedMeasure=${APP.selectedMeasure} out of range [0,${expectedMeasures - 1}]`);
  }
  const totalStaves = (score.parts || []).reduce((s, p) => s + (p.staves || []).length, 0);
  if (typeof APP.selectedStaff === 'number' && APP.selectedStaff >= totalStaves) {
    warnings.push(`APP.selectedStaff=${APP.selectedStaff} out of range [0,${totalStaves - 1}]`);
  }

  if (DEBUG) for (const w of warnings) console.warn('[Pauta Invariant]', w);
}

/** Get a stave by global staff index from a score object (not APP). @param {Score} score @param {number} si @returns {Stave|null} */
/**
 * The reference stave — part 1, stave 1, the copy every renderer reads — or
 * null when the score has no staves at all. Prefer this over the bare
 * `parts[0].staves[0]` chain, which throws on an empty first part.
 */
function firstStave(score) {
  return score?.parts?.[0]?.staves?.[0] || null;
}

function _staveBySI(score, si) {
  let idx = 0;
  for (const part of (score.parts || [])) {
    for (const stave of (part.staves || [])) {
      if (idx === si) return stave;
      idx++;
    }
  }
  return null;
}

/**
 * Audit annotations after a structural edit (insert/delete measure, transpose).
 * Auto-repairs orphan ties; logs warnings for other issues.
 * @param {Score} score
 * @param {'deleteMeasure'|'insertMeasure'|'addMeasure'|'transpose'} editType
 * @param {number} editArg
 */
function _auditAnnotationsAfterEdit(score, editType, editArg) {
  if (!score || !Array.isArray(score.parts)) return;
  const repairs = [], warnings = [];
  const measureCount = score.parts[0]?.staves?.[0]?.measures?.length || 0;

  // 1. Ties — check each n.tieToNext has a target note (next note in measure, or first note in next measure)
  score.parts.forEach((part, pi) => {
    (part.staves || []).forEach((stave, localSI) => {
      (stave.measures || []).forEach((m, mi) => {
        (m.notes || []).forEach((n, ni) => {
          if (!n || n.type !== 'note' || !n.tieToNext) return;
          let found = false;
          // Look in same measure, same voice
          for (let j = ni + 1; j < (m.notes || []).length; j++) {
            const cand = m.notes[j];
            if (cand && cand.type === 'note' && (cand.voice || 1) === (n.voice || 1)) { found = true; break; }
          }
          // Fallback to first note in next measure, same voice
          if (!found && mi + 1 < measureCount) {
            const nextM = stave.measures[mi + 1];
            for (let j = 0; j < (nextM.notes || []).length; j++) {
              const cand = nextM.notes[j];
              if (cand && cand.type === 'note' && (cand.voice || 1) === (n.voice || 1)) { found = true; break; }
            }
          }
          if (!found) {
            delete n.tieToNext;
            repairs.push(`orphan tie: part ${pi+1} stave ${localSI+1} measure ${mi} note ${ni}`);
          }
        });
      });
    });
  });

  // 2. Slurs — check start/end notes still exist
  if (Array.isArray(score.slurs)) {
    const valid = [];
    score.slurs.forEach((s, idx) => {
      const stave = _staveBySI(score, s.si);
      const startM = stave?.measures?.[s.startMi];
      const endM   = stave?.measures?.[s.endMi];
      const startN = startM?.notes?.[s.startNi];
      const endN   = endM?.notes?.[s.endNi];
      if (!startN || startN.type !== 'note') {
        warnings.push(`removed slur[${idx}]: start note missing (si=${s.si} m=${s.startMi} n=${s.startNi})`);
        return;
      }
      if (!endN || endN.type !== 'note') {
        warnings.push(`removed slur[${idx}]: end note missing (si=${s.si} m=${s.endMi} n=${s.endNi})`);
        return;
      }
      valid.push(s);
    });
    if (valid.length !== score.slurs.length) {
      score.slurs = valid;
    }
  }

  // 3. Hairpins — check start/end notes still exist
  if (Array.isArray(score.hairpins)) {
    const valid = [];
    score.hairpins.forEach((h, idx) => {
      const stave = _staveBySI(score, h.si);
      const startM = stave?.measures?.[h.startMi];
      const endM   = stave?.measures?.[h.endMi];
      const startN = startM?.notes?.[h.startNi];
      const endN   = endM?.notes?.[h.endNi];
      if (!startN || startN.type !== 'note') {
        warnings.push(`removed hairpin[${idx}]: start note missing (si=${h.si} m=${h.startMi} n=${h.startNi})`);
        return;
      }
      if (!endN || endN.type !== 'note') {
        warnings.push(`removed hairpin[${idx}]: end note missing (si=${h.si} m=${h.endMi} n=${h.endNi})`);
        return;
      }
      valid.push(h);
    });
    if (valid.length !== score.hairpins.length) {
      score.hairpins = valid;
    }
  }

  // 4. Insert-measure specific: warn about ties crossing the insertion
  if (editType === 'insertMeasure' && editArg > 0) {
    const prevM = score.parts[0]?.staves?.[0]?.measures?.[editArg - 1];
    if (prevM) {
      prevM.notes.forEach((n, ni) => {
        if (n && n.type === 'note' && n.tieToNext) {
          warnings.push(`tie from measure ${editArg - 1} note ${ni} may cross inserted measure ${editArg}`);
        }
      });
    }
  }

  if (DEBUG && repairs.length) console.warn('[Pauta Audit] Repaired:', repairs.join('; '));
  if (DEBUG && warnings.length) console.warn('[Pauta Audit] Warnings:', warnings.join('; '));
}

/**
 * Single front door for score edits.
 * Ensures undo snapshot → mutate → repair → validate → render → autosave.
 * @param {function(Score):void} mutator
 * @param {{undo?:boolean, render?:boolean, toast?:string|null}} [opts]
 * @returns {boolean}
 */
function commitChange(mutator, opts = {}) {
  const { undo = true, render = true, toast = null } = opts;
  if (!APP.score) return false;
  // Snapshot before any mutation so we can roll back fully on error
  const preSnapshot = _cloneScore(APP.score);
  const preStackLen = APP.undoStack.length;
  if (undo) AUDIO.pushUndo();
  try {
    mutator(APP.score);
    APP.score = repairScore(APP.score);
    const check = validateScore(APP.score);
    if (!check.ok) throw new Error(check.fatal || 'Score validation failed');
    _checkInvariants(APP.score);
    APP._lastUndoFP = _scoreFingerprint(APP.score);
    if (render) RENDER.renderScore();
    if (toast) UI.showToast(toast);
    if (undo) UI._autosaveNow();
    // Emit score change event for subscribers
    if (window.BUS) window.BUS.emit('score:changed', { score: APP.score });
    return true;
  } catch (err) {
    // Roll back: restore pre-mutation score and remove any spurious undo entry
    APP.score = preSnapshot;
    if (APP.undoStack.length > preStackLen) APP.undoStack.pop();
    if (DEBUG) console.error('[Pauta] commitChange failed:', err);
    UI.showToast('Could not apply change');
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════
// MODULE 3: Import / Export
// ═══════════════════════════════════════════════════════════════════
// ── MSCX Parser ──────────────────────────────────────────────────
function parseMSCX(xmlStr) {
  const doc = new DOMParser().parseFromString(xmlStr,'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid XML');

  // Namespace-safe query helpers — fallback when xmlns default namespace is present
  function nq(parent, tag) {
    let el = parent.querySelector(tag);
    if (!el) { const all = parent.querySelectorAll('*'); for (const c of all) { if (c.localName === tag) { el = c; break; } } }
    return el;
  }
  function nqa(parent, tag) {
    let els = Array.from(parent.querySelectorAll(tag));
    if (!els.length) { els = Array.from(parent.querySelectorAll('*')).filter(c => c.localName === tag); }
    return els;
  }

  function txt(parent, tag) {
    const el = nq(parent, tag);
    return el ? el.textContent.trim() : null;
  }

  // Console diagnostics
  const rootEl = doc.firstChild;
  debugLog('[PautaEngraving import] root element:', rootEl?.tagName, 'namespace:', rootEl?.namespaceURI);
  const mScoreEl = nq(doc, 'museScore');
  debugLog('[PautaEngraving import] museScore version:', mScoreEl?.getAttribute('version'));
  const staffCount = nqa(doc, 'Staff').length;
  const measureCount = nqa(doc, 'Measure').length;
  const partCount = nqa(doc, 'Part').length;
  const metaTags = nqa(doc, 'metaTag');
  debugLog('[PautaEngraving import] Staff:', staffCount, 'Measure:', measureCount, 'Part:', partCount, 'metaTag:', metaTags.length);
  metaTags.forEach(mt => debugLog('  metaTag:', mt.getAttribute('name'), '=', mt.textContent.trim()));

  const score = createScore();
  // Try metaTag first (MuseScore 4), then direct tags
  let metaTitle = '', metaComposer = '';
  metaTags.forEach(mt => {
    const name = mt.getAttribute('name');
    if (name === 'workTitle') metaTitle = mt.textContent.trim();
    if (name === 'composer') metaComposer = mt.textContent.trim();
  });
  score.title    = metaTitle || txt(doc,'Title') || txt(doc,'title') || 'Untitled Score';
  score.composer = metaComposer || txt(doc,'Composer') || txt(doc,'composer') || '';
  debugLog('[PautaEngraving import] title:', score.title, 'composer:', score.composer);
  const mps = nq(doc, 'PautaEngravingSettings') || nq(doc, 'PautaSettings');
  if (mps) {
    score.showMeasureNumbers     = mps.getAttribute('showMeasureNumbers') === '1';
    score.showMultiMeasureRests  = mps.getAttribute('showMultiMeasureRests') === '1';

  }
  // Decode only. Shapes and measure ranges are enforced by repairScore,
  // which also sees the score this file actually describes.
  // Decode only. repairScore re-validates every anchor against the staves
  // and measures this file actually describes.
  const slurParent = nq(doc, 'PautaSlurs');
  if (slurParent) {
    score.slurs = nqa(slurParent, 'Slur').map(el => ({
      si:      parseInt(el.getAttribute('si'), 10) || 0,
      startMi: parseInt(el.getAttribute('startMi'), 10) || 0,
      startNi: parseInt(el.getAttribute('startNi'), 10) || 0,
      endMi:   parseInt(el.getAttribute('endMi'), 10) || 0,
      endNi:   parseInt(el.getAttribute('endNi'), 10) || 0,
    }));
  }
  const hpElsParent = nq(doc, 'PautaHairpins');
  if (hpElsParent) {
    score.hairpins = nqa(hpElsParent, 'HairPin').map(el => ({
      si:      parseInt(el.getAttribute('si'), 10) || 0,
      type:    el.getAttribute('type') === 'dim' ? 'dim' : 'cresc',
      startMi: parseInt(el.getAttribute('startMi'), 10) || 0,
      startNi: parseInt(el.getAttribute('startNi'), 10) || 0,
      endMi:   parseInt(el.getAttribute('endMi'), 10) || 0,
      endNi:   parseInt(el.getAttribute('endNi'), 10) || 0,
    }));
  }
  score.parts    = [];

  const staffEls = nqa(doc, 'Staff');
  if (!staffEls.length) { debugLog('[PautaEngraving import] No Staff elements found'); return score; }

  const stavesByPart = [];
  let curTimeSigNum=4, curTimeSigDen=4, curKeySig=0;
  let clefType = 'treble';
  // Every tuplet group in the file gets its own id, so two groups side by
  // side stay separate when the renderer brackets them.
  let tupletGroupSeq = 0;

  const docMeasures = nqa(doc, 'Measure');
  let anyStaffHadMeasures = false;

  function parseMeasureEls(mEls, si, $stavesByPart, $score) {
    const out = [];
    let firstMeasure = true;
    // MuseScore splits a spanner across two elements: the start sits before
    // the first chord it covers, the end (carrying <next> deltas) before the
    // last. Open spans wait here until their end element shows up.
    const openSpanners = [];

    mEls.forEach(mEl => {
      const measure = {
        timeSigNum: null, timeSigDen: null, keySig: null, lineBreak: false, notes: []
      };

      // Clef
      const clefEl = (() => { const cp = nq(mEl, 'Clef'); return cp ? (nq(cp, 'concertClefType') || nq(cp, 'clefType')) : null; })();
      if (clefEl) {
        clefType = clefFromMSCX(clefEl.textContent);
      }

      // Key signature
      const kEl = nq(mEl, 'KeySig');
      if (kEl) {
        const accEl = nq(kEl, 'accidental') || nq(kEl, 'atonal');
        curKeySig = accEl ? (parseInt(accEl.textContent)||0) : 0;
        measure.keySig = curKeySig;
      }
      if (firstMeasure && measure.keySig === null) measure.keySig = 0;

      // Time signature
      const tEl = nq(mEl, 'TimeSig');
      if (tEl) {
        const n = nq(tEl, 'sigN');
        const d = nq(tEl, 'sigD');
        if (n && d) {
          curTimeSigNum = parseInt(n.textContent)||4;
          curTimeSigDen = parseInt(d.textContent)||4;
          measure.timeSigNum = curTimeSigNum;
          measure.timeSigDen = curTimeSigDen;
        }
      }
      if (firstMeasure && measure.timeSigNum === null) {
        measure.timeSigNum = curTimeSigNum;
        measure.timeSigDen = curTimeSigDen;
      }

      // Notes & Rests — parse all voices
      const parseAccidental = (el) => {
        const accParent = nq(el, 'Accidental');
        const accSub = accParent ? txt(accParent, 'subtype') : (txt(el,'accidentalType') || '');
        if (accSub.includes('Sharp'))   return '#';
        if (accSub.includes('Flat'))    return 'b';
        if (accSub.includes('Natural')) return 'n';
        return null;
      };

      const els = Array.from(mEl.children);
      let curVoiceNum = 1;
      let voicePos = 0;
      // MuseScore writes one <Tuplet> element before the notes it covers and
      // closes it with <endTuplet/>, so the ratio has to be carried across
      // sibling elements rather than read off each note.
      let curTuplet = null;

      els.forEach(el => {
        const tag = el.localName;
        if (tag === 'voice') {
          const num = el.getAttribute('num');
          voicePos++;
          // Pauta numbers its voices; MuseScore leaves the attribute off and
          // relies on their order in the measure.
          curVoiceNum = (num === null || num === '') ? voicePos : (parseInt(num, 10) || 1);
          // A new voice cannot inherit a group the previous one left open.
          curTuplet = null;
          Array.from(el.children).forEach(child => parseNoteEl(child, curVoiceNum));
          return;
        }
        parseNoteEl(el, curVoiceNum);
      });

      function parseNoteEl(el, voiceNum) {
        const tag = el.localName;
        if (tag === 'Spanner') {
          const type = el.getAttribute('type');
          const startChild = nq(el, 'Slur') || nq(el, 'HairPin');
          if (startChild) {
            openSpanners.push({
              type,
              si,
              startMi: out.length,
              startNi: measure.notes.length,
              hairpinType: (type === 'HairPin' && txt(startChild, 'subtype') === '1') ? 'dim' : 'cresc',
            });
          } else {
            const openIdx = openSpanners.map(o => o.type).lastIndexOf(type);
            if (openIdx !== -1 && nq(el, 'next')) {
              const open = openSpanners.splice(openIdx, 1)[0];
              const loc = nq(nq(el, 'next'), 'location');
              const dM = loc ? (parseInt(txt(loc, 'measures'), 10) || 0) : 0;
              const dN = loc ? (parseInt(txt(loc, 'notes'), 10) || 0) : 0;
              const endMi = open.startMi + dM;
              const endNi = open.startNi + dN;
              if (type === 'Slur') {
                $score.slurs.push({ si: open.si, startMi: open.startMi, startNi: open.startNi, endMi, endNi });
              } else if (type === 'HairPin') {
                $score.hairpins.push({ si: open.si, type: open.hairpinType, startMi: open.startMi, startNi: open.startNi, endMi, endNi });
              }
            }
          }
          return;
        }
        if (tag === 'Tuplet') {
          // MuseScore counts actualNotes notes played in the time of
          // normalNotes, which is num/den the other way round.
          const actual = parseInt(txt(el, 'actualNotes'), 10);
          const normal = parseInt(txt(el, 'normalNotes'), 10);
          curTuplet = (actual > 0 && normal > 0)
            ? { num: actual, den: normal, groupId: ++tupletGroupSeq }
            : null;
          return;
        }
        if (tag === 'endTuplet') { curTuplet = null; return; }
        if (tag === 'Rest') {
          const dur  = MSCX_TO_VEX[txt(el,'durationType')||'quarter'] || 'q';
          const dots = parseInt(txt(el,'dots')||'0') || 0;
          const rest = mkRest(dur, dots, voiceNum);
          if (curTuplet) rest.tuplet = { num: curTuplet.num, den: curTuplet.den, groupId: curTuplet.groupId };
          measure.notes.push(rest);

        } else if (tag === 'Chord') {
          const dur  = MSCX_TO_VEX[txt(el,'durationType')||'quarter'] || 'q';
          const dots = parseInt(txt(el,'dots')||'0') || 0;

          const noteEls = nqa(el, 'Note');
          if (!noteEls.length) return;

          const firstNoteEl = noteEls[0];
          const pitch = parseInt(txt(firstNoteEl,'pitch')||'60') || 60;
          const acc   = parseAccidental(firstNoteEl);
          const note  = mkNote(pitch, dur, dots, acc, voiceNum);
          if (curTuplet) note.tuplet = { num: curTuplet.num, den: curTuplet.den, groupId: curTuplet.groupId };

          noteEls.slice(1).forEach(ne => {
            const ep = parseInt(txt(ne,'pitch')||'60') || 60;
            const ea = parseAccidental(ne);
            if (!note.extraPitches) note.extraPitches = [];
            note.extraPitches.push({pitch: ep, accidental: ea});
          });

          if (nq(firstNoteEl, 'Tie')) note.tieToNext = true;

          // Note-level annotations. <head> is MuseScore's own notehead tag;
          // <notehead> is accepted too since older Pauta files wrote that.
          const headEl = nq(firstNoteEl, 'head') || nq(firstNoteEl, 'notehead');
          const headText = headEl ? (headEl.textContent || '').trim() : '';
          if (headText) note.notehead = headText;
          const strNumEl = nq(firstNoteEl, 'stringNum');
          const strNum = strNumEl ? parseInt(strNumEl.textContent, 10) : NaN;
          if (Number.isFinite(strNum) && strNum > 0) note.stringNum = strNum;
          const wwfEl = nq(firstNoteEl, 'woodwindFingering');
          const wwfText = wwfEl ? (wwfEl.textContent || '').trim() : '';
          if (wwfText) note.woodwindFingering = wwfText;

          const dynEl = nq(el, 'Dynamic');
          if (dynEl) {
            const sub = txt(dynEl,'subtype') || '';
            if (['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff','sfz','fp','sfp','rfz'].includes(sub)) note.dynamic = sub;
          }

          // A chord can carry several articulations. MuseScore writes one
          // <Articulation> per articulation while Pauta keeps them in a
          // single '+'-joined string, so read every one of them back.
          const artParts = nqa(el, 'Articulation')
            .map(a => txt(a, 'subtype'))
            .filter(s => s);
          if (artParts.length) note.articulation = artParts.join('+');

          // Fingering — MuseScore 3 keeps the value in <subtype>, Pauta
          // writes <text>, and other tools write it as plain text.
          const fingEl = nq(el, 'Fingering');
          const fingText = fingEl
            ? (txt(fingEl, 'subtype') || txt(fingEl, 'text') || fingEl.textContent || '').trim()
            : '';
          if (fingText) note.fingering = fingText;

          const lyrEl = nq(el, 'Lyrics');
          if (lyrEl) {
            const lyrText = txt(lyrEl,'text') || '';
            const sylEl   = nq(lyrEl, 'syllabic');
            if (lyrText) {
              note.lyric = {text:lyrText, separator:sylEl?.textContent==='middle'?'dash':null, font:"'Helvetica Neue',Helvetica,Arial,sans-serif", size:11, bold:false, italic:false};
            }
          }

          const stEl = nq(el, 'StaffText');
          if (stEl) note.staffText = txt(stEl,'text') || null;

          const harmEl = nq(el, 'Harmony');
          if (harmEl) note.chordSymbol = txt(harmEl,'root') || txt(harmEl,'name') || null;

          measure.notes.push(note);
        }
      }

      const rmEl = nq(mEl, 'RehearsalMark');
      if (rmEl) {
        const rmText = txt(rmEl,'text') || '';
        if (rmText && $score.rehearsalMarks) {
          $score.rehearsalMarks.push({mi: out.length, label: rmText});
        }
      }

      const tempoEl = nq(mEl, 'Tempo');
      if (tempoEl && $stavesByPart.length === 0) {
        const bpmRaw = parseFloat(txt(tempoEl,'tempo') || '2');
        const bpm    = Math.round(bpmRaw * 60);
        const name   = txt(tempoEl,'text') || '';
        if (!measure.tempo) measure.tempo = {name, bpm};
      }

      // Navigation markers and system break. Read from any stave even though
      // export writes them on the reference stave only, so a file edited by
      // an older build or by another tool still comes back intact.
      for (const key of MARKER_KEYS) {
        const { tag, subtype } = MARKER_MSCX[key];
        if (nqa(mEl, tag).some(e => (txt(e, 'subtype') || '').trim().toLowerCase() === subtype)) {
          measure[key] = true;
        }
      }
      const breaks = nqa(mEl, 'LayoutBreak').concat(nqa(mEl, 'layoutBreak'));
      if (breaks.some(e => LAYOUT_BREAK_MSCX.includes((txt(e, 'subtype') || '').trim().toLowerCase()))) {
        measure.lineBreak = true;
      }

      // Volta membership, written on every measure the bracket covers.
      const voltaEl = nq(mEl, 'Volta') || nq(mEl, 'volta');
      if (voltaEl) {
        const nums = (txt(voltaEl, 'numbers') || '')
          .split(/[,\s]+/).map(s => parseInt(s, 10)).filter(Number.isFinite);
        if (nums.length) measure.ending = nums;
      }

      // Barline. Unlike the score-wide flags above this is stored per
      // stave, so it is read from this stave's own measure element.
      const blEl = nq(mEl, 'BarLine') || nq(mEl, 'barline');
      const blSub = blEl ? txt(blEl, 'subtype') : null;
      if (blSub) {
        const mine = BARLINE_FROM_MSCX[blSub.trim().toLowerCase().replace(/_/g, '-')];
        if (mine) measure.barline = mine;
      }

      if (!measure.notes.length) measure.notes.push(mkRest('w'));

      out.push(measure);
      firstMeasure = false;
    });
    return out;
  }

  staffEls.forEach((staffEl, si) => {
    const staffMeasures = nqa(staffEl, 'Measure');
    if (staffMeasures.length) anyStaffHadMeasures = true;
    debugLog(`[PautaEngraving import] Staff ${si}: found ${staffMeasures.length} Measure children`);
    const prevClef = clefType;
    const measures = parseMeasureEls(staffMeasures, si, stavesByPart, score);
    // Use detected clef from first measure, fall back to alternating clefs
    const staffClef = measures.length && staffMeasures.length ? clefType : (si % 2 === 0 ? 'treble' : 'bass');
    debugLog(`[PautaEngraving import] Staff ${si}: parsed ${measures.length} measures, clef: ${staffClef}, first measure notes: ${measures[0]?.notes?.length||0}`);
    stavesByPart.push({clef: staffClef, measures});
  });

  // Fallback: if no Staff contained Measure children but Measures exist elsewhere in doc
  if (!anyStaffHadMeasures && docMeasures.length) {
    debugLog('[PautaEngraving import] No Measures inside Staff — using document-level measures as fallback');
    debugLog('[PautaEngraving import] Staff child tagNames:', Array.from(staffEls[0].children).map(c=>c.localName));
    stavesByPart.forEach(s => {
      s.measures = parseMeasureEls(docMeasures, 0, stavesByPart, score);
    });
  }

  // Remove staves that had no Measure elements (MuseScore 4 may emit ghost staff elements)
  const realStaves = stavesByPart.filter(s => s.measures.length > 0);
  if (realStaves.length) {
    stavesByPart.length = 0;
    stavesByPart.push(...realStaves);
  }

  // Ensure all staves have the same measure count (MuseScore may put measures in only one staff)
  const maxMeasures = Math.max(...stavesByPart.map(s => s.measures.length));
  if (maxMeasures > 0) {
    stavesByPart.forEach(s => {
      while (s.measures.length < maxMeasures) s.measures.push(emptyMeasure());
    });
  }

  // Rebuild one Pauta part per MuseScore <Part>. Each <Part> declares its
  // staves in order and names its instrument, and the content <Staff>
  // elements follow in the same order, so the per-Part stave counts carve
  // the flat staff list back into the parts it came from. Collapsing
  // everything into one part, as this used to, turned a score for three
  // instruments into a single part named after the first one.
  const partEls = nqa(doc, 'Part');
  const groupParts = [];
  let cursor = 0;
  for (const pe of partEls) {
    const count = nqa(pe, 'Staff').length || 1;
    const name = txt(pe, 'trackName') || txt(pe, 'partName') || txt(pe, 'longName');
    const instrEl = nq(pe, 'Instrument');
    const instrumentId = instrEl ? txt(instrEl, 'instrumentId') : null;
    const instrument = instrumentId ? MSCX_INSTRUMENT_BY_ID[instrumentId] || null : null;
    const staves = stavesByPart.slice(cursor, cursor + count);
    if (!name || staves.length !== count) { cursor = -1; break; }
    cursor += count;
    groupParts.push({ name, instrument, staves });
  }

  // Only trust the grouping when every content stave was claimed exactly
  // once; otherwise fall back to the old single-part behavior rather than
  // dropping staves.
  if (stavesByPart.length && (cursor !== stavesByPart.length || !groupParts.length)) {
    const partEl = nq(doc, 'Part');
    const fallbackName = partEl
      ? (txt(partEl, 'trackName') || txt(partEl, 'partName') || txt(partEl, 'longName') || 'Piano')
      : 'Piano';
    groupParts.length = 0;
    groupParts.push({ name: fallbackName, instrument: null, staves: stavesByPart });
  }

  score.parts = groupParts.length ? groupParts
    : [{ name: 'Piano', staves: stavesByPart.length ? stavesByPart : createScore().parts[0].staves }];

  if (!score.slurs)          score.slurs          = [];
  if (!score.hairpins)       score.hairpins       = [];
  if (!score.rehearsalMarks) score.rehearsalMarks = [];
  if (!score.staffTexts)     score.staffTexts     = [];
  return score;
}

// ── MusicXML Importer ────────────────────────────────────────────
function parseMusicXML(xmlStr) {
  const doc = new DOMParser().parseFromString(xmlStr,'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid XML');

  // Namespace-safe helpers
  function nq(parent, tag) {
    let el = parent.querySelector(tag);
    if (!el) { const all = parent.querySelectorAll('*'); for (const c of all) { if (c.localName === tag) { el = c; break; } } }
    return el;
  }
  function nqa(parent, tag) {
    let els = Array.from(parent.querySelectorAll(tag));
    if (!els.length) { els = Array.from(parent.querySelectorAll('*')).filter(c => c.localName === tag); }
    return els;
  }
  function txt(parent, tag) {
    const el = nq(parent, tag);
    return el ? el.textContent.trim() : null;
  }

  const stepToIdx = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};

  function mxmlPitch(step, octave, alter) {
    const stepIdx = stepToIdx[step] !== undefined ? stepToIdx[step] : 0;
    return (octave + 1) * 12 + stepIdx + (alter || 0);
  }

  function mxmlAccidental(alter) {
    if (!alter || alter === 0) return null;
    return alter > 0 ? '#' : 'b';
  }

  // MusicXML marks articulations as empty children of <articulations>; Pauta
  // stores them as a single '+'-joined string (combos like 'staccato+tenuto'
  // are first-class values in the model).
  const MXML_ARTIC_MAP = {
    staccato: 'staccato', accent: 'accent', tenuto: 'tenuto',
    'strong-accent': 'marcato', marcato: 'marcato',
    staccatissimo: 'staccatissimo', fermata: 'fermata',
    'trill-mark': 'trill', trill: 'trill',
  };
  function mxmlArticulation(noteEl) {
    const parts = [];
    const artEl = nq(noteEl, 'articulations');
    if (artEl) {
      for (const child of artEl.children) {
        const mapped = MXML_ARTIC_MAP[child.localName];
        if (mapped && !parts.includes(mapped)) parts.push(mapped);
      }
    }
    // A trill is an ornament and a fermata a notation mark in MusicXML —
    // neither sits inside <articulations>, but Pauta keeps both in the
    // articulation slot.
    if (nq(noteEl, 'trill-mark') && !parts.includes('trill')) parts.push('trill');
    if (nq(noteEl, 'fermata') && !parts.includes('fermata')) parts.push('fermata');
    return parts.length ? parts.join('+') : null;
  }

  // MusicXML carries navigation markers as direction-type children (segno,
  // coda) or as sound attributes (fine, dacapo, dalsegno). The words text
  // is only a fallback — it is localized, so it is the weakest signal here.
  function mxmlMarkers(mEl) {
    const found = new Set();
    for (const dEl of nqa(mEl, 'direction')) {
      const dt = nq(dEl, 'direction-type');
      if (dt) {
        if (nq(dt, 'segno')) found.add('segno');
        if (nq(dt, 'coda'))  found.add('coda');
        const words = (txt(dt, 'words') || '').trim().toLowerCase();
        if (words === 'fine') found.add('fine');
        else if (words === 'd.c.' || words === 'dc' || words === 'da capo') found.add('dc');
        else if (words === 'd.s.' || words === 'ds' || words === 'dal segno') found.add('ds');
      }
      const sound = nq(dEl, 'sound');
      if (sound) {
        if (sound.getAttribute('fine') === 'yes')     found.add('fine');
        if (sound.getAttribute('dacapo') === 'yes')   found.add('dc');
        if (sound.getAttribute('dalsegno'))           found.add('ds');
      }
    }
    return found;
  }

  // MusicXML puts repeats in a <repeat> child of <barline> and plain
  // styles in <bar-style>. A repeat end and a final barline are both drawn
  // as 'light-heavy', so the repeat has to be checked first or every end
  // repeat would be read as the end of the piece.
  function mxmlBarline(mEl) {
    let forward = false, backward = false;
    let rightStyle = null, leftStyle = null;
    for (const bl of nqa(mEl, 'barline')) {
      const rep = nq(bl, 'repeat');
      if (rep) {
        const dir = rep.getAttribute('direction');
        if (dir === 'forward') forward = true;
        else if (dir === 'backward') backward = true;
      }
      const style = (txt(bl, 'bar-style') || '').trim().toLowerCase();
      if (!style) continue;
      if ((bl.getAttribute('location') || 'right') === 'left') leftStyle = leftStyle || style;
      else rightStyle = rightStyle || style;
    }
    if (forward && backward) return 'repeat_both';
    if (forward) return 'repeat_begin';
    if (backward) return 'repeat_end';
    if (rightStyle === 'light-heavy') return 'end';
    if (rightStyle === 'light-light' || leftStyle === 'light-light') return 'double';
    return null;
  }

  // The ending attribute holds the numbers of a shared bracket: "1", "1,2"
  // for a 1.–2. volta, and occasionally a range like "1-2". Anything that
  // does not parse to a number is dropped rather than guessed at.
  function mxmlEndingNumbers(eEl) {
    const raw = (eEl.getAttribute('number') || eEl.getAttribute('text') || '').trim();
    const out = [];
    for (const tok of raw.split(/[,\s]+/).filter(Boolean)) {
      const range = tok.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (range) {
        const lo = parseInt(range[1], 10), hi = parseInt(range[2], 10);
        for (let n = Math.min(lo, hi); n <= Math.max(lo, hi); n++) out.push(n);
        continue;
      }
      const n = parseInt(tok, 10);
      if (Number.isFinite(n)) out.push(n);
    }
    return out;
  }

  const _typeToDur = {
    'maxima':'w','long':'w','breve':'w','whole':'w',
    'half':'h','quarter':'q','eighth':'8',
    '16th':'16','32nd':'32','64th':'64','128th':'64',
  };

  function mxmlDuration(typeStr, durDiv, divisions) {
    const t = (typeStr||'').toLowerCase();
    if (_typeToDur[t]) return _typeToDur[t];
    // Fallback: convert divisions-based duration to our codes
    if (divisions > 0 && durDiv > 0) {
      const beats = durDiv / divisions;
      const options = [[4,'w'],[2,'h'],[1,'q'],[0.5,'8'],[0.25,'16'],[0.125,'32'],[0.0625,'64']];
      let best = 'q';
      for (const [b, d] of options) {
        if (Math.abs(beats - b) < 0.01) { best = d; break; }
      }
      return best;
    }
    return 'q';
  }

  const score = createScore();
  const root = doc.documentElement;

  // Title & composer
  score.title    = txt(root, 'movement-title') || txt(root, 'work-title') || 'Untitled Score';
  score.composer = txt(root, 'movement-creator') || '';
  // Also check identification/creator
  const idEl = nq(root, 'identification');
  if (idEl) {
    const creator = nq(idEl, 'creator');
    if (creator && creator.getAttribute('type') === 'composer') score.composer = creator.textContent.trim();
  }

  const partListEl  = nq(root, 'part-list') || root;
  const partList    = nqa(partListEl, 'score-part');
  const partNames   = partList.map(el => txt(el, 'part-name') || 'Instrument');
  const partEls     = nqa(root, 'part');

  score.parts = [];

  // Score-wide flags are collected across every part first, then stamped
  // onto each part's staves once its measures exist. MusicXML normally
  // repeats <print new-system> and the marker directions in each part, but
  // a file that writes them in only one part would be cleared again by
  // repairScore, which treats part 1 stave 1 as the authority.
  const mxmlLineBreakAt = new Set();
  const mxmlMarkersAt = new Map();
  const mxmlBarlineAt = new Map();
  const mxmlEndingsAt = new Map();
  const mxmlTempoAt = new Map();
  partEls.forEach(pEl => {
    nqa(pEl, 'measure').forEach((pmEl, mi) => {
      const printEl = nq(pmEl, 'print');
      // new-system marks where the new line starts, so the break belongs to
      // the end of the measure before it. There is no measure before 1.
      if (printEl && printEl.getAttribute('new-system') === 'yes' && mi > 0) {
        mxmlLineBreakAt.add(mi - 1);
      }
      const found = mxmlMarkers(pmEl);
      if (found.size) {
        const cur = mxmlMarkersAt.get(mi) || new Set();
        found.forEach(k => cur.add(k));
        mxmlMarkersAt.set(mi, cur);
      }
      const barline = mxmlBarline(pmEl);
      // First part wins, so a file whose parts disagree settles the same
      // way every time instead of depending on which part came last.
      if (barline && !mxmlBarlineAt.has(mi)) mxmlBarlineAt.set(mi, barline);
    });
  });

  // A volta is a span, not a point: <ending> marks where the bracket starts
  // and where it stops, and every measure between them belongs to it. The
  // membership is therefore resolved by walking each part forward with an
  // open set — start adds the ending, stop or discontinue takes it away
  // again, and every measure seen while it is open carries the number.
  // MusicXML repeats the markup in every part, so a measure already filled
  // in by an earlier part is left alone.
  partEls.forEach(pEl => {
    const open = new Set();
    nqa(pEl, 'measure').forEach((pmEl, mi) => {
      const starts = new Set(), stops = new Set();
      for (const eEl of nqa(pmEl, 'ending')) {
        const nums = mxmlEndingNumbers(eEl);
        const type = (eEl.getAttribute('type') || '').trim().toLowerCase();
        // 'discontinue' closes the bracket too; it only says the line does
        // not run on to the next ending.
        if (type === 'start') nums.forEach(n => starts.add(n));
        else nums.forEach(n => stops.add(n));
      }
      starts.forEach(n => open.add(n));
      if (open.size && !mxmlEndingsAt.has(mi)) mxmlEndingsAt.set(mi, new Set(open));
      stops.forEach(n => open.delete(n));
    });
  });

  partEls.forEach((partEl, pi) => {
    const part = {
      name:    partNames[pi] || `Part ${pi+1}`,
      instrument: 'Piano',
      volume:  1,
      osc:     'triangle',
      muted:   false,
      staves:  [],
    };

    // Determine number of staves for this part from part-list attributes
    const staffEl = nq(partList[pi], 'staff') || nq(partList[pi], 'staff-layout');
    const numStaves = partList[pi] ? parseInt(nq(partList[pi], 'staff')?.textContent) || 1 : 1;

    for (let s = 0; s < numStaves; s++) {
      part.staves.push({
        measures: [],
        clef: 'treble',
        transposition: 0,
        midiProgram: 0,
        midiChannel: pi * numStaves + s,
        pan: pi === 0 ? -0.3 : 0.3,
      });
    }

    let divisions    = 4;
    let curTimeSigNum= 4, curTimeSigDen=4;
    let curKeySig    = 0;
    let clefType     = 'treble';
    let firstMeasure = true;

    const measureEls = nqa(partEl, 'measure');

    measureEls.forEach(mEl => {
      const measure = {
        timeSigNum: null, timeSigDen: null, keySig: null, lineBreak: false, notes: [],
      };

      // Attributes
      const attrs = nq(mEl, 'attributes');
      if (attrs) {
        const divEl = nq(attrs, 'divisions');
        if (divEl) divisions = parseInt(divEl.textContent) || 4;

        const keyEl = nq(attrs, 'key');
        if (keyEl) {
          const fifths = nq(keyEl, 'fifths');
          if (fifths) { curKeySig = parseInt(fifths.textContent) || 0; measure.keySig = curKeySig; }
        }

        const timeEl = nq(attrs, 'time');
        if (timeEl) {
          const beats = nq(timeEl, 'beats');
          const bt    = nq(timeEl, 'beat-type');
          if (beats && bt) { curTimeSigNum = parseInt(beats.textContent) || 4; curTimeSigDen = parseInt(bt.textContent) || 4; measure.timeSigNum = curTimeSigNum; measure.timeSigDen = curTimeSigDen; }
        }

        const clefEl = nq(attrs, 'clef');
        if (clefEl) {
          const sign = (txt(clefEl, 'sign') || 'G').toUpperCase();
          clefType = (sign === 'F') ? 'bass' : 'treble';
          // Clef per staff
          const staffIdxEl = nq(clefEl, 'number');
          const staffIdx = staffIdxEl ? (parseInt(staffIdxEl.textContent) || 1) : 1;
          const si = Math.min(staffIdx - 1, part.staves.length - 1);
          if (part.staves[si]) part.staves[si].clef = clefType;
        }
      }

      if (firstMeasure) {
        if (measure.keySig === null) measure.keySig = 0;
        if (measure.timeSigNum === null) { measure.timeSigNum = curTimeSigNum; measure.timeSigDen = curTimeSigDen; }
        firstMeasure = false;
      }

      // Tempo from <sound tempo="…"> (usually inside <direction>). Only the
      // first tempo in a measure counts — a mid-measure change is rare and
      // Pauta's model stores one tempo per measure anyway. Like the other
      // measure-level flags it is collected here and stamped onto the staves
      // after the loop, since the local `measure` object is only a carrier.
      const tempoSound = nqa(mEl, 'sound').find(el => el.getAttribute('tempo'));
      if (tempoSound) {
        const bpm = parseFloat(tempoSound.getAttribute('tempo'));
        const measIdxT = measureEls.indexOf(mEl);
        if (bpm > 0 && !mxmlTempoAt.has(measIdxT)) {
          mxmlTempoAt.set(measIdxT, { bpm, name: `${Math.round(bpm)} BPM` });
        }
      }

      // Harmony (chord symbols) — may appear before/after notes
      const harmonEls = nqa(mEl, 'harmony');
      const harmonyMap = new Map(); // beat → string
      let harmonyBeat = 0;
      harmonEls.forEach(hEl => {
        const rootEl = nq(hEl, 'root');
        const kindEl = nq(hEl, 'kind');
        if (rootEl) {
          const rootStep = txt(rootEl, 'root-step') || '';
          const rootAlt  = txt(rootEl, 'root-alter');
          let sym = rootStep;
          if (rootAlt === '1') sym += '#';
          else if (rootAlt === '-1') sym += 'b';
          if (kindEl) {
            const kindText = kindEl.textContent.trim();
            const kindMap = {
              'major':'','minor':'m','augmented':'aug','diminished':'dim',
              'dominant':'7','major-seventh':'maj7','minor-seventh':'m7',
              'diminished-seventh':'dim7','augmented-seventh':'aug7',
              'major-ninth':'maj9','minor-ninth':'m9','dominant-ninth':'9',
              'suspended-fourth':'sus4','suspended-second':'sus2',
              'major-sixth':'6','minor-sixth':'m6','power':'5',
            };
            sym += kindMap[kindText] || kindText;
          }
          harmonyMap.set(harmonyBeat, sym);
        }
        harmonyBeat += 1;
      });

      // Notes
      const noteEls = nqa(mEl, 'note');
      let lastNote = null;
      let beatPos  = 0;
      let harmonyIdx = 0;

      noteEls.forEach(noteEl => {
        const isChord = nq(noteEl, 'chord') !== null;
        const isRest  = nq(noteEl, 'rest') !== null;

        // Staff index (for multi-stave parts)
        let si = 0;
        const staffEl2 = nq(noteEl, 'staff');
        if (staffEl2) si = Math.min(parseInt(staffEl2.textContent) - 1, part.staves.length - 1);

        // Pitch
        let pitch = 60, alter = 0;
        if (!isRest) {
          const pitchEl = nq(noteEl, 'pitch');
          if (pitchEl) {
            const step   = txt(pitchEl, 'step') || 'C';
            const octave = parseInt(txt(pitchEl, 'octave')) || 4;
            const altEl  = nq(pitchEl, 'alter');
            alter = altEl ? parseFloat(altEl.textContent) || 0 : 0;
            pitch = mxmlPitch(step, octave, alter);
          }
        }

        // Duration
        const durEl    = nq(noteEl, 'duration');
        const durDiv   = durEl ? parseFloat(durEl.textContent) || 0 : 0;
        const typeEl   = nq(noteEl, 'type');
        const typeStr  = typeEl ? typeEl.textContent : '';
        const durCode  = mxmlDuration(typeStr, durDiv, divisions);
        const dotCount = nqa(noteEl, 'dot').length;

        // Tie
        const tieEl    = nq(noteEl, 'tie');
        const tieStart = nqa(noteEl, 'tie').filter(t => t.getAttribute('type') === 'start').length > 0;

        // Notehead
        const headEl = nq(noteEl, 'notehead');
        const notehead = headEl ? headEl.textContent.trim() : null;

        // Voice
        const voiceEl = nq(noteEl, 'voice');
        const voice   = voiceEl ? parseInt(voiceEl.textContent) || 1 : 1;

        // Dynamics from <direction> elements (collected per measure, applied to first note after)
        // Simplified: we just look for dynamics in <direction> elements preceding this note

        if (isChord && lastNote) {
          // Extra pitch on chord — same shape as every other note's chord
          // tones ({pitch, accidental}), so _repairNote keeps it instead of
          // filtering out a bare number.
          if (!lastNote.extraPitches) lastNote.extraPitches = [];
          lastNote.extraPitches.push({ pitch, accidental: mxmlAccidental(alter) });
          return;
        }

        if (isRest) {
          const note = {
            type: 'rest', duration: durCode, dots: dotCount,
            accidental: null, voice, pitch: 60,
          };
          // Assign chord symbol if harmony maps to this beat
          const hSym = harmonyMap.get(harmonyIdx);
          if (hSym) note.chordSymbol = hSym;
          harmonyIdx++;
          // Need to route to correct stave
          let targetStave = part.staves[si] || part.staves[0];
          targetStave.measures = targetStave.measures || [];
          if (!targetStave.measures[measureEls.indexOf(mEl)]) {
            // Ensure all staves have same measure count
            part.staves.forEach((st, sIdx) => {
              while (st.measures.length < measureEls.indexOf(mEl) + 1) {
                st.measures.push({ timeSigNum: null, timeSigDen: null, keySig: null, lineBreak: false, notes: [] });
              }
            });
          }
          const measIdx = measureEls.indexOf(mEl);
          targetStave = part.staves[si] || part.staves[0];
          while (targetStave.measures.length <= measIdx) {
            targetStave.measures.push({ timeSigNum: null, timeSigDen: null, keySig: null, lineBreak: false, notes: [] });
          }
          targetStave.measures[measIdx].notes.push(note);
          lastNote = note;
          beatPos += durDiv;
          return;
        }

        // Regular note
        const artic = mxmlArticulation(noteEl);
        const fingElMx = nq(noteEl, 'fingering');
        const fingText = fingElMx ? (fingElMx.textContent || '').trim() : '';
        const note = {
          type: 'note', duration: durCode, dots: dotCount,
          accidental: mxmlAccidental(alter),
          voice, pitch, tieToNext: tieStart || undefined,
          notehead: notehead || undefined,
          articulation: artic || undefined,
          fingering: fingText || undefined,
        };

        // Chord symbol
        const hSym2 = harmonyMap.get(harmonyIdx);
        if (hSym2) note.chordSymbol = hSym2;
        harmonyIdx++;

        // Direction dynamics — look for <direction><direction-type><dynamics> elements
        const directions = nqa(mEl, 'direction');
        for (const dEl of directions) {
          const dirType = nq(dEl, 'direction-type');
          if (dirType) {
            const dynEl = nq(dirType, 'dynamics');
            if (dynEl) {
              const dynChild = dynEl.children[0];
              if (dynChild) note.dynamic = dynChild.localName;
            }
          }
        }

        // Route to correct stave
        const measIdx = measureEls.indexOf(mEl);
        let targetStave2 = part.staves[si] || part.staves[0];
        while (targetStave2.measures.length <= measIdx) {
          targetStave2.measures.push({ timeSigNum: null, timeSigDen: null, keySig: null, lineBreak: false, notes: [] });
        }
        targetStave2.measures[measIdx].notes.push(note);
        lastNote = note;
        beatPos += durDiv;
      });
    });

    // Fill in missing measures for staves that have fewer measures
    const maxMeas = Math.max(...part.staves.map(s => s.measures.length));
    part.staves.forEach(stave => {
      while (stave.measures.length < maxMeas) {
        stave.measures.push({ timeSigNum: null, timeSigDen: null, keySig: null, lineBreak: false, notes: [] });
      }
      // Apply time/key sigs missing from later measures
      let lastTSN = null, lastTSD = null, lastKS = null;
      stave.measures.forEach((m, idx) => {
        if (m.timeSigNum !== null) { lastTSN = m.timeSigNum; lastTSD = m.timeSigDen; }
        if (m.keySig !== null) lastKS = m.keySig;
        // Inherit key/time from first measure if not set
        if (idx > 0) {
          if (m.timeSigNum === null && lastTSN !== null) { m.timeSigNum = lastTSN; m.timeSigDen = lastTSD; }
          if (m.keySig === null && lastKS !== null) m.keySig = lastKS;
        }
      });
    });

    // Stamp the score-wide flags collected above onto every stave of this
    // part, now that all of them have their measures. The `measure` object
    // built inside the loop is only ever a carrier for key and time sig, so
    // flags written onto it were discarded before they reached a stave.
    const stampFlag = (mi, apply) => {
      for (const stave of part.staves) {
        const m = stave.measures[mi];
        if (m) apply(m);
      }
    };
    mxmlLineBreakAt.forEach(mi => stampFlag(mi, m => { m.lineBreak = true; }));
    for (const [mi, keys] of mxmlMarkersAt) {
      stampFlag(mi, m => { for (const k of keys) m[k] = true; });
    }
    for (const [mi, value] of mxmlBarlineAt) {
      stampFlag(mi, m => { m.barline = value; });
    }
    for (const [mi, tempo] of mxmlTempoAt) {
      stampFlag(mi, m => { if (!m.tempo) m.tempo = tempo; });
    }
    for (const [mi, nums] of mxmlEndingsAt) {
      stampFlag(mi, m => { m.ending = [...nums].sort((a, b) => a - b); });
    }

    score.parts.push(part);
  });

  // Copy first part's stave measures to all parts (MusicXML-only parts may share)
  // Ensure measurements aren't lost for non-first parts
  if (!score.slurs)          score.slurs          = [];
  if (!score.hairpins)       score.hairpins       = [];
  if (!score.rehearsalMarks) score.rehearsalMarks = [];
  if (!score.staffTexts)     score.staffTexts     = [];

  return score;
}

// ── MSCX Exporter ────────────────────────────────────────────────
function exportMSCX() {
  return exportMSCXFromScore(APP.score);
}

// Shared MSCX exporter — works for full score or extracted part
function exportMSCXFromScore(s) {
  const esc = t => (t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const am  = {'#':'accidentalSharp','b':'accidentalFlat','n':'accidentalNatural'};
  const dynMap = {pppp:'pppp',ppp:'ppp',pp:'pp',p:'p',mp:'mp',mf:'mf',f:'f',ff:'ff',fff:'fff',ffff:'ffff',sfz:'sfz',fp:'fp',sfp:'sfp',rfz:'rfz'};

  // The header mirrors MuseScore 4's own: the score metadata is metaTags
  // (not the MuseScore 3 <Title>), a Division declares the tick resolution
  // every durationType is measured in, and each Part names its instrument so
  // MuseScore can pick a sound. Pauta-only elements sit alongside these and
  // are skipped on import by a program that does not know them.
  let x = `<?xml version="1.0" encoding="UTF-8"?>\n<museScore version="4.70">\n`;
  x += `  <programVersion>4.7.5</programVersion>\n`;
  x += `  <Score>\n`;
  x += `    <Division>480</Division>\n`;
  x += `    <metaTag name="workTitle">${esc(s.title)}</metaTag>\n`;
  x += `    <metaTag name="composer">${esc(s.composer || '')}</metaTag>\n`;
  const exportShowMN   = s.showMeasureNumbers ?? APP.showMeasureNumbers;
  const exportShowMMR  = s.showMultiMeasureRests ?? APP.showMultiMeasureRests;
  x += `    <PautaEngravingSettings showMeasureNumbers="${exportShowMN?'1':'0'}" showMultiMeasureRests="${exportShowMMR?'1':'0'}"/>\n`;
  // Slurs and hairpins carry absolute (stave, measure, note) coordinates, so
  // they round-trip exactly as Pauta-only tags the way MuseScore ignores
  // PautaEngravingSettings above. The per-staff <Spanner> form MuseScore uses
  // anchors spanners inside the measure where they start; a collapsed copy
  // with only end deltas cannot be read back, so it is not written.
  if (Array.isArray(s.slurs) && s.slurs.length) {
    x += `    <PautaSlurs>\n`;
    for (const sl of s.slurs) {
      x += `      <Slur si="${sl.si|0}" startMi="${sl.startMi|0}" startNi="${sl.startNi|0}"` +
           ` endMi="${sl.endMi|0}" endNi="${sl.endNi|0}"/>\n`;
    }
    x += `    </PautaSlurs>\n`;
  }
  if (Array.isArray(s.hairpins) && s.hairpins.length) {
    x += `    <PautaHairpins>\n`;
    for (const h of s.hairpins) {
      const type = h.type === 'cresc' ? 'cresc' : 'dim';
      x += `      <HairPin si="${h.si|0}" type="${type}" startMi="${h.startMi|0}" startNi="${h.startNi|0}"` +
           ` endMi="${h.endMi|0}" endNi="${h.endNi|0}"/>\n`;
    }
    x += `    </PautaHairpins>\n`;
  }

  // Part metadata. MuseScore groups the top-level content staves into parts
  // by order, so each <Part> declares one bare <Staff> per stave it owns (no
  // id of its own) plus the instrument it plays.
  s.parts.forEach((part, pi) => {
    const [instrId, instrumentId, program] = mscxInstrumentFor(part);
    x += `    <Part id="${pi + 1}">\n`;
    (part.staves || []).forEach(() => { x += `      <Staff/>\n`; });
    x += `      <trackName>${esc(part.name)}</trackName>\n`;
    x += `      <Instrument id="${esc(instrId)}">\n`;
    x += `        <longName>${esc(part.name)}</longName>\n`;
    x += `        <trackName></trackName>\n`;
    x += `        <instrumentId>${esc(instrumentId)}</instrumentId>\n`;
    x += `        <Channel><program value="${program}"/></Channel>\n`;
    x += `      </Instrument>\n`;
    x += `    </Part>\n`;
  });

  const staves = s.parts.flatMap(p => p.staves);

  // Helper: global stave index offset for a part
  const gsiOf = (partIdx) => s.parts.slice(0, partIdx).reduce((a,p) => a + p.staves.length, 0);

  staves.forEach((stave, si) => {
    x += `    <Staff id="${si+1}">\n`;

    stave.measures.forEach((m, mi) => {
      // Resolve time sig for this measure (inherits from previous if not set)
      let tsNum = m.timeSigNum, tsDen = m.timeSigDen;
      if (tsNum === null || tsNum === undefined) {
        for (let pm = mi - 1; pm >= 0; pm--) {
          const pm_tn = stave.measures[pm]?.timeSigNum;
          const pm_td = stave.measures[pm]?.timeSigDen;
          if (pm_tn !== null && pm_tn !== undefined) { tsNum = pm_tn; tsDen = pm_td; break; }
        }
        if (tsNum === null || tsNum === undefined) { tsNum = 4; tsDen = 4; }
      }

      // Measure len attribute
      let measureLen = `${tsNum}/${tsDen}`;
      if (m.pickup) {
        const puBeats = m.pickup.num * (4 / m.pickup.den);
        const puTsNum = puBeats;
        const g = ((a,b) => { while(b){let t=b;b=a%b;a=t} return a; })(Math.round(puTsNum * tsDen), tsDen);
        const num = Math.round(puTsNum * tsDen) / g;
        const den = tsDen / g;
        measureLen = `${num}/${den}`;
      }

      x += `      <Measure number="${mi+1}" len="${measureLen}">\n`;

// The stave's own clef opens the staff; a measure-level clef records a
      // mid-score change. Reading m.clef alone shipped every staff as treble,
      // so bass and alto clefs never left the file correctly.
      if (mi === 0 || m.clef) {
        const clefCode = CLEF_TO_MSCX[m.clef || stave.clef] || 'G';
        x += `        <Clef>\n          <concertClefType>${clefCode}</concertClefType>\n`;
        x += `          <transposingClefType>${clefCode}</transposingClefType>\n        </Clef>\n`;
      }

      // Rehearsal mark
      const rm = (s.rehearsalMarks||[]).find(r => r.mi === mi);
      if (rm) x += `        <RehearsalMark>\n          <text>${esc(rm.label)}</text>\n        </RehearsalMark>\n`;

      // Navigation markers and system break. These belong to the score, so
      // only the reference stave emits them; repairScore spreads them back
      // over every stave when the file is read in. Writing them per stave
      // would hand MuseScore a duplicate marker on every staff.
      if (si === 0) {
        for (const key of MARKER_KEYS) {
          if (!m[key]) continue;
          const { tag, subtype } = MARKER_MSCX[key];
          x += `        <${tag}>\n          <subtype>${subtype}</subtype>\n        </${tag}>\n`;
        }
        if (m.lineBreak) x += `        <LayoutBreak>\n          <subtype>system</subtype>\n        </LayoutBreak>\n`;
        // A volta carries its membership on every measure it covers rather
        // than as a bracket with two ends, so round-tripping needs no span
        // bookkeeping: import just reads the numbers back. MuseScore spells
        // voltas as spanners and will drop this, the same way it already
        // ignores PautaEngravingSettings above.
        if (Array.isArray(m.ending) && m.ending.length) {
          x += `        <Volta>\n          <numbers>${m.ending.join(',')}</numbers>\n        </Volta>\n`;
        }
      }

      // Tempo
      if (m.tempo && si === 0) {
        x += `        <Tempo>\n          <tempo>${(m.tempo.bpm/60).toFixed(4)}</tempo>\n`;
        x += `          <text>${esc(m.tempo.name)}</text>\n        </Tempo>\n`;
      }

      if (m.keySig !== null && m.keySig !== undefined)
        x += `        <KeySig><accidental>${m.keySig}</accidental></KeySig>\n`;
      if (m.timeSigNum !== null && m.timeSigNum !== undefined)
        x += `        <TimeSig><sigN>${m.timeSigNum}</sigN><sigD>${m.timeSigDen}</sigD></TimeSig>\n`;

      // Group notes by voice
      const voices = {};
      m.notes.forEach(n => {
        const v = n.voice || 1;
        if (!voices[v]) voices[v] = [];
        voices[v].push(n);
      });

      const writeNoteEl = (n, insideVoice) => {
        const durType = VEX_TO_MSCX[n.duration] || 'quarter';
        const vAttr = (insideVoice) ? '' : ` voice="${n.voice||1}"`;
        if (n.type === 'rest') {
          x += `          <Rest${vAttr}>\n`;
          x += `            <durationType>${durType}</durationType>\n`;
          if (n.dots) x += `            <dots>${n.dots}</dots>\n`;
          x += `          </Rest>\n`;
        } else {
          x += `          <Chord${vAttr}>\n`;
          x += `            <durationType>${durType}</durationType>\n`;
          if (n.dots) x += `            <dots>${n.dots}</dots>\n`;

          // Dynamic on this note
          if (n.dynamic) {
            x += `            <Dynamic>\n              <subtype>${dynMap[n.dynamic]||n.dynamic}</subtype>\n            </Dynamic>\n`;
          }

          // Articulation — MuseScore expects one <Articulation> per subtype,
          // so a Pauta combo ("staccato+tenuto") becomes two of them.
          if (n.articulation) {
            n.articulation.split('+').filter(s => s).forEach(sub => {
              x += `            <Articulation>\n              <subtype>${esc(sub)}</subtype>\n            </Articulation>\n`;
            });
          }

          // Fingering — same annotation shape MuseScore uses inside a Chord
          if (n.fingering) {
            x += `            <Fingering>\n              <text>${esc(n.fingering)}</text>\n            </Fingering>\n`;
          }

          // Staff text
          if (n.staffText) {
            x += `            <StaffText>\n              <text>${esc(n.staffText)}</text>\n            </StaffText>\n`;
          }

          // Chord symbol
          if (n.chordSymbol) {
            x += `            <Harmony>\n              <root>${esc(n.chordSymbol)}</root>\n            </Harmony>\n`;
          }

          // Primary note
          const writeNote = (pitch, acc, primary) => {
            x += `            <Note>\n              <pitch>${pitch}</pitch>\n`;
            if (acc) x += `              <Accidental><subtype>${am[acc]||'accidentalNatural'}</subtype></Accidental>\n`;
            // These describe the chord as a whole, so only the primary note
            // carries them — the same way MuseScore hangs per-chord extras
            // on the first note of the group.
            if (primary && n.notehead)         x += `              <head>${esc(n.notehead)}</head>\n`;
            if (primary && n.stringNum)        x += `              <stringNum>${n.stringNum}</stringNum>\n`;
            if (primary && n.woodwindFingering) x += `              <woodwindFingering>${esc(n.woodwindFingering)}</woodwindFingering>\n`;
            x += `            </Note>\n`;
          };
          writeNote(n.pitch, n.accidental, true);

          // Extra chord pitches
          (n.extraPitches||[]).forEach(ep => writeNote(ep.pitch, ep.accidental, false));

          // Lyric
          if (n.lyric) {
            x += `            <Lyrics>\n`;
            x += `              <text>${esc(n.lyric.text)}</text>\n`;
            if (n.lyric.separator === 'dash') x += `              <syllabic>middle</syllabic>\n`;
            x += `            </Lyrics>\n`;
          }

          // Tie to next
          if (n.tieToNext) x += `            <Tie/>\n`;

          x += `          </Chord>\n`;
        }
      };

      Object.keys(voices).sort((a,b) => a-b).forEach(v => {
        // MuseScore leaves the attribute off <voice> and reads the voices
        // back by their order in the measure; the exporter matches that.
        x += `        <voice>\n`;
        // One <Tuplet> per run of notes that share a group id, opened before
        // its first note and closed with <endTuplet/> — the shape MuseScore
        // writes, and the only way to keep two adjacent groups apart.
        let openGroup = null;
        voices[v].forEach(n => {
          const gid = n.tuplet ? n.tuplet.groupId : null;
          if (gid !== openGroup) {
            if (openGroup !== null) x += `          <endTuplet/>\n`;
            if (gid !== null) {
              x += `          <Tuplet>\n`;
              x += `            <normalNotes>${n.tuplet.den}</normalNotes>\n`;
              x += `            <actualNotes>${n.tuplet.num}</actualNotes>\n`;
              x += `            <baseNote>${VEX_TO_MSCX[n.duration] || 'quarter'}</baseNote>\n`;
              x += `          </Tuplet>\n`;
            }
            openGroup = gid;
          }
          writeNoteEl(n, true);
        });
        if (openGroup !== null) x += `          <endTuplet/>\n`;
        x += `        </voice>\n`;
      });

      // Barline. Unlike the score-wide markers above this is stored per
      // staff, which is how MuseScore writes it too, so every stave emits
      // its own rather than only the reference one.
      if (m.barline && BARLINE_MSCX[m.barline]) {
        const location = m.barline === 'repeat_begin' ? 'left' : 'right';
        x += `        <BarLine location="${location}">\n`;
        x += `          <subtype>${BARLINE_MSCX[m.barline]}</subtype>\n`;
        x += `        </BarLine>\n`;
      }

      x += `      </Measure>\n`;
    });

    x += `    </Staff>\n`;
  });

  x += '  </Score>\n</museScore>';
  return x;
}

// ── Preludio export ────────────────────────────────────────────────────
// Exports a single part as one-part MusicXML that the Preludio apps can drop
// back in: a plain <score-partwise> with <TimeSig>, <Rest>, <duration> and the
// measure-level pickup that the learner-facing importers read back. Pauta's own
// MSCX export is a multi-part <museScore> with Pauta-only tags; this writes the
// partwise shape the Preludio apps consume.
function exportPreludioPart(s, partIdx = 0) {
  const part = (s && Array.isArray(s.parts)) ? s.parts[partIdx] : null;
  const stave = part && Array.isArray(part.staves) && part.staves.length ? part.staves[0] : null;
  const measures = (stave && Array.isArray(stave.measures)) ? stave.measures : [];
  const esc = t => (t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const beatsOf = n => THEORY.durBeats(n.duration, n.dots, n.tuplet) || 1;
  const typeName = b => b >= 4 ? 'whole' : b >= 2 ? 'half' : b >= 1 ? 'quarter' : b >= 0.5 ? 'eighth' : b >= 0.25 ? '16th' : '32nd';

  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
  lines.push('<score-partwise version="4.0">');
  lines.push('  <part-list><score-part id="P1"><part-name>' + esc(s.title || (part && part.name) || 'Piano') + '</part-name></score-part></part-list>');
  lines.push('  <part id="P1">');
  measures.forEach((m, mi) => {
    const tsNum = m.timeSigNum || 4, tsDen = m.timeSigDen || 4;
    const tsBeats = tsNum * 4 / tsDen;               // in quarter-note beats
    const pickupBeats = m.pickup ? (m.pickup.num * 4) / m.pickup.den : 0;
    const lenBeats = (mi === 0 && pickupBeats > 0) ? pickupBeats : tsBeats;
    lines.push('      <measure number="' + (mi + 1) + '"' + (mi === 0 && pickupBeats > 0 && Math.abs(lenBeats - tsBeats) > 1e-9 ? ' len="' + (lenBeats * tsDen / 4) + '/' + tsDen + '"' : '') + '>');
    lines.push('        <attributes>');
    lines.push('          <divisions>480</divisions>');
    if (m.keySig !== null && m.keySig !== undefined) lines.push('          <key><fifths>' + m.keySig + '</fifths></key>');
    lines.push('          <time><beats>' + tsNum + '</beats><beat-type>' + tsDen + '</beat-type></time>');
    lines.push('          <clef><sign>' + (stave.clef === 'bass' ? 'F' : 'G') + '</sign><line>' + (stave.clef === 'bass' ? 4 : 2) + '</line></clef>');
    lines.push('        </attributes>');
    (m.notes || []).forEach(n => {
      const dur = beatsOf(n);
      lines.push('        <note>');
      if (n.type === 'rest') {
        lines.push('          <rest/>');
      } else {
        const midi = n.pitch || 60;
        const pc = ((midi % 12) + 12) % 12;
        // Write a fully explicit spelling (step + alter + octave) so the
        // exported part is self-contained: Preludio's importer does not read
        // the <key> signature, so every accidental must be on the note itself.
        // F# and Bb use the spellings Preludio's lessons know; other black
        // keys use conventional sharp spelling.
        let step, alter, octave;
        if (pc === 6) { step = 'F'; alter = 1; octave = Math.floor(midi / 12) - 1; }            // F#
        else if (pc === 10) { step = 'B'; alter = -1; octave = Math.floor((midi + 1) / 12) - 1; } // Bb
        else if (pc === 1) { step = 'C'; alter = 1; octave = Math.floor(midi / 12) - 1; }        // C#
        else if (pc === 3) { step = 'D'; alter = 1; octave = Math.floor(midi / 12) - 1; }        // D#
        else if (pc === 8) { step = 'G'; alter = 1; octave = Math.floor(midi / 12) - 1; }        // G#
        else { step = ['C', 'D', 'E', 'F', 'G', 'A', 'B'][PC_TO_DIA[pc]]; alter = 0; octave = Math.floor(midi / 12) - 1; } // natural
        lines.push('          <pitch><step>' + step + '</step>');
        if (alter) lines.push('          <alter>' + alter + '</alter>');
        lines.push('          <octave>' + octave + '</octave></pitch>');
      }
      lines.push('          <duration>' + Math.max(1, Math.round(dur * 480)) + '</duration>');
      lines.push('          <type>' + typeName(dur) + '</type>');
      if (n.dots) lines.push('          <dot/>');
      lines.push('        </note>');
    });
    lines.push('      </measure>');
  });
  lines.push('  </part>');
  lines.push('</score-partwise>');
  return lines.join('\n');
}

// ── Assign notation functions to SCORE namespace ─────────
[createScore, addInstrumentToScore, removeInstrumentFromScore, mkNote, mkRest, emptyMeasure, repairScore,
 validateScore, adoptScore, commitChange, setTimeSig, setKeySig, toggleMarker, clearMarkers,
 setLineBreak, parseMSCX, parseMusicXML, firstStave,
 exportMSCX, exportMSCXFromScore, exportPreludioPart
].forEach(fn => { SCORE[fn.name] = fn; });
