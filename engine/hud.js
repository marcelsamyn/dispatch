// All graphics use the shot clock, including fades, lock-on and the chapter strip.
function drawHud(g, state, portrait, visible, target, profile, places, { ice, orange, ink, white }, photo, chart, bearing) {
  const { scene: shot, t, u, point, elevation } = state;
  let orb;
  const W = portrait ? 810 : 1280,
    H = portrait ? 1440 : 800;
  const elapsed = t - shot.start;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const settle = (x) => 1 - (1 - clamp(x)) ** 4;
  const ramp = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const span = shot.end - shot.start;
  const intro = Math.min(span * 0.3, shot.incoming?.after || 0.38);
  const outro = Math.min(span * 0.32, shot.outgoing?.before || 0.35);
  const enter = ramp(elapsed / intro);
  const exit = shot.outgoing ? ramp(1 - (shot.end - t) / outro) : 0;
  const opacity = enter * (1 - exit);
  const fix = ['globe', 'station'].includes(shot.type) ? shot.stops[0] : null;
  const lock = fix ? ramp(elapsed / (fix - shot.start)) : enter;
  const flicker = shot.index === 0 && elapsed < 0.37 && [1, 4, 7].includes(Math.floor(elapsed * 24));
  const pad = (n) => String(n).padStart(2, '0');
  const top = portrait ? 108 : 59,
    base = H - (portrait ? 184 : 136);
  const title = shot.type === 'title';
  const text = (str, x, y, size, color = white, font = 'DM', align = 'left', max = W - 104) => {
    g.font = size + 'px ' + font + ',monospace';
    g.textAlign = align;
    g.fillStyle = color;
    g.fillText(str, x, y, max);
  };
  const rect = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const line = (x, y, a, b, color, width = 1) => {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(a, b);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  };
  g.setTransform(g.canvas.width / W, 0, 0, g.canvas.height / H, 0, 0);
  g.clearRect(0, 0, W, H);
  const briefing = shot.type === 'intro';
  if (visible && !briefing) {
    const fade = g.createLinearGradient(0, 0, 0, H);
    for (const [stop, alpha] of [
      [0, 'ed'],
      [0.27, '08'],
      [0.6, '00'],
      [0.89, 'dd'],
      [1, 'fa']
    ])
      fade.addColorStop(stop, ink + alpha);
    rect(0, 0, W, H, fade);
  }
  if (chart) {
    g.save();
    g.globalAlpha = opacity;
    chart(g, state, {ice, orange, white, ink});
    g.restore();
  }
  if (visible && briefing) {
    g.save();
    Intro.draw(g, state, W, H, opacity, target, { ice, orange, white, ink }, line);
    g.restore();
    if (shot.note) orb = Caption.draw(g, state, W, H, base, { ice, orange, white, ink });
  } else if (visible) {
    g.globalAlpha = opacity;
    if (!title && !chart) {
      const shade = g.createRadialGradient(64, top + 80, 0, 64, top + 80, portrait ? 590 : 550);
      shade.addColorStop(0, ink + 'ed');
      shade.addColorStop(1, ink + '00');
      rect(0, 0, W, H, shade);
    }

    const zoom = Dispatch.zoom(shot, u);
    if (title) {
      const spacing = 61 + zoom * 7;
      for (let i = -12; i <= 12; i++) {
        const x = W / 2 + i * spacing,
          y = H / 2 + i * spacing;
        line(x, 0, x, H, ice + '0b');
        line(0, y, W, y, ice + '0b');
        for (let j = -12; j <= 12; j += 2) {
          const cy = H / 2 + j * spacing;
          line(x - 3, cy, x + 3, cy, ice + '22');
          line(x, cy - 3, x, cy + 3, ice + '22');
        }
      }
      g.save();
      g.translate(W / 2, H / 2);
      g.rotate(0.21 * zoom);
      for (let i = 0; i < 180; i++) {
        const r = 262 + zoom * 16;
        line(r, 0, r + (i % 5 ? 4 : 13), 0, i % 15 ? ice + '28' : orange + '70');
        g.rotate(Math.PI / 90);
      }
      g.restore();
    }
    const mapFade =
      !state.join?.incoming && ['rise', 'dive', 'rail'].includes(state.join?.kind)
        ? ramp(1 - state.join.phase * 3)
        : 1;
    g.globalAlpha *= mapFade;
    const labels = [];
    for (const { screen, label, endpoint, hidden } of places) {
      if (hidden) continue;
      const x = ((screen.x + 1) * W) / 2,
        y = ((1 - screen.y) * H) / 2;
      if (endpoint != null) {
        if (x < 0 || x > W || y < 0 || y > H || screen.z > 1) continue;
        const active = endpoint === 0 ? u === 0 : u === 1;
        const tint = active ? orange : ice;
        const name = (endpoint ? '02   ' : '01   ') + label.toUpperCase();
        const width = Math.min(228, name.length * 11 + 23);
        // Keep each label on the same side of its marker throughout the orbit.
        let dx = portrait ? [0, -116][endpoint] : [163, 0][endpoint];
        if (shot.details) dx = (endpoint ? 1 : -1) * (portrait ? -137 : 78);
        const left = Math.max(51, Math.min(W - width - 51, x + dx - width / 2));
        const x0 = left + width / 2;
        const minY = shot.details ? (portrait ? 511 : 275) : 0;
        const y0 = Math.max(minY, y - (portrait ? 92 : endpoint ? 85 : 50));
        line(x, y, x0, y0, tint, 1.7);
        rect(x - 5, y - 5, 10, 10, tint);
        rect(left, y0 - 17, width, 34, active ? tint : ink + 'ee');
        line(left, y0 - 17, left + width, y0 - 17, tint, 2);
        text(name, left + 10, y0 + 6, 18, active ? ink : white, 'DM', 'left', width - 19);
        labels.push([left - 20, left + width + 20, y0]);
        continue;
      }
      const w = Math.min(180, label.length * 9 + 16);
      if (
        screen.z > 1 ||
        (target &&
          Math.abs(x - ((1 + target.x) * W) / 2) < 110 &&
          Math.abs(y - ((1 - target.y) * H) / 2) < 73) ||
        shot.endpoints?.some((name) => name.toLowerCase() === label.toLowerCase()) ||
        x < 55 ||
        x + w > W - 50 ||
        y < top + 50 ||
        y > base - 116 ||
        (y < top + 190 && x < 562) ||
        (Math.abs(x - W / 2) < 185 && Math.abs(y - H / 2) < 110) ||
        labels.some(([l, r, b]) => x < r && x + w > l && Math.abs(y - b) < 32)
      )
        continue;
      labels.push([x, x + w, y]);
      rect(x - 3, y - 3, 6, 6, ice);
      g.save();
      g.shadowColor = ink;
      g.shadowBlur = 5;
      text(label.toUpperCase(), x + 10, y + 5, 15, white + 'dc', 'DM', 'left', w - 10);
      g.restore();
    }

    g.globalAlpha = 1;
    // Registration marks and a graduated edge scale.
    for (const x of [25, W - 25]) {
      const sign = x < W / 2 ? 1 : -1;
      const travel = (shot.dialBase + state.step) % 8;
      line(x - sign * 6, H / 2, x + sign * (21 + 8 * state.snap), H / 2, orange, 2);
      for (let i = -16; i <= 16 + travel; i++) {
        if (Math.abs(i - travel) > 16) continue;
        const y = H / 2 + (i - travel) * (portrait ? 20 : 11);
        const length = i % 4 === 0 ? 15 : i % 2 === 0 ? 8 : 4;
        line(x, y, x + sign * length, y, i === travel ? orange : ice + (i % 4 === 0 ? 'c5' : '73'));
        if (i % 8 === 0) rect(x + sign * 18 - 1, y - 1, 2, 2, ice);
      }
      for (const y of [top - 19, base + 32]) {
        line(x - 5, y, x + 5, y, ice + 'ac');
        line(x, y - 5, x, y + 5, ice + 'ac');
      }
    }
    const timer = Math.floor(t * 24);
    const codeWidth = portrait && bearing != null ? 145 : W - 104;
    text(shot.code + '   /', 52, top, 18, white, 'DM', 'left', codeWidth - 32);
    g.globalAlpha = opacity;
    text(' '.repeat(shot.code.length + 6) + pad(shot.index + 1), 52, top, 18, white, 'DM', 'left', codeWidth);
    if (shot.localTime) {
      const stamp = state.localTime;
      const date =
        stamp.slice(8, 10) +
        ' ' +
        ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][
          Number(stamp.slice(5, 7)) - 1
        ] +
        ' ' +
        stamp.slice(0, 4);
      text(date + '  /  ' + stamp.slice(11, 16), W - 52, top, 19, white, 'DM', 'right');
      text(
        (shot.sampleItinerary ? 'SAMPLE   /   ' : '') + 'UTC' + stamp.slice(19),
        W - 52,
        top + 24,
        14,
        ice,
        'DM',
        'right'
      );
    } else
      text(
        pad(Math.floor(t / 60)) + ' : ' + pad(Math.floor(t) % 60) + ' : ' + pad(timer % 24),
        W - 52,
        top,
        17,
        ice,
        'DM',
        'right'
      );
    if (shot.type === 'globe' && places.length) {
      const ref = shot.localTime || new Date(DispatchData.orbits.fetchedAt).toISOString();
      text(
        'SGP4   /   EST.   ' +
          new Date(ref)
            .toISOString()
            .slice(shot.localTime ? 11 : 0, 16)
            .replace('T', ' ') +
          ' UTC',
        W - 52,
        base - 23,
        16,
        ice,
        'DM',
        'right'
      );
    }
    g.globalAlpha = 1;
    const mark = (shot.dialBase + state.step) % 31;
    for (let i = 0; i < 31; i++) {
      const x = W / 2 + (i - 15) * 9;
      rect(
        x,
        top - 11,
        2,
        i === mark ? 12 + 5 * state.snap : i % 5 ? 5 : 11,
        i === mark ? orange : ice + '80'
      );
    }
    g.globalAlpha = opacity * mapFade;
    if (bearing != null) {
      g.save();
      g.translate(portrait ? 233 : 280, top - 6);
      g.globalAlpha *= 0.85;
      g.shadowColor = ink;
      g.shadowBlur = 3;
      for (const [label, angle, color] of [['N', bearing, orange], ['S', bearing + Math.PI, white]]) {
        g.save();
        g.rotate(angle);
        g.beginPath();
        g.moveTo(-3, 0);
        g.lineTo(0, -12);
        g.lineTo(3, 0);
        g.fillStyle = color;
        g.fill();
        g.restore();
        text(label, 21 * Math.sin(angle), 5 - 21 * Math.cos(angle), 15, color, 'DM', 'center');
      }
      g.restore();
    }
    if (target && Math.abs(target.x) < 1 && Math.abs(target.y) < 1) {
      const x = ((target.x + 1) * W) / 2,
        y = ((1 - target.y) * H) / 2;
      const release = shot.travel ? settle((t - shot.travel.arrive - 0.35) / 1.2) : 0;
      const r = 37 + (1 - lock) * 53 - 3 * state.snap - 14 * release;
      g.save();
      g.globalAlpha *= 1 - 0.87 * release;
      g.translate(x, y);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
      glow.addColorStop(0, orange + '52');
      glow.addColorStop(1, orange + '00');
      rect(-2 * r, -2 * r, 4 * r, 4 * r, glow);
      for (let i = 0; i < 4; i++) {
        line(r - 13, r, r, r, orange, 2.4);
        line(r, r - 13, r, r, orange, 2.4);
        line(7, 0, r - 10, 0, white + 'a0');
        line(r + 5, 0, r + 22, 0, orange, 2);
        line(r + 26, -3, r + 26, 3, white);
        g.rotate(Math.PI / 2);
      }
      g.rotate((Math.PI / 40) * state.step);
      for (let i = 0; i < 80; i++) {
        line(r * 0.75, 0, r * 0.75 + (i % 5 ? 2 : 6), 0, i % 5 ? white + '99' : white);
        g.rotate(Math.PI / 40);
      }
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(0, 0, r * 0.62, i * 2.094, i * 2.094 + 1.31);
        g.strokeStyle = orange;
        g.lineWidth = 1.5;
        g.stroke();
      }
      rect(-3, -3, 6, 6, white);
      g.restore();
      const tag = shot.travel
        ? null
        : shot.type === 'station'
          ? 'RAIL'
          : shot.type === 'globe'
            ? 'FIX  ' + pad(shot.index + 1)
            : Number.isFinite(elevation)
              ? Math.round(elevation) + ' M'
              : null;
      if (tag && !photo && (!fix || t >= fix) && lock && x < W - 227 && y > top + 130 && y < base - 70) {
        const tx = x + 92,
          ty = y - 80;
        line(x + r, y - r, tx, ty, white + 'b5');
        const w = tag.length * 9.7 + 20;
        rect(tx, ty - 22, w * lock, 26, flicker ? white : orange);
        if (lock > 0.85) text(tag, tx + 9, ty - 3, 16, ink);
      }
    }

    g.globalAlpha = opacity;
    g.save();
    if (flicker) g.globalAlpha *= 0.7;
    if (title) {
      const y = H / 2;
      text((shot.label || '').toUpperCase(), W / 2, y - 96, 24, orange, 'DM', 'center');
      g.translate(W / 2, y);
      g.scale(1.13 - 0.13 * enter, 1.13 - 0.13 * enter);
      text(shot.title, 0, 72, 187, white, 'Bebas', 'center', W - 120);
      rect(-W * 0.2, 112, W * 0.4 * enter, 3, orange);
    } else {
      const y = top + (portrait ? 87 : 61);
      g.translate(0, 13 * (1 - enter - exit));
      rect(52, y - 15, 23, 15, orange);
      text((shot.label || shot.type).toUpperCase(), 86, y, 19, orange, 'DM', 'left', W - 139);
      text(shot.title, 49, y + 82, 88, white, 'Bebas', 'left', portrait ? W - 98 : 504);
      rect(52, y + 101, 47 * enter, 3, orange);
      for (let i = 0; i < 7; i++) line(110 + i * 6, y + 104, 114 + i * 6, y + 98, white + '87');
    }
    g.restore();
    if (shot.details) {
      // Keep the entire route clear. Other shots use the space beneath the title.
      const beside = shot.travel && !portrait;
      const x = beside ? W - 526 : 52;
      const y = top + (beside ? 52 : portrait ? 218 : 188);
      const width = portrait ? W - 104 : 474;
      const spacing = portrait ? 36 : 31;
      const height = spacing * shot.details.length + 14;
      g.save();
      g.globalAlpha *= ramp((elapsed - 0.12) / Math.min(0.38, span * 0.2));
      rect(x, y, width, height, ink + 'dd');
      line(x, y, x + width, y, ice + '78');
      rect(x, y, 3, height, orange);
      shot.details.forEach((detail, i) => {
        const baseline = y + 7 + (i + 0.7) * spacing;
        text(detail, x + 17, baseline, portrait ? 25 : 20, i ? white : ice, 'DM', 'left', width - 32);
      });
      g.restore();
    }
    if (photo) {
      // Keep the station visible while the map camera moves underneath the photograph.
      const w = portrait ? W - 136 : 484;
      const h = Math.min((w * photo.height) / photo.width, portrait ? 390 : 354);
      const x = W - w - (portrait ? 68 : 52);
      const y = portrait ? base - h - 92 : top + 97;
      const reveal = ramp(elapsed / Math.min(0.62, span * 0.24));
      g.save();
      g.beginPath();
      g.rect(x - 6, y - 6, (w + 12) * reveal, h + 12);
      g.clip();
      rect(x - 6, y - 6, w + 12, h + 12, ink + 'ed');
      const scale = Math.max(w / photo.width, h / photo.height) * (1 + 0.045 * state.progress);
      g.drawImage(
        photo,
        (photo.width - w / scale) / 2,
        (photo.height - h / scale) / 2,
        w / scale,
        h / scale,
        x,
        y,
        w,
        h
      );
      line(x, y, x + w, y, ice, 2);
      line(x + w * reveal, y, x + w * reveal, y + h, orange, 3);
      rect(x, y, 30, 4, orange);
      g.restore();
    }
    if (point) {
      const [x, y] = point;
      const coord =
        Math.abs(y).toFixed(4) +
        (y < 0 ? '° S' : '° N') +
        '   ' +
        Math.abs(x).toFixed(4) +
        (x < 0 ? '° W' : '° E');
      text(coord, 52, base - 22, 19, ice);
      if (Number.isFinite(elevation))
        text('ELEV   ' + Math.round(elevation) + ' M', 52, base - 51, 18, white);
    }
    if (shot.type === 'train' && !chart) {
      const travel = state.step;
      const y = base - 59;
      line(W - 363, y, W - 55, y, ice + '96', 2);
      for (let i = 0; i < Dispatch.railPasses; i++) {
        const x = W - 363 + (308 * (i + 0.5)) / Dispatch.railPasses;
        const flash = i === travel - 1 ? state.snap : 0;
        rect(x - 1, y - 6 - flash * 13, 3, 12 + flash * 26, i + 0.5 > travel ? ice : orange);
      }
      rect(W - 368 + (Math.max(0, travel - 0.5) * 308) / Dispatch.railPasses, y - 5, 10, 10, orange);
    }
    if (shot.arriveAt && !chart) {
      const time = shot.localTime.slice(11, 16) + '  →  ' + shot.arriveAt.slice(11, 16);
      text(time, W - 52, base - (portrait ? 194 : 100), 19, u === 1 ? orange : white, 'DM', 'right');
    }
    if (profile) {
      const lo = profile.reduce((a, b) => Math.min(a, b)),
        hi = profile.reduce((a, b) => Math.max(a, b));
      const x0 = portrait ? 52 : 689,
        y = base - (portrait ? 109 : 20),
        width = W - 52 - x0;
      const cursor = x0 + u * width;
      for (let i = 0; i <= width; i += 2) {
        const v = profile[Math.round((i / width) * (profile.length - 1))];
        rect(x0 + i, y, 1.4, -5 - (51 * (v - lo)) / (hi - lo || 1), x0 + i <= cursor ? orange : ice + 'ab');
      }
      line(cursor, y + 4, cursor, y - 67, white, 2);
      rect(cursor - 3, y - 69, 7, 5, white);
    }
    g.globalAlpha = 1;
    if (shot.note) orb = Caption.draw(g, state, W, H, base, { ice, orange, white, ink });
    line(52, base, W - 52, base, ice + '68');
    rect(52, base - 1, (W - 104) * state.fraction, 2, orange);
    for (const at of state.chapters) rect(52 + at * (W - 104), base - 4, 2, 9, white + 'ad');
  }
  const map = shot.city || state.join?.other.scene.city;
  if (map) {
    rect(0, H - 40, W, 40, ink + 'c8');
    text(
      map.credit || 'OpenFreeMap • © OpenMapTiles • © OpenStreetMap contributors • © Mapterhorn',
      52,
      H - 15,
      15,
      ice,
      'DM',
      'left',
      W - 104
    );
  }
  return orb;
}
