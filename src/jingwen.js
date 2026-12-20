// 敬文示范区。设施和行道树位置均为装饰估算，不写入地物名录。
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';

const V = THREE.Vector3;
const tau = 2 * Math.PI;

function canvasMap(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function instances(group, geo, mat, placements) {
  const batch = new THREE.InstancedMesh(geo, mat, placements.length);
  const obj = new THREE.Object3D();
  placements.forEach(([x, y, z, angle = 0, s = 1, color], i) => {
    obj.position.set(x, y, z);
    obj.rotation.y = angle;
    obj.scale.setScalar(s);
    obj.updateMatrix();
    batch.setMatrixAt(i, obj.matrix);
    if (color) batch.setColorAt(i, new THREE.Color(color));
  });
  batch.castShadow = batch.receiveShadow = true;
  group.add(batch);
  return batch;
}

function planeTrees(group, trees, rand) {
  const bark = canvasMap(256, (ctx, n) => {
    ctx.fillStyle = '#73675b';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = ['#30261f45', '#b9b29977', '#443b3555', '#99897277'][i % 4];
      const x = rand() * n,
        y = rand() * n;
      ctx.beginPath();
      ctx.ellipse(x, y, rand() * 5, rand() * 21, 0.1 * rand(), 0, tau);
      ctx.fill();
    }
  });
  const leaf = canvasMap(256, (ctx, n) => {
    // 一个裁剪面片包含多簇有叶脉的掌状小叶，边缘保留间隙。
    for (let i = 0; i < 125; i++) {
      const a = rand() * tau,
        r = Math.sqrt(rand()) * 101;
      ctx.save();
      ctx.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      ctx.rotate(a + rand() * 2);
      const s = 0.55 + rand() * 0.9;
      ctx.scale(s, s);
      ctx.fillStyle = ['#a1a378', '#ebd494', '#fff5ce', '#b7bd8c', '#f1d9b2'][i % 5];
      ctx.beginPath();
      ctx.moveTo(0, 11);
      for (const [x, y] of [
        [-11, 6],
        [-7, 1],
        [-14, -7],
        [-5, -5],
        [0, -17],
        [5, -5],
        [13, -8],
        [8, 0],
        [11, 7],
      ])
        ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#61522b77';
      ctx.beginPath();
      ctx.moveTo(0, 13);
      ctx.lineTo(0, -11);
      ctx.stroke();
      ctx.restore();
    }
  });
  bark.repeat.set(1, 2);
  const wood = new THREE.MeshStandardMaterial({ map: bark, color: '#b1aaa1', roughness: 0.95 });
  const foliage = new THREE.MeshStandardMaterial({
    map: leaf,
    side: THREE.DoubleSide,
    alphaTest: 0.41,
    roughness: 0.87,
    vertexColors: true,
  });
  const clock = { value: 0 },
    gust = { value: 0.065 };
  foliage.onBeforeCompile = (shader) => {
    shader.uniforms.treeTime = clock;
    shader.uniforms.breeze = gust;
    shader.vertexShader =
      'uniform float treeTime,breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=treeTime*1.45+position.y*.72+instanceMatrix[3].x;
      transformed.xz+=breeze*vec2(sin(phase)+.38*sin(phase*2.7+position.z),cos(phase*.74));
    `,
      );
  };
  const branches = [],
    twigs = [],
    tips = [];
  function limb(from, to, r1, r2) {
    const delta = to.clone().sub(from);
    const cylinder = new THREE.CylinderGeometry(r2, r1, delta.length() + r2, r1 > 0.12 ? 9 : 5, 1, true);
    cylinder.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), delta.normalize()));
    (r1 < 0.05 ? twigs : branches).push(cylinder.translate(...from.clone().lerp(to, 0.5).toArray()));
  }
  const fork = new V(0.11, 3.4, 0.08);
  limb(new V(), fork, 0.33, 0.22);
  limb(fork, new V(-0.26, 6.4, 0.13), 0.22, 0.12);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const elbow = new V(Math.cos(a) * 1.6, 5.3 + rand() * 2.4, Math.sin(a) * 1.6);
    limb(fork.clone().lerp(new V(-0.26, 6.4, 0.13), i * 0.13), elbow, 0.145, 0.08);
    for (let j = 0; j < 4; j++) {
      const b = a + rand() * 2.3 - 1.15;
      const end = elbow.clone().add(new V(Math.cos(b) * 1.25, 1.3 + rand() * 1.9, Math.sin(b) * 1.25));
      limb(elbow, end, 0.091, 0.04);
      for (let k = 0; k < 4; k++) {
        const c = b + rand() * 4 - 2;
        const tip = end.clone().add(new V(Math.cos(c) * 1.32, rand() * 2 - 0.25, Math.sin(c) * 1.32));
        limb(end, tip, 0.043, 0.012);
        tips.push(tip);
      }
    }
  }
  const trunk = mergeGeometries([...branches, ...twigs]);
  const branchIndices = branches.reduce((sum, part) => sum + part.index.count, 0);
  const woodBatch = instances(
    group,
    trunk,
    wood,
    trees.map((t) => t.slice(0, 5)),
  );
  // Reuse each tree transform at all three leaf densities.
  const levels = [5, 2, 1].map((density, level) => {
    const cards = [];
    for (const tip of tips) {
      for (let j = 0; j < density; j++) {
        const size = (1.55 + rand() * 0.95) * (1 + level * 0.28);
        const p = tip.clone().add(new V(rand() - 0.5, rand() - 0.5, rand() - 0.5));
        const card = new THREE.PlaneGeometry(size, size * 0.85);
        card
          .rotateX((rand() - 0.5) * 2.8)
          .rotateY(tau * rand())
          .rotateZ(rand() - 0.5)
          .translate(...p.toArray());
        const shade = (0.45 + rand() * 0.5) * Math.min(1, p.y / 10);
        const tone = new THREE.Color(shade, shade, shade);
        card.setAttribute('color', new THREE.Float32BufferAttribute(Array(4).fill(tone.toArray()).flat(), 3));
        cards.push(card);
      }
    }
    const batch = instances(group, mergeGeometries(cards), foliage, trees);
    batch.castShadow = level === 0;
    return batch;
  });
  return {
    update(time, distance, tier, raining) {
      clock.value = time;
      gust.value = raining ? 0.14 : 0.065;
      const lod = distance > 180 || tier === 'low' ? 2 : distance > 105 || tier === 'medium' ? 1 : 0;
      levels.forEach((m, i) => (m.visible = i === lod));
      trunk.setDrawRange(0, lod === 0 ? Infinity : branchIndices);
      woodBatch.castShadow = distance < 155;
    },
  };
}

export function buildLibraryGrounds(group, wettable, existing, avenue) {
  let seed = 39;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const sites = [
    [94, 1],
    [93, -11],
    [92, -24],
    [91, -37],
    [89, -49],
    [37, 0],
    [36, -15],
    [35, -30],
    [36, -45],
    [52, -55],
    [70, -55],
    [46, 28],
    [88, 28],
  ];
  for (const t of existing) {
    // 校园随机树点需避开敬文主入口与前场通道。
    if (t.x > 55 && t.x < 84 && t.z > 3 && t.z < 34) continue;
    if (sites.every(([x, z]) => Math.hypot(t.x - x, t.z - z) > 7)) sites.push([t.x, t.z]);
  }
  const tones = ['#ad874d', '#859652', '#83914e', '#a49746', '#6f884d', '#87984f'];
  const trees = sites.map(([x, z], i) => [
    x,
    0,
    z,
    tau * rand(),
    0.94 + rand() * 0.37,
    tones[i % tones.length],
  ]);
  const canopy = planeTrees(group, trees, rand);
  const detail = new THREE.Group();
  group.add(detail);
  const { lampMat, obstacles } = street(detail, trees, rand, wettable);
  const streetTrees = avenue.map(({ x, z, scale, type }, i) => [
    x,
    0,
    z,
    tau * rand(),
    scale * 0.7,
    type === 'autumn' ? '#b2844a' : type === 'willow' ? '#93a556' : ['#70864b', '#677a43', '#778f5a'][i % 3],
  ]);
  const grove = streetTrees.length && planeTrees(group, streetTrees, rand);
  let tier = 'high',
    rain = false;
  return {
    obstacles,
    setQuality(value) {
      tier = value;
    },
    setLightingPreset(key) {
      rain = key === 'dawn';
      lampMat.emissiveIntensity = ['dawn', 'dusk', 'apocalypse'].includes(key) ? 2.4 : 0;
    },
    update(elapsed, focus) {
      const dist = Math.hypot(focus.x - 66, focus.y || 0, focus.z + 21);
      detail.visible = dist < 190;
      canopy.update(elapsed, dist, tier, rain);
      if (grove) grove.update(elapsed, 190, tier, rain);
    },
  };
}

// 按世界坐标铺装，跨路段共享纹理比例。
export function localSurface(mat, kind) {
  // 保留宿主材质的云影和地表色差。
  const baseCompile = mat.onBeforeCompile;
  const baseKey = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => baseKey + '-jingwen-' + kind;
  mat.onBeforeCompile = (shader, renderer) => {
    baseCompile.call(mat, shader, renderer);
    const coord = 'varying vec2 siteXZ;\n';
    shader.vertexShader =
      coord +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec4 groundVertex=vec4(position,1.);
      #ifdef USE_INSTANCING
        groundVertex=instanceMatrix*groundVertex;
      #endif
      siteXZ=(modelMatrix*groundVertex).xz;
    `,
      );
    shader.fragmentShader =
      coord +
      `
      float siteHash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float siteNoise(vec2 p){
        vec2 c=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(siteHash(c),siteHash(c+vec2(1,0)),f.x),
          mix(siteHash(c+vec2(0,1)),siteHash(c+1.),f.x),f.y);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>

      float patches=siteNoise(siteXZ*.32)*.6+siteNoise(siteXZ*1.7)*.4;
      float chips=(siteHash(floor(siteXZ*73.))-.5)*(1.-smoothstep(.015,.13,length(fwidth(siteXZ))));
      ${
        kind === 'grass'
          ? `
        vec3 surface=mix(vec3(.074,.104,.04),vec3(.23,.29,.095),patches);
        surface*=.68+.55*siteNoise(siteXZ*12.)+.35*chips;
      `
          : kind === 'plaza'
            ? `
        vec2 st=siteXZ/vec2(1.08,.54);
        st.x+=.5*mod(floor(st.y),2.);
        vec2 seam=min(fract(st),1.-fract(st));
        vec2 aa=smoothstep(vec2(0),vec2(.012)+fwidth(st)*.55,seam);
        vec3 surface=vec3(.32,.295,.255)*(.72+.19*siteHash(floor(st))+.25*patches+.18*chips);
        surface*=mix(.63,1.,aa.x*aa.y);
      `
            : `
        vec3 surface=vec3(.098,.104,.109)*(.68+.49*patches+.55*chips);
        ${
          kind === 'main'
            ? `
          float junction=min(min(distance(siteXZ,vec2(30,16)),distance(siteXZ,vec2(102,18))),distance(siteXZ,vec2(100.5,-14.)));
          float stripe=1.-smoothstep(.009,.009+fwidth(vMapUv.x),abs(vMapUv.x-.5));
          stripe*=step(.53,fract(vMapUv.y*2.))*smoothstep(5.,5.3,junction);
          surface=mix(surface,vec3(.48,.44,.34),stripe);
        `
            : ''
        }
      `
      }
      diffuseColor.rgb=surface*diffuse;
    `,
      );
  };
  return mat;
}

