// ── Note Navigation ───────────────────────────────────────────────
/**
 * @namespace AUDIO
 * Audio playback, note navigation, undo/redo, export, welcome.
 * Provides: navigateNote, insertMeasure, addMeasure, navigateStaff,
 * pushUndo, undo, redo, showExportDialog, confirmExportAudio,
 * showExportPDFDialog, confirmExportPDF, showWelcomeModal,
 * closeWelcome,
 * togglePlayback, rewindPlayback, toggleCountIn,
 * setMetronomeSubdivision, toggleMetronome,

// ── Note Navigation ───────────────────────────────────────────────
 * stopPlayback, _updateDocTitle.
 */
const AUDIO = {};
// Arrow Left/Right move the selection through notes in the score.
// Arrow Up/Down are already used for octave; we keep that but also handle
// Shift+Arrow for navigating across measures.
function navigateNote(direction, extend) {
  // direction: +1 = forward, -1 = backward
  // extend: true  = Shift+Arrow (extend selection range)
  //         false = plain Arrow (reset range anchor)
  const mi = APP.selectedMeasure;
  const si = APP.selectedStaff;
  const m  = getMeasureBySI(si, mi);
  if (!m) return;

  if (!extend) {
    APP.selStartIdx = -1;
  } else if (APP.selStartIdx < 0) {
    APP.selStartIdx = APP.selectedNoteIdx >= 0 ? APP.selectedNoteIdx : 0;
  }

  // Filter notes for current voice
  const voiceNotes = m.notes.map((n,i) => ({n,i}))
                             .filter(({n}) => (n.voice||1) === APP.curVoice);

  if (direction === 1) {
    // Move to next note in this measure
    const cur = voiceNotes.findIndex(({i}) => i === APP.selectedNoteIdx);
    if (cur < voiceNotes.length - 1) {
      APP.selectedNoteIdx = voiceNotes[cur + 1].i;
    } else {
      // Move to next measure
      const nextMi = mi + 1;
      const nM = firstStave(APP.score)?.measures.length || 0;
      if (nextMi < nM) {
        if (!extend) {
          APP.selectedMeasure = nextMi;
          const nextM = getMeasureBySI(si, nextMi);
          const nextVN = (nextM?.notes || []).map((n,i)=>({n,i})).filter(({n})=>(n.voice||1)===APP.curVoice);
          APP.selectedNoteIdx = nextVN.length ? nextVN[0].i : 0;
        }
        // Current range model is measure-local. Keep an active range stable
        // rather than silently losing it at a measure boundary.
      }
    }
  } else {
    // Move to previous note in this measure
    const cur = voiceNotes.findIndex(({i}) => i === APP.selectedNoteIdx);
    if (cur > 0) {
      APP.selectedNoteIdx = voiceNotes[cur - 1].i;
    } else if (mi > 0) {
      // Move to previous measure, last note
      if (!extend) {
        APP.selectedMeasure = mi - 1;
        const prevM = getMeasureBySI(si, mi - 1);
        const prevVN = (prevM?.notes || []).map((n,i)=>({n,i})).filter(({n})=>(n.voice||1)===APP.curVoice);
        APP.selectedNoteIdx = prevVN.length ? prevVN[prevVN.length - 1].i : 0;
      }
      // Current range model is measure-local. Keep an active range stable
      // rather than silently losing it at a measure boundary.
    }
  }
  RENDER.renderSelection();
  RENDER.scrollToSelectedMeasure();
  const n = getMeasureBySI(APP.selectedStaff, APP.selectedMeasure)?.notes[APP.selectedNoteIdx];
  if (n) {
    const label = n.type === 'rest'
      ? `Rest (${VEX_TO_MSCX[n.duration]||n.duration})`
      : `${NOTE_NAMES[PC_TO_DIA[n.pitch%12]].toUpperCase()}${Math.floor(n.pitch/12)-1}`;
    UI.showToast(label);
  }
}
function insertMeasure() {
  try { _require({ forbid: ['marking'] }); } catch(e) { UI.showToast(e.message); return; }
  const mi = APP.selectedMeasure;
  const prevM = mi > 0 ? firstStave(APP.score)?.measures[mi - 1] : null;
  const m = { timeSigNum: prevM?.timeSigNum ?? null, timeSigDen: prevM?.timeSigDen ?? null, keySig: prevM?.keySig ?? null, lineBreak: false, notes: [SCORE.mkRest('w')] };
  SCORE.commitChange(score => {
    score.parts.forEach(p => p.staves.forEach(s => s.measures.splice(mi, 0, JSON.parse(JSON.stringify(m)))));
    shiftMeasureRefs(score, mi, 'insert');
    APP.selectedNoteIdx = -1;
  }, { toast: 'Measure inserted' });
  _auditAnnotationsAfterEdit(APP.score, 'insertMeasure', mi);
}
function addMeasure() {
  try { _require({ forbid: ['marking'] }); } catch(e) { UI.showToast(e.message); return; }
  SCORE.commitChange(score => {
    score.parts.forEach(p => p.staves.forEach(s => s.measures.push(SCORE.emptyMeasure())));
  }, { toast: 'Measure added' });
  _auditAnnotationsAfterEdit(APP.score, 'addMeasure', APP.score.parts[0]?.staves[0]?.measures?.length - 1);
}

function navigateStaff(dir) {
  const nStaves = APP.score.parts.reduce((s, p) => s + p.staves.length, 0);
  const next = APP.selectedStaff + dir;
  if (next < 0 || next >= nStaves) return;
  APP.selectedStaff = next;
  APP.selectedNoteIdx = -1;
  RENDER.renderSelection();
  RENDER.scrollToSelectedMeasure();
  UI.showToast('Staff ' + (APP.selectedStaff + 1));
}

// ── Undo/Redo ────────────────────────────────────────────────────
// Uses structuredClone() (3-5× faster than JSON round-trip, no type loss).
// Falls back to JSON for environments that don't support it (Safari < 15.4).
const _cloneScore = typeof structuredClone === 'function'
  ? s => structuredClone(s)
  : s => JSON.parse(JSON.stringify(s));

// Lightweight dirty check: compare measure counts + last-note fingerprint
// so we skip pushing if nothing actually changed (e.g. double-key on empty measure).
function _scoreFingerprint(score) {
  if (!score) return '';
  try {
    const s = JSON.stringify(score);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) + s.charCodeAt(i);
    return (h >>> 0).toString(36);
  } catch(e) { return Math.random().toString(); }
}

