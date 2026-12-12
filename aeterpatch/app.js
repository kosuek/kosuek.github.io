/**
 * AETHER PATCH — Ambient Idle
 * ---------------------------------------------------------------------
 * Modular ambient synthesizer incremental game built on Pure Web Audio API.
 * Evolves from a single C3 sine wave into a full generative ambient-dub patch.
 */

(() => {
  'use strict';

  /* =====================================================================
     1. Constants, Music Theory, Evolution Tree
     ===================================================================== */

  const SAVE_KEY = 'aether_patch_idle_v1';
  const BASE_PRODUCTION = 1.0;
  const MASTER_BPM = 78;
  const BARS_PER_CHORD = 2; // 2 bars @ 78 BPM ≈ 6.15s per chord

  // Ambient tension chord library (MIDI notes, 5 voices each)
  const CHORD_LIBRARY = {
    'Cmaj9':     [48, 55, 59, 62, 64], // C3, G3, B3, D4, E4
    'Dm9':       [50, 57, 60, 64, 65], // D3, A3, C4, E4, F4
    'Em7':       [52, 55, 59, 62, 67], // E3, G3, B3, D4, G4
    'Em9':       [52, 55, 59, 62, 66], // E3, G3, B3, D4, F#4
    'Fmaj7#11':  [53, 57, 60, 64, 71], // F3, A3, C4, E4, B4
    'Gsus4':     [43, 50, 55, 60, 62], // G2, D3, G3, C4, D4
    'Gadd9':     [43, 50, 57, 59, 62], // G2, D3, A3, B3, D4
    'Am9':       [45, 52, 55, 59, 60], // A2, E3, G3, B3, C4
  };

  const ETHEREAL_DRIFT_CHORDS = ['Cmaj9', 'Gsus4', 'Am9', 'Fmaj7#11'];

  // Generative Drift harmonious transition graph
  const GENERATIVE_TRANSITIONS = {
    'Cmaj9':    ['Am9', 'Fmaj7#11', 'Em9', 'Gsus4'],
    'Am9':      ['Fmaj7#11', 'Dm9', 'Em7', 'Cmaj9'],
    'Fmaj7#11': ['Em9', 'Gadd9', 'Dm9', 'Cmaj9'],
    'Dm9':      ['Gsus4', 'Gadd9', 'Cmaj9', 'Am9'],
    'Em9':      ['Am9', 'Fmaj7#11', 'Cmaj9', 'Dm9'],
    'Em7':      ['Am9', 'Fmaj7#11', 'Dm9', 'Cmaj9'],
    'Gsus4':    ['Cmaj9', 'Am9', 'Fmaj7#11', 'Gadd9'],
    'Gadd9':    ['Cmaj9', 'Am9', 'Em9', 'Fmaj7#11'],
  };

  // Ambient chill 8-step rhythm pattern
  const CHILL_PATTERN = {
    kick: [1, 0, 0, 0, 0, 0, 1, 0],
    perc: [0, 0, 0, 0, 1, 0, 0, 0],
    hat:  [0, 0, 1, 0, 0, 0, 1, 1],
  };

  // Step 1-9 Evolution Tree
  const UPGRADES = [
    {
      step: 1,
      id: 'voices',
      name: 'Harmonic Voices',
      unlockCost: 5,
      baseGain: 3.0,
      accent: '#38bdf8',
      moduleTarget: 'synth',
    },
    {
      step: 2,
      id: 'triangle',
      name: 'Warm Triangle',
      unlockCost: 25,
      baseGain: 6.0,
      accent: '#fbbf24',
      moduleTarget: 'synth',
    },
    {
      step: 3,
      id: 'progression',
      name: 'Chord Progression',
      unlockCost: 60,
      baseGain: 15.0,
      accent: '#34d399',
      moduleTarget: 'synth',
    },
    {
      step: 4,
      id: 'filter',
      name: 'Lowpass Filter',
      unlockCost: 150,
      baseGain: 35.0,
      accent: '#60a5fa',
      moduleTarget: 'filter',
    },
    {
      step: 5,
      id: 'reverb',
      name: 'Space Reverb',
      unlockCost: 400,
      baseGain: 80.0,
      accent: '#818cf8',
      moduleTarget: 'reverb',
    },
    {
      step: 6,
      id: 'lfo',
      name: 'LFO Modulator',
      unlockCost: 1000,
      baseGain: 200.0,
      accent: '#c084fc',
      moduleTarget: 'lfo',
    },
    {
      step: 7,
      id: 'delay',
      name: 'PingPong Delay',
      unlockCost: 2500,
      baseGain: 500.0,
      accent: '#2dd4bf',
      moduleTarget: 'delay',
    },
    {
      step: 8,
      id: 'rhythm',
      name: 'Rhythm Pulse',
      unlockCost: 6000,
      baseGain: 1200.0,
      accent: '#fb7185',
      moduleTarget: 'rhythm',
    },
    {
      step: 9,
      id: 'generative',
      name: 'Generative Drift',
      unlockCost: 15000,
      baseGain: 0,
      isMultiplier: true,
      accent: '#f59e0b',
      moduleTarget: 'synth',
    },
  ];

  // Intuitive SVG Icons for Evolution Dock (Steps 1-9 + Locked silhouette)
  const LOCK_ICON_SVG = `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

  const UPGRADE_ICONS = {
    // 1. Harmonic Voices (chord notes cluster)
    voices: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M9 10l12-2"/></svg>`,
    // 2. Warm Triangle (triangle wave)
    triangle: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 12 7 4 17 20 22 12"/></svg>`,
    // 3. Chord Progression (4-step harmonic sequence)
    progression: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="13" width="4" height="7" rx="1"/><rect x="10" y="9" width="4" height="11" rx="1"/><rect x="17" y="5" width="4" height="15" rx="1"/><path d="M4 8c3-3 7-4 11-3"/></svg>`,
    // 4. Lowpass Filter (cutoff slope + resonant peak)
    filter: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10h8c2 0 3-4 4.5-4s2.5 5 3.5 9l4 4"/><circle cx="14.5" cy="6" r="2" fill="currentColor"/></svg>`,
    // 5. Space Reverb (expanding cosmic space rings)
    reverb: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="6" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="9.5" opacity="0.65"/></svg>`,
    // 6. LFO Modulator (oscillating sine modulation)
    lfo: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 12c2.5-7 5.5-7 8 0s5.5 7 8 0c1-2.5 2-4 4-4"/><circle cx="19" cy="8" r="2" fill="currentColor"/></svg>`,
    // 7. PingPong Delay (stereo L <-> R bounce)
    delay: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="14" r="2.5" fill="currentColor"/><circle cx="19" cy="14" r="2.5" opacity="0.7" fill="currentColor"/><path d="M6.5 10.5C9.5 6 14.5 6 17.5 10.5"/><polyline points="15 10.5 18 10.8 17.6 7.8"/><path d="M17.5 17.5C14.5 20.5 9.5 20.5 6.5 17.5" opacity="0.65"/></svg>`,
    // 8. Rhythm Pulse (drum / beat pulse pads)
    rhythm: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="18" x2="4" y2="11"/><line x1="9.3" y1="18" x2="9.3" y2="6"/><line x1="14.7" y1="18" x2="14.7" y2="12"/><line x1="20" y1="18" x2="20" y2="8"/><circle cx="9.3" cy="6" r="1.4" fill="currentColor"/><circle cx="20" cy="8" r="1.4" fill="currentColor"/></svg>`,
    // 9. Generative Drift (infinite cosmic loop)
    generative: `<svg class="card-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z"/></svg>`,
  };

  // Pointing finger / tap coach SVG icon
  const TAP_HAND_SVG = `<svg class="coach-hand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 9.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 11a1.5 1.5 0 0 1 3 0v3.2A6.8 6.8 0 0 1 13.2 21h-1.4a6 6 0 0 1-4.8-2.4l-2.6-3.5a1.5 1.5 0 0 1 2.3-1.9L11 16V3.5z"/></svg>`;

  /* =====================================================================
     Utilities
     ===================================================================== */

  const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const normToCutoff = (norm) => 60 * Math.pow(200, Math.max(0, Math.min(1, norm)));
  const normToRhythmTone = (norm) => 500 * Math.pow(32, Math.max(0, Math.min(1, norm)));
  const formatFreq = (hz) => (hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`);

  function formatCompact(n) {
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e5) return `${(n / 1e3).toFixed(1)}K`;
    return Math.floor(n).toLocaleString('en-US');
  }

  function formatCost(n) {
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e5) return `${(n / 1e3).toFixed(1)}K`;
    return Math.round(n).toLocaleString('en-US');
  }

  function formatRate(n) {
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e5) return `${(n / 1e3).toFixed(1)}K`;
    if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return n.toFixed(1);
  }

  function createEmptyLevels() {
    const obj = {};
    UPGRADES.forEach((u) => { obj[u.id] = 0; });
    return obj;
  }

  /* =====================================================================
     2. Application State
     ===================================================================== */

  const state = {
    aether: 0,
    levels: createEmptyLevels(),
    volume: 0.78,
    muted: false,
    isPlaying: false,
    audioCtx: null,
    audio: null,

    // Musical chord & transport state
    currentChord: 'Cmaj9',
    currentOctave: 0,
    chordStepIndex: 0,
    transport: {
      bpm: MASTER_BPM,
      totalStep: 0,
      stepsSinceChord: 0,
      nextStepTime: 0,
      chordStartTime: 0,
    },

    // Visual animation state
    tapCount: 0,
    tapBurst: 0,
    kickPulse: 0,
    ripples: [],
    orbs: [],
    particles: [],
    lastFrameTs: performance.now(),
    lastSaveTs: performance.now(),
    reverbIrTimer: null,
    cableRafUntil: 0,

    // Rendered DOM references
    nodes: {}, // synth, master, filter, reverb, lfo, delay, rhythm
    ui: {
      scopeCanvas: null,
      scopeWrap: null,
      scopePopups: null,
      tapCoach: null,
      startOverlay: null,
      startSub: null,
      scopeHint: null,
      masterStagePill: null,
      shopCards: new Map(),
      dockDots: [],
    },
  };

  // Core DOM refs
  const dom = {
    audioStatusLed: document.getElementById('audioStatusLed'),
    aetherReadout: document.getElementById('aetherReadout'),
    aetherGem: document.getElementById('aetherGem'),
    aetherValue: document.getElementById('aetherValue'),
    aetherRate: document.getElementById('aetherRate'),
    tapPowerBadge: document.getElementById('tapPowerBadge'),
    globalMultBadge: document.getElementById('globalMultBadge'),
    muteBtn: document.getElementById('muteBtn'),
    volumeSlider: document.getElementById('volumeSlider'),
    resetBtn: document.getElementById('resetBtn'),
    mainStage: document.getElementById('mainStage'),
    patchStage: document.getElementById('patchStage'),
    cablesGroup: document.getElementById('cablesGroup'),
    stageGrid: document.getElementById('stageGrid'),
    rackSources: document.getElementById('rackSources'),
    rackEffects: document.getElementById('rackEffects'),
    rackMaster: document.getElementById('rackMaster'),
    dockProgress: document.getElementById('dockProgress'),
    dockDots: document.getElementById('dockDots'),
    shopTrack: document.getElementById('shopTrack'),
    orbLayer: document.getElementById('orbLayer'),
    resetModal: document.getElementById('resetModal'),
    resetCancelBtn: document.getElementById('resetCancelBtn'),
    resetConfirmBtn: document.getElementById('resetConfirmBtn'),
  };

  /* =====================================================================
     3. Economy Calculations & Save / Load
     ===================================================================== */

  function getUnlockedStepCount() {
    let count = 0;
    for (const u of UPGRADES) {
      if (state.levels[u.id] > 0) count++;
    }
    return count;
  }

  function isStepUnlocked(id) {
    return (state.levels[id] || 0) > 0;
  }

  function isStepAvailableToUnlock(upgrade) {
    if (upgrade.step === 1) return true;
    const prev = UPGRADES[upgrade.step - 2];
    return prev ? state.levels[prev.id] > 0 : true;
  }

  function getGlobalMultiplier() {
    const lv = state.levels.generative || 0;
    if (lv <= 0) return 1;
    return 2 + (lv - 1) * 0.5;
  }

  function getUpgradeContribution(u, lv = state.levels[u.id]) {
    if (u.isMultiplier || lv <= 0) return 0;
    return u.baseGain * (1 + (lv - 1) * 0.5);
  }

  function getUpgradeNextIncrement(u) {
    const lv = state.levels[u.id] || 0;
    if (u.isMultiplier) {
      return lv === 0 ? '×2 ALL' : `×${(2 + lv * 0.5).toFixed(1)} ALL`;
    }
    const delta = lv === 0 ? u.baseGain : u.baseGain * 0.5;
    return `+${formatRate(delta)}/s`;
  }

  function getUpgradeCost(u) {
    const lv = state.levels[u.id] || 0;
    if (lv === 0) return u.unlockCost;
    if (u.isMultiplier) return Math.round(u.unlockCost * Math.pow(2.2, lv));
    return Math.round(u.unlockCost * Math.pow(1.6, lv));
  }

  function getProductionPerSec() {
    let base = BASE_PRODUCTION;
    for (const u of UPGRADES) {
      if (!u.isMultiplier) {
        base += getUpgradeContribution(u);
      }
    }
    return base * getGlobalMultiplier();
  }

  function getTapBonus() {
    const rate = getProductionPerSec();
    if (rate <= 1.01) return 1;
    return Math.max(1, Math.ceil(1 + (rate - 1) * 0.14));
  }

  function saveGame() {
    try {
      const payload = {
        aether: state.aether,
        levels: state.levels,
        volume: state.volume,
        muted: state.muted,
        tapCount: state.tapCount,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota / privacy mode errors
    }
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.aether === 'number' && Number.isFinite(parsed.aether) && parsed.aether >= 0) {
        state.aether = parsed.aether;
      }
      if (parsed.levels && typeof parsed.levels === 'object') {
        UPGRADES.forEach((u) => {
          const val = parseInt(parsed.levels[u.id], 10);
          if (Number.isFinite(val) && val >= 0) {
            state.levels[u.id] = val;
          }
        });
      }
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        state.volume = Math.max(0, Math.min(1, parsed.volume));
      }
      if (typeof parsed.muted === 'boolean') {
        state.muted = parsed.muted;
      }
      if (typeof parsed.tapCount === 'number' && Number.isFinite(parsed.tapCount) && parsed.tapCount >= 0) {
        state.tapCount = Math.floor(parsed.tapCount);
      }
    } catch (_) {
      // Corrupt save ignored cleanly
    }
  }

  /* =====================================================================
     4. Web Audio DSP Engine (Reused & Evolved from AETHER PATCH)
     ===================================================================== */

  function rampParam(param, value, timeConstant = 0.03, atTime = null) {
    if (!state.audioCtx || !param) return;
    const t = atTime !== null ? atTime : state.audioCtx.currentTime;
    param.setTargetAtTime(value, t, timeConstant);
  }

  /**
   * Algorithmic stereo reverb impulse response
   */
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

  /**
   * Cached short white-noise buffer for brush hi-hat
   */
  let sharedNoiseBuffer = null;
  function getNoiseBuffer(ctx) {
    if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
      return sharedNoiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    sharedNoiseBuffer = buf;
    return buf;
  }

  /**
   * Click-free bypass wrapper for seamless live module activation
   */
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

  /**
   * Synthesize 1 step of gentle chill ambient-dub percussion
   */
  function triggerRhythmStep(ctx, rhythmAudio, stepIdx, time) {
    if (!rhythmAudio || !rhythmAudio.bus) return;

    // 1. Soft Punch Kick
    if (CHILL_PATTERN.kick[stepIdx]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, time);
      osc.frequency.exponentialRampToValueAtTime(52, time + 0.095);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.88, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.30);

      osc.connect(gain);
      gain.connect(rhythmAudio.bus);
      osc.start(time);
      osc.stop(time + 0.32);

      const punch = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(210, time);
      punch.frequency.exponentialRampToValueAtTime(92, time + 0.035);
      punchGain.gain.setValueAtTime(0.0001, time);
      punchGain.gain.linearRampToValueAtTime(0.24, time + 0.002);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      punch.connect(punchGain);
      punchGain.connect(rhythmAudio.bus);
      punch.start(time);
      punch.stop(time + 0.055);
    }

    // 2. Soft Wood Rim / Perc
    if (CHILL_PATTERN.perc[stepIdx]) {
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(860, time);
      osc.frequency.exponentialRampToValueAtTime(480, time + 0.05);

      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 1.4;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.58, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

      osc.connect(bp);
      bp.connect(gain);
      gain.connect(rhythmAudio.bus);
      osc.start(time);
      osc.stop(time + 0.11);
    }

    // 3. Air Brush Hi-Hat
    if (CHILL_PATTERN.hat[stepIdx]) {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4200;

      const gain = ctx.createGain();
      const accent = stepIdx % 2 === 0 ? 0.34 : 0.22;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(accent, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.068);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(rhythmAudio.bus);
      src.start(time);
      src.stop(time + 0.08);
    }

    // Sync step LED & subtle kick visual pulse to exact audio playback time
    const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
    setTimeout(() => {
      if (!state.isPlaying || !isStepUnlocked('rhythm')) return;
      const rhythmNode = state.nodes.rhythm;
      if (rhythmNode?.stepEls) {
        rhythmNode.stepEls.forEach((dot, i) => dot.classList.toggle('current', i === stepIdx));
      }
      if (CHILL_PATTERN.kick[stepIdx]) {
        state.kickPulse = 1.0;
      }
    }, delayMs);
  }

  /**
   * Build the complete click-free Web Audio graph on first user gesture
   */
  function initAudioEngine() {
    if (state.audioCtx) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    state.audioCtx = ctx;

    // --- 1. Core Synth (5 voices × 2 detuned oscillators) ---
    const synthOut = ctx.createGain();
    synthOut.gain.value = 1.0;

    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 8500;
    warmFilter.Q.value = 0.6;
    warmFilter.connect(synthOut);

    const voices = [];
    const notes = CHORD_LIBRARY[state.currentChord] || CHORD_LIBRARY['Cmaj9'];
    const waveType = isStepUnlocked('triangle') ? 'triangle' : 'sine';

    notes.forEach((midi) => {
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
      oscA.type = waveType;
      oscB.type = waveType;
      const freq = midiToFreq(midi + state.currentOctave * 12);
      oscA.frequency.value = freq;
      oscB.frequency.value = freq;
      oscA.detune.value = 0;
      oscB.detune.value = 0;

      oscA.connect(gainA);
      oscB.connect(gainB);
      oscA.start();
      oscB.start();

      voices.push({ oscA, oscB, gainA, gainB, panner });
    });

    // --- 2. Lowpass Filter (Step 4) ---
    const filterWrap = createBypassWrapper(ctx);
    const filterBiquad = ctx.createBiquadFilter();
    filterBiquad.type = 'lowpass';
    filterBiquad.frequency.value = normToCutoff(0.56);
    filterBiquad.Q.value = 2.0;

    const filterCutoffCv = ctx.createGain();
    filterCutoffCv.gain.value = 2200; // ±~2 octaves safe detune modulation
    filterCutoffCv.connect(filterBiquad.detune);

    filterWrap.input.connect(filterBiquad);
    filterBiquad.connect(filterWrap.activeGain);

    // --- 3. LFO Modulator (Step 6) ---
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 0.12;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0;
    lfoOsc.connect(lfoDepth);
    lfoDepth.connect(filterCutoffCv);
    lfoOsc.start();

    // --- 4. Space Reverb (Step 5) ---
    const reverbWrap = createBypassWrapper(ctx);
    const reverbDry = ctx.createGain();
    const reverbWet = ctx.createGain();
    const convolver = ctx.createConvolver();
    reverbDry.gain.value = 0.72;
    reverbWet.gain.value = 0.58;

    reverbWrap.input.connect(reverbDry);
    reverbDry.connect(reverbWrap.activeGain);
    reverbWrap.input.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(reverbWrap.activeGain);

    // --- 5. PingPong Delay (Step 7) ---
    const delayWrap = createBypassWrapper(ctx);
    const delayDry = ctx.createGain();
    const delayWet = ctx.createGain();
    const delayTimeSec = 60 / MASTER_BPM / 2; // 78 BPM eighth-note (~0.385s)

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
    const initFb = Math.sqrt(0.5);
    fbLtoR.gain.value = initFb;
    fbRtoL.gain.value = initFb;

    const delayDamp = ctx.createBiquadFilter();
    delayDamp.type = 'lowpass';
    delayDamp.frequency.value = 3400;

    // Dedicated dub send for Rhythm echoes without doubling dry kick
    const dubSend = ctx.createGain();
    dubSend.gain.value = 0.42;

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
    delayDry.gain.value = 0.74;
    delayWet.gain.value = 0.42;

    // --- 6. Rhythm Pulse (Step 8) ---
    const rhythmBus = ctx.createGain();
    const rhythmTone = ctx.createBiquadFilter();
    rhythmTone.type = 'lowpass';
    rhythmTone.frequency.value = normToRhythmTone(0.74);
    rhythmTone.Q.value = 0.7;

    const rhythmLevel = ctx.createGain();
    rhythmLevel.gain.value = 1.05;

    const rhythmOut = ctx.createGain();
    rhythmOut.gain.value = 0;

    rhythmBus.connect(rhythmTone);
    rhythmTone.connect(rhythmLevel);
    rhythmLevel.connect(rhythmOut);

    // --- 7. Master Out (DynamicsCompressor + Fade + Volume + Analyser) ---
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

    // Signal Chain Connections:
    // Core -> Filter -> Reverb -> Delay -> Master
    // Rhythm -> Master (dry) & Rhythm -> Delay.dubSend (stereo dub echoes)
    synthOut.connect(filterWrap.input);
    filterWrap.output.connect(reverbWrap.input);
    reverbWrap.output.connect(delayWrap.input);
    delayWrap.output.connect(masterInput);

    rhythmOut.connect(masterInput);
    rhythmOut.connect(dubSend);

    masterInput.connect(compressor);
    compressor.connect(fadeGain);
    fadeGain.connect(volGain);
    volGain.connect(analyser);
    analyser.connect(ctx.destination);

    state.audio = {
      synth: { out: synthOut, warmFilter, voices, currentWave: waveType },
      filter: { wrap: filterWrap, biquad: filterBiquad },
      lfo: { osc: lfoOsc, depth: lfoDepth },
      reverb: { wrap: reverbWrap, dry: reverbDry, wet: reverbWet, convolver, irBuiltDecay: 0 },
      delay: {
        wrap: delayWrap,
        dry: delayDry,
        wet: delayWet,
        delayL,
        delayR,
        fbLtoR,
        fbRtoL,
        dubSend,
        timeSec: delayTimeSec,
      },
      rhythm: { bus: rhythmBus, tone: rhythmTone, level: rhythmLevel, out: rhythmOut },
      master: { input: masterInput, fadeGain, volGain, analyser },
    };

    // Sync DSP parameters immediately to current saved evolution state
    syncAudioToEvolution(true);
  }

  /**
   * Compute live DSP target values from current upgrade levels
   */
  function getDspMetrics() {
    const vLv = state.levels.voices || 0;
    const tLv = state.levels.triangle || 0;
    const pLv = state.levels.progression || 0;
    const fLv = state.levels.filter || 0;
    const rLv = state.levels.reverb || 0;
    const lLv = state.levels.lfo || 0;
    const dLv = state.levels.delay || 0;
    const rhLv = state.levels.rhythm || 0;

    return {
      detune: vLv > 0 ? Math.min(26, 10 + (vLv - 1) * 2.2) : 0,
      warmCutoff: tLv > 0 ? Math.min(12500, 6200 + (tLv - 1) * 700) : 7800,
      glideSec: Math.min(1.6, 0.8 + Math.max(0, pLv - 1) * 0.08),
      filterCutoffNorm: fLv > 0 ? Math.min(0.72, 0.54 + (fLv - 1) * 0.015) : 0.54,
      filterQ: fLv > 0 ? Math.min(6.0, 2.0 + (fLv - 1) * 0.42) : 2.0,
      reverbDecay: rLv > 0 ? Math.min(7.2, 4.6 + (rLv - 1) * 0.32) : 4.6,
      reverbMix: rLv > 0 ? Math.min(0.74, 0.50 + (rLv - 1) * 0.03) : 0.50,
      lfoRate: lLv > 0 ? Math.min(0.30, 0.11 + (lLv - 1) * 0.014) : 0.11,
      lfoDepth: lLv > 0 ? Math.min(0.84, 0.44 + (lLv - 1) * 0.048) : 0,
      delayFeedback: dLv > 0 ? Math.min(0.78, 0.50 + (dLv - 1) * 0.036) : 0.50,
      delayMix: dLv > 0 ? Math.min(0.66, 0.40 + (dLv - 1) * 0.03) : 0.40,
      rhythmToneNorm: rhLv > 0 ? Math.min(0.96, 0.74 + (rhLv - 1) * 0.028) : 0.74,
      rhythmLevel: rhLv > 0 ? Math.min(0.96, 0.76 + (rhLv - 1) * 0.024) : 0.76,
    };
  }

  /**
   * Synchronize all Web Audio DSP nodes smoothly to current upgrade levels
   */
  function syncAudioToEvolution(immediate = false) {
    if (!state.audioCtx || !state.audio) return;
    const ctx = state.audioCtx;
    const a = state.audio;
    const m = getDspMetrics();
    const tc = immediate ? 0.01 : 0.12;

    const setOrRamp = (param, val, tConst) => {
      if (immediate) {
        param.setValueAtTime(val, ctx.currentTime);
      } else {
        rampParam(param, val, tConst);
      }
    };

    // 1. Synth Voices (Step 0 single C3 sine -> Step 1 5-voice detuned chord)
    const hasVoices = isStepUnlocked('voices');
    const pans = [-0.55, -0.25, 0, 0.25, 0.55];
    const notes = CHORD_LIBRARY[state.currentChord] || CHORD_LIBRARY['Cmaj9'];

    a.synth.voices.forEach((v, idx) => {
      const targetFreq = hasVoices
        ? midiToFreq(notes[idx] + state.currentOctave * 12)
        : midiToFreq(48); // Pure C3 (130.81 Hz)

      setOrRamp(v.oscA.frequency, targetFreq, 0.16);
      setOrRamp(v.oscB.frequency, targetFreq, 0.16);

      if (hasVoices) {
        setOrRamp(v.gainA.gain, 0.048, tc);
        setOrRamp(v.gainB.gain, 0.048, tc);
        setOrRamp(v.panner.pan, pans[idx], tc);
        setOrRamp(v.oscA.detune, -m.detune - idx * 0.7, tc);
        setOrRamp(v.oscB.detune, m.detune + idx * 0.7, tc);
      } else {
        setOrRamp(v.gainA.gain, idx === 0 ? 0.16 : 0, tc);
        setOrRamp(v.gainB.gain, 0, tc);
        setOrRamp(v.panner.pan, 0, tc);
        setOrRamp(v.oscA.detune, 0, tc);
        setOrRamp(v.oscB.detune, 0, tc);
      }
    });

    // 2. Waveform (Step 2 Warm Triangle)
    const targetWave = isStepUnlocked('triangle') ? 'triangle' : 'sine';
    if (a.synth.currentWave !== targetWave) {
      a.synth.currentWave = targetWave;
      const now = ctx.currentTime;
      if (!immediate && state.isPlaying) {
        // Brief micro-dip eliminates any phase-jump click on waveform switch
        a.synth.out.gain.cancelScheduledValues(now);
        a.synth.out.gain.setValueAtTime(a.synth.out.gain.value, now);
        a.synth.out.gain.linearRampToValueAtTime(0.45, now + 0.025);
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
    setOrRamp(a.synth.warmFilter.frequency, m.warmCutoff, 0.08);

    // 3. Lowpass Filter (Step 4)
    const hasFilter = isStepUnlocked('filter');
    setOrRamp(a.filter.biquad.frequency, normToCutoff(m.filterCutoffNorm), 0.08);
    setOrRamp(a.filter.biquad.Q, m.filterQ, 0.08);
    setOrRamp(a.filter.wrap.activeGain.gain, hasFilter ? 1 : 0, 0.10);
    setOrRamp(a.filter.wrap.bypassGain.gain, hasFilter ? 0 : 1, 0.10);

    // 4. Space Reverb (Step 5)
    const hasReverb = isStepUnlocked('reverb');
    if (hasReverb && Math.abs(a.reverb.irBuiltDecay - m.reverbDecay) > 0.2) {
      const buildIr = () => {
        if (!state.audioCtx || !state.audio) return;
        state.audio.reverb.convolver.buffer = createReverbImpulse(state.audioCtx, m.reverbDecay);
        state.audio.reverb.irBuiltDecay = m.reverbDecay;
      };
      if (immediate || a.reverb.irBuiltDecay === 0) {
        buildIr();
      } else {
        clearTimeout(state.reverbIrTimer);
        state.reverbIrTimer = setTimeout(buildIr, 160);
      }
    }
    setOrRamp(a.reverb.dry.gain, 1 - m.reverbMix * 0.55, 0.08);
    setOrRamp(a.reverb.wet.gain, m.reverbMix * 1.15, 0.08);
    setOrRamp(a.reverb.wrap.activeGain.gain, hasReverb ? 1 : 0, 0.16);
    setOrRamp(a.reverb.wrap.bypassGain.gain, hasReverb ? 0 : 1, 0.16);

    // 5. LFO Modulator (Step 6)
    const hasLfo = isStepUnlocked('lfo');
    setOrRamp(a.lfo.osc.frequency, m.lfoRate, 0.08);
    setOrRamp(a.lfo.depth.gain, hasLfo ? m.lfoDepth : 0, 0.14);

    // 6. PingPong Delay (Step 7)
    const hasDelay = isStepUnlocked('delay');
    const fbStage = Math.sqrt(Math.min(0.84, Math.max(0, m.delayFeedback)));
    setOrRamp(a.delay.fbLtoR.gain, fbStage, 0.08);
    setOrRamp(a.delay.fbRtoL.gain, fbStage, 0.08);
    setOrRamp(a.delay.dry.gain, 1 - m.delayMix * 0.62, 0.08);
    setOrRamp(a.delay.wet.gain, m.delayMix, 0.08);
    setOrRamp(a.delay.wrap.activeGain.gain, hasDelay ? 1 : 0, 0.12);
    setOrRamp(a.delay.wrap.bypassGain.gain, hasDelay ? 0 : 1, 0.12);

    // 7. Rhythm Pulse (Step 8)
    const hasRhythm = isStepUnlocked('rhythm');
    setOrRamp(a.rhythm.tone.frequency, normToRhythmTone(m.rhythmToneNorm), 0.06);
    setOrRamp(a.rhythm.level.gain, m.rhythmLevel * 1.35, 0.06);
    setOrRamp(a.rhythm.out.gain, hasRhythm ? 1 : 0, 0.08);

    // 8. Master Volume
    setOrRamp(a.master.volGain.gain, state.muted ? 0 : state.volume, 0.03);
  }

  /**
   * Subtle musical chime when tapping the oscilloscope (runs through active FX chain!)
   */
  function playTapChime() {
    if (!state.audioCtx || !state.audio || !state.isPlaying || state.muted) return;
    const ctx = state.audioCtx;
    const now = ctx.currentTime;

    const notes = isStepUnlocked('voices')
      ? (CHORD_LIBRARY[state.currentChord] || CHORD_LIBRARY['Cmaj9'])
      : [48];
    const pickedMidi = notes[Math.floor(Math.random() * notes.length)] + (isStepUnlocked('voices') ? 12 : 12);
    const freq = midiToFreq(pickedMidi);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isStepUnlocked('triangle') ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(gain);
    gain.connect(state.audio.filter.wrap.input);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  /**
   * Start Web Audio playback with smooth fade-in
   */
  async function startAudioSession() {
    if (state.isPlaying) return;
    state.isPlaying = true;

    initAudioEngine();
    if (state.audioCtx.state === 'suspended') {
      await state.audioCtx.resume();
    }

    const now = state.audioCtx.currentTime;
    const startAt = now + 0.05;
    state.transport.totalStep = 0;
    state.transport.stepsSinceChord = 0;
    state.transport.nextStepTime = startAt;
    state.transport.chordStartTime = startAt;

    const fade = state.audio.master.fadeGain.gain;
    fade.cancelScheduledValues(now);
    fade.setValueAtTime(fade.value, now);
    fade.linearRampToValueAtTime(1.0, now + 0.85);

    dom.audioStatusLed.classList.add('active');
    if (state.ui.startOverlay) {
      state.ui.startOverlay.classList.add('fading');
      setTimeout(() => {
        if (state.isPlaying && state.ui.startOverlay) {
          state.ui.startOverlay.classList.add('hidden');
        }
      }, 360);
    }
    if (state.ui.scopeHint) {
      state.ui.scopeHint.classList.remove('hidden');
    }

    // Show non-verbal tap coach overlay until the player taps 3 times
    if (state.ui.tapCoach && state.tapCount < 3) {
      state.ui.tapCoach.classList.remove('hidden', 'fade-out');
    }

    // Activate animated flow pulse on connected cables immediately
    renderCables();
  }

  /**
   * Smoothly transition to a chord (scheduled to bar start or immediate jump)
   */
  function applyChord(chordName, stepIndex = null, nextOctave = null, atTime = null) {
    if (!CHORD_LIBRARY[chordName]) return;
    state.currentChord = chordName;
    if (nextOctave !== null) {
      state.currentOctave = nextOctave;
    }
    if (stepIndex !== null) {
      state.chordStepIndex = stepIndex;
    }

    const ctx = state.audioCtx;
    if (ctx && state.audio && isStepUnlocked('voices')) {
      const m = getDspMetrics();
      const glideTc = Math.max(0.05, m.glideSec * 0.36);
      const notes = CHORD_LIBRARY[chordName];
      state.audio.synth.voices.forEach((v, idx) => {
        const freq = midiToFreq(notes[idx] + state.currentOctave * 12);
        rampParam(v.oscA.frequency, freq, glideTc, atTime);
        rampParam(v.oscB.frequency, freq, glideTc, atTime);
      });
    }

    if (atTime !== null && ctx) {
      state.transport.chordStartTime = atTime;
    } else {
      state.transport.stepsSinceChord = 0;
      if (ctx) state.transport.chordStartTime = ctx.currentTime;
    }

    const delayMs = atTime !== null && ctx ? Math.max(0, (atTime - ctx.currentTime) * 1000) : 0;
    if (delayMs > 4) {
      setTimeout(() => updateCoreNodeUI(), delayMs);
    } else {
      updateCoreNodeUI();
    }
  }

  /**
   * Advance chord progression (Step 3 Ethereal Drift / Step 9 Generative Drift)
   */
  function advanceChord(atTime = null) {
    if (isStepUnlocked('generative')) {
      const candidates = GENERATIVE_TRANSITIONS[state.currentChord] || ETHEREAL_DRIFT_CHORDS;
      const nextChord = candidates[Math.floor(Math.random() * candidates.length)];
      // Weighted octave drift (-1, 0, +1) biased toward lush midrange 0
      const octPool = [-1, 0, 0, 0, 1, 1];
      const nextOctave = octPool[Math.floor(Math.random() * octPool.length)];
      applyChord(nextChord, null, nextOctave, atTime);
    } else if (isStepUnlocked('progression')) {
      const nextIdx = (state.chordStepIndex + 1) % ETHEREAL_DRIFT_CHORDS.length;
      applyChord(ETHEREAL_DRIFT_CHORDS[nextIdx], nextIdx, 0, atTime);
    }
  }

  /* =====================================================================
     5. Auto-Patching Stage Nodes & Responsive Bezier Cables
     ===================================================================== */

  const SINE_SVG = `<svg class="wave-icon" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 7 C5 1, 9 1, 12 7 C15 13, 19 13, 22 7"/></svg>`;
  const TRI_SVG = `<svg class="wave-icon" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7 L7 2 L17 12 L22 7"/></svg>`;

  function createJacksBar(jacks) {
    const bar = document.createElement('div');
    bar.className = 'module-jacks';

    const inputsCol = document.createElement('div');
    inputsCol.className = 'jacks-col inputs';
    const outputsCol = document.createElement('div');
    outputsCol.className = 'jacks-col outputs';

    jacks.forEach((j) => {
      const item = document.createElement('div');
      item.className = 'jack-item';
      item.dataset.modId = j.modId;
      item.dataset.jackId = j.id;
      item.dataset.signal = j.signal;

      const socket = document.createElement('span');
      socket.className = 'jack-socket';
      const label = document.createElement('span');
      label.className = 'jack-label';
      label.textContent = j.label;

      if (j.dir === 'in') {
        item.append(socket, label);
        inputsCol.appendChild(item);
      } else {
        item.append(label, socket);
        outputsCol.appendChild(item);
      }
    });

    if (inputsCol.childElementCount > 0) bar.appendChild(inputsCol);
    if (outputsCol.childElementCount > 0) bar.appendChild(outputsCol);
    return bar;
  }

  function createModuleShell(id, type, title, jacks, animateIn = false) {
    const el = document.createElement('div');
    el.className = `module-node type-${type}${animateIn ? ' entering' : ''}`;
    el.dataset.modId = id;

    const header = document.createElement('div');
    header.className = 'module-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'module-title-wrap';
    const led = document.createElement('span');
    led.className = 'module-led';
    const titleEl = document.createElement('span');
    titleEl.className = 'module-title';
    titleEl.textContent = title;
    titleWrap.append(led, titleEl);

    const lvPill = document.createElement('span');
    lvPill.className = 'module-lv-pill';
    header.append(titleWrap, lvPill);

    const body = document.createElement('div');
    body.className = 'module-body';

    const jacksBar = createJacksBar(jacks.map((j) => ({ ...j, modId: id })));
    el.append(header, body, jacksBar);

    if (animateIn) {
      el.addEventListener('animationend', () => el.classList.remove('entering'), { once: true });
    }

    return { el, ledEl: led, lvPill, body };
  }

  /**
   * Build permanent nodes: Core Oscillator & Master Scope
   */
  function buildBaseStageNodes() {
    dom.rackSources.innerHTML = '';
    dom.rackEffects.innerHTML = '';
    dom.rackMaster.innerHTML = '';
    state.nodes = {};

    // --- Core Oscillator ---
    const core = createModuleShell('synth', 'synth', 'Core Oscillator', [
      { id: 'out', label: 'Out', dir: 'out', signal: 'audio' },
    ]);
    core.lvPill.textContent = 'OSC';

    const badgesRow = document.createElement('div');
    badgesRow.className = 'core-badges';
    const voiceBadge = document.createElement('span');
    voiceBadge.className = 'status-badge';
    const waveBadge = document.createElement('span');
    waveBadge.className = 'status-badge';
    badgesRow.append(voiceBadge, waveBadge);

    const noteDisplay = document.createElement('div');
    noteDisplay.className = 'core-note-display';
    const noteMain = document.createElement('span');
    noteMain.className = 'core-note-main';
    const noteSub = document.createElement('span');
    noteSub.className = 'core-note-sub';
    noteDisplay.append(noteMain, noteSub);

    const progBox = document.createElement('div');
    progBox.className = 'progression-box hidden';
    const progContent = document.createElement('div');
    const progTrack = document.createElement('div');
    progTrack.className = 'prog-bar-track';
    const progFill = document.createElement('div');
    progFill.className = 'prog-bar-fill';
    progTrack.appendChild(progFill);
    progBox.append(progContent, progTrack);

    core.body.append(badgesRow, noteDisplay, progBox);
    dom.rackSources.appendChild(core.el);

    state.nodes.synth = {
      ...core,
      voiceBadge,
      waveBadge,
      noteDisplay,
      noteMain,
      noteSub,
      progBox,
      progContent,
      progFill,
    };

    // --- Master Scope ---
    const master = createModuleShell('master', 'master', 'Master Scope', [
      { id: 'in', label: 'In', dir: 'in', signal: 'audio' },
    ]);
    master.lvPill.textContent = '0 / 9';

    const scopeWrap = document.createElement('div');
    scopeWrap.className = 'scope-wrap';

    const canvas = document.createElement('canvas');
    canvas.className = 'scope-canvas';
    canvas.width = 960;
    canvas.height = 540;

    const popups = document.createElement('div');
    popups.className = 'scope-popups';

    const hint = document.createElement('div');
    hint.className = 'scope-tap-hint hidden';
    hint.textContent = 'TAP +1';

    // Non-verbal tap coach (pulse rings + pointing hand icon, fades out after 3 taps)
    const tapCoach = document.createElement('div');
    tapCoach.className = 'tap-coach hidden';
    tapCoach.setAttribute('aria-hidden', 'true');
    tapCoach.innerHTML = `
      <div class="coach-anchor">
        <span class="coach-ring"></span>
        <span class="coach-ring coach-ring-2"></span>
        ${TAP_HAND_SVG}
      </div>
    `;

    const overlay = document.createElement('div');
    overlay.className = 'start-overlay';
    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'start-btn';
    startBtn.innerHTML = '<span>▶</span><span>TAP / START</span>';
    const startSub = document.createElement('span');
    startSub.className = 'start-sub';
    startSub.textContent = 'C3 · 130.8 Hz SINE';
    overlay.append(startBtn, startSub);

    scopeWrap.append(canvas, popups, tapCoach, hint, overlay);
    master.body.appendChild(scopeWrap);
    dom.rackMaster.appendChild(master.el);

    // Interactive Scope Tap / Start (supports both pointer and keyboard activation)
    startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!state.isPlaying) startAudioSession();
    });

    scopeWrap.addEventListener('pointerdown', (e) => {
      if (!state.isPlaying) {
        startAudioSession();
        return;
      }
      handleScopeTap(e);
    });

    state.nodes.master = master;
    state.ui.scopeCanvas = canvas;
    state.ui.scopeWrap = scopeWrap;
    state.ui.scopePopups = popups;
    state.ui.tapCoach = tapCoach;
    state.ui.startOverlay = overlay;
    state.ui.startSub = startSub;
    state.ui.scopeHint = hint;
    state.ui.masterStagePill = master.lvPill;
  }

  /**
   * Ensure unlocked effect/source modules exist on the canvas
   */
  function syncStageModules(animateNewId = null) {
    // Step 4: Filter
    if (isStepUnlocked('filter') && !state.nodes.filter) {
      const mod = createModuleShell(
        'filter',
        'filter',
        'Lowpass Filter',
        [
          { id: 'in', label: 'In', dir: 'in', signal: 'audio' },
          { id: 'cutoffCv', label: 'CV', dir: 'in', signal: 'cv' },
          { id: 'out', label: 'Out', dir: 'out', signal: 'audio' },
        ],
        animateNewId === 'filter'
      );
      const metrics = document.createElement('div');
      metrics.className = 'mod-metrics';
      const cutoffVal = document.createElement('span');
      cutoffVal.className = 'mod-metric-val';
      const qVal = document.createElement('span');
      metrics.append(cutoffVal, qVal);

      const track = document.createElement('div');
      track.className = 'mod-meter-track';
      const fill = document.createElement('div');
      fill.className = 'mod-meter-fill';
      track.appendChild(fill);

      mod.body.append(metrics, track);
      state.nodes.filter = { ...mod, cutoffVal, qVal, meterFill: fill };
    }

    // Step 5: Reverb
    if (isStepUnlocked('reverb') && !state.nodes.reverb) {
      const mod = createModuleShell(
        'reverb',
        'reverb',
        'Space Reverb',
        [
          { id: 'in', label: 'In', dir: 'in', signal: 'audio' },
          { id: 'out', label: 'Out', dir: 'out', signal: 'audio' },
        ],
        animateNewId === 'reverb'
      );
      const metrics = document.createElement('div');
      metrics.className = 'mod-metrics';
      const decayVal = document.createElement('span');
      decayVal.className = 'mod-metric-val';
      const mixVal = document.createElement('span');
      metrics.append(decayVal, mixVal);

      const track = document.createElement('div');
      track.className = 'mod-meter-track';
      const fill = document.createElement('div');
      fill.className = 'mod-meter-fill';
      track.appendChild(fill);

      mod.body.append(metrics, track);
      state.nodes.reverb = { ...mod, decayVal, mixVal, meterFill: fill };
    }

    // Step 6: LFO
    if (isStepUnlocked('lfo') && !state.nodes.lfo) {
      const mod = createModuleShell(
        'lfo',
        'lfo',
        'LFO Modulator',
        [{ id: 'cvOut', label: 'CV Out', dir: 'out', signal: 'cv' }],
        animateNewId === 'lfo'
      );
      const viz = document.createElement('div');
      viz.className = 'lfo-viz';
      const cursor = document.createElement('span');
      cursor.className = 'lfo-cursor';
      viz.appendChild(cursor);

      const metrics = document.createElement('div');
      metrics.className = 'mod-metrics';
      const rateVal = document.createElement('span');
      rateVal.className = 'mod-metric-val';
      const depthVal = document.createElement('span');
      metrics.append(rateVal, depthVal);

      mod.body.append(viz, metrics);
      state.nodes.lfo = { ...mod, cursor, rateVal, depthVal };
    }

    // Step 7: Delay
    if (isStepUnlocked('delay') && !state.nodes.delay) {
      const mod = createModuleShell(
        'delay',
        'delay',
        'PingPong Delay',
        [
          { id: 'in', label: 'In', dir: 'in', signal: 'audio' },
          { id: 'out', label: 'Out', dir: 'out', signal: 'audio' },
        ],
        animateNewId === 'delay'
      );
      const viz = document.createElement('div');
      viz.className = 'pingpong-viz';
      const leftDot = document.createElement('span');
      leftDot.className = 'pp-dot';
      const arrows = document.createElement('span');
      arrows.className = 'pp-arrows';
      arrows.textContent = 'L ⇄ R';
      const rightDot = document.createElement('span');
      rightDot.className = 'pp-dot';
      viz.append(leftDot, arrows, rightDot);

      const metrics = document.createElement('div');
      metrics.className = 'mod-metrics';
      const timeVal = document.createElement('span');
      timeVal.className = 'mod-metric-val';
      const fbVal = document.createElement('span');
      metrics.append(timeVal, fbVal);

      mod.body.append(viz, metrics);
      state.nodes.delay = { ...mod, leftDot, rightDot, timeVal, fbVal };
    }

    // Step 8: Rhythm Pulse
    if (isStepUnlocked('rhythm') && !state.nodes.rhythm) {
      const mod = createModuleShell(
        'rhythm',
        'rhythm',
        'Rhythm Pulse',
        [{ id: 'out', label: 'Out', dir: 'out', signal: 'audio' }],
        animateNewId === 'rhythm'
      );
      const stepsBar = document.createElement('div');
      stepsBar.className = 'rhythm-steps';
      const stepEls = [];
      for (let i = 0; i < 8; i++) {
        const dot = document.createElement('span');
        const hasHit = CHILL_PATTERN.kick[i] || CHILL_PATTERN.perc[i] || CHILL_PATTERN.hat[i];
        dot.className = `rhythm-step${hasHit ? ' has-hit' : ''}`;
        stepsBar.appendChild(dot);
        stepEls.push(dot);
      }

      const metrics = document.createElement('div');
      metrics.className = 'mod-metrics';
      const patVal = document.createElement('span');
      patVal.className = 'mod-metric-val';
      patVal.textContent = 'CHILL';
      const bpmVal = document.createElement('span');
      bpmVal.textContent = `${MASTER_BPM} BPM`;
      metrics.append(patVal, bpmVal);

      mod.body.append(stepsBar, metrics);
      state.nodes.rhythm = { ...mod, stepEls };
    }

    // Mount in deterministic visual grid order:
    // rackEffects: [Filter, Reverb, LFO, Delay]
    const effectOrder = ['filter', 'reverb', 'lfo', 'delay'];
    let effectCount = 0;
    effectOrder.forEach((key) => {
      const node = state.nodes[key];
      if (node) {
        effectCount++;
        if (node.el.parentElement !== dom.rackEffects) {
          dom.rackEffects.appendChild(node.el);
        }
      }
    });

    if (state.nodes.rhythm && state.nodes.rhythm.el.parentElement !== dom.rackSources) {
      dom.rackSources.appendChild(state.nodes.rhythm.el);
    }

    // Adjust grid columns cleanly for 0, 1, or 2 effect columns
    const cols = effectCount === 0 ? 0 : effectCount === 1 ? 1 : 2;
    dom.rackEffects.classList.toggle('hidden', effectCount === 0);
    dom.stageGrid.dataset.effectCols = String(cols);

    const stageCount = getUnlockedStepCount();
    dom.mainStage.dataset.stage = String(stageCount);
    if (state.ui.masterStagePill) {
      state.ui.masterStagePill.textContent = `${stageCount} / 9`;
    }
    if (state.ui.startSub) {
      state.ui.startSub.textContent =
        stageCount > 0 ? `STAGE ${stageCount} / 9 · RESUME` : 'C3 · 130.8 Hz SINE';
    }

    updateAllModuleReadouts();
    requestCableStabilization(520);
  }

  function updateCoreNodeUI() {
    const core = state.nodes.synth;
    if (!core) return;

    const hasVoices = isStepUnlocked('voices');
    const hasTri = isStepUnlocked('triangle');
    const hasProg = isStepUnlocked('progression');
    const hasGen = isStepUnlocked('generative');

    core.voiceBadge.textContent = hasVoices ? '5 VOICES' : '1 VOICE';
    core.voiceBadge.classList.toggle('lit', hasVoices);

    core.waveBadge.innerHTML = `${hasTri ? TRI_SVG : SINE_SVG}<span>${hasTri ? 'TRIANGLE' : 'SINE'}</span>`;
    core.waveBadge.classList.toggle('warm-lit', hasTri);

    if (!hasProg && !hasGen) {
      core.noteDisplay.classList.remove('hidden');
      core.progBox.classList.add('hidden');
      if (hasVoices) {
        core.noteMain.textContent = 'Cmaj9';
        core.noteSub.textContent = `${Math.round(getDspMetrics().detune)} ct`;
      } else {
        core.noteMain.textContent = 'C3';
        core.noteSub.textContent = '130.8 Hz';
      }
    } else if (hasGen) {
      core.noteDisplay.classList.add('hidden');
      core.progBox.classList.remove('hidden');
      core.progBox.classList.add('generative-mode');

      const octStr = state.currentOctave > 0 ? '+1 OCT' : `${state.currentOctave} OCT`;
      core.progContent.innerHTML = `
        <div class="gen-header">
          <span class="gen-badge">∞ GENERATIVE</span>
          <span class="gen-chord-now">${state.currentChord}</span>
        </div>
        <div class="mod-metrics" style="margin-top:4px;">
          <span>DRIFT</span>
          <span class="mod-metric-val">${octStr}</span>
        </div>
      `;
    } else {
      core.noteDisplay.classList.add('hidden');
      core.progBox.classList.remove('hidden');
      core.progBox.classList.remove('generative-mode');

      let pillsWrap = core.progContent.querySelector('.prog-pills');
      if (!pillsWrap) {
        core.progContent.innerHTML = '';
        pillsWrap = document.createElement('div');
        pillsWrap.className = 'prog-pills';
        ETHEREAL_DRIFT_CHORDS.forEach((chordName, idx) => {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'prog-pill';
          pill.textContent = chordName;
          pill.addEventListener('click', () => applyChord(chordName, idx, 0));
          pillsWrap.appendChild(pill);
        });
        core.progContent.appendChild(pillsWrap);
      }
      pillsWrap.querySelectorAll('.prog-pill').forEach((pill, idx) => {
        pill.classList.toggle('active', idx === state.chordStepIndex);
      });
    }
  }

  function updateAllModuleReadouts() {
    updateCoreNodeUI();
    const m = getDspMetrics();

    if (state.nodes.filter) {
      state.nodes.filter.lvPill.textContent = `LV ${state.levels.filter}`;
      state.nodes.filter.cutoffVal.textContent = formatFreq(normToCutoff(m.filterCutoffNorm));
      state.nodes.filter.qVal.textContent = `Q ${m.filterQ.toFixed(1)}`;
      state.nodes.filter.meterFill.style.width = `${Math.round(m.filterCutoffNorm * 100)}%`;
    }

    if (state.nodes.reverb) {
      state.nodes.reverb.lvPill.textContent = `LV ${state.levels.reverb}`;
      state.nodes.reverb.decayVal.textContent = `${m.reverbDecay.toFixed(1)} s`;
      state.nodes.reverb.mixVal.textContent = `MIX ${Math.round(m.reverbMix * 100)}%`;
      state.nodes.reverb.meterFill.style.width = `${Math.round(m.reverbMix * 100)}%`;
    }

    if (state.nodes.lfo) {
      state.nodes.lfo.lvPill.textContent = `LV ${state.levels.lfo}`;
      state.nodes.lfo.rateVal.textContent = `${m.lfoRate.toFixed(2)} Hz`;
      state.nodes.lfo.depthVal.textContent = `${Math.round(m.lfoDepth * 100)}%`;
    }

    if (state.nodes.delay) {
      state.nodes.delay.lvPill.textContent = `LV ${state.levels.delay}`;
      const delayMs = Math.round((60 / MASTER_BPM / 2) * 1000);
      state.nodes.delay.timeVal.textContent = `${delayMs} ms`;
      state.nodes.delay.fbVal.textContent = `FB ${Math.round(m.delayFeedback * 100)}%`;
    }

    if (state.nodes.rhythm) {
      state.nodes.rhythm.lvPill.textContent = `LV ${state.levels.rhythm}`;
    }
  }

  /**
   * Compute active auto-patched cables from current evolution state
   */
  function getActiveCableSpecs() {
    const hasFilter = isStepUnlocked('filter');
    const hasReverb = isStepUnlocked('reverb');
    const hasLfo = isStepUnlocked('lfo');
    const hasDelay = isStepUnlocked('delay');
    const hasRhythm = isStepUnlocked('rhythm');

    const cables = [];

    // Main synth audio signal path
    const chain = ['synth'];
    if (hasFilter) chain.push('filter');
    if (hasReverb) chain.push('reverb');
    if (hasDelay) chain.push('delay');
    chain.push('master');

    const colorMap = {
      synth: '#38bdf8',
      filter: '#60a5fa',
      reverb: '#818cf8',
      delay: '#2dd4bf',
      rhythm: '#fb7185',
    };

    for (let i = 0; i < chain.length - 1; i++) {
      const from = chain[i];
      const to = chain[i + 1];
      cables.push({
        fromMod: from,
        fromJack: 'out',
        toMod: to,
        toJack: 'in',
        signal: 'audio',
        color: colorMap[from] || '#38bdf8',
      });
    }

    // LFO -> Filter Cutoff CV (purple animated dashed cable)
    if (hasLfo && hasFilter) {
      cables.push({
        fromMod: 'lfo',
        fromJack: 'cvOut',
        toMod: 'filter',
        toJack: 'cutoffCv',
        signal: 'cv',
        color: '#c084fc',
      });
    }

    // Rhythm -> Master (dry) & Rhythm -> Delay (dub echoes)
    if (hasRhythm) {
      cables.push({
        fromMod: 'rhythm',
        fromJack: 'out',
        toMod: 'master',
        toJack: 'in',
        signal: 'audio',
        color: '#fb7185',
      });
      if (hasDelay) {
        cables.push({
          fromMod: 'rhythm',
          fromJack: 'out',
          toMod: 'delay',
          toJack: 'in',
          signal: 'audio',
          color: '#fb7185',
        });
      }
    }

    return cables;
  }

  function getJackCenter(modId, jackId) {
    const mod = state.nodes[modId];
    if (!mod || !mod.el) return null;
    const socket = mod.el.querySelector(`.jack-item[data-jack-id="${jackId}"] .jack-socket`);
    if (!socket) return null;

    const stageRect = dom.patchStage.getBoundingClientRect();
    const r = socket.getBoundingClientRect();
    return {
      x: r.left - stageRect.left + r.width / 2,
      y: r.top - stageRect.top + r.height / 2,
    };
  }

  /**
   * Gravity-draped modular cubic Bezier cable path (responsive for both horizontal & vertical layouts)
   */
  function buildCablePathD(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const sag = Math.min(115, 22 + dist * 0.2);
    const cpOffset = Math.max(34, Math.abs(dx) * 0.34);

    // If predominantly vertical (e.g. LFO -> Filter or mobile portrait), keep gentle graceful arch
    if (Math.abs(dx) < 60 && Math.abs(dy) > 40) {
      const side = dx >= 0 ? 36 : -36;
      const midY = (y1 + y2) * 0.5;
      return `M ${x1} ${y1} C ${x1 + side} ${midY}, ${x2 - side} ${midY}, ${x2} ${y2}`;
    }

    const cx1 = x1 + (dx >= 0 ? cpOffset : -cpOffset * 0.4);
    const cy1 = y1 + sag;
    const cx2 = x2 - (dx >= 0 ? cpOffset : -cpOffset * 0.4);
    const cy2 = y2 + sag;

    return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  }

  function renderCables() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const specs = getActiveCableSpecs();
    dom.cablesGroup.innerHTML = '';

    const connectedKeys = new Set();

    specs.forEach((cable) => {
      const p1 = getJackCenter(cable.fromMod, cable.fromJack);
      const p2 = getJackCenter(cable.toMod, cable.toJack);
      if (!p1 || !p2) return;

      connectedKeys.add(`${cable.fromMod}:${cable.fromJack}`);
      connectedKeys.add(`${cable.toMod}:${cable.toJack}`);

      const d = buildCablePathD(p1.x, p1.y, p2.x, p2.y);
      const g = document.createElementNS(svgNS, 'g');

      const shadow = document.createElementNS(svgNS, 'path');
      shadow.setAttribute('class', 'cable-shadow');
      shadow.setAttribute('d', d);

      const wire = document.createElementNS(svgNS, 'path');
      wire.setAttribute('class', `cable-wire${cable.signal === 'cv' ? ' cv-wire' : ' audio-flow'}`);
      wire.setAttribute('stroke', cable.color);
      wire.setAttribute('d', d);

      g.append(shadow, wire);

      if (cable.signal === 'audio' && state.isPlaying) {
        const pulse = document.createElementNS(svgNS, 'path');
        pulse.setAttribute('class', 'cable-pulse');
        pulse.setAttribute('d', d);
        g.appendChild(pulse);
      }

      dom.cablesGroup.appendChild(g);
    });

    document.querySelectorAll('.jack-item').forEach((el) => {
      const key = `${el.dataset.modId}:${el.dataset.jackId}`;
      el.classList.toggle('connected', connectedKeys.has(key));
    });
  }

  /**
   * Re-render cables smoothly across CSS grid / entrance animation duration
   */
  function requestCableStabilization(durationMs = 450) {
    state.cableRafUntil = Math.max(state.cableRafUntil, performance.now() + durationMs);
    renderCables();
  }

  /* =====================================================================
     6. Evolution Shop Dock (Steps 1-9)
     ===================================================================== */

  function buildShopDock() {
    dom.shopTrack.innerHTML = '';
    dom.dockDots.innerHTML = '';
    state.ui.shopCards.clear();
    state.ui.dockDots = [];

    UPGRADES.forEach((u) => {
      const dot = document.createElement('span');
      dot.className = 'dock-dot';
      dom.dockDots.appendChild(dot);
      state.ui.dockDots.push(dot);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card';
      card.style.setProperty('--card-accent', u.accent);
      card.dataset.upgradeId = u.id;

      card.innerHTML = `
        <span class="card-guide-arrow" aria-hidden="true">▼</span>
        <div class="card-top">
          <span class="card-step">STEP ${u.step}</span>
          <span class="card-lv"></span>
        </div>
        <div class="card-hero">
          <span class="card-icon-wrap" aria-hidden="true"></span>
          <div class="card-mid">
            <span class="card-name"></span>
            <span class="card-effect"></span>
          </div>
        </div>
        <div class="card-bottom">
          <span class="card-action-tag"></span>
          <span class="card-cost"></span>
        </div>
      `;

      card.addEventListener('click', () => purchaseUpgrade(u));

      dom.shopTrack.appendChild(card);
      state.ui.shopCards.set(u.id, {
        el: card,
        lvEl: card.querySelector('.card-lv'),
        iconEl: card.querySelector('.card-icon-wrap'),
        nameEl: card.querySelector('.card-name'),
        effectEl: card.querySelector('.card-effect'),
        actionEl: card.querySelector('.card-action-tag'),
        costEl: card.querySelector('.card-cost'),
      });
    });

    updateShopUI();
  }

  function updateShopUI() {
    const unlockedCount = getUnlockedStepCount();
    dom.dockProgress.textContent = `${unlockedCount} / ${UPGRADES.length}`;

    UPGRADES.forEach((u, idx) => {
      const refs = state.ui.shopCards.get(u.id);
      if (!refs) return;

      const lv = state.levels[u.id] || 0;
      const unlocked = lv > 0;
      const available = isStepAvailableToUnlock(u);
      const cost = getUpgradeCost(u);
      const affordable = (unlocked || available) && state.aether >= cost;

      // Update progress dot
      const dot = state.ui.dockDots[idx];
      if (dot) {
        dot.classList.toggle('done', unlocked);
        dot.classList.toggle('next', !unlocked && available);
      }

      refs.el.classList.toggle('locked', !unlocked && !available);
      refs.el.classList.toggle('next-unlock', !unlocked && available);
      refs.el.classList.toggle('unlocked', unlocked);
      refs.el.classList.toggle('affordable', affordable);
      refs.el.disabled = !affordable;

      if (!unlocked && !available) {
        refs.lvEl.textContent = 'LOCK';
        refs.iconEl.innerHTML = LOCK_ICON_SVG;
        refs.nameEl.textContent = '???';
        refs.effectEl.textContent = '---';
        refs.actionEl.textContent = 'LOCKED';
        refs.costEl.innerHTML = '---';
      } else if (!unlocked && available) {
        refs.lvEl.textContent = 'NEW';
        refs.iconEl.innerHTML = UPGRADE_ICONS[u.id] || '';
        refs.nameEl.textContent = u.name;
        refs.effectEl.textContent = getUpgradeNextIncrement(u);
        refs.actionEl.textContent = 'UNLOCK';
        refs.costEl.innerHTML = `<span class="cost-gem">◆</span>${formatCost(cost)}`;
      } else {
        refs.lvEl.textContent = `LV ${lv}`;
        refs.iconEl.innerHTML = UPGRADE_ICONS[u.id] || '';
        refs.nameEl.textContent = u.name;
        refs.effectEl.textContent = u.isMultiplier
          ? `×${getGlobalMultiplier().toFixed(1)} → ×${(getGlobalMultiplier() + 0.5).toFixed(1)}`
          : `${getUpgradeNextIncrement(u)}`;
        refs.actionEl.textContent = 'LVL UP';
        refs.costEl.innerHTML = `<span class="cost-gem">◆</span>${formatCost(cost)}`;
      }
    });
  }

  function purchaseUpgrade(u) {
    const lv = state.levels[u.id] || 0;
    const unlocked = lv > 0;
    if (!unlocked && !isStepAvailableToUnlock(u)) return;

    const cost = getUpgradeCost(u);
    if (state.aether < cost) return;

    // Ensure audio starts if player buys right away (safety)
    if (!state.isPlaying) {
      startAudioSession();
    }

    const wasFirstUnlock = lv === 0;
    state.aether = Math.max(0, state.aether - cost);
    state.levels[u.id] = lv + 1;

    // If Step 3 unlocks, align chord step cleanly
    if (u.id === 'progression' && wasFirstUnlock) {
      state.chordStepIndex = 0;
      state.currentChord = ETHEREAL_DRIFT_CHORDS[0];
      state.currentOctave = 0;
      state.transport.stepsSinceChord = 0;
      if (state.audioCtx) state.transport.chordStartTime = state.audioCtx.currentTime;
    }

    syncAudioToEvolution(false);
    syncStageModules(wasFirstUnlock ? u.moduleTarget : null);

    // Flash target module on stage
    const targetNode = state.nodes[u.moduleTarget];
    if (targetNode && !wasFirstUnlock) {
      targetNode.el.classList.remove('level-flash');
      void targetNode.el.offsetWidth;
      targetNode.el.classList.add('level-flash');
    }

    // Flash purchased card
    const cardRef = state.ui.shopCards.get(u.id);
    if (cardRef) {
      cardRef.el.classList.remove('just-bought');
      void cardRef.el.offsetWidth;
      cardRef.el.classList.add('just-bought');
    }

    // Auto-scroll newly revealed next card smoothly into view
    if (wasFirstUnlock && u.step < UPGRADES.length) {
      const nextU = UPGRADES[u.step];
      const nextRef = state.ui.shopCards.get(nextU.id);
      if (nextRef) {
        nextRef.el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      }
    }

    // Give a celebratory wave burst on unlock
    state.tapBurst = Math.min(1.4, state.tapBurst + (wasFirstUnlock ? 1.0 : 0.45));

    updateResourceUI();
    updateShopUI();
    saveGame();
  }

  /* =====================================================================
     7. Oscilloscope Tap Interaction, Flying Energy Orbs & Resource HUD
     ===================================================================== */

  const ORB_PALETTE = ['#38bdf8', '#34d399', '#7dd3fc', '#c084fc', '#fbbf24'];

  function triggerCounterAbsorbPop() {
    dom.aetherReadout.classList.remove('absorb-pop');
    void dom.aetherReadout.offsetWidth;
    dom.aetherReadout.classList.add('absorb-pop');
    clearTimeout(dom.aetherReadout._absorbTimer);
    dom.aetherReadout._absorbTimer = setTimeout(() => {
      dom.aetherReadout.classList.remove('absorb-pop');
    }, 155);
  }

  /**
   * Launch 2-3 glowing energy orbs along parabolic Bezier arcs from tap point to ◆ AETHER counter
   */
  function spawnEnergyOrbs(clientX, clientY) {
    if (!dom.orbLayer) return;
    const targetEl = dom.aetherGem || dom.aetherReadout;
    const targetRect = targetEl.getBoundingClientRect();
    const tx = targetRect.left + targetRect.width * 0.5;
    const ty = targetRect.top + targetRect.height * 0.5;

    const stage = getUnlockedStepCount();
    const orbCount = Math.random() < 0.35 ? 2 : 3;

    for (let i = 0; i < orbCount; i++) {
      // Cap concurrent DOM orbs for smooth 60fps even on rapid multi-taps
      if (state.orbs.length > 36) {
        const oldest = state.orbs.shift();
        oldest?.el?.remove();
      }

      const el = document.createElement('span');
      el.className = 'energy-orb';
      const colorPool = stage >= 5 ? ORB_PALETTE : ORB_PALETTE.slice(0, 3);
      const color = colorPool[Math.floor(Math.random() * colorPool.length)];
      el.style.setProperty('--orb-color', color);
      dom.orbLayer.appendChild(el);

      // Parabolic fan-out control point
      const spreadSign = i === 0 ? -1 : i === 1 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      const spreadX = spreadSign * (48 + Math.random() * 88);
      const liftY = 30 + Math.random() * 70;
      const cx = (clientX + tx) * 0.5 + spreadX;
      const cy = Math.max(clientY, ty) * 0.5 + liftY;

      const orb = {
        el,
        x0: clientX + (Math.random() - 0.5) * 14,
        y0: clientY + (Math.random() - 0.5) * 14,
        cx,
        cy,
        x1: tx,
        y1: ty,
        delay: i * 0.045,
        age: 0,
        duration: 0.48 + Math.random() * 0.16,
      };
      el.style.transform = `translate3d(${orb.x0}px, ${orb.y0}px, 0) scale(0.4)`;
      el.style.opacity = '0';
      state.orbs.push(orb);
    }
  }

  function updateEnergyOrbs(dt) {
    if (state.orbs.length === 0) return;

    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const o = state.orbs[i];
      if (o.delay > 0) {
        o.delay -= dt;
        continue;
      }

      o.age += dt;
      const rawT = Math.min(1, o.age / o.duration);
      // Ease-in-out acceleration toward the counter
      const t = rawT < 0.5
        ? 2 * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      const inv = 1 - t;
      const x = inv * inv * o.x0 + 2 * inv * t * o.cx + t * t * o.x1;
      const y = inv * inv * o.y0 + 2 * inv * t * o.cy + t * t * o.y1;
      const scale = rawT < 0.18
        ? 0.55 + (rawT / 0.18) * 0.6
        : 1.15 - rawT * 0.48;
      const opacity = rawT > 0.88 ? Math.max(0.2, (1 - rawT) / 0.12) : 1;

      o.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`;
      o.el.style.opacity = String(opacity);

      if (rawT >= 1) {
        o.el.remove();
        state.orbs.splice(i, 1);
        triggerCounterAbsorbPop();
      }
    }
  }

  function handleScopeTap(e) {
    const bonus = getTapBonus();
    state.aether += bonus;
    state.tapCount += 1;
    state.tapBurst = Math.min(1.45, state.tapBurst + 0.92);

    // Fade out non-verbal tap coach once player has tapped 3 times
    if (state.tapCount >= 3 && state.ui.tapCoach && !state.ui.tapCoach.classList.contains('hidden')) {
      state.ui.tapCoach.classList.add('fade-out');
      setTimeout(() => {
        if (state.tapCount >= 3 && state.ui.tapCoach) {
          state.ui.tapCoach.classList.add('hidden');
        }
      }, 460);
    }

    const wrap = state.ui.scopeWrap;
    if (wrap) {
      const rect = wrap.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      const relY = (e.clientY - rect.top) / Math.max(1, rect.height);

      // Visual ripple in oscilloscope canvas
      state.ripples.push({
        x: Math.max(0.05, Math.min(0.95, relX)),
        y: Math.max(0.1, Math.min(0.9, relY)),
        age: 0,
      });

      // Floating +X popup
      const popup = document.createElement('span');
      popup.className = 'scope-popup';
      popup.textContent = `+${formatCost(bonus)}`;
      popup.style.left = `${(relX * 100).toFixed(1)}%`;
      popup.style.top = `${(relY * 100).toFixed(1)}%`;
      state.ui.scopePopups.appendChild(popup);
      popup.addEventListener('animationend', () => popup.remove(), { once: true });

      wrap.classList.add('tapped');
      clearTimeout(wrap._tapTimer);
      wrap._tapTimer = setTimeout(() => wrap.classList.remove('tapped'), 160);
    }

    // Launch glowing orbs toward the top ◆ AETHER counter
    spawnEnergyOrbs(e.clientX, e.clientY);

    // Subtle immediate counter pulse (stronger bounce fires on orb absorption)
    dom.aetherReadout.classList.add('pulse');
    clearTimeout(dom.aetherReadout._pulseTimer);
    dom.aetherReadout._pulseTimer = setTimeout(() => dom.aetherReadout.classList.remove('pulse'), 110);

    playTapChime();
    updateResourceUI();
    syncShopAffordability();
  }

  function updateResourceUI() {
    const rate = getProductionPerSec();
    const tap = getTapBonus();
    const mult = getGlobalMultiplier();

    dom.aetherValue.textContent = formatCompact(state.aether);
    dom.aetherRate.textContent = `+${formatRate(rate)} / sec`;
    dom.tapPowerBadge.textContent = `+${formatCost(tap)} / tap`;

    if (state.ui.scopeHint) {
      state.ui.scopeHint.textContent = `TAP +${formatCost(tap)}`;
    }

    if (mult > 1) {
      dom.globalMultBadge.classList.remove('hidden');
      dom.globalMultBadge.textContent = `×${mult % 1 === 0 ? mult.toFixed(0) : mult.toFixed(1)}`;
    } else {
      dom.globalMultBadge.classList.add('hidden');
    }
  }

  /* =====================================================================
     8. Visual Loop (Oscilloscope, LFO, Delay L/R, Game Tick)
     ===================================================================== */

  function resizeScopeCanvas() {
    const canvas = state.ui.scopeCanvas;
    const wrap = state.ui.scopeWrap;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  function buildScopeGradient(ctx2d, w, stage, sec) {
    const grad = ctx2d.createLinearGradient(0, 0, w, 0);
    if (!state.isPlaying) {
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
      grad.addColorStop(1, 'rgba(52, 211, 153, 0.35)');
      return grad;
    }
    if (stage <= 0) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, '#7dd3fc');
    } else if (stage <= 2) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.55, '#34d399');
      grad.addColorStop(1, '#fbbf24');
    } else if (stage <= 4) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.5, '#34d399');
      grad.addColorStop(1, '#60a5fa');
    } else if (stage <= 6) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.38, '#818cf8');
      grad.addColorStop(0.72, '#c084fc');
      grad.addColorStop(1, '#34d399');
    } else if (stage <= 8) {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.3, '#2dd4bf');
      grad.addColorStop(0.65, '#c084fc');
      grad.addColorStop(1, '#fb7185');
    } else {
      // Stage 9: Shifting cosmic aurora gradient
      const shift = (Math.sin(sec * 0.45) + 1) * 0.15;
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.25 + shift, '#34d399');
      grad.addColorStop(0.52 + shift * 0.5, '#c084fc');
      grad.addColorStop(0.78, '#fb7185');
      grad.addColorStop(1, '#fbbf24');
    }
    return grad;
  }

  /**
   * Lightweight affordability-only sync for 60fps tick (avoids innerHTML churn)
   */
  function syncShopAffordability() {
    UPGRADES.forEach((u) => {
      const refs = state.ui.shopCards.get(u.id);
      if (!refs) return;
      const lv = state.levels[u.id] || 0;
      const unlocked = lv > 0;
      const available = isStepAvailableToUnlock(u);
      const affordable = (unlocked || available) && state.aether >= getUpgradeCost(u);
      const wasAffordable = refs.el.classList.contains('affordable');
      refs.el.classList.toggle('affordable', affordable);
      refs.el.disabled = !affordable;

      // Gently bring newly affordable next-unlock card + bouncing ▼ arrow into view
      if (!unlocked && available && affordable && !wasAffordable) {
        refs.el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      }
    });
  }

  function startMainLoops() {
    let timeData = null;
    let lastDisplayedAether = -1;

    // Seed ambient stardust particles for Stage 9
    for (let i = 0; i < 24; i++) {
      state.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.018,
        vy: -0.008 - Math.random() * 0.018,
        r: 1 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      });
    }

    function frame(ts) {
      const dt = Math.min(0.25, Math.max(0, (ts - state.lastFrameTs) / 1000));
      state.lastFrameTs = ts;
      const sec = ts * 0.001;

      // 1. Passive AETHER generation while playing
      if (state.isPlaying) {
        state.aether += getProductionPerSec() * dt;
        const floored = Math.floor(state.aether);
        if (floored !== lastDisplayedAether) {
          lastDisplayedAether = floored;
          dom.aetherValue.textContent = formatCompact(state.aether);
          syncShopAffordability();
        }

        // Autosave every 2 seconds
        if (ts - state.lastSaveTs > 2000) {
          state.lastSaveTs = ts;
          saveGame();
        }
      }

      // Decay burst & kick envelopes + advance flying energy orbs
      state.tapBurst = Math.max(0, state.tapBurst - dt * 2.8);
      state.kickPulse = Math.max(0, state.kickPulse - dt * 3.4);
      updateEnergyOrbs(dt);

      // Stabilize SVG cables while CSS animations/layout shifts occur
      if (ts < state.cableRafUntil) {
        renderCables();
      }

      // 2. Oscilloscope Drawing
      const canvas = state.ui.scopeCanvas;
      if (canvas) {
        const ctx2d = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const stage = getUnlockedStepCount();

        // Deep background
        ctx2d.fillStyle = '#05080f';
        ctx2d.fillRect(0, 0, w, h);

        // Subtle aura glow at higher stages or kick pulse
        if (state.isPlaying && (stage >= 5 || state.kickPulse > 0.02 || state.tapBurst > 0.02)) {
          const glowAlpha = Math.min(0.26, 0.04 + stage * 0.012 + state.kickPulse * 0.09 + state.tapBurst * 0.1);
          const rad = ctx2d.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.55);
          rad.addColorStop(0, stage >= 9 ? `rgba(192, 132, 252, ${glowAlpha})` : `rgba(56, 189, 248, ${glowAlpha})`);
          rad.addColorStop(1, 'rgba(5, 8, 15, 0)');
          ctx2d.fillStyle = rad;
          ctx2d.fillRect(0, 0, w, h);
        }

        // Grid lines (12×6)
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

        // Center axis line
        ctx2d.strokeStyle = 'rgba(148, 163, 184, 0.18)';
        ctx2d.lineWidth = 1.4;
        ctx2d.beginPath();
        ctx2d.moveTo(0, h / 2);
        ctx2d.lineTo(w, h / 2);
        ctx2d.stroke();

        // Cosmic drifting particles at Stage 9
        if (state.isPlaying && stage >= 9) {
          state.particles.forEach((p) => {
            p.x = (p.x + p.vx * dt + 1) % 1;
            p.y = (p.y + p.vy * dt + 1) % 1;
            const alpha = 0.25 + 0.45 * ((Math.sin(sec * 2 + p.phase) + 1) * 0.5);
            ctx2d.fillStyle = `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
            ctx2d.beginPath();
            ctx2d.arc(p.x * w, p.y * h, p.r * (w / 600), 0, Math.PI * 2);
            ctx2d.fill();
          });
        }

        // Tap Ripple Rings
        for (let i = state.ripples.length - 1; i >= 0; i--) {
          const rp = state.ripples[i];
          rp.age += dt;
          if (rp.age > 0.65) {
            state.ripples.splice(i, 1);
            continue;
          }
          const t = rp.age / 0.65;
          const radius = (18 + t * Math.min(w, h) * 0.46);
          ctx2d.save();
          ctx2d.strokeStyle = `rgba(56, 189, 248, ${(1 - t) * 0.68})`;
          ctx2d.lineWidth = 2.5 * (1 - t * 0.5);
          ctx2d.beginPath();
          ctx2d.arc(rp.x * w, rp.y * h, radius, 0, Math.PI * 2);
          ctx2d.stroke();
          ctx2d.restore();
        }

        // Waveform Trace
        const grad = buildScopeGradient(ctx2d, w, stage, sec);
        const burstScale = 1 + state.tapBurst * 0.68 + state.kickPulse * 0.16;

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

          // Ghost harmonic trace at Stage 5+ (Reverb / LFO depth)
          if (stage >= 5) {
            ctx2d.save();
            ctx2d.strokeStyle = stage >= 9 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(192, 132, 252, 0.22)';
            ctx2d.lineWidth = Math.max(2, w * 0.003);
            ctx2d.beginPath();
            for (let i = 0; i < drawLen; i++) {
              const raw = (timeData[startIdx + i] - 128) / 128;
              const boosted = Math.max(-0.95, Math.min(0.95, raw * 1.95 * burstScale));
              const y = h / 2 + boosted * (h * 0.44);
              if (i === 0) ctx2d.moveTo(0, y);
              else ctx2d.lineTo(i * slice, y);
            }
            ctx2d.stroke();
            ctx2d.restore();
          }

          // Primary luminous waveform
          ctx2d.save();
          ctx2d.strokeStyle = grad;
          ctx2d.lineWidth = Math.max(2.6, (w / 320) * (1.2 + state.tapBurst * 0.45));
          ctx2d.lineJoin = 'round';
          ctx2d.lineCap = 'round';
          ctx2d.shadowColor = stage >= 6 ? 'rgba(192, 132, 252, 0.72)' : 'rgba(56, 189, 248, 0.72)';
          ctx2d.shadowBlur = 14 + stage * 1.4 + state.tapBurst * 16;

          ctx2d.beginPath();
          for (let i = 0; i < drawLen; i++) {
            const raw = (timeData[startIdx + i] - 128) / 128;
            // Subtle elastic wave ripple on tap
            const rippleWave =
              state.tapBurst > 0.01
                ? Math.sin((i / drawLen) * Math.PI * 6 + sec * 26) * state.tapBurst * 0.14
                : 0;
            const boosted = Math.max(-0.95, Math.min(0.95, (raw * 1.85 + rippleWave) * burstScale));
            const y = h / 2 + boosted * (h * 0.44);
            if (i === 0) ctx2d.moveTo(0, y);
            else ctx2d.lineTo(i * slice, y);
          }
          ctx2d.stroke();

          // Soft ambient fill beneath wave at Stage 1+
          if (stage >= 1) {
            ctx2d.shadowBlur = 0;
            ctx2d.lineTo(w, h / 2);
            ctx2d.lineTo(0, h / 2);
            ctx2d.closePath();
            ctx2d.fillStyle =
              stage >= 6 ? 'rgba(129, 140, 248, 0.09)' : 'rgba(52, 211, 153, 0.08)';
            ctx2d.fill();
          }
          ctx2d.restore();
        } else {
          // Serene idle sine wave preview before TAP / START
          ctx2d.save();
          ctx2d.strokeStyle = grad;
          ctx2d.lineWidth = Math.max(2.2, w * 0.003);
          ctx2d.beginPath();
          for (let x = 0; x <= w; x += 6) {
            const norm = x / w;
            const y = h / 2 + Math.sin(norm * Math.PI * 4 + sec * 2.2) * (h * 0.16);
            if (x === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          ctx2d.stroke();
          ctx2d.restore();
        }
      }

      // 3. LFO LED & cursor animation (Step 6)
      if (state.nodes.lfo) {
        const m = getDspMetrics();
        const phase = (Math.sin(sec * Math.PI * 2 * m.lfoRate) + 1) * 0.5;
        state.nodes.lfo.ledEl.style.opacity = String(0.25 + phase * 0.75);
        state.nodes.lfo.cursor.style.left = `${(10 + phase * 80).toFixed(1)}%`;

        // Also animate Filter meter subtly with LFO sweep when playing!
        if (state.nodes.filter && state.isPlaying) {
          const modNorm = Math.max(0.08, Math.min(0.95, m.filterCutoffNorm + (phase - 0.5) * m.lfoDepth * 0.45));
          state.nodes.filter.meterFill.style.width = `${Math.round(modNorm * 100)}%`;
        }
      }

      // 4. PingPong Delay L/R bounce animation (Step 7)
      if (state.nodes.delay && state.isPlaying) {
        const delayTimeSec = 60 / MASTER_BPM / 2;
        const beatPhase = Math.floor(sec / delayTimeSec) % 2;
        state.nodes.delay.leftDot.classList.toggle('active', beatPhase === 0);
        state.nodes.delay.rightDot.classList.toggle('active', beatPhase === 1);
      }

      // 5. Chord Progression Progress Bar (Step 3 / Step 9)
      if (state.nodes.synth?.progFill && (isStepUnlocked('progression') || isStepUnlocked('generative'))) {
        let ratio = 0;
        if (state.isPlaying && state.audioCtx) {
          const barSec = (60 / state.transport.bpm) * 4;
          const totalSec = BARS_PER_CHORD * barSec;
          const elapsed = Math.max(0, state.audioCtx.currentTime - state.transport.chordStartTime);
          ratio = Math.min(1, elapsed / totalSec);
        }
        state.nodes.synth.progFill.style.width = `${(ratio * 100).toFixed(1)}%`;
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);

    // Master Transport Lookahead Scheduler (25ms interval, 100ms lookahead)
    // Keeps Rhythm Pulse (Step 8) and Chord Progression (Step 3/9) sample-accurately locked!
    setInterval(() => {
      const ctx = state.audioCtx;
      if (!ctx || !state.audio) return;

      const tr = state.transport;
      if (!state.isPlaying) {
        tr.nextStepTime = ctx.currentTime + 0.05;
        return;
      }

      // Catch up cleanly after long background tab sleep
      if (tr.nextStepTime < ctx.currentTime - 0.25) {
        tr.nextStepTime = ctx.currentTime + 0.04;
      }

      const stepSec = 60 / tr.bpm / 2; // Eighth-note step (8 steps = 1 bar)
      while (tr.nextStepTime < ctx.currentTime + 0.1) {
        const stepTime = tr.nextStepTime;
        const stepInBar = tr.totalStep % 8;

        // 1) Trigger Rhythm Pulse when Step 8 is unlocked
        if (isStepUnlocked('rhythm')) {
          triggerRhythmStep(ctx, state.audio.rhythm, stepInBar, stepTime);
        }

        // 2) Switch Chord precisely on bar downbeat when Step 3 or 9 is unlocked
        if (isStepUnlocked('progression') || isStepUnlocked('generative')) {
          const chordSteps = BARS_PER_CHORD * 8;
          if (tr.stepsSinceChord >= chordSteps && stepInBar === 0) {
            tr.stepsSinceChord = 0;
            advanceChord(stepTime);
          }
          tr.stepsSinceChord += 1;
        }

        tr.nextStepTime += stepSec;
        tr.totalStep += 1;
      }
    }, 25);

    // Background-tab passive production fallback (when RAF is throttled)
    setInterval(() => {
      if (!state.isPlaying || !document.hidden) return;
      const now = performance.now();
      const dt = Math.min(5, Math.max(0, (now - state.lastFrameTs) / 1000));
      state.lastFrameTs = now;
      state.aether += getProductionPerSec() * dt;
      saveGame();
    }, 1000);
  }

  /* =====================================================================
     9. Audio Controls, Reset Save & Resize Observers
     ===================================================================== */

  function updateVolumeControlsUI() {
    dom.volumeSlider.value = String(state.volume);
    dom.muteBtn.classList.toggle('muted', state.muted);
    dom.muteBtn.setAttribute('aria-pressed', String(state.muted));
    dom.muteBtn.querySelector('.icon-vol-on').classList.toggle('hidden', state.muted);
    dom.muteBtn.querySelector('.icon-vol-off').classList.toggle('hidden', !state.muted);
  }

  dom.volumeSlider.addEventListener('input', () => {
    state.volume = parseFloat(dom.volumeSlider.value);
    if (state.volume > 0 && state.muted) {
      state.muted = false;
    }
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

  // Reset Save modal
  dom.resetBtn.addEventListener('click', () => {
    dom.resetModal.classList.remove('hidden');
  });

  dom.resetCancelBtn.addEventListener('click', () => {
    dom.resetModal.classList.add('hidden');
  });

  dom.resetModal.addEventListener('click', (e) => {
    if (e.target === dom.resetModal) {
      dom.resetModal.classList.add('hidden');
    }
  });

  dom.resetConfirmBtn.addEventListener('click', () => {
    dom.resetModal.classList.add('hidden');
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (_) {}

    state.aether = 0;
    state.levels = createEmptyLevels();
    state.currentChord = 'Cmaj9';
    state.currentOctave = 0;
    state.chordStepIndex = 0;
    state.tapCount = 0;
    state.tapBurst = 0;
    state.kickPulse = 0;
    state.ripples = [];
    state.orbs.forEach((o) => o.el?.remove());
    state.orbs = [];

    // Smoothly fade audio back to standby or reset to pure C3 sine
    if (state.audioCtx && state.audio) {
      const now = state.audioCtx.currentTime;
      const fade = state.audio.master.fadeGain.gain;
      fade.cancelScheduledValues(now);
      fade.setValueAtTime(fade.value, now);
      fade.linearRampToValueAtTime(0, now + 0.25);
      syncAudioToEvolution(true);
    }

    state.isPlaying = false;
    dom.audioStatusLed.classList.remove('active');

    buildBaseStageNodes();
    syncStageModules();
    resizeScopeCanvas();
    updateResourceUI();
    updateShopUI();
  });

  // Mouse wheel horizontal scroll on Evolution Dock for smooth desktop ergonomics
  dom.shopTrack.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        dom.shopTrack.scrollLeft += e.deltaY;
      }
    },
    { passive: true }
  );

  // Save on page hide / reload
  window.addEventListener('beforeunload', () => saveGame());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveGame();
  });

  // Responsive cable & scope canvas synchronization
  const resizeObserver = new ResizeObserver(() => {
    resizeScopeCanvas();
    renderCables();
  });
  resizeObserver.observe(dom.patchStage);
  resizeObserver.observe(dom.stageGrid);

  window.addEventListener('resize', () => {
    resizeScopeCanvas();
    requestCableStabilization(220);
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      resizeScopeCanvas();
      renderCables();
    });
  }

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
     10. Boot
     ===================================================================== */

  loadGame();
  updateVolumeControlsUI();
  buildBaseStageNodes();
  buildShopDock();
  syncStageModules();
  resizeScopeCanvas();
  updateResourceUI();
  updateShopUI();
  startMainLoops();
})();
