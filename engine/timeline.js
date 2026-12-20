// Shared, seekable shot boundaries for live playback and frame export.
window.Dispatch = (() => {
  'use strict';
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const types = [
    'model',
    'city',
    'globe',
    'station',
    'train',
    'tram',
    'bus',
    'flight',
    'dossier',
    'trail',
    'signal',
    'intro',
    'title'
  ];
  // Older private packages contain only the original ground models.
  const fleet = DispatchData.fleet || { train: ['train'], tram: ['tram'], bus: ['bus'] };
  const photos = Object.keys(DispatchData.images);
  const sounds = Object.keys(DispatchData.sounds);
  const validPoint = (p) =>
    Array.isArray(p) &&
    p.length >= 2 &&
    p.length <= 3 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 &&
    Math.abs(p[1]) <= 90;

  // Only the route traversal uses this window. Music and captions keep the shot boundaries.
  function travelWindow(start, end) {
    const hold = Math.min(1.25, (end - start) / 8);
    return { depart: start + hold, arrive: start + 4 * hold };
  }

  function cardTiming(shot, index) {
    const count = shot.pictures?.length || shot.photos.length;
    const span = shot.end - shot.start;
    const enter = shot.start + (0.87 * span * index) / count;
    // Show the first print before the voice enters, then let each following sheet glide in.
    return { enter, land: enter + Math.min(index ? 0.8 : 0.4, span / 7) };
  }

  // The lens distortion follows the same travel curve as the camera.
  function zoom(shot, u) {
    if (shot.type === 'globe' || (shot.city && !shot.vehicle && shot.type !== 'trail')) return 1 - (1 - u) ** 3;
    if (['train', 'tram', 'bus', 'dossier', 'title'].includes(shot.type)) return u * u * (3 - 2 * u);
    return 0;
  }

  const railPasses = 11;
  // Fractions of the intro shared by the grid, caption and sound cues.
  const introTiming = { connected: 1 / 3, reveal: 0.4, ready: 0.5, objective: 0.55 };

  // Fast reveal with zero velocity at both ends and a longer deceleration.
  function trace(x) {
    return 1 - (1 - x) ** 3 * (1 + 3 * x);
  }

  // Reserve attention cues for a fix or an endpoint. Passes and prints are physical contacts.
  function stops(shot) {
    const { start, end, travel, type } = shot;
    if (type === 'dossier') {
      const count = shot.pictures?.length || shot.photos.length;
      return Array.from({ length: count }, (_, i) => cardTiming(shot, i).land);
    }
    if (type === 'train')
      return Array.from({ length: railPasses }, (_, i) => start + ((end - start) * (i + 0.5)) / railPasses);
    if (travel) return [travel.depart, travel.arrive];
    if (type === 'globe' || type === 'station') return [start + Math.min(0.61, (end - start) * 0.35)];
    return [];
  }

  // Durations come from the neighboring shots. A short insert must never need three live scenes.
  function transition(from, to, beat) {
    const room = 0.36 * Math.min(from.end - from.start, to.end - to.start);
    const span = Math.min(1, beat, room);
    let kind = 'dissolve',
      before = 0.55 * span,
      after = 0.45 * span;
    let axis;
    if (from.travel) {
      // Preserve the full overview through the last beat.
      before = 0;
      after = span;
    } else if (to.travel) {
      const point = from.point || from.city?.center;
      if (
        from.type === 'city' &&
        point &&
        to.city?.center &&
        Terrain.project(to.city, point).every((v) => Math.abs(v) < 0.28)
      ) {
        kind = 'rise';
        const path = to.route || DispatchData.route;
        const first = Terrain.project(to.city, path[0]);
        const last = Terrain.project(to.city, path.at(-1));
        axis = [last[0] - first[0], last[1] - first[1]];
      }
      before = Math.min(1.65, beat * 2, room);
      after = 0;
    } else if (from.type === 'globe' && to.city) {
      kind = 'dive';
      before = span;
    } else if (from.type === 'station' && to.type === 'train') {
      kind = 'rail';
      before = 0.62 * span;
      after = 0.32 * span;
    } else if (to.type === 'dossier') {
      kind = 'paper';
      before = 0.25 * span;
      after = Math.min(0.48, room);
    } else if (from.type === 'dossier' && to.city) {
      kind = 'survey';
      before = span;
    }
    return { kind, before, after, axis };
  }

  function validTime(value) {
    if (
      typeof value !== 'string' ||
      !/^[1-9][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9][+-]([01][0-9]|2[0-3]):[0-5][0-9]$/.test(
        value
      )
    )
      return false;
    const date = new Date(value.slice(0, 19) + 'Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19);
  }

  function checkItinerary(steps) {
    if (!Array.isArray(steps) || !steps.length) throw Error('Expected itinerary steps');
    let previous = -Infinity, end = -Infinity;
    for (const [i, step] of steps.entries()) {
      if (
        !validTime(step?.localTime) ||
        !['title', 'description', ...('alternative' in step ? ['alternative'] : [])].every(
          key => typeof step[key] === 'string' && step[key].length
        ) ||
        ('url' in step && (typeof step.url !== 'string' || !/^https:\/\/(?:[a-zA-Z0-9-]+[.])+[a-zA-Z]{2,}(?:\/[^\s]*)?$/.test(step.url))) ||
        ('tripType' in step && (!['Trip', 'TrainTrip', 'BusTrip'].includes(step.tripType) || !step.until)) ||
        ('until' in step && (!validTime(step.until) || Date.parse(step.until) <= Date.parse(step.localTime))) ||
        Date.parse(step.localTime) <= previous || Date.parse(step.localTime) < end
      ) throw Error('Check itinerary step ' + (i + 1) + ' and its times.');
      previous = Date.parse(step.localTime);
      end = step.until ? Date.parse(step.until) : previous;
    }
  }

  function compile(p) {
    if (
      !p ||
      ('sampleItinerary' in p && typeof p.sampleItinerary !== 'boolean') ||
      typeof p.name !== 'string' ||
      typeof p.code !== 'string' ||
      !Number.isFinite(p.bpm) ||
      p.bpm < 20 ||
      p.bpm > 300 ||
      !Array.isArray(p.scenes) ||
      !p.scenes.length
    )
      throw Error('Use a name, code, BPM from 20–300 and at least one scene.');
    if ('itinerary' in p) checkItinerary(p.itinerary);
    const unit = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
    if ('score' in p) {
      if ('music' in p || 'mix' in p) throw Error('Use only one score, music track or master mix');
      const { bpm, stems } = p.score ?? {};
      if (!Number.isFinite(bpm) || bpm < 20 || bpm > 300 || !Array.isArray(stems) || !stems.length)
        throw Error('A score needs a tempo and at least one stem');
      for (const stem of stems) {
        if (
          !Number.isFinite(stem?.beats) ||
          stem.beats <= 0 ||
          stem.beats > 1024 ||
          !unit(stem.quiet) ||
          !unit(stem.full) ||
          !sounds.includes(stem.sound)
        )
          throw Error('Check stem sound, beats and quiet and full levels');
      }
    }
    let duration = 0;
    const history = [];
    const scenes = p.scenes.map((a, i) => {
      const vehicle = Object.hasOwn(fleet, a?.type);
      if (vehicle) {
        const choices = fleet[a.type];
        const model = 'model' in a ? a.model : choices[0];
        if (!choices.includes(model)) throw Error('Invalid ' + a.type + ' model');
        if ((a.type === 'flight' || a.map || a.city || a.endpoints) && !a.route)
          throw Error('Enter a route for this trip');
        a = { ...a, model };
      }
      if (a?.map) {
        if (a.city) throw Error('Use a library map ID or an inline capture');
        const saved = DispatchData.maps[a.map];
        if (!saved) throw Error('Unknown map asset ' + a.map);
        const defaults = a.type === 'city' ? { ...saved } : { point: saved.city.center, city: saved.city };
        if (a.point && saved.city.center) delete defaults.elevation;
        a = { ...defaults, ...a };
      }
      if (
        !a ||
        ('alternative' in a && ((!vehicle && a.type !== 'trail') || typeof a.alternative !== 'boolean')) ||
        ('energy' in a && !unit(a.energy)) ||
        !types.includes(a.type) ||
        typeof a.title !== 'string' ||
        ('label' in a && typeof a.label !== 'string') ||
        ('routeCredit' in a && typeof a.routeCredit !== 'string') ||
        ('note' in a && typeof a.note !== 'string') ||
        ('details' in a &&
          (!Array.isArray(a.details) ||
            !a.details.length ||
            a.details.length > 4 ||
            !a.details.every((line) => typeof line === 'string' && line.length && !/[\r\n]/.test(line)))) ||
        !Number.isFinite(a.beats) ||
        a.beats <= 0 ||
        a.beats > 1024 ||
        (a.sound && !sounds.includes(a.sound)) ||
        (a.photo && !photos.includes(a.photo)) ||
        ((a.point || a.type === 'globe') && !validPoint(a.point)) ||
        ('route' in a && (!Array.isArray(a.route) || a.route.length < 2 || !a.route.every(validPoint) ||
          (vehicle && !a.route.some(([x, y]) => x !== a.route[0][0] || y !== a.route[0][1])))) ||
        (a.type === 'dossier' &&
          (!Array.isArray(a.photos) || !a.photos.length || a.photos.some((x) => !photos.includes(x))))
      )
        throw Error('Check scene ' + (i + 1) + ' in your JSON against the field guide.');
      if (a.type === 'city' || a.city) {
        const m = a.city;
        if (
          !m ||
          typeof m.image !== 'string' ||
          !/^data:image\/(png|jpeg);base64,/.test(m.image) ||
          !Number.isInteger(m.size) ||
          m.size < 2 ||
          m.size > 257 ||
          !Array.isArray(m.heights) ||
          (m.heights.length !== 0 && m.heights.length !== m.size * m.size) ||
          !m.heights.every((v) => v === null || Number.isFinite(v)) ||
          !Number.isFinite(m.widthM) ||
          m.widthM <= 0
        )
          throw Error('Invalid map snapshot.');
        if (
          m.names &&
          (!Array.isArray(m.names) ||
            !m.names.every(
              (item) =>
                Array.isArray(item) &&
                item.length === 3 &&
                unit(item[0]) &&
                unit(item[1]) &&
                typeof item[2] === 'string'
            ))
        )
          throw Error('Invalid map label');
        if (
          m.blocks &&
          (!Array.isArray(m.blocks) ||
            !m.blocks.every(
              (b) =>
                Number.isFinite(b?.height) &&
                Array.isArray(b.points) &&
                b.points.length >= 3 &&
                b.points.length <= 120 &&
                b.points.every((q) => Array.isArray(q) && q.length === 2 && q.every(unit))
            ))
        )
          throw Error('Invalid map geometry');
        if (!['city', 'station', 'trail', 'model', 'train', 'tram', 'bus'].includes(a.type)) throw Error('Unsupported map scene');
        if (m.center || a.type !== 'city') {
          if (!validPoint(m.center) || m.center.length !== 2 || Math.abs(m.center[1]) > 84)
            throw Error('Expected map center');
          const positions = vehicle || a.type === 'trail' ? a.route || DispatchData.route : [a.point || m.center];
          for (const point of positions) {
            if (Terrain.project(m, point).some((v) => Math.abs(v) > 0.5))
              throw Error('Location outside map. Capture a wider area.');
          }
          if (!vehicle && a.point && a.type !== 'trail' && a.elevation == null)
            a = { ...a, elevation: Terrain.height(m, ...Terrain.project(m, a.point)) };
        }
      }
      if (
        a.pictures &&
        (!Array.isArray(a.pictures) ||
          a.pictures.length > 5 ||
          !a.pictures.every((x) => typeof x === 'string' && /^data:image\/(png|jpeg);base64,/.test(x)))
      )
        throw Error('Use embedded JPEG or PNG images.');
      if ('localTime' in a && !validTime(a.localTime))
        throw Error('Expected localTime with date and numeric UTC offset');
      if (
        'arriveAt' in a &&
        ((!vehicle && a.type !== 'trail') || !validTime(a.arriveAt) || !(Date.parse(a.arriveAt) > Date.parse(a.localTime)))
      )
        throw Error('Trip arrival must follow departure');
      if (
        'endpoints' in a &&
        ((!vehicle && a.type !== 'trail') ||
          !Array.isArray(a.endpoints) ||
          a.endpoints.length !== 2 ||
          !a.endpoints.every((v) => typeof v === 'string' && v.length))
      )
        throw Error('Expected two endpoint labels');
      const start = duration;
      duration += (a.beats * 60) / p.bpm;
      const leg = vehicle && a.route ? Journey.leg(a) : null;
      const shot = {
        ...a,
        vehicle,
        leg,
        history: leg ? history.slice() : undefined,
        theme: DispatchData.styles[p.style],
        code: p.code,
        sampleItinerary: p.sampleItinerary,
        start,
        end: duration,
        travel: a.type === 'trail' ? travelWindow(start, duration) : undefined,
        index: i
      };
      if (!a.alternative) {
        if (leg) history.push(leg);
        if (a.type === 'trail') history.push({ path: a.route || DispatchData.route, city: a.city });
      }
      return { ...shot, stops: stops(shot), incoming: null, outgoing: null };
    });
    scenes[0].dialBase = 0;
    for (let i = 1; i < scenes.length; i++) {
      scenes[i].dialBase = scenes[i - 1].dialBase + scenes[i - 1].stops.length;
      const join = transition(scenes[i - 1], scenes[i], 60 / p.bpm);
      scenes[i - 1].outgoing = join;
      scenes[i].incoming = join;
    }
    if ('motionVolume' in p && !unit(p.motionVolume)) throw Error('Motion volume must be between 0 and 1');
    if (p.mix && ('motionVolume' in p || p.music || p.selectionSound || scenes.some((s) => s.voice)))
      throw Error('Use a master mix or separate music and voice tracks');
    const clips = Soundtrack.clips(p, scenes);
    for (const { id } of clips) if (!sounds.includes(id)) throw Error('Missing audio ' + id);
    return {
      clips,
      motionVolume: p.motionVolume ?? 0,
      chapters: scenes.map((s) => s.start / duration),
      duration,
      scenes,
      bpm: p.bpm,
      code: p.code
    };
  }

  function tripTime(shot, u) {
    if (!shot.arriveAt || u === 0) return shot.localTime;
    if (u === 1) return shot.arriveAt;
    // Keep an explicit offset when crossing a time-zone boundary until arrival.
    const delta = Date.parse(shot.arriveAt) - Date.parse(shot.localTime);
    const start = Date.parse(shot.localTime.slice(0, 19) + 'Z');
    return new Date(start + delta * u).toISOString().slice(0, 19) + shot.localTime.slice(19);
  }

  function frame(seq, a, t) {
    // Scenery keeps moving through the overlap on either side of the edit.
    const motion = (t - a.start) / (a.end - a.start);
    const progress = clamp(motion);
    const u = a.travel ? trace(clamp((t - a.travel.depart) / (a.travel.arrive - a.travel.depart))) : progress;
    const distance = a.leg ? THREE.MathUtils.smoothstep(progress, 0.1, 0.83) : u;
    const cursor = a.leg && Journey.locate(a.leg, distance);
    let step = 0;
    while (step < a.stops.length && a.stops[step] <= t) step++;
    const snap = step ? Math.max(0, 1 - (t - a.stops[step - 1]) / 0.115) ** 2 : 0;
    let point = cursor?.point || a.point,
      elevation = a.elevation;
    if (a.type === 'trail') {
      const path = a.route || DispatchData.route;
      const location = Terrain.waypoint(path, u);
      point = location.slice(0, 2);
      elevation =
        location[2] ?? (a.city ? Terrain.height(a.city, ...Terrain.project(a.city, point)) : undefined);
    }
    return {
      scene: a,
      fraction: clamp(t / seq.duration),
      chapters: seq.chapters,
      step,
      snap,
      cursor,
      localTime: tripTime(a, distance),
      index: a.index,
      t,
      u,
      motion,
      progress,
      point,
      elevation,
      beat: (t * seq.bpm) / 60
    };
  }

  function sample(seq, t) {
    const shot = seq.scenes.find((s) => s.end > t) || seq.scenes.at(-1);
    const state = frame(seq, shot, t);
    const incoming = shot.incoming && t < shot.start + shot.incoming.after;
    const outgoing = shot.outgoing && t >= shot.end - shot.outgoing.before;
    if (!incoming && !outgoing) return state;
    const { kind, before, after } = incoming ? shot.incoming : shot.outgoing;
    const boundary = incoming ? shot.start : shot.end;
    const phase = clamp((t - boundary + before) / (before + after));
    const other = seq.scenes[shot.index + (incoming ? -1 : 1)];
    state.join = { kind, phase, incoming: !!incoming, other: frame(seq, other, t) };
    return state;
  }

  return { compile, sample, fleet, types, sounds, photos, zoom, cardTiming, railPasses, introTiming };
})();
