// Run with a local static server at 127.0.0.1:8719. No gameplay or save writes.
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const dir = import.meta.dirname;
const read = async (name) => JSON.parse(await readFile(dir + '/' + name + '.json', 'utf8'));
const manifest = await read('build_manifest');
const assets = (await read('asset_registry')).filter((a) => a.campus === 'shouxi' && a.id !== 'yzu/37f700e4');
assert.equal(assets.length, 73);
const errors = [];
const results = {};
await mkdir(dir + '/checks', { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=gl', '--ignore-gpu-blocklist'],
});
try {
  for (const fallback of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
    const blocked = new Set();
    const failures = new Set();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (fallback && text.includes('net::ERR_FAILED')) return;
      const failed = fallback && assets.find((a) => text.startsWith(a.name + ' 加载失败，保留原建筑'));
      if (failed) failures.add(failed.id);
      else errors.push(text);
    });
    if (fallback)
      await page.route('**/*.glb', (route) => {
        const path = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
        if (!assets.some((a) => manifest[a.id].model === path)) return route.continue();
        blocked.add(path);
        return route.abort();
      });
    await page.route('**/toy-sdk.js', (r) => r.fulfill({ status: 204 }));
    await page.route('**/src/main.js', async (route) => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace('activeCampus = campus;', 'activeCampus = campus; window.site={campus,sceneApi,controls};')
        .replace('activeControls.update(dt);', 'activeControls.update(dt); window.place?.(sceneApi.camera);');
      await route.fulfill({ response, body });
    });
    await page.goto('http://127.0.0.1:8719/?campus=shouxi');
    await page.waitForFunction(() => !!window.site);
    await page.evaluate(() => site.sceneApi.setTimeOfDay('afternoon'));
    for (const { id, name } of assets) {
      const { model, sha256, entry } = manifest[id];
      const result = (results[id] ??= { name, sha256, entry });
      const shed = name.endsWith('车棚');
      await page.evaluate((id) => {
        const { x, y, z } = site.campus.buildingRecords.get(id).meta.center;
        window.place = (camera) => {
          camera.position.set(x, y + 28, z + 20);
          camera.lookAt(x, y, z);
        };
      }, id);
      try {
        if (fallback) {
          const deadline = Date.now() + 8000;
          while (!failures.has(id) && Date.now() < deadline) await page.waitForTimeout(50);
          const proxy = await page.evaluate(
            async ({ id, entry }) => {
              await new Promise(requestAnimationFrame);
              const { campus } = site;
              const rec = campus.buildingRecords.get(id);
              if (['yzu/a02ffa7c', 'yzu/0fdf3092'].includes(id)) {
                const [x, z, nx, nz] = entry;
                if (campus.life.isWalkable(x + 2 * nx, z + 2 * nz, 0.85, false)) return false;
              }
              return (
                rec.group.visible &&
                rec.highlightMeshes.length > 0 &&
                rec.highlightMeshes.every(
                  (m) =>
                    campus.pickables.includes(m) &&
                    campus.obstacleMeshes.includes(m) &&
                    m.userData.pickMeta?.id === id,
                )
              );
            },
            { id, entry },
          );
          result.fallback = !!(blocked.has(model) && failures.has(id) && proxy);
          continue;
        }
        await page.waitForFunction((id) => !site.campus.buildingRecords.get(id).group.visible, id, {
          timeout: 10000,
        });
        Object.assign(
          result,
          await page.evaluate(
            async ({ id, entry, shed }) => {
              const { Raycaster, Vector3 } = await import('/vendor/three.module.js');
              const { campus, sceneApi } = site;
              const {
                highlightMeshes: meshes,
                meta: { center },
              } = campus.buildingRecords.get(id);
              const frame = () => new Promise(requestAnimationFrame);
              await frame();
              const checks = {};
              const ray = new Raycaster();
              if (entry) {
                const [x, z, nx, nz] = entry;
                site.controls.walkNear(campus.buildingRecords.get(id).meta);
                const start = sceneApi.camera.position;
                checks.walkDistance = Math.hypot(start.x - x, start.z - z);
                checks.walkNear =
                  Math.abs(checks.walkDistance - 3) < 0.1 &&
                  campus.life.isWalkable(start.x, start.z, 0.85, false);
                const walk = (d) => campus.life.isWalkable(x + d * nx, z + d * nz, 0.85, false);
                // Match the controller radius. Test the complete last two metres at 10 cm intervals.
                checks.blockedAt = Array.from({ length: 21 }, (_, i) => (30 - i) / 10).filter(
                  (d) => !walk(d),
                );
                checks.approach = !checks.blockedAt.length;
                checks.combatAccess = campus.life.isWalkable(x + nx, z + nz, 0.85, true);
                if (id === 'yzu/a02ffa7c') {
                  checks.columns = [-7.5, -2.5, 2.5, 7.5].every(
                    (dx) =>
                      !campus.life.isWalkable(x + nx * 1.82 + dx * nz, z + nz * 1.82 - dx * nx, 0.85, false),
                  );
                  checks.arch = [45, 104].every((x) => campus.life.isWalkable(x, 90, 0.85, false));
                }
                const offset = { 'yzu/cd72efe9': 2.47, 'yzu/a504161d': 2.03, 'yzu/e8ed1f79': 1.96 }[id];
                if (offset) {
                  checks.columns = [-offset, offset].every((dx) =>
                    !campus.life.isWalkable(x + dx * nz + 1.08 * nx, z - dx * nx + 1.08 * nz, 0.85, false),
                  );
                }
                if (id === 'yzu/dabf85dc') {
                  const at = (u, v) => [x + u * nz + v * nx, z - u * nx + v * nz];
                  checks.stairSamples = Array.from({ length: 20 }, (_, i) => {
                    const p = at(-11 + (i + 0.5) * 0.3, 1.4);
                    return [campus.life.getGroundY(...p), campus.life.isWalkable(...p, 0.85, false)];
                  });
                  checks.stairs =
                    checks.stairSamples.every(
                      ([y, clear], i) => clear && Math.abs(y - 0.12 - (i + 1) * 0.18) < 0.01,
                    ) &&
                    !campus.life.isWalkable(...at(-6, 2.3), 0.85, false) &&
                    Math.abs(campus.life.getGroundY(...at(-4, 1.4)) - 3.72) < 0.01;
                }
                if (id === 'yzu/8ced158e') {
                  checks.stairSamples = Array.from({ length: 18 }, (_, i) => {
                    const x = 203.68 + (i + 0.5) * 0.28,
                      z = -39.9;
                    return [campus.life.getGroundY(x, z), campus.life.isWalkable(x, z, 0.85, false)];
                  });
                  checks.stairs = checks.stairSamples.every(
                    ([y, clear], i) => clear && Math.abs(y - (i + 1) * 0.2) < 0.03,
                  );
                }
                checks.wall = !walk(-0.25) && !walk(0);
                ray.set(new Vector3(x + nx, 1.6, z + nz), new Vector3(-nx, 0, -nz));
              } else if (shed) {
                ray.set(new Vector3(center.x, 30, center.z), new Vector3(0, -1, 0));
                checks.open = campus.life.isWalkable(center.x, center.z, 0.85, false);
              } else return { entryMissing: true };
              const pick = ray.intersectObjects(campus.pickables, false)[0];
              checks.pick = meshes.includes(pick?.object) && pick.object.userData.pickMeta?.id === id;
              checks.obstacle =
                checks.pick && pick.object === ray.intersectObjects(campus.obstacleMeshes, false)[0]?.object;
              if (!shed) {
                const glass = meshes.find((m) => m.material.name === 'Glass')?.material;
                checks.day = glass?.emissiveIntensity;
                sceneApi.setTimeOfDay('apocalypse');
                await frame();
                checks.night = glass?.emissiveIntensity;
                sceneApi.setTimeOfDay('afternoon');
                await frame();
                checks.lighting =
                  !!glass && checks.night > checks.day && glass.emissiveIntensity === checks.day;
              }
              return checks;
            },
            { id, entry, shed },
          ),
        );
      } catch (error) {
        errors.push(id + ' ' + error.message);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
for (const [id, r] of Object.entries(results)) {
  const required = [
    'fallback',
    ...(['yzu/cd72efe9', 'yzu/a504161d', 'yzu/e8ed1f79'].includes(id) ? ['columns'] : []),
    ...(id === 'yzu/a02ffa7c' ? ['columns', 'arch'] : []),
    ...(['yzu/8ced158e', 'yzu/dabf85dc'].includes(id) ? ['stairs'] : []),
    'pick',
    'obstacle',
    ...(r.name.endsWith('车棚') ? ['open'] : ['wall', 'approach', 'lighting', 'walkNear']),
  ];
  r.failed = required.filter((k) => !r[k]);
  if (r.failed.length) console.log(id, r.name, r.failed, r.blockedAt);
}
await writeFile(dir + '/checks/accept.json', JSON.stringify({ results, errors }, null, 2) + '\n');
assert.deepEqual(errors, []);
assert.ok(
  Object.values(results).every((r) => !r.failed.length),
  'See checks/accept.json',
);