function _snapshotUIState() {
  return {
    selectedMeasure: APP.selectedMeasure,
    selectedStaff: APP.selectedStaff,
    selectedNoteIdx: APP.selectedNoteIdx,
    selStartIdx: APP.selStartIdx,
    inputMode: APP.inputMode,
    chordMode: APP.chordMode,
    markingMode: APP.markingMode,
    markingStart: APP.markingStart,
    curDur: APP.curDur,
    curDot: APP.curDot,
    curRest: APP.curRest,
    curAcc: APP.curAcc,
    curOctave: APP.curOctave,
    curVoice: APP.curVoice,
    curTuplet: APP.curTuplet,
    tupletPending: APP.tupletPending,
    tupletGroupId: APP.tupletGroupId,
  };
}
function _restoreUIState(snapshot) {
  if (!snapshot) return;
  Object.assign(APP, snapshot);
  // Tuplet state lives in the snapshot too; refresh the palette/banner so an
  // undo back into (or out of) a triplet group is visible immediately.
  _syncTupletButton();
}
function _uiFingerprint() {
  return JSON.stringify(_snapshotUIState());
}
function pushUndo() {
  const fp = _scoreFingerprint(APP.score) + '|' + _uiFingerprint();
  if (APP._lastUndoFP === fp) return;
  APP._lastUndoFP = fp;
  APP.undoStack.push({ score: _cloneScore(APP.score), ui: _cloneScore(_snapshotUIState()) });
  APP.redoStack = [];
  if (APP.undoStack.length > 60) APP.undoStack.shift();
}
function undo() {
  if (!APP.undoStack.length) { UI.showToast('Nothing to undo'); return; }
  APP.redoStack.push({ score: _cloneScore(APP.score), ui: _cloneScore(_snapshotUIState()) });
  const entry = APP.undoStack.pop();
  APP.score = entry.score;
  _restoreUIState(entry.ui);
  APP._lastUndoFP = _scoreFingerprint(APP.score);
  _checkInvariants(APP.score);
  RENDER.renderScore(); UI.showToast('Undo');
}
function redo() {
  if (!APP.redoStack.length) { UI.showToast('Nothing to redo'); return; }
  APP.undoStack.push({ score: _cloneScore(APP.score), ui: _cloneScore(_snapshotUIState()) });
  const entry = APP.redoStack.pop();
  APP.score = entry.score;
  _restoreUIState(entry.ui);
  APP._lastUndoFP = _scoreFingerprint(APP.score);
  _checkInvariants(APP.score);
  RENDER.renderScore(); UI.showToast('Redo');
}

// ── Audio Export ──────────────────────────────────────────────────
function showExportDialog() {
  UI.makeModal(`
    <h2>Export Audio</h2>
    <div class="pauta-mb-md">
      <div class="pauta-text-muted-sm pauta-mb0">Format</div>
      <select id="export-format" class="pauta-dlg-select" style="padding:var(--pauta-space-sm) var(--pauta-space-sm)">
        <option value="wav">WAV (lossless, large)</option>
        <option value="mp3">MP3 (compressed, smaller)</option>
      </select>
    </div>
    <div class="pauta-mb-md">
      <div class="pauta-text-muted-sm pauta-mb0">Tempo (BPM) — override</div>
      <input id="export-bpm" type="number" value="${APP.tempo}" min="20" max="400"
        class="pauta-dlg-input" style="padding:var(--pauta-space-sm) var(--pauta-space-sm)">
    </div>
    <div class="pauta-text-muted-sm pauta-mb-md">
      Renders the current score using the internal synth and saves as ${APP.score?.parts?.length > 1 ? 'a stereo mix' : 'a mono/stereo'} file.
    </div>
    <button class="modal-btn primary" data-action="confirmExportAudio">Export</button>
    <button class="modal-btn secondary" data-action="closeModal">Cancel</button>
  `);
}

function confirmExportAudio() {
  const format = document.getElementById('export-format')?.value || 'wav';
  const bpm    = parseInt(document.getElementById('export-bpm')?.value) || APP.tempo;
  UI.closeModal();
  _renderAudio(format, bpm);
}

function _renderAudio(format, bpm) {
  const ctx = getAudioCtx();
  const sampleRate = ctx.sampleRate;
  const beatDur = 60 / bpm;
  const playOrder = buildPlaybackOrder(APP.score);
  let totalBeats = 0;
  APP.score.parts.forEach(part => {
    part.staves.forEach(stave => {
      let beats = 0;
      playOrder.forEach(mi => {
        const m = stave.measures[mi];
        if (!m) return;
        m.notes.forEach(n => { beats += durBeats(n.duration, n.dots, n.tuplet); });
      });
      totalBeats = Math.max(totalBeats, beats);
    });
  });
  const durSec = totalBeats * beatDur + 1;

  const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * durSec), sampleRate);
  const masterGain = offline.createGain();
  masterGain.gain.value = APP.masterVolume;
  masterGain.connect(offline.destination);

  APP.score.parts.forEach(part => {
    if (part.muted) return;
    const oscType = (part.instrument === 'Piano' || part.instrument === 'Harpsichord' || part.instrument === 'Organ')
      ? 'piano' : (part.osc || 'triangle');
    const vol = part.volume || 1;

    part.staves.forEach(stave => {
      let t = 0;
      playOrder.forEach(mi => {
        const m = stave.measures[mi];
        if (!m) return;
        m.notes.forEach(n => {
          const beats = durBeats(n.duration, n.dots, n.tuplet);
          const dur = beats * beatDur;
          if (n.type === 'note') {
            const chordPitches = [n.pitch, ...(n.extraPitches || []).map(ep => ep.pitch)];
            const profile = SYNTH_PROFILES[oscType] || SYNTH_PROFILES.triangle;
            const chordVol = vol / Math.sqrt(chordPitches.length);
            const noteDur = Math.max(dur, 0.08);
            const relTime = t + Math.min(noteDur, noteDur * 0.9);
            const endT = t + noteDur + profile.release;

            function spawnOsc(freq2, gainVal, panVal) {
              const osc = offline.createOscillator();
              const gain = offline.createGain();
              osc.type = 'sine';
              osc.frequency.value = freq2;
              osc.connect(gain);
              const a = profile.attack, d = profile.decay;
              const s = profile.sustain, r = profile.release;
              gain.gain.setValueAtTime(0, t);
              gain.gain.linearRampToValueAtTime(gainVal, t + a);
              gain.gain.exponentialRampToValueAtTime(Math.max(gainVal * s, 0.001), t + a + d);
              gain.gain.setValueAtTime(Math.max(gainVal * s, 0.001), relTime);
              gain.gain.exponentialRampToValueAtTime(0.0001, endT);
              const panner = offline.createStereoPanner ? offline.createStereoPanner() : null;
              if (panner) { panner.pan.value = panVal; gain.connect(panner); panner.connect(masterGain); }
              else { gain.connect(masterGain); }
              osc.start(t);
              osc.stop(endT + 0.05);
            }

            chordPitches.forEach(pitch => {
              const freq = 440 * Math.pow(2, (pitch - 69) / 12);
              const effGain = profile.gain * chordVol;
              const pan = Math.max(-0.6, Math.min(0.6, (pitch - 60) / 40));
              spawnOsc(freq, effGain, pan);
              for (const [h, hGain] of (profile.harmonics || [])) {
                spawnOsc(freq * h, effGain * hGain, pan);
              }
            });
          }
          t += dur;
        });
      });
    });
  });

  UI.showToast('Rendering audio…');
  offline.startRendering().then(buffer => {
    const safe = UI.safeName(APP.score.title);
    if (format === 'mp3') {
      _exportMP3(buffer, safe);
    } else {
      const wav = audioBufferToWav(buffer);
      UI.dlBlob(wav, `${safe}.wav`);
      UI.showToast('Audio exported');
    }
  }).catch(err => {
    if (DEBUG) console.error(err);
    UI.showToast('Export failed: ' + err.message);
  });
}

