// 瘦西湖 · 数学科学学院交互玩法：《高数护体 · 真24点算式构造》
import {
  computeRating,
  createArcadeHud,
  playFailTone,
  playSnapSfx,
  playSuccessChord,
  playTone,
  triggerShake,
} from './core.js';

const TOTAL_ROUNDS = 3;
const EPS = 1e-6;

const TIER1_DECKS = [
  { cards: [2, 3, 4, 6], hint: '先凑 4 × 6 = 24，再用 3 - 2 = 1 保持不变', sample: '4 × 6 × (3 - 2)' },
  { cards: [2, 4, 6, 8], hint: '试试乘法配加法：2 × 6 + 4 + 8', sample: '2 × 6 + 4 + 8' },
  { cards: [3, 5, 6, 7], hint: '把后三张凑成 8，再乘以 3', sample: '(7 - 5 + 6) × 3' },
  { cards: [2, 5, 6, 8], hint: '拆成 3 × 8：用 8 - 5 与 6 + 2', sample: '(8 - 5) × (6 + 2)' },
  { cards: [2, 3, 6, 9], hint: '拆成 6 × 4：用 9 - 3 与 6 - 2', sample: '(9 - 3) × (6 - 2)' },
  { cards: [2, 4, 5, 8], hint: '拆成 3 × 8：用 8 - 5 与 4 × 2', sample: '(8 - 5) × 4 × 2' },
  { cards: [3, 4, 5, 6], hint: '先算 5 + 3 - 4 = 4，再乘以 6', sample: '(5 + 3 - 4) × 6' },
];

const TIER2_DECKS = [
  { cards: [1, 3, 4, 6], hint: '经典分数巧算：6 ÷ (1 - 3 ÷ 4)', sample: '6 ÷ (1 - 3 ÷ 4)' },
  { cards: [1, 4, 5, 6], hint: '经典分数巧算：4 ÷ (1 - 5 ÷ 6)', sample: '4 ÷ (1 - 5 ÷ 6)' },
  { cards: [1, 5, 5, 5], hint: '先构出小数 1 ÷ 5 = 0.2，再用 5 减后乘 5', sample: '(5 - 1 ÷ 5) × 5' },
  { cards: [3, 3, 8, 8], hint: '高数经典压轴：8 ÷ (3 - 8 ÷ 3)', sample: '8 ÷ (3 - 8 ÷ 3)' },
  { cards: [4, 4, 7, 7], hint: '分数巧算：(4 - 4 ÷ 7) × 7', sample: '(4 - 4 ÷ 7) × 7' },
];

const OP_DISPLAY = { '+': '+', '-': '-', '*': '×', '/': '÷', '(': '(', ')': ')' };

