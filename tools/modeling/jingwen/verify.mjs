// Run against the local static site. Only the Playwright page sees the inspection handle.
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

await mkdir(import.meta.dirname + '/web', { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=gl', '--ignore-gpu-blocklist'],
});
const base = 'http://127.0.0.1:8719';
const id = 'yzu/37f700e4';
const out = import.meta.dirname + '/web/';
const results = {};
try {
  for (const mode of ['detail', 'fallback']) {
    const page = await browser.newPage({ viewport: { width: 1080, height: 720 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.log(mode, m.text());
        errors.push(m.text());
      }
    });
    await page.route('**/toy-sdk.js', (route) => route.fulfill({ status: 204 }));
    await page.route('**/src/main.js', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        'activeCampus = campus;',
        'activeCampus = campus; window.inspectCampus = {campus, controls, sceneApi};',
      );
      await route.fulfill({ response, body });
    });
    if (mode === 'fallback') await page.route('**/jingwen.glb', (r) => r.abort());
    await page.goto(base + '/?campus=shouxi');
    await page.waitForFunction(() => !!window.inspectCampus);
    const stats = await page.evaluate((id) => {
      const { campus, controls, sceneApi } = window.inspectCampus;
      const rec = campus.buildingRecords.get(id);
      const { renderer } = sceneApi;
      const gl = renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      window.rec = rec;
      window.frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      return {
        readyMs: Math.round(performance.now()),
        gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        buildings: campus.buildingRecords.size,
        collisions: [
          [66, -21],
          [68, 12],
          [69, 19],
          [91, -20],
        ].map(([x, z]) => campus.life.isWalkable(x, z, 0.85)),
        initialFar: rec.group.visible,
        mode: controls.getMode(),
      };
    }, id);
    results[mode] = stats;
    console.log(mode, stats);
    assert.equal(stats.buildings, 74);
    assert.equal(stats.initialFar, true);
    assert.deepEqual(stats.collisions.slice(0, 3), [false, false, true]);
    const shot = async (name) => {
      await page.evaluate(async () => {
        await frame();
        await frame();
      });
      await page.screenshot({ path: out + name + '.png' });
      console.log(name);
    };
    if (!(await page.locator('#导航抽屉').evaluate(el => el.classList.contains('已收起')))) {
      await page.locator('#切换导航').click();
    }
    async function toggleLabels() {
      await page.locator('#更多菜单钮').click();
      await page.locator('#切换铭牌').click();
      await page.locator('#更多菜单钮').click();
    }
    await toggleLabels();
    const failed =
      mode === 'fallback' &&
      page.waitForEvent('console', { predicate: (m) => m.text().includes('精模加载失败') });
    await page.evaluate(() => {
      window.approachStart = performance.now();
      inspectCampus.controls.flyTo([113, 32, 48], [66, 9, -17], 1);
    });
    if (mode === 'detail') await page.waitForFunction(() => !rec.group.visible);
    else if (failed) await failed;
    if (mode === 'detail')
      stats.approachMs = await page.evaluate(() => Math.round(performance.now() - approachStart));
    await shot(mode);
    Object.assign(
      stats,
      await page.evaluate(async () => {
        const resource = performance.getEntriesByType('resource').find((e) => e.name.endsWith('jingwen.glb'));
        const times = [];
        let last = await frame();
        for (let i = 0; i < 60; i++) {
          const now = await frame();
          times.push(+(now - last).toFixed(2));
          last = now;
        }
        const textures = new Set();
        let triangles = 0;
        for (const m of rec.highlightMeshes) {
          triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
          for (const t of Object.values(m.material)) if (t?.isTexture && t.image?.width) textures.add(t);
        }
        return {
          frameMs: times,
          glbMs: resource && Math.round(resource.duration),
          glbBytes: resource?.decodedBodySize,
          pickMeshes: rec.highlightMeshes.length,
          pickTriangles: triangles,
          textures: textures.size,
          fallback: rec.group.visible,
        };
      }),
    );
    stats.meanFrameMs = +(stats.frameMs.reduce((a, b) => a + b) / stats.frameMs.length).toFixed(2);
    assert.equal(stats.fallback, mode !== 'detail');
    if (mode === 'detail') {
      assert.ok(stats.textures >= 15);
      await toggleLabels();
      await shot('label');
      await toggleLabels();
      await page.evaluate(() => inspectCampus.controls.flyTo([74, 16, 47], [67, 8, 3], 1));
      await shot('close');
      await page.mouse.click(540, 360);
      await page.locator('#详情标题').waitFor();
      assert.match(await page.locator('#详情标题').innerText(), /敬文图书馆/);
      await page.locator('#详情漫步').click();
      await page.waitForFunction(() => inspectCampus.controls.getMode() === 'walk');
      await page.screenshot({ path: out + 'selected.png' });
      await page.locator('#关闭详情').click();
      await page.mouse.move(20, 20);
      await page.evaluate(() => {
        inspectCampus.controls.teleportTo(69, 21);
        inspectCampus.controls.lookAtPoint(68, 4.1, 7);
      });
      await shot('walk');
      await page.keyboard.down('w');
      await page.waitForFunction(() => inspectCampus.sceneApi.camera.position.z < 6.4);
      console.log('Moving toward entrance');
      await page.evaluate(async () => {
        for (let i = 0; i < 20; i++) await frame();
      });
      await page.keyboard.up('w');
      stats.wallStopZ = await page.evaluate(() => inspectCampus.sceneApi.camera.position.z);
      console.log('wall', stats.wallStopZ);
      assert.ok(stats.wallStopZ > 4.9 && stats.wallStopZ < 6.4);
      stats.entrance = await page.evaluate(async () => {
        const { Raycaster, Vector3 } = await import('/vendor/three.module.js');
        const ray = new Raycaster(new Vector3(68, 2, 14), new Vector3(0, 0, -1));
        const hit = ray.intersectObjects(inspectCampus.campus.obstacleMeshes, false)[0];
        const { life } = inspectCampus.campus;
        const heights = [10.5, 9.8, 9.4, 9, 8, 6].map((z) => life.getGroundY(68.42, z));
        return {
          heights,
          rayZ: hit.point.z,
          ramp: life.getGroundY(76.7, 9.737),
          door: life.isWalkable(68.42, 4.5, 0.85),
          pier: life.isWalkable(71.42, 8, 0.85),
          clear: life.isWalkable(68.42, 8, 0.85),
          eye: inspectCampus.sceneApi.camera.position.y,
        };
      });
      const { heights, door, pier, clear, eye } = stats.entrance;
      console.log(stats.entrance);
      assert.ok(stats.entrance.rayZ > 3 && stats.entrance.rayZ < 4.5);
      assert.ok(Math.abs(stats.entrance.ramp - 0.32) < 0.01);
      assert.deepEqual([door, pier, clear], [false, false, true]);
      assert.deepEqual(
        heights.map((h) => Math.round(h * 1000)),
        [120, 245, 395, 545, 545, 545],
      );
      assert.ok(Math.abs(eye - 2.625) < 0.08);
      await page.evaluate(() => inspectCampus.controls.lookAtPoint(68.3, 2.1, 4));
      await shot('door');
      await page.evaluate(() => {
        const { controls, sceneApi } = inspectCampus;
        controls.flyTo([74, 12, 42], [67, 8, 3], 1);
        sceneApi.setTimeOfDay('dusk');
      });
      await shot('dusk');
      await page.evaluate(() => {
        inspectCampus.sceneApi.setTimeOfDay('afternoon');
        inspectCampus.controls.flyTo([77, 96, -2], [66, 0, -21], 1);
      });
      await shot('plan');
      await page.evaluate(() => inspectCampus.controls.flyTo([220, 300, 320], [65, 0, -20], 1));
      await page.waitForFunction(() => rec.group.visible);
      await page.evaluate(() => inspectCampus.controls.flyTo([89, 76, 31], [66, 0, -21], 1));
      await page.waitForFunction(() => !rec.group.visible);
      stats.lodReturn = true;
      stats.modes = [];
      for (const button of ['末日模式', '鸟瞰模式', '凌晨模式', '部署凌晨行动', '鸟瞰模式']) {
        await page.evaluate((button) => document.getElementById(button).click(), button);
        stats.modes.push(
          await page.evaluate(async () => {
            await frame();
            return inspectCampus.controls.getMode();
          }),
        );
      }
      assert.deepEqual(stats.modes, ['fps', 'orbit', 'orbit', 'raid', 'orbit']);
      await page.selectOption('.校区切换:visible', 'hehuachi');
      await page.waitForFunction(() => inspectCampus.campus.buildingRecords.size === 22);
      await page.selectOption('.校区切换:visible', 'shouxi');
      await page.waitForFunction(() => inspectCampus.campus.buildingRecords.size === 74);
      await page.evaluate(() => inspectCampus.controls.flyTo([95, 30, 54], [66, 6, -15], 1));
      await page.waitForFunction(
        () => !inspectCampus.campus.buildingRecords.get('yzu/37f700e4').group.visible,
      );
      stats.switchCampus = true;
      assert.deepEqual(errors, []);
    } else if (mode === 'fallback') {
      assert.equal(await page.evaluate(() => inspectCampus.campus.life.isWalkable(68, 12, 0.85)), false);
      assert.ok(errors.some((e) => e.includes('精模加载失败')));
      assert.ok(errors.every((e) => e.includes('精模加载失败') || e.includes('net::ERR_FAILED')));
    } else assert.deepEqual(errors, []);
    stats.errors = errors;
    console.log(mode, 'checked');
    await page.close();
    await writeFile(out + 'performance.json', JSON.stringify(results, null, 2) + '\n');
  }
} finally {
  await browser.close();
}