function _exportMP3(buffer, name) {
  // Load lamejs on demand, then encode
  if (typeof lamejs !== 'undefined') {
    _encodeMP3(buffer, name);
    return;
  }
  UI.showToast('Loading MP3 encoder…');
  const urls = [
    'https://unpkg.com/lamejs@1.2.1/lame.min.js',
    'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js',
  ];
  async function tryLoad() {
    for (const url of urls) {
      try {
        await UI.loadScript(url);
        if (typeof lamejs !== 'undefined') { _encodeMP3(buffer, name); return; }
      } catch(e) { /* try next */ }
    }
    UI.showToast('Could not load MP3 encoder. Exporting WAV instead.');
    const wav = audioBufferToWav(buffer);
    UI.dlBlob(wav, `${name}.wav`);
  }
  tryLoad();
}

function _encodeMP3(buffer, name) {
  try {
    const numCh = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const mp3encoder = new lamejs.Mp3Encoder(numCh, sampleRate, 192);
    const mp3Data = [];
    const blockSize = 1152;

    // Convert AudioBuffer channels to interleaved Int16 samples
    const chData = [];
    for (let ch = 0; ch < numCh; ch++) chData.push(buffer.getChannelData(ch));
    const totalSamples = buffer.length;
    let pos = 0;

    function floatToInt16(float32) {
      const s = Math.max(-1, Math.min(1, float32));
      return s < 0 ? s * 0x8000 : s * 0x7FFF;
    }

    while (pos < totalSamples) {
      const end = Math.min(pos + blockSize, totalSamples);
      const chunkLen = end - pos;
      let sampleBlock;
      if (numCh === 1) {
        sampleBlock = new Int16Array(chunkLen);
        for (let i = 0; i < chunkLen; i++) sampleBlock[i] = floatToInt16(chData[0][pos + i]);
      } else {
        sampleBlock = new Int16Array(chunkLen * numCh);
        for (let i = 0; i < chunkLen; i++) {
          for (let ch = 0; ch < numCh; ch++) {
            sampleBlock[i * numCh + ch] = floatToInt16(chData[ch][pos + i]);
          }
        }
      }
      const mp3Buf = mp3encoder.encodeBuffer(sampleBlock);
      if (mp3Buf.length > 0) mp3Data.push(mp3Buf);
      pos = end;
    }

    const flushBuf = mp3encoder.flush();
    if (flushBuf.length > 0) mp3Data.push(flushBuf);

    const blob = new Blob(mp3Data, { type: 'audio/mpeg' });
    UI.dlBlob(blob, `${name}.mp3`);
    UI.showToast('MP3 exported');
  } catch (err) {
    if (DEBUG) console.error(err);
    UI.showToast('MP3 export failed, falling back to WAV: ' + err.message);
    const wav = audioBufferToWav(buffer);
    UI.dlBlob(wav, `${name}.wav`);
  }
}

function audioBufferToWav(buffer) {
  const numCh = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const data = new Float32Array(length * numCh);
  // Interleave channels
  for (let ch = 0; ch < numCh; ch++) {
    const chData = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i * numCh + ch] = chData[i];
  }

  // WAV header + data
  const byteLen = data.length * 2;
  const buf = new ArrayBuffer(44 + byteLen);
  const dv = new DataView(buf);
  const w = (off, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(off + i, str.charCodeAt(i)); };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + byteLen, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  dv.setUint32(16, 16, true);        // chunk size
  dv.setUint16(20, 1, true);         // PCM
  dv.setUint16(22, numCh, true);     // channels
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * numCh * 2, true); // byte rate
  dv.setUint16(32, numCh * 2, true); // block align
  dv.setUint16(34, 16, true);        // bits per sample
  w(36, 'data');
  dv.setUint32(40, byteLen, true);

  let off = 44;
  for (let i = 0; i < data.length; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    off += 2;
  }
  return new Blob([buf], {type:'audio/wav'});
}

// ── PDF Export ────────────────────────────────────────────────────
function showExportPDFDialog() {
  UI.makeModal(`
    <h2>Export Engraved PDF</h2>
    <div style="margin-bottom:12px">
      <div style="font-size:var(--pauta-text-sm);color:var(--pauta-text-muted);margin-bottom:4px">Page size</div>
      <select id="pdf-page-size" style="width:100%;padding:var(--pauta-space-sm) var(--pauta-space-sm);border:1px solid rgba(192,86,33,0.2);border-radius:var(--pauta-radius-sm);font-size:var(--pauta-text-lg);background:transparent;color:#111">
        <option value="a4">A4</option>
        <option value="letter">US Letter</option>
      </select>
    </div>
    <div style="margin-bottom:12px;font-size:var(--pauta-text-sm);color:rgba(74,85,104,0.7)">
      Renders the current score view as a high-resolution PDF image.
    </div>
    <button class="modal-btn primary" data-action="confirmExportPDF">Export</button>
    <button class="modal-btn secondary" data-action="closeModal">Cancel</button>
  `);
}

function confirmExportPDF() {
  const size = document.getElementById('pdf-page-size')?.value || 'a4';
  UI.closeModal();
  _exportPDF(size);
}

