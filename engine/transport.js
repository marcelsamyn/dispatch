// Track the vehicle in its own frame. The route and the passing scenery share a clock.
window.Transport = (() => {
  const T = THREE;
  const sides = [-1, 1];
  const steel = 0x375661,
    slate = 0x172b33,
    silver = 0x78949a;

  // Batch repeated scenery by shape. All transforms here are in metres.
  function instances(parent, shape, items, lit = false) {
    const material = lit ? new T.MeshLambertMaterial() : new T.MeshBasicMaterial();
    const mesh = new T.InstancedMesh(shape, material, items.length);
    const matrix = new T.Matrix4(),
      tint = new T.Color();
    items.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, tint.set(color));
    });
    parent.add(mesh);
  }

  function lines(parent, points, color, opacity) {
    const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3));
    parent.add(
      new T.LineSegments(
        geometry,
        new T.LineBasicMaterial({ color, opacity, transparent: true, depthWrite: false })
      )
    );
  }

  function tunnel(world, boxes, { ice, accent }) {
    boxes.push([0, -0.24, 0, 420, 0.15, 16, 0x10232b]);
    const ribs = [],
      streaks = [];
    // The lead coupler crosses each portal at the corresponding rail impact.
    for (let i = -18; i < Dispatch.railPasses + 8; i++) {
      const x = (i + 0.5) * 10;
      for (const sign of sides) {
        const z = sign * 6;
        for (const p of [x, x + 0.24]) {
          ribs.push(p, 0, z, p, 5.4, z, p, 5.4, z, p, 8, z * 0.61, p, 8, z * 0.61, p, 8, 0);
        }
        boxes.push([x, 7.94, sign * 2.5, 0.22, 0.08, 1.6, accent]);
      }
      boxes.push([x, 3, -6, 0.35, 6, 0.25, steel], [x, 2.9, -5.83, 0.14, 2.7, 0.07, accent]);
    }
    for (let i = 0; i < 270; i++) {
      const x = ((i * 17.73) % 350) - 180,
        y = 0.28 + ((i * 3.13) % 6),
        z = -6.5 - ((i * 2.7) % 9);
      streaks.push(x, y, z, x + 2 + (i % 13) * 0.75, y, z);
    }
    lines(world, ribs, ice, 0.34);
    lines(world, streaks, ice, 0.29);
    for (const z of sides) boxes.push([0, 0.28, z * 3.6, 420, 0.09, 0.12, silver]);
  }

  function avenue(boxes) {
    boxes.push(
      [0, -0.12, 0, 420, 0.15, 18, slate],
      [0, 0.08, -6, 420, 0.18, 4, steel],
      [0, 5.23, 0, 420, 0.035, 0.035, silver]
    );
    for (let i = -16; i < 17; i++) {
      const x = i * 12,
        floors = 3 + ((i * i) % 5);
      boxes.push(
        [x, floors * 1.6, -14, 11.8, floors * 3.2, 10, i % 2 ? slate : 0x213942],
        [x, 1.64, -8.92, 10, 2.4, 0.15, 0x0b1c22],
        [x, 3.15, -8.75, 11, 0.16, 0.7, steel]
      );
      for (let j = 1; j < floors; j++) {
        for (let k = 0; k < 5; k++)
          boxes.push([
            x + 2.2 * (k - 2),
            j * 3.2 + 1.6,
            -8.94,
            1.25,
            1.35,
            0.12,
            (i + j * 3 + k * 7) % 13 === 0 ? 0x9b5934 : (i + j + k) % 3 ? 0x2a434e : 0x10232b
          ]);
      }
      if (i % 3 === 0) {
        for (let j = -3; j <= 3; j++) boxes.push([x + j * 0.7, 0.006, 4, 0.34, 0.018, 3.2, silver]);
      } else boxes.push([x, 0.01, 3, 6, 0.02, 0.1, silver]);
    }
  }

  function roadside(world, boxes, { accent }) {
    const trees = [];
    boxes.push([0, -0.13, 0, 420, 0.15, 26, slate], [0, 0.52, -3.1, 420, 0.17, 0.1, silver]);
    for (let i = -45; i < 46; i++) {
      const x = i * 4;
      boxes.push(
        [x, 0.32, -3.14, 0.11, 0.64, 0.14, steel],
        [x, 0.63, -3, 0.18, 0.1, 0.07, accent],
        [x, 0.005, 2.2, 2, 0.012, 0.09, silver]
      );
      for (let j = 0; j < 3; j++) {
        const z = -6 - j * 4 + Math.sin(i * 3.7 + j),
          h = 4 + j * 2 + 2 * Math.cos(i * 6.9 + j * 5);
        const dx = x + Math.sin(i * 7 + j) * 1.8;
        boxes.push([dx, h * 0.17, z, 0.27, h * 0.34, 0.27, steel]);
        for (let k = 0; k < 3; k++) {
          const r = h * (0.26 - 0.04 * k);
          trees.push([dx, h * (0.42 + 0.18 * k), z, r, h * 0.53, r, j === 1 ? 0x1e363e : steel]);
        }
      }
    }
    instances(world, new T.ConeGeometry(1, 1, 7), trees, true);
  }

  function lamps(root, texture, x, y, width, size) {
    const light = document.createElement('canvas');
    light.width = light.height = 128;
    const g = light.getContext('2d');
    const flare = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [r, color] of [
      [0, '#ffffff'],
      [0.09, '#fff7dd'],
      [0.2, '#ffb96699'],
      [0.56, '#ff76233a'],
      [1, '#ff761100']
    ])
      flare.addColorStop(r, color);
    g.fillStyle = flare;
    g.fillRect(0, 0, 128, 128);
    const material = new T.SpriteMaterial({
      map: texture(light),
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });
    for (const sign of sides) {
      for (const [w, h] of [
        [1, 1],
        [3, 0.04]
      ]) {
        const lamp = new T.Sprite(material);
        lamp.scale.set(size * w, size * h, 1);
        lamp.position.set(x, y, sign * width);
        lamp.userData.own = true;
        root.add(lamp);
      }
    }
  }

  function railway(root, unit, model) {
    const coach = model + '-coach';
    if (!DispatchData.models[coach]) return;
    const car = AssetStage.spawn(coach);
    for (let i = 1; i <= 4; i++) {
      const next = i === 4 ? unit.clone() : car.clone();
      next.position.x = unit.position.x - i * 24;
      if (i === 4) next.rotation.y = Math.PI;
      root.add(next);
    }
  }

  // Build one seamless cloud field from overlapping scales of seeded noise.
  let cloudField;
  function clouds() {
    const field = document.createElement('canvas'),
      noise = document.createElement('canvas');
    field.width = field.height = 512;
    const g = field.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    let seed = 41;
    for (let n = 8; n <= 256; n *= 2) {
      noise.width = noise.height = n + 2;
      const ctx = noise.getContext('2d');
      const dots = ctx.createImageData(n + 2, n + 2);
      const values = new Uint8Array(n * n);
      for (let i = 0; i < values.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        values[i] = seed >>> 24;
      }
      for (let y = 0; y < n + 2; y++)
        for (let x = 0; x < n + 2; x++) dots.data[(y * (n + 2) + x) * 4 + 3] = values[(y % n) * n + (x % n)];
      ctx.putImageData(dots, 0, 0);
      g.globalAlpha = 1.1 / Math.sqrt(n);
      g.drawImage(noise, 1, 1, n, n, 0, 0, 512, 512);
    }
    const pixels = g.getImageData(0, 0, 512, 512);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const density = T.MathUtils.smoothstep(pixels.data[i + 3], 110, 208);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255;
      pixels.data[i + 3] = 255 * density;
    }
    g.putImageData(pixels, 0, 0);
    return field;
  }

  function sky(world, length, texture) {
    cloudField ??= clouds();
    for (const [altitude, repeats, opacity] of [
      [-2.1, 3, 0.65],
      [-0.81, 6, 0.45],
      [-0.38, 11, 0.22]
    ]) {
      const map = texture(cloudField);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.set(repeats, repeats);
      const bank = new T.Mesh(
        new T.PlaneGeometry(length * 26, length * 26),
        new T.MeshBasicMaterial({ map, color: 0x9dbdc6, opacity, transparent: true, depthWrite: false })
      );
      bank.userData.own = true;
      bank.rotation.x = -Math.PI / 2;
      bank.position.y = altitude * length;
      world.add(bank);
    }
  }

  function wheels(unit, bus) {
    const radius = bus ? 0.53 : 0.34;
    const axles = bus ? [-3.47, 3.26] : [-10.22, 0, 10.22].flatMap((x) => [x - 0.94, x + 0.94]);
    const hubs = [];
    const shape = new T.BoxGeometry(radius * 0.9, radius * 0.09, 0.012);
    const material = new T.MeshBasicMaterial({ color: silver });
    for (const x of axles)
      for (const sign of sides) {
        const hub = new T.Group();
        hub.position.set(x, radius, sign * (bus ? 1.39 : 1.23));
        for (let i = 0; i < 3; i++) {
          const spoke = new T.Mesh(shape, material);
          spoke.rotation.z = (i * Math.PI) / 3;
          hub.add(spoke);
        }
        unit.add(hub);
        hubs.push(hub);
      }
    return (distance) => {
      for (const hub of hubs) hub.rotation.z = distance / radius;
    };
  }

  function stage(shot, root, camera, portrait, texture, colors) {
    const unit = AssetStage.spawn(shot.model),
      world = new T.Group();
    world.name = 'scenery';
    root.add(unit, world);
    const { min, max } = new T.Box3().setFromObject(unit);
    const train = shot.type === 'train',
      bus = shot.type === 'bus',
      flight = shot.type === 'flight';
    const length = train ? 24 : max.x - min.x;
    const side = shot.leg?.westbound ? -1 : 1;
    const scale = 5 / length;
    root.scale.setScalar(scale);
    if (!flight) world.scale.z = side;
    let roll;
    unit.position.x = train ? -max.x : -(max.x + min.x) / 2;
    if (flight) sky(world, length, texture);
    else {
      const surface = bus ? 'street' : 'track';
      const boxes = [];
      if (DispatchData.models[surface]) {
        const bed = AssetStage.spawn(surface);
        bed.scale.y = shot.type === 'tram' ? 0.76 : 1;
        for (const x of [-180, 0, 180]) {
          const section = bed.clone();
          section.position.set(x, -0.018, 0);
          world.add(section);
        }
      }
      if (shot.model === 'bus-city' || shot.model === 'tram-articulated') roll = wheels(unit, bus);
      if (train) {
        railway(root, unit, shot.model);
        tunnel(world, boxes, colors);
        lamps(root, texture, -0.32, 1.54, 0.88, 1.98);
      } else if (bus) {
        roadside(world, boxes, colors);
        lamps(root, texture, length / 2, 0.74, 0.94, 1.55);
      } else {
        avenue(boxes);
        lamps(root, texture, length / 2, 0.76, 0.76, 1.65);
      }
      instances(world, new T.BoxGeometry(), boxes);
    }
    const distance = train ? Dispatch.railPasses * 10 : flight ? length * 7 : bus ? 82 : 65;
    return ({ progress, motion }, drag) => {
      world.position.x = ((train ? 0 : 0.5) - motion) * distance;
      const turn = T.MathUtils.smoothstep(progress, 0, 1);
      const view = train ? 0.28 + 0.235 * turn : flight ? 0.64 + 0.77 * turn : 0.61 + 0.82 * turn;
      // Stay on the open side of the street and clear of the trailing coaches.
      const angle = flight
        ? side * view - drag
        : side * T.MathUtils.clamp(view - side * drag, 0, train ? Math.PI / 2 : Math.PI);
      roll?.(world.position.x);
      const focus = train ? -16 + 9 * turn : 0;
      const radius = train
        ? 46 - 17 * turn
        : length * (shot.leg ? (bus || (flight && shot.details) ? 2.34 : 2.12) : portrait ? 2 : 1.6);
      const height = train
        ? 8 - 4 * turn
        : flight
          ? length * (0.96 - 0.49 * turn)
          : 1.55 + length * (0.32 - 0.25 * turn);
      if (flight) {
        unit.rotation.x = side * 0.19 * Math.sin(Math.PI * progress);
        unit.rotation.z = 0.048 + 0.023 * Math.sin(2 * Math.PI * progress);
        unit.position.y = length * (progress - 0.5) * 0.11;
      }
      camera.position.set(
        (focus + Math.cos(angle) * radius) * scale,
        height * scale,
        Math.sin(angle) * radius * scale
      );
      camera.lookAt(focus * scale, (flight ? 0.04 * length : train ? 2 : 1.65) * scale, 0);
    };
  }
  return { stage };
})();
