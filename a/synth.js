(() => {
// Twenty small electronic voices, all in D major pentatonic (D E F# A B).
const SEMI = {C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
const hz = n => { const m = n.match(/^([A-G]#?)(\d)$/); return 440 * 2 ** ((SEMI[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
// soft percussion made of filtered air. f: [[time, Hz], ...] is where it sits and how it moves
const noises = new WeakMap();
const air = (c, out, t0, { t = 0, f = [[0, 800]], d = .1, a = .003, r = .08, g = .3, q = 1.2, trem, pan }) => {
  if (!noises.has(c)) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; noises.set(c, b); }
  const s = t0 + t, e = s + Math.max(a, d), stop = e + r + .1, n = c.createBufferSource(), bp = c.createBiquadFilter(), amp = c.createGain();
  n.buffer = noises.get(c); n.loop = true; bp.type = 'bandpass'; bp.Q.value = q;
  f.forEach(([ft, h], i) => i ? bp.frequency.exponentialRampToValueAtTime(h, s + ft) : bp.frequency.setValueAtTime(h, s));
  amp.gain.setValueAtTime(0, s); amp.gain.linearRampToValueAtTime(g, s + a); amp.gain.setValueAtTime(g, e); amp.gain.setTargetAtTime(0, e, r / 4);
  n.connect(bp).connect(amp); finish(c, amp, out, s, stop, trem, pan); n.start(s); n.stop(stop);
};
// shared ending of every sound: an optional flutter, then an optional move from left to right
const finish = (c, amp, out, s, stop, trem, pan) => {
  let last = amp;
  if (trem) { const tg = c.createGain(), w = c.createOscillator(), k = c.createGain(); tg.gain.value = 1 - trem[1] / 2; w.frequency.value = trem[0]; k.gain.value = trem[1] / 2; w.connect(k).connect(tg.gain); w.start(s); w.stop(stop); last.connect(tg); last = tg; }
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); pan.forEach(([pt, v], i) => i ? p.pan.linearRampToValueAtTime(v, s + pt) : p.pan.setValueAtTime(v, s)); last.connect(p); last = p; }
  last.connect(out);
};
// one voice. p: pitch, or [[time, pitch], ...] to glide; d: length; a/r: fade in and out; g: loudness
const voice = (c, out, t0, o) => {
  if (o.f) return air(c, out, t0, o);
  const { t = 0, p, d = .5, a = .01, r = .2, g = .3, type = 'sine', cut = 0, cutTo = 0, q = .7, vib, trem, sub = 0, detune = 0, pluck = false, pan } = o;
  const s = t0 + t, e = s + d, amp = c.createGain(), path = Array.isArray(p) ? p : [[0, p]];
  amp.gain.setValueAtTime(0, s);
  amp.gain.linearRampToValueAtTime(g, s + a);
  if (pluck) amp.gain.exponentialRampToValueAtTime(g * .001, e + r);
  else { amp.gain.setValueAtTime(g, Math.max(s + a, e)); amp.gain.setTargetAtTime(0, Math.max(s + a, e), r / 4); }
  const stop = e + r + .15;
  let node = amp;
  if (cut) {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q;
    f.frequency.setValueAtTime(cut, s); if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, e);
    f.connect(amp); node = f;
  }
  const osc = (mult, lvl, ty, det) => {
    const x = c.createOscillator(), l = c.createGain(); x.type = ty; x.detune.value = det; l.gain.value = lvl;
    path.forEach(([pt, n], i) => { const v = hz(n) * mult; i ? x.frequency.exponentialRampToValueAtTime(v, s + pt) : x.frequency.setValueAtTime(v, s); });
    if (vib) { const w = c.createOscillator(), k = c.createGain(); w.frequency.value = vib[0]; k.gain.value = vib[1]; w.connect(k).connect(x.detune); w.start(s); w.stop(stop); }
    x.connect(l).connect(node); x.start(s); x.stop(stop);
  };
  osc(1, 1, type, 0);
  if (detune) osc(1, .7, type, detune);
  if (sub) osc(.5, sub, 'sine', 0);
  finish(c, amp, out, s, stop, trem, pan);
};
// a bell-like note: a soft tone plus a quiet, quickly fading one above it
const bell = (v, t, p, g = .25, d = .5) => { v({ t, p, d, g, a: .004, r: .5, pluck: true }); const m = p.match(/^(.+)(\d)$/); v({ t, p: m[1] + (+m[2] + 1), d: d * .3, g: g * .25, a: .003, r: .2, pluck: true }); };
// a small wooden drum: a short tone that drops, with a touch of air on the front
const drum = (v, t, p, lo, g = .5, d = .16, pan) => { v({ t, p: [[0, p], [.06, lo]], d, a: .003, r: .2, g, pluck: true, pan }); v({ t, f: [[0, 900]], d: .008, r: .03, g: g * .35, pan }); };
const run = (notes, step, fn) => notes.forEach((n, i) => fn(n, i * step, i));

const SOUNDS = [
  ['Moon bat', 'moon_bat', 'a quick sparkle, one note left hanging', v => { run(['A5','B5','D6','B5','E6'], .07, (n, t) => bell(v, t, n, .16, .2)); bell(v, .46, 'F#6', .2, 1.2); }],
  ['Shaggy goat', 'shaggy_goat', 'one wobbly note that trips at the end', v => { v({ p: [[0,'A3'],[.12,'B3']], d: .75, type: 'triangle', cut: 1500, g: .42, a: .04, r: .12, vib: [8, 55] }); v({ t: .98, p: [[0,'B3'],[.1,'F#4']], d: .1, type: 'triangle', cut: 1800, g: .34, r: .25 }); }],
  ['Staring moth', 'staring_moth', 'dusty wings beating around a low, open chord', v => { v({ f: [[0,350],[.9,900],[2,300]], d: 1.5, a: .4, r: .7, g: .5, q: .9, trem: [10, 1], pan: [[0,-.5],[2,.5]] }); v({ t: .1, p: 'B3', d: 1.2, a: .6, r: 1, g: .24, type: 'triangle', cut: 900, trem: [5, .6] }); v({ t: .5, p: 'F#4', d: .9, a: .5, r: 1.1, g: .17, type: 'triangle', cut: 1100, trem: [5, .6] }); }],
  ['Crested peacock', 'crested_peacock', 'a rattle of feathers that opens into a chord', v => { for (let i = 0, t = 0; i < 13; i++) { v({ t, f: [[0, 1500 + i * 190]], d: .012, r: .05, g: .16 + i * .012, q: 2.5, pan: [[0, i % 2 ? .06 * i : -.06 * i]] }); t += .115 - i * .006; } run(['B3','F#4','A4','D5','E5'], .1, (n, t, i) => v({ t: t + .72, p: n, d: 1.1 - i * .1, a: .03, r: .9, g: .17, type: 'triangle', cut: 1500, pluck: true, pan: [[0, (i - 2) * .3]] })); }],
  ['Startled crow', 'startled_crow', 'a surprised jump up', v => { v({ p: [[0,'D4'],[.07,'D4'],[.2,'B4']], d: .24, type: 'sawtooth', cut: 500, cutTo: 2200, q: 4, g: .2, r: .15 }); v({ t: .52, p: 'A4', d: .07, type: 'sawtooth', cut: 1300, q: 3, g: .13, r: .25 }); }],
  ['Hollow owl', 'hollow_owl', 'two round, hollow tones', v => { v({ p: [[0,'F#3'],[.12,'A3']], d: .32, a: .06, r: .25, g: .5, sub: .2 }); v({ t: .62, p: [[0,'A3'],[.5,'F#3']], d: .65, a: .08, r: .7, g: .5, sub: .2 }); }],
  ['Red-eyed rabbit', 'red_eyed_rabbit', 'a held heartbeat, then a quick escape', v => { [[0,.6],[.19,.42],[.72,.6],[.91,.42]].forEach(([t, g]) => drum(v, t, 'D3', 'F#2', g, .16)); [1.42,1.53,1.62,1.7,1.77].forEach((t, i) => drum(v, t, 'B3', 'F#3', .4 - i * .065, .06, [[0, i * .2]])); }],
  ['Sleepy sloth', 'sleepy_sloth', 'a low note sliding slowly home', v => { v({ p: [[0,'A2'],[.5,'A2'],[1.9,'D2']], d: 2.1, a: .4, r: .9, type: 'sawtooth', detune: 7, cut: 520, cutTo: 200, g: .3, sub: .3 }); v({ t: 1.5, p: 'F#3', d: .7, a: .5, r: 1, g: .13 }); }],
  ['Night spider', 'night_spider', 'tiny glass notes stepping down', v => run(['F#6','E6','D6','B5','A5'], .21, (n, t, i) => bell(v, t + (i % 2) * .04, n, .17, .35))],
  ['Old baboon', 'old_baboon', 'a low, muttering phrase', v => run([['D3',.2],['E3',.12],['D3',.16],['B2',.55]], .24, ([n, d], t) => v({ t, p: n, d, a: .03, r: .2, type: 'sawtooth', cut: 620, q: 3, g: .34, vib: [6, 30] }))],
  ['Swinging gibbon', 'swinging_gibbon', 'one long swing down, up, and back again', v => { const swing = (t, d, hi, lo, end, g, dir) => { const pan = [[0, -.8 * dir], [d, .8 * dir]]; v({ t, p: [[0,hi],[d*.5,lo],[d,end]], d, a: d * .3, r: .16, g: g * .8, type: 'triangle', cut: 1300, pan }); v({ t, f: [[0,260],[d*.5,1000],[d,260]], d: d * .55, a: d * .45, r: d * .45, g: g * .75, q: 1, pan }); }; swing(0, .8, 'A4', 'B3', 'F#4', .5, 1); swing(.86, .8, 'F#4', 'B3', 'E4', .42, -1); swing(1.72, .75, 'E4', 'B3', 'D4', .28, 1); }],
  ['Wide-eyed chihuahua', 'wide_eyed_chihuahua', 'a tiny wooden shiver that freezes', v => { for (let i = 0; i < 11; i++) drum(v, i * .062, i % 3 ? 'F#4' : 'A4', 'E4', .17 + (i % 3 ? 0 : .13) + i * .008, .035); drum(v, .95, 'B3', 'F#3', .5, .1); v({ t: 1, p: 'F#3', d: .5, a: .12, r: .5, g: .16, type: 'triangle', cut: 700, trem: [15, .8] }); }],
  ['Hiding panther', 'hiding_panther', 'two padded steps and a deep, rolling growl', v => { drum(v, 0, 'B2', 'F#2', .55, .16); drum(v, .42, 'A2', 'E2', .5, .16); v({ t: .8, p: [[0,'B1'],[.6,'D2'],[1.7,'F#1']], d: 1.5, a: .5, r: .7, type: 'sawtooth', cut: 260, cutTo: 1000, q: 1.5, g: .34, detune: 11, sub: .4, trem: [23, .9] }); v({ t: .9, f: [[0,180],[.7,520],[1.6,160]], d: 1.1, a: .5, r: .7, g: .5, q: 1, trem: [23, .9] }); }],
  ['Watching bird', 'watching_bird', 'two clear notes, like a question', v => { v({ p: 'A5', d: .13, a: .015, g: .24, r: .12 }); v({ t: .24, p: [[0,'D6'],[.2,'F#6']], d: .26, a: .02, g: .22, r: .35 }); }],
  ['Mute parrot', 'mute_parrot', 'dry clicks, no melody', v => [[0,'A5'],[.13,'A5'],[.42,'E5'],[.55,'A5'],[.84,'D5']].forEach(([t, n]) => v({ t, p: n, d: .012, a: .001, r: .03, type: 'square', cut: 2600, q: 5, g: .3, pluck: true }))],
  ['Owl-eyed monkey', 'owl_eyed_monkey', 'a bubbly phrase that suddenly stops', v => [[0,'D4','F#4'],[.14,'E4','A4'],[.36,'F#4','B4'],[.47,'D4','F#4'],[.7,'A4','D5']].forEach(([t, x, y]) => v({ t, p: [[0,x],[.07,y]], d: .07, g: .38, r: .06 }))],
  ['Woolly rhino', 'woolly_rhino', 'two big, soft steps', v => [0, .6].forEach((t, i) => { v({ t, p: i ? [[0,'B2'],[.12,'D2']] : [[0,'D3'],[.12,'A2']], d: .32, a: .012, r: .45, g: .75, pluck: true }); v({ t, p: i ? 'D3' : 'A3', d: .2, a: .02, r: .3, type: 'triangle', cut: 420, g: .3, pluck: true }); })],
  ['Teenage schnauzer', 'teenage_schnauzer', 'a dry knock and a low, cool bass line', v => { [0,.36,.54].forEach((t, i) => v({ t, f: [[0, 1700]], d: .01, r: .04, g: i ? .3 : .5, q: 4 })); [[0,'B2','B2',.2],[.36,'D3','D3',.08],[.54,'E3','F#3',.24],[1.08,'A2','B2',.5]].forEach(([t, x, y, d]) => v({ t, p: [[0,x],[.09,y]], d, a: .008, r: .3, type: 'triangle', cut: 750, q: 2, g: .46, pluck: true })); }],
  ['Fancy cat', 'fancy_cat', 'a silky note curling upward', v => { v({ p: [[0,'E4'],[.25,'D4'],[.8,'B4'],[.95,'A4']], d: 1.15, a: .1, r: .6, type: 'triangle', cut: 1700, g: .36, vib: [5, 14] }); v({ t: .95, p: 'D5', d: .5, a: .12, r: .7, g: .13 }); }],
  ['Ghost antelope', 'ghost_antelope', 'light hooves crossing the dark, then gone', v => { [0,.13,.42,.55,.84,.97,1.26,1.39].forEach((t, i) => { const g = [.2,.28,.36,.42,.38,.28,.18,.1][i], pan = [[0, -.9 + i * .25]]; drum(v, t, i % 2 ? 'A3' : 'D4', i % 2 ? 'E3' : 'A3', g, .06, pan); }); v({ t: .55, p: 'B3', d: .9, a: .85, r: .35, g: .2, type: 'triangle', cut: 800, pan: [[0,-.3],[1,.6]] }); v({ t: .55, p: 'F#4', d: .9, a: .88, r: .35, g: .1, pan: [[0,-.3],[1,.6]] }); }],
];
// the shared room: a dark, deep hall, one soft echo and a safety limiter, so all twenty belong to the same place
const hall = c => {
  const n = Math.floor(c.sampleRate * 2.6), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (Math.random() * 2 - 1 - y) * (.32 - .26 * k); x[i] = y * (1 - k) ** 3 * Math.min(1, i / 600); } }
  return b;
};
const room = (c, dest = c.destination) => {
  const inp = c.createGain(), dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), lp = c.createBiquadFilter(), lim = c.createDynamicsCompressor(), cv = c.createConvolver(), far = c.createGain();
  dl.delayTime.value = .34; fb.gain.value = .3; wet.gain.value = .16; lp.type = 'lowpass'; lp.frequency.value = 1300;
  cv.buffer = hall(c); far.gain.value = .55;
  lim.threshold.value = -8; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .2;
  inp.connect(lim); inp.connect(dl); dl.connect(lp); lp.connect(fb).connect(dl); lp.connect(wet).connect(lim);
  inp.connect(cv).connect(far).connect(lim); lim.connect(dest);
  return inp;
};
// evens out the loudness between animals
const TRIM = { hollow_owl: .62, woolly_rhino: .8, shaggy_goat: .68, fancy_cat: .78, owl_eyed_monkey: .85, crested_peacock: 1.5, ghost_antelope: 1.3, night_spider: 1.5, startled_crow: 1.3, moon_bat: 1.2, mute_parrot: 1.4 };
const play = (c, out, i, at) => SOUNDS[i][3](o => voice(c, out, at, { ...o, g: (o.g ?? .3) * (TRIM[SOUNDS[i][1]] || 1) }));
// animalVoice(context, output, name): plays that animal's phrase once
const rooms = new Map();
window.animalVoice = (c, dest, name) => {
  const i = SOUNDS.findIndex(x => x[0] === name); if (i < 0) return;
  if (!rooms.has(c)) rooms.set(c, room(c, dest));
  play(c, rooms.get(c), i, c.currentTime + .03);
};
})();
