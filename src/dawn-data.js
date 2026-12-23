// 「凌晨」模式共享数据：章节、军械库与局外仓库存取（独立成轻量模块，供 UI 首屏静态引用，避免拖入整份 raid.js 引擎）
export const DAWN_STASH_STORAGE_KEY = 'yzu_dawn_stash_v1';

export const DAWN_CHAPTERS = [
  {
    chapter: 1,
    key: 'ch1',
    name: '第一章 · 凌晨摸金',
    recommendedCampus: 'hehuachi',
    altCampus: 'jiangyangnan',
    summary: '低压潜行教学：搜刮试剂与铜鼎珍品，熟悉负重与安全格取舍。',
  },
  {
    chapter: 2,
    key: 'ch2',
    name: '第二章 · 宵禁行动',
    recommendedCampus: 'shouxi',
    altCampus: 'jiangyangbei',
    summary: '避开主干道宵禁警戒圈，善用消音器与广播站引怪反制巡逻尸潮。',
  },
  {
    chapter: 3,
    key: 'ch3',
    name: '第三章 · 闭馆奇袭',
    recommendedCampus: 'wenhuilu',
    altCampus: null,
    summary: '强攻双红机密保险箱触发闭馆警报，夺取门禁卡抢门突围。',
  },
  {
    chapter: 4,
    key: 'ch4',
    name: '第四章 · 死线撤离',
    recommendedCampus: 'yangzijin',
    altCampus: null,
    summary: '270秒早八倒计时大考！最后60秒全图铃声狂暴并刷新首领追猎。',
  },
];

export const DAWN_ARMORY_ITEMS = [
  { id: 'suppressor', name: '消音枪口组件', badge: '潜行', cost: 400, desc: '开火惊动半径降至 15m，显着减少引怪围攻' },
  { id: 'bigPack', name: '军用扩容背囊', badge: '扩容', cost: 650, desc: '主背包扩展为 12 格，安全格扩容至 3 格' },
  { id: 'vest', name: '校园防刺护甲', badge: '防护', cost: 550, desc: '入场携带 45 点能量护盾并减免 12% 伤害' },
  { id: 'medKit', name: '随身应急药箱', badge: '续航', cost: 500, desc: '生命上限提升至 125，额外配备 1 枚震爆弹' },
];

export function loadDawnStash() {
  try {
    const raw = window.localStorage.getItem(DAWN_STASH_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const safeParsed = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    const safeRecords = safeParsed.records && typeof safeParsed.records === 'object' && !Array.isArray(safeParsed.records)
      ? safeParsed.records
      : {};
    return {
      credits: typeof safeParsed.credits === 'number' && Number.isFinite(safeParsed.credits) && safeParsed.credits >= 0
        ? safeParsed.credits
        : 650,
      purchased: Array.isArray(safeParsed.purchased) ? safeParsed.purchased : [],
      equipped: Array.isArray(safeParsed.equipped) ? safeParsed.equipped : [],
      completedChapters: Array.isArray(safeParsed.completedChapters) ? safeParsed.completedChapters : [],
      records: safeRecords,
    };
  } catch {
    return { credits: 650, purchased: [], equipped: [], completedChapters: [], records: {} };
  }
}

export function saveDawnStash(stash) {
  try {
    window.localStorage.setItem(DAWN_STASH_STORAGE_KEY, JSON.stringify(stash));
  } catch {
    // 忽略无痕模式异常
  }
}
