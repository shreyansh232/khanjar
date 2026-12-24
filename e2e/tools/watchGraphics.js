// Runs in the page before the game: adds up what WebGL has been asked to hold, and notes every slow frame with what the
// time went on. Works in any browser, because it counts what the game asks for and not what the driver reports.
(() => {
  const gl = WebGL2RenderingContext.prototype;
  const watch = window.__watch = { textures: new Map(), buffers: new Map(), renderbuffers: new Map(), frames: [], marks: {}, cost: {}, programs: 0 };
  const BYTES = {
    0x8229: 1, 0x822b: 2, 0x8058: 4, 0x8c43: 4, 0x8051: 3, 0x8c41: 3, 0x881a: 8, 0x881b: 6, 0x8814: 16, 0x822d: 2, 0x822f: 4, 0x822e: 4,
    0x8c3a: 4, 0x8059: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x8d62: 2, 0x8056: 2, 0x1908: 4, 0x1907: 3,
  };
  const bytesOf = (format) => BYTES[format] ?? (console.warn(`watchGraphics: format 0x${format.toString(16)} counted as 4 bytes`), 4);
  const bound = new Map(); // `${unit}:${target}` → texture
  let unit = 0x84c0;
  let renderbuffer = null;
  const vertexBuffers = new Map();
  const faceOf = (target) => (target >= 0x8515 && target <= 0x851a ? 0x8513 : target);
  const textureAt = (target) => bound.get(`${unit}:${faceOf(target)}`);
  const note = (texture, level, bytes, about) => {
    if (!texture) return;
    const t = watch.textures.get(texture) ?? { levels: new Map(), about };
    t.levels.set(level, bytes);
    t.about = about;
    watch.textures.set(texture, t);
  };
  /** Pictures handed over. The page keeps each one decoded beside the card's copy until it is closed or nobody holds it. */
  const pictures = [];
  const handed = new WeakSet();
  const hand = (...args) => {
    const picture = args.at(-1);
    if (!picture?.width || picture instanceof ImageData || handed.has(picture)) return;
    handed.add(picture);
    pictures.push(new WeakRef(picture));
  };
  const chain = (w, h, d, levels, bytes, deep) => {
    let sum = 0;
    for (let i = 0; i < levels; i++) sum += Math.max(1, w >> i) * Math.max(1, h >> i) * (deep ? Math.max(1, d >> i) : d) * bytes;
    return sum;
  };
  /** 4 x 4 blocks of 8 bytes (ETC1, ETC2 RGB, DXT1) or 16. */
  const blockBytes = (format) => ([0x8d64, 0x9274, 0x9275, 0x83f0, 0x83f1, 0x8c4c, 0x8c4d].includes(format) ? 8 : 16);
  const blocks = (w, h, d, levels, format) => {
    let sum = 0;
    for (let i = 0; i < levels; i++) sum += Math.ceil(Math.max(1, w >> i) / 4) * Math.ceil(Math.max(1, h >> i) / 4) * d * blockBytes(format);
    return sum;
  };
  const isBlocks = (f) => (f >= 0x83f0 && f <= 0x83f3) || (f >= 0x8c4c && f <= 0x8c4f) || (f >= 0x9270 && f <= 0x9279)
    || (f >= 0x8e8c && f <= 0x8e8f) || (f >= 0x93b0 && f <= 0x93dd) || f === 0x8d64;

  const before = {
    activeTexture(u) { unit = u; },
    bindTexture(target, t) { bound.set(`${unit}:${target}`, t); },
    texStorage2D(target, levels, f, w, h) {
      const faces = target === 0x8513 ? 6 : 1;
      note(textureAt(target), 'all', isBlocks(f) ? blocks(w, h, faces, levels, f) : chain(w, h, faces, levels, bytesOf(f)), { w, h, levels, f });
    },
    texStorage3D(target, levels, f, w, h, d) {
      note(textureAt(target), 'all', isBlocks(f) ? blocks(w, h, d, levels, f) : chain(w, h, d, levels, bytesOf(f), target === 0x806f), { w, h, d, levels, f });
    },
    texImage2D(target, level, f, ...rest) {
      const [w, h] = rest.length >= 6 ? rest : [rest.at(-1)?.width, rest.at(-1)?.height];
      note(textureAt(target), `${target}:${level}`, w * h * bytesOf(f), { w, h, levels: 1, f });
      hand(...rest);
    },
    texSubImage2D: hand,
    texImage3D(target, level, f, w, h, d) { note(textureAt(target), level, w * h * d * bytesOf(f), { w, h, d, levels: 1, f }); },
    compressedTexImage2D(target, level, f, w, h) { note(textureAt(target), `${target}:${level}`, blocks(w, h, 1, 1, f), { w, h, levels: level + 1, f }); },
    generateMipmap(target) {
      const t = watch.textures.get(textureAt(target));
      if (t && !t.levels.has('all')) t.levels.set('mips', [...t.levels.values()][0] / 3);
    },
    deleteTexture(t) { watch.textures.delete(t); },
    bindRenderbuffer(_, r) { renderbuffer = r; },
    renderbufferStorage(_, f, w, h) { watch.renderbuffers.set(renderbuffer, { bytes: w * h * bytesOf(f), w, h, samples: 1 }); },
    renderbufferStorageMultisample(_, n, f, w, h) { watch.renderbuffers.set(renderbuffer, { bytes: w * h * bytesOf(f) * Math.max(1, n), w, h, samples: n }); },
    deleteRenderbuffer(r) { watch.renderbuffers.delete(r); },
    bindBuffer(target, b) { vertexBuffers.set(target, b); },
    bufferData(target, data) { watch.buffers.set(vertexBuffers.get(target), typeof data === 'number' ? data : data?.byteLength ?? 0); },
    deleteBuffer(b) { watch.buffers.delete(b); },
    linkProgram() { watch.programs++; },
  };
  /** Calls that can hold up a frame, timed by what they are for. */
  const KIND = {
    texImage2D: 'upload', texSubImage2D: 'upload', texSubImage3D: 'upload', texImage3D: 'upload', compressedTexImage2D: 'upload',
    compressedTexSubImage2D: 'upload', texStorage2D: 'upload', generateMipmap: 'upload', bufferData: 'geometry', bufferSubData: 'geometry',
    compileShader: 'compile', linkProgram: 'compile', getProgramParameter: 'compile', getProgramInfoLog: 'compile', getShaderInfoLog: 'compile',
    getShaderParameter: 'compile', getActiveUniform: 'compile', getUniformLocation: 'compile', drawElements: 'draw', drawArrays: 'draw',
    drawElementsInstanced: 'draw', drawArraysInstanced: 'draw', readPixels: 'read', getError: 'read', finish: 'read',
  };
  for (const name of new Set([...Object.keys(before), ...Object.keys(KIND)])) {
    const real = gl[name];
    const [first, kind] = [before[name], KIND[name]];
    gl[name] = function watched(...args) {
      first?.(...args);
      if (!kind) return real.apply(this, args);
      const from = performance.now();
      const out = real.apply(this, args);
      watch.cost[kind] = (watch.cost[kind] ?? 0) + performance.now() - from;
      return out;
    };
  }

  watch.memory = () => {
    const mb = (n) => Math.round(n / 104857.6) / 10;
    const textures = [...watch.textures.values()].map((t) => ({ ...t.about, bytes: [...t.levels.values()].reduce((a, b) => a + b, 0) }));
    const sum = (list) => list.reduce((a, b) => a + b, 0);
    const screen = (t) => t.w >= innerWidth / 2 && t.levels === 1 && !t.d;
    return {
      textures: mb(sum(textures.map((t) => t.bytes))), count: textures.length, targets: mb(sum(textures.filter(screen).map((t) => t.bytes))),
      renderbuffers: mb(sum([...watch.renderbuffers.values()].map((r) => r.bytes))), buffers: mb(sum([...watch.buffers.values()])),
      largest: textures.sort((a, b) => b.bytes - a.bytes).slice(0, 24).map((t) => `${t.w}x${t.h}${t.d ? `x${t.d}` : ''}/${t.levels} 0x${t.f.toString(16)} ${mb(t.bytes)}`),
      programs: watch.programs,
    };
  };

  /** MB of decoded pictures still in the page, by kind. */
  watch.decoded = () => {
    const kinds = {};
    for (const ref of pictures) {
      const p = ref.deref();
      if (p?.width) kinds[p.constructor.name] = (kinds[p.constructor.name] ?? 0) + p.width * p.height * 4 / 2 ** 20;
    }
    return Object.fromEntries(Object.entries(kinds).map(([kind, mb]) => [kind, Math.round(mb)]));
  };

  /** The first moment each of these holds. */
  const moments = {
    title: () => document.querySelector('#start')?.getClientRects().length > 0,
    begin: () => { const b = document.querySelector('#start'); return b?.getClientRects().length > 0 && !b.disabled; },
    ready: () => document.body?.dataset.ready === 'true',
    prologue: () => window.__khanjar?.story?.playing === 'prologue',
    play: () => window.__khanjar?.mission?.state === 'stalk' && watch.marks.prologue !== undefined && !window.__khanjar.story.playing,
  };
  /** Every step of the title page's bar, and what the page said then: a player only sees that it lives by these. */
  watch.bar = [];
  const noteBar = () => {
    const share = Number(document.querySelector('.kh-readying')?.ariaValueNow ?? NaN);
    if (!Number.isNaN(share) && share !== watch.bar.at(-1)?.share) watch.bar.push({ at: Math.round(performance.now()), share, words: document.querySelector('.kh-status').textContent });
  };
  let last = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    for (const [name, holds] of Object.entries(moments)) if (watch.marks[name] === undefined && holds()) watch.marks[name] = Math.round(performance.now());
    noteBar();
    const ms = now - last;
    last = now;
    if (ms > 34 && watch.marks.title !== undefined) {
      const cost = Object.fromEntries(Object.entries(watch.cost).filter(([, v]) => v > 1).map(([k, v]) => [k, Math.round(v)]));
      watch.frames.push({ at: Math.round(now), ms: Math.round(ms), ...cost });
    }
    watch.cost = {};
  };
  requestAnimationFrame(tick);
})();
