// 萌宠深度陪伴模块：程序化宠物音效、性格标签、3D 爱心/星光粒子纹理与渐进式陪伴手记。
import * as THREE from 'three';

import { getSharedSfxAudioContext } from './audio.js';

let cachedHeartTex = null;
let cachedSparkTex = null;

export const PERSONALITY_LABELS = {
  greedy: '干饭派',
  playful: '元气派',
  quirky: '傲娇派',
  gentle: '粘人派',
  shy: '慢热派',
  chill: '佛系派',
  proud: '霸总派',
};

export function getPersonalityLabel(specOrMeta = {}) {
  const p = specOrMeta.personality;
  if (p && PERSONALITY_LABELS[p]) return PERSONALITY_LABELS[p];
  if (specOrMeta.kind === 'animal') return '巡街派';
  return '自在派';
}

export function getAnimalAffinityLevel(affinity = 0, petCount = 0, poseCount = 0) {
  const pts = affinity * 2 + petCount + poseCount;
  if (pts >= 8) return 3;
  if (pts >= 4) return 2;
  if (pts >= 1) return 1;
  return 0;
}

export function getAnimalAffinityLabel(level = 0, animalType = 'goose') {
  if (animalType === 'black_swan') {
    return ['湖畔巡游 · 请礼让', '接纳零食 · 准许靠近', '顺羽相熟 · 优雅点头', '朗月知己 · 展翅合影'][Math.min(3, level)] || '湖畔巡游';
  }
  return ['校道巡街 · 嘎嘎警觉', '零食识脸 · 暂不追人', '顺毛乖巧 · 拍翅回应', '亲密挚友 · 乖乖合影'][Math.min(3, level)] || '校道巡街';
}

export function getPetHeartTexture() {
  if (cachedHeartTex) return cachedHeartTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#f26a7a';
  ctx.strokeStyle = 'rgba(255, 248, 244, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(32, 52);
  ctx.bezierCurveTo(14, 39, 8, 27, 13, 18);
  ctx.bezierCurveTo(17, 10, 27, 11, 32, 19);
  ctx.bezierCurveTo(37, 11, 47, 10, 51, 18);
  ctx.bezierCurveTo(56, 27, 50, 39, 32, 52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedHeartTex = tex;
  return tex;
}

export function getPetSparkTexture() {
  if (cachedSparkTex) return cachedSparkTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#f7c95c';
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.92)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.quadraticCurveTo(36, 28, 56, 32);
  ctx.quadraticCurveTo(36, 36, 32, 56);
  ctx.quadraticCurveTo(28, 36, 8, 32);
  ctx.quadraticCurveTo(28, 28, 32, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedSparkTex = tex;
  return tex;
}

export function playPetSound(kind = 'cat_purr') {
  try {
    const ctx = getSharedSfxAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'cat_purr') {
      // 低频呼噜震动 + 结尾轻短小喵
      const purrOsc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const carrier = ctx.createGain();
      const envGain = ctx.createGain();
      purrOsc.type = 'triangle';
      purrOsc.frequency.setValueAtTime(118, now);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(24, now);
      lfoGain.gain.setValueAtTime(0.42, now);
      carrier.gain.setValueAtTime(0.5, now);
      lfo.connect(lfoGain);
      lfoGain.connect(carrier.gain);
      envGain.gain.setValueAtTime(0.0001, now);
      envGain.gain.linearRampToValueAtTime(0.055, now + 0.025);
      envGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      purrOsc.connect(carrier);
      carrier.connect(envGain);
      envGain.connect(ctx.destination);
      purrOsc.start(now);
      lfo.start(now);
      purrOsc.stop(now + 0.44);
      lfo.stop(now + 0.44);

      const chirp = ctx.createOscillator();
      const cGain = ctx.createGain();
      chirp.type = 'sine';
      chirp.frequency.setValueAtTime(520, now + 0.14);
      chirp.frequency.exponentialRampToValueAtTime(760, now + 0.25);
      chirp.frequency.exponentialRampToValueAtTime(610, now + 0.34);
      cGain.gain.setValueAtTime(0.001, now + 0.13);
      cGain.gain.linearRampToValueAtTime(0.045, now + 0.18);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      chirp.connect(cGain);
      cGain.connect(ctx.destination);
      chirp.start(now + 0.13);
      chirp.stop(now + 0.37);
      return;
    }

    if (kind === 'cat_meow' || kind === 'cat_pose') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = kind === 'cat_pose' ? 620 : 540;
      const peak = kind === 'cat_pose' ? 920 : 810;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(peak, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(base * 0.94, now + 0.28);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
      return;
    }

    // 校鹅 / 黑天鹅轻鸣
    const isSwan = kind === 'swan_call';
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSwan ? 'sine' : 'sawtooth';
    const f0 = isSwan ? 440 : 310;
    const f1 = isSwan ? 560 : 385;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.88, now + 0.26);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isSwan ? 0.05 : 0.032, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.29);
  } catch {
    // 忽略无音频硬件或浏览器受限环境异常
  }
}

