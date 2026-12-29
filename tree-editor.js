'use strict';

// Tree.png의 나뭇가지 윤곽을 위에서 아래로 따라간다. 각 행은 [세로 비율, 중심에서 한쪽 끝까지의 가로 비율]이다.
const branchRows = [
  [.085, .05], [.12, .10], [.18, .235], [.207, .235], [.227, .18],
  [.288, .275], [.31, .28], [.33, .215], [.42, .33], [.44, .325],
  [.46, .27], [.57, .395], [.6, .39], [.625, .32],
  [.78, .46], [.807, .45], [.835, .37], [.861, .21]
];

function onBranch(x, y) {
  const row = branchRows.findIndex(([top]) => y <= top);
  if (row < 1) return false;
  const [y0, a] = branchRows[row - 1], [y1, b] = branchRows[row];
  return Math.abs(x - .495) <= a + (b - a) * (y - y0) / (y1 - y0);
}

function createTreeEditor(root, createSwing, playEffect) {
  const stand = root.querySelector('#treeStand');
  const branches = root.querySelector('#branches');
  const sky = root.querySelector('#skyOrnaments');
  const stock = root.querySelector('#stock');
  const status = root.querySelector('#decorStatus');
  const finishButton = root.querySelector('#finishButton');
  const retry = root.querySelector('#retryButton');
  const emptyRetry = root.querySelector('#emptyRetry');
  const slots = new Map();
  let picked = null;

  function updateStatus() {
    const count = branches.childElementCount + sky.childElementCount;
    if (!slots.size) status.textContent = '이번에는 모은 전구가 없어요';
    else status.textContent = '전구 ' + count + '개를 달았어요. 원하는 만큼 달고 완성을 눌러 주세요.';
  }

  // 트리 아래에서 모든 전구를 한 번에 볼 수 있도록 가장 크게 들어가는 줄 수를 고른다.
  function fitStock() {
    if (!slots.size) return;
    const vw = root.clientWidth / 100, vh = root.clientHeight / 100;
    const width = Math.min(14.5 * vw, 9.6 * vh);
    const height = Math.min(23 * vw, 13 * vh);
    let columns = slots.size, scale = 0;
    for (let rows = 1; rows <= slots.size && scale < 1; rows++) {
      const cols = Math.ceil(slots.size / rows);
      const fit = Math.min(1, 89 * vw / (cols * width), 20 * vh / (rows * height));
      if (fit > scale) {
        columns = cols;
        scale = fit;
      }
    }
    stock.style.setProperty('--columns', columns);
    stock.style.setProperty('--slot', Math.floor(width * scale) + 'px');
    stock.style.setProperty('--slot-height', height * scale + 'px');
  }
  window.addEventListener('resize', fitStock);

  function open(items) {
    emptyRetry.hidden = !!items.length;
    stock.hidden = retry.hidden = finishButton.hidden = !items.length;
    for (const item of items) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.append(item);
      stock.append(slot);
      slots.set(item, slot);
    }
    fitStock();
    updateStatus();
  }

  function move(x, y) {
    picked.x = Math.max(0, Math.min(root.clientWidth - 1, x));
    picked.y = Math.max(0, Math.min(root.clientHeight - 1, y));
  }

  function swingFrame(now) {
    picked.swing(picked.x, picked.y, now);
    picked.frame = requestAnimationFrame(swingFrame);
  }

  function pick(item, x, y, pointerId) {
    const { left, top } = item.style;
    picked = { item, left, top, parent: item.parentElement, x, y, startX: x, startY: y,
      pointerId, swing: createSwing(item, x, y) };
    item.style.left = item.style.top = '';
    item.classList.add('picked');
    root.classList.add('holding');
    root.append(item);
    playEffect('Pick');
    swingFrame(performance.now());
    if (pointerId != null) root.setPointerCapture(pointerId);
    else item.focus();
  }

  // 보관함, 나뭇가지와 밤하늘 사이에서 같은 전구를 옮긴다.
  function place(parent, left = '', top = '', { silent = false } = {}) {
    const { item, pointerId } = picked;
    cancelAnimationFrame(picked.frame);
    picked = null;
    if (pointerId != null && root.hasPointerCapture(pointerId)) root.releasePointerCapture(pointerId);
    item.style.transform = item.style.transformOrigin = '';
    item.style.left = left;
    item.style.top = top;
    item.classList.remove('picked');
    root.classList.remove('holding');
    parent.append(item);
    if (!silent) playEffect('Put');
    updateStatus();
    if (document.activeElement === document.body && pointerId == null) item.focus();
  }

  function cancel() {
    if (!picked) return false;
    place(picked.parent, picked.left, picked.top, { silent: true });
    return true;
  }

  function drop(x, y) {
    const tray = stock.getBoundingClientRect();
    if (x >= tray.left && x <= tray.right && y >= tray.top && y <= tray.bottom) {
      return place(slots.get(picked.item));
    }
    const under = document.elementFromPoint(x, y);
    if (!under || under.closest('button:not(.ornament), #volumePanel')) return cancel();
    // 트리 밖도 원화 기준으로 음수 또는 100%를 넘는 좌표를 허용한다.
    // 완성 연출에서는 트리 하나만 움직여도 모든 전구의 간격과 크기가 함께 변한다.
    const tree = branches.getBoundingClientRect();
    const halfH = tree.height * .06 * 1.08, halfW = halfH * 109 / 194; // 마우스가 올라오면 108%
    const cx = Math.max(halfW, Math.min(root.clientWidth - halfW, x));
    const cy = Math.max(halfH, Math.min(root.clientHeight - halfH, y));
    // 기울어진 트리의 외접 사각형은 원화보다 넓다. 밑단을 기준으로 커서 높이의 기울기를 되돌린다.
    const transform = getComputedStyle(stand).transform;
    const shear = transform === 'none' ? 0 : new DOMMatrix(transform).c;
    const treeWidth = parseFloat(getComputedStyle(branches).width);
    const u = .5 + (cx - root.clientWidth / 2 - shear * (cy - tree.bottom)) / treeWidth;
    const v = (cy - tree.top) / tree.height;
    place(onBranch(u, v) ? branches : sky, u * 100 + '%', v * 100 + '%');
  }

  root.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || !slots.size || e.target.closest('button:not(.ornament)')) return;
    if (picked) {
      drop(e.clientX, e.clientY);
      return;
    }
    const item = e.target.closest('.ornament') || e.target.closest('.slot')?.firstElementChild;
    if (!item) return;
    e.preventDefault();
    pick(item, e.clientX, e.clientY, e.pointerId);
  });
  root.addEventListener('pointermove', e => {
    if (picked && e.isPrimary) move(e.clientX, e.clientY);
  });
  root.addEventListener('pointerup', e => {
    if (!picked || picked.pointerId !== e.pointerId) return;
    // 짧게 한 번 누르면 집은 채로 두고, 끌어온 경우에만 손을 떼는 즉시 놓는다.
    if (Math.hypot(e.clientX - picked.startX, e.clientY - picked.startY) >= 6) drop(e.clientX, e.clientY);
    else picked.pointerId = null;
  });
  root.addEventListener('pointercancel', e => {
    if (picked?.pointerId === e.pointerId) cancel();
  });

  root.addEventListener('click', e => {
    if (e.detail || !slots.has(e.target)) return;
    if (picked) cancel();
    const rect = e.target.getBoundingClientRect();
    const tree = branches.getBoundingClientRect();
    const point = e.target.parentElement === slots.get(e.target) ? tree : rect;
    pick(e.target, point.left + point.width / 2, point.top + point.height / 2, null);
  });
  root.addEventListener('keydown', e => {
    if (!picked || e.target !== picked.item || e.ctrlKey || e.metaKey || e.altKey) return;
    // 대롱대롱 원화는 중심과 잡는 지점이 다르므로 포인터와 같은 몸통 좌표를 사용한다.
    const { x, y } = picked;
    const step = branches.clientHeight / 32;
    if (e.code === 'Enter' || e.code === 'Space') drop(x, y);
    else if (e.code === 'ArrowLeft') move(x - step, y);
    else if (e.code === 'ArrowRight') move(x + step, y);
    else if (e.code === 'ArrowUp') move(x, y - step);
    else if (e.code === 'ArrowDown') move(x, y + step);
    else if (e.code === 'Backspace' || e.code === 'Delete') place(slots.get(picked.item));
    else return;
    e.preventDefault();
  });

  function finish() {
    // 미배치 전구는 보관함으로, 옮기던 전구는 직전에 놓았던 위치로 돌린다.
    cancel();
    slots.clear();
    branches.inert = sky.inert = true;
  }

  function clear() {
    cancel();
    slots.clear();
    branches.inert = sky.inert = false;
    branches.replaceChildren();
    sky.replaceChildren();
    stock.replaceChildren();
  }

  return { open, finish, clear, cancel };
}

