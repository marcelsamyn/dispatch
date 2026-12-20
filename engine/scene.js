// The renderer is independent of the player. All positions are [longitude, latitude].
(function() {
  "use strict";
  const c = Math.cos,
    s = Math.sin;

  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  function renderer(canvas) {
    const T = window.THREE;

    const gl = new T.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: false
    });
    gl.autoClear = false;
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(43, canvas.width / canvas.height, .01, 200);
    scene.background = new T.Color();
    scene.fog = new T.FogExp2(0x051419, .045);
    const hudCanvas = document.createElement('canvas');
    hudCanvas.width = canvas.width;
    hudCanvas.height = canvas.height;
    const ctx = hudCanvas.getContext('2d');

    function texture(source) {
      const t = new T.CanvasTexture(source);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }
    const hudMap = texture(hudCanvas);
    hudMap.generateMipmaps = false;
    hudMap.minFilter = T.LinearFilter;
    let pass = composite(gl, hudMap);
    const loader = new T.TextureLoader(),
      textures = new Map();

    function load(key, data) {
      if (textures.has(key)) return textures.get(key);
      const promise = loader.loadAsync(data).then(t => {
        t.colorSpace = T.SRGBColorSpace;
        t.anisotropy = 4;
        return t
      });
      textures.set(key, promise);
      return promise;
    }
    const images = {};
    const loaded = Promise.resolve();
    // Decode just the current project's images, even in a large studio library.
    async function preparePicture(name) {
      if (!images[name]) images[name] = await load(name, DispatchData.images[name]);
    }

    const pictureMaps = new WeakMap();
    async function prepareMap(city) {
      pictureMaps.set(city, await load(city.image, city.image));
    }
    async function prepare(seq) {
      await loaded;
      const assets = seq.scenes.map(async a => {
        await AssetStage.preload(a);
        if ((a.leg && !a.city) || (a.type === 'intro' && a.point))
          images.__globe__ = await load('__globe__', DispatchData.atlas);
        if (a.type === 'globe') {
          [images.__globe__, images.__relief__] = await Promise.all([
            load('__globe__', DispatchData.atlas), load('__relief__', DispatchData.relief)
          ]);
        }
        if (a.photo) await preparePicture(a.photo);
        if (a.photos) await Promise.all(a.photos.map(preparePicture));
        if (a.pictures) await Promise.all(a.pictures.map((url, i) => load(url, url).then(t =>
          images[url] = t)));
        if (a.city) await prepareMap(a.city);
      });
      await Promise.all([...assets, Soundtrack.prepareCaptions(seq.scenes)]);
      seq.wind = CameraWind.track(seq, visit);
    }
    const stages = new Map();
    let portrait = canvas.width < canvas.height;

    function clearStages() {
      for (const stage of stages.values()) dispose(stage);
      stages.clear();
    }

    function resize(width, height, seq) {
      clearStages();
      pass.dispose();
      hudMap.dispose();
      gl.setSize(width, height, false);
      hudCanvas.width = width;
      hudCanvas.height = height;
      portrait = width < height;
      camera.aspect = width / height;
      pass = composite(gl, hudMap);
      if (seq) seq.wind = CameraWind.track(seq, visit);
    }

    const hemi = new T.HemisphereLight(0xbde9ff, 0x243945, 1.7);
    const key = new T.DirectionalLight(0xb3faff, 2.4);
    key.position.set(-5, 9, 4);
    const fill = new T.DirectionalLight(0x74cfff, 1.5);
    fill.position.set(6, 3, -4);
    scene.add(camera, hemi, key, fill);

    function look(x, y, z, at = 0) {
      camera.position.set(x, y, z);
      camera.lookAt(0, at, 0);
      camera.updateMatrixWorld();
    }

    function orbitCam(angle, distance, h, at = 0) {
      look(s(angle) * distance, h, c(angle) * distance, at)
    }

    function dispose({root}) {
      root.traverse(o => {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material?.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (o.userData.own) o.material.map.dispose()
      });
      scene.remove(root);
    }

    function build(shot) {
      const root = new T.Group();
      const colors = shot.theme || DispatchData.styles.ember || Object.values(DispatchData.styles)[0];
      const {ice, ink, accent:orange, paper:white} = colors;
      let animate, marker, profile, places = [];
      scene.add(root);

      function mesh(geo, mat, parent = root) {
        const obj = new T.Mesh(geo, mat);
        parent.add(obj);
        return obj;
      }

      function grid(y) {
        const floor = new T.GridHelper(34, 84, 0x4294a4, 0x215061);
        floor.position.y = y;
        floor.material.transparent = true;
        floor.material.opacity = .55;
        root.add(floor);
      }

      function modelPart(name) {
        const o = AssetStage.spawn(name);
        root.add(o);
        return o;
      }

      function model(a) {
        animate = AssetStage.showcase(a, root, grid, orbitCam)
      }

      function station() {
        const factor = .031;
        const unit = modelPart('station');
        unit.scale.setScalar(factor);
        unit.position.z = 16 * factor;
        const train = modelPart('train');
        train.scale.setScalar(factor);
        train.position.set(1.7, .02, -.66);
        grid(-.08);
        marker = new T.Vector3(.56, .82, 1.23);
        animate = ({u}, orbit) => orbitCam(orbit + 1.32 - 2.15 * ease(u), 7.2, 6.8 - 3.6 * u, .35);
      }

      function globe(a) {
        const stage = Globe.stage(a, images.__globe__, images.__relief__, root, camera, ice, orange);
        marker = stage.marker;
        places = stage.places;
        animate = stage.animate;
      }

      function intro(a) {
        const stage = Intro.stage(a, root, camera, portrait, colors, images.__globe__, canvas.height);
        animate = stage.animate;
        marker = stage.marker;
      }

      function stack(a) {
        const photos = a.pictures?.length ? a.pictures : a.photos;
        const backdrop = mesh(new T.PlaneGeometry(27,20),new T.MeshBasicMaterial({
          map:images[photos[0]], color:0x516068, transparent:true, depthWrite:false
        }));
        backdrop.position.z = -3;
        // Tilt the stack as one rigid surface. Only in-plane rotation is safe for overlapping prints.
        const stack = new T.Group();
        stack.rotation.set(-.12, .07, 0);
        root.add(stack);
        const cards = photos.map((name, i) => {
          const paper = document.createElement('canvas');
          paper.width = 960;
          paper.height = 716;
          const g = paper.getContext('2d'),
            img = images[name].image;
          g.fillStyle = '#ded1b1';
          g.fillRect(0, 0, 960, 716);
          const f = Math.max(920 / img.width, 616 / img.height);
          g.drawImage(img, (img.width - 920 / f) / 2, (img.height - 616 / f) / 2, 920 / f, 616 / f, 20,
            20, 920, 616);
          g.font = '30px DM,monospace';
          g.fillStyle = '#131b22';
          g.fillText('FIG. 0' + (i + 1) + '     /     ' + (a.pictures?.length ? a.title : name)
            .toUpperCase().slice(0, 34), 25, 688);
          for (let j = 0; j < 800; j++) {
            g.fillStyle = '#58473355';
            g.fillRect((j * 111.9) % 960, (j % 2 ? 705 : 0) + 10 * s(j), 2, 3)
          }
          const card = mesh(new T.PlaneGeometry(4.7, 3.5), new T.MeshBasicMaterial({
            map: texture(paper)
          }), stack);
          card.userData.own = true;
          const shadow = mesh(new T.PlaneGeometry(4.78,3.58), new T.MeshBasicMaterial({
            color: 0x010607, transparent: true, opacity: .53, depthWrite: false
          }),card);
          shadow.position.set(.03,-.05,-.018);
          return card;
        });
        animate = ({
          u, t: seconds
        }, orbit, bridge) => {
          backdrop.material.opacity = bridge?.kind==='paper' && !bridge.to ? ease((bridge.phase-.25)/.75) : 1;
          backdrop.rotation.z = .12-.16*u;
          cards.forEach((v, i) => {
            const {enter, land} = Dispatch.cardTiming(a, i);
            const t = 1 - ease((seconds - enter) / (land - enter));
            const shadow = v.children[0];
            shadow.position.set(.03 + t * .34, -.05 - t * .7, -.018);
            shadow.material.opacity = .58 * (1 - t);
            v.visible = t < 1;
            v.position.set((i - (cards.length - 1) / 2) * .34 + 11 * t * (i % 2 ? 1 : -1), .36 - i * .18 +
              t * 2, i * .14 + .72 * t);
            v.rotation.z = .13 * (i % 2 ? -1 : 1) + .26 * t;
            v.material.color.setScalar(.66 + .34 * clamp(1.2 - (cards.length - i - 1) * .52));
          });
          orbitCam(.26 - .43 * u + Math.tanh(orbit * .22)*.69, (portrait ? 10.1 : 8.6) - 1.55 * Dispatch.zoom(a,u), .17);
        };
      }

      function relief(a) {
        const stage = Terrain.stage(a, pictureMaps.get(a.city), root, camera, portrait, {ice, orange, ink});
        places = stage.places;
        marker = stage.marker;
        profile = stage.profile;
        animate = stage.animate;
      }

      function signal() {
        const bars = new T.InstancedMesh(new T.BoxGeometry(.046, 1, .11), new T.MeshStandardMaterial({
          color: 0x63cfd3
        }), 110);
        root.add(bars);
        const m = new T.Matrix4();
        grid(-1.6);
        animate = ({
          t
        }, orbit) => {
          for (let i = 0; i < 110; i++) {
            const h = .12 + Math.abs(s(i * .073 - t * 2) * c(i * .12 + t) * s(.32 * i - t * .5)) * 3;
            m.makeScale(1, h, 1);
            m.setPosition((i - 55) * .067, 0, 0);
            bars.setMatrixAt(i, m);
          }
          bars.instanceMatrix.needsUpdate = true;
          orbitCam(orbit + .22 * s(t * .33), 8, 2);
        };
      }

      function title(a) {
        const cover = images[a.pictures?.[0] || a.photo];
        if (cover) {
          const ratio = cover.image.width / cover.image.height;
          const h = Math.max(12, (portrait ? 7 : 13) / ratio);
          mesh(new T.PlaneGeometry(h * ratio, h), new T.MeshBasicMaterial({
            map: cover,
            color: 0x98989b
          }));
        }
        animate = ({
          u
        }, orbit) => orbitCam(orbit * .13, 8 - 1.2 * Dispatch.zoom(a,u), .7);
      }

      if (shot.vehicle) animate = Transport.stage(shot, root, camera, portrait, texture, colors);
      else if (shot.city) relief(shot);
      else ({
        model, globe, station, dossier: stack,
        signal, intro, title, trail: relief
      })[shot.type](shot);
      const chart = shot.leg && Journey.chart(shot, portrait, city =>
        (city ? pictureMaps.get(city) : images.__globe__).image);
      return {root, animate, chart, marker, profile, places, colors:{ice,orange,ink,white}, pin:new T.Vector3()};
    }

    function capture(frame, orbit, layer, bridge, measure) {
      const a = frame.scene;
      if (!stages.has(a)) stages.set(a,build(a));
      const stage=stages.get(a);
      for (const other of stages.values()) other.root.visible=other===stage;
      const {marker,places,colors}=stage;
      scene.background.set(colors.ink);
      scene.fog.color.set(colors.ink);
      key.color.set(colors.ice);
      const cameraPose=stage.animate(frame,orbit,bridge);
      camera.fov = a.vehicle ? (portrait ? 60 : 43) : a.city || a.type === 'trail' ? (portrait ? 49 : 39) : portrait ? 63 : 43;
      camera.zoom=1;
      let offset=(portrait || a.type==='title' || a.city || a.type==='trail') ? 0 : -.109;
      let vertical = 0;
      if (a.type === 'intro') {
        offset = cameraPose.x;
        vertical = cameraPose.y;
      }
      // Reserve the right half (lower third in portrait) for a north-up route.
      if (a.leg) {
        offset = portrait ? 0 : .272;
        vertical = portrait ? (a.details ? .084 : .14) : (a.details ? -.115 : -.035);
      }
      if (bridge) {
        const {kind,phase}=bridge;
        if(!layer){
          // Move into the subject in 3D while the next camera takes over.
          const push=ease(phase/.85);
          if(kind==='survey'){
            camera.zoom=1+1.6*push;
            camera.rotateZ(.13*push);
            offset*=1-push;
          }
          if(kind==='dive')offset*=1-push;
          if(kind==='rail'){
            camera.zoom=1+1.55*push;
            camera.rotateZ(-.07*push);
          }
        } else if (kind==='rail') {
          const approach=1-ease(phase);
          camera.zoom=1+(a.leg ? .12 : .64)*approach;
          camera.rotateZ(.09*approach);
        }
      }
      if(measure) {
        measure(camera,a,layer);
        return {cameraPose};
      }
      camera.setViewOffset(canvas.width, canvas.height, canvas.width*offset, canvas.height*vertical, canvas.width, canvas.height);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const sphere = a.type === 'globe' || (a.type === 'intro' && a.point);
      const target = marker && !(sphere && marker.dot(camera.position) < marker.lengthSq()) ?
        stage.pin.copy(marker).project(camera) : null;
      for (const p of places) p.screen.copy(p.position).project(camera);
      pass.capture(scene,camera,layer,bridge?.kind==='paper' && layer===1);
      // Flat journey charts stay north-up even as the vehicle camera turns.
      let bearing;
      if (stage.chart) bearing = 0;
      else if (a.city || a.type === 'trail' || a.type === 'globe') {
        // Project terrain north or the globe's polar axis into the camera plane.
        const north = a.type === 'globe' ? new T.Vector3(0,1,0) : new T.Vector3(0,0,-1);
        north.transformDirection(camera.matrixWorldInverse);
        bearing = Math.atan2(north.x, north.y);
      }
      return {stage,target,cameraPose,bearing};
    }

    function visit(state, orbit, measure) {
      const {join}=state;
      const from=join?.incoming ? join.other : state;
      const to=join && (join.incoming ? state : join.other);
      for (const [shot,stage] of stages) {
        if(shot!==from.scene && shot!==to?.scene){
          dispose(stage);
          stages.delete(shot);
        }
      }
      const outgoing=capture(from,orbit,0,join && {kind:join.kind,phase:join.phase,to:to.scene},measure);
      const incoming=to && capture(to,orbit,1,{kind:join.kind,phase:join.phase,from:outgoing.cameraPose},measure);
      return join?.incoming ? incoming : outgoing;
    }
    function draw(state, orbit=0, hud=true) {
      const {stage,target,bearing}=visit(state,orbit);
      pass.align(state,target,stage.places);
      const shot = state.scene;
      const photo = shot.type === 'city' && images[shot.pictures?.[0] || shot.photo]?.image;
      const orb = drawHud(ctx,state,portrait,hud,target,stage.profile,stage.places,stage.colors,photo,stage.chart,bearing);
      pass.render(state, orb);
    }
    return {
      draw,
      resize,
      loaded,
      prepare,
      dispose: () => {
        clearStages();
        for (const texture of textures.values()) texture.then(t => t.dispose());
        hudMap.dispose();
        pass.dispose();
        gl.dispose()
      }
    };
  }
  Dispatch.renderer = renderer;
})();
