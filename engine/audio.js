window.Soundtrack = (() => {
  function motion(tracks, shot, volume) {
    const { type, start, end, stops, travel, index } = shot;
    const duration = end - start;
    function cue(name, at, gain, rate = 1, pan = 0, until = end) {
      if (at >= until) return;
      // Limit pitch changes when authors stretch a scene or use very short beats.
      const speed = Math.min(name === 'air' ? 10 : 1.65, Math.max(0.58, rate));
      tracks.push({ id: 'motion-' + name, start: at, end: until, gain: gain * volume, rate: speed, pan });
    }
    // A repeatable set of takes. Seeking and offline rendering must sound identical.
    const variation = (i) => Math.sin((i + 1) * 13.73 + index * 5.31);
    const lead = shot.incoming?.before ?? 0;
    const tail = shot.outgoing?.after ?? 0;
    function focus(at, take, gain, rate) {
      cue('dial-' + take, at, gain, rate + 0.045 * variation(take), 0.14 * variation(take + 1));
    }

    if (type === 'intro') {
      const { connected, reveal, ready } = Dispatch.introTiming;
      cue('shift', start + duration * 0.04, 0.097, 0.78);
      cue('ping', start + duration * connected, 0.074, 1.5);
      for (let i = 0; i < 5; i++)
        cue('tick', start + duration * (reveal + (ready - reveal) * i / 5), 0.086, 0.8 + i * 0.12, i * 0.2 - 0.4);
      cue('ping', start + duration * ready, 0.092, 0.75);
      return;
    }
    if (type === 'dossier') {
      stops.forEach((land, i) => {
        const { enter } = Dispatch.cardTiming(shot, i);
        const slide = Math.min(0.48 + 0.11 * variation(i), (land - enter) * 0.74);
        const side = i % 2 ? 0.39 : -0.39;
        cue('brush', land - slide, 0.052 + 0.016 * variation(i), 0.55 / slide, side, land);
        cue(
          'print-' + ((i % 3) + 1),
          land,
          [0.154, 0.164, 0.105][i % 3],
          0.83 + 0.08 * variation(i),
          side * 0.37
        );
      });
      return;
    }
    if (type === 'train') {
      cue('carriage', start - lead, 0.18, 4.2 / (duration + lead + tail), -0.12, end + tail);
      cue('passing', start, 0.155, 6 / (duration + tail), 0.16, end + tail);
      stops.forEach((at, i) => {
        const pass = Math.sin((Math.PI * (at - start)) / duration);
        cue(
          'rail',
          at,
          (0.074 + 0.05 * pass) * (1 + 0.24 * variation(i)),
          0.85 + 0.17 * variation(i + 2),
          -0.23
        );
        cue('air', Math.max(start, at - 0.096), 0.046 * pass, 8.35 + variation(i), 0.42);
      });
      return;
    }
    if (travel) {
      const { depart, arrive } = travel;
      cue('canopy', start - lead, 0.068, 9.3 / (duration + lead + tail), 0, end + tail);
      cue('creek', depart, 0.101, 4 / (arrive - depart), -0.14, arrive);
      focus(depart, 1, 0.083, 0.92);
      focus(arrive, 3, 0.112, 0.73);
      return;
    }
    if (type === 'station') cue('motor', start - lead, 0.108, 2.4 / (duration + lead), -0.21);
    if (type === 'globe' || type === 'station')
      focus(stops[0], type === 'globe' ? 2 : 3, 0.112, type === 'globe' ? 1.06 : 0.84);
  }

  function selection(id, index, start = 0) {
    return { id, start, gain: 0.16 + 0.025 * Math.cos(index * 2), rate: 1 + 0.08 * Math.sin(index * 4) };
  }

  // Keep the band on a single downbeat. Only the mix follows the cuts.
  function scoreTracks(project, scenes) {
    if (!project.score) return [];
    const { bpm, stems } = project.score;
    const end = scenes.at(-1).end;
    const beat = 60 / project.bpm;
    return stems.map(({ sound, beats, quiet, full }) => {
      const curve = [[0, 0]];
      for (const shot of scenes) {
        const gain = quiet + (full - quiet) * (shot.energy ?? 0.5);
        const half = (shot.end - shot.start) * 0.45;
        const attack = shot.index === 0 ? 0.08 : 1.5 * beat;
        const release = shot.end === end ? 3 * beat : 1.5 * beat;
        curve.push([shot.start + Math.min(attack, half), gain], [shot.end - Math.min(release, half), gain]);
      }
      curve.push([end, 0]);
      return { id: sound, start: 0, end, rate: project.bpm / bpm, loop: (60 * beats) / bpm, curve };
    });
  }

  function clips(project, scenes) {
    const tracks = scoreTracks(project, scenes);
    function add(id, start, gain, voice = false) {
      if (!id) return;
      const clip = { id, start, gain, voice };
      tracks.push(clip);
      return clip;
    }
    const backing = tracks[0] ?? (project.mix ? add(project.mix, 0, 1) : add(project.music, 0, 0.18));
    for (const shot of scenes) {
      let signal = backing;
      if (!project.mix) {
        const effect = add(shot.sound, shot.start, 0.38);
        if (project.selectionSound)
          tracks.push(selection(project.selectionSound, shot.index, shot.start + 0.12));
        const speech = add(shot.voice, shot.start + 0.45, 0.96, true);
        signal = speech || effect || backing;
        if (project.motionVolume) motion(tracks, shot, project.motionVolume);
      }
      shot.captionClip = shot.note ? signal : undefined;
    }
    return tracks;
  }

  // Group adjacent lines to avoid pumping in brief pauses. Derive the envelope from
  // decoded speech so the same mix works with a different voice or a seek into a line.
  function background(context, clips, buffers, position, now) {
    const lines = [];
    clips.forEach((clip, i) => {
      if (!clip.voice) return;
      const end = clip.start + buffers[i].duration;
      const previous = lines.at(-1);
      if (previous && clip.start - previous.end < 0.7) previous.end = Math.max(previous.end, end);
      else lines.push({ start: clip.start, end });
    });
    if (!lines.length) return context.destination;
    const input = context.createGain();
    let output = input;
    const params = [[input.gain, 1, 0.71]];
    for (const [frequency, q, depth] of [
      [145, 0.95, -5.5],
      [2550, 0.79, -4.5]
    ]) {
      const eq = context.createBiquadFilter();
      eq.type = 'peaking';
      eq.frequency.value = frequency;
      eq.Q.value = q;
      params.push([eq.gain, 0, depth]);
      output.connect(eq);
      output = eq;
    }
    output.connect(context.destination);
    for (const [param, open, ducked] of params) {
      const curve = lines.flatMap(({ start, end }) => [
        [start - 0.17, open],
        [start, ducked],
        [end, ducked],
        [end + 0.51, open]
      ]);
      automate(param, curve, position, now);
    }
    return input;
  }

  const saturation = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh(2.6 * (i / 2048 - 1)) / 2.6);

  function scoreBus(context, bed) {
    // Keep the low pulse centred. Widen only the reflections and upper strings.
    const input = new BiquadFilterNode(context, { type: 'highpass', frequency: 25, Q: -3 });
    const mid = new GainNode(context, { channelCount: 1, channelCountMode: 'explicit' });
    const side = new BiquadFilterNode(context, { type: 'highpass', frequency: 115, Q: -3 });
    input.connect(mid);
    input.connect(side);
    mid.connect(new GainNode(context, { gain: -1 })).connect(side);
    const tone = new BiquadFilterNode(context, { type: 'peaking', frequency: 245, Q: 0.8, gain: -1.6 });
    mid.connect(tone);
    side.connect(new GainNode(context, { gain: 1.24 })).connect(tone);
    // Round coincident stem peaks before the speech-controlled EQ. Leave the voice and foley dry.
    tone
      .connect(new WaveShaperNode(context, { curve: saturation, oversample: '2x' }))
      .connect(new GainNode(context, { gain: 1.1 }))
      .connect(bed);
    return input;
  }

  const cache = new Map();
  function decode(context, id) {
    if (!cache.has(id)) {
      const bytes = Uint8Array.from(atob(DispatchData.sounds[id].split(',')[1]), (c) => c.charCodeAt(0));
      cache.set(id, context.decodeAudioData(bytes.buffer));
    }
    return cache.get(id);
  }

  // Measure the scheduled recording once. A live analyser would lose sync on seeks and offline renders.
  const signals = new WeakMap();
  async function prepareCaptions(scenes) {
    const clips = new Set(scenes.map((s) => s.captionClip).filter(Boolean));
    if (!clips.size) return;
    const context = new OfflineAudioContext(1, 1, 44100);
    await Promise.all(
      Array.from(clips, async (clip) => {
        let buffer;
        try {
          buffer = await decode(context, clip.id);
        } catch (error) {
          // A damaged recording must not block muted viewing. Playback and export still report it.
          if (
            !(error instanceof DOMException) ||
            !['EncodingError', 'InvalidCharacterError', 'NotSupportedError'].includes(error.name)
          )
            throw error;
          console.warn('Caption audio unavailable', { id: clip.id, reason: error.name });
          return;
        }
        if (!signals.has(buffer)) signals.set(buffer, Caption.analyze(buffer));
        const signal = signals.get(buffer);
        clip.signal = clip.loop ? (t) => signal((t * clip.rate) % clip.loop) : signal;
      })
    );
  }

  function automate(param, curve, position, now) {
    // Interpolate at the playhead, even when exporting a block halfway through a fade.
    if (position < curve[0][0]) param.setValueAtTime(curve[0][1], now + curve[0][0] - position);
    for (let i = 1; i < curve.length; i++) {
      const [time, value] = curve[i];
      if (time <= position) continue;
      const [from, previous] = curve[i - 1];
      if (from <= position)
        param.setValueAtTime(previous + ((value - previous) * (position - from)) / (time - from), now);
      param.linearRampToValueAtTime(value, now + time - position);
    }
  }

  function schedule(context, clips, buffers, position, active, wind) {
    for (const [i, clip] of clips.entries()) {
      if (clip.loop && buffers[i].duration < clip.loop - 1 / buffers[i].sampleRate)
        throw Error('Score recording shorter than its loop: ' + clip.id);
    }
    const now = context.currentTime;
    const bed = background(context, clips, buffers, position, now);
    const score = clips.some((clip) => clip.loop) ? scoreBus(context, bed) : null;
    function keep(source) {
      if (!active) return;
      source.onended = () => active.delete(source);
      active.add(source);
    }
    const air = wind && CameraWind.schedule(context, wind, position, now, bed);
    if (air) keep(air.source);
    clips.forEach(({ voice, start, gain, rate = 1, pan = 0, end = Infinity, loop, curve }, i) => {
      const skip = (Math.max(0, position - start) * rate) % (loop ?? Infinity);
      if (skip >= buffers[i].duration || position >= end) return;
      const when = now + Math.max(0, start - position);
      const source = context.createBufferSource(),
        level = context.createGain();
      source.buffer = buffers[i];
      source.playbackRate.value = rate;
      if (loop) {
        source.loop = true;
        source.loopEnd = loop;
        automate(level.gain, curve, position, now);
      } else level.gain.value = gain;
      source.connect(level);
      const destination = voice ? context.destination : loop ? score : bed;
      if (pan) {
        const stereo = context.createStereoPanner();
        stereo.pan.value = pan;
        level.connect(stereo).connect(destination);
      } else level.connect(destination);
      keep(source);
      source.start(when, skip);
      if (Number.isFinite(end)) {
        const until = now + (end - position);
        if (!loop) {
          level.gain.setValueAtTime(gain, Math.max(when, until - 0.025));
          level.gain.linearRampToValueAtTime(0, until);
        }
        source.stop(until);
      }
    });
    return air;
  }

  function player(message) {
    let context,
      air,
      version = 0;
    const active = new Set();
    function stop() {
      version++;
      air = undefined;
      for (const node of active) node.stop();
      active.clear();
    }
    async function prepare(clips, offset, wind) {
      stop();
      const request = version;
      const start = performance.now();
      try {
        context ??= new AudioContext();
        await context.resume();
        if (request !== version) return;
        const buffers = await Promise.all(clips.map((c) => decode(context, c.id)));
        if (request !== version || offset === undefined) return;
        air = schedule(context, clips, buffers, offset + (performance.now() - start) / 1000, active, wind);
      } catch (error) {
        if (request === version) {
          stop();
          message.textContent = 'Audio unavailable. ' + error.message;
        }
      }
    }
    return { play: prepare, turn: (rate) => air?.turn(rate), preload: (clips) => prepare(clips), stop };
  }

  // Render bounded stereo PCM blocks through the same graph as live playback.
  async function pcm(clips, first, length, sampleRate, wind) {
    // Warm up the filters and include the attack of lines just beyond a block boundary.
    const lead = Math.min(first, Math.ceil(0.08 * sampleRate));
    const context = new OfflineAudioContext(2, length + lead, sampleRate);
    const block = clips.filter((c) => c.voice || c.start < (first + length) / sampleRate);
    const buffers = await Promise.all(block.map((c) => decode(context, c.id)));
    schedule(context, block, buffers, (first - lead) / sampleRate, undefined, wind);
    const rendered = await context.startRendering();
    const samples = new Int16Array(length * 2);
    for (let channel = 0; channel < 2; channel++) {
      const values = rendered.getChannelData(channel);
      for (let i = 0; i < length; i++)
        samples[i * 2 + channel] = Math.round(32767 * Math.max(-1, Math.min(1, values[i + lead])));
    }
    const bytes = new Uint8Array(samples.buffer);
    let raw = '';
    for (let i = 0; i < bytes.length; i += 16384) raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return btoa(raw);
  }

  return { clips, player, pcm, selection, prepareCaptions };
})();
