// The same recording and timestamp drive the caption in playback, scrubbing and export.
window.Caption = (() => {
  const hz = 60;
  const { smoothstep, lerp } = THREE.MathUtils;

  function analyze(buffer) {
    const { sampleRate, length, numberOfChannels } = buffer;
    const block = Math.round(sampleRate / hz);
    const frames = Math.ceil(length / block);
    const bands = [new Float32Array(frames + 1), new Float32Array(frames + 1), new Float32Array(frames + 1)];
    const pole = (f) => 1 - Math.exp((-2 * Math.PI * f) / sampleRate);
    const bass = pole(260),
      presence = pole(2400);
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      let low = 0,
        mid = 0;
      for (let i = 0; i < length; i++) {
        const s = data[i],
          k = Math.floor(i / block);
        low += bass * (s - low);
        mid += presence * (s - mid);
        bands[0][k] += low * low;
        bands[1][k] += (mid - low) ** 2;
        bands[2][k] += (s - mid) ** 2;
      }
    }
    // Compress the syllable peaks and let the fine strands respond faster than the body.
    bands.forEach((band, b) => {
      let level = 0;
      for (let i = 0; i < frames; i++) {
        const rms = Math.sqrt(band[i] / (block * numberOfChannels));
        const target = 1 - Math.exp(-[10, 18, 42][b] * rms);
        level = lerp(level, target, target > level ? 0.68 : 0.16 + 0.06 * b);
        band[i] = level;
      }
    });
    return (seconds) => {
      const frame = (seconds * sampleRate) / block,
        i = Math.floor(frame);
      if (i < 0 || i >= bands[0].length - 1) return [0, 0, 0];
      return bands.map((band) => lerp(band[i], band[i + 1], frame - i));
    };
  }

  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function roll(g, chars, y, size, cell, cursor, ice, orange, white) {
    const settled = Math.max(0, Math.floor(cursor));
    g.fillStyle = white;
    g.fillText(chars.slice(0, settled).join(''), 0, y);
    // Each column rolls through three candidates. Its target stays on the baseline once locked.
    for (let i = settled; i < chars.length && i < cursor + 9; i++) {
      const letter = chars[i];
      if (letter === ' ') continue;
      const progress = 1 - (i + 1 - cursor) / 10;
      const turn = 3 * progress,
        step = Math.floor(turn);
      const shift = smoothstep(turn - step, 0.16, 0.9) * size;
      const px = i * cell;
      const symbol = (n) => glyphs[(letter.codePointAt(0) + i * 13 + n * 7) % glyphs.length];
      g.save();
      g.beginPath();
      g.rect(px - 1, y - size * 0.77, cell + 2, size * 1.04);
      g.clip();
      g.globalAlpha *= smoothstep(progress, 0, 0.32);
      g.fillStyle = step === 2 ? orange : ice;
      g.fillText(symbol(step), px, y - shift);
      if (step === 2) g.fillStyle = white;
      g.fillText(step === 2 ? letter : symbol(step + 1), px, y + size - shift);
      g.restore();
    }
  }

  function introCaption(shot, t) {
    const { note, start, end } = shot;
    const greeting = note.indexOf('. ');
    if (greeting < 0) return shot;
    const mission = note.indexOf('. ', greeting + 2);
    const { connected, reveal, objective } = Dispatch.introTiming;
    const span = end - start;
    const welcome = start + span * (mission < 0 ? reveal : connected);
    if (t < welcome) return { note: note.slice(0, greeting + 1), start };
    if (mission < 0) return { note: note.slice(greeting + 2), start: welcome };
    const brief = start + span * objective;
    if (t < brief) return { note: note.slice(greeting + 2, mission + 1), start: welcome };
    return { note: note.slice(mission + 2), start: brief };
  }

  function draw(g, state, W, H, top, { ice, orange, white, ink }) {
    const { scene: shot, t } = state;
    const clip = shot.captionClip;
    const bands = clip?.signal ? clip.signal(t - clip.start) : [0, 0, 0];
    const span = shot.end - shot.start;
    const { note, start } = shot.type === 'intro' ? introCaption(shot, t) : shot;
    const elapsed = t - start;
    const tall = H > W;
    const h = tall ? 124 : 84,
      x = 52,
      y = top + 6;
    const cx = x + (tall ? 66 : 48),
      cy = y + h / 2;
    const divider = 2 * cx - x,
      left = divider + 22,
      right = W - 74;
    const chars = Array.from(note);
    const duration = Math.min(0.46 + chars.length * 0.015, 1.32, span * 0.38);
    const cursor = (chars.length + 9) * Math.min(1, elapsed / duration) - 9;

    g.save();
    g.fillStyle = ink + 'd6';
    g.fillRect(x, y, W - 2 * x, h);
    g.strokeStyle = ice + '55';
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, W - 2 * x - 1, h - 1);
    g.fillStyle = ice + '61';
    g.fillRect(divider, y + 13, 1, h - 26);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? x : W - x;
      for (const row of [-1, 1]) {
        const v = cy + (row * h) / 2;
        g.fillStyle = ice + 'b0';
        g.fillRect(edge, v, -side * 10, -row * 1.5);
        g.fillRect(edge, v, -side * 1.5, -row * 8);
      }
    }
    g.fillStyle = orange;
    g.fillRect(x, cy - 7, 3, 14);

    const size = tall ? 28 : 25;
    g.font = size + 'px DM,monospace';
    g.textAlign = 'left';
    const cell = g.measureText('M').width;
    let split = chars.length;
    if (g.measureText(note).width > right - left) {
      const center = Math.floor(chars.length / 2);
      for (let i = 0; i <= center * 0.48; i++) {
        if (chars[center + i] === ' ') {
          split = center + i;
          break;
        }
        if (chars[center - i] === ' ') {
          split = center - i;
          break;
        }
      }
      if (split === chars.length) split = center;
    }
    const rows =
      split === chars.length
        ? [chars]
        : [chars.slice(0, split), chars.slice(split + (chars[split] === ' ' ? 1 : 0))];
    const width = Math.max(...rows.map((row) => g.measureText(row.join('')).width));
    const scale = Math.min(1, (right - left) / width);
    // A short history of the same signal trails off to the left when space permits.
    if (!tall && clip?.signal && width < right - left - 170) {
      for (let i = 0; i < 36; i++) {
        const [low, mid, high] = clip.signal(t - clip.start - i / 30);
        const amplitude = 1 + 9 * low + 9 * mid + 6 * high;
        g.fillStyle = i === 0 ? orange : ice;
        g.globalAlpha = (1 - i / 36) * (0.35 + amplitude * 0.028);
        g.fillRect(right - i * 4, cy - amplitude, 1.8, amplitude * 2);
      }
      g.globalAlpha = 1;
    }
    g.translate(left, cy + size * 0.32);
    g.scale(scale, 1);
    if (shot.outgoing) g.globalAlpha *= smoothstep(shot.end - t, 0, Math.min(span * 0.16, 0.18));
    rows.forEach((row, i) => {
      const baseline = rows.length === 1 ? 0 : (i - 0.5) * size * 1.28;
      roll(g, row, baseline, size, cell, cursor - (i ? chars.length - row.length : 0), ice, orange, white);
    });
    g.restore();
    return { x: cx / W, y: 1 - cy / H, radius: (h * 0.49) / H, bands, ice };
  }

  return { analyze, draw };
})();