async function _exportPDF(pageSize) {
  const urls = {
    html2canvas: [
      'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
      'https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js'
    ],
    jspdf: [
      'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
      'https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js'
    ]
  };
  UI.showToast('Loading PDF libraries…');
  try {
    for (const url of urls.html2canvas) {
      try { await UI.loadScript(url); break; } catch(e) { /* try next */ }
    }
    for (const url of urls.jspdf) {
      try { await UI.loadScript(url); break; } catch(e) { /* try next */ }
    }
  } catch(e) {
    UI.showToast('Could not load PDF libraries');
    return;
  }
  if (typeof html2canvas === 'undefined' || typeof jspdf === 'undefined' || !jspdf.jsPDF) {
    UI.showToast('PDF libraries failed to load');
    return;
  }
  UI.showToast('Rendering score…');
  const container = document.getElementById('score-svg');
  if (!container) { UI.showToast('No score to export'); return; }
  // Hide diagrams for clean print
  RENDER.positionAllDiagrams(0);
  const canvas = await html2canvas(container, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
  const imgData = canvas.toDataURL('image/png');
  const { jsPDF } = jspdf;
  const page = pageSize === 'letter' ? { w: 612, h: 792 } : { w: 595.28, h: 841.89 };
  const margin = 36; // 0.5 inch
  const availW = page.w - margin * 2;
  const availH = page.h - margin * 2;
  const imgW = canvas.width;
  const imgH = canvas.height;
  const scale = Math.min(availW / imgW, availH / imgH, 1);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const doc = new jsPDF({ unit: 'pt', format: pageSize === 'letter' ? 'letter' : 'a4' });
  if (drawH <= availH) {
    doc.addImage(imgData, 'PNG', margin, margin, drawW, drawH);
  } else {
    // Multi-page: scale to full width, chop vertically
    const fullScale = availW / imgW;
    const fullDrawW = imgW * fullScale;
    const fullDrawH = imgH * fullScale;
    let y = 0;
    let pageNum = 0;
    while (y < fullDrawH) {
      if (pageNum > 0) doc.addPage();
      const sy = (y / fullDrawH) * imgH;
      const sh = Math.min((availH / fullDrawH) * imgH, imgH - sy);
      const chunk = document.createElement('canvas');
      chunk.width = imgW;
      chunk.height = Math.ceil(sh);
      const ctx = chunk.getContext('2d');
      ctx.drawImage(canvas, 0, -Math.floor(sy));
      const chunkData = chunk.toDataURL('image/png');
      doc.addImage(chunkData, 'PNG', margin, margin, fullDrawW, (sh / imgH) * fullDrawH);
      y += availH;
      pageNum++;
    }
  }
  const safe = UI.safeName(APP.score?.title || 'score');
  doc.save(`${safe}.pdf`);
  UI.showToast('PDF exported');
}

// ── Help & Onboarding ─────────────────────────────────────────────
function showWelcomeModal() {
  const seen = LS.getItem('pauta_welcome_seen');
  if (seen) return;
  // Don't clobber an existing modal (restore prompt / new-score dialog).
  if (document.querySelector('.modal-overlay')) return;
  const existing = LS.getItem('pauta_student_name') || '';
  UI.makeModal(`
    <div class="pauta-text-center" style="padding:var(--pauta-space-xs) 0">
      <img src="pauta_logo_hires.png" alt="Pauta" class="pauta-dialog-logo" style="margin-bottom:10px" />
      <div class="pauta-text-muted-sm" style="font-size:var(--pauta-text-xl);margin-bottom:16px">What should we call you?</div>
      <input id="pauta-welcome-name" type="text" class="pauta-modal-input" maxlength="40" value="${UI.escHtml(existing)}" placeholder="Your name…" style="width:80%;padding:var(--pauta-space-sm) var(--pauta-space-md);border-radius:var(--pauta-radius-lg);border:1px solid var(--pauta-border);font-size:var(--pauta-text-2xl)" />
      <button id="pauta-welcome-go" class="modal-btn primary pauta-mt-sm" style="width:100%;padding:var(--pauta-space-lg) var(--pauta-space-xl);font-size:var(--pauta-text-2xl);border-radius:var(--pauta-radius-lg)">Start</button>
    </div>
  `);
  const inp = document.getElementById('pauta-welcome-name');
  const go = document.getElementById('pauta-welcome-go');
  const submit = () => {
    const name = (inp.value || '').trim();
    if (name) { LS.setItem('pauta_student_name', name); AUDIO._updateDocTitle(); }
    LS.setItem('pauta_welcome_seen', '1');
    UI.closeModal();
  };
  go.addEventListener('click', submit);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
}

function closeWelcome() {
  LS.setItem('pauta_welcome_seen', '1');
  UI.closeModal();
}

function _updateDocTitle() {
  document.title = 'Pauta';
}

function getAudioCtx() {
  if (!APP.audioCtx) {
    APP.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    initAudioChain(APP.audioCtx);
  }
  return APP.audioCtx;
}

function initAudioChain(ctx) {
  // Master gain
  APP.masterGain = ctx.createGain();
  APP.masterGain.gain.value = APP.masterVolume;

  // Master compressor — smooths dynamics, prevents clipping
  APP.compressor = ctx.createDynamicsCompressor();
  APP.compressor.threshold.value = -26;
  APP.compressor.knee.value = 24;
  APP.compressor.ratio.value = 8;
  APP.compressor.attack.value = 0.004;
  APP.compressor.release.value = 0.2;
  APP.masterGain.connect(APP.compressor);
  APP.compressor.connect(ctx.destination);

  // Metronome gain — separate volume control for count-in / metronome clicks
  APP.metronomeGain = ctx.createGain();
  APP.metronomeGain.gain.value = APP.metronomeVolume;
  APP.metronomeGain.connect(APP.compressor);

  // Synthetic reverb — decaying noise-based impulse response
  const irLen = ctx.sampleRate * 1.2;
  const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = irBuf.getChannelData(ch);
    for (let i = 0; i < irLen; i++) {
      const t = i / irLen;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8) * (1 + 0.3 * Math.sin(t * 40));
    }
  }
  APP.reverb = ctx.createConvolver();
  APP.reverb.buffer = irBuf;
  APP.reverbGain = ctx.createGain();
  APP.reverbGain.gain.value = 0.12;
  APP.reverb.connect(APP.reverbGain);
  APP.reverbGain.connect(APP.compressor);
}
function togglePlayback() { APP.playing ? stopPlayback() : startPlayback(); }
function rewindPlayback() {
  stopPlayback();
  clearPlayCursor();
  APP.selectedMeasure = -1;
  APP.selectedStaff = 0;
  APP.selectedNoteIdx = -1;
  document.getElementById('play-pos').textContent = '0:00';
  const scoreArea = document.getElementById('score-area');
  if (scoreArea) scoreArea.scrollTop = 0;
  const scoreSvg = document.getElementById('score-svg');
  if (scoreSvg) scoreSvg.scrollLeft = 0;
  RENDER.renderSelection();
  UI.showToast('Rewound to start');
}

