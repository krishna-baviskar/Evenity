import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function mountMachine(
  host: HTMLElement,
  paused: () => boolean,
  lost: () => void,
) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(0x0d141c);
  const studio = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio, 0.025);
  scene.environment = env.texture;
  studio.dispose();
  pmrem.dispose();
  const camera = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 80);
  const goldRail = new T.MeshStandardMaterial({
    color: 0xd8b477,
    metalness: 0.68,
    roughness: 0.24,
  });
  const graphitePillar = new T.MeshStandardMaterial({
    color: 0x16202b,
    metalness: 0.35,
    roughness: 0.42,
  });
  const chrome = new T.MeshStandardMaterial({
    color: 0xf4f5f6,
    metalness: 1,
    roughness: 0.095,
  });
  const glass = new T.MeshPhysicalMaterial({
    color: 0xdce7ee,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    roughness: 0.09,
    side: T.DoubleSide,
  });
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const ctx = tile.getContext('2d')!;
  ctx.fillStyle = '#e8e2d5';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 42;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 5600; i++) {
    ctx.fillStyle = ['#b8ab96', '#f7f3ea', '#86755b', '#cbc3b4'][i % 4]!;
    const x = random() * 256,
      y = random() * 256,
      r = random() * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + r * 1.8, y + r);
    ctx.lineTo(x - r * 0.4, y + r * 2);
    ctx.fill();
  }
  const grain = new T.CanvasTexture(tile);
  grain.colorSpace = T.SRGBColorSpace;
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  const stone = new T.MeshStandardMaterial({ map: grain, roughness: 0.58 });
  const geometries = new Set<T.BufferGeometry>();
  function mesh(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
    geometries.add(g);
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
    return o;
  }
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const points = [
    v(-2.65, 3.4, -0.9),
    v(-1.7, 3.3, -0.8),
    v(0.7, 2.85, -0.8),
    v(1.65, 2.52, -0.45),
  ];
  for (let i = 0; i <= 72; i++) {
    const angle = (i / 72) * Math.PI * 4;
    points.push(
      v(1.72 * Math.cos(angle), 2.32 - (i / 72) * 3.55, 1.5 * Math.sin(angle)),
    );
  }
  points.push(
    v(1.52, -1.55, 0.9),
    v(0.2, -1.93, 1.55),
    v(-1.8, -2.2, 1.5),
    v(-2.65, -2.45, 0.55),
    v(-2.65, -2.45, -0.9),
    v(-2.65, -1.8, -0.9),
    v(-2.65, 2.8, -0.9),
  );
  const path = new T.CatmullRomCurve3(points, true);
  path.arcLengthDivisions = 1800;
  function channel(
    offset: number,
    height: number,
    radius: number,
    material: T.Material,
  ) {
    let lateral = v(1, 0, 0);
    const samples = Array.from({ length: 401 }, (_, i) => {
      const t = i / 401,
        tangent = path.getTangentAt(t),
        side = v(tangent.z, 0, -tangent.x);
      if (side.lengthSq() > 0.02) lateral = side.normalize();
      return path
        .getPointAt(t)
        .addScaledVector(lateral, offset)
        .add(v(0, height, 0));
    });
    mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(samples, true),
        520,
        radius,
        12,
        true,
      ),
      material,
    );
  }
  channel(0, -0.22, 0.215, goldRail);
  for (const side of [-1, 1]) {
    channel(side * 0.21, -0.11, 0.105, goldRail);
    channel(side * 0.22, -0.008, 0.038, chrome);
  }
  mesh(
    new T.CylinderGeometry(0.39, 0.39, 5.45, 48, 1, true),
    glass,
    -2.65,
    0.43,
    -0.9,
  );
  for (const y of [-2.28, 0.3, 3.08])
    mesh(
      new T.TorusGeometry(0.39, 0.046, 12, 48),
      chrome,
      -2.65,
      y,
      -0.9,
    ).rotation.x = Math.PI / 2;
  const arch = new T.Shape();
  arch.moveTo(-0.7, 0);
  arch.lineTo(-0.7, 0.74);
  arch.absarc(0, 0.74, 0.7, Math.PI, 0, true);
  arch.lineTo(0.7, 0);
  arch.lineTo(0.43, 0);
  arch.lineTo(0.43, 0.74);
  arch.absarc(0, 0.74, 0.43, 0, Math.PI);
  arch.lineTo(-0.43, 0);
  arch.closePath();
  const tunnel = new T.ExtrudeGeometry(arch, {
    depth: 0.78,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 32,
  });
  mesh(tunnel, stone, -0.7, 2.52, -0.8).rotation.y = Math.PI / 2;
  mesh(tunnel, stone, -1.1, -2.56, 1.55).rotation.y = Math.PI / 2;
  mesh(new T.BoxGeometry(9, 0.8, 8), stone, 0, -3.1, 0);
  for (let i = 0; i < 7; i++)
    mesh(
      new T.BoxGeometry(1.08, 5.5, 1.1),
      graphitePillar,
      i * 1.1 - 3.3,
      -0.9,
      -2.55,
    );
  const ball = new T.SphereGeometry(0.265, 48, 32);
  const balls = new T.InstancedMesh(ball, chrome, 9);
  balls.castShadow = true;
  balls.frustumCulled = false;
  scene.add(balls);
  const light = new T.DirectionalLight(0xfffaf4, 3.4);
  light.position.set(-3, 8, 5);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.025;
  scene.add(light);
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.left = (-3.85 * w) / h;
    camera.right = -camera.left;
    camera.top = 3.85;
    camera.bottom = -3.85;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  let elapsed = 0,
    last = 0;
  const transform = new T.Matrix4();
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (document.hidden || (paused() && elapsed > 0)) return;
    elapsed += dt;
    const phase = (elapsed * Math.PI) / 10.2;
    camera.position.set(
      4.6 + 1.6 * Math.sin(phase),
      4.8 + 0.55 * Math.cos(phase),
      8.3,
    );
    const detail = (1 - Math.cos(phase)) / 2;
    camera.zoom = 1.1 + 0.68 * detail;
    camera.lookAt(
      -0.32 - 0.42 * Math.sin(phase),
      0.52 + 1.38 * Math.sin(phase),
      0,
    );
    camera.updateProjectionMatrix();
    for (let i = 0; i < 9; i++) {
      const p = path.getPointAt((elapsed / 20.4 + i / 9) % 1);
      balls.setMatrixAt(i, transform.makeTranslation(p.x, p.y + 0.15, p.z));
    }
    balls.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  function onLoss() {
    renderer.setAnimationLoop(null);
    renderer.domElement.hidden = true;
    lost();
  }
  renderer.domElement.addEventListener('webglcontextlost', onLoss);
  return () => {
    observer.disconnect();
    renderer.setAnimationLoop(null);
    renderer.domElement.removeEventListener('webglcontextlost', onLoss);
    renderer.domElement.remove();
    balls.dispose();
    ball.dispose();
    geometries.forEach((g) => g.dispose());
    [chrome, goldRail, graphitePillar, glass, stone, grain, env].forEach(
      (resource) => resource.dispose(),
    );
    light.shadow.dispose();
    renderer.dispose();
  };
}
