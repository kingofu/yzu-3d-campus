import { chromium } from 'playwright';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const read = async (file) => JSON.parse(await readFile(import.meta.dirname + '/' + file, 'utf8'));
const manifest = await read('build_manifest.json');
const assets = new Map((await read('asset_registry.json')).map((a) => [a.id, a]));
const out = import.meta.dirname + '/checks/';
await mkdir(out, { recursive: true });
const results = {};
const errors = [];
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=gl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/toy-sdk.js', (r) => r.fulfill({ status: 204 }));
  await page.route('**/src/main.js', async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace('activeCampus = campus;', 'activeCampus = campus; window.site={campus,controls,sceneApi};')
      .replace('activeControls.update(dt);', 'activeControls.update(dt); window.place?.(sceneApi.camera);');
    await route.fulfill({ response, body });
  });
  let campus;
  for (const [id, model] of Object.entries(manifest)) {
    if (id === 'yzu/37f700e4' || !model.model) continue;
    const a = assets.get(id);
    if (campus !== a.campus) {
      campus = a.campus;
      await page.goto('http://127.0.0.1:8719/?campus=' + campus);
      await page.waitForFunction(() => !!window.site);
      await page.addStyleTag({ content: 'body > :not(#场景容器){display:none!important}' });
      await page.evaluate(() => {
        site.campus.setLabelsVisible(false);
        site.controls.setMode('walk');
        site.sceneApi.setTimeOfDay('afternoon');
      });
    }
    const [xs, zs] = [0, 1].map((i) => a.footprint.map((p) => p[i]));
    const mid = (values) => (Math.min(...values) + Math.max(...values)) / 2;
    const x = mid(xs),
      z = mid(zs);
    const radius = Math.max(...a.footprint.map(([u, v]) => Math.hypot(u - x, v - z)));
    const d = Math.min(76, Math.max(20, 1.88 * radius, 1.75 * a.height));
    // 藤花馆避开树冠，食堂从西侧道路拍摄，避免被南楼遮挡。
    const [dx, dz] =
      id === 'yzu/63e810b8' ? [-0.42, 0.76] : id === 'yzu/dabf85dc' ? [-0.87, 0.39] : [0.24, 0.92];
    const view = [[x + d * dx, a.height + d * 0.31, z + d * dz], [x, a.height * 0.45, z], 63];
    if (a.name.includes('公寓') || a.name.includes('宿舍')) {
      view[0] = [x + d * 0.16, a.height + d * 0.59, z + d * 0.63];
      view[2] = 69;
    }
    // 附属小楼周围的高楼会挡住水平射线，改用俯视斜拍。
    if (['yzu/36f2979d', 'yzu/ba5bbf5d', 'yzu/b6684435', 'yzu/c0c2d30a'].includes(id)) {
      view[0] = [x + d * 0.12, a.height + d * 0.86, z + d * 0.26];
    }
    const result = (results[id] = { view, sha256: model.sha256 });
    try {
      await page.evaluate(([pos, target, fov]) => {
        window.place = (cam) => {
          cam.position.set(...pos);
          cam.lookAt(...target);
          cam.fov = fov;
          cam.updateProjectionMatrix();
        };
      }, view);
      await page.waitForFunction((id) => site.campus.buildingRecords.get(id)?.group.visible === false, id, {
        timeout: 12000,
      });
      Object.assign(
        result,
        await page.evaluate(async (id) => {
          const { Raycaster } = await import('/vendor/three.module.js');
          for (let i = 0; i < 12; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
          const { campus, sceneApi } = site;
          const record = campus.buildingRecords.get(id);
          const meshes = record.highlightMeshes;
          const ray = new Raycaster();
          const check = {
            hidden: record.group.visible === false,
            meshes: meshes.length,
            listed: meshes.every(
              (m) =>
                campus.pickables.includes(m) &&
                campus.obstacleMeshes.includes(m) &&
                m.userData.pickMeta?.id === id,
            ),
            hit: false,
          };
          record.group.traverse((m) => {
            if (campus.obstacleMeshes.includes(m) || campus.pickables.includes(m)) check.listed = false;
          });
          for (const y of [0, 0.15, -0.15, 0.3, -0.3]) {
            for (const x of [0, -0.2, 0.2, -0.4, 0.4]) {
              ray.setFromCamera({ x, y }, sceneApi.camera);
              const picked = ray.intersectObjects(campus.pickables, false)[0]?.object;
              if (!meshes.includes(picked)) continue;
              check.hit = picked === ray.intersectObjects(campus.obstacleMeshes, false)[0]?.object;
              check.ndc = [x, y];
              return check;
            }
          }
          return check;
        }, id),
      );
      await page.screenshot({ path: out + id.replace(/^(?:yzu|25d)\//, '') + '.jpg', quality: 92 });
      if (model.entry) {
        result.entryView = await page.evaluate(async ([x, z, nx, nz]) => {
          const clear = (d) => site.campus.life.isWalkable(x + nx * d, z + nz * d, 0.85, false);
          let distance = 3;
          while (distance < 7 && clear(distance + 0.25)) distance += 0.25;
          window.place = (cam) => {
            cam.position.set(x + nx * distance, 1.85, z + nz * distance);
            cam.lookAt(x, 1.85 + distance * 0.22, z);
            cam.fov = distance < 5 ? 76 : 61;
            cam.updateProjectionMatrix();
          };
          for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
          return distance;
        }, model.entry);
        await page.screenshot({ path: out + id.split('/').at(-1) + '-entry.jpg', quality: 87 });
      }
      const detail = {
        'yzu/ec1a0969': ['corner', [287, 4.5, 39], [280, 6.3, 30], 48],
        'yzu/dabf85dc': ['stairs', [-163, 2.2, 66], [-173, 2.7, 59], 51],
        'yzu/8ced158e': ['stairs', [198, 2, -28], [207, 2.9, -40], 51],
      }[id];
      if (detail) {
        const [label, ...view] = detail;
        result[label + 'View'] = view;
        await page.evaluate(async ([pos, target, fov]) => {
          window.place = cam => {
            cam.position.set(...pos);
            cam.lookAt(...target);
            cam.fov = fov;
            cam.updateProjectionMatrix();
          };
          for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
        }, view);
        await page.screenshot({ path: out + id.split('/').at(-1) + '-' + label + '.jpg', quality: 91 });
      }
      await page.evaluate(async ([pos, target, fov]) => {
        site.sceneApi.setTimeOfDay('apocalypse');
        window.place = (cam) => {
          cam.position.set(...pos);
          cam.lookAt(...target);
          cam.fov = fov;
          cam.updateProjectionMatrix();
        };
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      }, view);
      await page.screenshot({ path: out + id.split('/').at(-1) + '-night.jpg', quality: 81 });
      await page.evaluate(() => site.sceneApi.setTimeOfDay('afternoon'));
      assert.ok(result.hidden && result.meshes > 0 && result.listed && result.hit, JSON.stringify(result));
      console.log(id, a.name, result.meshes);
    } catch (error) {
      errors.push(id + ' ' + error.message);
      console.error(errors.at(-1));
    }
  }
  assert.ok(Object.keys(results).length, 'No models to test');
  // 确认远景释放后同一栋楼能再次进入近景。
  const last = Object.keys(results).at(-1);
  await page.evaluate(() => {
    window.place = (camera) => camera.position.set(0, 700, 0);
  });
  await page.waitForFunction((id) => site.campus.buildingRecords.get(id).group.visible, last);
  await page.evaluate(([pos, target]) => {
    window.place = (cam) => {
      cam.position.set(...pos);
      cam.lookAt(...target);
    };
  }, results[last].view);
  await page.waitForFunction((id) => !site.campus.buildingRecords.get(id).group.visible, last);
  results[last].lodReturn = true;
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  if (Object.keys(results).length)
    await writeFile(out + 'run.json', JSON.stringify({ results, errors }, null, 2) + '\n');
}