// Per-instrument sound profiles — richer harmonics, smoother envelopes
const SYNTH_PROFILES = {
  sine:     {attack:0.04, decay:0.20, sustain:0.55, release:0.5,  gain:0.24, filter:null,  harmonics:[[2,0.08],[3,0.04]]},
  triangle: {attack:0.03, decay:0.15, sustain:0.50, release:0.4,  gain:0.28, filter:null,  harmonics:[[2,0.18],[3,0.10],[4,0.05]]},
  square:   {attack:0.02, decay:0.08, sustain:0.40, release:0.3,  gain:0.12, filter:2000,  harmonics:[[2,0.30],[3,0.18],[4,0.10],[5,0.06]]},
  sawtooth: {attack:0.02, decay:0.12, sustain:0.45, release:0.3,  gain:0.10, filter:1800,  harmonics:[[2,0.35],[3,0.22],[4,0.14],[5,0.08],[6,0.04]]},
  // Piano: triangle fundamental + rich decaying harmonics, longer release
  piano:    {attack:0.008,decay:0.9,  sustain:0.12, release:2.0,  gain:0.32, filter:null,  harmonics:[[2,0.55],[3,0.30],[4,0.18],[5,0.10],[6,0.06],[7,0.03]]},
};

function scheduleNote(ctx, midi, startTime, dur, oscType, partVolume) {
  const vol     = partVolume ?? 1;
  const noteDur = Math.max(dur, 0.08);

  // ── Percussion: noise-based synthesis ─────────────────────────
  if (oscType === 'noise') {
    _schedulePercussion(ctx, midi, startTime, noteDur, vol);
    return;
  }

  const freq    = 440 * Math.pow(2, (midi - 69) / 12);
  const profile = SYNTH_PROFILES[oscType] || SYNTH_PROFILES.triangle;
  const relTime = startTime + Math.min(noteDur, noteDur * 0.9);
  // Stereo pan: higher notes → right, lower → left
  const pan = Math.max(-0.6, Math.min(0.6, (midi - 60) / 40));

  function makeOsc(freq, gainVal, type='sine') {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(gain);

    const dest = APP.masterGain || ctx.destination;
    const rev  = APP.reverb || null;
    const effGain = gainVal * vol;

    if (profile.filter) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = profile.filter;
      gain.connect(filt);
      // Stereo panner
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) { panner.pan.value = pan; filt.connect(panner); panner.connect(dest); }
      else { filt.connect(dest); }
      if (rev) { gain.connect(rev); }
    } else {
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) { panner.pan.value = pan; gain.connect(panner); panner.connect(dest); }
      else { gain.connect(dest); }
      if (rev) { gain.connect(rev); }
    }

    const a = profile.attack, d = profile.decay;
    const s = profile.sustain, r = profile.release;
    const endT = startTime + noteDur + r;
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(effGain, startTime + a);
    gain.gain.exponentialRampToValueAtTime(Math.max(effGain * s, 0.001), startTime + a + d);
    gain.gain.setValueAtTime(Math.max(effGain * s, 0.001), relTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, endT);

    osc.start(startTime);
    osc.stop(endT + 0.05);
    if (APP._activeAudioNodes) APP._activeAudioNodes.push(osc);
  }

  // Fundamental
  makeOsc(freq, profile.gain, oscType === 'piano' ? 'triangle' : profile.osc || 'sine');
  // Harmonics
  (profile.harmonics || []).forEach(([n, rel]) => {
    makeOsc(freq * n, profile.gain * rel, 'sine');
  });
}

// Percussion synthesis using noise buffer + shaped envelopes
function _schedulePercussion(ctx, midi, startTime, dur, vol) {
  const dest = APP.masterGain || ctx.destination;
  const rev  = APP.reverb || null;

  // Create noise buffer (1 second of white noise)
  const bufSize = ctx.sampleRate;
  const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

  const src = ctx.createBufferSource();
  src.buffer = buf;

  const gain = ctx.createGain();
  const filt = ctx.createBiquadFilter();

  // Map MIDI pitch to drum voice (General MIDI percussion)
  // 35-36 = bass drum, 38-40 = snare, 42-46 = hi-hat, 49-52 = crash/tom, 60-62 = high bongo
  let effGain = 0.5 * vol;
  let filtFreq = 1000;
  let filtQ = 1;
  let decay = 0.15;
  let attack = 0.002;

  if (midi >= 35 && midi <= 36) {
    // Kick / bass drum
    filt.type = 'lowpass';
    filtFreq = 120;
    decay = 0.25;
    effGain = 0.7 * vol;
  } else if (midi >= 38 && midi <= 40) {
    // Snare
    filt.type = 'bandpass';
    filtFreq = 1800;
    filtQ = 2;
    decay = 0.18;
    effGain = 0.55 * vol;
  } else if (midi >= 42 && midi <= 46) {
    // Hi-hat (closed/open/pedal)
    filt.type = 'highpass';
    filtFreq = 7000;
    decay = midi === 46 ? 0.35 : 0.06; // open hat rings longer
    effGain = 0.35 * vol;
  } else if (midi >= 49 && midi <= 52) {
    // Crash / ride / tom
    filt.type = 'bandpass';
    filtFreq = 2500;
    decay = 0.5;
    effGain = 0.45 * vol;
  } else {
    // Generic percussion
    filt.type = 'bandpass';
    filtFreq = 800;
    decay = 0.2;
  }

  filt.frequency.value = filtFreq;
  filt.Q.value = filtQ;

  src.connect(filt);
  filt.connect(gain);
  gain.connect(dest);
  if (rev) gain.connect(rev);

  const endT = startTime + Math.max(dur, decay);
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(effGain, startTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, endT);

  src.start(startTime);
  src.stop(endT + 0.02);
  if (APP._activeAudioNodes) APP._activeAudioNodes.push(src);
}

function toggleCountIn() {
  APP.countIn = !APP.countIn;
  const btn = document.getElementById('btn-countin');
  if (btn) btn.classList.toggle('active', APP.countIn);
  UI.showToast(APP.countIn ? 'Count-in on (4 clicks)' : 'Count-in off');
}

function setMetronomeSubdivision(val) {
  APP.metronomeSubdivision = val;
  document.getElementById('met-subdivision').value = val;
  // Restart metronome if running to pick up new subdivision
  if (APP.metronome && !APP.playing) {
    _stopStandaloneMetronome();
    _startStandaloneMetronome();
  }
  UI.showToast('Metronome: ' + val);
}

