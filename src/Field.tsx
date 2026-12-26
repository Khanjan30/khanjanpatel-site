import { useEffect, useRef } from 'react';
// Noon at a solar park, in 3D. The sun crosses the sky as you scroll and the panels turn to face it.
export default function Field() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; let stop = () => {}, dead = false;
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return; near.disconnect();
      const T = await import('three'); if (dead) return;
      let r: InstanceType<typeof T.WebGLRenderer>;
      try { r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch { return; }
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const s = new T.Scene(); s.fog = new T.Fog('#ffd43d', 34, 120);
      const cam = new T.PerspectiveCamera(38, 2, .1, 300); cam.position.set(0, 9, 26); cam.lookAt(0, 3.4, -20);
      const light = new T.DirectionalLight('#fff', 2.6); s.add(light, new T.HemisphereLight('#fff6d0', '#e39a2a', 1.7));
      const sand = new T.Mesh(new T.PlaneGeometry(400, 300), new T.MeshLambertMaterial({ color: '#f0a52e' })); sand.rotation.x = -Math.PI / 2; s.add(sand);
      const COLS = 22, ROWS = 24, N = COLS * ROWS;
      const panels = new T.InstancedMesh(new T.BoxGeometry(3.3, .12, 3.4), new T.MeshStandardMaterial({ color: '#1d3b9a', roughness: .28, metalness: .35 }), N);
      const posts = new T.InstancedMesh(new T.BoxGeometry(.18, 1.6, .18), new T.MeshLambertMaterial({ color: '#4b2a86' }), N);
      s.add(panels, posts); const o = new T.Object3D(), spot = (i: number) => [((i % COLS) - (COLS - 1) / 2) * 5, 14 - Math.floor(i / COLS) * 4.1];
      for (let i = 0; i < N; i++) { const [x, z] = spot(i); o.position.set(x, .8, z); o.rotation.z = 0; o.updateMatrix(); posts.setMatrixAt(i, o.matrix); }
      const sun = new T.Mesh(new T.CircleGeometry(5.2, 48), new T.MeshBasicMaterial({ color: '#fff6cf', fog: false })); s.add(sun);
      const white = new T.MeshLambertMaterial({ color: '#fff', fog: false }), rotors: InstanceType<typeof T.Group>[] = [];
      ([[-46, -72, 1], [-22, -84, .9], [30, -78, 1], [54, -70, 1.05]] as const).forEach(([x, z, k]) => {
        const mast = new T.Mesh(new T.CylinderGeometry(.22, .5, 17, 10), white); mast.position.set(x, 8.5 * k, z); mast.scale.setScalar(k);
        const hub = new T.Group(); hub.position.set(x, 17 * k, z + .7);
        for (let b = 0; b < 3; b++) { const g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(.5, 7.4 * k, .12), white); m.position.y = 3.7 * k; g.add(m); g.rotation.z = b * Math.PI * 2 / 3; hub.add(g); }
        s.add(mast, hub); rotors.push(hub);
      });
      let seen = false, raf = 0, last = 9;
      const frame = (t: number) => {
        const w = cv.clientWidth, h = cv.clientHeight, b = cv.getBoundingClientRect();
        const d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { r.setPixelRatio(d); r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < 700 ? 50 : 38; cam.updateProjectionMatrix(); last = 9; }
        const p = Math.min(1, Math.max(0, 1 - (b.top + b.height * .35) / innerHeight)) * 2 - 1; // -1 morning, 1 evening
        if (Math.abs(p - last) > .002) {
          last = p; const reach = Math.min(42, 17 * cam.aspect);
          sun.position.set(p * reach, 27 - p * p * 11, -95); light.position.set(p * 40, 34 - p * p * 14, 18);
          for (let i = 0; i < N; i++) { const [x, z] = spot(i); o.position.set(x, 1.7, z); o.rotation.set(0, 0, -p * .85); o.updateMatrix(); panels.setMatrixAt(i, o.matrix); }
          panels.instanceMatrix.needsUpdate = true;
        }
        if (!calm) rotors.forEach((g, i) => { g.rotation.z = t / (1500 + i * 170) + i; });
        r.render(s, cam); if (seen) raf = requestAnimationFrame(frame);
      };
      const vis = new IntersectionObserver(([v]) => { const was = seen; seen = v.isIntersecting; if (seen && !was) raf = requestAnimationFrame(frame); }); vis.observe(cv);
      stop = () => { vis.disconnect(); cancelAnimationFrame(raf); r.dispose(); };
    }, { rootMargin: '600px' });
    near.observe(cv); return () => { dead = true; near.disconnect(); stop(); };
  }, []);
  return <canvas ref={ref} className="field" role="img" aria-label="Rows of solar panels in a desert, turning to follow the sun, with wind turbines behind them" />;
}
