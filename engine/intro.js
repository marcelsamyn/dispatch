// A loose sheet of points resolves into a transmission centred on the mission.
window.Intro = (() => {
  const T = THREE;
  const { smoothstep, lerp, degToRad } = T.MathUtils;

  const sheet = `
    uniform sampler2D atlas;
    uniform vec3 ice, fire;
    uniform float clock, u, scale;
    varying vec3 emission;
    varying float blur;

    float hash(vec2 p) {
      vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    void main() {
      vec2 cell=uv*vec2(720.,360.);
      float seed=hash(cell), phase=hash(cell.yx+1.);
      float row=hash(vec2(floor(cell.y+.5),9.));
      float size=1.;
      vec3 p;
      float settle=smoothstep(.155+.072*row,.36+.084*row+.009*seed,u);
      float loose=1.-settle;
      float grain=.14+seed*seed*1.35;
      float drift=clock*.46;

      #ifdef WORLD
        vec2 angle=(uv-.5)*vec2(6.283185,3.141593);
        vec3 n=vec3(sin(angle.x)*cos(angle.y),sin(angle.y),cos(angle.x)*cos(angle.y));
        float land=texture2D(atlas,uv).r;
        float grid=step(.99,cos(cell.x*.314159))*step(.99,cos(cell.y*1.570796))
                  +step(.99,cos(cell.y*.314159))*step(.99,cos(cell.x*1.570796));
        float wave=sin(angle.y*9.+angle.x*3.+drift*4.);
        p=n*(2.4+loose*(.37*phase+.28*wave));
        vec3 viewNormal=normalMatrix*n;
        float face=dot(viewNormal,normalize(-(modelViewMatrix*vec4(p,1.)).xyz));
        float rim=exp(-abs(face)*11.);
        float front=smoothstep(-.05,.05,face);
        float scan=exp(-abs(n.y-.95+1.9*fract(.93*u+.1))*65.);
        float signal=front*(land*5.7+.12*grid+.019+scan*.52);
        float lamp=.48+.68*max(0.,dot(viewNormal,normalize(vec3(-.5,.7,.25))));
        emission=ice*grain*(signal*lamp+rim*.46+.07*loose)*cos(angle.y);
        if(seed>.978 && land>.1) emission+=fire*(.35+wave*.32)*front;
        size=1.+seed*.62+loose*.64+grid*.3;
      #else
        vec2 q=position.xy*vec2(23.,17.);
        float r=length(q);
        float swell=sin(q.x*.68+q.y*1.19+drift)*.63+sin(q.x*1.1-q.y*.7+drift)*.33;
        float fold=cos(.8*q.x+.65*swell+q.y*.38+drift);
        float valley=smoothstep(.12,4.2,abs(q.x+.52*sin(q.y+drift)));
        float ridge=valley*(.91+.81*swell+.26*fold+.21*sin(2.4*q.y+fold*2.+drift));
        float pulse=exp(-abs(r-12.*fract(.88*u+.18))*4.);
        float h=ridge+.12*sin(2.*r-drift*6.)+.18*pulse;
        p=vec3(q.x,h+loose*(phase*.34+swell),q.y);
        float ribbon=.11+.93*pow(.5+.5*cos(.52*cell.y),12.);
        float lit=.16+smoothstep(.65,1.9,h);
        emission=ice*grain*lit*(ribbon+.13)*(.62+row)*2.12;
        emission+=fire*(grain*pulse*1.2+pow(seed,44.)*.55+.38*exp(-abs(p.x)*4.));
        emission*=smoothstep(-8.5,-3.,p.z)*(1.-smoothstep(4.,8.,p.z));
        size=1.3+row*.7+loose;
      #endif
      // Start edge-on to a rolling data grid. Bend each row into its own final position.
      vec4 view=modelViewMatrix*vec4(p,1.);
      if(loose>0.) {
        vec2 st=(uv-.5)*vec2(23.,12.);
        // Integer turns keep the seam closed when this sheet forms a tunnel.
        float angle=uv.x*6.283185;
        float curve=sin(angle*2.-1.4+st.y*.53+drift*3.9);
        float crest=sin(angle*4.-st.y*.94+curve*.78+drift*2.);
        float y=.38*curve+.16*crest+.19*st.x-.23*st.y;
        vec3 grid=vec3(st.x,y,st.y-8.+u*6.);
        #ifndef WORLD
          float a=angle+drift+st.y*.22;
          float d=2.24+.38*curve+.21*crest+.19*st.y;
          grid.xy=vec2(cos(a),sin(a))*d;
        #endif
        float wire=pow(.5+.5*cos(.34*cell.y),21.);
        float scan=exp(-abs(st.y+3.-u*23.)*4.2);
        float spark=pow(seed,36.);
        vec3 light=ice*(.085+.75*wire)*(row+.18)+fire*(scan*1.45+spark*.8);
        light*=grain*smoothstep(-6.,-2.,st.y)*(1.-smoothstep(4.,6.,st.y));
        emission=mix(light,emission,settle);
        view.xyz=mix(grid,view.xyz,settle);
        size=mix(1.7+.46*wire,size,settle);
      }
      // A few motes stay in front of the lens after the grid comes into focus.
      if(phase>.992) {
        view.xyz+=vec3(seed-.5,sin(clock*.34+row*18.),row)*3.2;
        emission=mix(ice,fire,step(.81,seed))*(.2+.22*sin(clock*1.3+phase*721.));
        size+=1.6;
      }
      float depth=max(.2,-view.z);
      blur=1.-smoothstep(1.6,4.5,depth);
      float pixels=size*scale*7.5/depth;
      gl_PointSize=clamp(pixels*(2.35+3.6*blur),1.25,52.*scale);
      emission*=smoothstep(.5,2.,depth)*(.36+.64*smoothstep(-.035,.12,u))*(1.-blur*.96);
      gl_Position=projectionMatrix*view;
    }`;

  // Every arc ends at the supplied point. The routes illustrate incoming signals.
  const links = `
    uniform float u, scale;
    uniform vec3 fix, ice, fire;
    varying vec3 emission;
    varying float blur;
    void main(){
      float i=floor(uv.y*15.+.5), a=i*2.39996;
      vec3 east=normalize(cross(fix,abs(fix.z)<.95?vec3(0.,0.,1.):vec3(0.,1.,0.)));
      vec3 tangent=east*sin(a)+cross(fix,east)*cos(a);
      float v=uv.x;
      float span=.39+1.54*fract(i*.618+.34);
      vec3 n=cos(v*span)*fix+sin(v*span)*tangent;
      vec3 p=n*(2.408+sin(3.14159*v)*(.12+.26*span));
      vec4 view=modelViewMatrix*vec4(p,1.);
      float front=dot(normalMatrix*n,normalize(-view.xyz));
      float t=(u-.22)*2.12+fract(i*.777);
      float run=fract(t);
      float d=v-1.+run;
      float head=exp(-abs(d)*330.);
      float tail=exp(-max(d,0.)*9.)*step(0.,d);
      float live=smoothstep(.33,.51,u)*smoothstep(-.46,.06,front);
      emission=mix(ice*.65,fire,step(.4,fract(i*.28)))*live*(.093+tail*.82+head*1.7);
      gl_PointSize=scale*(3.3+8.*head);
      gl_Position=projectionMatrix*view;
      blur=0.;
    }`;

  function stage(shot, root, camera, tall, colors, atlas, height) {
    const world = !!shot.point;
    const lon = world ? degToRad(shot.point[0]) : 0;
    const lat = world ? degToRad(shot.point[1]) : 0;
    const fix = new T.Vector3().setFromSphericalCoords(1, Math.PI / 2 - lat, lon);
    const marker = new T.Vector3();
    const uniforms = {
      clock: { value: 0 },
      u: { value: 0 },
      scale: { value: height / (tall ? 1260 : 800) },
      ice: { value: new T.Color(colors.ice) },
      fire: { value: new T.Color(colors.accent) },
      atlas: { value: atlas },
      fix: { value: fix }
    };
    function particles(vertexShader, columns, rows) {
      const geometry = new T.PlaneGeometry(1, 1, columns, rows);
      geometry.setIndex(null);
      const points = new T.Points(
        geometry,
        new T.ShaderMaterial({
          uniforms,
          defines: world ? { WORLD: 1 } : {},
          vertexShader,
          fragmentShader: `
          varying vec3 emission;
          varying float blur;
          void main(){
            vec2 q=gl_PointCoord*2.-1.;
            float r=dot(q,q);
            float light=exp(-r*(12.-blur*9.))+.063*exp(-r*3.9);
            gl_FragColor=vec4(emission*light,1.);
          }`,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending
        })
      );
      points.frustumCulled = false;
      root.add(points);
    }
    particles(sheet, 720, 360);
    if (world) particles(links, 540, 15);

    function animate({ t, u }, orbit) {
      uniforms.clock.value = t - shot.start;
      uniforms.u.value = u;
      const arrive = smoothstep(u, 0.125, 0.455);
      const exit = shot.outgoing ? smoothstep(u, 0.81, 0.94) : 0;
      if (world) {
        const yaw = lerp(0.94 * (1 - arrive) + 0.43 - 0.45 * u, -0.91, exit);
        root.rotation.set(lerp(lat * 0.69, lat * 0.82, exit), -lon - yaw - orbit, -0.23 * (1 - exit), 'ZXY');
        marker.copy(fix).multiplyScalar(2.41).applyQuaternion(root.quaternion);
        const distance = lerp(6.6 + (tall ? 2.45 : 2.75) * arrive - 0.58 * u, 10.25, exit);
        camera.position.set(0, 0, distance);
        camera.lookAt(0, 0, 0);
        const hold = arrive * (1 - exit);
        return { x: tall ? 0 : -0.251 * hold - 0.109 * exit, y: tall ? 0.156 * hold : 0.031 * hold };
      }
      const angle = orbit + 0.56 * (1 - arrive) - 0.22 * u;
      const distance = 10.6 - 3.6 * u;
      camera.position.set(distance * Math.sin(angle), 1.48 + 1.24 * arrive, distance * Math.cos(angle));
      camera.lookAt(0, 0, 0);
      return { x: 0, y: -0.095 * arrive };
    }
    return { marker, animate };
  }

  function beacon(g, target, W, H, world, u, { orange, white }, line) {
    if (!target) return;
    const x = ((target.x + 1) * W) / 2,
      y = ((1 - target.y) * H) / 2;
    g.save();
    g.globalAlpha *= smoothstep(u, Dispatch.introTiming.connected, Dispatch.introTiming.ready);
    const light = g.createRadialGradient(x, y, 0, x, y, world ? 143 : 217);
    for (const [k, a] of [
      [0, 'ff'],
      [0.018, 'ea'],
      [0.069, '72'],
      [0.29, '21'],
      [0.6, '06'],
      [0.86, '01'],
      [1, '00']
    ])
      light.addColorStop(k, orange + a);
    g.fillStyle = light;
    g.fillRect(0, 0, W, H);
    const ray = g.createLinearGradient(x - 300, y, x + 300, y);
    for (const [k, a] of [
      [0, '00'],
      [0.5, 'ff'],
      [1, '00']
    ])
      ray.addColorStop(k, orange + a);
    line(x - 300, y, x + 300, y, ray, 1.5);
    g.fillStyle = white;
    g.fillRect(x - 2, y - 2, 4, 4);
    const glow = g.globalAlpha;
    g.strokeStyle = orange;
    for (let i = 0; i < 3; i++) {
      const progress = (u * 2.4 + i / 3) % 1;
      g.globalAlpha = glow * (1 - progress) * 0.83;
      g.beginPath();
      const r = 9 + progress * (world ? 53 : 235);
      g.ellipse(x, y, r, world ? r : r * 0.3, 0, 0, 2 * Math.PI);
      g.stroke();
    }
    g.restore();
  }

  function progress(g, u, { ice, ink, white, orange }, line) {
    const { connected, reveal } = Dispatch.introTiming;
    if (u >= reveal) return;
    const link = Math.min(1, u / connected);
    const level = Math.floor(link * 100 + 2.7 * Math.sin(link * 6 * Math.PI));
    g.globalAlpha *= 1 - smoothstep(u, reveal - 0.035, reveal);
    g.save();
    g.scale(1, 0.54);
    const aura = g.createRadialGradient(0, 0, 119, 0, 0, 354);
    aura.addColorStop(0, ink + 'ec');
    aura.addColorStop(1, ink + '00');
    g.fillStyle = aura;
    g.fillRect(-354, -354, 708, 708);
    g.restore();
    for (let i = 0; i < 120; i++) {
      const angle = (Math.PI * i) / 60 + u * 1.86;
      const x = Math.cos(angle),
        y = Math.sin(angle);
      if (Math.abs(x) > 0.85) continue;
      const r = 192 - link * 61;
      const length = i % 5 ? 3 : 12;
      line(r * x, r * y, (r + length) * x, (r + length) * y, i % 5 ? ice + '79' : ice, 1.3);
    }
    g.font = '20px DM,monospace';
    g.letterSpacing = '2px';
    g.fillStyle = white;
    g.fillText(link < 1 ? 'ESTABLISHING UPLINK' : 'UPLINK ESTABLISHED', -196, -8);
    g.textAlign = 'right';
    g.fillStyle = orange;
    g.fillText(String(level).padStart(3, '0') + '%', 196, -8);
    for (let i = 0; i < 56; i++) {
      g.fillStyle = i < Math.floor((level * 56) / 100) ? orange : ice + '47';
      g.fillRect(-196 + i * 7, 10, 5, 6);
    }
  }

  function title(g, shot, u, width, centered, { white, orange }) {
    const { connected, reveal, ready } = Dispatch.introTiming;
    if (u < connected) return;
    g.save();
    g.globalAlpha *= smoothstep(u, reveal - 0.02, reveal + 0.05);
    g.textAlign = centered ? 'center' : 'left';
    g.font = '25px DM,monospace';
    g.letterSpacing = '11px';
    g.fillStyle = orange;
    g.fillText((shot.label || '').toUpperCase(), 0, -86, width);
    g.restore();
    const printed = smoothstep(u, reveal, ready);
    if (!printed) return;
    g.globalAlpha *= printed;
    g.font = '191px Bebas, sans-serif';
    g.letterSpacing = 13 + (1 - printed) * 29 + u * 5 + 'px';
    g.fillStyle = white;
    g.textAlign = 'left';
    const name = shot.title.toUpperCase();
    const bounds = g.measureText(name);
    const w = bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight;
    const stretch = Math.min(1.48, width / Math.max(1, w));
    g.translate(centered ? (-w * stretch) / 2 : 0, 79);
    g.scale(stretch, Math.min(1, stretch * 1.65));
    if (printed === 1) return g.fillText(name, bounds.actualBoundingBoxLeft, 0);
    // Stagger the scan lines until all eight strips of the name register.
    for (let i = 0; i < 8; i++) {
      const shift = (1 - printed) * Math.sin(54 * i + 4) * 83;
      g.save();
      g.beginPath();
      g.rect(-100, -160 + i * 24, w + 200, 24);
      g.clip();
      g.fillText(name, bounds.actualBoundingBoxLeft + shift, 0);
      g.restore();
    }
  }

  function draw(g, { scene: shot, u }, W, H, opacity, target, colors, line) {
    const { ice, orange, white, ink } = colors;
    const tall = H > W,
      world = !!shot.point;
    const margin = tall ? 54 : 64,
      top = tall ? 107 : 70;
    const handoff = shot.outgoing ? 1 - smoothstep(u, 0.81, 0.94) : 1;
    g.globalAlpha = opacity * handoff;
    g.textAlign = 'left';
    beacon(g, target, W, H, world, u, colors, line);
    if (world && !tall) {
      g.save();
      const shade = g.createLinearGradient(0, 0, W * 0.64, 0);
      g.globalAlpha *= smoothstep(u, 0.29, 0.45);
      shade.addColorStop(0, ink + 'ce');
      shade.addColorStop(0.55, ink + '98');
      shade.addColorStop(1, ink + '00');
      g.fillStyle = shade;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
    g.save();
    for (let i = 0; i < 4; i++) line(margin + 8 * i, top, margin + 8 * i + 7, top - 16, orange, 4);
    g.font = '18px DM,monospace';
    g.letterSpacing = '3px';
    g.fillStyle = white;
    g.fillText('MISSION BRIEFING', margin + 53, top);
    g.textAlign = 'right';
    g.fillStyle = ice;
    g.fillText(shot.code, W - margin - 48, top, W * 0.32);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = u >= ((i + 1) * Dispatch.introTiming.connected) / 5 ? orange : ice + '47';
      g.fillRect(W - margin - 32 + 7 * i, top, 4, -4 - 3 * i);
    }
    g.restore();
    g.save();
    g.translate(W / 2, H * (tall ? 0.53 : 0.5));
    progress(g, u, colors, line);
    g.restore();
    const centered = tall || !world;
    g.translate(centered ? W / 2 : 86, tall ? (world ? 1010 : 513) : world ? 400 : 265);
    title(g, shot, u, tall ? W - 128 : world ? 488 : 705, centered, colors);
  }
  return { stage, draw };
})();
