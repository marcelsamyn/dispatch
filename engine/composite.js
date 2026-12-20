// Treat the world like a camera feed. Keep the typography sharp above the lens effects.
function composite(gl, hud) {
  const T = THREE;
  const target = new T.WebGLRenderTarget(gl.domElement.width, gl.domElement.height, {
    samples: Math.min(4, gl.capabilities.maxSamples)
  });
  target.texture.colorSpace = T.SRGBColorSpace;
  const second = target.clone();
  const modes = ['dissolve', 'dive', 'rail', 'paper', 'survey', 'rise'];
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const scene = new T.Scene();
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      feed: { value: target.texture },
      incoming: { value: second.texture },
      mode: { value: -1 },
      phase: { value: 0 },
      hud: { value: hud },
      orb: { value: new T.Vector3() },
      bands: { value: new T.Vector3() },
      orbColor: { value: new T.Color() },
      pixels: { value: new T.Vector2(target.width, target.height) },
      time: { value: 0 },
      cut: { value: 0 },
      barrel: { value: 0 },
      fringe: { value: 0 }
    },
    vertexShader: `
      varying vec2 v;
      void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D feed, incoming, hud;
      uniform int mode;
      uniform float phase;
      uniform vec2 pixels;
      uniform vec3 orb, bands, orbColor;
      uniform float time, cut, barrel, fringe;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      vec4 lens(sampler2D layer,vec2 p,vec2 split){
        vec4 c=texture2D(layer,p);
        c.r=texture2D(layer,p+split).r;
        c.b=texture2D(layer,p-split).b;
        return c;
      }
      vec3 develop(vec2 p,vec2 split){
        vec3 a=lens(feed,p,split).rgb;
        if(mode<0)return a;
        vec4 b=lens(incoming,p,split);
        float k=smoothstep(.04,.96,phase);
        vec3 light=vec3(0.);
        if(mode==1){
          // The local survey expands from the globe fix.
          float r=distance(p,vec2(.5));
          float edge=phase*1.65-.57-r;
          k=smoothstep(-.19,.15,edge);
          light=vec3(.11,.38,.48)*exp(-abs(edge)*72.)+
                vec3(.024,.09,.11)*exp(-abs(edge)*13.);
        }else if(mode==2){
          // A passing gantry cuts across both rail cameras.
          float x=p.x+.17*(p.y-.5)-(1.63*phase-.31);
          k=1.-smoothstep(-.15,.15,x);
          light=vec3(.74,.32,.077)*exp(-abs(x)*43.)+
                vec3(.055,.094,.1)*exp(-abs(x)*9.);
        }else if(mode==3){
          return a*(1.-b.a)+b.rgb;
        }else if(mode==4){
          // A survey line develops the contour map from the last print.
          float y=p.y+.15*(p.x-.5)+1.85*phase-1.52;
          k=smoothstep(-.24,.24,y);
          light=vec3(.075,.25,.3)*exp(-abs(y)*89.)+vec3(.017,.044,.049)*exp(-abs(y)*12.);
        }else if(mode==5){
          k=smoothstep(.04,.34,phase);
        }else{
          // Let warm highlights emerge just ahead of the shadows.
          k=smoothstep(0.,1.,phase+.55*phase*(1.-phase)*(b.r-a.g));
        }
        return mix(a,b.rgb,k)+light;
      }
      // Project a fan of tilted wire loops. Bass moves the shell, mids bend the
      // strands and high frequencies excite the fine ripples along each one.
      vec3 voiceOrb(vec2 p){
        float r=length(p);
        float a=atan(p.y,p.x+.00001);
        float bass=bands.x, mid=bands.y, air=bands.z;
        float size=.64+.115*bass;
        float angle=time*.43+.34*sin(time*.8)+mid*.46;
        vec2 axis=vec2(cos(angle),sin(angle));
        vec2 q=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x)));
        q+=.063*vec2(sin(4.*q.y+time*1.6),cos(4.*q.x-time*1.2))*(.5+mid);
        float aa=1./(orb.z*pixels.y);
        float glow=0., strands=0.;
        for(int i=0;i<13;i++){
          float f=float(i)/13.;
          float z=3.14159*f+time*.32;
          float width=.16+.84*abs(sin(z));
          float twist=.5*sin(z*2.+time*.57)+.37*q.y;
          vec2 dir=vec2(cos(twist),sin(twist));
          vec2 v=vec2(dot(q,dir),dot(q,vec2(-dir.y,dir.x)));
          v.x+=.10*cos(z*2.)*sin(v.y*3.+time*1.4);
          v.x/=width;
          float wave=(.03+.086*mid)*sin(a*3.+z*2.-time*2.)+
                     (.008+.042*air)*cos(a*8.-z*4.+time*3.);
          float d=abs(length(v)-size-wave)*length(v)/max(length(v/vec2(width,1.)),.001);
          float lit=.52+.45*sin(z*2.+a-time*.9);
          strands+=lit*(1.-smoothstep(.004,.012+aa,d));
          glow+=lit*exp(-22.*d);
        }
        float rim=exp(-19.*abs(r-size));
        float haze=exp(-4.*r*r);
        vec3 tint=orbColor*vec3(.52,1.,1.);
        vec3 emission=tint*(.48*strands+.089*glow+.23*rim+.095*haze)+vec3(.16)*pow(strands,1.5);
        return emission*(.71+.46*bass+.52*mid+.32*air)*(1.-smoothstep(.87,1.,r));
      }
      void main(){
        vec2 d=v-.5;
        float radius=dot(d,d);
        float frame=floor(time*24.);
        float band=hash(vec2(floor(v.y*34.),frame));
        float block=cut*step(.75,band);
        // Keep the lens axis fixed. The corners bend and separate more under acceleration.
        float edge=smoothstep(.02,.5,radius);
        vec2 uv=.5+d*(1.-barrel*(1.-edge)-cut*.022);
        uv.x+=block*(band-.88)*.54;
        vec2 cells=pixels/vec2(12.,6.);
        uv=mix(uv,(floor(uv*cells)+.5)/cells,block);
        vec2 split=d*edge*fringe;
        vec3 col=develop(uv,split);
        float scan=.5+.5*cos(gl_FragCoord.y*2.0944+time*2.);
        float roll=exp(-abs(fract(time*.21)-v.y)*50.);
        col*=1.08-.88*radius-.085*scan+.13*roll+.24*cut;
        float grain=hash(gl_FragCoord.xy+frame*17.)-.5;
        col+=(.002+.025*sqrt(max(col,vec3(0.))))*grain;
        col+=vec3(.035,.058,.068)*block;
        vec4 type=texture2D(hud,v);
        col=mix(max(col,vec3(0.)),type.rgb,type.a);
        vec2 delta=(v-orb.xy)*pixels;
        if(orb.z>0. && length(delta)<orb.z*pixels.y) col+=voiceOrb(delta/(orb.z*pixels.y));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  scene.add(screen);
  return {
    // Invert the optical warp for geographic pins, leaving their text crisp.
    align(state, target, places) {
      const { join } = state;
      material.uniforms.mode.value = join ? modes.indexOf(join.kind) : -1;
      material.uniforms.phase.value = join?.phase ?? 0;
      function speed({ scene, u }) {
        const lo = Math.max(0, u - 0.01),
          hi = Math.min(1, u + 0.01);
        const zoom = (Dispatch.zoom(scene, hi) - Dispatch.zoom(scene, lo)) / (hi - lo);
        return Math.min(1, zoom * 0.52) * (['title', 'dossier'].includes(scene.type) ? 0.32 : 1);
      }
      let drive = speed(state);
      if (join) {
        const { phase, kind, incoming, other } = join;
        drive = T.MathUtils.lerp(drive, speed(other), incoming ? 1 - phase : phase);
        if (['rail', 'dive', 'survey'].includes(kind)) drive += Math.sin(Math.PI * phase) * 0.72;
      }
      const cut = state.index === 0 ? Math.max(0, 1 - state.t / 0.18) : 0;
      material.uniforms.cut.value = cut;
      const barrel = 0.021 + 0.061 * drive;
      material.uniforms.barrel.value = barrel;
      material.uniforms.fringe.value = 0.003 + 0.006 * drive + 0.008 * cut;
      function pin(p) {
        const radius = (p.x * p.x + p.y * p.y) * 0.25;
        let scale = 1;
        for (let i = 0; i < 4; i++) {
          const edge = T.MathUtils.smoothstep(radius * scale * scale, 0.02, 0.5);
          scale = 1 / (1 - barrel * (1 - edge) - 0.022 * cut);
        }
        p.x *= scale;
        p.y *= scale;
      }
      if (target) pin(target);
      for (const p of places) pin(p.screen);
    },
    capture(world, eye, layer, transparent) {
      gl.setRenderTarget(layer ? second : target);
      const background = world.background;
      if (transparent) {
        world.background = null;
        gl.setClearColor(0, 0);
      }
      gl.clear();
      gl.render(world, eye);
      world.background = background;
    },
    render(state, caption) {
      const { orb, bands, orbColor } = material.uniforms;
      if (caption) {
        orb.value.set(caption.x, caption.y, caption.radius);
        bands.value.fromArray(caption.bands);
        orbColor.value.set(caption.ice);
      } else orb.value.z = 0;
      gl.setRenderTarget(null);
      material.uniforms.time.value = state.t;
      hud.needsUpdate = true;
      gl.render(scene, camera);
    },
    dispose() {
      screen.geometry.dispose();
      material.dispose();
      target.dispose();
      second.dispose();
    }
  };
}