function toggleMetronome() {
  APP.metronome = !APP.metronome;
  const btn = document.getElementById('btn-metronome');
  if (btn) {
    btn.classList.toggle('active', APP.metronome);
    btn.textContent = APP.metronome ? 'Metronome ✓' : 'Metronome';
  }

  if (APP.metronome) {
    const ctx = getAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const beatDur = 60 / APP.tempo;

    if (APP.playing) {
      // Schedule metronome from next beat to end of currently scheduled playback
      const now = ctx.currentTime;
      const nextBeat = Math.ceil(now / beatDur) * beatDur;
      const totalMs = APP._playTotalMs || 0;
      const elapsedMs = Date.now() - (APP._playNoteStartAt || Date.now());
      const remainingMs = Math.max(0, totalMs - elapsedMs);
      const remainingBeats = Math.ceil(remainingMs / (beatDur * 1000));
      for (let b = 0; b < remainingBeats; b++) {
        scheduleMetronomeClick(ctx, nextBeat + b * beatDur, b % 4 === 0);
      }
    } else {
      _startStandaloneMetronome(ctx, beatDur);
    }
  } else {
    _stopStandaloneMetronome();
    APP._metBeat = 0;
  }
  UI.showToast(APP.metronome ? 'Metronome on' : 'Metronome off');
}

function _getSubdivisionInfo() {
  const sub = APP.metronomeSubdivision || 'quarter';
  const beatDur = 60 / APP.tempo;
  switch (sub) {
    case 'eighth':    return { count: 2, dur: beatDur / 2, accent: [true, false] };
    case 'triplet':   return { count: 3, dur: beatDur / 3, accent: [true, false, false] };
    case 'sixteenth': return { count: 4, dur: beatDur / 4, accent: [true, false, false, false] };
    default:          return { count: 1, dur: beatDur,      accent: [true] };
  }
}

function _startStandaloneMetronome(ctx, beatDur) {
  if (APP._metInterval) return;
  const bd = beatDur || 60 / APP.tempo;
  const subInfo = _getSubdivisionInfo();
  const stepDur = subInfo.dur;
  APP._metBeat = 0;
  APP._metSubIndex = 0;
  APP._metInterval = setInterval(() => {
    if (!APP.metronome) { _stopStandaloneMetronome(); return; }
    const ctx2 = ctx || getAudioCtx();
    const si = APP._metSubIndex;
    const accent = subInfo.accent[si % subInfo.count];
    scheduleMetronomeClick(ctx2, ctx2.currentTime + 0.02, accent, si % subInfo.count === 0 ? 1 : 0.5);
    APP._metSubIndex = (si + 1) % subInfo.count;
    if (si === subInfo.count - 1) APP._metBeat++;
  }, stepDur * 1000);
}

function _stopStandaloneMetronome() {
  if (APP._metInterval) { clearInterval(APP._metInterval); APP._metInterval = null; }
}

function scheduleMetronomeClick(ctx, time, accent, intensity = 1) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = accent ? 1200 : 800;
  const vol = 0.35 * intensity;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(vol, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  osc.connect(gain);
  gain.connect(APP.metronomeGain || ctx.destination);
  osc.start(time);
  osc.stop(time + 0.06);
  if (APP._activeAudioNodes) APP._activeAudioNodes.push(osc);
}

function playCountIn(ctx, beatDur, beats, baseTime) {
  const dest = APP.metronomeGain || APP.masterGain || ctx.destination;
  for (let i = 0; i < beats; i++) {
    const clickTime = baseTime + i * beatDur;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 0 ? 1200 : 880;
    gain.gain.setValueAtTime(0, clickTime);
    gain.gain.linearRampToValueAtTime(0.45, clickTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, clickTime + 0.06);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(clickTime);
    osc.stop(clickTime + 0.08);
    if (APP._activeAudioNodes) APP._activeAudioNodes.push(osc);
  }
}