export function getPetDiaryEntries(meta = {}) {
  const name = meta.name || '校园小宠';
  const spot = meta.spotName || '校园林荫道';

  if (meta.kind === 'animal') {
    const isSwan = meta.animalType === 'black_swan';
    const feed = meta.affinity || 0;
    const pet = meta.petCount || 0;
    const pose = meta.poseCount || 0;
    return [
      {
        title: isSwan ? '水岸初见' : '校道交锋',
        unlocked: feed >= 1,
        hint: '投喂 1 次零食或扬大酸奶解锁',
        text: isSwan
          ? `在${spot}递上一口酸奶后，${name}优雅地收起架子，允许你靠近岸边漫步。`
          : `原本气势汹汹的${name}收到零食后立刻收声点头，默认把你列进“校内熟人名单”。`,
      },
      {
        title: isSwan ? '羽翼轻触' : '顺毛和解',
        unlocked: pet >= 1,
        hint: '投喂安抚后轻抚摸头 1 次解锁',
        text: isSwan
          ? `${name}弯下长颈让你轻轻抚过肩羽，据说考前摸一摸黑天鹅会有好手气。`
          : `${name}竟然乖乖低头让你顺了顺脖颈绒毛，还拍拍翅膀发出满意的嘎嘎声。`,
      },
      {
        title: isSwan ? '湖畔明星照' : '霸总营业照',
        unlocked: pose >= 1 && (feed >= 1 || pet >= 1),
        hint: '熟悉后触发 1 次「摆拍营业」解锁',
        text: isSwan
          ? `${name}对着镜头大方展开黑亮双翼，把${spot}变成了校园明信片的最佳封面。`
          : `${name}昂首挺胸站在路边比出双翼造型，校鹅霸总营业起来比谁都配合。`,
      },
    ];
  }

  const p = meta.personality || 'gentle';
  const feed = meta.affinity || 0;
  const pet = meta.petCount || 0;
  const pose = meta.poseCount || 0;
  const lv = meta.affinityLevel || 0;

  const firstByPersonality = {
    greedy: `听到包装袋声就小跑凑近，在${spot}用亮晶晶的眼神盯紧了你手里的猫粮。`,
    playful: `刚在${spot}打了个滚，见你走来立刻原地轻跳一下，尾巴翘成了问号。`,
    quirky: `表面上背过身整理胡须，其实耳朵一直悄悄朝你这边转，嘴角很诚实地咽了咽口水。`,
    gentle: `还没蹲下就主动蹭了蹭鞋面，在${spot}的阳光里发出了柔软的小呼噜声。`,
    shy: `先在半步外小心翼翼探头嗅闻，确认你没有突然动作后才慢慢靠过来贴近。`,
    chill: `懒洋洋卧在${spot}晒肚皮，只在你蹲下轻声打招呼时才慢半拍地眨了眨眼。`,
  };

  const secondByPersonality = {
    greedy: `被顺着下巴挠痒时舒服得眯起眼睛，看来干饭之余也很享受被同学疼爱。`,
    playful: `你一伸手就抱着指尖踩奶蹭脸，活力十足地绕着你转了好几圈。`,
    quirky: `虽然嘴上“喵”了一声假装高冷，顺毛的时候却主动把脑袋往你掌心里拱。`,
    gentle: `轻抚两下就直接翻出软肚皮求贴贴，把${spot}当成了专属的治愈小角落。`,
    shy: `终于彻底放下戒心，在你手心下轻轻发出呼噜声，连尾巴尖都放松地卷了起来。`,
    chill: `被摸头时喉咙里响起稳定又治愈的低频呼噜，堪称${spot}最强减压搭子。`,
  };

  const thirdByPersonality = {
    greedy: `只要喊一声名字就会一路小跑赶来，在镜头前乖巧端坐等待加餐和合影。`,
    playful: `跟你混成了${spot}最佳拍档，漫步时会一路小跑护送，摆拍还会歪头杀。`,
    quirky: `傲娇外壳彻底卸下，不仅会听声奔来随行，还会端正坐好配合你拍纪念照。`,
    gentle: `已经把你认作校园里最信赖的人，散步时一步一跟，随时准备好一起合影留念。`,
    shy: `从最初躲在花坛边到如今听见呼唤就主动跑来贴贴，这份信任只属于耐心的你。`,
    chill: `难得专门站起来小跑着跟在身旁，还会挑个阳光最好的姿势陪你拍下明信片。`,
  };

  return [
    {
      title: '初识记趣',
      unlocked: feed >= 1 || pet >= 1,
      hint: '投喂或轻抚 1 次解锁',
      text: firstByPersonality[p] || firstByPersonality.gentle,
    },
    {
      title: '掌心呼噜',
      unlocked: pet >= 2 || (pet >= 1 && lv >= 1),
      hint: '轻抚摸头累计 2 次解锁',
      text: secondByPersonality[p] || secondByPersonality.gentle,
    },
    {
      title: '校园挚友',
      unlocked: pose >= 1 && (lv >= 2 || feed >= 2 || pet >= 2),
      hint: '熟悉后触发 1 次「摆拍营业」解锁',
      text: thirdByPersonality[p] || thirdByPersonality.gentle,
    },
  ];
}
