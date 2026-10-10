// Rotating 3D plate (vegetables + grains). Loaded lazily so it never blocks the app; throws if WebGL is unavailable.
import * as THREE from 'three';

export function mountPlate(host: HTMLElement, reducedMotion: boolean): () => void {
  const canvas = document.createElement('canvas');
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch { throw new Error('WebGL unavailable'); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camera.position.set(0, 4.3, 5.6); camera.lookAt(0, 0.1, 0);
  scene.add(new THREE.HemisphereLight(0xfff4dd, 0x88b8b0, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 6, 4); scene.add(sun);

  const g = new THREE.Group(); scene.add(g);
  const std = (color: number, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => { disposables.push(o); return o; };

  // plate (lathe profile)
  const profile = [[0, 0], [1.6, 0], [1.95, 0.12], [2.2, 0.3], [2.28, 0.32], [2.24, 0.26], [1.9, 0.08], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y));
  const plate = new THREE.Mesh(keep(new THREE.LatheGeometry(profile, 64)), keep(std(0xfaf7ef, 0.25))); g.add(plate);

  // rice mound with grains
  const mound = new THREE.Mesh(keep(new THREE.SphereGeometry(0.85, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), keep(std(0xf3ead0, 0.8)));
  mound.scale.set(1, 0.55, 1); mound.position.set(-0.75, 0.08, 0.35); g.add(mound);
  const grainGeo = keep(new THREE.CapsuleGeometry(0.02, 0.06, 2, 4)); const grainMat = keep(std(0xfffbe8, 0.7));
  const grains = new THREE.InstancedMesh(grainGeo, grainMat, 260); const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler();
  for (let i = 0; i < 260; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.95);
    const p = new THREE.Vector3(Math.sin(ph) * Math.cos(th) * 0.86, Math.cos(ph) * 0.47, Math.sin(ph) * Math.sin(th) * 0.86).add(mound.position);
    e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); q.setFromEuler(e); m4.compose(p, q, new THREE.Vector3(1, 1, 1)); grains.setMatrixAt(i, m4);
  }
  g.add(grains);

  // broccoli
  const floret = (x: number, z: number, s: number) => {
    const b = new THREE.Group(); b.position.set(x, 0.08, z); b.scale.setScalar(s);
    const stem = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.08, 0.12, 0.4, 10)), keep(std(0x9fc16a))); stem.position.y = 0.2; b.add(stem);
    const mat = keep(std(0x2e7d32, 0.9)); const geo = keep(new THREE.SphereGeometry(0.17, 12, 10));
    for (const [px, py, pz, sc] of [[0, 0.5, 0, 1.4], [0.2, 0.42, 0.05, 1], [-0.2, 0.42, 0.0, 1], [0.05, 0.42, 0.2, 1], [-0.05, 0.42, -0.2, 1], [0.12, 0.58, -0.08, 0.9]] as number[][]) { const s2 = new THREE.Mesh(geo, mat); s2.position.set(px, py, pz); s2.scale.setScalar(sc); b.add(s2); }
    g.add(b);
  };
  floret(0.7, -0.9, 1); floret(1.25, -0.45, 0.85); floret(0.35, -1.35, 0.8);

  // tomatoes
  const tomato = (x: number, z: number, s: number) => {
    const t = new THREE.Group(); t.position.set(x, 0.38 * s, z);
    t.add(new THREE.Mesh(keep(new THREE.SphereGeometry(0.36 * s, 24, 18)), keep(std(0xd8392b, 0.35))));
    const cap = new THREE.Mesh(keep(new THREE.ConeGeometry(0.15 * s, 0.1 * s, 6)), keep(std(0x3c8c3a))); cap.position.y = 0.34 * s; t.add(cap); g.add(t);
  };
  tomato(0.95, 0.85, 1); tomato(1.55, 0.35, 0.8); tomato(0.2, 1.2, 0.75);

  // grains (golden wheat berries) pile
  const wheatGeo = keep(new THREE.CapsuleGeometry(0.03, 0.08, 2, 6)); const wheatMat = keep(std(0xd9a441, 0.6));
  const wheat = new THREE.InstancedMesh(wheatGeo, wheatMat, 120);
  for (let i = 0; i < 120; i++) { const r = Math.random() * 0.45, a = Math.random() * 6.28; const p = new THREE.Vector3(-1.1 + Math.cos(a) * r, 0.1 + (0.35 - r) * 0.25 + Math.random() * 0.05, -0.85 + Math.sin(a) * r); e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); q.setFromEuler(e); m4.compose(p, q, new THREE.Vector3(1, 1, 1)); wheat.setMatrixAt(i, m4); }
  g.add(wheat);

  const size = () => { const w = host.clientWidth || 300, h = host.clientHeight || 260; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  size(); const ro = new ResizeObserver(() => { size(); if (reducedMotion) renderer.render(scene, camera); }); ro.observe(host);

  const pointer = { x: 0, y: 0 };
  const onMove = (ev: PointerEvent) => { const r = host.getBoundingClientRect(); pointer.x = ((ev.clientX - r.left) / r.width - 0.5) * 2; pointer.y = ((ev.clientY - r.top) / r.height - 0.5) * 2; };
  if (!reducedMotion) host.addEventListener('pointermove', onMove);

  let raf = 0, last = performance.now(), visible = true;
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.rotation.y += dt * 0.4;
    g.rotation.x += (pointer.y * 0.18 + 0.05 - g.rotation.x) * 0.08; g.rotation.z += (-pointer.x * 0.1 - g.rotation.z) * 0.08;
    renderer.render(scene, camera); if (visible) raf = requestAnimationFrame(loop);
  };
  if (reducedMotion) { g.rotation.set(0.1, -0.5, 0); renderer.render(scene, camera); }
  else {
    raf = requestAnimationFrame(loop);
    var io = new IntersectionObserver(([en]) => { const v = en.isIntersecting && !document.hidden; if (v && !visible) { visible = true; last = performance.now(); raf = requestAnimationFrame(loop); } else if (!v) visible = false; });
    io.observe(host);
    var onVis = () => { if (document.hidden) visible = false; else if (!visible) { visible = true; last = performance.now(); raf = requestAnimationFrame(loop); } };
    document.addEventListener('visibilitychange', onVis);
  }
  return () => {
    cancelAnimationFrame(raf); visible = false; ro.disconnect(); host.removeEventListener('pointermove', onMove);
    if (!reducedMotion) { io!.disconnect(); document.removeEventListener('visibilitychange', onVis!); }
    disposables.forEach((d) => d.dispose()); grains.dispose(); wheat.dispose(); renderer.dispose(); canvas.remove();
  };
}
