// One cache per page. Clone a rig for each scene so animation state never leaks.
window.AssetStage = (() => {
  const T = THREE;
  const cache = new Map();

  function prepare(id) {
    if (!cache.has(id)) {
      if (!DispatchData.models[id]) throw Error('Missing model ' + id);
      const raw = Uint8Array.from(atob(DispatchData.models[id].split(',')[1]), x => x.charCodeAt(0));
      cache.set(id, new GLTFLoader().parseAsync(raw.buffer, ''));
    }
    return cache.get(id);
  }
  const ready = new Map();

  function preload(a) {
    const ids = a.type === 'station' ? [a.city ? 'station-core' : 'station', 'train']
      : a.vehicle || a.type === 'model' ? [a.model] : [];
    if (a.vehicle) {
      // Packages saved before these assets shipped contain only the lead car.
      const surface = a.type === 'bus' ? 'street' : 'track';
      if (a.type !== 'flight' && DispatchData.models[surface]) ids.push(surface);
      if (a.type === 'train' && DispatchData.models[a.model + '-coach']) ids.push(a.model + '-coach');
    }
    return Promise.all(ids.map(async id => {
      ready.set(id, await prepare(id))
    }));
  }

  function spawn(id) {
    const object = cloneRig(ready.get(id).scene);
    object.traverse(o => {
      if (!o.isMesh) return;
      o.geometry = o.geometry.clone();
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const copy = m => m.vertexColors && m.isMeshBasicMaterial ? new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        roughness: .55,
        metalness: .18
      }) : m.clone();
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    });
    return object;
  }

  function animation(id, obj) {
    const clip = ready.get(id).animations[0];
    if (!clip) return;
    const mixer = new T.AnimationMixer(obj);
    mixer.clipAction(clip).play();
    return seconds => mixer.setTime(seconds);
  }

  function showcase(a, root, grid, orbitCam) {
    const obj = spawn(a.model),
      mount = new T.Group();
    mount.add(obj);
    root.add(mount);
    const box = new T.Box3().setFromObject(obj),
      center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3());
    const s = 5.8 / Math.max(.001, size.length());
    obj.position.sub(center);
    mount.scale.setScalar(s);
    mount.rotation.y = (a.yaw || 0) * Math.PI / 180;
    const h = -size.y * s / 2 - .07;
    grid(h);
    for (const r of [2.98, 3.04, 3.5]) {
      const ring = new T.Mesh(new T.RingGeometry(r, r + .013, 128), new T.MeshBasicMaterial({
        color: 0x68ddea,
        transparent: true,
        opacity: .43,
        side: T.DoubleSide
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = h + .01;
      root.add(ring)
    }
    const play = animation(a.model, obj);
    return ({
      u,
      t
    }, drag) => {
      play?.(t - a.start);
      if (a.camera === 'profile') orbitCam(drag + .18 - .36 * u, 8, 1.3);
      else if (a.camera === 'push') orbitCam(drag + .57, 10 - 4 * u, 3 - u);
      else orbitCam(drag + .78 - 1.6 * u, 8.4 - .8 * u, 3.6 - 1.6 * u);
    }
  }
  return {
    preload,
    spawn,
    animation,
    showcase
  }
})();