function startPlayback() {
  const ctx = getAudioCtx();
  if (ctx.state === 'suspended') ctx.resume();
  APP.playing = true;
  if (APP.masterGain) APP.masterGain.gain.value = APP.masterVolume;
  if (APP.metronomeGain) APP.metronomeGain.gain.value = APP.metronomeVolume;
  if (APP.reverbGain) APP.reverbGain.gain.value = 0.12;
  document.getElementById('play-icon').style.display = 'none';
  document.getElementById('pause-icon').style.display = '';

  const playOrder = buildPlaybackOrder(APP.score);
  APP._playOrder = playOrder; // cache for diagram animation
  const beatDur = 60 / APP.tempo;
  // Align to next beat boundary so music/count-in starts on the beat
  const baseTime = Math.ceil(ctx.currentTime / beatDur) * beatDur + 0.02;

  // Stop standalone metronome if running (playback will schedule its own)
  _stopStandaloneMetronome();

  let countInBeats = 0;
  if (APP.countIn) {
    const ts = resolvedTimeSig(0, 0);
    const beatsPerMeasure = ts.num * (4 / ts.den);
    const firstM = firstStave(APP.score)?.measures[0];
    if (firstM?.pickup) {
      const used = beatsUsed(firstM.notes);
      const extraBeats = beatsPerMeasure - Math.max(used, 0);
      countInBeats = beatsPerMeasure + Math.max(0, extraBeats);
    } else {
      countInBeats = beatsPerMeasure;
    }
  }
  const countInOffset = countInBeats * beatDur;
  let maxT = baseTime + countInOffset;

  // Build note timeline for playback cursor
  APP.playNoteTimeline = [];
  const refNotes = firstStave(APP.score)?.measures || [];
  let noteMs = 0;
  playOrder.forEach(mi => {
    const m = refNotes[mi];
    if (!m) return;
    m.notes.forEach((n, ni) => {
      const beats = durBeats(n.duration, n.dots, n.tuplet);
      const durMs = beats * beatDur * 1000;
      APP.playNoteTimeline.push({mi, ni, startMs: noteMs, durMs, isNote: n.type === 'note'});
      noteMs += durMs;
    });
  });

  if (APP.countIn) playCountIn(ctx, beatDur, countInBeats, baseTime);

  if (APP.metronome) {
    const subInfo = _getSubdivisionInfo();
    let beatT = baseTime + countInOffset;
    playOrder.forEach(mi => {
      const cap = measureBeatsCapacity(mi, 0);
      for (let b = 0; b < cap; b++) {
        for (let s = 0; s < subInfo.count; s++) {
          const accent = subInfo.accent[s];
          const intensity = s === 0 ? 1 : 0.5;
          scheduleMetronomeClick(ctx, beatT + s * subInfo.dur, accent, intensity);
        }
        beatT += beatDur;
      }
    });
  }

  // Play ALL staves of each part (so piano bass clef is heard)
  APP.score.parts.forEach(part => {
    if (part.muted) return;
    const oscType = (part.instrument === 'Piano' || part.instrument === 'Harpsichord' || part.instrument === 'Organ')
      ? 'piano' : (part.osc || 'triangle');

    part.staves.forEach((stave, localSI) => {
      let gsi = 0;
      for (let p = 0; p < APP.score.parts.indexOf(part); p++) gsi += APP.score.parts[p].staves.length;
      const si = gsi + localSI;

      let t = baseTime + countInOffset;
      playOrder.forEach(mi => {
        const m = stave.measures[mi];
        if (!m) return;
        m.notes.forEach((n, ni) => {
          const beats = durBeats(n.duration, n.dots, n.tuplet);
          const dur   = beats * beatDur;
          if (n.type === 'note') {
            const chordPitches = [n.pitch, ...(n.extraPitches || []).map(ep => ep.pitch)];
            const chordVol = (part.volume || 1) / Math.sqrt(chordPitches.length);
            chordPitches.forEach(p => scheduleNote(ctx, p, t, dur * 0.88, oscType, chordVol));
          }
          t += dur;
        });
      });
      if (t > maxT) maxT = t;
    });
  });

  const totalMs = (maxT - ctx.currentTime - countInOffset) * 1000;
  // Store total continuous width for playback auto-scroll
  APP._playTotalMs = totalMs;
  if (APP.continuousView) {
    const scrollContainer = document.getElementById('score-svg');
    APP._playTotalWidth = scrollContainer ? Math.max(scrollContainer.scrollWidth - scrollContainer.clientWidth, 0) : 0;
    // Cache each playback event's engraved x-position once. The scroll loop
    // can then interpolate the score position between events every frame.
    const xByNote = new Map();
    APP.noteLayout.forEach(nl => {
      if (nl.si === 0 && !xByNote.has(`${nl.mi}:${nl.ni}`)) xByNote.set(`${nl.mi}:${nl.ni}`, nl.x);
    });
    APP.playNoteTimeline.forEach(event => {
      event.scoreX = xByNote.get(`${event.mi}:${event.ni}`);
    });
  } else {
    APP._playTotalWidth = 0;
  }
  APP.playTimers.push(setTimeout(stopPlayback, totalMs + 200));

  const startAt = Date.now();
  const noteStartAt = startAt + countInOffset * 1000;
  APP._playNoteStartAt = noteStartAt;

  // 200 ms cadence for DOM updates (timer, cursor, diagrams) — keeps the
  // main thread light so audio scheduling/rendering stays smooth.
  function tick() {
    if (!APP.playing) return;
    const elapsed = (Date.now() - startAt) / 1000;
    const m = Math.floor(elapsed / 60);
    const s = Math.floor(elapsed % 60).toString().padStart(2,'0');
    const posEl = document.getElementById('play-pos');
    if (posEl) posEl.textContent = `${m}:${s}`;
    const cursorElapsed = Date.now() - noteStartAt;
    if (cursorElapsed >= 0) {
      updatePlayCursor(cursorElapsed);
    }
    APP.playTimers.push(setTimeout(tick, 200));
  }
  tick();

  // Follow the score with a continuous, time-interpolated scroll. Chasing
  // the active note with an easing factor made the viewport lag, then catch
  // up at each note change. Interpolating between engraved note positions
  // keeps the motion continuous while staying aligned with the music.
  if (APP.continuousView) {
    const scrollContainer = document.getElementById('score-svg');
    if (scrollContainer) {
      function scrollLoop() {
        if (!APP.playing || !APP.continuousView) return;
        const cursorElapsed = Date.now() - noteStartAt;
        if (cursorElapsed >= 0 && APP.playNoteTimeline.length) {
          const timeline = APP.playNoteTimeline;
          // Find the event containing the current playback time.
          let lo = 0;
          let hi = timeline.length - 1;
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (timeline[mid].startMs <= cursorElapsed) lo = mid;
            else hi = mid - 1;
          }
          const current = timeline[lo];
          const next = timeline[lo + 1];
          if (typeof current.scoreX === 'number') {
            const progress = next && current.durMs > 0
              ? Math.max(0, Math.min(1, (cursorElapsed - current.startMs) / current.durMs))
              : 0;
            const nextX = typeof next?.scoreX === 'number' ? next.scoreX : current.scoreX;
            const scoreX = current.scoreX + (nextX - current.scoreX) * progress;
            const anchorX = (scrollContainer.clientWidth || 1) * 0.5;
            const maxScroll = Math.max(0, scrollContainer.scrollWidth - scrollContainer.clientWidth);
            scrollContainer.scrollLeft = Math.max(0, Math.min(maxScroll, scoreX - anchorX));
          }
        }
        APP._playScrollRAF = requestAnimationFrame(scrollLoop);
      }
      APP._playScrollRAF = requestAnimationFrame(scrollLoop);
    }
  }
}

function stopPlayback() {
  APP.playing = false;
  clearPlayCursor();
  if (APP._playScrollRAF) cancelAnimationFrame(APP._playScrollRAF);
  if (APP._playTickRAF) cancelAnimationFrame(APP._playTickRAF);
  APP._playTickRAF = null;
  // Stop all active audio nodes (oscillators, buffer sources) to prevent orphaned nodes
  if (APP._activeAudioNodes) {
    APP._activeAudioNodes.forEach(node => {
      try { node.stop(); } catch(e) { /* already stopped */ }
      try { node.disconnect(); } catch(e) { /* already disconnected */ }
    });
    APP._activeAudioNodes = [];
  }
  if (APP.masterGain) APP.masterGain.gain.value = 0;
  if (APP.metronomeGain) APP.metronomeGain.gain.value = 0;
  if (APP.reverbGain) APP.reverbGain.gain.value = 0;
  document.getElementById('play-icon').style.display = '';
  document.getElementById('pause-icon').style.display = 'none';
  document.getElementById('play-pos').textContent = '0:00';
  APP.playTimers.forEach(clearTimeout);
  APP.playTimers = [];
  // Restart standalone metronome if toggle is still on
  if (APP.metronome && !APP._metInterval) _startStandaloneMetronome();
}

// ── Playback Diagram Animation ─────────────────────────────────
// Finds the note on a given staff at the current playback elapsed time.
function _findNoteAtPlaybackTime(elapsedMs, staff, playOrder) {
  const beatDur = 60 / APP.tempo;
  let t = 0;
  for (const mi of playOrder) {
    const m = staff.measures[mi];
    if (!m) continue;
    for (let ni = 0; ni < m.notes.length; ni++) {
      const n = m.notes[ni];
      const dur = durBeats(n.duration, n.dots, n.tuplet) * beatDur * 1000;
      if (elapsedMs >= t && elapsedMs < t + dur) {
        return { mi, ni, note: n };
      }
      t += dur;
    }
  }
  return null;
}

