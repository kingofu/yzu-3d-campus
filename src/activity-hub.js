// 校园玩法总览、3D 活动光柱与急送/救援 HUD 控制模块
import * as THREE from 'three';
import { COLLEGE_GAMES, getCollegeGamesForCampus } from './college_games_data.js';
import {
  CAMPUS_UPGRADES,
  buyCampusUpgrade,
  exchangePointsToDawnCredits,
  getCampusPerks,
  getCampusRankInfo,
  getDailyChallenges,
  loadCampusCard,
  onCampusCardChange,
} from './campus-progress.js';
import { loadDawnStash } from './dawn-data.js';

function escHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createActivityHub({
  parentGroup,
  campusId,
  campusName,
  campus,
  controls,
  ebikes = null,
  passport = null,
  getDelivery = () => null,
  getRescue = () => null,
  onStartDelivery = null,
  onStartRescue = null,
  onOpenDisasterPanel = null,
  onOpenCollegeGame = null,
  onStartFps = null,
  onOpenDawnPrep = null,
  onStartRace = null,
  onQuickRide = null,
  onWalkToMeta = null,
  onPerksChanged = null,
  onToast = null,
  onBeforeOpenHub = null,
  signal = null,
}) {
  const on = (el, ev, fn) => {
    if (!el) return;
    el.addEventListener(ev, fn, signal ? { signal } : undefined);
  };

  // --- 1. 3D 校园活动地标光柱层（学院小游戏地面光圈 + 可接微委托金色菱标） ---
  const beaconGroup = new THREE.Group();
  beaconGroup.name = '校园活动指引光柱';
  parentGroup.add(beaconGroup);

  const diamondGeo = new THREE.OctahedronGeometry(1.15, 0);
  const ringGeo = new THREE.RingGeometry(2.0, 2.75, 22);
  ringGeo.rotateX(-Math.PI / 2);
  const collegeRingMat = new THREE.MeshBasicMaterial({
    color: '#2dd4bf',
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const questMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#d97706',
    emissiveIntensity: 0.85,
    roughness: 0.26,
  });

  const campusGames = getCollegeGamesForCampus(campusId);

  function findBuildingMetaForGame(game) {
    const dir = campus?.directory || [];
    const kws = game.matchBuildings || game.buildings || [];
    for (const item of dir) {
      if (!item?.center || item.kind !== 'building') continue;
      if (kws.some((kw) => item.name?.includes(kw))) return item;
    }
    return null;
  }

  for (const game of campusGames) {
    const meta = findBuildingMetaForGame(game);
    if (!meta?.center) continue;
    const g = new THREE.Group();
    const groundY = campus?.life?.getGroundY?.(meta.center.x, meta.center.z) ?? 0.14;
    const ring = new THREE.Mesh(ringGeo, collegeRingMat);
    ring.position.y = groundY + 0.15;
    ring.scale.setScalar(Math.min(3.4, Math.max(1.4, (meta.span || 24) / 16)));
    g.position.set(meta.center.x, 0, meta.center.z);
    g.add(ring);
    beaconGroup.add(g);
  }

  // 为所有固定微委托 NPC 顶部添加可识别的金色感叹菱标（未接取时显示）
  const questNpcBeacons = [];
  if (campus?.life?.pedestrians) {
    for (const ped of campus.life.pedestrians.values()) {
      if (!ped?.isFixed || !ped?.meta?.questId) continue;
      const g = new THREE.Group();
      const gem = new THREE.Mesh(diamondGeo, questMat);
      gem.scale.setScalar(0.46); // 估算：NPC 头顶 2.8m 处小型菱标
      const px = ped.model.root.position.x;
      const pz = ped.model.root.position.z;
      const py = ped.model.root.position.y;
      g.position.set(px, py + 3.05, pz);
      g.add(gem);
      beaconGroup.add(g);
      questNpcBeacons.push({ questId: ped.meta.questId, group: g, gem, ped });
    }
  }

  function syncCollegeBeaconStates() {
    // 楼顶悬浮菱形已移除，学院光柱不再有清关配色状态
  }

  function updateBeacons(elapsed) {
    const mode = controls.getMode();
    const busy = mode === 'fps' || mode === 'raid' || Boolean(getDelivery?.()?.isActive?.()) || Boolean(getRescue?.()?.isActive?.());
    const hidden = busy || document.body.classList.contains('纯粹观景模式');
    beaconGroup.visible = !hidden;
    if (hidden) return;
    const quests = campus?.life?.getQuests?.() || [];
    const qMap = new Map(quests.map((q) => [q.id, q]));
    for (let i = 0; i < questNpcBeacons.length; i += 1) {
      const qb = questNpcBeacons[i];
      const q = qMap.get(qb.questId);
      const show = Boolean(q && q.status === 'available' && qb.ped?.model?.root?.visible);
      qb.group.visible = show;
      if (show) {
        const p = qb.ped.model.root.position;
        qb.group.position.set(p.x, p.y + 3.05 + Math.sin(elapsed * 3.2 + i) * 0.22, p.z);
        qb.gem.rotation.y = elapsed * 2.2;
      }
    }
  }

  // --- 2. 顶部按钮、玩法总览抽屉与实时活动 HUD ---
  const hubOpenBtn = document.getElementById('打开玩法中心');
  const hubPointsBadge = document.getElementById('顶部积分角标');

  const hubPanel = document.getElementById('玩法中心面板');
  const hubPanelBadgeEl = document.getElementById('玩法面板角标');
  const hubCloseBtn = document.getElementById('关闭玩法中心');
  const hubTabsEl = document.getElementById('玩法中心页签');
  const hubContentEl = document.getElementById('玩法中心内容');

  const deliveryHudEl = document.getElementById('急送状态条');
  const deliveryTimeEl = document.getElementById('急送倒计时');
  const deliveryOrdersEl = document.getElementById('急送单数');
  const deliveryComboEl = document.getElementById('急送连击');
  const deliveryScoreEl = document.getElementById('急送积分');
  const deliveryTargetEl = document.getElementById('急送目标');
  const deliveryDistEl = document.getElementById('急送距离');
  const deliveryStopBtn = document.getElementById('结束急送');

  const rescueHudEl = document.getElementById('救援状态条');
  const rescueTitleEl = document.getElementById('救援灾害名');
  const rescueTimeEl = document.getElementById('救援倒计时');
  const rescueCountEl = document.getElementById('救援人数');
  const rescueHpFillEl = document.getElementById('救援体力条');
  const rescueHpTextEl = document.getElementById('救援体力字');
  const rescueGoalEl = document.getElementById('救援目标文');
  const rescueStopBtn = document.getElementById('退出救援');
  const rescueFlashEl = document.getElementById('救援受击幕');

  const resultModalEl = document.getElementById('活动结算遮罩');
  const resultTitleEl = document.getElementById('活动结算标题');
  const resultBadgeEl = document.getElementById('活动结算徽标');
  const resultStatsEl = document.getElementById('活动结算统计');
  const resultAgainBtn = document.getElementById('活动再来一局');
  const resultUpgradeBtn = document.getElementById('活动去改装');
  const resultCloseBtn = document.getElementById('活动结算关闭');

  let activeTab = 'today';
  let lastResultKind = null;
  let lastRescueScenarioId = 'typhoon';

  function syncTopCardBadge() {
    const card = loadCampusCard();
    const rank = getCampusRankInfo(card.lifetimePoints);
    if (hubPointsBadge) hubPointsBadge.textContent = `${card.points}分`;
    if (hubPanelBadgeEl) hubPanelBadgeEl.textContent = `Lv.${rank.level} · ${card.points}分`;
  }

  function setHubOpen(open, tab = null) {
    if (!hubPanel) return;
    const next = Boolean(open);
    if (next) {
      onBeforeOpenHub?.();
      if (tab) activeTab = tab;
    }
    hubPanel.hidden = !next;
    hubOpenBtn?.classList.toggle('激活', next);
    if (next) renderHub();
  }

  function renderTodayTab(card, rank) {
    const dailies = getDailyChallenges(campusId);
    const clearedHere = campusGames.filter((g) => (passport?.collegeGames?.[g.id]?.clears || 0) > 0).length;
    const totalCleared = COLLEGE_GAMES.filter((g) => (passport?.collegeGames?.[g.id]?.clears || 0) > 0).length;
    const deliveryBest = card.delivery.campusBest[campusId];
    const ebState = ebikes?.getState?.() || {};
    const dawnCredits = loadDawnStash().credits;
    return `
      <div class="玩法卡摘要">
        <div class="玩法摘要顶">
          <span class="玩法称号标">Lv.${rank.level} ${escHtml(rank.title)}</span>
          <strong class="玩法积分字">${card.points} <small>积分</small></strong>
        </div>
        <div class="玩法等级轨"><i style="width:${rank.progressPct}%"></i></div>
        <div class="玩法摘要脚">
          <span>${rank.nextMin ? `距下一级 ${Math.max(0, rank.nextMin - rank.current)} 分` : '已达最高等级'} · 学院 ${clearedHere}/${campusGames.length}（全校 ${totalCleared}/${COLLEGE_GAMES.length}）</span>
          <button type="button" class="玩法文链" data-hub-tab="garage">改装与兑换 →</button>
        </div>
      </div>

      <div class="玩法分节头"><span>核心玩法</span><em>点选即开</em></div>
      <div class="玩法条目表">
        <div class="玩法条目">
          <div class="玩法条目主">
            <div class="玩法条目顶"><strong>扬大急送</strong><span class="玩法轻标">90s 连单</span></div>
            <div class="玩法条目副">${deliveryBest ? `本校最佳 ${deliveryBest.score} 分（${deliveryBest.orders} 单）` : '骑电瓶车跨校派送，连单叠倍率，送达延时 [J]'}</div>
          </div>
          <button type="button" class="玩法行钮 主" data-hub-action="delivery">开始</button>
        </div>
        <div class="玩法条目">
          <div class="玩法条目主">
            <div class="玩法条目顶"><strong>电瓶车与竞速</strong><span class="玩法轻标">${ebState.bestRaceSec ? `最佳 ${ebState.bestRaceSec}s` : '自由 / 计时'}</span></div>
            <div class="玩法条目副">按 F 借骑校园电瓶车，按 G 开启环校竞速</div>
          </div>
          <div class="玩法双钮组">
            <button type="button" class="玩法行钮" data-hub-action="quick-ride">骑车</button>
            <button type="button" class="玩法行钮" data-hub-action="start-race">竞速</button>
          </div>
        </div>
        <div class="玩法条目">
          <div class="玩法条目主">
            <div class="玩法条目顶"><strong>午夜僵尸防守</strong><span class="玩法轻标">10 档晋升</span></div>
            <div class="玩法条目副">校园尸潮防守与三选一强化，学院天赋自动生效</div>
          </div>
          <button type="button" class="玩法行钮" data-hub-action="fps">进入</button>
        </div>
        <div class="玩法条目">
          <div class="玩法条目主">
            <div class="玩法条目顶"><strong>凌晨搜打撤</strong><span class="玩法轻标">4 章撤离</span></div>
            <div class="玩法条目副">潜行搜刮与军械改装 · 当前科研学分 ${dawnCredits}</div>
          </div>
          <button type="button" class="玩法行钮" data-hub-action="raid">整备</button>
        </div>
        <div class="玩法条目">
          <div class="玩法条目主">
            <div class="玩法条目顶"><strong>灾害应急救援</strong><span class="玩法轻标">8 项灾害</span></div>
            <div class="玩法条目副">已累计救出 ${card.rescue.totalRescued} 人/猫 · 前往灾害面板任选场景观演或救援</div>
          </div>
          <button type="button" class="玩法行钮" data-hub-action="open-disaster">选灾</button>
        </div>
      </div>

      <div class="玩法分节头"><span>今日挑战</span><em>完成后自动入账</em></div>
      <div class="玩法条目表">
        ${dailies.map((d) => `
          <div class="玩法条目 紧凑 ${d.done ? '已完成' : ''}">
            <div class="玩法条目主">
              <div class="玩法条目顶"><strong>${escHtml(d.title)}</strong></div>
              <div class="玩法条目副">${escHtml(d.desc)}</div>
            </div>
            <span class="玩法状态签 ${d.done ? '好' : '分'}">${d.done ? '已领' : `+${d.reward}`}</span>
          </div>`).join('')}
      </div>
    `;
  }

  function renderCollegesTab() {
    const rows = campusGames.map((g) => {
      const rec = passport?.collegeGames?.[g.id] || null;
      const cleared = (rec?.clears || 0) > 0;
      const meta = findBuildingMetaForGame(g);
      return `
        <div class="玩法条目 ${cleared ? '已完成' : ''}">
          <div class="玩法条目主">
            <div class="玩法条目顶">
              <strong>${escHtml(g.collegeName)} · ${escHtml(g.title)}</strong>
              <span class="玩法状态签 ${cleared ? '好' : ''}">${cleared ? `已通 ×${rec.clears}` : '+80分'}</span>
            </div>
            <div class="玩法条目副">${escHtml(g.subtitle || '')}</div>
            <div class="玩法行链组">
              <button type="button" class="玩法文链 主" data-play-game="${escHtml(g.id)}">立即开玩</button>
              ${meta ? `<button type="button" class="玩法文链" data-walk-game="${escHtml(g.id)}">漫步至门口</button>` : ''}
            </div>
          </div>
        </div>`;
    }).join('');
    return `
      <div class="玩法分节头"><span>${escHtml(campusName)}学院互动</span><em>${campusGames.length} / ${COLLEGE_GAMES.length} 门</em></div>
      <div class="玩法条目表">${rows || '<div class="玩法条目"><div class="玩法条目副">当前校区暂无收录学院互动。</div></div>'}</div>
    `;
  }

  function renderGarageTab(card) {
    const dawnCredits = loadDawnStash().credits;
    const renderGroup = (groupKey, title, countLabel) => {
      const items = CAMPUS_UPGRADES.filter((u) => u.group === groupKey);
      return `
        <div class="玩法分节头"><span>${title}</span><em>${countLabel}</em></div>
        <div class="玩法条目表">
          ${items.map((u) => {
            const lv = card.upgrades[u.id] || 0;
            const maxed = lv >= u.maxLevel;
            const cost = maxed ? 0 : (u.costs[lv] || 0);
            const canBuy = !maxed && card.points >= cost;
            return `
              <div class="玩法条目 ${maxed ? '已完成' : ''}">
                <div class="玩法条目主">
                  <div class="玩法条目顶">
                    <strong>${escHtml(u.name)}</strong>
                    <span class="玩法状态签 ${maxed ? '好' : ''}">Lv.${lv}/${u.maxLevel}</span>
                  </div>
                  <div class="玩法条目副">${escHtml(u.desc)}</div>
                </div>
                <button type="button" class="玩法行钮 ${canBuy ? '主' : ''}" data-buy-upgrade="${escHtml(u.id)}" ${maxed || !canBuy ? 'disabled' : ''}>
                  ${maxed ? '满级' : `${cost} 分`}
                </button>
              </div>`;
          }).join('')}
        </div>`;
    };
    return `
      <div class="玩法卡摘要">
        <div class="玩法摘要顶">
          <span>可用积分 <strong class="等宽数字">${card.points}</strong> · 科研学分 <strong class="等宽数字">${dawnCredits}</strong></span>
          <button type="button" class="玩法行钮 ${card.points >= 100 ? '主' : ''}" data-hub-action="exchange-100" ${card.points < 100 ? 'disabled' : ''}>100分兑150学分</button>
        </div>
      </div>
      ${renderGroup('scooter', '电瓶车性能改装', '日间 / 急送 / 竞速 / 救援')}
      ${renderGroup('talent', '学院跨模式天赋', '全模式与午夜/凌晨联动')}
    `;
  }

  function renderLifeTab() {
    const cats = campus?.life?.cats ? [...campus.life.cats.values()] : [];
    const animals = campus?.life?.animals ? [...campus.life.animals.values()] : [];
    const petRows = [...animals.map((a) => ({ kind: 'animal', meta: a.meta })), ...cats.map((c) => ({ kind: 'cat', meta: c.meta }))];
    return `
      <div class="玩法分节头"><span>${escHtml(campusName)}校园校宠与萌猫</span><em>${petRows.length} 只</em></div>
      <div class="玩法条目表">
        ${petRows.length ? petRows.map(({ meta }) => {
          const lv = meta.affinityLevel || 0;
          return `
            <div class="玩法条目 紧凑">
              <div class="玩法条目主">
                <div class="玩法条目顶">
                  <strong>${escHtml(meta.name)}</strong>
                  <span class="玩法状态签">亲密 Lv.${lv}</span>
                </div>
                <div class="玩法条目副">${escHtml(meta.spotName || '')}${meta.personalityLabel ? ` · ${escHtml(meta.personalityLabel)}` : ''}</div>
              </div>
              <button type="button" class="玩法文链" data-walk-pet="${escHtml(meta.id)}">前往</button>
            </div>`;
        }).join('') : '<div class="玩法条目"><div class="玩法条目副">当前校区暂无登记校宠。</div></div>'}
      </div>
    `;
  }

  function renderHub() {
    syncTopCardBadge();
    if (!hubPanel || hubPanel.hidden || !hubContentEl) return;
    const card = loadCampusCard();
    const rank = getCampusRankInfo(card.lifetimePoints);
    if (hubTabsEl) {
      for (const btn of hubTabsEl.querySelectorAll('button[data-tab]')) {
        btn.classList.toggle('激活', btn.dataset.tab === activeTab);
      }
    }
    if (activeTab === 'today') hubContentEl.innerHTML = renderTodayTab(card, rank);
    else if (activeTab === 'colleges') hubContentEl.innerHTML = renderCollegesTab();
    else if (activeTab === 'garage') hubContentEl.innerHTML = renderGarageTab(card);
    else if (activeTab === 'life') hubContentEl.innerHTML = renderLifeTab();
  }

  function syncActivityBodyClass() {
    const anyActive = Boolean(getDelivery?.()?.isActive?.()) || Boolean(getRescue?.()?.isActive?.());
    document.body.classList.toggle('活动进行中', anyActive);
  }

  function renderDeliveryHud(st) {
    if (!deliveryHudEl) return;
    const active = Boolean(st?.active);
    deliveryHudEl.hidden = !active;
    syncActivityBodyClass();
    if (active) {
      const ord = st.currentOrder;
      if (deliveryTimeEl) {
        deliveryTimeEl.textContent = `${Math.max(0, Math.ceil(st.timeLeft))}s`;
        deliveryTimeEl.classList.toggle('危急', st.timeLeft <= 15);
      }
      if (deliveryOrdersEl) deliveryOrdersEl.textContent = `${st.ordersDone} 单`;
      if (deliveryComboEl) deliveryComboEl.textContent = st.combo > 1 ? `×${(1 + Math.min(1.5, (st.combo - 1) * 0.25)).toFixed(2)}` : '×1.0';
      if (deliveryScoreEl) deliveryScoreEl.textContent = String(st.score);
      if (deliveryTargetEl && ord) {
        deliveryTargetEl.textContent = `${ord.urgent ? '[加急] ' : ''}${ord.item} → ${ord.targetName}`;
      }
      if (deliveryDistEl && ord) {
        deliveryDistEl.textContent = `${ord.distM}m`;
      }
    }
    if (st?.finished && st?.lastResult) {
      showResultModal('delivery', st.lastResult);
    }
  }

  function renderRescueHud(st) {
    if (!rescueHudEl) return;
    const active = Boolean(st?.active);
    rescueHudEl.hidden = !active;
    syncActivityBodyClass();
    if (rescueFlashEl) rescueFlashEl.style.opacity = active ? (st.damageFlash || 0).toFixed(2) : '0';
    if (active) {
      if (rescueTitleEl) rescueTitleEl.textContent = `${st.shortName || '灾害'}救援`;
      if (rescueTimeEl) {
        rescueTimeEl.textContent = `${Math.max(0, Math.ceil(st.timeLeft))}s`;
        rescueTimeEl.classList.toggle('危急', st.timeLeft <= 18);
      }
      if (rescueCountEl) rescueCountEl.textContent = `${st.rescuedCount} / ${st.totalTargets}`;
      if (rescueHpTextEl) rescueHpTextEl.textContent = `${st.hp}/${st.maxHp}`;
      if (rescueHpFillEl) {
        const pct = Math.max(0, Math.min(100, (st.hp / Math.max(1, st.maxHp)) * 100));
        rescueHpFillEl.style.width = `${pct.toFixed(1)}%`;
        rescueHpFillEl.classList.toggle('低体力', pct <= 30);
      }
      if (rescueGoalEl) {
        if (st.nearestTarget && !st.canExtract) {
          rescueGoalEl.textContent = `最近目标：${st.nearestTarget.label}（${st.nearestTarget.distM}m · 按 F 可骑车）`;
        } else if (st.nearestTarget && st.canExtract) {
          rescueGoalEl.textContent = `可撤离至避难广场（${st.shelterDistM}m），或继续营救 ${st.nearestTarget.label}（${st.nearestTarget.distM}m）`;
        } else {
          rescueGoalEl.textContent = `全员已集结，前往绿色避难广场撤离（${st.shelterDistM}m）`;
        }
      }
    }
    if (st?.finished && st?.lastResult) {
      showResultModal('rescue', st.lastResult);
    }
  }

  function showResultModal(kind, res) {
    if (!resultModalEl || !res) return;
    lastResultKind = kind;
    if (kind === 'delivery') {
      if (resultBadgeEl) resultBadgeEl.textContent = res.isNewBest ? '新纪录' : '班次结算';
      if (resultTitleEl) resultTitleEl.textContent = `扬大急送完成 · 共送达 ${res.ordersDone} 单`;
      if (resultStatsEl) {
        resultStatsEl.innerHTML = [
          `<span>本局得分 <b>${res.score}</b></span>`,
          `<span>最高连击 <b>${res.maxCombo} 连单</b></span>`,
          `<span>甩尾赏金 <b>+${res.evadeBonusTotal || 0}</b></span>`,
          `<span>校园积分 <b>+${res.pointsGained || 0}</b>${res.dailyBonus ? `（含今日挑战 +${res.dailyBonus}）` : ''}</span>`,
        ].join('');
      }
    } else if (kind === 'rescue') {
      lastRescueScenarioId = res.scenarioId || lastRescueScenarioId;
      if (resultBadgeEl) resultBadgeEl.textContent = res.victory ? `${res.grade} 级评级` : '行动中止';
      if (resultTitleEl) resultTitleEl.textContent = res.victory ? `${res.scenarioName} · 救援完成` : `${res.scenarioName} · 行动中止`;
      if (resultStatsEl) {
        resultStatsEl.innerHTML = [
          `<span>救援进度 <b>${res.rescuedCount} / ${res.totalTargets}</b></span>`,
          `<span>剩余时间 <b>${res.timeLeft}s</b></span>`,
          `<span>剩余体力 <b>${res.hpLeft}</b></span>`,
          `<span>校园积分 <b>+${res.pointsGained || 0}</b>${res.dailyBonus ? `（含今日挑战 +${res.dailyBonus}）` : ''}</span>`,
          `<span class="结算原因行">${escHtml(res.reason || '')}</span>`,
        ].join('');
      }
    }
    resultModalEl.hidden = false;
    const modeNow = controls?.getMode?.();
    if (modeNow !== 'fps' && modeNow !== 'raid') controls?.setWalkPaused?.(true);
    syncTopCardBadge();
  }

  function closeResultModal() {
    if (resultModalEl) resultModalEl.hidden = true;
    const modeNow = controls?.getMode?.();
    if (modeNow !== 'fps' && modeNow !== 'raid') controls?.setWalkPaused?.(false);
    getDelivery?.()?.clearResult?.();
    getRescue?.()?.clearResult?.();
  }

  // --- 事件绑定 ---
  on(hubOpenBtn, 'click', () => setHubOpen(hubPanel?.hidden));
  on(hubCloseBtn, 'click', () => setHubOpen(false));
  on(hubTabsEl, 'click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    activeTab = btn.dataset.tab;
    renderHub();
  });
  on(hubContentEl, 'click', (e) => {
    const tabJump = e.target.closest('[data-hub-tab]');
    if (tabJump) {
      activeTab = tabJump.dataset.hubTab;
      renderHub();
      return;
    }
    const act = e.target.closest('[data-hub-action]');
    if (act) {
      const a = act.dataset.hubAction;
      if (a === 'delivery') { setHubOpen(false); onStartDelivery?.(); }
      else if (a === 'open-disaster') { setHubOpen(false); onOpenDisasterPanel?.(); }
      else if (a === 'fps') { setHubOpen(false); onStartFps?.(); }
      else if (a === 'raid') { setHubOpen(false); onOpenDawnPrep?.(); }
      else if (a === 'quick-ride') { setHubOpen(false); onQuickRide?.(); }
      else if (a === 'start-race') { setHubOpen(false); onStartRace?.(); }
      else if (a === 'exchange-100') {
        const res = exchangePointsToDawnCredits(100);
        onToast?.(res.message, 2800);
        renderHub();
      }
      return;
    }
    const playGame = e.target.closest('[data-play-game]');
    if (playGame) {
      const game = campusGames.find((g) => g.id === playGame.dataset.playGame);
      if (game) {
        setHubOpen(false);
        onOpenCollegeGame?.(game, findBuildingMetaForGame(game));
      }
      return;
    }
    const walkGame = e.target.closest('[data-walk-game]');
    if (walkGame) {
      const game = campusGames.find((g) => g.id === walkGame.dataset.walkGame);
      const meta = game ? findBuildingMetaForGame(game) : null;
      if (meta) {
        setHubOpen(false);
        onWalkToMeta?.(meta);
        onToast?.(`已传送至 ${meta.name}，按 E 或点楼即可开始「${game.title}」`, 3200);
      }
      return;
    }
    const buyBtn = e.target.closest('[data-buy-upgrade]');
    if (buyBtn) {
      const res = buyCampusUpgrade(buyBtn.dataset.buyUpgrade);
      onToast?.(res.message, 2600);
      if (res.ok) onPerksChanged?.(getCampusPerks());
      renderHub();
      return;
    }
    const walkPet = e.target.closest('[data-walk-pet]');
    if (walkPet) {
      const id = walkPet.dataset.walkPet;
      const meta = campus?.life?.cats?.get(id)?.meta || campus?.life?.animals?.get(id)?.meta;
      if (meta) {
        setHubOpen(false);
        onWalkToMeta?.(meta);
      }
    }
  });

  on(deliveryStopBtn, 'click', () => getDelivery?.()?.stop?.({ silent: false }));
  on(rescueStopBtn, 'click', () => getRescue?.()?.stop?.({ silent: false }));

  on(resultCloseBtn, 'click', closeResultModal);
  on(resultUpgradeBtn, 'click', () => {
    closeResultModal();
    setHubOpen(true, 'garage');
  });
  on(resultAgainBtn, 'click', () => {
    const kind = lastResultKind;
    closeResultModal();
    if (kind === 'delivery') onStartDelivery?.({ briefing: false });
    else if (kind === 'rescue') onStartRescue?.(lastRescueScenarioId, { briefing: false });
  });

  const unsubCard = onCampusCardChange(() => {
    syncTopCardBadge();
    if (hubPanel && !hubPanel.hidden) renderHub();
  });
  if (signal) {
    signal.addEventListener('abort', () => unsubCard(), { once: true });
  }
  syncTopCardBadge();
  if (deliveryHudEl) deliveryHudEl.hidden = true;
  if (rescueHudEl) rescueHudEl.hidden = true;
  if (resultModalEl) resultModalEl.hidden = true;

  function dispose() {
    unsubCard();
    if (resultModalEl && !resultModalEl.hidden) {
      resultModalEl.hidden = true;
      controls?.setWalkPaused?.(false);
    }
    document.body.classList.remove('活动进行中');
    parentGroup.remove(beaconGroup);
    diamondGeo.dispose();
    ringGeo.dispose();
    collegeRingMat.dispose();
    questMat.dispose();
  }

  return {
    openHub: (tab = 'today') => setHubOpen(true, tab),
    closeHub: () => setHubOpen(false),
    isHubOpen: () => Boolean(hubPanel && !hubPanel.hidden),
    isResultModalOpen: () => Boolean(resultModalEl && !resultModalEl.hidden),
    closeResultModal,
    renderHub,
    renderDeliveryHud,
    renderRescueHud,
    syncCollegeBeaconStates,
    updateBeacons,
    dispose,
  };
}
