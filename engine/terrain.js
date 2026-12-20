// North is -Z. Use map-width fractions for projection and meters for model scale.
window.Terrain = (() => {
  'use strict';
  const T = THREE,
    rad = Math.PI / 180,
    width = 8.6;

  function project(city, [lon, lat]) {
    const [east, north] = city.center;
    const [, y] = MapDesk.merc(lon, lat, 0);
    const [, cy] = MapDesk.merc(east, north, 0);
    const scale = (40075016.69 * Math.cos(north * rad)) / city.widthM;
    return [((((lon - east + 540) % 360) - 180) * scale) / 360, (y - cy) * scale];
  }

  // Match PlaneGeometry's two triangles per cell, including the last row and column.
  function height({ size, heights }, x, z) {
    if (!heights.length) return;
    const coord = (v) => Math.max(0, Math.min(1, v + 0.5)) * (size - 1);
    const u = coord(x),
      v = coord(z);
    const i = Math.min(size - 2, Math.floor(u)),
      j = Math.min(size - 2, Math.floor(v));
    const k = i + size * j,
      a = u - i,
      b = v - j;
    const left = heights[k + size],
      right = heights[k + 1];
    if (left == null || right == null) return;
    if (a + b <= 1) {
      if (heights[k] != null) return (1 - a - b) * heights[k] + a * right + b * left;
    } else if (heights[k + size + 1] != null) {
      return (a + b - 1) * heights[k + size + 1] + (1 - a) * left + (1 - b) * right;
    }
  }

  function surface(root, city, texture, depth, base, vertical, ice, station) {
    const n = city.size;
    const geometry = new T.PlaneGeometry(width, depth, n - 1, n - 1);
    geometry.rotateX(-Math.PI / 2);
    const pos = geometry.attributes.position;
    const levels = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      levels[i] = city.heights[i] ?? base;
      pos.setY(i, (levels[i] - base) * vertical);
    }
    geometry.setAttribute('level', new T.BufferAttribute(levels, 1));
    geometry.computeVertexNormals();
    const material = new T.ShaderMaterial({
      uniforms: {
        chart: { value: texture || null },
        tint: { value: new T.Color(ice).convertLinearToSRGB() },
        meters: { value: city.widthM / width },
        baseLevel: { value: base },
        vertical: { value: vertical },
        stepM: { value: city.widthM > 5000 ? 10 : 5 },
        sweep: { value: 0 }
      },
      vertexShader: `
        attribute float level;
        varying vec3 p, slope;
        varying vec2 v;
        void main(){
          v=uv; p=vec3(position.x,level,position.z);
          slope=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D chart;
        uniform vec3 tint;
        uniform float meters, stepM, sweep, baseLevel, vertical;
        varying vec3 p, slope;
        varying vec2 v;
        float rule(float x, float w) {
          float d = max(fwidth(x),.00001);
          return (1.-smoothstep(.0,w*d,abs(fract(x+.5)-.5))) * (1.-smoothstep(.33,1.,d));
        }
        void main(){
          vec3 n=normalize(slope);
          vec3 base=${texture ? 'pow(texture2D(chart,v).rgb,vec3(.4545))' : 'vec3(.085,.19,.22)'};
          float light=dot(n,normalize(vec3(-.72,.52,-.65)));
          vec3 col=base*(.44+light*.91);
          float ridge=pow(1.-clamp(n.y,0.,1.),1.4);
          col+=tint*ridge*.17;
          col+=tint*max(.0,light-.55)*.34;
          float elev=p.y/stepM;
          float contour=rule(elev,1.05)*.19+rule(elev/5.,1.4)*.26;
          if(fwidth(elev)>.0001) col+=tint*contour*${station ? '0.22' : '0.9'};
          vec2 g=p.xz*meters/(meters>600.?500.:50.);
          const float overlay = ${station ? '0.14' : '0.63'};
          float grid=max(rule(g.x,1.),rule(g.y,1.));
          vec2 cell=abs(fract(g+.5)-.5);
          float fine=max(rule(g.x*5.,.85),rule(g.y*5.,.85));
          col+=overlay*tint*(fine*.095+grid*(.27+.54*(1.-step(.045,max(cell.x,cell.y)))));
          // A second grid below the relief makes the displacement visible through darker slopes.
          float h=(p.y-baseLevel)*vertical;
          vec2 floorUV=g+(p.xz-cameraPosition.xz)*max(.0,h+.25)*meters/
            (max(.05,cameraPosition.y-h)*(meters>600.?500.:50.));
          col+=overlay*tint*max(rule(floorUV.x,.92),rule(floorUV.y,.92))*.09*(1.-grid);
          float radar=abs(length(p.xz)-sweep);
          col+=overlay*tint*(.16*exp(-radar*11.)+.35*exp(-radar*160.));
          gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(1.65)),1.);
        }`
    });
    root.add(new T.Mesh(geometry, material));
    return material.uniforms.sweep;
  }

  // Batch roof outlines, verticals and translucent faces independently of the block count.
  function buildings(root, city, depth, ground, ice, omit) {
    const lines = [],
      faces = [];
    for (const { points, height } of city.blocks || []) {
      const [x, z] = points[0];
      if (omit?.(x - 0.5, z - 0.5)) continue;
      const bottom = ground(x - 0.5, z - 0.5) - 0.004;
      const top = bottom + (height * width) / city.widthM;
      const ring = points.map(([u, v]) => new T.Vector2((u - 0.5) * width, (v - 0.5) * depth));
      const roof = T.ShapeUtils.triangulateShape(ring, []);
      for (const tri of roof) for (const i of tri) faces.push(ring[i].x, top, ring[i].y);
      ring.forEach(({ x, y }, i) => {
        const b = ring[(i + 1) % ring.length];
        lines.push(x, top, y, b.x, top, b.y, x, top, y, x, bottom, y);
        faces.push(x, top, y, b.x, top, b.y, x, bottom, y, b.x, top, b.y, b.x, bottom, b.y, x, bottom, y);
      });
    }
    if (!lines.length) return;
    const geometry = (data) =>
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(data, 3));
    root.add(
      new T.Mesh(
        geometry(faces),
        new T.MeshBasicMaterial({
          color: 0x173844,
          transparent: true,
          opacity: 0.58,
          side: T.DoubleSide,
          forceSinglePass: true
        })
      )
    );
    root.add(
      new T.LineSegments(
        geometry(lines),
        new T.LineBasicMaterial({
          color: ice,
          transparent: true,
          opacity: omit ? 0.25 : 0.43,
          depthWrite: false
        })
      )
    );
  }

  function landmark(a, root, anchor, scale, ice, orange) {
    const mount = new T.Group();
    root.add(mount);
    mount.position.copy(anchor);
    mount.rotation.y = (a.yaw || 0) * rad;
    mount.scale.setScalar(scale);
    const station = a.type === 'station';
    const model = AssetStage.spawn(station ? 'station-core' : a.model);
    mount.add(model);
    if (!station) return AssetStage.animation(a.model, model);
    // The local origin of the platform group sits 16 meters behind the facade.
    model.position.z = 16;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material.dispose();
      o.material = new T.MeshBasicMaterial({
        color: 0x123947,
        opacity: 0.63,
        transparent: true,
        side: T.DoubleSide,
        forceSinglePass: true
      });
      const lines = new T.LineSegments(
        new T.EdgesGeometry(o.geometry, 22),
        new T.LineBasicMaterial({ color: ice, transparent: true, opacity: 0.7 })
      );
      lines.renderOrder = 2;
      o.add(lines);
    });
    const train = AssetStage.spawn('train');
    mount.add(train);
    train.traverse((o) => {
      if (!o.isMesh) return;
      o.material.dispose();
      o.material = new T.MeshBasicMaterial({ color: orange, wireframe: true });
    });
    return (seconds) => train.position.set(145 - (seconds / (a.end - a.start)) * 210, 1, 21);
  }

  function waypoint(route, u) {
    const f = u * (route.length - 1),
      i = Math.min(route.length - 2, Math.floor(f));
    const a = route[i],
      b = route[i + 1],
      t = f - i;
    let dx = b[0] - a[0];
    if (Math.abs(dx) > 180) dx -= Math.sign(dx) * 360;
    let lon = a[0] + dx * t;
    if (Math.abs(lon) > 180) lon -= Math.sign(lon) * 360;
    const p = [lon, a[1] + (b[1] - a[1]) * t];
    if (a.length === 3 && b.length === 3) p.push(a[2] + (b[2] - a[2]) * t);
    return p;
  }

  // Subdivide every leg equally so sparse paths cross ridges without changing the shot clock.
  function drape(route, city) {
    const legs = route.length - 1;
    const divisions = Math.max(1, Math.ceil((2 * (city.size - 1)) / legs));
    if (divisions === 1) return route;
    return Array.from({ length: legs * divisions + 1 }, (_, i) => waypoint(route, i / (legs * divisions)));
  }

  function routeLine(root, points, ice, orange) {
    // Use route indices for both the moving head and the light trail, even on uneven samples.
    const path = new T.Curve();
    path.getPointAt = (t, out = new T.Vector3()) => {
      const f = t * (points.length - 1),
        i = Math.min(points.length - 2, Math.floor(f));
      return out.lerpVectors(points[i], points[i + 1], f - i);
    };
    path.getTangentAt = (t, out = new T.Vector3()) =>
      out
        .subVectors(path.getPointAt(Math.min(1, t + 0.0001)), path.getPointAt(Math.max(0, t - 0.0001)))
        .normalize();
    const segments = Math.max(512, points.length - 1);
    const strokes = [
      [0.004, ice, 0.93],
      [0.017, orange, 0.24],
      [0.007, orange, 1]
    ].map(([r, color, opacity], i) => {
      const geo = new T.TubeGeometry(path, segments, r, 5, false);
      const stroke = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthTest: false,
          depthWrite: false
        })
      );
      stroke.renderOrder = 4 + i;
      root.add(stroke);
      return geo;
    });
    return (u) => {
      const end = Math.round(u * segments) * 30;
      strokes[1].setDrawRange(0, end);
      strokes[2].setDrawRange(0, end);
    };
  }

  function trailBase(route) {
    if (!route) return { center: [6.331, 49.791], size: 161, widthM: 12845, heights: DispatchData.height };
    const bounds = (k) => {
      const values = route.map((p) => p[k]);
      const low = values.reduce((a, b) => Math.min(a, b)),
        high = values.reduce((a, b) => Math.max(a, b));
      return [(low + high) / 2, high - low];
    };
    const [x, dx] = bounds(0),
      [y, dy] = bounds(1);
    return {
      center: [x, y],
      size: 2,
      widthM: Math.max(1, dx * 111320 * Math.cos(y * rad), dy * 111320) * 1.6,
      heights: []
    };
  }

  function trailCamera(heading, arc) {
    return { angle: heading + 0.17 * (arc - 0.5), pitch: 1.245 - 0.082 * arc, scale: 1.08 - 0.067 * arc };
  }

  function routeHeading(dx, dz, portrait) {
    const heading = -Math.atan2(dz, dx);
    if (!portrait) return heading;
    return Math.abs(dx) > Math.abs(dz) ? heading + Math.PI / 2 : 0;
  }

  function stage(a, texture, root, camera, portrait, { ice, orange }) {
    const city = a.city || trailBase(a.route);
    const depth = texture ? (width * texture.image.height) / texture.image.width : width;
    const scale = width / city.widthM;
    const base = height(city, 0, 0) ?? 0;
    const vertical = scale * Math.min(6, Math.max(0, a.relief ?? (a.type === 'trail' ? 2.8 : 1.5)));
    const ground = (x, z) => ((height(city, x, z) ?? base) - base) * vertical;
    const locate = (point) => {
      const [x, z] = city.center && point ? project(city, point) : [0, 0];
      return new T.Vector3(x * width, ground(x, z) + 0.006, z * depth);
    };
    const sweep = surface(root, city, texture, depth, base, vertical, ice, a.type === 'station');
    const marker = locate(a.point);
    const places = (city.names || []).map(([u, v, label]) => ({
      label,
      position: new T.Vector3((u - 0.5) * width, ground(u - 0.5, v - 0.5), (v - 0.5) * depth),
      screen: new T.Vector3()
    }));
    const station = a.type === 'station';
    const landmarkShot = station || a.type === 'model';
    const yaw = (a.yaw || 0) * rad;
    buildings(
      root,
      city,
      depth,
      ground,
      ice,
      station
        ? (x, z) => {
            const dx = (x * width - marker.x) / scale,
              dz = (z * depth - marker.z) / scale;
            return (
              Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 106 &&
              Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < 52
            );
          }
        : null
    );
    const move = landmarkShot && landmark(a, root, marker, scale, ice, orange);
    if (station) marker.y += 14 * scale;
    const route = a.type === 'trail' && drape(a.route || DispatchData.route, city);
    const points = route && route.map(locate);
    const profile = route && route.map((p) => p[2] ?? height(city, ...project(city, p)));

    const trace = points && routeLine(root, points, ice, orange);
    const focus = marker.clone();
    let heading = 0,
      fit = 0;
    if (points) {
      const first = points[0],
        last = points.at(-1);
      const delta = last.clone().sub(first);
      heading = routeHeading(delta.x, delta.z, portrait);
      new T.Box3().setFromPoints(points).getCenter(focus);
      // Fit the near bends as well as the far ones. A valley can drop behind the profile
      // even when a plan view of the same route clears it.
      const tangent = Math.tan(((portrait ? 49 : 39) * rad) / 2);
      const aspect = portrait ? 9 / 16 : 1.6;
      const offset = new T.Vector3();
      for (const arc of [0, 0.5, 1]) {
        const { angle, pitch, scale } = trailCamera(heading, arc);
        const right = new T.Vector3(Math.cos(angle), 0, -Math.sin(angle));
        const back = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
        for (const point of points) {
          offset.subVectors(point, focus);
          const z = offset.dot(back);
          const depth = z * Math.cos(pitch) + offset.y * Math.sin(pitch);
          const up = offset.y * Math.cos(pitch) - z * Math.sin(pitch);
          const distance = Math.max(
            Math.abs(offset.dot(right)) / (tangent * aspect * 0.69),
            Math.abs(up) / (tangent * (a.details ? 0.37 : 0.43))
          );
          fit = Math.max(fit, (depth + distance) / scale);
        }
      }
      // Show a survey grid beyond the limits of narrow captures. Never invent relief or crop the route.
      const margin = Math.min(width / 2 - Math.abs(focus.x), depth / 2 - Math.abs(focus.z));
      if (fit > margin || !a.city) {
        const grid = new T.GridHelper(width * 5, 200, ice, ice);
        grid.position.y =
          city.heights.reduce((y, h) => Math.min(y, ((h ?? base) - base) * vertical), 0) - 0.02;
        grid.material.transparent = true;
        grid.material.opacity = 0.19;
        root.add(grid);
      }
      for (const [i, position] of [first, last].entries()) {
        places.unshift({
          label: a.endpoints?.[i] || (i ? 'Finish' : 'Start'),
          endpoint: i,
          position,
          screen: new T.Vector3()
        });
      }
    }
    const aim = new T.Vector3();
    const axis = a.outgoing?.axis;
    const approachYaw = axis ? routeHeading(axis[0], axis[1], portrait) + 0.45 : 0;
    const animate = ({ u, t, progress = u }, orbit, bridge) => {
      aim.copy(focus);
      sweep.value = u * 6;
      const eased = Dispatch.zoom(a, u);
      // Ease out the authored city rotation before pulling back over the route.
      const offset = axis ? yaw * (1 - T.MathUtils.smoothstep(u, 0, 0.85)) : yaw;
      let angle = orbit + approachYaw + offset + 0.65 - 0.9 * u;
      let distance = 4.1 - 1.7 * eased,
        pitch = 1.18 - 0.33 * u;
      if (landmarkShot) {
        if (move) move(t - a.start);
        distance = (portrait ? 3.2 : 3.7) - 1.95 * eased;
        pitch = 1.12 - 0.55 * eased;
        if (!station) {
          angle = orbit + 0.78 - 1.6 * u;
          if (a.camera === 'push') angle = orbit + 0.57;
          if (a.camera === 'profile') {
            angle = orbit + 0.18 - 0.36 * u;
            distance = 1.7;
            pitch = 0.61;
          }
        }
      } else if (points) {
        trace(u);
        const last = points.length - 1,
          k = last * u,
          i = Math.min(last - 1, Math.floor(k));
        marker.lerpVectors(points[i], points[i + 1], k - i);
        // The camera follows elapsed time, including the endpoint holds. The cursor follows distance.
        const arc = progress + Math.max(0, (t ?? a.end) - a.end) / (a.end - a.start);
        const path = trailCamera(heading, arc);
        angle = orbit + path.angle;
        pitch = path.pitch;
        distance = Math.max(1.7, fit) * path.scale;
        if (bridge?.kind === 'rise' && bridge.from) {
          const previous = bridge.from;
          const k = T.MathUtils.smoothstep(bridge.phase, 0, 1);
          // Match the same geographic point and meters per frame on the wider capture.
          aim.lerpVectors(locate(previous.point), focus, k);
          const turn = angle - previous.angle;
          angle = previous.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
          pitch = T.MathUtils.lerp(previous.pitch, pitch, k);
          distance = T.MathUtils.lerp(previous.meters * scale, distance, k);
        }
      }
      if (!points) {
        const margin = Math.min(width / 2 - Math.abs(focus.x), depth / 2 - Math.abs(focus.z));
        distance = Math.min(distance, Math.max(0.45, margin * (portrait ? 0.89 : 0.82)));
      }
      if (bridge?.kind === 'survey' && !bridge.to) {
        const drift = 1 - T.MathUtils.smoothstep(bridge.phase, 0.15, 1);
        angle += 0.17 * drift;
        pitch += 0.09 * drift;
      }
      if (bridge?.kind === 'dive' && !bridge.to) {
        const approach = 1 - T.MathUtils.smoothstep(bridge.phase, 0.3, 1);
        pitch += 0.29 * approach;
        distance *= 1 + 0.34 * approach;
      }
      const radius = Math.cos(pitch) * distance;
      camera.position
        .set(Math.sin(angle) * radius, Math.sin(pitch) * distance, Math.cos(angle) * radius)
        .add(aim);
      camera.lookAt(aim);
      return { angle, pitch, meters: distance / scale, point: a.point || city.center };
    };
    return {
      places,
      marker,
      profile: profile && profile.every(Number.isFinite) ? profile : null,
      animate
    };
  }
  return { stage, height, project, waypoint };
})();