function _updatePlaybackDiagrams(elapsedMs) {
  if (!APP.score || !APP._playOrder) return;
  const prevMi = APP.selectedMeasure;
  const prevNi = APP.selectedNoteIdx;
  const prevSi = APP.selectedStaff;

  let gsi = 0;
  for (const part of APP.score.parts) {
    for (let s = 0; s < part.staves.length; s++) {
      const si = gsi + s;
      const instr = getInstrForSI(si);
      const isWoodwind = instr?.family === 'Woodwinds';
      const isBrass = instr?.family === 'Brass';
      if (!instr || (!instr.recorder && !isWoodwind && !isBrass)) {
        continue;
      }
      const active = _findNoteAtPlaybackTime(elapsedMs, part.staves[s], APP._playOrder);
      if (active && active.note.type === 'note') {
        APP.selectedMeasure = active.mi;
        APP.selectedNoteIdx = active.ni;
        APP.selectedStaff = si;
        if (instr.recorder) RENDER.updateRecorderDiagram();
        else if (isWoodwind) RENDER.updateWoodwindDiagram();
        else if (isBrass) RENDER.updateBrassDiagram();
      }
    }
    gsi += part.staves.length;
  }

  APP.selectedMeasure = prevMi;
  APP.selectedNoteIdx = prevNi;
  APP.selectedStaff = prevSi;
}

function updatePlayCursor(elapsedMs) {
  if (!APP.playNoteTimeline || !APP.playNoteTimeline.length) return;

  const active = APP.playNoteTimeline.filter(n => n.isNote && elapsedMs >= n.startMs && elapsedMs < n.startMs + n.durMs);
  if (active.length === 0) { clearPlayCursor(); APP._lastPlayKey = ''; return; }
  // Build a key to detect changes
  const key = active.map(n => `${n.mi}:${n.ni}`).join(',');
  if (key !== APP._lastPlayKey && active[0]) {
    APP.selectedMeasure = active[0].mi;
    APP.selectedNoteIdx = active[0].ni;
    _updatePlaybackDiagrams(elapsedMs);
    // In continuous view, auto-scroll handles the scrolling during playback
    if (!APP.continuousView) RENDER.scrollToSelectedMeasure();
  }
  if (key === APP._lastPlayKey) return;
  clearPlayCursor();
  APP._lastPlayKey = key;
  if (active[0]) {
    APP.selectedMeasure = active[0].mi;
    APP.selectedNoteIdx = active[0].ni;
    _updatePlaybackDiagrams(elapsedMs);
    if (!APP.continuousView) RENDER.scrollToSelectedMeasure();
  }
  const svg = document.getElementById('score-svg')?.querySelector('svg');
  if (!svg) return;
  APP._playHighlightEls = APP._playHighlightEls || [];
  active.forEach(n => {
    const layouts = APP.noteLayout.filter(l => l.mi === n.mi && l.ni === n.ni);
    layouts.forEach(nl => {
      // Colour the actual note element red (prefer stored _el from render).
      let coloured = false;
      let g = nl._el;
      if (!g) {
        try {
          g = svg.querySelector(`.vf-stavenote[data-mi="${nl.mi}"][data-si="${nl.si}"][data-ni="${nl.ni}"]`);
        } catch(e) {}
      }
      if (g) {
        try {
          g.querySelectorAll('path, ellipse, circle, rect').forEach(el => {
            if (!el._origFill) el._origFill = el.getAttribute('fill');
            if (!el._origStroke) el._origStroke = el.getAttribute('stroke');
            el.setAttribute('fill', '#e53935');
            el.setAttribute('stroke', '#e53935');
          });
          g.querySelectorAll('line').forEach(el => {
            if (!el._origStroke) el._origStroke = el.getAttribute('stroke');
            el.setAttribute('stroke', '#e53935');
          });
          APP._playHighlightGroups = APP._playHighlightGroups || [];
          APP._playHighlightGroups.push(g);
          coloured = true;
        } catch(e) {}
      }
      if (!coloured) {
        // Last-resort notehead halo; a stem-sized rectangle obscures notation.
        const hl = document.createElementNS('http://www.w3.org/2000/svg','circle');
        hl.setAttribute('cx', nl.x);
        hl.setAttribute('cy', nl.y);
        hl.setAttribute('r', '9');
        hl.setAttribute('fill', 'rgba(229,57,53,0.30)');
        hl.setAttribute('stroke', '#e53935');
        hl.setAttribute('stroke-width', '1.5');
        hl.setAttribute('class', 'play-cursor');
        svg.appendChild(hl);
        APP._playHighlightEls.push(hl);
      }
    });
  });
}
function clearPlayCursor() {
  // Restore originally coloured note groups (do NOT remove them).
  if (APP._playHighlightGroups) {
    APP._playHighlightGroups.forEach(g => {
      try {
        g.querySelectorAll('path, ellipse, circle, rect').forEach(el => {
          if (el._origFill != null) el.setAttribute('fill', el._origFill);
          if (el._origStroke != null) el.setAttribute('stroke', el._origStroke);
        });
        g.querySelectorAll('line').forEach(el => {
          if (el._origStroke != null) el.setAttribute('stroke', el._origStroke);
        });
      } catch(e) {}
    });
    APP._playHighlightGroups = [];
  }
  // Remove tracked highlight rects.
  if (APP._playHighlightEls) {
    APP._playHighlightEls.forEach(el => {
      try { el.remove(); } catch(e) {}
    });
    APP._playHighlightEls = [];
  }
  // Fallback: querySelectorAll (in case tracked refs are stale).
  try {
    const svg = document.getElementById('score-svg');
    if (svg) svg.querySelectorAll('.play-cursor').forEach(el => el.remove());
    document.querySelectorAll('.play-cursor').forEach(el => el.remove());
  } catch(e) {}
}

// ── Assign playback functions to AUDIO namespace ─────────
[navigateNote, insertMeasure, addMeasure, navigateStaff,
 pushUndo, undo, redo, showExportDialog, confirmExportAudio,
 showExportPDFDialog, confirmExportPDF, showWelcomeModal,
 closeWelcome,
 togglePlayback, rewindPlayback, toggleCountIn,
 setMetronomeSubdivision, toggleMetronome,
 stopPlayback, _updateDocTitle
].forEach(fn => { AUDIO[fn.name] = fn; });
