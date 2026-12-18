/**
 * AETHER PATCH — 4/8-Bar Loop Builder (Pure Web Audio API)
 * ---------------------------------------------------------------------
 * Evolve from a pure single sine tone into a full 4/8-bar ambient groove
 * with chords, drums, synth bass, auto-harmony melody, space FX, and
 * generative drift.
 */

(() => {
  'use strict';

  /* =====================================================================
     1. Musical Data, Stages, Presets & Patterns
     ===================================================================== */

  const SAVE_KEY = 'aether_patch_loop_v1';
  const MASTER_BPM = 92; // 1 bar (8 eighth-notes) ≈ 2.61s | 4 bars ≈ 10.43s | 8 bars ≈ 20.87s
  const BASE_RESONANCE_PER_SEC = 2.4;
  const LOOP_BONUS_4BAR = 15;

  // Stage 0 pure sine note scale (C3 -> C4)
  const SINE_NOTES = [
    { name: 'C3', midi: 48 },
    { name: 'D3', midi: 50 },
    { name: 'E3', midi: 52 },
    { name: 'F3', midi: 53 },
    { name: 'G3', midi: 55 },
    { name: 'A3', midi: 57 },
    { name: 'B3', midi: 59 },
    { name: 'C4', midi: 60 },
  ];

  // Chord library: 5 lush pad voices + explicit bass root MIDI
  const CHORD_LIBRARY = {
    // Stage 1 Basic Chords
    'C':         { root: 36, notes: [48, 55, 60, 64, 67], tier: 'basic' },
    'G':         { root: 43, notes: [43, 50, 55, 59, 62], tier: 'basic' },
    'Am':        { root: 45, notes: [45, 52, 57, 60, 64], tier: 'basic' },
    'F':         { root: 41, notes: [41, 48, 53, 57, 60], tier: 'basic' },
    'Dm':        { root: 38, notes: [50, 57, 60, 62, 65], tier: 'basic' },
    'Em':        { root: 40, notes: [52, 55, 59, 64, 67], tier: 'basic' },

    // Stage 6 Lush Tension Chords
    'Cmaj9':     { root: 36, notes: [48, 55, 59, 62, 64], tier: 'tension' },
    'Fmaj7#11':  { root: 41, notes: [53, 57, 60, 64, 71], tier: 'tension' },
    'Am9':       { root: 45, notes: [45, 52, 55, 59, 60], tier: 'tension' },
    'Gsus4':     { root: 43, notes: [43, 50, 55, 60, 62], tier: 'tension' },
    'Em9':       { root: 40, notes: [52, 55, 59, 62, 66], tier: 'tension' },
    'Bbmaj9':    { root: 46, notes: [46, 53, 57, 60, 62], tier: 'tension' },
    'Cm9':       { root: 36, notes: [48, 55, 58, 62, 63], tier: 'tension' },
    'Abmaj7#11': { root: 44, notes: [44, 51, 55, 58, 62], tier: 'tension' },
    'Ebmaj9':    { root: 39, notes: [51, 55, 58, 62, 65], tier: 'tension' },
  };

  const BASIC_CHORD_NAMES = ['C', 'G', 'Am', 'F', 'Dm', 'Em'];
  const TENSION_CHORD_NAMES = [
    'Cmaj9', 'Fmaj7#11', 'Am9', 'Gsus4', 'Em9', 'Bbmaj9', 'Cm9', 'Abmaj7#11', 'Ebmaj9',
  ];

  // Generative Drift harmonious transition graph (Stage 7)
  const GENERATIVE_TRANSITIONS = {
    'C':         ['Am', 'F', 'G', 'Em', 'Cmaj9'],
    'G':         ['Em', 'C', 'Am', 'Gsus4'],
    'Am':        ['F', 'Dm', 'Em', 'C', 'Am9'],
    'F':         ['G', 'Dm', 'C', 'Fmaj7#11'],
    'Dm':        ['G', 'Am', 'F', 'Gsus4'],
    'Em':        ['Am', 'F', 'C', 'Em9'],
    'Cmaj9':     ['Am9', 'Fmaj7#11', 'Em9', 'Gsus4'],
    'Am9':       ['Fmaj7#11', 'Em9', 'Cmaj9', 'Gsus4'],
    'Fmaj7#11':  ['Em9', 'Gsus4', 'Cmaj9', 'Am9'],
    'Gsus4':     ['Cmaj9', 'Am9', 'Fmaj7#11', 'Em9'],
    'Em9':       ['Am9', 'Fmaj7#11', 'Cmaj9', 'Gsus4'],
    'Bbmaj9':    ['Cm9', 'Ebmaj9', 'Abmaj7#11', 'Gsus4'],
    'Cm9':       ['Abmaj7#11', 'Ebmaj9', 'Bbmaj9', 'Gsus4'],
    'Abmaj7#11': ['Ebmaj9', 'Bbmaj9', 'Cm9', 'Gsus4'],
    'Ebmaj9':    ['Bbmaj9', 'Cm9', 'Abmaj7#11', 'Fmaj7#11'],
  };

  // Progression Presets
  const PRESETS = [
    {
      id: 'royalRoad',
      label: 'Royal Road',
      minStage: 1,
      tier: 'basic',
      bars4: ['F', 'G', 'Em', 'Am'],
      bars8: ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'],
    },
    {
      id: 'popLoop',
      label: 'Pop Loop',
      minStage: 1,
      tier: 'basic',
      bars4: ['C', 'G', 'Am', 'F'],
      bars8: ['C', 'G', 'Am', 'F', 'C', 'G', 'Dm', 'G'],
    },
    {
      id: 'canon',
      label: 'Canon (8-Bar)',
      minStage: 4,
      tier: 'basic',
      force8Bars: true,
      bars4: ['C', 'G', 'Am', 'Em'],
      bars8: ['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G'],
    },
    {
      id: 'nocturne',
      label: 'Midnight Nocturne',
      minStage: 6,
      tier: 'tension',
      bars4: ['Am9', 'Fmaj7#11', 'Cmaj9', 'Gsus4'],
      bars8: ['Am9', 'Fmaj7#11', 'Cmaj9', 'Gsus4', 'Am9', 'Em9', 'Fmaj7#11', 'Gsus4'],
    },
    {
      id: 'floating',
      label: 'Floating Lydian',
      minStage: 6,
      tier: 'tension',
      bars4: ['Fmaj7#11', 'Em9', 'Am9', 'Cmaj9'],
      bars8: ['Fmaj7#11', 'Em9', 'Am9', 'Cmaj9', 'Fmaj7#11', 'Gsus4', 'Em9', 'Am9'],
    },
    {
      id: 'velvet',
      label: 'Velvet Minor',
      minStage: 6,
      tier: 'tension',
      bars4: ['Cm9', 'Abmaj7#11', 'Ebmaj9', 'Bbmaj9'],
      bars8: ['Cm9', 'Abmaj7#11', 'Ebmaj9', 'Bbmaj9', 'Cm9', 'Abmaj7#11', 'Gsus4', 'Cm9'],
    },
  ];

  // Drum Patterns (8 eighth-note steps per bar)
  const DRUM_PATTERNS = {
    off:     { label: 'Off',         kick: [0,0,0,0,0,0,0,0], perc: [0,0,0,0,0,0,0,0], hat: [0,0,0,0,0,0,0,0] },
    chill:   { label: 'Chill Pulse', kick: [1,0,0,0,0,0,1,0], perc: [0,0,0,0,1,0,0,0], hat: [0,0,1,0,0,0,1,1] },
    lofi:    { label: 'Lo-Fi Beat',  kick: [1,0,0,1,0,0,0,0], perc: [0,0,1,0,0,0,1,0], hat: [1,0,1,1,1,0,1,0] },
    minimal: { label: 'Minimal 4/4', kick: [1,0,1,0,1,0,1,0], perc: [0,0,0,0,0,1,0,0], hat: [0,1,0,1,0,1,0,1] },
  };

  const BASS_PATTERNS = [
    { id: 'off',    label: 'Off' },
    { id: 'sub',    label: 'Deep Sub' },
    { id: 'octave', label: 'Octave Groove' },
    { id: 'dub',    label: 'Dub Pulse' },
  ];

  const MELODY_PATTERNS = [
    { id: 'off',  label: 'Off' },
    { id: 'arp',  label: 'Crystal Arp' },
    { id: 'lead', label: 'Dreamy Lead' },
    { id: 'bell', label: 'Glass Bell' },
  ];

  // Unlock Progression Tree (Stage 0 -> Stage 7)
  const STAGES = [
    { stage: 0, title: 'Pure Sine Tone',                 threshold: 100 },
    { stage: 1, title: 'Basic Chords & Royal Road',      threshold: 125 },
    { stage: 2, title: 'Drum Machine (3 Patterns)',      threshold: 150 },
    { stage: 3, title: 'Synth Bass (3 Patterns)',        threshold: 185 },
    { stage: 4, title: '8-Bar Expansion & Canon',        threshold: 225 },
    { stage: 5, title: 'Space FX (Filter/Reverb/Delay)', threshold: 270 },
    { stage: 6, title: 'Lush Tension Chords',            threshold: 320 },
    { stage: 7, title: 'Melody & Generative Drift',      threshold: Infinity },
  ];

  const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  /* =====================================================================
     2. Application State
     ===================================================================== */

  const state = {
    stage: 0,
    resonance: 0,
    loopCount: 1,
    heardGrooves: new Set(),

    // Stage 0 pure sine note
    sineNote: 'C3',

    // 4/8-bar timeline state
    barCount: 4,
    bars: ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'],
    activePreset: 'royalRoad',
    generativeMode: false,
    octaveShift: 0,

    // Sound parts state
    drums: 'off',
    bass: 'off',
    melody: 'off',
    fx: {
      filter: false,
      reverb: false,
      delay: false,
    },

    // Audio / Playback state
    volume: 0.78,
    muted: false,
    isPlaying: false,
    audioCtx: null,
    audio: null,

    // Master transport clock
    transport: {
      stepInLoop: 0,
      hasStartedLoop: false,
      currentBar: 0,
      currentStepInBar: 0,
      barStartTime: 0,
      nextStepTime: 0,
    },

    // UI & visual state
    editingBarIndex: null,
    kickPulse: 0,
    melodySpark: 0,
    particles: [],
    lastFrameTs: performance.now(),
    lastSaveTs: performance.now(),
    unlockBannerTimer: null,
    drumLedEls: [],
  };

  // DOM References
  const dom = {
    audioStatusLed: document.getElementById('audioStatusLed'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundToggleIcon: document.getElementById('soundToggleIcon'),
    soundToggleLabel: document.getElementById('soundToggleLabel'),
    stagePill: document.getElementById('stagePill'),
    newGrooveBadge: document.getElementById('newGrooveBadge'),
    nextUnlockText: document.getElementById('nextUnlockText'),
    resonanceProgressBar: document.getElementById('resonanceProgressBar'),
    resonanceFill: document.getElementById('resonanceFill'),
    muteBtn: document.getElementById('muteBtn'),
    volumeSlider: document.getElementById('volumeSlider'),
    resetBtn: document.getElementById('resetBtn'),

    workspace: document.getElementById('workspace'),
    scopeFrame: document.getElementById('scopeFrame'),
    scopeCanvas: document.getElementById('scopeCanvas'),
    hudBpm: document.getElementById('hudBpm'),
    hudNow: document.getElementById('hudNow'),
    hudLoop: document.getElementById('hudLoop'),
    unlockBanner: document.getElementById('unlockBanner'),
    unlockBannerTag: document.getElementById('unlockBannerTag'),
    unlockBannerTitle: document.getElementById('unlockBannerTitle'),

    sineScaleBar: document.getElementById('sineScaleBar'),
    sineFreqDisplay: document.getElementById('sineFreqDisplay'),
    scaleKeys: document.getElementById('scaleKeys'),

    bars4Btn: document.getElementById('bars4Btn'),
    bars8Btn: document.getElementById('bars8Btn'),
    bars8Lock: document.getElementById('bars8Lock'),
    presetBar: document.getElementById('presetBar'),
    barsGrid: document.getElementById('barsGrid'),
    partsDock: document.getElementById('partsDock'),

    chordModal: document.getElementById('chordModal'),
    chordModalTitle: document.getElementById('chordModalTitle'),
    chordModalClose: document.getElementById('chordModalClose'),
    chordPickerBody: document.getElementById('chordPickerBody'),

    resetModal: document.getElementById('resetModal'),
    resetCancelBtn: document.getElementById('resetCancelBtn'),
    resetConfirmBtn: document.getElementById('resetConfirmBtn'),
  };

  /* =====================================================================
     3. Groove Signature, Resonance & Save / Load
     ===================================================================== */

  function getActiveBarsSlice() {
    return state.bars.slice(0, state.barCount);
  }

  function getGrooveSignature() {
    if (state.stage === 0) {
      return `s0:${state.sineNote}`;
    }
    const fxKey = `${state.fx.filter ? 'F' : ''}${state.fx.reverb ? 'R' : ''}${state.fx.delay ? 'D' : ''}`;
    return `${state.barCount}:${getActiveBarsSlice().join('-')}|d:${state.drums}|b:${state.bass}|m:${state.melody}|fx:${fxKey}|g:${state.generativeMode ? 1 : 0}`;
  }

  function isNewGroove() {
    if (state.stage >= 7) return false;
    return !state.heardGrooves.has(getGrooveSignature());
  }

  function saveGame() {
    try {
      const payload = {
        stage: state.stage,
        resonance: state.resonance,
        loopCount: state.loopCount,
        heardGrooves: Array.from(state.heardGrooves).slice(-80),
        sineNote: state.sineNote,
        barCount: state.barCount,
        bars: state.bars,
        activePreset: state.activePreset,
        generativeMode: state.generativeMode,
        drums: state.drums,
        bass: state.bass,
        melody: state.melody,
        fx: state.fx,
        volume: state.volume,
        muted: state.muted,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);

      if (Number.isInteger(p.stage) && p.stage >= 0 && p.stage <= 7) state.stage = p.stage;
      if (typeof p.resonance === 'number' && Number.isFinite(p.resonance) && p.resonance >= 0) {
        state.resonance = p.resonance;
      }
      if (Number.isInteger(p.loopCount) && p.loopCount >= 1) state.loopCount = p.loopCount;
      if (Array.isArray(p.heardGrooves)) {
        state.heardGrooves = new Set(p.heardGrooves.filter((s) => typeof s === 'string'));
      }
      if (typeof p.sineNote === 'string' && SINE_NOTES.some((n) => n.name === p.sineNote)) {
        state.sineNote = p.sineNote;
      }
      if (p.barCount === 4 || (p.barCount === 8 && state.stage >= 4)) {
        state.barCount = p.barCount;
      }
      if (Array.isArray(p.bars) && p.bars.length === 8) {
        state.bars = p.bars.map((c) => (CHORD_LIBRARY[c] ? c : 'C'));
      }
      if (typeof p.activePreset === 'string' || p.activePreset === null) {
        state.activePreset = p.activePreset;
      }
      if (typeof p.generativeMode === 'boolean' && state.stage >= 7) {
        state.generativeMode = p.generativeMode;
      }
      if (typeof p.drums === 'string' && DRUM_PATTERNS[p.drums] && state.stage >= 2) {
        state.drums = p.drums;
      }
      if (typeof p.bass === 'string' && BASS_PATTERNS.some((b) => b.id === p.bass) && state.stage >= 3) {
        state.bass = p.bass;
      }
      if (typeof p.melody === 'string' && MELODY_PATTERNS.some((m) => m.id === p.melody) && state.stage >= 7) {
        state.melody = p.melody;
      }
      if (p.fx && typeof p.fx === 'object' && state.stage >= 5) {
        state.fx.filter = Boolean(p.fx.filter);
        state.fx.reverb = Boolean(p.fx.reverb);
        state.fx.delay = Boolean(p.fx.delay);
      }
      if (typeof p.volume === 'number' && Number.isFinite(p.volume)) {
        state.volume = Math.max(0, Math.min(1, p.volume));
      }
      if (typeof p.muted === 'boolean') {
        state.muted = p.muted;
      }
    } catch (_) {}
  }

  /* =====================================================================
     4. Web Audio DSP Engine (Click-Free, DynamicsCompressor + Ramps)
     ===================================================================== */

  function rampParam(param, value, timeConstant = 0.03, atTime = null) {
    if (!state.audioCtx || !param) return;
    const t = atTime !== null ? atTime : state.audioCtx.currentTime;
    param.setTargetAtTime(value, t, timeConstant);
  }

  function createReverbImpulse(ctx, decaySeconds) {
    const rate = ctx.sampleRate;
    const duration = Math.max(0.4, Math.min(8.5, decaySeconds));
    const length = Math.floor(rate * duration);
    const buffer = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      const damp = 0.28 + ch * 0.04;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const white = Math.random() * 2 - 1;
        lp = lp + damp * (white - lp);
        const attack = Math.min(1, i / (rate * 0.018));
        const env = Math.pow(1 - t, 2.6) * attack;
        data[i] = lp * env * 0.85;
      }
    }
    return buffer;
  }

  let sharedNoiseBuffer = null;
  function getNoiseBuffer(ctx) {
    if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
      return sharedNoiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    sharedNoiseBuffer = buf;
    return buf;
  }

  function createBypassWrapper(ctx) {
    const input = ctx.createGain();
    const activeGain = ctx.createGain();
    const bypassGain = ctx.createGain();
    const output = ctx.createGain();

    input.connect(bypassGain);
    bypassGain.connect(output);
    activeGain.connect(output);

    activeGain.gain.value = 0;
    bypassGain.gain.value = 1;
    return { input, activeGain, bypassGain, output };
  }

  function initAudioEngine() {
    if (state.audioCtx) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    state.audioCtx = ctx;

    // --- 1. Core Pad / Sine Synth (5 voices × 2 oscillators) ---
    const synthOut = ctx.createGain();
    synthOut.gain.value = 1.0;

    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 7400;
    warmFilter.Q.value = 0.6;
    warmFilter.connect(synthOut);

    const voices = [];
    const initChord = CHORD_LIBRARY[state.bars[0]] || CHORD_LIBRARY['C'];
    const initWave = state.stage >= 1 ? 'triangle' : 'sine';

    initChord.notes.forEach((midi) => {
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;
      panner.connect(warmFilter);

      const gainA = ctx.createGain();
      const gainB = ctx.createGain();
      gainA.gain.value = 0;
      gainB.gain.value = 0;
      gainA.connect(panner);
      gainB.connect(panner);

      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = initWave;
      oscB.type = initWave;
      const f = midiToFreq(midi);
      oscA.frequency.value = f;
      oscB.frequency.value = f;

      oscA.connect(gainA);
      oscB.connect(gainB);
      oscA.start();
      oscB.start();

      voices.push({ oscA, oscB, gainA, gainB, panner });
    });

    // --- 2. Space FX Chain (Filter -> Reverb -> PingPong Delay) ---
    const fxInput = ctx.createGain();
    synthOut.connect(fxInput);

    // Filter + slow organic LFO breathing
    const filterWrap = createBypassWrapper(ctx);
    const filterBiquad = ctx.createBiquadFilter();
    filterBiquad.type = 'lowpass';
    filterBiquad.frequency.value = 1150;
    filterBiquad.Q.value = 2.2;

    const filterLfo = ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.value = 0.14;
    const filterLfoDepth = ctx.createGain();
    filterLfoDepth.gain.value = 780; // ±~0.65 octave silky sweep
    filterLfo.connect(filterLfoDepth);
    filterLfoDepth.connect(filterBiquad.detune);
    filterLfo.start();

    filterWrap.input.connect(filterBiquad);
    filterBiquad.connect(filterWrap.activeGain);

    // Space Reverb
    const reverbWrap = createBypassWrapper(ctx);
    const reverbDry = ctx.createGain();
    const reverbWet = ctx.createGain();
    const convolver = ctx.createConvolver();
    reverbDry.gain.value = 0.72;
    reverbWet.gain.value = 0.62;

    reverbWrap.input.connect(reverbDry);
    reverbDry.connect(reverbWrap.activeGain);
    reverbWrap.input.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(reverbWrap.activeGain);

    // Stereo PingPong Delay (synced to 92 BPM eighth-note)
    const delayWrap = createBypassWrapper(ctx);
    const delayDry = ctx.createGain();
    const delayWet = ctx.createGain();
    const delayTimeSec = 60 / MASTER_BPM / 2;

    const delayL = ctx.createDelay(2.0);
    const delayR = ctx.createDelay(2.0);
    delayL.delayTime.value = delayTimeSec;
    delayR.delayTime.value = delayTimeSec;

    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.82;
    panR.pan.value = 0.82;

    const fbLtoR = ctx.createGain();
    const fbRtoL = ctx.createGain();
    const fbGain = Math.sqrt(0.48);
    fbLtoR.gain.value = fbGain;
    fbRtoL.gain.value = fbGain;

    const delayDamp = ctx.createBiquadFilter();
    delayDamp.type = 'lowpass';
    delayDamp.frequency.value = 3400;

    const dubSend = ctx.createGain();
    dubSend.gain.value = 0; // Opened subtly when Delay FX is active

    delayWrap.input.connect(delayDry);
    delayDry.connect(delayWrap.activeGain);

    delayWrap.input.connect(delayL);
    dubSend.connect(delayL);

    delayL.connect(panL);
    panL.connect(delayWet);

    delayL.connect(fbLtoR);
    fbLtoR.connect(delayDamp);
    delayDamp.connect(delayR);
    delayR.connect(panR);
    panR.connect(delayWet);

    delayR.connect(fbRtoL);
    fbRtoL.connect(delayL);

    delayWet.connect(delayWrap.activeGain);
    delayDry.gain.value = 0.76;
    delayWet.gain.value = 0.42;

    // --- 3. Dedicated Bass Bus (warm, tight low-end) ---
    const bassBus = ctx.createGain();
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 460;
    bassFilter.Q.value = 0.8;
    const bassGain = ctx.createGain();
    bassGain.gain.value = 0.78;
    bassBus.connect(bassFilter);
    bassFilter.connect(bassGain);

    // --- 4. Dedicated Drum Bus ---
    const drumBus = ctx.createGain();
    const drumTone = ctx.createBiquadFilter();
    drumTone.type = 'lowpass';
    drumTone.frequency.value = 9600;
    drumTone.Q.value = 0.6;
    const drumOut = ctx.createGain();
    drumOut.gain.value = 0.86;
    drumBus.connect(drumTone);
    drumTone.connect(drumOut);

    // --- 5. Dedicated Melody Bus (routed into FX chain!) ---
    const melodyBus = ctx.createGain();
    melodyBus.gain.value = 0.72;
    melodyBus.connect(fxInput);

    // --- 6. Master Bus (DynamicsCompressor + Fade + Volume + Analyser) ---
    const masterInput = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.2;

    const fadeGain = ctx.createGain();
    fadeGain.gain.value = 0;

    const volGain = ctx.createGain();
    volGain.gain.value = state.muted ? 0 : state.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.84;

    // Connect main chains
    fxInput.connect(filterWrap.input);
    filterWrap.output.connect(reverbWrap.input);
    reverbWrap.output.connect(delayWrap.input);
    delayWrap.output.connect(masterInput);

    bassGain.connect(masterInput);
    drumOut.connect(masterInput);
    drumOut.connect(dubSend);

    masterInput.connect(compressor);
    compressor.connect(fadeGain);
    fadeGain.connect(volGain);
    volGain.connect(analyser);
    analyser.connect(ctx.destination);

    state.audio = {
      synth: { out: synthOut, warmFilter, voices, currentWave: initWave },
      fx: {
        input: fxInput,
        filter: filterWrap,
        reverb: { wrap: reverbWrap, convolver, irBuilt: false },
        delay: { wrap: delayWrap, dubSend },
      },
      bassBus,
      drumBus,
      melodyBus,
      master: { input: masterInput, fadeGain, volGain, analyser },
    };

    syncSynthAndFxAudio(true);
  }

  /**
   * Synchronize core synth mode (Stage 0 pure sine vs Stage 1+ 5-voice pad) and FX bypasses
   */
  function syncSynthAndFxAudio(immediate = false, barIndex = state.transport.currentBar, atTime = null) {
    if (!state.audioCtx || !state.audio) return;
    const ctx = state.audioCtx;
    const a = state.audio;
    const tc = immediate ? 0.01 : 0.1;

    const setOrRamp = (param, val, tConst) => {
      if (immediate) {
        param.setValueAtTime(val, ctx.currentTime);
      } else {
        rampParam(param, val, tConst, atTime);
      }
    };

    const isChordMode = state.stage >= 1;
    const pans = [-0.52, -0.24, 0, 0.24, 0.52];

    if (!isChordMode) {
      // Stage 0: Pure Single Sine Tone
      const noteObj = SINE_NOTES.find((n) => n.name === state.sineNote) || SINE_NOTES[0];
      const freq = midiToFreq(noteObj.midi);

      a.synth.voices.forEach((v, idx) => {
        setOrRamp(v.oscA.frequency, freq, 0.05);
        setOrRamp(v.oscB.frequency, freq, 0.05);
        setOrRamp(v.gainA.gain, idx === 0 ? 0.18 : 0, tc);
        setOrRamp(v.gainB.gain, 0, tc);
        setOrRamp(v.panner.pan, 0, tc);
        setOrRamp(v.oscA.detune, 0, tc);
        setOrRamp(v.oscB.detune, 0, tc);
      });
    } else {
      // Stage 1+: Lush 5-Voice Detuned Chord Pad
      const chordName = state.bars[barIndex] || 'C';
      const chord = CHORD_LIBRARY[chordName] || CHORD_LIBRARY['C'];
      const detuneAmt = state.stage >= 6 ? 13 : 9;
      const glideTc = immediate ? 0.01 : 0.14;

      a.synth.voices.forEach((v, idx) => {
        const midi = chord.notes[idx] + state.octaveShift * 12;
        const freq = midiToFreq(midi);
        setOrRamp(v.oscA.frequency, freq, glideTc);
        setOrRamp(v.oscB.frequency, freq, glideTc);
        setOrRamp(v.gainA.gain, 0.044, tc);
        setOrRamp(v.gainB.gain, 0.044, tc);
        setOrRamp(v.panner.pan, pans[idx], tc);
        setOrRamp(v.oscA.detune, -detuneAmt - idx * 0.6, tc);
        setOrRamp(v.oscB.detune, detuneAmt + idx * 0.6, tc);
      });
    }

    // Smooth waveform switch (Stage 0 sine -> Stage 1+ warm triangle)
    const targetWave = isChordMode ? 'triangle' : 'sine';
    if (a.synth.currentWave !== targetWave) {
      a.synth.currentWave = targetWave;
      if (!immediate && state.isPlaying) {
        const now = ctx.currentTime;
        a.synth.out.gain.cancelScheduledValues(now);
        a.synth.out.gain.setValueAtTime(a.synth.out.gain.value, now);
        a.synth.out.gain.linearRampToValueAtTime(0.42, now + 0.025);
        setTimeout(() => {
          if (!state.audio) return;
          state.audio.synth.voices.forEach((v) => {
            v.oscA.type = targetWave;
            v.oscB.type = targetWave;
          });
          rampParam(state.audio.synth.out.gain, 1.0, 0.06);
        }, 26);
      } else {
        a.synth.voices.forEach((v) => {
          v.oscA.type = targetWave;
          v.oscB.type = targetWave;
        });
      }
    }

    // Space FX (Stage 5+)
    const fOn = state.stage >= 5 && state.fx.filter;
    const rOn = state.stage >= 5 && state.fx.reverb;
    const dOn = state.stage >= 5 && state.fx.delay;

    if (rOn && !a.fx.reverb.irBuilt) {
      a.fx.reverb.convolver.buffer = createReverbImpulse(ctx, 4.8);
      a.fx.reverb.irBuilt = true;
    }

    setOrRamp(a.fx.filter.activeGain.gain, fOn ? 1 : 0, 0.08);
    setOrRamp(a.fx.filter.bypassGain.gain, fOn ? 0 : 1, 0.08);

    setOrRamp(a.fx.reverb.wrap.activeGain.gain, rOn ? 1 : 0, 0.12);
    setOrRamp(a.fx.reverb.wrap.bypassGain.gain, rOn ? 0 : 1, 0.12);

    setOrRamp(a.fx.delay.wrap.activeGain.gain, dOn ? 1 : 0, 0.1);
    setOrRamp(a.fx.delay.wrap.bypassGain.gain, dOn ? 0 : 1, 0.1);
    setOrRamp(a.fx.delay.dubSend.gain, dOn ? 0.28 : 0, 0.1);

    setOrRamp(a.master.volGain.gain, state.muted ? 0 : state.volume, 0.03);
  }

  /* ---------------- Instrument Synthesizers (Drums / Bass / Melody) ---------------- */

  function triggerDrumStep(ctx, stepInBar, isFinalBar, time) {
    if (state.stage < 2 || state.drums === 'off' || !state.audio) return;
    const pat = DRUM_PATTERNS[state.drums];
    if (!pat) return;
    const bus = state.audio.drumBus;
    const isFillZone = isFinalBar && stepInBar >= 5;

    // 1. Kick
    const kickHit = pat.kick[stepInBar] || (isFinalBar && stepInBar === 7 && state.drums === 'minimal');
    if (kickHit) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, time);
      osc.frequency.exponentialRampToValueAtTime(50, time + 0.095);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.85, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(time);
      osc.stop(time + 0.3);

      const punch = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(210, time);
      punch.frequency.exponentialRampToValueAtTime(90, time + 0.032);
      punchGain.gain.setValueAtTime(0.0001, time);
      punchGain.gain.linearRampToValueAtTime(0.22, time + 0.002);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      punch.connect(punchGain);
      punchGain.connect(bus);
      punch.start(time);
      punch.stop(time + 0.055);
    }

    // 2. Wood Rim / Soft Snare
    if (pat.perc[stepInBar] || (isFillZone && stepInBar === 5)) {
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isFillZone ? 780 : 860, time);
      osc.frequency.exponentialRampToValueAtTime(460, time + 0.05);

      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 1.4;

      const lvl = isFillZone && !pat.perc[stepInBar] ? 0.42 : 0.56;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(lvl, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

      osc.connect(bp);
      bp.connect(gain);
      gain.connect(bus);
      osc.start(time);
      osc.stop(time + 0.11);
    }

    // 3. Automatic Bar-End Turnaround Fill (soft descending toms on final bar steps 6 & 7)
    if (isFillZone && (stepInBar === 6 || stepInBar === 7)) {
      const tom = ctx.createOscillator();
      const tomGain = ctx.createGain();
      tom.type = 'sine';
      const startF = stepInBar === 6 ? 195 : 148;
      const endF = stepInBar === 6 ? 112 : 82;
      tom.frequency.setValueAtTime(startF, time);
      tom.frequency.exponentialRampToValueAtTime(endF, time + 0.11);

      tomGain.gain.setValueAtTime(0.0001, time);
      tomGain.gain.linearRampToValueAtTime(0.46, time + 0.004);
      tomGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

      tom.connect(tomGain);
      tomGain.connect(bus);
      tom.start(time);
      tom.stop(time + 0.18);
    }

    // 4. Air Brush Hi-Hat (extra open lift on final step 7)
    if (pat.hat[stepInBar] || (isFillZone && stepInBar === 7)) {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4300;

      const gain = ctx.createGain();
      const isLift = isFillZone && stepInBar === 7;
      const accent = isLift ? 0.36 : stepInBar % 2 === 0 ? 0.3 : 0.2;
      const decay = isLift ? 0.13 : 0.065;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(accent, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(bus);
      src.start(time);
      src.stop(time + decay + 0.02);
    }

    // Sync 8-step mini LEDs & subtle scope kick pulse
    const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
    setTimeout(() => {
      if (!state.isPlaying) return;
      state.drumLedEls.forEach((el, idx) => el.classList.toggle('current', idx === stepInBar));
      if (kickHit) state.kickPulse = 1.0;
    }, delayMs);
  }

  function triggerBassStep(ctx, barIndex, stepInBar, stepSec, time) {
    if (state.stage < 3 || state.bass === 'off' || !state.audio) return;
    const chordName = state.bars[barIndex] || 'C';
    const chord = CHORD_LIBRARY[chordName] || CHORD_LIBRARY['C'];
    const rootMidi = chord.root;
    const bus = state.audio.bassBus;

    let noteMidi = null;
    let dur = stepSec * 1.4;
    let vol = 0.42;
    let wave = 'triangle';

    if (state.bass === 'sub') {
      if (stepInBar === 0) {
        noteMidi = rootMidi;
        dur = stepSec * 4.0;
        vol = 0.46;
        wave = 'sine';
      } else if (stepInBar === 4) {
        noteMidi = rootMidi;
        dur = stepSec * 3.8;
        vol = 0.36;
        wave = 'sine';
      }
    } else if (state.bass === 'octave') {
      const octMap = [0, null, 12, null, 0, 12, 0, 12];
      const offset = octMap[stepInBar];
      if (offset !== null) {
        noteMidi = rootMidi + offset;
        dur = stepSec * 0.85;
        vol = offset === 0 ? 0.4 : 0.28;
        wave = 'triangle';
      }
    } else if (state.bass === 'dub') {
      const dubMap = [0, null, null, 0, null, null, 0, 7];
      const offset = dubMap[stepInBar];
      if (offset !== null) {
        noteMidi = rootMidi + offset;
        dur = stepInBar === 7 ? stepSec * 0.9 : stepSec * 2.1;
        vol = stepInBar === 7 ? 0.28 : 0.44;
        wave = 'sine';
      }
    }

    if (noteMidi === null) return;

    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = midiToFreq(noteMidi);

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq, time);

    const subMix = ctx.createGain();
    subMix.gain.value = 0.55;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    subOsc.connect(subMix);
    subMix.connect(gain);
    gain.connect(bus);

    osc.start(time);
    subOsc.start(time);
    osc.stop(time + dur + 0.03);
    subOsc.stop(time + dur + 0.03);
  }

  function triggerMelodyStep(ctx, barIndex, stepInBar, stepSec, time) {
    if (state.stage < 7 || state.melody === 'off' || !state.audio) return;
    const chordName = state.bars[barIndex] || 'C';
    const chord = CHORD_LIBRARY[chordName] || CHORD_LIBRARY['C'];
    const notes = chord.notes;
    const bus = state.audio.melodyBus;

    let midi = null;
    let dur = stepSec * 1.3;
    let peak = 0.14;
    let isBell = false;
    let isLead = false;

    if (state.melody === 'arp') {
      const arpOrder = [0, 1, 2, 3, 4, 3, 2, 1];
      midi = notes[arpOrder[stepInBar] % notes.length] + 12;
      dur = stepSec * 1.15;
      peak = 0.125;
    } else if (state.melody === 'lead') {
      const leadSteps = { 0: 4, 3: 2, 6: 3 };
      if (leadSteps[stepInBar] !== undefined) {
        const idx = (leadSteps[stepInBar] + barIndex) % notes.length;
        midi = notes[idx] + 12;
        dur = stepSec * 2.6;
        peak = 0.135;
        isLead = true;
      }
    } else if (state.melody === 'bell') {
      const bellSteps = { 0: 4, 2: 2, 5: 3, 7: 1 };
      if (bellSteps[stepInBar] !== undefined) {
        midi = notes[bellSteps[stepInBar] % notes.length] + (stepInBar === 0 ? 24 : 12);
        dur = stepSec * 2.2;
        peak = 0.11;
        isBell = true;
      }
    }

    if (midi === null) return;

    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isLead ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const attack = isLead ? 0.08 : 0.008;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.04);

    // Glass Bell sparkling harmonic overtone
    if (isBell) {
      const overtone = ctx.createOscillator();
      const overGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2.0, time);
      overGain.gain.setValueAtTime(0.0001, time);
      overGain.gain.linearRampToValueAtTime(peak * 0.42, time + 0.005);
      overGain.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.55);
      overtone.connect(overGain);
      overGain.connect(bus);
      overtone.start(time);
      overtone.stop(time + dur * 0.6);
    }

    const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
    setTimeout(() => {
      if (state.isPlaying) state.melodySpark = 0.85;
    }, delayMs);
  }

  /**
   * Gentle harmonic unlock fanfare chime
   */
  function playUnlockChime() {
    if (!state.audioCtx || !state.audio || state.muted) return;
    const ctx = state.audioCtx;
    const now = ctx.currentTime;
    const chimeNotes = [60, 64, 67, 71, 74]; // Cmaj9 sparkle
    chimeNotes.forEach((midi, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
      osc.connect(g);
      g.connect(state.audio.fx.input);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }

  /**
   * Toggle master audio ON / OFF with smooth fade-in / fade-out
   */
  async function toggleSoundPlayback() {
    initAudioEngine();
    if (state.audioCtx.state === 'suspended') {
      await state.audioCtx.resume();
    }

    state.isPlaying = !state.isPlaying;
    const ctx = state.audioCtx;
    const now = ctx.currentTime;

    if (state.isPlaying) {
      const startAt = now + 0.05;
      state.transport.stepInLoop = 0;
      state.transport.hasStartedLoop = false;
      state.transport.currentBar = 0;
      state.transport.currentStepInBar = 0;
      state.transport.nextStepTime = startAt;
      state.transport.barStartTime = startAt;
      syncSynthAndFxAudio(false, 0, startAt);
    } else {
      state.drumLedEls.forEach((el) => el.classList.remove('current'));
    }

    const fade = state.audio.master.fadeGain.gain;
    fade.cancelScheduledValues(now);
    fade.setValueAtTime(fade.value, now);
    fade.linearRampToValueAtTime(state.isPlaying ? 1.0 : 0.0, now + (state.isPlaying ? 0.65 : 0.35));

    updateSoundButtonUI();
    updateResonanceUI();
    highlightActiveBar(0);
  }

  /* =====================================================================
     5. Stage Unlock Progression & Generative Drift
     ===================================================================== */

  function showUnlockBanner(stageNum, title) {
    dom.unlockBannerTag.textContent = `STAGE ${stageNum} UNLOCKED`;
    dom.unlockBannerTitle.textContent = title;
    dom.unlockBanner.classList.remove('hidden');
    clearTimeout(state.unlockBannerTimer);
    state.unlockBannerTimer = setTimeout(() => {
      dom.unlockBanner.classList.add('hidden');
    }, 3600);
  }

  function addResonance(amount, isLoopBonus = false) {
    if (state.stage >= 7) return;
    const mult = isNewGroove() ? 2 : 1;
    state.resonance += amount * mult;

    if (isLoopBonus) {
      dom.resonanceProgressBar.classList.add('loop-bonus-flash');
      setTimeout(() => dom.resonanceProgressBar.classList.remove('loop-bonus-flash'), 420);
    }

    const currMeta = STAGES[state.stage];
    if (state.resonance >= currMeta.threshold) {
      state.resonance = Math.max(0, state.resonance - currMeta.threshold);
      advanceStage();
    }
    updateResonanceUI();
  }

  function advanceStage() {
    if (state.stage >= 7) return;
    state.stage += 1;

    // Immediately reward the player with a musical activation for the newly unlocked stage!
    if (state.stage === 1) {
      applyPreset('royalRoad', false);
    } else if (state.stage === 2) {
      state.drums = 'chill';
    } else if (state.stage === 3) {
      state.bass = 'sub';
    } else if (state.stage === 4) {
      state.barCount = 8;
      applyPreset('canon', false);
    } else if (state.stage === 5) {
      state.fx.filter = true;
      state.fx.reverb = true;
      state.fx.delay = true;
    } else if (state.stage === 6) {
      applyPreset('nocturne', false);
    } else if (state.stage === 7) {
      state.melody = 'arp';
    }

    const meta = STAGES[state.stage];
    showUnlockBanner(state.stage, meta.title);
    playUnlockChime();
    syncSynthAndFxAudio(false);
    renderAllUI();
    saveGame();
  }

  function mutateGenerativeBars(deferRender = false) {
    const count = state.barCount;
    const mutateCount = count === 8 ? 3 : 2;
    for (let k = 0; k < mutateCount; k++) {
      const idx = Math.floor(Math.random() * count);
      const curr = state.bars[idx];
      const candidates = GENERATIVE_TRANSITIONS[curr] || TENSION_CHORD_NAMES;
      state.bars[idx] = candidates[Math.floor(Math.random() * candidates.length)];
    }
    const octPool = [-1, 0, 0, 0, 1];
    state.octaveShift = octPool[Math.floor(Math.random() * octPool.length)];
    if (!deferRender) {
      renderBarsGrid();
      highlightActiveBar(state.transport.currentBar);
    }
  }

  /* =====================================================================
     6. UI Rendering (Scale, Timeline, Presets, Parts Dock, Modals)
     ===================================================================== */

  function updateSoundButtonUI() {
    const playing = state.isPlaying;
    dom.soundToggleBtn.classList.toggle('playing', playing);
    dom.soundToggleBtn.setAttribute('aria-pressed', String(playing));
    dom.soundToggleIcon.textContent = playing ? '■' : '▶';
    dom.soundToggleLabel.textContent = playing ? 'SOUND OFF' : 'SOUND ON';
    dom.audioStatusLed.classList.toggle('active', playing);
  }

  function updateResonanceUI() {
    dom.stagePill.textContent = `STAGE ${state.stage} / 7`;
    dom.workspace.dataset.stage = String(state.stage);

    if (state.stage >= 7) {
      dom.resonanceFill.style.width = '100%';
      dom.resonanceProgressBar.setAttribute('aria-valuenow', '100');
      dom.resonanceProgressBar.classList.add('complete');
      dom.resonanceProgressBar.classList.remove('boosted');
      dom.newGrooveBadge.classList.add('hidden');
      dom.nextUnlockText.textContent = '∞ FULL STUDIO UNLOCKED';
      return;
    }

    const curr = STAGES[state.stage];
    const next = STAGES[state.stage + 1];
    const pct = Math.max(0, Math.min(100, (state.resonance / curr.threshold) * 100));
    const boosted = state.isPlaying && isNewGroove();

    dom.resonanceFill.style.width = `${pct.toFixed(1)}%`;
    dom.resonanceProgressBar.setAttribute('aria-valuenow', String(Math.round(pct)));
    dom.resonanceProgressBar.classList.remove('complete');
    dom.resonanceProgressBar.classList.toggle('boosted', boosted);
    dom.newGrooveBadge.classList.toggle('hidden', !boosted);
    dom.nextUnlockText.textContent = `NEXT: ${next.title}`;
  }

  function updateHudReadout() {
    dom.hudBpm.textContent = `${MASTER_BPM} BPM`;
    dom.hudLoop.textContent = `LOOP ${state.loopCount}`;

    if (state.stage === 0) {
      const noteObj = SINE_NOTES.find((n) => n.name === state.sineNote) || SINE_NOTES[0];
      const text = `${noteObj.name} · ${midiToFreq(noteObj.midi).toFixed(1)} Hz`;
      dom.hudNow.textContent = text;
      dom.sineFreqDisplay.textContent = text;
    } else {
      const chordName = state.bars[state.transport.currentBar] || 'C';
      const octTag = state.octaveShift !== 0 ? ` (${state.octaveShift > 0 ? '+1' : '-1'} OCT)` : '';
      dom.hudNow.textContent = `BAR ${state.transport.currentBar + 1} · ${chordName}${octTag}`;
    }
  }

  function renderSineScaleBar() {
    const showScale = state.stage === 0;
    dom.sineScaleBar.classList.toggle('hidden', !showScale);
    if (!showScale) return;

    dom.scaleKeys.innerHTML = '';
    SINE_NOTES.forEach((n) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `scale-key${state.sineNote === n.name ? ' active' : ''}`;
      btn.textContent = n.name;
      btn.addEventListener('click', () => {
        state.sineNote = n.name;
        renderSineScaleBar();
        renderBarsGrid();
        highlightActiveBar(state.transport.currentBar);
        updateHudReadout();
        updateResonanceUI();
        syncSynthAndFxAudio(false);
        saveGame();
      });
      dom.scaleKeys.appendChild(btn);
    });
    updateHudReadout();
  }

  function applyPreset(presetId, shouldSave = true) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (preset.force8Bars && state.stage >= 4) {
      state.barCount = 8;
    }
    state.activePreset = presetId;
    state.generativeMode = false;
    state.octaveShift = 0;

    // Copy both 4-bar and 8-bar slices cleanly into state.bars
    for (let i = 0; i < 8; i++) {
      state.bars[i] = preset.bars8[i] || preset.bars4[i % 4];
    }
    if (state.barCount === 4) {
      for (let i = 0; i < 4; i++) {
        state.bars[i] = preset.bars4[i];
      }
    }

    syncSynthAndFxAudio(false, state.transport.currentBar);
    renderTimelineControls();
    renderBarsGrid();
    highlightActiveBar(state.transport.currentBar);
    updateHudReadout();
    updateResonanceUI();
    if (shouldSave) saveGame();
  }

  function renderTimelineControls() {
    const can8Bars = state.stage >= 4;
    dom.bars4Btn.classList.toggle('active', state.barCount === 4);
    dom.bars8Btn.classList.toggle('active', state.barCount === 8);
    dom.bars8Btn.classList.toggle('locked-btn', !can8Bars);
    dom.bars8Btn.disabled = !can8Bars;
    dom.bars8Lock.classList.toggle('hidden', can8Bars);

    dom.presetBar.innerHTML = '';
    if (state.stage === 0) {
      const tag = document.createElement('span');
      tag.className = 'preset-stage0-tag';
      tag.textContent = 'SINGLE SINE LOOP · CHORDS UNLOCK AT STAGE 1';
      dom.presetBar.appendChild(tag);
      return;
    }

    PRESETS.filter((p) => state.stage >= p.minStage).forEach((p) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      const isAct = !state.generativeMode && state.activePreset === p.id;
      pill.className = `preset-pill${p.tier === 'tension' ? ' tension-pill' : ''}${isAct ? ' active' : ''}`;
      pill.textContent = p.label;
      pill.addEventListener('click', () => applyPreset(p.id, true));
      dom.presetBar.appendChild(pill);
    });

    // Stage 7 Generative Drift mode toggle pill
    if (state.stage >= 7) {
      const genBtn = document.createElement('button');
      genBtn.type = 'button';
      genBtn.className = `preset-pill generative-pill${state.generativeMode ? ' active' : ''}`;
      genBtn.textContent = '∞ Generative Drift';
      genBtn.addEventListener('click', () => {
        state.generativeMode = !state.generativeMode;
        if (!state.generativeMode) state.octaveShift = 0;
        renderTimelineControls();
        updateResonanceUI();
        updateHudReadout();
        saveGame();
      });
      dom.presetBar.appendChild(genBtn);
    }
  }

  function renderBarsGrid() {
    dom.barsGrid.innerHTML = '';
    dom.barsGrid.dataset.bars = String(state.barCount);

    const editable = state.stage >= 1;
    for (let i = 0; i < state.barCount; i++) {
      const card = document.createElement('button');
      card.type = 'button';
      const isFinalBar = i === state.barCount - 1;
      card.className = `bar-card${!editable ? ' readonly' : ''}${isFinalBar ? ' fill-bar' : ''}`;
      card.dataset.barIndex = String(i);

      const displayChord = state.stage === 0 ? state.sineNote : state.bars[i];
      card.innerHTML = `
        <div class="bar-card-top">
          <span class="bar-num">BAR ${i + 1}</span>
          ${editable ? '<span class="bar-edit-hint">▾</span>' : ''}
        </div>
        <div class="bar-chord-name">${displayChord}</div>
        <div class="bar-beat-track"><div class="bar-beat-fill"></div></div>
      `;

      if (editable) {
        card.addEventListener('click', () => openChordPicker(i));
      }
      dom.barsGrid.appendChild(card);
    }
  }

  function highlightActiveBar(barIndex) {
    const cards = dom.barsGrid.querySelectorAll('.bar-card');
    cards.forEach((card, idx) => {
      const isCurr = state.isPlaying && idx === barIndex;
      card.classList.toggle('playing-bar', isCurr);
      if (!isCurr) {
        const fill = card.querySelector('.bar-beat-fill');
        if (fill) fill.style.width = '0%';
      }
    });
  }

  function openChordPicker(barIndex) {
    state.editingBarIndex = barIndex;
    const current = state.bars[barIndex];
    dom.chordModalTitle.textContent = `BAR ${barIndex + 1} — Select Chord`;
    dom.chordPickerBody.innerHTML = '';

    const buildGroup = (label, chordList, isTension) => {
      const wrap = document.createElement('div');
      const heading = document.createElement('div');
      heading.className = 'chord-group-label';
      heading.textContent = label;

      const grid = document.createElement('div');
      grid.className = 'chord-picker-grid';
      chordList.forEach((name) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `chord-choice-btn${isTension ? ' tension' : ''}${current === name ? ' selected' : ''}`;
        btn.textContent = name;
        btn.addEventListener('click', () => {
          state.bars[barIndex] = name;
          state.activePreset = null; // Custom progression
          dom.chordModal.classList.add('hidden');
          renderTimelineControls();
          renderBarsGrid();
          highlightActiveBar(state.transport.currentBar);
          if (state.transport.currentBar === barIndex) {
            syncSynthAndFxAudio(false, barIndex);
          }
          updateHudReadout();
          updateResonanceUI();
          saveGame();
        });
        grid.appendChild(btn);
      });

      wrap.append(heading, grid);
      dom.chordPickerBody.appendChild(wrap);
    };

    buildGroup('BASIC CHORDS', BASIC_CHORD_NAMES, false);
    if (state.stage >= 6) {
      buildGroup('LUSH TENSION CHORDS', TENSION_CHORD_NAMES, true);
    }

    dom.chordModal.classList.remove('hidden');
  }

  function renderPartsDock() {
    dom.partsDock.innerHTML = '';
    state.drumLedEls = [];

    const hasAnyPart = state.stage >= 2;
    dom.partsDock.classList.toggle('empty', !hasAnyPart);
    if (!hasAnyPart) return;

    // 1. DRUMS (Stage 2+)
    if (state.stage >= 2) {
      const panel = document.createElement('div');
      panel.className = `part-panel part-drums${state.drums !== 'off' ? ' is-active' : ''}`;

      const header = document.createElement('div');
      header.className = 'part-header';
      header.innerHTML = `
        <div class="part-title-wrap">
          <span class="part-led"></span>
          <span class="part-title">DRUMS</span>
        </div>
      `;

      // 8-step mini LED indicator
      const leds = document.createElement('div');
      leds.className = 'drum-mini-leds';
      const pat = DRUM_PATTERNS[state.drums] || DRUM_PATTERNS.off;
      for (let i = 0; i < 8; i++) {
        const dot = document.createElement('span');
        const hasHit = pat.kick[i] || pat.perc[i] || pat.hat[i];
        dot.className = `drum-led${hasHit ? ' has-hit' : ''}`;
        leds.appendChild(dot);
        state.drumLedEls.push(dot);
      }
      header.appendChild(leds);

      const btns = document.createElement('div');
      btns.className = 'part-buttons';
      Object.entries(DRUM_PATTERNS).forEach(([key, info]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `part-chip${key === 'off' ? ' off-chip' : ''}${state.drums === key ? ' active' : ''}`;
        btn.textContent = info.label;
        btn.addEventListener('click', () => {
          state.drums = key;
          renderPartsDock();
          updateResonanceUI();
          saveGame();
        });
        btns.appendChild(btn);
      });

      panel.append(header, btns);
      dom.partsDock.appendChild(panel);
    }

    // 2. BASS (Stage 3+)
    if (state.stage >= 3) {
      const panel = document.createElement('div');
      panel.className = `part-panel part-bass${state.bass !== 'off' ? ' is-active' : ''}`;

      panel.innerHTML = `
        <div class="part-header">
          <div class="part-title-wrap">
            <span class="part-led"></span>
            <span class="part-title">BASS</span>
          </div>
        </div>
      `;

      const btns = document.createElement('div');
      btns.className = 'part-buttons';
      BASS_PATTERNS.forEach((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `part-chip${p.id === 'off' ? ' off-chip' : ''}${state.bass === p.id ? ' active' : ''}`;
        btn.textContent = p.label;
        btn.addEventListener('click', () => {
          state.bass = p.id;
          renderPartsDock();
          updateResonanceUI();
          saveGame();
        });
        btns.appendChild(btn);
      });

      panel.appendChild(btns);
      dom.partsDock.appendChild(panel);
    }

    // 3. MELODY (Stage 7+)
    if (state.stage >= 7) {
      const panel = document.createElement('div');
      panel.className = `part-panel part-melody${state.melody !== 'off' ? ' is-active' : ''}`;

      panel.innerHTML = `
        <div class="part-header">
          <div class="part-title-wrap">
            <span class="part-led"></span>
            <span class="part-title">MELODY</span>
          </div>
        </div>
      `;

      const btns = document.createElement('div');
      btns.className = 'part-buttons';
      MELODY_PATTERNS.forEach((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `part-chip${p.id === 'off' ? ' off-chip' : ''}${state.melody === p.id ? ' active' : ''}`;
        btn.textContent = p.label;
        btn.addEventListener('click', () => {
          state.melody = p.id;
          renderPartsDock();
          updateResonanceUI();
          saveGame();
        });
        btns.appendChild(btn);
      });

      panel.appendChild(btns);
      dom.partsDock.appendChild(panel);
    }

    // 4. SPACE FX (Stage 5+)
    if (state.stage >= 5) {
      const anyFx = state.fx.filter || state.fx.reverb || state.fx.delay;
      const panel = document.createElement('div');
      panel.className = `part-panel part-fx${anyFx ? ' is-active' : ''}`;

      panel.innerHTML = `
        <div class="part-header">
          <div class="part-title-wrap">
            <span class="part-led"></span>
            <span class="part-title">SPACE FX</span>
          </div>
        </div>
      `;

      const btns = document.createElement('div');
      btns.className = 'part-buttons';
      [
        { key: 'filter', label: 'Filter' },
        { key: 'reverb', label: 'Reverb' },
        { key: 'delay', label: 'Delay' },
      ].forEach(({ key, label }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `part-chip${state.fx[key] ? ' active' : ''}`;
        btn.textContent = label;
        btn.addEventListener('click', () => {
          state.fx[key] = !state.fx[key];
          syncSynthAndFxAudio(false);
          renderPartsDock();
          updateResonanceUI();
          saveGame();
        });
        btns.appendChild(btn);
      });

      panel.appendChild(btns);
      dom.partsDock.appendChild(panel);
    }
  }

  function renderAllUI() {
    updateSoundButtonUI();
    updateResonanceUI();
    renderSineScaleBar();
    renderTimelineControls();
    renderBarsGrid();
    highlightActiveBar(state.transport.currentBar);
    renderPartsDock();
    updateHudReadout();
    resizeScopeCanvas();
  }

  /* =====================================================================
     7. Oscilloscope Visualizer & Master Transport Scheduler
     ===================================================================== */

  function resizeScopeCanvas() {
    const rect = dom.scopeFrame.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (dom.scopeCanvas.width !== w || dom.scopeCanvas.height !== h) {
      dom.scopeCanvas.width = w;
      dom.scopeCanvas.height = h;
    }
  }

  function buildScopeGradient(ctx2d, w, sec) {
    const grad = ctx2d.createLinearGradient(0, 0, w, 0);
    if (!state.isPlaying) {
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
      grad.addColorStop(1, 'rgba(52, 211, 153, 0.35)');
      return grad;
    }
    const s = state.stage;
    if (s === 0) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, '#7dd3fc');
    } else if (s <= 2) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.55, '#34d399');
      grad.addColorStop(1, '#fb7185');
    } else if (s <= 4) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.45, '#34d399');
      grad.addColorStop(0.8, '#fbbf24');
      grad.addColorStop(1, '#fb7185');
    } else if (s <= 5) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.35, '#2dd4bf');
      grad.addColorStop(0.7, '#818cf8');
      grad.addColorStop(1, '#c084fc');
    } else {
      const shift = (Math.sin(sec * 0.5) + 1) * 0.14;
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.25 + shift, '#34d399');
      grad.addColorStop(0.54 + shift * 0.5, '#c084fc');
      grad.addColorStop(0.8, '#fb7185');
      grad.addColorStop(1, '#fbbf24');
    }
    return grad;
  }

  function startMainLoops() {
    let timeData = null;

    for (let i = 0; i < 24; i++) {
      state.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.015,
        vy: -0.008 - Math.random() * 0.016,
        r: 1 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      });
    }

    function frame(ts) {
      const dt = Math.min(0.25, Math.max(0, (ts - state.lastFrameTs) / 1000));
      state.lastFrameTs = ts;
      const sec = ts * 0.001;

      // 1. Passive Resonance growth while playing
      if (state.isPlaying) {
        addResonance(BASE_RESONANCE_PER_SEC * dt, false);

        // Animate active bar's internal beat progress bar smoothly
        if (state.audioCtx) {
          const barSec = (60 / MASTER_BPM) * 4;
          const elapsed = Math.max(0, state.audioCtx.currentTime - state.transport.barStartTime);
          const ratio = Math.min(1, elapsed / barSec);
          const activeCard = dom.barsGrid.querySelector(`.bar-card[data-bar-index="${state.transport.currentBar}"] .bar-beat-fill`);
          if (activeCard) activeCard.style.width = `${(ratio * 100).toFixed(1)}%`;
        }

        if (ts - state.lastSaveTs > 2500) {
          state.lastSaveTs = ts;
          saveGame();
        }
      }

      state.kickPulse = Math.max(0, state.kickPulse - dt * 3.5);
      state.melodySpark = Math.max(0, state.melodySpark - dt * 2.5);

      // 2. Oscilloscope Drawing
      const canvas = dom.scopeCanvas;
      const ctx2d = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const s = state.stage;

      ctx2d.fillStyle = '#05080f';
      ctx2d.fillRect(0, 0, w, h);

      // Ambient stage aura glow
      if (state.isPlaying && (s >= 2 || state.kickPulse > 0.02)) {
        const alpha = Math.min(0.28, 0.04 + s * 0.018 + state.kickPulse * 0.1 + state.melodySpark * 0.06);
        const rad = ctx2d.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.55);
        rad.addColorStop(0, s >= 5 ? `rgba(192, 132, 252, ${alpha})` : `rgba(56, 189, 248, ${alpha})`);
        rad.addColorStop(1, 'rgba(5, 8, 15, 0)');
        ctx2d.fillStyle = rad;
        ctx2d.fillRect(0, 0, w, h);
      }

      // Subtle oscilloscope grid
      ctx2d.strokeStyle = 'rgba(148, 163, 184, 0.075)';
      ctx2d.lineWidth = 1;
      for (let gx = 1; gx < 12; gx++) {
        const x = (w / 12) * gx;
        ctx2d.beginPath();
        ctx2d.moveTo(x, 0);
        ctx2d.lineTo(x, h);
        ctx2d.stroke();
      }
      for (let gy = 1; gy < 6; gy++) {
        const y = (h / 6) * gy;
        ctx2d.beginPath();
        ctx2d.moveTo(0, y);
        ctx2d.lineTo(w, y);
        ctx2d.stroke();
      }

      // Center line
      ctx2d.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx2d.lineWidth = 1.4;
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();

      // Cosmic floating particles when Stage 6+ / Space Reverb active
      if (state.isPlaying && (s >= 6 || state.fx.reverb)) {
        state.particles.forEach((p) => {
          p.x = (p.x + p.vx * dt + 1) % 1;
          p.y = (p.y + p.vy * dt + 1) % 1;
          const a = 0.2 + 0.45 * ((Math.sin(sec * 2.2 + p.phase) + 1) * 0.5);
          ctx2d.fillStyle = s >= 7 ? `rgba(251, 191, 36, ${a.toFixed(2)})` : `rgba(192, 132, 252, ${a.toFixed(2)})`;
          ctx2d.beginPath();
          ctx2d.arc(p.x * w, p.y * h, p.r * (w / 700), 0, Math.PI * 2);
          ctx2d.fill();
        });
      }

      const grad = buildScopeGradient(ctx2d, w, sec);

      if (state.isPlaying && state.audio?.master?.analyser) {
        const analyser = state.audio.master.analyser;
        if (!timeData || timeData.length !== analyser.fftSize) {
          timeData = new Uint8Array(analyser.fftSize);
        }
        analyser.getByteTimeDomainData(timeData);

        const drawLen = Math.floor(timeData.length * 0.5);
        let startIdx = 0;
        for (let i = 1; i < drawLen; i++) {
          if (timeData[i - 1] < 128 && timeData[i] >= 128) {
            startIdx = i;
            break;
          }
        }

        const slice = w / (drawLen - 1);
        const ampBoost = 1.75 + state.kickPulse * 0.25;

        // Ghost echo layer when Reverb / Delay / Stage 5+ is active
        if (s >= 5 && (state.fx.reverb || state.fx.delay)) {
          ctx2d.save();
          ctx2d.strokeStyle = 'rgba(192, 132, 252, 0.25)';
          ctx2d.lineWidth = Math.max(2, w * 0.0028);
          ctx2d.beginPath();
          for (let i = 0; i < drawLen; i++) {
            const raw = (timeData[startIdx + i] - 128) / 128;
            const boosted = Math.max(-0.94, Math.min(0.94, raw * (ampBoost + 0.35)));
            const y = h / 2 + boosted * (h * 0.44);
            if (i === 0) ctx2d.moveTo(0, y);
            else ctx2d.lineTo(i * slice, y);
          }
          ctx2d.stroke();
          ctx2d.restore();
        }

        // Main luminous waveform
        ctx2d.save();
        ctx2d.strokeStyle = grad;
        ctx2d.lineWidth = Math.max(2.6, w / 340);
        ctx2d.lineJoin = 'round';
        ctx2d.lineCap = 'round';
        ctx2d.shadowColor = s >= 5 ? 'rgba(192, 132, 252, 0.72)' : 'rgba(56, 189, 248, 0.72)';
        ctx2d.shadowBlur = 14 + s * 2;

        ctx2d.beginPath();
        for (let i = 0; i < drawLen; i++) {
          const raw = (timeData[startIdx + i] - 128) / 128;
          const boosted = Math.max(-0.94, Math.min(0.94, raw * ampBoost));
          const y = h / 2 + boosted * (h * 0.44);
          if (i === 0) ctx2d.moveTo(0, y);
          else ctx2d.lineTo(i * slice, y);
        }
        ctx2d.stroke();

        // Soft fill under waveform at Stage 1+
        if (s >= 1) {
          ctx2d.shadowBlur = 0;
          ctx2d.lineTo(w, h / 2);
          ctx2d.lineTo(0, h / 2);
          ctx2d.closePath();
          ctx2d.fillStyle = s >= 5 ? 'rgba(129, 140, 248, 0.08)' : 'rgba(56, 189, 248, 0.07)';
          ctx2d.fill();
        }
        ctx2d.restore();
      } else {
        // Serene idle sine line when Sound OFF
        ctx2d.save();
        ctx2d.strokeStyle = grad;
        ctx2d.lineWidth = Math.max(2, w * 0.0025);
        ctx2d.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const norm = x / w;
          const y = h / 2 + Math.sin(norm * Math.PI * 4 + sec * 1.8) * (h * 0.14);
          if (x === 0) ctx2d.moveTo(x, y);
          else ctx2d.lineTo(x, y);
        }
        ctx2d.stroke();
        ctx2d.restore();
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);

    // Sample-Accurate Master Transport Lookahead Scheduler (25ms tick, 100ms lookahead)
    setInterval(() => {
      const ctx = state.audioCtx;
      if (!ctx || !state.audio) return;

      const tr = state.transport;
      if (!state.isPlaying) {
        tr.nextStepTime = ctx.currentTime + 0.05;
        return;
      }

      if (tr.nextStepTime < ctx.currentTime - 0.25) {
        tr.nextStepTime = ctx.currentTime + 0.04;
      }

      const stepSec = 60 / MASTER_BPM / 2; // Eighth-note step (8 steps = 1 bar)
      while (tr.nextStepTime < ctx.currentTime + 0.1) {
        const stepTime = tr.nextStepTime;
        const totalSteps = state.barCount * 8;
        const loopStep = tr.stepInLoop % totalSteps;
        const barIndex = Math.floor(loopStep / 8);
        const stepInBar = loopStep % 8;
        const isFinalBar = barIndex === state.barCount - 1;

        // Exact loop boundary completion (every 32 or 64 steps)
        if (loopStep === 0 && tr.hasStartedLoop) {
          const completedSig = getGrooveSignature();
          const bonus = state.barCount === 8 ? LOOP_BONUS_4BAR * 2 : LOOP_BONUS_4BAR;
          const didMutate = state.stage >= 7 && state.generativeMode;
          if (didMutate) {
            mutateGenerativeBars(true);
          }
          const delayMs = Math.max(0, (stepTime - ctx.currentTime) * 1000);
          setTimeout(() => {
            if (!state.isPlaying) return;
            state.loopCount += 1;
            addResonance(bonus, true);
            state.heardGrooves.add(completedSig);
            if (didMutate) {
              renderBarsGrid();
              highlightActiveBar(0);
            }
            updateResonanceUI();
            updateHudReadout();
            saveGame();
          }, delayMs);
        }

        // Exact bar boundary (stepInBar === 0): switch chord pad & highlight bar card
        if (stepInBar === 0) {
          tr.hasStartedLoop = true;
          tr.barStartTime = stepTime;
          if (state.stage >= 1) {
            syncSynthAndFxAudio(false, barIndex, stepTime);
          }
          const delayMs = Math.max(0, (stepTime - ctx.currentTime) * 1000);
          setTimeout(() => {
            if (!state.isPlaying) return;
            tr.currentBar = barIndex;
            highlightActiveBar(barIndex);
            updateHudReadout();
          }, delayMs);
        }

        // Trigger Drums (with automatic turnaround fill on final bar), Bass, Melody
        triggerDrumStep(ctx, stepInBar, isFinalBar, stepTime);
        triggerBassStep(ctx, barIndex, stepInBar, stepSec, stepTime);
        triggerMelodyStep(ctx, barIndex, stepInBar, stepSec, stepTime);

        tr.currentStepInBar = stepInBar;
        tr.stepInLoop = (loopStep + 1) % totalSteps;
        tr.nextStepTime += stepSec;
      }
    }, 25);

    // Background tab fallback for Resonance accumulation
    setInterval(() => {
      if (!state.isPlaying || !document.hidden) return;
      const now = performance.now();
      const dt = Math.min(4, Math.max(0, (now - state.lastFrameTs) / 1000));
      state.lastFrameTs = now;
      addResonance(BASE_RESONANCE_PER_SEC * dt, false);
      saveGame();
    }, 1000);
  }

  /* =====================================================================
     8. Global Controls & Events
     ===================================================================== */

  function updateVolumeControlsUI() {
    dom.volumeSlider.value = String(state.volume);
    dom.muteBtn.classList.toggle('muted', state.muted);
    dom.muteBtn.setAttribute('aria-pressed', String(state.muted));
    dom.muteBtn.querySelector('.icon-vol-on').classList.toggle('hidden', state.muted);
    dom.muteBtn.querySelector('.icon-vol-off').classList.toggle('hidden', !state.muted);
  }

  dom.soundToggleBtn.addEventListener('click', () => toggleSoundPlayback());

  dom.volumeSlider.addEventListener('input', () => {
    state.volume = parseFloat(dom.volumeSlider.value);
    if (state.volume > 0 && state.muted) state.muted = false;
    updateVolumeControlsUI();
    if (state.audio?.master) {
      rampParam(state.audio.master.volGain.gain, state.muted ? 0 : state.volume, 0.03);
    }
    saveGame();
  });

  dom.muteBtn.addEventListener('click', () => {
    state.muted = !state.muted;
    updateVolumeControlsUI();
    if (state.audio?.master) {
      rampParam(state.audio.master.volGain.gain, state.muted ? 0 : state.volume, 0.03);
    }
    saveGame();
  });

  // 4 BARS / 8 BARS Toggle
  dom.bars4Btn.addEventListener('click', () => {
    if (state.barCount === 4) return;
    state.barCount = 4;
    state.transport.currentBar = state.transport.currentBar % 4;
    state.transport.stepInLoop = state.transport.stepInLoop % 32;
    if (state.activePreset) applyPreset(state.activePreset, true);
    else {
      renderTimelineControls();
      renderBarsGrid();
      highlightActiveBar(state.transport.currentBar);
      updateResonanceUI();
      saveGame();
    }
  });

  dom.bars8Btn.addEventListener('click', () => {
    if (state.stage < 4 || state.barCount === 8) return;
    state.barCount = 8;
    if (state.activePreset) applyPreset(state.activePreset, true);
    else {
      renderTimelineControls();
      renderBarsGrid();
      highlightActiveBar(state.transport.currentBar);
      updateResonanceUI();
      saveGame();
    }
  });

  // Chord picker modal close
  dom.chordModalClose.addEventListener('click', () => dom.chordModal.classList.add('hidden'));
  dom.chordModal.addEventListener('click', (e) => {
    if (e.target === dom.chordModal) dom.chordModal.classList.add('hidden');
  });

  // Reset Save modal
  dom.resetBtn.addEventListener('click', () => dom.resetModal.classList.remove('hidden'));
  dom.resetCancelBtn.addEventListener('click', () => dom.resetModal.classList.add('hidden'));
  dom.resetModal.addEventListener('click', (e) => {
    if (e.target === dom.resetModal) dom.resetModal.classList.add('hidden');
  });

  dom.resetConfirmBtn.addEventListener('click', () => {
    dom.resetModal.classList.add('hidden');
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (_) {}

    state.stage = 0;
    state.resonance = 0;
    state.loopCount = 1;
    state.heardGrooves = new Set();
    state.sineNote = 'C3';
    state.barCount = 4;
    state.bars = ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'];
    state.activePreset = 'royalRoad';
    state.generativeMode = false;
    state.octaveShift = 0;
    state.drums = 'off';
    state.bass = 'off';
    state.melody = 'off';
    state.fx = { filter: false, reverb: false, delay: false };
    state.transport.stepInLoop = 0;
    state.transport.hasStartedLoop = false;
    state.transport.currentBar = 0;

    if (state.audioCtx && state.audio) {
      const now = state.audioCtx.currentTime;
      const fade = state.audio.master.fadeGain.gain;
      fade.cancelScheduledValues(now);
      fade.setValueAtTime(fade.value, now);
      fade.linearRampToValueAtTime(0, now + 0.2);
      syncSynthAndFxAudio(true);
    }

    state.isPlaying = false;
    dom.unlockBanner.classList.add('hidden');
    renderAllUI();
  });

  window.addEventListener('beforeunload', () => saveGame());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveGame();
  });

  const resizeObserver = new ResizeObserver(() => resizeScopeCanvas());
  resizeObserver.observe(dom.scopeFrame);
  window.addEventListener('resize', () => resizeScopeCanvas());

  // PWA Service Worker registration
  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  /* =====================================================================
     9. Boot
     ===================================================================== */

  loadGame();
  updateVolumeControlsUI();
  renderAllUI();
  startMainLoops();
})();
