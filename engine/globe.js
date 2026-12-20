// The atlas, graticule and Earth-fixed positions share Greenwich on +X and east on -Z.
window.Globe = (() => {
  const T = THREE,
    radius = 2.4,
    radians = Math.PI / 180;
  function direction(lon, lat, r = radius) {
    return new T.Vector3(
      Math.cos(lat) * Math.cos(lon),
      Math.sin(lat),
      -Math.cos(lat) * Math.sin(lon)
    ).multiplyScalar(r);
  }

  function earthFixed(vector, date) {
    const { x, y, z } = Orbit.eciToEcf(vector, Orbit.gstime(date));
    return new T.Vector3(x, z, -y);
  }

  function position(record, date) {
    const state = Orbit.propagate(record, date);
    return state && earthFixed(state.position, date).multiplyScalar(radius / 6371);
  }

  function tracks(root, date, ice, orange) {
    const satellites = [];
    for (const { name, line1, line2 } of DispatchData.orbits.tles) {
      const record = Orbit.twoline2satrec(line1, line2);
      if (Math.abs(Orbit.jday(date) - record.jdsatepoch) > 3) continue;
      const path = [];
      for (let i = -96; i <= 96; i++) {
        const point = position(record, new Date(date.getTime() + i * 20000));
        if (!point) break;
        path.push(point);
      }
      if (path.length !== 193) continue;
      const highlight = name.startsWith('ISS');
      const track = new T.Line(
        new T.BufferGeometry().setFromPoints(path),
        new T.LineDashedMaterial({
          color: highlight ? orange : ice,
          dashSize: highlight ? 0.23 : 0.058,
          gapSize: 0.025,
          transparent: true,
          opacity: highlight ? 0.83 : 0.44
        })
      );
      track.computeLineDistances();
      root.add(track);
      const dot = new T.Mesh(
        new T.OctahedronGeometry(0.025),
        new T.MeshBasicMaterial({ color: highlight ? orange : ice })
      );
      root.add(dot);
      satellites.push({
        label: name.split(' (')[0],
        record,
        position: dot.position,
        screen: new T.Vector3()
      });
    }
    return satellites;
  }

  function stage(shot, atlas, relief, root, camera, ice, orange) {
    const date = new Date(shot.localTime || DispatchData.orbits.fetchedAt);
    const sun = earthFixed(Orbit.sunPos(Orbit.jday(date)).rsun, date).normalize();
    const material = new T.ShaderMaterial({
      uniforms: {
        land: { value: atlas },
        relief: { value: relief },
        sun: { value: sun },
        clock: { value: 0 }
      },
      vertexShader: `
        varying vec2 chart;
        varying vec3 normalView, axis;
        void main(){
          chart=uv; axis=normal; normalView=normalMatrix*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 chart;
        varying vec3 normalView, axis;
        uniform sampler2D land, relief;
        uniform vec3 sun;
        uniform float clock;
        float rule(float x){
          float w=max(.00001,fwidth(x));
          return (1.-smoothstep(.0,1.08*w,abs(fract(x+.5)-.5)))*(1.-smoothstep(.33,1.,w));
        }
        void main(){
          vec2 deg=(chart-.5)*vec2(360.,180.);
          float major=max(rule(deg.x/10.),rule(deg.y/10.));
          float fine=max(rule(deg.x/2.),rule(deg.y/2.));
          float zero=1.-smoothstep(.0,1.65,min(abs(deg.x)/fwidth(deg.x),abs(deg.y)/fwidth(deg.y)));
          float lamp=dot(normalize(axis),sun);
          float day=smoothstep(-.17,.23,lamp),light=max(0.,lamp);
          float face=clamp(normalize(normalView).z,0.,1.);
          float rim=pow(1.-face,3.8);
          float mask=texture2D(land,chart).r;
          float mountain=clamp((texture2D(relief,chart).r-.617)*2.6,-.84,.92);
          float coast=clamp(fwidth(mask)*5.,0.,1.);
          vec3 ocean=vec3(.006,.026,.046)+vec3(.018,.135,.18)*light;
          vec3 soil=mix(vec3(.025,.082,.11),vec3(.055,.185,.21),day)+light*light*vec3(.32,.54,.55);
          vec3 col=mix(ocean,soil*(1.+mountain),smoothstep(.0,.159,mask))*(.4+.68*face);
          col+=vec3(.19,.35,.43)*pow(max(dot(normalize(normalView),normalize(vec3(-.6,.68,.42))),.0),9.);
          col+=vec3(.39,.8,.93)*(coast*.42+max(.0,mask-.158)*2.+rim*.96);
          col+=vec3(.3,.7,.84)*(major*.36+fine*.115+zero*.38);
          col+=vec3(.85,.42,.18)*exp(-abs(lamp)*16.)*.26;
          col+=vec3(.15,.55,.72)*exp(-abs(chart.y-fract(clock*.09+.43))*165.);
          gl_FragColor=vec4(pow(col,vec3(1.75)),1.);
        }`
    });
    const sphere = new T.SphereGeometry(radius, 192, 128);
    root.add(new T.Mesh(sphere, material));
    const haze = new T.Mesh(
      sphere,
      new T.ShaderMaterial({
        transparent: true,
        side: T.BackSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `varying vec3 n,p;void main(){
        n=normalMatrix*normal; p=(modelViewMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec3 n,p;void main(){
        float chord=dot(normalize(n),normalize(p));
        gl_FragColor=vec4(.13,.57,.87,.55*pow(clamp(chord/.296,0.,1.),5.));}`
      })
    );
    haze.scale.setScalar(1.047);
    root.add(haze);
    const stars = [];
    for (let i = 0; i < 12000; i++) {
      const point = direction(i * 2.39996, Math.asin((i + 0.5) / 6000 - 1), 65);
      stars.push(point);
    }
    root.add(
      new T.Points(
        new T.BufferGeometry().setFromPoints(stars),
        new T.PointsMaterial({
          color: ice,
          size: 0.082,
          fog: false,
          transparent: true,
          opacity: 0.48
        })
      )
    );
    const places = tracks(root, date, ice, orange);
    const [lon, lat] = shot.point.map((v) => v * radians);
    const marker = direction(lon, lat);
    const ray = new T.Line3(),
      nearest = new T.Vector3(),
      center = new T.Vector3();
    function animate({ u, t }, orbit, bridge) {
      const zoom = Dispatch.zoom(shot, u);
      camera.position.copy(direction(lon + orbit - 0.91 * (1 - zoom), lat * 0.82, 10.25 - 4.7 * zoom));
      if (bridge?.kind === 'dive') {
        const [x, y] = (bridge.to.point || bridge.to.city.center || shot.point).map((v) => v * radians);
        const k = T.MathUtils.smoothstep(bridge.phase, 0, 0.81);
        const turn = Math.atan2(Math.sin(x - lon), Math.cos(x - lon));
        camera.position.copy(
          direction(
            lon + turn * k + orbit - 0.91 * (1 - zoom),
            T.MathUtils.lerp(lat * 0.82, y, k),
            10.25 - 4.7 * zoom - 2.85 * k
          )
        );
      }
      camera.lookAt(0, 0, 0);
      material.uniforms.clock.value = t;
      const now = new Date(date.getTime() + 1000 * (t - shot.start));
      for (const sat of places) {
        sat.position.copy(position(sat.record, now));
        ray.set(camera.position, sat.position).closestPointToPoint(center, true, nearest);
        sat.hidden = nearest.lengthSq() < radius * radius;
      }
    }
    return { marker, places, animate };
  }
  return { stage, direction, position };
})();