// Small objects share primitive batches. Positions are scenic estimates, in metres.
function street(group, trees, rand, wettable) {
  const boxes = [],
    rods = [],
    hoops = [],
    shadows = [],
    leaves = [],
    lamps = [],
    bushes = [],
    obstacles = [];
  function place(list, x, y, z, w, h, d, color, angle = 0) {
    const m = new THREE.Matrix4().makeRotationY(angle);
    m.scale(new V(w, h, d));
    m.setPosition(x, y, z);
    list.push([m, color]);
  }
  function batch(geo, items, mat = new THREE.MeshStandardMaterial({ roughness: 0.75 })) {
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach(([matrix, tone], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(tone));
    });
    mesh.receiveShadow = mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  const box = (...args) => place(boxes, ...args);
  function tube(start, end, r, color) {
    const a = new V(...start),
      b = new V(...end),
      delta = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), delta.clone().normalize());
    rods.push([new THREE.Matrix4().compose(a.lerp(b, 0.5), q, new V(r, delta.length(), r)), color]);
  }
  const iron = '#374144',
    oak = '#89583a',
    stone = '#91887b';
  const shade = (x, y, z, w, d) => place(shadows, x, y, z, w, 1, d, '#241e1b');
  // Stone edging along both sides of the main street. Leave openings at crossings.
  const slope = 2 / 70;
  for (let i = 0; i < 59; i++) {
    const x = 37.5 + i,
      z = 16 + (x - 32) * slope;
    for (const side of [-1, 1]) {
      if (side < 0 && Math.abs(x - 68) < 5) continue;
      box(x, 0.158, z + side * 3.88, 0.986, 0.148, 0.21, i % 3 ? stone : '#aaa090', -Math.atan(slope));
      if (i % 12 === 3) {
        box(x, 0.146, z + side * 3.48, 0.72, 0.02, 0.34, iron, -Math.atan(slope));
        for (let k = -4; k <= 4; k++)
          box(x + k * 0.075, 0.16, z + side * 3.48, 0.029, 0.018, 0.32, '#73736a');
      }
    }
  }
  // Cut stone walk, separated from the asphalt. Main paving runs under it.
  const paving = localSurface(new THREE.MeshStandardMaterial({ roughness: 0.9 }), 'plaza');
  const walks = [];
  for (const side of [-1, 1]) {
    place(walks, 68, 0.131, 17.03 + side * 4.87, 58, 0.088, 1.78, '#e2ddd2', -Math.atan(slope));
  }
  // Side paths lead from the plaza to the lake.
  place(walks, 90.45, 0.074, -19, 2.25, 0.148, 56, '#ddd5c9', 0.062);
  place(walks, 41.82, 0.074, -19, 2.3, 0.148, 56, '#ddd5c9', 0.062);
  batch(new THREE.BoxGeometry(), walks, paving);
  wettable.push({
    mat: paving,
    kind: 'plaza',
    dryBump: null,
    dryRough: null,
    dryBumpScale: 0,
    dryRoughness: 0.9,
  });
  for (const [x, z] of [
    [51, 16.7],
    [87, 19.5],
  ]) {
    tube([x, 0.136, z], [x, 0.152, z], 0.42, '#45403a');
    for (let k = -3; k <= 3; k++) box(x + k * 0.09, 0.155, z, 0.022, 0.01, 0.57, '#69605a');
  }
  shade(68.4, 0.107, 8.85, 23, 6);
  for (const x of [63, 68.4, 73.8]) shade(x, 0.549, 5.2 - (x - 68.42) * 0.04, 12, 7.2);
  obstacles.push([58, 22.4, 0.65]);
  for (const x of [59.92, 65.42, 71.42, 76.92]) shade(x, 0.551, 8.1 - (x - 68.42) * 0.04, 2.5, 2.6);
  for (const [x, , z] of trees) {
    obstacles.push([x, z, 0.36]);
    const base = z > 25 ? 0.05 : 0;
    for (const side of [-1, 1]) {
      box(x + side * 0.99, base + 0.085, z, 0.16, 0.17, 2.14, stone);
      box(x, base + 0.085, z + side * 0.99, 1.82, 0.17, 0.16, stone);
    }
    box(x, base + 0.034, z, 1.84, 0.068, 1.84, '#55432e');
    shade(x, base + 0.074, z, 2, 2);
    for (let i = 0; i < 30; i++) {
      const a = rand() * tau,
        r = rand() * 1.4 + 0.5;
      place(
        leaves,
        x + Math.cos(a) * r,
        base + 0.081,
        z + Math.sin(a) * r,
        0.08 + rand() * 0.09,
        0.012,
        0.07,
        i % 2 ? '#956129' : '#be8a44',
        a,
      );
    }
  }
  for (let i = 0; i < 220; i++) {
    const x = 41 + rand() * 55,
      z = 9.25 + rand() * 2.7;
    if (Math.abs(x - 68) < 9) continue;
    place(leaves, x, 0.105, z, 0.105, 0.012, 0.073, i % 3 ? '#996535' : '#c39335', rand() * tau);
  }
  for (const x of [43, 83, 95]) {
    const z = 10.15;
    obstacles.push([x, z, 0.26]);
    tube([x, 0.09, z], [x, 5.2, z], 0.068, iron);
    tube([x, 0.09, z], [x, 0.72, z], 0.14, iron);
    for (const s of [-1, 1]) {
      tube([x, 4.57, z], [x + s * 0.48, 4.96, z], 0.04, iron);
      tube([x + s * 0.48, 4.96, z], [x + s * 0.48, 5.14, z], 0.075, iron);
      place(lamps, x + s * 0.48, 5.33, z, 0.215, 0.23, 0.215, '#f8e5c2');
    }
    shade(x, 0.105, z, 1.45, 1.45);
  }
  for (const x of [47, 87]) {
    const z = 9.35;
    obstacles.push([x, z, 0.9], [x + 1.85, z, 0.31]);
    for (let j = 0; j < 5; j++) {
      box(x, 0.58, z + (j - 2) * 0.106, 2.24, 0.064, 0.096, oak);
      if (j < 4) box(x, 0.73 + j * 0.115, z - 0.28, 2.24, 0.097, 0.058, oak);
    }
    for (const s of [-0.85, 0.85]) {
      box(x + s, 0.34, z, 0.092, 0.49, 0.45, iron);
      box(x + s, 0.86, z - 0.33, 0.082, 0.62, 0.08, iron);
    }
    box(x + 1.85, 0.57, z, 0.58, 0.92, 0.5, '#40534d');
    box(x + 1.85, 0.87, z + 0.255, 0.42, 0.17, 0.012, '#242726');
    box(x + 1.85, 1.06, z, 0.63, 0.09, 0.54, iron);
    shade(x, 0.104, z, 3.5, 1.9);
  }
  for (const x of [45, 86]) {
    for (let i = 0; i < 36; i++) {
      const s = 0.43 + rand() * 0.24;
      place(
        bushes,
        x + rand() * 5,
        0.32,
        6.3 + rand() * 0.42,
        s,
        s * 0.91,
        s,
        i % 2 ? '#597039' : '#425e31',
        rand() * tau,
      );
    }
  }
  // Bicycle racks and small electric bikes. Wheels are modelled in their own vertical planes.
  for (const [x0, z0] of [
    [51, 10.3],
    [79.7, 10.3],
  ]) {
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * 0.64,
        z = z0 + rand() * 0.35;
      const a = (i % 2 ? 0.25 : 0.36) + rand() * 0.2;
      const local = (p, h, d = 0) => [
        x + p * Math.sin(a) + d * Math.cos(a),
        h,
        z + p * Math.cos(a) - d * Math.sin(a),
      ];
      const paint = ['#416b78', '#9b4834', '#465050', '#af935c', '#5a6f60'][i];
      const pipe = (p, q, r = 0.025, c = paint) => tube(local(...p), local(...q), r, c);
      obstacles.push([x, z, 0.49]);
      for (const p of [-0.54, 0.54]) {
        const [X, Y, Z] = local(p, 0.43);
        place(hoops, X, Y, Z, 1, 1, 1, '#252a29', a + Math.PI / 2);
        place(hoops, X, Y, Z, 0.89, 0.89, 0.89, '#999f9d', a + Math.PI / 2);
        for (let j = 0; j < 6; j++)
          pipe(
            [p, 0.43],
            [p + 0.29 * Math.cos((j * tau) / 6), 0.43 + 0.29 * Math.sin((j * tau) / 6)],
            0.006,
            '#979993',
          );
      }
      pipe([-0.54, 0.43], [-0.17, 1]);
      pipe([-0.54, 0.43], [0, 0.41]);
      pipe([0, 0.41], [-0.17, 1]);
      pipe([-0.17, 0.94], [0.38, 0.92]);
      pipe([0, 0.41], [0.38, 0.92]);
      pipe([0.54, 0.43], [0.32, 1.15], 0.027, iron);
      pipe([0.32, 1.15, -0.27], [0.32, 1.15, 0.27], 0.024, iron);
      box(...local(-0.2, 1.01), 0.2, 0.085, 0.28, iron, a);
      if (i % 2) {
        box(...local(-0.06, 0.61), 0.28, 0.41, 0.41, paint, a);
        box(...local(0.45, 1.07), 0.41, 0.23, 0.28, iron, a);
        box(...local(0.45, 1.19), 0.34, 0.02, 0.22, '#232323', a);
      }
      shade(x, 0.103, z, 1.2, 2.4);
    }
  }
  const board = canvasMap(512, (ctx, n) => {
    ctx.fillStyle = '#244c48';
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = '#f5e6be';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('敬文图书馆    公告栏', 40, 72);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ['#efebda', '#dcd9c8', '#e9e5db'][i];
      ctx.fillRect(18 + i * 164, 110, 148, 365);
      ctx.fillStyle = '#405558';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(['入馆须知', '阅读推广', '文明校园'][i], 43 + i * 164, 159);
      for (let j = 0; j < 19; j++) ctx.fillRect(32 + i * 164, 190 + j * 13, 88 + rand() * 31, 3);
    }
  });
  const signs = [];
  for (const x of [55.8, 91.1]) {
    const z = 9.24;
    obstacles.push([x, z, 0.95]);
    for (const d of [-1.06, 1.06]) box(x + d, 1.34, z, 0.11, 2.54, 0.11, iron);
    box(x, 1.74, z, 2.34, 1.36, 0.114, iron);
    box(x, 2.52, z, 2.57, 0.1, 0.49, '#344747');
    place(signs, x, 1.74, z + 0.063, 2.2, 1.25, 1, 'white');
  }
  batch(new THREE.PlaneGeometry(), signs, new THREE.MeshStandardMaterial({ map: board }));
  batch(new THREE.BoxGeometry(), boxes);
  batch(new THREE.CylinderGeometry(1, 1, 1, 9), rods);
  batch(new THREE.TorusGeometry(0.31, 0.024, 5, 22), hoops);
  batch(new THREE.IcosahedronGeometry(1, 1), bushes);
  batch(new THREE.CircleGeometry(0.5, 6).rotateX(-Math.PI / 2), leaves).castShadow = false;
  const lampMat = new THREE.MeshStandardMaterial({ emissive: '#ffce89' });
  batch(new THREE.SphereGeometry(1, 12, 8), lamps, lampMat);
  const occlusion = canvasMap(128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, '#ffffffcc');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
  const contact = batch(
    new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    shadows,
    new THREE.MeshBasicMaterial({ map: occlusion, transparent: true, opacity: 0.56, depthWrite: false }),
  );
  contact.castShadow = false;
  return { lampMat, obstacles };
}