// 메인, 완성, 무한 결과, 빈 트리에서 눈을 공유한다. 화면 비율로 위치를 저장해 창 크기를 바꿔도 이어진다.
function createSnowfall(canvas) {
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const crystal = new Path2D();
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3, x = Math.cos(angle), y = Math.sin(angle);
    crystal.moveTo(0, 0);
    crystal.lineTo(x, y);
    for (const sign of [-1, 1]) {
      crystal.moveTo(.55 * x, .55 * y);
      crystal.lineTo(.8 * x - sign * .25 * y, .8 * y + sign * .25 * x);
    }
  }

  const flakes = [];
  let w, h, unit, previous, frameId = null;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    unit = Math.max(420, Math.min(w, h, 1200));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    // 그림자 흐림은 캔버스 배율을 따르지 않는다. 결정과 작은 눈 점 모두 중심에서 흰빛이 번지게 한다.
    ctx.shadowColor = 'rgb(255 255 255 / 80%)';
    ctx.shadowBlur = unit * .008 * dpr;
    ctx.lineCap = 'round';
    ctx.lineWidth = .17;
    const count = Math.max(24, Math.min(110, Math.round(w * h / 14000)));
    while (flakes.length < count) {
      const depth = Math.random();
      flakes.push({
        x: Math.random(), y: motion.matches ? Math.random() : .025 - (flakes.length + Math.random()) / count,
        speed: .08 + depth * .15, phase: Math.random() * Math.PI * 2,
        turn: (Math.random() - .5) * 1.7, depth, crystal: Math.random() < .25
      });
    }
    flakes.length = count;
    if (motion.matches) draw(0);
  }

  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += dt * f.speed;
      if (f.y > 1.03) {
        f.y = -.03;
        f.x = Math.random();
      }
      if (f.y < -.03) continue;
      const x = f.x * w + Math.sin(f.phase + 8 * f.y) * unit * .034;
      const r = unit * (.0015 + .003 * f.depth) * (f.crystal ? 3.2 : 1);
      ctx.globalAlpha = .38 + .55 * f.depth;
      if (f.crystal) {
        ctx.save();
        ctx.translate(x, f.y * h);
        ctx.rotate(f.phase + f.turn * f.y * 6);
        ctx.scale(r, r);
        ctx.stroke(crystal);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(x, f.y * h, r, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }

  function tick(now) {
    draw(Math.min(.06, Math.max(0, (now - previous) / 1000)));
    previous = now;
    frameId = requestAnimationFrame(tick);
  }

  function syncMotion() {
    cancelAnimationFrame(frameId);
    previous = performance.now();
    frameId = motion.matches ? null : requestAnimationFrame(tick);
  }

  function start() {
    if (!canvas.hidden) return;
    canvas.hidden = false;
    resize();
    if (!motion.matches) draw(0);
    window.addEventListener('resize', resize);
    motion.addEventListener('change', syncMotion);
    syncMotion();
  }

  function stop() {
    if (canvas.hidden) return;
    cancelAnimationFrame(frameId);
    frameId = null;
    window.removeEventListener('resize', resize);
    motion.removeEventListener('change', syncMotion);
    flakes.length = 0;
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
  }

  return { start, stop };
}
