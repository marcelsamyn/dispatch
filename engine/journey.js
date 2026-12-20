// A leg is sampled by distance so dense station approaches do not slow the marker.
window.Journey = (() => {
  const rad = Math.PI / 180;
  const wrap = (x) => ((x + 540) % 360) - 180;
  const sphere = ([lon, lat]) => new THREE.Vector3().setFromSphericalCoords(1, (90 - lat) * rad, lon * rad);

  function leg({ route, type, endpoints, city }) {
    const path = [route[0]],
      lengths = [0];
    for (let i = 1; i < route.length; i++) {
      const start = sphere(route[i - 1]),
        end = sphere(route[i]);
      const angle = start.angleTo(end);
      const n = type === 'flight' ? Math.max(1, Math.ceil(angle / rad)) : 1;
      const rotation = new THREE.Quaternion().setFromUnitVectors(start, end);
      const before = lengths.at(-1);
      for (let j = 1; j <= n; j++) {
        if (j === n) path.push(route[i]);
        else {
          const v = start.clone().applyQuaternion(new THREE.Quaternion().slerp(rotation, j / n));
          path.push([Math.atan2(v.x, v.z) / rad, Math.atan2(v.y, Math.hypot(v.x, v.z)) / rad]);
        }
        lengths.push(before + (angle * 6371 * j) / n);
      }
    }
    const westbound = wrap(path.at(-1)[0] - path[0][0]) < 0;
    return { path, lengths, endpoints, city, westbound };
  }

  function locate({ path, lengths }, fraction) {
    const km = fraction * lengths.at(-1);
    let i = 1;
    while (i < path.length - 1 && lengths[i] < km) i++;
    const t = (km - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    const [lon, lat] = path[i - 1],
      [x, y] = path[i];
    const point =
      fraction === 1
        ? path.at(-1)
        : fraction === 0
          ? path[0]
          : [wrap(lon + wrap(x - lon) * t), lat + (y - lat) * t];
    return { i, point, km, fraction };
  }

  // Unwrap in travel order so every transfer stays on the same copy of the atlas.
  function layout({ leg, history, city }, w, h) {
    const project = city ? (p) => Terrain.project(city, p) : ([lon, lat]) => [lon / 360, -lat / 360];
    function line(path, anchor) {
      return path.map((p) => {
        let [a, b] = project(p);
        if (!city && anchor != null) a += Math.round(anchor - a);
        anchor = a;
        return [a, b];
      });
    }
    let anchor;
    const past = history.map((previous) => {
      const points = line(previous.path, anchor);
      anchor = points.at(-1)[0];
      return { ...previous, points };
    });
    const route = line(leg.path, anchor);
    const bounds = new THREE.Box2();
    function include(points) {
      for (const [a, b] of points) bounds.expandByPoint(new THREE.Vector2(a, b));
    }
    include(route);
    for (const previous of past) if (previous.city === city) include(previous.points);
    const span = bounds.getSize(new THREE.Vector2()),
      center = bounds.getCenter(new THREE.Vector2());
    const scale = Math.min((w - 192) / span.x, (h - 141) / span.y, city ? 8500 : 24000);
    const left = w / 2 - center.x * scale,
      top = h / 2 - center.y * scale;
    const screen = ([a, b]) => [left + a * scale, top + b * scale];
    const pixels = route.map(screen);
    for (const previous of past) previous.points = previous.points.map(screen);
    function position(cursor) {
      return screen(line([cursor.point], route[cursor.i - 1][0])[0]);
    }
    return { pixels, past, left, top, scale, position };
  }

  function chart(shot, tall, picture) {
    const { leg, history, city } = shot;
    const w = tall ? 706 : 666,
      h = tall ? 421 : 488;
    const x = tall ? 52 : 562,
      y = tall ? 737 : 114;
    const { pixels, past, left, top, scale, position } = layout(shot, w, h);
    const map = picture(city);
    const overview = history.find(
      (p) =>
        p.city &&
        city &&
        p.city.widthM > 3 * city.widthM &&
        leg.path.every((pt) => Terrain.project(p.city, pt).every((v) => Math.abs(v) < 0.5))
    )?.city;
    const overviewMap = overview && picture(overview);
    const size = 135;
    const mini = (p) => Terrain.project(overview, p).map((v) => 13 + size * (v + 0.5));
    const overviewLines = overview && history.map((prev) => prev.path.map(mini));

    return function draw(g, { cursor, t }, { ice, orange, white, ink }) {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      g.fillStyle = ink;
      g.fillRect(0, 0, w, h);
      g.save();
      g.globalAlpha *= city ? 0.77 : 0.58;
      if (city) g.drawImage(map, left - scale / 2, top - scale / 2, scale, scale);
      else {
        for (
          let offset = left - scale / 2 + Math.floor(0.5 - left / scale) * scale;
          offset < w;
          offset += scale
        )
          g.drawImage(map, offset, top - scale / 4, scale, scale / 2);
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = ice;
        g.fillRect(0, 0, w, h);
      }
      g.restore();
      g.lineJoin = g.lineCap = 'round';
      function stroke(points, color, width) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        for (const p of points) g.lineTo(...p);
        g.stroke();
      }
      function dot([a, b], r, color) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(a, b, r, 0, Math.PI * 2);
        g.fill();
      }
      for (let a = 23; a < w; a += 44)
        for (let b = 21; b < h; b += 44) {
          g.fillStyle = ice + '54';
          g.fillRect(a - 2, b, 5, 1);
          g.fillRect(a, b - 2, 1, 5);
        }
      for (const prev of past) {
        stroke(prev.points, ink + 'c0', 7);
        stroke(prev.points, ice, 3.5);
      }
      stroke(pixels, ink + 'dc', 9);
      g.setLineDash([6, 8]);
      stroke(pixels, white, 3);
      g.setLineDash([]);
      const here = position(cursor);
      const traveled = pixels.slice(0, cursor.i);
      traveled.push(here);
      stroke(traveled, orange + '66', 11);
      stroke(traveled, orange, 5);
      const boxes = [];
      if (overview) {
        g.save();
        g.beginPath();
        g.rect(13, 13, size, size);
        g.clip();
        g.drawImage(overviewMap, 13, 13, size, size);
        for (const path of overviewLines) stroke(path, white, 2);
        dot(mini(cursor.point), 5, orange);
        g.restore();
        g.strokeStyle = ice;
        g.lineWidth = 1;
        g.strokeRect(13, 13, size, size);
        boxes.push([0, 0, size + 18, size + 18]);
      }
      function label(p, name, active, primary) {
        const [a, b] = p;
        if (a < 0 || b < 0 || a > w || b > h) return;
        const font = primary ? (tall ? 22 : 19) : 15;
        g.font = font + 'px DM,monospace';
        const text = name.toUpperCase();
        const width = Math.min(196, g.measureText(text).width + 20);
        const side = b < h / 2 ? -1 : 1;
        const positions = [
          [0, side * 41],
          [width / 2 + 21, 0],
          [-width / 2 - 21, 0],
          [0, -side * 41]
        ];
        for (const [dx, dy] of positions) {
          const l = Math.max(8, Math.min(w - width - 8, a - width / 2 + dx)),
            cy = b + dy;
          if (dx && l < a + 14 && l + width > a - 14) continue;
          if (pixels.some(([x, y]) => Math.abs(y - cy) < 27 && x > l - 11 && x < l + width + 11)) continue;
          if (
            cy < 20 ||
            cy > h - 20 ||
            boxes.some(([x1, y1, x2, y2]) => l + width > x1 && l < x2 && cy + 18 > y1 && cy - 18 < y2)
          )
            continue;
          boxes.push([l - 6, cy - 21, l + width + 6, cy + 21]);
          g.fillStyle = active ? orange : ink + 'ed';
          g.fillRect(l, cy - 17, width, 34);
          g.fillStyle = active ? ink : primary ? white : ice;
          g.textAlign = 'center';
          g.fillText(text, l + width / 2, cy + font * 0.33, width - 18);
          break;
        }
      }
      for (const i of [0, 1]) {
        const p = i ? pixels.at(-1) : pixels[0];
        dot(p, 9, ink);
        dot(p, 5, i && cursor.fraction < 1 ? white : orange);
        label(p, leg.endpoints?.[i] || (i ? 'Arrival' : 'Departure'), cursor.fraction === i, true);
      }
      const names = new Set(leg.endpoints);
      for (const prev of past)
        prev.endpoints?.forEach((name, i) => {
          if (names.has(name) || !prev.lengths) return;
          const first = prev.points[0],
            last = prev.points.at(-1);
          if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 28) return;
          names.add(name);
          const pt = i ? prev.points.at(-1) : prev.points[0];
          if (pixels.some(([x, y]) => Math.hypot(pt[0] - x, pt[1] - y) < 40)) return;
          dot(pt, 4, ice);
          label(pt, name, false, false);
        });
      dot(here, 17 + 3 * Math.sin(t * 6), orange + '55');
      dot(here, 10, orange);
      dot(here, 5, white);
      if (shot.type === 'flight') {
        g.save();
        g.translate(...here);
        const [a, b] = pixels[cursor.i - 1],
          [c, d] = pixels[cursor.i];
        g.rotate(Math.atan2(d - b, c - a));
        const icon = new Path2D(
          'M22 0 L16 -3 L5 -3 L-5 -18 L-9 -18 L-4 -3 L-14 -2 L-18 -7 L-20 -7 L-18 0 L-20 7 L-18 7 L-14 2 L-4 3 L-9 18 L-5 18 L5 3 L16 3 Z'
        );
        g.strokeStyle = ink;
        g.lineWidth = 3;
        g.stroke(icon);
        g.fillStyle = white;
        g.fill(icon);
        g.restore();
      }
      g.strokeStyle = ice + '99';
      g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
      g.restore();
      g.fillStyle = ice;
      g.textAlign = 'left';
      g.font = '18px DM,monospace';
      g.fillText(
        shot.alternative ? 'OPTIONAL ROUTE' : shot.type === 'flight' ? 'GREAT CIRCLE' : 'APPROX. ROUTE',
        x,
        y + h + 31
      );
      g.textAlign = 'right';
      const km = (n) => (n < 10 ? n.toFixed(1) : Math.round(n));
      g.fillText(km(cursor.km) + ' / ' + km(leg.lengths.at(-1)) + ' KM', x + w, y + h + 31);
    };
  }
  return { leg, locate, layout, chart };
})();
