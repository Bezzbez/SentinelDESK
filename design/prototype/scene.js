// The landing scene. The 3D library loads only when the landing page opens.
const Scenes = (() => {
  const URL3 = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const BLUE = 0x38bdf8, VIOLET = 0xa78bfa;
  let lib;
  const load = () => lib ??= import(URL3).catch(e => { lib = null; throw e; });
  const rng = s => () => ((s = Math.imul(s ^ s >>> 15, s | 1), s ^= s + Math.imul(s ^ s >>> 7, s | 61), (s ^ s >>> 14) >>> 0) / 4294967296);

  function glowTexture(T) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }
  const glow = (T, tex, color, size, opacity = .6) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, color, opacity, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(size); return s;
  };
  // Edge-lit glass: bright where the surface turns away from the camera.
  const glass = (T, a, b, base = .1, edge = .75) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { a: { value: new T.Color(a) }, b: { value: new T.Color(b) }, base: { value: base }, edge: { value: edge } },
    vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 a,b;uniform float base,edge;varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.8);gl_FragColor=vec4(mix(a,b,f),base+f*edge);}'
  });
  const edges = (T, geo, color, opacity) => new T.LineSegments(new T.EdgesGeometry(geo),
    new T.LineBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false }));

  // The brand symbol: six metal corners around a crystal.
  function core(T, tex) {
    const g = new T.Group(), crystal = new T.Group(), rings = [];
    const metal = new T.MeshStandardMaterial({ color: 0x77839a, metalness: .55, roughness: .38 });
    const pt = (r, i) => { const a = Math.PI / 2 + i * Math.PI / 3; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); };
    for (let i = 0; i < 6; i++) {
      const o = pt(2, i), n = pt(1.62, i), cut = (r, j) => pt(r, i).lerp(pt(r, j), .4);
      const s = new T.Shape([cut(2, i - 1), o, cut(2, i + 1), cut(1.62, i + 1), n, cut(1.62, i - 1)]);
      const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelSize: .04, bevelThickness: .05, bevelSegments: 2 }), metal);
      m.position.z = -.25; g.add(m);
    }
    const lit = new T.Mesh(new T.TorusGeometry(1.57, .018, 6, 6), new T.MeshBasicMaterial({ color: BLUE }));
    lit.rotation.z = Math.PI / 6 + Math.PI / 3; g.add(lit);
    const ico = new T.IcosahedronGeometry(1.32, 0);
    crystal.add(new T.Mesh(ico, glass(T, 0x1b4f8f, 0x9adfff, .08, .5)), edges(T, ico, 0x9adfff, .75));
    [.92, .62, .34].forEach((r, i) => {
      const o = new T.OctahedronGeometry(r, 0);
      const m = new T.Mesh(o, glass(T, BLUE, i % 2 ? VIOLET : 0xd8f4ff, .08 + i * .12, .4));
      m.add(edges(T, o, i % 2 ? VIOLET : 0xbfeaff, .8)); crystal.add(m);
    });
    g.add(crystal, glow(T, tex, 0x4cb8ff, 4.6, .5), glow(T, tex, 0xdff6ff, 1.1, .8));
    [[2.5, 1.25, .25, BLUE], [2.75, 1.7, -.45, VIOLET]].forEach(([r, x, y, c]) => {
      const m = new T.Mesh(new T.TorusGeometry(r, .035, 8, 90, Math.PI * 1.45), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .85 }));
      m.rotation.set(x, y, 0); rings.push(m); g.add(m);
    });
    g.tick = t => {
      crystal.rotation.set(Math.sin(t * .3) * .2, t * .28, 0);
      rings.forEach((r, i) => r.rotation.z = t * (i ? -.22 : .3));
      g.rotation.y = Math.sin(t * .22) * .28;
    };
    return g;
  }

  function stage(T, host, fov) {
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    r.setPixelRatio(Math.min(devicePixelRatio, 1.5)); host.replaceChildren(r.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(fov, 1, .1, 120);
    scene.add(new T.HemisphereLight(0xbcdcff, 0x10182c, 1.5));
    const key = new T.DirectionalLight(0xffffff, 2.4); key.position.set(-4, 7, 9);
    const rim = new T.PointLight(VIOLET, 60, 30); rim.position.set(5, -2, 4);
    scene.add(key, rim);
    return { r, scene, cam };
  }
  // Draws while the view is open and the tab is visible.
  function loop(draw) {
    let on = false, id = 0, t = 0, last = 0;
    const step = now => { if (!on) return; const d = Math.min(.05, (now - last) / 1000 || 0); last = now; if (!calm.matches) t += d; if (!document.hidden) draw(t, d); id = requestAnimationFrame(step); };
    return { start() { if (!on) { on = true; last = performance.now(); id = requestAnimationFrame(step); } }, stop() { on = false; cancelAnimationFrame(id); } };
  }

  /* Landing: a mirrored corridor of glass panels, with its reflection in the floor. */
  const FLOOR = -2.5;
  function corridor(T) {
    const rand = rng(41), list = [], q = (a, b) => a + rand() * (b - a);
    const BL = [.10, .42, .95], CY = [.18, .72, 1], VI = [.45, .28, .95], MA = [.86, .24, .92];
    // kind: 0 panel, 1 light streak, 2 floor tile
    const add = (x, y, z, w, h, turn, c, s, kind = 0, mirror = true) => [1, -1].forEach(m => {
      list.push({ x: x * m, y, z, w, h, turn, c, s, kind });
      if (mirror) list.push({ x: x * m, y: 2 * FLOOR - y, z, w, h: -h, turn, c, s: s * .3, kind });
    });
    const hue = x => x > 5.6 ? VI : rand() < .22 ? VI : rand() < .35 ? CY : BL;
    for (let i = 0; i < 58; i++) { const h = q(1, 6.5); add(q(3.1, 5.6), FLOOR + h / 2 + q(0, 3), q(-42, 11), q(1.2, 6), h, 'side', hue(4), q(.05, .17)); }
    for (let i = 0; i < 46; i++) { const h = q(2, 8), x = q(3.5, 10); add(x, FLOOR + h / 2 + q(0, 2.5), q(-34, 6), q(.4, 2.3), h, 'face', hue(x), q(.05, .2)); }
    for (let i = 0; i < 190; i++) { const x = q(2.9, 7.5); add(x, q(-2, 6.5), q(-40, 4), q(.08, .7), q(.08, .9), rand() < .6 ? 'face' : 'side', rand() < .5 ? CY : hue(x), q(.12, .5)); }
    for (let i = 0; i < 60; i++) add(q(.2, 5), q(4.6, 7), q(-40, 2), q(.2, 1.6), q(.3, 3), 'flat', rand() < .7 ? BL : CY, q(.08, .3), 0, false);
    for (let i = 0; i < 34; i++) add(q(3, 8), q(-1.6, 3.6), q(-26, 5), q(1.5, 5), q(.03, .07), 'face', rand() < .6 ? CY : VI, q(.4, .95), 1);
    for (let i = 0; i < 70; i++) { const z = q(-36, 12); add(q(.1, 5.5), FLOOR, z, q(.4, 1.7), q(.6, 3.6), 'flat', z > 1 && rand() < .34 ? MA : rand() < .4 ? CY : BL, q(.06, .3), 2, false); }
    add(2.75, FLOOR + .01, -14, .09, 56, 'flat', CY, .95, 2, false);

    const n = list.length, geo = new T.PlaneGeometry(1, 1), tint = new Float32Array(n * 4), kind = new Float32Array(n);
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute vec4 tint;attribute float kind;varying vec4 c;varying vec2 u;varying float k,d,z;void main(){u=uv;c=tint;k=kind;vec4 w=instanceMatrix*vec4(position,1.);z=w.z;vec4 p=modelViewMatrix*w;d=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `uniform float t;varying vec4 c;varying vec2 u;varying float k,d,z;void main(){
        vec2 e=min(u,1.-u);float a;
        if(k>.5&&k<1.5){a=pow(max(0.,1.-abs(u.x*2.-1.)),1.6)*(1.-abs(u.y*2.-1.));}
        else{float rim=1.-smoothstep(0.,.03,min(e.x,e.y));a=(k>1.5?.55+.45*u.y:.25+.75*u.y)+rim*.55;}
        float wave=1.+.55*pow(.5+.5*sin(z*.22+t*.7),6.);
        float f=smoothstep(.6,5.5,d)*exp(-max(0.,d-9.)*.028);
        gl_FragColor=vec4(c.rgb,a*c.a*wave*f);}`
    });
    const mesh = new T.InstancedMesh(geo, mat, n), o = new T.Object3D();
    list.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z); o.scale.set(p.w, p.h, 1);
      o.rotation.set(p.turn === 'flat' ? -Math.PI / 2 : 0, p.turn === 'side' ? Math.PI / 2 : 0, 0); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); tint.set([...p.c, p.s], i * 4); kind[i] = p.kind;
    });
    geo.setAttribute('tint', new T.InstancedBufferAttribute(tint, 4)); geo.setAttribute('kind', new T.InstancedBufferAttribute(kind, 1));
    mesh.frustumCulled = false; mesh.tick = t => mat.uniforms.t.value = t;
    return mesh;
  }

  let home, open = false;
  async function openHome(host) {
    open = true;
    try {
      const T = await load();
      if (!home) home = build(T, host);
      host.classList.add('live');
      if (open) home.start();
    } catch { host.classList.add('still'); }
  }
  function build(T, host) {
    const { r, scene, cam } = stage(T, host, 45), tex = glowTexture(T);
    const sym = core(T, tex), hall = corridor(T); scene.add(hall, sym);
    const pool = glow(T, tex, 0x2f8ff0, 12, .4); pool.position.set(0, FLOOR + .2, -.5); pool.scale.y = 2.4; scene.add(pool);
    let at = 0, mx = 0, my = 0;
    const size = () => {
      const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      r.setSize(w, h); cam.aspect = w / h; cam.fov = w < 760 ? 58 : 45;
      w < 760 ? cam.setViewOffset(w, h, 0, h * .24, w, h) : cam.setViewOffset(w, h, -w * .21, 0, w, h);
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(size); ro.observe(host); size();
    addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
    const run = loop((t, d) => {
      const max = document.documentElement.scrollHeight - innerHeight, goal = max > 0 ? scrollY / max : 0;
      at = calm.matches ? 0 : at + (goal - at) * Math.min(1, d * 6);
      cam.position.set(calm.matches ? 0 : mx * .7, .5 - (calm.matches ? 0 : my * .4), 15.5 - at * (cam.aspect < 1 ? 0 : 7.5));
      cam.lookAt(0, .1, 0); sym.tick(t); hall.tick(t); r.render(scene, cam);
    });
    return { ...run, sym, cam, r };
  }

  return { openHome, closeHome() { open = false; home?.stop(); }, get home() { return home; } };
})();
