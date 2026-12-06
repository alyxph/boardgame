export type GameCue =
  | 'pawn' | 'wall' | 'chip' | 'remove' | 'card' | 'paper' | 'tile' | 'draw' | 'pass'
  | 'dice' | 'cash' | 'jail'
  | 'question' | 'yes' | 'no' | 'sequence_ally' | 'sequence_enemy'
  | 'uno_call' | 'uno_penalty' | 'start' | 'win' | 'end';

const preferenceKey = 'meja-main-game-sound';

function readPreference() {
  try {
    return localStorage.getItem(preferenceKey) !== 'off';
  } catch {
    return true;
  }
}

let enabled = readPreference();
let context: AudioContext | undefined;
let output: GainNode | undefined;
let noise: AudioBuffer | undefined;
let resuming: Promise<void> | undefined;
const listeners = new Set<() => void>();

export const getSoundEnabled = () => enabled;

export function subscribeToSound(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setSoundEnabled(next: boolean) {
  enabled = next;
  try {
    localStorage.setItem(preferenceKey, next ? 'on' : 'off');
  } catch {
    // Keep the preference in memory when storage is blocked.
  }
  if (output && context) {
    output.gain.setValueAtTime(next ? .48 : 0, context.currentTime);
  }
  listeners.forEach((listener) => listener());
  if (next) {
    unlockGameAudio();
    playGameCues(['chip']);
  }
}

// Invoke from a user gesture. Browsers may block audio until the first tap or keypress.
export function unlockGameAudio() {
  if (!enabled) return;
  try {
    if (!context) {
      const Audio = window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      output = context.createGain();
      output.gain.value = .48;
      output.connect(context.destination);
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .16), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state !== 'running' && !resuming) {
      resuming = context.resume().catch(() => {}).finally(() => { resuming = undefined; });
    }
  } catch {
    // The game remains playable on devices where Web Audio is unavailable.
  }
}

type Resonance = { pitch: number; decay: number };
const taps = {
  pawn: { pitch: 285, decay: .07, texture: 920, force: .44 },
  wall: { pitch: 156, decay: .12, texture: 680, force: .78 },
  chip: { pitch: 545, decay: .06, texture: 1720, force: .46 },
  remove: { pitch: 395, decay: .045, texture: 2320, force: .32 },
  card: { pitch: 310, decay: .042, texture: 3050, force: .22 },
  tile: { pitch: 685, decay: .09, texture: 2300, force: .55 },
  draw: { pitch: 250, decay: .042, texture: 1210, force: .25 },
  pass: { pitch: 215, decay: .055, texture: 680, force: .22 },
  dice: { pitch: 480, decay: .05, texture: 2100, force: .38 },
} satisfies Partial<Record<GameCue, Resonance & { texture: number; force: number }>>;

const notes = {
  question: { pitches: [622, 740], duration: .09, interval: .065, level: .085 },
  yes: { pitches: [659, 880], duration: .11, interval: .07, level: .09 },
  no: { pitches: [587, 440], duration: .10, interval: .07, level: .09 },
  sequence_ally: { pitches: [587, 740, 880, 1175], duration: .17, interval: .065, level: .12 },
  sequence_enemy: { pitches: [523, 466, 392], duration: .15, interval: .08, level: .11 },
  uno_call: { pitches: [659, 880, 1047], duration: .14, interval: .055, level: .12 },
  uno_penalty: { pitches: [440, 370, 311], duration: .14, interval: .075, level: .11 },
  cash: { pitches: [659, 988], duration: .12, interval: .055, level: .10 },
  jail: { pitches: [330, 294, 247], duration: .16, interval: .085, level: .11 },
  start: { pitches: [392, 523, 659], duration: .14, interval: .08, level: .11 },
  win: { pitches: [523, 659, 784, 1047], duration: .24, interval: .085, level: .12 },
  end: { pitches: [587, 494, 392], duration: .18, interval: .105, level: .095 },
} satisfies Partial<Record<GameCue, { pitches: number[]; duration: number; interval: number; level: number }>>;

function envelope(ctx: AudioContext, time: number, duration: number, peak: number, attack = .004) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  return gain;
}

function tone(ctx: AudioContext, target: AudioNode, time: number, pitch: number, decay: number, level: number, falls = false) {
  const osc = ctx.createOscillator();
  osc.type = falls ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(pitch, time);
  if (falls) osc.frequency.exponentialRampToValueAtTime(pitch * .68, time + decay);
  const gain = envelope(ctx, time, decay, level, falls ? .003 : .012);
  osc.connect(gain).connect(target);
  osc.start(time);
  osc.stop(time + decay);
  osc.onended = () => { osc.disconnect(); gain.disconnect(); };
}

function noiseBurst(
  ctx: AudioContext,
  target: AudioNode,
  time: number,
  duration: number,
  level: number,
  frequency: number,
  endFrequency = frequency,
) {
  if (!noise) return;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, time);
  if (frequency !== endFrequency) {
    filter.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
  }
  filter.Q.value = 1;
  const grain = envelope(ctx, time, duration, level, .002);
  source.connect(filter).connect(grain).connect(target);
  source.start(time);
  source.stop(time + duration);
  source.onended = () => { source.disconnect(); filter.disconnect(); grain.disconnect(); };
}

function tap(ctx: AudioContext, target: AudioNode, time: number, profile: (typeof taps)[keyof typeof taps]) {
  const { pitch, decay, texture, force } = profile;
  noiseBurst(ctx, target, time, Math.min(.07, decay), .19 * force, texture);
  tone(ctx, target, time, pitch, decay, .20 * force, true);
  tone(ctx, target, time, pitch * 2.43, decay * .62, .075 * force, true);
}

function scheduleCues(cues: readonly GameCue[]) {
  if (!enabled || !context || !output || context.state !== 'running' || document.hidden) return;
  const ctx = context;
  const target = output;
  let time = ctx.currentTime + .009;
  for (const cue of cues) {
    if (cue === 'paper') {
      // Two brief, unpitched layers mimic the edge and slide of a card.
      noiseBurst(ctx, target, time, .023, .18, 4900, 2900);
      noiseBurst(ctx, target, time + .012, .079, .12, 2400, 1100);
      time += .095;
    } else if (cue in taps) {
      const impact = taps[cue as keyof typeof taps];
      if (cue === 'pawn') tap(ctx, target, time, { ...impact, force: impact.force * .35 });
      tap(ctx, target, time + (cue === 'pawn' ? .042 : 0), impact);
      time += cue === 'pawn' ? .17 : .14;
    } else {
      const { pitches, duration, interval, level } = notes[cue as keyof typeof notes];
      pitches.forEach((pitch, i) => tone(ctx, target, time + i * interval, pitch, duration, level));
      time += (pitches.length - 1) * interval + duration;
    }
  }
}

export function playGameCues(cues: readonly GameCue[]) {
  if (!cues.length || !enabled || !context) return;
  if (context.state === 'running') scheduleCues(cues);
  else if (resuming) void resuming.then(() => scheduleCues(cues));
}