function shuffled(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// 纯递归下降算术求值器（零 eval / new Function）
export function evaluateMath24Tokens(tokens) {
  if (!tokens || tokens.length === 0) return { ok: false, error: '请先点选数字牌与运算符' };
  let pos = 0;
  let divZero = false;

  const peek = () => tokens[pos] || null;
  const consume = () => {
    const cur = tokens[pos];
    pos += 1;
    return cur;
  };

  function parseExpr() {
    let val = parseTerm();
    if (val === null) return null;
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const rhs = parseTerm();
      if (rhs === null) return null;
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm() {
    let val = parseFactor();
    if (val === null) return null;
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const rhs = parseFactor();
      if (rhs === null) return null;
      if (op === '/') {
        if (Math.abs(rhs) < 1e-9) {
          divZero = true;
          return null;
        }
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  }

  function parseFactor() {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const inner = parseExpr();
      if (inner === null) return null;
      const closing = peek();
      if (!closing || closing.type !== 'op' || closing.value !== ')') return null;
      consume();
      return inner;
    }
    return null;
  }

  const value = parseExpr();
  if (divZero) return { ok: false, error: '除数不能为 0' };
  if (value === null || pos !== tokens.length || !Number.isFinite(value)) {
    return { ok: false, error: '算式语法或括号未配对' };
  }
  return { ok: true, value };
}

function formatNum(v) {
  if (Math.abs(v - Math.round(v)) < EPS) return String(Math.round(v));
  return Number(v.toFixed(3)).toString();
}

function tokensToString(tokens) {
  return tokens.map((t) => (t.type === 'num' ? String(t.value) : OP_DISPLAY[t.value] || t.value)).join(' ');
}

export function renderMath24(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'round', label: '关卡', value: '1/3' },
      { id: 'time', label: '用时', value: '0s' },
      { id: 'hints', label: '提示', value: '0' },
      { id: 'score', label: '预计分', value: '100' },
    ],
    bestRecord,
    onRestart: () => restart(),
    signal,
  });

  const screenBox = document.createElement('div');
  screenBox.className = '算式屏幕';
  const exprEl = document.createElement('div');
  exprEl.className = '算式文本';
  const previewEl = document.createElement('div');
  previewEl.className = '算式预览';
  screenBox.append(exprEl, previewEl);

  const cardRow = document.createElement('div');
  cardRow.className = '算式牌行';

  const opRow = document.createElement('div');
  opRow.className = '算式符行';

  const summaryBox = document.createElement('div');
  summaryBox.className = '算式结算卡';
  summaryBox.hidden = true;

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';
  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.className = '互动主钮';
  submitBtn.textContent = '验证提交 [Enter]';
  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = '小游戏次钮';
  hintBtn.textContent = '解法思路 (-6分)';
  const swapBtn = document.createElement('button');
  swapBtn.type = 'button';
  swapBtn.className = '小游戏次钮';
  swapBtn.textContent = '换一组牌 (-4分)';
  ctrlBar.append(submitBtn, hintBtn, swapBtn);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';

  stageEl.append(screenBox, cardRow, opRow, summaryBox, ctrlBar, hintEl);

  let tier1Queue = [];
  let tier2Queue = [];
  let decks = [];
  let roundIdx = 0;
  let tokens = [];
  let usedCardIdx = new Set();
  let roundSolved = false;
  let allDone = false;
  let hintsUsed = 0;
  let swapsUsed = 0;
  let wrongSubmits = 0;
  let hintRevealedThisRound = false;
  let solvedLog = [];
  let startedAt = Date.now();
  let elapsedSec = 0;
  let timerId = 0;

  function calcLiveScore() {
    const timePenalty = elapsedSec > 65 ? Math.min(18, Math.floor((elapsedSec - 65) / 4)) : 0;
    const raw = 100 - timePenalty - hintsUsed * 6 - swapsUsed * 4 - wrongSubmits * 3;
    return Math.max(60, Math.min(100, raw));
  }

  function syncHud() {
    const sc = calcLiveScore();
    hud.setStat('round', `${Math.min(TOTAL_ROUNDS, roundIdx + 1)}/${TOTAL_ROUNDS}`, allDone ? 'good' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 80 ? 'warn' : '');
    hud.setStat('hints', String(hintsUsed), hintsUsed > 0 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function currentDeck() {
    return decks[roundIdx] || TIER1_DECKS[0];
  }

  function renderExpression() {
    if (tokens.length === 0) {
      exprEl.textContent = '点击下方数字牌与运算符，拼出等于 24 的算式';
      exprEl.classList.add('占位');
      previewEl.textContent = '待补全';
      previewEl.dataset.tone = '';
      return;
    }
    exprEl.classList.remove('占位');
    exprEl.textContent = tokensToString(tokens);
    const res = evaluateMath24Tokens(tokens);
    if (!res.ok) {
      previewEl.textContent = usedCardIdx.size < 4 ? `已用 ${usedCardIdx.size}/4 牌` : '式子未完';
      previewEl.dataset.tone = '';
      return;
    }
    const is24 = Math.abs(res.value - 24) < EPS && usedCardIdx.size === 4;
    previewEl.textContent = is24 ? '= 24 ✓' : `= ${formatNum(res.value)}`;
    previewEl.dataset.tone = is24 ? 'good' : usedCardIdx.size === 4 ? 'warn' : '';
  }

  function renderCards() {
    const deck = currentDeck();
    cardRow.replaceChildren();
    deck.cards.forEach((num, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const used = usedCardIdx.has(idx);
      btn.className = `算式数字牌${used ? ' 已用' : ''}`;
      btn.disabled = used || roundSolved || allDone;
      btn.innerHTML = `<span class="牌角序">${idx + 1}</span><strong>${num}</strong>`;
      btn.addEventListener('click', () => addCard(idx), { signal });
      cardRow.appendChild(btn);
    });
  }

  function buildOpRow() {
    const ops = [
      { key: '+', label: '+' },
      { key: '-', label: '−' },
      { key: '*', label: '×' },
      { key: '/', label: '÷' },
      { key: '(', label: '(' },
      { key: ')', label: ')' },
      { key: 'back', label: '退格' },
      { key: 'clear', label: '清空' },
    ];
    opRow.replaceChildren();
    for (const op of ops) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `小游戏标签钮 算式符钮${op.key === 'back' || op.key === 'clear' ? ' 功能' : ''}`;
      btn.textContent = op.label;
      btn.addEventListener('click', () => {
        if (roundSolved || allDone) return;
        if (op.key === 'back') popToken();
        else if (op.key === 'clear') clearTokens();
        else addOp(op.key);
      }, { signal });
      opRow.appendChild(btn);
    }
  }

  function addCard(cardIndex) {
    if (roundSolved || allDone || usedCardIdx.has(cardIndex)) return;
    const prev = tokens[tokens.length - 1];
    if (prev && (prev.type === 'num' || (prev.type === 'op' && prev.value === ')'))) {
      hintEl.textContent = '两个数字之间请先填入运算符（+ − × ÷）';
      triggerShake(screenBox, 3, 120);
      return;
    }
    const val = currentDeck().cards[cardIndex];
    tokens.push({ type: 'num', value: val, cardIndex });
    usedCardIdx.add(cardIndex);
    playTone(460 + cardIndex * 65, 0.07, 'triangle', 0.06);
    renderCards();
    renderExpression();
  }

  function addOp(opKey) {
    if (roundSolved || allDone) return;
    tokens.push({ type: 'op', value: opKey });
    playTone(390, 0.05, 'sine', 0.045);
    renderExpression();
  }

  function popToken() {
    if (tokens.length === 0) return;
    const popped = tokens.pop();
    if (popped.type === 'num') usedCardIdx.delete(popped.cardIndex);
    playTone(310, 0.05, 'sine', 0.04);
    renderCards();
    renderExpression();
  }

  function clearTokens() {
    tokens = [];
    usedCardIdx.clear();
    renderCards();
    renderExpression();
  }

  function advanceRound() {
    roundIdx += 1;
    tokens = [];
    usedCardIdx.clear();
    roundSolved = false;
    hintRevealedThisRound = false;
    submitBtn.textContent = '验证提交 [Enter]';
    hintBtn.disabled = false;
    swapBtn.disabled = false;
    hintEl.textContent = roundIdx === TOTAL_ROUNDS - 1
      ? '压轴关（分数妙算）：巧用括号与除法构造分数结果等于 24！'
      : `第 ${roundIdx + 1}/${TOTAL_ROUNDS} 关：每张数字牌必须且仅可使用一次。`;
    renderCards();
    renderExpression();
    syncHud();
  }

  function finishAll() {
    allDone = true;
    clearInterval(timerId);
    const finalScore = calcLiveScore();
    const rating = computeRating(finalScore);
    cardRow.hidden = true;
    opRow.hidden = true;
    submitBtn.disabled = true;
    hintBtn.disabled = true;
    swapBtn.disabled = true;

    summaryBox.hidden = false;
    summaryBox.replaceChildren();
    const head = document.createElement('div');
    head.className = '算式结算头';
    head.innerHTML = `<span class="旗舰评级徽章 评级-${rating.grade}">${rating.grade} · ${rating.score}分</span><strong>3 轮 24 点全解 · 用时 ${elapsedSec}s</strong>`;
    const list = document.createElement('div');
    list.className = '算式结算列';
    solvedLog.forEach((item, i) => {
      const row = document.createElement('div');
      row.textContent = `第 ${i + 1} 关 [${item.cards.join(', ')}]：${item.expr} = 24`;
      list.appendChild(row);
    });
    summaryBox.append(head, list);
    hintEl.textContent = '三轮算式构造全部通过！点击右上角「再来一局」挑战随机新牌组。';
    syncHud();
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `24点构造评级 ${rating.grade}（${rating.score}分）：3 轮全解，用时 ${elapsedSec}s`,
    });
  }

  function handleSubmit() {
    if (allDone) return;
    if (roundSolved) {
      if (roundIdx + 1 >= TOTAL_ROUNDS) finishAll();
      else advanceRound();
      return;
    }
    if (usedCardIdx.size < 4) {
      wrongSubmits += 1;
      playFailTone();
      triggerShake(screenBox, 4, 150);
      hintEl.textContent = `还差 ${4 - usedCardIdx.size} 张数字牌未使用，4 张牌须全部参与运算！`;
      syncHud();
      return;
    }
    const res = evaluateMath24Tokens(tokens);
    if (!res.ok) {
      wrongSubmits += 1;
      playFailTone();
      triggerShake(screenBox, 4, 150);
      hintEl.textContent = `算式校验未通过：${res.error}`;
      syncHud();
      return;
    }
    if (Math.abs(res.value - 24) >= EPS) {
      wrongSubmits += 1;
      playFailTone();
      triggerShake(screenBox, 4, 150);
      const diff = Math.abs(res.value - 24);
      hintEl.textContent = `当前算式结果 = ${formatNum(res.value)}，距离 24 还差 ${formatNum(diff)}，再调调括号或运算顺序！`;
      syncHud();
      return;
    }

    roundSolved = true;
    playSnapSfx(true);
    solvedLog.push({ cards: currentDeck().cards.slice(), expr: tokensToString(tokens) });
    renderCards();
    if (roundIdx + 1 >= TOTAL_ROUNDS) {
      finishAll();
    } else {
      submitBtn.textContent = '进入下一关 [Enter]';
      hintBtn.disabled = true;
      swapBtn.disabled = true;
      hintEl.textContent = `✓ 第 ${roundIdx + 1} 关破解成功（${tokensToString(tokens)} = 24）！点击「进入下一关」继续。`;
    }
  }

  submitBtn.addEventListener('click', handleSubmit, { signal });

  hintBtn.addEventListener('click', () => {
    if (roundSolved || allDone) return;
    if (!hintRevealedThisRound) {
      hintRevealedThisRound = true;
      hintsUsed += 1;
      syncHud();
    }
    playTone(580, 0.08, 'sine', 0.05);
    hintEl.textContent = `💡 思路提示：${currentDeck().hint}`;
  }, { signal });

  swapBtn.addEventListener('click', () => {
    if (roundSolved || allDone) return;
    const pool = roundIdx === TOTAL_ROUNDS - 1 ? tier2Queue : tier1Queue;
    if (pool.length === 0) {
      hintEl.textContent = '当前档位备选牌组已用完，可以点「解法思路」参考哦！';
      return;
    }
    swapsUsed += 1;
    decks[roundIdx] = pool.shift();
    tokens = [];
    usedCardIdx.clear();
    hintRevealedThisRound = false;
    playTone(500, 0.07, 'triangle', 0.05);
    hintEl.textContent = '已更换新牌组，继续构造等于 24 的算式！';
    renderCards();
    renderExpression();
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
      return;
    }
    if (roundSolved) return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      popToken();
      return;
    }
    if (['+', '-', '*', '/', '(', ')'].includes(e.key)) {
      e.preventDefault();
      addOp(e.key);
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      const targetNum = Number(e.key);
      const cards = currentDeck().cards;
      const idx = cards.findIndex((n, i) => n === targetNum && !usedCardIdx.has(i));
      if (idx >= 0) {
        e.preventDefault();
        addCard(idx);
      }
    }
  }, { signal });

  function restart() {
    clearInterval(timerId);
    tier1Queue = shuffled(TIER1_DECKS);
    tier2Queue = shuffled(TIER2_DECKS);
    decks = [tier1Queue.shift(), tier1Queue.shift(), tier2Queue.shift()];
    roundIdx = 0;
    tokens = [];
    usedCardIdx.clear();
    roundSolved = false;
    allDone = false;
    hintsUsed = 0;
    swapsUsed = 0;
    wrongSubmits = 0;
    hintRevealedThisRound = false;
    solvedLog = [];
    startedAt = Date.now();
    elapsedSec = 0;
    cardRow.hidden = false;
    opRow.hidden = false;
    summaryBox.hidden = true;
    submitBtn.disabled = false;
    hintBtn.disabled = false;
    swapBtn.disabled = false;
    submitBtn.textContent = '验证提交 [Enter]';
    hintEl.textContent = '第 1/3 关：点击 4 张数字牌与运算符号拼出 24（支持键盘数字、+-*/()、退格与回车）';
    buildOpRow();
    renderCards();
    renderExpression();
    syncHud();
    resetRun?.();
    timerId = setInterval(() => {
      if (allDone || signal.aborted) return;
      elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
      syncHud();
    }, 1000);
  }

  signal.addEventListener('abort', () => clearInterval(timerId), { once: true });
  restart();
}
