// North-up Web Mercator patch with an explicit data snapshot per scene.
window.MapDesk = (() => {
  const $ = id => document.getElementById(id);
  const rad = Math.PI / 180;

  function merc(lon, lat, z) {
    const n = 2 ** z;
    return [(lon / 360 + .5) * n, (.5 - Math.asinh(Math.tan(lat * rad)) / (2 * Math.PI)) * n]
  }
  async function request(url) {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(18000)
    });
    if (!r.ok) throw Error('Tile server HTTP ' + r.status);
    return r
  }
  async function tiles(cx, cy, z, level, get) {
    const factor = 2 ** (z - level),
      n = 2 ** level,
      rows = [];
    for (let x = Math.floor((cx - .5) / factor); x < Math.ceil((cx + .5) / factor); x++) {
      for (let y = Math.floor((cy - .5) / factor); y < Math.ceil((cy + .5) / factor); y++) {
        const offX = x * factor - cx + .5,
          offY = y * factor - cy + .5;
        rows.push(get((x + n) % n, y, level).then(tile => ({
          tile,
          offX,
          offY,
          factor
        })))
      }
    }
    return Promise.all(rows)
  }
  async function acquire(lon, lat, zoom, useDEM = true, extrude = true) {
    if (![lon, lat, zoom].every(Number.isFinite) || Math.abs(lat) > 84 || Math.abs(lon) > 180 || !Number
      .isInteger(zoom) || zoom < 6 || zoom > 16) throw Error(
      'Enter longitude, latitude within ±84° and zoom 6–16.');
    const [cx, cy] = merc(lon, lat, zoom), widthM = 40075016.69 * Math.cos(lat * rad) / 2 ** zoom;
    const info = await (await request('https://tiles.openfreemap.org/planet')).json();
    const template = info.tiles[0];
    if (!/^https:\/\/([a-z0-9-]+\.)*openfreemap\.org\//.test(template)) throw Error(
      'Check the OpenFreeMap tile source.');
    // Capture finer roads and trails for close passes across a regional map.
    const size = zoom <= 11 && !useDEM && !extrude ? 2048 : zoom < 13 ? 4096 : 3072;
    const streets = await tiles(cx, cy, zoom, Math.min(zoom + 2, info.maxzoom || 14), async (x, y, z) => {
      const url = template.replace('{x}', x).replace('{y}', y).replace('{z}', z);
      return new VectorTile(new PbfReader(new Uint8Array(await (await request(url))
      .arrayBuffer())))
    });
    const surface = document.createElement('canvas');
    surface.width = surface.height = size;
    const g = surface.getContext('2d');
    g.fillStyle = '#15242c';
    g.fillRect(0, 0, size, size);
    const blocks = [],
      names = new Map();
    for (const id of ['landcover', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary',
        'place']) {
      for (const {
          tile,
          offX,
          offY,
          factor
        }
        of streets) {
        const layer = tile.layers[id];
        if (!layer) continue;
        g.save();
        g.beginPath();
        g.rect(offX * size, offY * size, factor * size, factor * size);
        g.clip();
        for (let i = 0; i < layer.length; i++) {
          const f = layer.feature(i),
            p = f.properties,
            k = p.class,
            lines = f.loadGeometry();
          if (id === 'boundary' && p.admin_level !== 2) continue;
          g.beginPath();
          for (const line of lines) {
            const pts = line.map(q => [offX + factor * q.x / f.extent, offY + factor * q.y / f.extent]);
            if (!pts.length) continue;
            const [a, b] = pts[0];
            if (id === 'place' && p.name && a > .03 && b > .03 && a < .97 && b < .97 && ['city', 'town', 'village', 'suburb', 'neighbourhood', 'hamlet'].includes(k)) names.set(a + "," + b, [a, b, String(p.name)]);
            // In tile coordinates exterior rings run clockwise, holes run counterclockwise.
            if (id === 'building' && extrude && pts.reduce((sum, [x, y], i) => {
              const next = pts[(i + 1) % pts.length];
              return sum + x * next[1] - y * next[0]
            }, 0) > 0 && pts.length >= 4 && pts.length <=
              120 && pts.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <=
              1) && a >= offX && b >= offY && a < offX + factor && b < offY + factor)
              blocks.push({
                points: pts,
                height: Math.max(2, Math.min(900, +p.render_height || +p.height || 6))
              });
            g.moveTo(a * size, b * size);
            for (const [x, y] of pts.slice(1)) g.lineTo(x * size, y * size);
          }
          if (f.type === 3) {
            g.fillStyle = id === 'landcover' ? '#235054' : id === 'water' ? '#0a151d' : id ===
              'building' ? '#43616c' : '#192d36';
            g.fill('evenodd')
          } else if (f.type === 2) {
            const rail = k === 'rail' || k === 'transit',
              major = ['trunk', 'primary', 'motorway'].includes(k);
            g.lineWidth = id === 'boundary' ? 4 : zoom < 10 ? (major ? 2 : 1) : major ? 6 : rail ? 3 : k === 'path' ? 1 : 2.2;
            g.strokeStyle = id === 'boundary' ? '#e5f8ee' : id === 'waterway' ? '#379abe' : rail ? '#e49c5d' : major ? '#a1e2ea' :
              '#6396a0';
            g.stroke()
          }
        }
        g.restore();
      }
    }
    // Keep the nearest structures when a city exceeds the geometry budget.
    const distance = b => Math.hypot(b.points[0][0] - .5, b.points[0][1] - .5);
    if (blocks.length > 2000) {
      blocks.sort((a, b) => distance(a) - distance(b));
      blocks.length = 2000;
    }
    const n = 257,
      heights = [];
    if (useDEM) {
      const elevations = await tiles(cx, cy, zoom, Math.min(zoom, 12), async (x, y, z) => {
        const img = await createImageBitmap(await (await request('https://tiles.mapterhorn.com/' +
          z + '/' + x + '/' + y + '.webp')).blob());
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const d = c.getContext('2d');
        d.drawImage(img, 0, 0);
        img.close();
        return d.getImageData(0, 0, c.width, c.height)
      });
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const x = i / (n - 1),
            y = j / (n - 1);
          const {
            tile,
            offX,
            offY,
            factor
          } = elevations.find(t => x >= t.offX && y >= t.offY && x <= t.offX + t.factor && y <= t.offY +
            t.factor);
          const pixel = q => Math.min(tile.width - 1, Math.floor(tile.width * q / factor));
          const b = 4 * (pixel(y - offY) * tile.width + pixel(x - offX)),
            v = tile.data;
          heights.push(v[b + 3] ? Math.round(10 * (256 * v[b] + v[b + 1] + v[b + 2] / 256 - 32768)) /
            10 : null)
        }
      if (!heights.some(Number.isFinite)) throw Error(
        'Elevation missing. Disable elevation to use a flat map.');
    }
    const credit = 'OpenFreeMap • © OpenMapTiles • © OpenStreetMap contributors' + (useDEM ?
      ' • © Mapterhorn' : '');
    return {
      type: 'city',
      title: 'Survey',
      label: 'Area of interest',
      sound: 'lock',
      beats: 10,
      point: [lon, lat],
      elevation: heights[(n * n - 1) / 2] ?? undefined,
      zoom,
      relief: 1.5,
      city: {
        image: surface.toDataURL("image/jpeg", .95),
        center: [lon, lat],
        names: [...names.values()],
        widthM,
        heights,
        size: n,
        blocks,
        credit
      }
    }
  }
  function init(onOpen, insert) {
    const box = $('mapBox'),
      source = $('mapSource'),
      info = $('mapInfo');
    let scene, busy = false;
    const online = new Option('New area • online', '');
    source.add(online);
    for (const [key, a] of Object.entries(DispatchData.maps)) source.add(new Option(a.title + ' • saved',
      key));

    function show(a, message = '') {
      scene = a;
      $('placeMap').disabled = $('downloadMap').disabled = !a;
      $('mapImage').parentElement.hidden = !a;
      $('mapImage').parentElement.style.display = a ? 'grid' : 'none';
      if (a) {
        $('mapImage').src = a.city.image;
        $('mapTitle').value = a.title;
        info.textContent = Math.round(a.city.widthM) + ' m across • ' + (a.elevation == null ? 'flat' : a
            .elevation + ' m elevation') + ' • ' + (a.city.blocks?.length || 0) + ' structures · ' + a
          .city.credit
      } else info.textContent = message;
    }
    source.onchange = () => {
      $('online').hidden = !!source.value;
      show(DispatchData.maps[source.value])
    };
    $('mapOpen').onclick = () => {
      const a = onOpen();
      const [x, y] = a.point || [6.331, 49.791];
      $('east').value = x;
      $('north').value = y;
      source.value = a.map || Object.keys(DispatchData.maps)[0] || '';
      source.onchange();
      box.showModal();
    };
    $('closeMap').onclick = () => box.close();
    $('fetchMap').onclick = async () => {
      if (busy) return;
      busy = true;
      show(null, 'Loading map tiles…');
      const fields = ['mapSource', 'east', 'north', 'zoom', 'terrain', 'buildings', 'fetchMap',
        'closeMap'
      ];
      fields.forEach(id => $(id).disabled = true);
      try {
        show(await acquire($('east').valueAsNumber, $('north').valueAsNumber, $('zoom').valueAsNumber,
          $('terrain').checked, $('buildings').checked))
      } catch (e) {
        show(null, 'Map unavailable. ' + e.message + ' Try a saved map or retry online.')
      } finally {
        busy = false;
        fields.forEach(id => $(id).disabled = false)
      }
    };
    box.oncancel = e => {
      if (busy) e.preventDefault()
    };
    $('mapImage').onclick = e => {
      if (source.value || !scene) return;
      const rect = e.target.getBoundingClientRect(),
        side = Math.min(rect.width, rect.height);
      const x = (e.clientX - rect.x - rect.width / 2) / side,
        y = (e.clientY - rect.y - rect.height / 2) / side;
      if (Math.abs(x) > .5 || Math.abs(y) > .5) return;
      const n = 2 ** scene.zoom,
        [a, b] = merc(...scene.point, scene.zoom);
      $('east').value = ((a + x) / n * 360 - 180).toFixed(6);
      $('north').value = (Math.atan(Math.sinh(Math.PI * (1 - 2 * (b + y) / n))) / rad).toFixed(6);
      $('fetchMap').click()
    };
    for (const id of ['east', 'north', 'zoom', 'terrain', 'buildings']) $(id).oninput = () => show(null,
      'Load the new frame.');
    const get = () => ({
      ...scene,
      title: $('mapTitle').value || 'Survey'
    });
    $('placeMap').onclick = async () => {
      if (scene) {
        await insert(source.value ? {
          type: 'city', map: source.value, title: get().title, beats: scene.beats
        } : get());
        box.close()
      }
    };
    $('downloadMap').onclick = () => {
      const link = document.createElement('a');
      link.download = 'map.json';
      link.href = URL.createObjectURL(new Blob([JSON.stringify(get())], {
        type: 'application/json'
      }));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    };
  }
  return {
    init,
    acquire,
    merc
  }
})();
