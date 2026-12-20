(function() {
  "use strict";
  const $ = id => document.getElementById(id);
  const audio = Soundtrack.player($('message'));
  const narrow = matchMedia('(max-width: 850px) and (orientation: portrait)');
  document.body.classList.toggle('studio', DispatchData.studio);
  const project = $('project'),
    seek = $('seek'),
    screen = $('screen');
  function setAspect(vertical) {
    $('frame').classList.toggle('vertical', vertical);
    $('aspect').setAttribute('aria-pressed', String(vertical));
    return vertical ? [810, 1440] : [1280, 800];
  }
  [screen.width, screen.height] = setAspect(narrow.matches);
  const view = Dispatch.renderer(screen);

  function resize(vertical) {
    view.resize(...setAspect(vertical), seq);
    if (seq) {
      show(time, false);
      syncAudio();
      anchor = performance.now() - time * 1000;
    }
  }
  narrow.onchange = e => resize(e.matches);
  $('aspect').onclick = () => resize(screen.width > screen.height);
  let seq, selected = -1,
    time = 0,
    playing = false,
    anchor = 0,
    orbit = 0,
    hud = true,
    enabled = false,
    drag, frame, posterTime;
  const clock = sec => String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(Math.floor(sec % 60))
    .padStart(2, '0');

  function show(t, notify = true) {
    const previous = time;
    time = Math.max(0, Math.min(seq.duration, t));
    const v = Dispatch.sample(seq, time);
    if (playing && v.join && drag === undefined && v.join.phase > 0) {
      // Return a manually orbited view to the authored framing during the handoff.
      orbit *= Math.exp(-8 * Math.max(0, time - previous));
    }
    if (selected !== v.index) {
      selected = v.index;
      if (!playing && drag === undefined) orbit = 0;
      fillEditor(v.scene);
      $('position').textContent = (selected + 1) + ' / ' + seq.scenes.length;
      $('previousScene').disabled = selected === 0;
      $('nextScene').disabled = selected === seq.scenes.length - 1;
      Array.from($('list').children).forEach((el, i) => el.classList.toggle('active', i === selected));
      if (notify && enabled && !playing && current().selectionSound)
        audio.play([Soundtrack.selection(current().selectionSound, selected)], 0);
      screen.dispatchEvent(new CustomEvent('dispatch:scene', {
        bubbles: true,
        detail: v
      }));
    }
    view.draw(posterTime === undefined ? v : Dispatch.sample(seq, posterTime), orbit, hud);
    seek.value = time;
    $('time').textContent = clock(time);
  }

  function tick() {
    if (!playing) return;
    show((performance.now() - anchor) / 1000);
    if (time >= seq.duration) pause();
    else frame = requestAnimationFrame(tick);
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    audio.stop();
    $('play').textContent = '▶ Play';
  }

  function play() {
    if (playing) return;
    posterTime = undefined;
    if (time >= seq.duration) show(0, false);
    anchor = performance.now() - time * 1000;
    playing = true;
    $('play').textContent = 'Ⅱ Pause';
    syncAudio();
    tick();
  }

  function go(t) {
    posterTime = undefined;
    show(t);
    syncAudio();
    anchor = performance.now() - time * 1000;
  }
  // Show a readable still when browsing. Play starts before the first spoken word.
  function selectScene(shot, notify = true) {
    orbit = 0;
    if (playing) return go(shot.start);
    posterTime = shot.start + (shot.end - shot.start) * .55;
    show(shot.start, notify);
  }
  let version = 0;
  async function choose(index, focus = 0, data = DispatchProjects[index]) {
    const request = ++version;
    pause();
    if (!DispatchData.styles[data.style]) throw Error('Unknown project style. Rebuild the studio.');
    const incoming = Dispatch.compile(data);
    await view.prepare(incoming);
    if (request !== version) return;
    pause();
    DispatchProjects[index] = data;
    project.options[index].text = data.name;
    seq = incoming;
    $('openPlan').hidden = !data.itinerary;
    $('openPlan').onclick = () => {
      pause();
      $('plan').showModal();
      showItinerary($('plan'), data);
    };
    project.value = index;
    $('theme').value = data.style;
    selected = -1;
    $('list').replaceChildren();
    seek.max = seq.duration;
    $('stats').textContent = seq.bpm + ' BPM   /   ' + seq.duration.toFixed(1) + ' SEC   /   ' + seq.code;
    for (const a of seq.scenes) {
      const btn = document.createElement('button'),
        stamp = document.createElement('span');
      stamp.textContent = clock(a.start);
      btn.append(stamp, document.createTextNode(a.title));
      btn.onclick = () => selectScene(a);
      $('list').append(btn);
    }
    selectScene(seq.scenes[focus], false);
    document.querySelector("main").inert = false;
  }

  function add(p, i) {
    project.add(new Option(p.name, i))
  }
  DispatchProjects.forEach(add);
  project.onchange = () => choose(Number(project.value));
  $('play').onclick = () => playing ? pause() : play();
  seek.oninput = () => go(Number(seek.value));
  $('sound').onclick = () => {
    enabled = !enabled;
    $('sound').textContent = enabled ? 'Audio on' : 'Audio off';
    $('sound').setAttribute('aria-pressed', String(enabled));
    if (!enabled) audio.stop();
    else if (!playing) audio.preload(seq.clips);
    else syncAudio();
  };
  let append = false;
  $('open').onclick = () => {
    append = false;
    $('file').click()
  };
  $('append').onclick = () => {
    append = true;
    $('file').click()
  };
  $('file').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.version !== 1) throw Error('Expected a Dispatch version 1 project');
      if (append) {
        const p = current();
        await choose(project.selectedIndex, p.scenes.length, {
          ...p,
          scenes: [...p.scenes, ...data.scenes]
        });
        $('status').textContent = 'Added ' + data.scenes.length + ' scenes at ' + p.bpm + ' BPM.';
      } else {
        const i = DispatchProjects.push(data) - 1;
        add(data, i);
        try {
          await choose(i)
        } catch (e) {
          DispatchProjects.pop();
          project.remove(i);
          throw e
        }
      }
      $('message').textContent = 'Loaded ' + f.name;
    } catch (err) {
      $('message').textContent = 'Could not load file. ' + err.message
    }
    e.target.value = '';
  };
  $('save').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(clean(current()), null,
      2)], {
      type: 'application/json'
    }));
    link.download = current().id + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  function step(direction) {
    const shot = seq.scenes[selected + direction];
    if (!shot) return;
    selectScene(shot);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      screen.animate([{ transform: 'translateY(' + direction * 18 + '%)' }, { transform: 'none' }],
        { duration: 190, easing: 'ease-out' });
  }
  $('previousScene').onclick = () => step(-1);
  $('nextScene').onclick = () => step(1);
  screen.onpointerdown = e => {
    if (!seq || !e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, stamp: e.timeStamp };
    screen.setPointerCapture(e.pointerId);
  };
  screen.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      drag.axis = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'orbit';
    }
    if (drag.axis === 'vertical') {
      screen.style.transform = 'translateY(' + Math.max(-100, Math.min(100, dy * .5)) + 'px)';
      return;
    }
    const turn = dx * .009;
    orbit += turn;
    audio.turn(turn * 1000 / Math.max(4, e.timeStamp - drag.stamp));
    drag.stamp = e.timeStamp;
    drag.x = e.clientX;
    show(time);
  };
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    const { x, y, axis } = drag;
    drag = undefined;
    screen.style.transform = '';
    if (e.type !== 'pointerup') return;
    const dy = e.clientY - y, dx = e.clientX - x;
    if (axis !== 'orbit' && Math.abs(dy) >= 44 && Math.abs(dy) > Math.abs(dx))
      step(dy < 0 ? 1 : -1);
    else if (!axis && Math.hypot(dx, dy) < 9) $('play').click();
  }
  screen.onpointerup = screen.onpointercancel = screen.onlostpointercapture = release;
  window.addEventListener('keydown', e => {
    if (!seq || $('mapBox').open || $('plan').open || e.target.matches('input,select,textarea,button,summary') || e.metaKey || e.ctrlKey)
      return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      step(e.key === 'ArrowUp' ? -1 : 1);
    }
    if (e.key === ' ') {
      e.preventDefault();
      playing ? pause() : play()
    }
    if (e.key === 'h' || e.key === 'H') {
      hud = !hud;
      show(time)
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') selectScene(seq.scenes[(selected + (e.key ===
      'ArrowRight' ? 1 : -1) + seq.scenes.length) % seq.scenes.length]);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  });
  const current = () => DispatchProjects[project.selectedIndex];
  for (const id of Dispatch.types)
    if (id !== 'city') $('kind').add(new Option(id, id));
  for (const control of ['fx', 'voice', 'music', 'selectionSound'])
    for (const id of ['', ...Dispatch.sounds]) $(control).add(new Option(id || 'None', id));
  $('area').add(new Option('None', ''));
  for (const [id, map] of Object.entries(DispatchData.maps))
    if (map.city.center) $('area').add(new Option(map.title, id));

  function fillEditor(a) {
    const p = current();
    for (const key of ['title', 'note', 'label', 'beats', 'elevation']) $(key).value = a[key] ?? '';
    if (a.map && a.type !== 'city') $('elevation').value = p.scenes[a.index].elevation ?? '';
    $('lon').value = a.point?.[0] ?? '';
    $('lat').value = a.point?.[1] ?? '';
    $('details').value = (a.details || []).join('\n');
    $('fx').value = a.sound || '';
    $('voice').value = a.voice || '';
    $('music').value = p.music || '';
    $('music').parentElement.hidden = !!p.score;
    $('energyRow').hidden = !p.score;
    $('energy').value = (a.energy ?? 0.5) * 100;
    $('selectionSound').value = p.selectionSound || '';
    $('localTime').value = a.localTime || '';
    $('sampleItinerary').value = p.sampleItinerary ? 'sample' : 'plan';
    for (const id of ['from', 'to', 'arriveAt', 'alternative'])
      $(id + 'Row').hidden = !a.vehicle && a.type !== 'trail';
    $('alternative').value = a.alternative ? 'option' : 'main';
    $('routeRow').hidden = !a.vehicle;
    $('routeCreditRow').hidden = !a.vehicle;
    $('routeCredit').value = a.routeCredit || '';
    $('route').value = a.vehicle && a.route ? a.route.map(p => p.join(', ')).join('\n') : '';
    $('arriveAt').value = a.arriveAt || '';
    $('from').value = a.endpoints?.[0] || '';
    $('to').value = a.endpoints?.[1] || '';
    $('motionVolume').value = (p.motionVolume ?? 0)*100;
    for (const id of ['music','fx','voice','selectionSound','motionVolume']) $(id).disabled = !!p.mix;
    $('areaRow').hidden = !['station','trail','model','train','tram','bus'].includes(a.type) || !!(a.city && !a.map);
    $('area').value = a.map || '';
    $('name').value = p.name;
    $('bpm').value = p.bpm;
    for (const key of ['lon', 'lat', 'elevation']) {
      $(key).disabled = a.vehicle || ['city', 'trail'].includes(a.type);
      $(key).parentElement.hidden = a.vehicle;
    }
    const choices = a.vehicle ? Dispatch.fleet[a.type] : Object.keys(DispatchData.models);
    $('model').replaceChildren(...choices.map(key => new Option(key, key)));
    for (const [id, types] of Object.entries({
        model: ['model', ...Object.keys(Dispatch.fleet)],
        camera: ['model'],
        yaw: ['model', 'city', 'station'],
        relief: ['city', 'trail', 'station', 'model']
      })) {
      $(id + 'Row').hidden = !types.includes(a.type) || (id === 'relief' && !a.city && a.type !== 'trail');
      $(id).value = a[id] ?? ({
        yaw: 0,
        camera: 'orbit',
        relief: a.type === 'trail' ? 2.8 : 1.5
      })[id] ?? '';
    }
    $('pictures').value = '';
    $('pictureRow').hidden = !['dossier', 'title', 'city'].includes(a.type);
    $('prev').disabled = selected === 0;
    $('next').disabled = selected === seq.scenes.length - 1;
    $('remove').disabled = seq.scenes.length === 1;
  }
  $('edit').ontoggle = () => {
    if ($('edit').open) pause()
  };
  $('editor').onfocusin = pause;
  async function resizeImage(f) {
    const img = await createImageBitmap(f);
    const k = Math.min(1, 1800 / Math.max(img.width, img.height)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(k * img.width));
    c.height = Math.max(1, Math.round(k * img.height));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    img.close();
    return c.toDataURL('image/jpeg', .92);
  }
  async function change(action) {
    pause();
    const i = project.selectedIndex,
      p = {
        ...current(),
        scenes: current().scenes.slice()
      };
    let n = selected;
    const a = {
      ...p.scenes[n]
    };
    try {
      if (action === 'apply') {
        p.name = $('name').value;
        p.bpm = +$('bpm').value;
        if (p.score) a.energy = $('energy').valueAsNumber / 100;
        if (!p.mix) p.motionVolume = $('motionVolume').valueAsNumber / 100 || 0;
        for (const key of ['title', 'note', 'label']) a[key] = $(key).value;
        if ($('details').value) a.details = $('details').value.split('\n');
        else delete a.details;
        p.sampleItinerary = $('sampleItinerary').value === 'sample';
        const vehicle = Object.hasOwn(Dispatch.fleet, a.type);
        if (vehicle) {
          a.model = $('model').value;
          if ($('routeCredit').value) a.routeCredit = $('routeCredit').value;
          else delete a.routeCredit;
          if ($('route').value) {
            a.route = $('route').value.split('\n').filter(row => row.trim()).map(row =>
              row.split(',').map(value => value.trim() ? Number(value) : NaN));
          } else delete a.route;
        }
        if (a.type === 'trail' || vehicle) {
          if ($('alternative').value === 'option') a.alternative = true;
          else delete a.alternative;
          const labels = [$('from').value, $('to').value];
          if (labels.some(Boolean)) a.endpoints = labels;
          else delete a.endpoints;
        }
        a.beats = +$('beats').value;
        a.sound = $('fx').value;
        for (const [data, field] of [[a,'localTime'], [a,'arriveAt'], [a,'voice'], [p,'music'], [p,'selectionSound']]) {
          if ($(field).value) data[field] = $(field).value;
          else delete data[field];
        }
        if (!$('areaRow').hidden) {
          if ($('area').value) a.map = $('area').value;
          else delete a.map;
        }
        if (!$('lon').disabled) {
          const lon = $('lon').value,
            lat = $('lat').value;
          if (Boolean(lon) !== Boolean(lat) || (!lon && a.type === 'globe')) throw Error(
            'Enter both coordinates for a location.');
          a.point = lon ? [+lon, +lat] : undefined;
          a.elevation = $('elevation').value ? +$('elevation').value : undefined;
        }
        const files = Array.from($('pictures').files);
        if (files.length) a.pictures = await Promise.all(files.slice(0, a.type === 'dossier' ? 5 : 1).map(
          resizeImage));
        if (a.type === 'model') {
          a.model = $('model').value;
          a.camera = $('camera').value
        }
        if (['model', 'city', 'station'].includes(a.type)) a.yaw = +$('yaw').value;
        if (!vehicle && (a.city || a.map || a.type === 'trail')) a.relief = +$('relief').value;
        p.scenes[n] = a;
      }
      if (action === 'prev' || action === 'next') {
        const k = n + (action === 'prev' ? -1 : 1);
        [p.scenes[n], p.scenes[k]] = [p.scenes[k], p.scenes[n]];
        n = k;
      }
      if (action === 'remove') {
        p.scenes.splice(n, 1);
        n = Math.min(n, p.scenes.length - 1)
      }
      if (action === 'copy') p.scenes.splice(++n, 0, a);
      if (action === 'insert') {
        const type = $('kind').value,
          shot = {
            type,
            title: type,
            beats: 8
          };
        const example = DispatchData.examples?.[type];
        if (example) Object.assign(shot, example, {label: 'SAMPLE  /  ' + type.toUpperCase()});
        if (type === 'model') shot.model = Object.keys(DispatchData.models)[0];
        if (type === 'trail' && DispatchData.maps['mullerthal-overview']) shot.map = 'mullerthal-overview';
        if (type === 'station' && DispatchData.maps.gent) {
          shot.map = 'gent';
          shot.yaw = 160;
          shot.relief = .4;
        }
        if (type === 'globe') shot.point = a.point || [6.3494, 49.8214];
        if (type === 'intro') {
          shot.title = p.name;
          shot.energy = 0;
          if (a.point) shot.point = a.point;
        }
        if (type === 'dossier') shot.photos = ['base', 'passage', 'outlook'];
        if (type === 'title') shot.photo = 'forest';
        p.scenes.splice(++n, 0, shot);
      }
      await choose(i, n, p);
      $('status').textContent = 'Updated. Save project to keep this version.';
    } catch (e) {
      $('status').textContent = e.message
    }
  }
  $('editor').onsubmit = e => {
    e.preventDefault();
    change('apply')
  };
  for (const id of ['copy', 'insert', 'prev', 'next', 'remove']) $(id).onclick = () => change(id);

  function clean(p) {
    return {
      ...p,
      scenes: p.scenes.map(s => {
        if (!s.map) return s;
        const {
          city,
          ...rest
        } = s;
        return rest;
      })
    };
  }

  function syncAudio() {
    if (playing && enabled) audio.play(seq.clips, time, seq.wind);
  }
  for (const key of Object.keys(DispatchData.styles)) $('theme').add(new Option(key, key));
  $('theme').onchange = () => choose(project.selectedIndex, selected, {
    ...current(),
    style: $('theme').value
  });
  $('new').onclick = () => {
    const p = {
      id: 'brief-' + Date.now(),
      version: 1,
      code: 'D-01',
      name: 'New briefing',
      style: $('theme').value,
      bpm: 72,
      scenes: [{
        title: 'New mission',
        type: 'title',
        beats: 8
      }]
    };
    const i = DispatchProjects.push(p) - 1;
    add(p, i);
    choose(i);
    $('edit').open = true
  };
  if (DispatchData.studio) MapDesk.init(() => {
    pause();
    return seq.scenes[selected]
  }, async shot => {
    const p = {
      ...current(),
      scenes: current().scenes.slice()
    };
    p.scenes.splice(selected + 1, 0, shot);
    await choose(project.selectedIndex, selected + 1, p);
  });
  const first = choose(0);
  window.player = {
    go,
    choose,
    pause,
    play,
    ready: Promise.all([document.fonts.ready, first]).then(() => show(time, false))
  };
})();
