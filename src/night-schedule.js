// 深夜灯光分阶段递减配置（仅「自动·光照」且处于暮色/夜间时段生效；手动暮色/凌晨/末日保持全亮）。
// 参照高校作息：22:00 起支路减灯，23:00 宿舍熄灯，00:00 后教学楼与支路大面积关灯，02:00–05:00 仅保留校门/主路值守灯。
// ratio: 路灯点亮比例；dormRatio: 宿舍亮灯寝室比例；facadeRatio: 普通建筑亮窗亮度系数；
// windowRatio: 长明灯教室/桥灯/宣传橱窗等局部亮光系数；pointRatio: 近场 PointLight 灯池强度系数。
export const NIGHT_PHASES = [
  { key: 'day', from: 5 * 60, to: 17 * 60, label: '白天', ratio: 1, dormRatio: 1, facadeRatio: 1, windowRatio: 1, pointRatio: 1 },
  { key: 'evening', from: 17 * 60, to: 22 * 60, label: '华灯初上', ratio: 1, dormRatio: 1, facadeRatio: 1, windowRatio: 1, pointRatio: 1 },
  { key: 'late', from: 22 * 60, to: 23 * 60, label: '22:00 夜间减灯', ratio: 0.82, dormRatio: 0.82, facadeRatio: 0.88, windowRatio: 0.8, pointRatio: 0.85 },
  { key: 'dormOff', from: 23 * 60, to: 24 * 60, label: '23:00 宿舍熄灯', ratio: 0.60, dormRatio: 0.38, facadeRatio: 0.66, windowRatio: 0.32, pointRatio: 0.65 },
  { key: 'midnight', from: 0, to: 2 * 60, label: '00:00 深夜模式', ratio: 0.40, dormRatio: 0.16, facadeRatio: 0.44, windowRatio: 0.14, pointRatio: 0.50 },
  { key: 'deep', from: 2 * 60, to: 5 * 60, label: '02:00 凌晨值守', ratio: 0.22, dormRatio: 0.05, facadeRatio: 0.28, windowRatio: 0.03, pointRatio: 0.35 },
];

export function getNightSchedule(date = new Date()) {
  const d = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const minutes = d.getHours() * 60 + d.getMinutes();
  let phase = NIGHT_PHASES[0];
  for (const p of NIGHT_PHASES) {
    if (minutes >= p.from && minutes < p.to) {
      phase = p;
      break;
    }
  }
  return {
    ...phase,
    minutes,
    hour: d.getHours(),
    minute: d.getMinutes(),
    isNight: phase.key !== 'day',
  };
}
