// Estimate apparent travel in camera space. World units differ between the globe, maps and props.
window.CameraWind = (() => {
  const T = THREE;
  const clamp = T.MathUtils.clamp;
  function track(seq, visit) {
    const { duration, motionVolume } = seq;
    if (!motionVolume) return;
    const count = Math.max(2, Math.min(60000, Math.ceil(duration * 30)));
    const dt = duration / count;
    const pressure = new Float32Array(count + 1),
      gust = new Float32Array(count + 1);
    const color = new Float32Array(count + 1),
      pan = new Float32Array(count + 1);
    const last = new WeakMap(),
      delta = new T.Vector3(),
      local = new T.Quaternion();
    let air = 0,
      turn = 0,
      previousSpeed = 0,
      flutter = 0;
    for (let i = 0; i <= count; i++) {
      const t = i * dt,
        state = Dispatch.sample(seq, t);
      let speed = 0,
        side = 0;
      visit(state, 0, (camera, shot, layer) => {
        const weight = state.join ? T.MathUtils.smoothstep(state.join.phase, 0.18, 0.84) : 0;
        const share = layer ? weight : 1 - weight;
        let prior = last.get(shot);
        if (!prior) {
          prior = { position: new T.Vector3(), rotation: new T.Quaternion() };
          last.set(shot, prior);
        } else {
          // Normalize travel by viewing distance. Include optical pushes and roll.
          local.copy(prior.rotation).invert();
          delta.subVectors(camera.position, prior.position).applyQuaternion(local);
          delta.divideScalar(Math.max(1, camera.position.length()) * dt);
          const spin = prior.rotation.angleTo(camera.quaternion) / dt;
          const yaw = (2 * local.multiply(camera.quaternion).y * Math.sign(local.w)) / dt;
          const zoom = Math.abs(Math.log(camera.zoom / prior.zoom)) / dt;
          speed += share * Math.hypot(delta.length(), 0.55 * spin, 0.65 * zoom);
          side += share * (delta.x + 0.24 * yaw);
        }
        prior.position.copy(camera.position);
        prior.rotation.copy(camera.quaternion);
        prior.zoom = camera.zoom;
      });
      const acceleration = Math.abs(speed - previousSpeed) / dt;
      previousSpeed = speed;
      const load = 1 - Math.exp(-speed * 2.7);
      air += (load - air) * (1 - Math.exp(-dt / (load > air ? 0.073 : 0.31)));
      turn += (Math.tanh(side * 3) - turn) * (1 - Math.exp(-dt / 0.16));
      flutter += (Math.tanh(0.27 * acceleration) - flutter) * (1 - Math.exp(-dt / 0.12));
      const fade = clamp(Math.min(t / 0.18, (duration - t) / 0.55), 0, 1) * motionVolume;
      // Slow buffeting and finer turbulent air have different attack and decay rates.
      const eddies =
        1 + 0.12 * Math.sin(10.73 * t + 0.8 * Math.sin(4 * t)) + 0.09 * Math.sin(17.39 * t + turn);
      pressure[i] = fade * (0.085 * Math.sqrt(air) + 0.094 * air * air) * eddies;
      gust[i] = fade * (0.033 * air + 0.024 * flutter) * (2 - eddies);
      color[i] = 105 + 141 * air + 85 * flutter;
      pan[i] = turn * 0.49;
    }
    return { duration, pressure, gust, color, pan, motionVolume };
  }

  // The channels share low pressure. Independent turbulence gives the upper layer width.
  let noise;
  function excitation(ctx) {
    if (noise) return noise;
    noise = ctx.createBuffer(2, 8000 * 47, 8000);
    const left = noise.getChannelData(0),
      right = noise.getChannelData(1);
    let seed = 18293;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    }
    for (let i = 0; i < left.length; i++) {
      const common = 0.65 * random();
      left[i] = common + 0.35 * random();
      right[i] = common + 0.35 * random();
    }
    return noise;
  }

  function schedule(ctx, track, position, now, destination) {
    const { duration, pressure, gust, color, pan, motionVolume } = track;
    if (position >= duration) return;
    const source = ctx.createBufferSource(),
      stereo = ctx.createStereoPanner();
    source.buffer = excitation(ctx);
    source.loop = true;
    const dt = duration / (pressure.length - 1);
    function automate(param, values) {
      const offset = position / dt;
      const first = Math.min(values.length - 1, Math.floor(offset) + 1);
      const start = now + first * dt - position;
      const until = Number.isFinite(ctx.length) ? position + ctx.length / ctx.sampleRate : duration;
      const last = Math.min(values.length - 1, Math.ceil(until / dt));
      param.setValueAtTime(T.MathUtils.lerp(values[first - 1], values[first], offset - first + 1), now);
      param.linearRampToValueAtTime(values[first], start);
      if (last > first)
        param.setValueCurveAtTime(values.subarray(first, last + 1), start, (last - first) * dt);
    }
    function band(input, type, hz, q) {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      input.connect(filter);
      return filter;
    }
    // Roll off subsonics and keep most pressure below the voice.
    const low = band(band(source, 'highpass', 34, -3), 'lowpass', 93, -3);
    const rush = band(band(source, 'lowpass', 490, -3), 'bandpass', 170, 0.69);
    automate(rush.frequency, color);
    for (const [filter, curve] of [
      [low, pressure],
      [rush, gust]
    ]) {
      const level = ctx.createGain();
      automate(level.gain, curve);
      filter.connect(level).connect(stereo);
    }
    automate(stereo.pan, pan);
    stereo.connect(destination);
    const manual = ctx.createGain(),
      direction = ctx.createStereoPanner();
    manual.gain.value = 0;
    low.connect(manual).connect(direction).connect(destination);
    source.start(now, position % source.buffer.duration);
    source.stop(now + duration - position);
    return {
      source,
      turn(rate) {
        const time = ctx.currentTime;
        const strength = Math.tanh(rate * 0.64);
        direction.pan.setTargetAtTime(strength * 0.52, time, 0.08);
        manual.gain.cancelScheduledValues(time);
        manual.gain.setTargetAtTime(0.125 * motionVolume * Math.abs(strength), time, 0.043);
        manual.gain.setTargetAtTime(0, time + 0.065, 0.18);
      }
    };
  }
  return { track, schedule };
})();
