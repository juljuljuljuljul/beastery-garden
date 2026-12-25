(() => {
// Twenty small electronic voices, all in D major pentatonic (D E F# A B).
const SEMI = {C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
const hz = n => { const m = n.match(/^([A-G]#?)(\d)$/); return 440 * 2 ** ((SEMI[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
// soft percussion made of filtered air. f: [[time, Hz], ...] is where it sits and how it moves
const noises = new WeakMap();
const air = (c, out, t0, { t = 0, f = [[0, 800]], d = .1, a: a0 = .003, r = .08, g = .3, q = 1.2, trem, pan }) => {
  if (!noises.has(c)) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; noises.set(c, b); }
  const a = Math.max(a0, .012), s = t0 + t, e = s + Math.max(a, d), stop = e + r + .1, n = c.createBufferSource(), bp = c.createBiquadFilter(), amp = c.createGain();
  n.buffer = noises.get(c); n.loop = true; bp.type = 'bandpass'; bp.Q.value = q;
  f.forEach(([ft, h], i) => i ? bp.frequency.exponentialRampToValueAtTime(h, s + ft) : bp.frequency.setValueAtTime(h, s));
  amp.gain.setValueAtTime(0, s); amp.gain.linearRampToValueAtTime(g, s + a); amp.gain.setValueAtTime(g, e); amp.gain.setTargetAtTime(0, e, r / 4);
  n.connect(bp).connect(amp); finish(c, amp, out, s, stop, trem, pan); n.start(s); n.stop(stop);
};
// shared ending of every sound: an optional flutter, then an optional move from left to right
const finish = (c, amp, out, s, stop, trem, pan) => {
  let last = amp;
  if (trem) { const tg = c.createGain(), w = c.createOscillator(), k = c.createGain(); tg.gain.value = 1 - trem[1] / 2; w.frequency.setValueAtTime(trem[0], s); if (trem[2]) w.frequency.linearRampToValueAtTime(trem[2], stop); k.gain.value = trem[1] / 2; w.connect(k).connect(tg.gain); w.start(s); w.stop(stop); last.connect(tg); last = tg; }
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); pan.forEach(([pt, v], i) => i ? p.pan.linearRampToValueAtTime(v, s + pt) : p.pan.setValueAtTime(v, s)); last.connect(p); last = p; }
  last.connect(out);
};
// one voice. p: pitch, or [[time, pitch], ...] to glide; d: length; a/r: fade in and out; g: loudness
const voice = (c, out, t0, o) => {
  if (o.f) return air(c, out, t0, o);
  const { t = 0, p, d = .5, a: a0 = .01, r = .2, g = .3, type = 'sine', cut = 0, cutTo = 0, q = .7, vib, trem, sub = 0, detune = 0, pluck = false, pan } = o;
  const s = t0 + t, e = s + d, amp = c.createGain(), path = Array.isArray(p) ? p : [[0, p]], a = Math.max(a0, o.pluck ? .014 : .06); // nothing begins abruptly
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
const bell = (v, t, p, g = .25, d = .5, pan) => { v({ t, p, d, g, a: .004, r: .5, pluck: true, pan }); const m = p.match(/^(.+)(\d)$/); v({ t, p: m[1] + (+m[2] + 1), d: d * .3, g: g * .25, a: .003, r: .2, pluck: true, pan }); };
// a small wooden drum: a short tone that drops, with a touch of air on the front
const drum = (v, t, p, lo, g = .5, d = .16, pan) => { v({ t, p: [[0, p], [.06, lo]], d, a: .003, r: .2, g, pluck: true, pan }); v({ t, f: [[0, 900]], d: .008, r: .03, g: g * .35, pan }); };
const run = (notes, step, fn) => notes.forEach((n, i) => fn(n, i * step, i));

const SOUNDS = [
  ['Moon bat', 'moon_bat', 'leathery wings circling, then one low note hanging', v => { for (let i = 0; i < 9; i++) v({ t: i * .115, f: [[0, 700], [.07, 260]], d: .03, a: .02, r: .07, g: .8 + 1.3 * Math.sin((i + 1) / 10 * Math.PI), q: 1.1, pan: [[0, .85 * Math.sin(i / 8 * Math.PI * 2)]] }); v({ t: 1.1, p: [[0,'F#3'],[.25,'B3']], d: .45, a: .12, r: .9, g: .11, type: 'triangle', cut: 900 }); }],
  ['Shaggy goat', 'shaggy_goat', 'one wobbly note that trips at the end', v => { v({ p: [[0,'A3'],[.12,'B3']], d: .75, type: 'triangle', cut: 1500, g: .42, a: .04, r: .12, vib: [8, 55] }); v({ t: .98, p: [[0,'B3'],[.1,'F#4']], d: .1, type: 'triangle', cut: 1800, g: .34, r: .25 }); }],
  ['Staring moth', 'staring_moth', 'one soft note, fluttering', v => v({ p: 'F#4', d: .9, a: .5, r: 1, g: .26, type: 'triangle', cut: 1000, trem: [9, .7, 5] })],
  ['Crested peacock', 'crested_peacock', 'a rattle of feathers that opens into a chord', v => { for (let i = 0, t = 0; i < 13; i++) { v({ t, f: [[0, 1500 + i * 190]], d: .012, r: .05, g: .16 + i * .012, q: 2.5, pan: [[0, i % 2 ? .06 * i : -.06 * i]] }); t += .115 - i * .006; } run(['B3','F#4','A4','D5','E5'], .1, (n, t, i) => v({ t: t + .72, p: n, d: 1.1 - i * .1, a: .03, r: .9, g: .17, type: 'triangle', cut: 1500, pluck: true, pan: [[0, (i - 2) * .3]] })); }],
  ['Startled crow', 'startled_crow', 'a surprised jump up', v => { v({ p: [[0,'D4'],[.07,'D4'],[.2,'B4']], d: .24, type: 'sawtooth', cut: 500, cutTo: 2200, q: 4, g: .2, r: .15 }); v({ t: .52, p: 'A4', d: .07, type: 'sawtooth', cut: 1300, q: 3, g: .13, r: .25 }); }],
  ['Hollow owl', 'hollow_owl', 'hoo, hoo-hoo, hooo, from deep inside the tree', v => [[0,.26,.42],[.62,.1,.34],[.86,.12,.38],[1.24,.6,.46]].forEach(([t, d, g]) => { v({ t, p: [[0,'E3'],[.07,'F#3'],[d + .1,'E3']], d, a: .07, r: .22, g, sub: .25, vib: [5, 10] }); v({ t, p: 'F#4', d, a: .08, r: .18, g: g * .1 }); v({ t, f: [[0, 340]], d, a: .07, r: .2, g: g * .5, q: 5 }); })],
  ['Red-eyed rabbit', 'red_eyed_rabbit', 'three even hops and a soft landing', v => { [0,.44,.88].forEach((t, i) => { const pan = [[0, -.4 + i * .3]]; drum(v, t, 'B3', 'F#3', .34, .06, pan); drum(v, t + .11, 'F#3', 'B2', .5, .12, pan); }); drum(v, 1.32, 'D3', 'F#2', .55, .2, [[0, .4]]); }],
  ['Sleepy sloth', 'sleepy_sloth', 'a low note drifting slowly across and home', v => { v({ p: [[0,'A2'],[.5,'A2'],[1.9,'D2']], d: 2.1, a: .4, r: .9, type: 'sawtooth', detune: 7, cut: 520, cutTo: 200, g: .3, sub: .3, pan: [[0,-.8],[2.8,.8]] }); v({ t: 1.5, p: 'F#3', d: .7, a: .5, r: 1, g: .13, pan: [[0,.1],[1.5,.8]] }); }],
  ['Night spider', 'night_spider', 'tiny glass steps, left, right, left', v => run(['F#6','E6','D6','B5','A5'], .21, (n, t, i) => bell(v, t + (i % 2) * .04, n, .17, .35, [[0, (i % 2 ? .7 : -.7) * (1 - i * .12)]]))],
  ['Old baboon', 'old_baboon', 'a low, muttering phrase', v => run([['D3',.2],['E3',.12],['D3',.16],['B2',.55]], .24, ([n, d], t) => v({ t, p: n, d, a: .03, r: .2, type: 'sawtooth', cut: 620, q: 3, g: .34, vib: [6, 30] }))],
  ['Swinging gibbon', 'swinging_gibbon', 'two long, slow swings from side to side', v => { const swing = (t, d, hi, lo, end, g, dir) => { const pan = [[0, -.85 * dir], [d, .85 * dir]]; v({ t, p: [[0,hi],[d*.5,lo],[d,end]], d: d * .8, a: d * .4, r: d * .4, g: g * .8, type: 'triangle', cut: 1100, pan }); v({ t, f: [[0,240],[d*.5,800],[d,240]], d: d * .52, a: d * .46, r: d * .5, g: g * .7, q: 1, pan }); }; swing(0, 1.5, 'A4', 'B3', 'F#4', .5, 1); swing(1.6, 1.6, 'F#4', 'B3', 'D4', .42, -1); }],
  ['Wide-eyed chihuahua', 'wide_eyed_chihuahua', 'tiny feet racing from side to side', v => { for (let i = 0; i < 26; i++) { const k = i / 25, g = .2 + .1 * (i % 4 === 0) + .05 * (i % 2); drum(v, i * .066, ['B4','F#4','A4','F#4'][i % 4], 'E4', g, .035, [[0, -.85 * Math.cos(k * Math.PI * 3)]]); } drum(v, 1.98, 'B4', 'F#4', .3, .05, [[0, .5]]); }],
  ['Hiding panther', 'hiding_panther', 'a growl that slowly wakes up and settles', v => { const pan = [[0,-.25],[4,.25]]; v({ p: [[0,'B1'],[2.2,'D2'],[4.4,'F#1']], d: 2.9, a: 2, r: 1.8, type: 'sawtooth', cut: 170, cutTo: 560, g: .34, detune: 8, sub: .4, trem: [11, .7, 21], pan }); v({ t: .3, f: [[0,160],[2,380],[4,150]], d: 2.5, a: 1.9, r: 1.7, g: .3, q: 1, trem: [11, .7, 21], pan }); }],
  ['Watching bird', 'watching_bird', 'two clear notes, like a question', v => { v({ p: 'A5', d: .13, a: .015, g: .24, r: .12 }); v({ t: .24, p: [[0,'D6'],[.2,'F#6']], d: .26, a: .02, g: .22, r: .35 }); }],
  ['Mute parrot', 'mute_parrot', 'dry clicks, no melody', v => [[0,'A5'],[.13,'A5'],[.42,'E5'],[.55,'A5'],[.84,'D5']].forEach(([t, n]) => v({ t, p: n, d: .012, a: .001, r: .03, type: 'square', cut: 2600, q: 5, g: .3, pluck: true }))],
  ['Owl-eyed monkey', 'owl_eyed_monkey', 'a bubbly phrase that suddenly stops', v => [[0,'D4','F#4'],[.14,'E4','A4'],[.36,'F#4','B4'],[.47,'D4','F#4'],[.7,'A4','D5']].forEach(([t, x, y]) => v({ t, p: [[0,x],[.07,y]], d: .07, g: .38, r: .06 }))],
  ['Woolly rhino', 'woolly_rhino', 'two big, soft steps', v => [0, .6].forEach((t, i) => { v({ t, p: i ? [[0,'B2'],[.12,'D2']] : [[0,'D3'],[.12,'A2']], d: .32, a: .012, r: .45, g: .75, pluck: true }); v({ t, p: i ? 'D3' : 'A3', d: .2, a: .02, r: .3, type: 'triangle', cut: 420, g: .3, pluck: true }); })],
  ['Teenage schnauzer', 'teenage_schnauzer', 'a dry knock and a low, cool bass line', v => { [0,.36,.54].forEach((t, i) => v({ t, f: [[0, 1700]], d: .01, r: .04, g: i ? .3 : .5, q: 4 })); [[0,'B2','B2',.2],[.36,'D3','D3',.08],[.54,'E3','F#3',.24],[1.08,'A2','B2',.5]].forEach(([t, x, y, d]) => v({ t, p: [[0,x],[.09,y]], d, a: .008, r: .3, type: 'triangle', cut: 750, q: 2, g: .46, pluck: true })); }],
  ['Fancy cat', 'fancy_cat', 'a silky note curling upward', v => { v({ p: [[0,'E4'],[.25,'D4'],[.8,'B4'],[.95,'A4']], d: 1.15, a: .1, r: .6, type: 'triangle', cut: 1700, g: .36, vib: [5, 14] }); v({ t: .95, p: 'D5', d: .5, a: .12, r: .7, g: .13 }); }],
  ['Ghost antelope', 'ghost_antelope', 'light hooves crossing the dark, then gone', v => { [0,.13,.42,.55,.84,.97,1.26,1.39].forEach((t, i) => { const g = [.2,.28,.36,.42,.38,.28,.18,.1][i], pan = [[0, -.9 + i * .25]]; drum(v, t, i % 2 ? 'A3' : 'D4', i % 2 ? 'E3' : 'A3', g, .06, pan); }); v({ t: .55, p: 'B3', d: .9, a: .85, r: .35, g: .2, type: 'triangle', cut: 800, pan: [[0,-.3],[1,.6]] }); v({ t: .55, p: 'F#4', d: .9, a: .88, r: .35, g: .1, pan: [[0,-.3],[1,.6]] }); }],
];
// the shared space: only a hint of air around each sound, no echo, with the sharp top taken off
const hall = c => {
  const n = Math.floor(c.sampleRate * .7), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (Math.random() * 2 - 1 - y) * (.32 - .26 * k); x[i] = y * (1 - k) ** 3 * Math.min(1, i / 600); } }
  return b;
};
const room = (c, dest = c.destination) => {
  const inp = c.createGain(), soft = c.createBiquadFilter(), cv = c.createConvolver(), far = c.createGain();
  soft.type = 'lowpass'; soft.frequency.value = 2600; soft.Q.value = .4;
  cv.buffer = hall(c); far.gain.value = .22;
  inp.connect(soft).connect(dest); soft.connect(cv).connect(far).connect(dest);
  return inp;
};
// every animal at the same gentle level, a little above the garden's own background
const TRIM = { moon_bat: 0.45, shaggy_goat: 0.17, staring_moth: 0.29, crested_peacock: 0.48, startled_crow: 0.37, hollow_owl: 0.21, red_eyed_rabbit: 0.68, sleepy_sloth: 0.56, night_spider: 0.72, old_baboon: 0.32, swinging_gibbon: 0.22, wide_eyed_chihuahua: 0.5, hiding_panther: 0.6, watching_bird: 0.25, mute_parrot: 0.56, owl_eyed_monkey: 0.23, woolly_rhino: 0.28, teenage_schnauzer: 0.54, fancy_cat: 0.17, ghost_antelope: 0.47 };
const play = (c, out, i, at) => SOUNDS[i][3](o => voice(c, out, at, { ...o, g: (o.g ?? .3) * (TRIM[SOUNDS[i][1]] || 1) }));
// animalVoice(context, output, name): plays that animal's phrase once
const rooms = new Map();
window.animalVoice = (c, dest, name) => {
  const i = SOUNDS.findIndex(x => x[0] === name); if (i < 0) return;
  if (!rooms.has(c)) rooms.set(c, room(c, dest));
  play(c, rooms.get(c), i, c.currentTime + .03);
};
})();
