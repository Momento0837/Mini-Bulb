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

function createTreeEditor(root) {
  const branches = root.querySelector('#branches');
  const stock = root.querySelector('#stock');
  const status = root.querySelector('#decorStatus');
  const retry = root.querySelector('#retryButton');
  const emptyRetry = root.querySelector('#emptyRetry');
  const slots = new Map();
  let picked = null;

  function updateStatus() {
    const count = branches.childElementCount;
    if (!slots.size) status.textContent = '이번에는 모은 전구가 없어요';
    else if (count === slots.size) status.textContent = '전구를 모두 달았어요!';
    else status.textContent = '전구를 트리에 달아 주세요  ·  ' + count + ' / ' + slots.size;
  }

  function open(items) {
    emptyRetry.hidden = !!items.length;
    stock.hidden = retry.hidden = !items.length;
    for (const item of items) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.append(item);
      stock.append(slot);
      slots.set(item, slot);
    }
    updateStatus();
    status.focus();
  }

  function move(x, y) {
    picked.item.style.left = x + 'px';
    picked.item.style.top = y + 'px';
  }

  function pick(item, x, y, pointerId) {
    const { left, top } = item.style;
    picked = { item, left, top, parent: item.parentElement, x, y, pointerId };
    item.classList.add('picked');
    root.classList.add('holding');
    root.append(item);
    move(x, y);
    if (pointerId != null) root.setPointerCapture(pointerId);
    else item.focus();
  }

  // 새 전구를 만들지 않고 같은 버튼 하나를 보관 자리와 트리 사이에서 옮긴다.
  function place(parent, left = '', top = '') {
    const { item, pointerId } = picked;
    picked = null;
    if (pointerId != null && root.hasPointerCapture(pointerId)) root.releasePointerCapture(pointerId);
    item.style.left = left;
    item.style.top = top;
    item.classList.remove('picked');
    root.classList.remove('holding');
    parent.append(item);
    updateStatus();
    if (document.activeElement === document.body && pointerId == null) item.focus();
  }

  function cancel() {
    if (!picked) return false;
    place(picked.parent, picked.left, picked.top);
    return true;
  }

  function drop(x, y) {
    const tree = branches.getBoundingClientRect();
    const u = (x - tree.left) / tree.width, v = (y - tree.top) / tree.height;
    const tray = stock.getBoundingClientRect();
    if (x >= tray.left && x <= tray.right && y >= tray.top && y <= tray.bottom) {
      place(slots.get(picked.item));
    } else if (onBranch(u, v)) {
      place(branches, u * 100 + '%', v * 100 + '%');
    } else {
      cancel();
    }
  }

  root.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || !slots.size || e.target.closest('.icon-button')) return;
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
    if (Math.hypot(e.clientX - picked.x, e.clientY - picked.y) >= 6) drop(e.clientX, e.clientY);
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
    const point = e.target.parentElement === branches ? rect : tree;
    pick(e.target, point.left + point.width / 2, point.top + point.height / 2, null);
  });
  root.addEventListener('keydown', e => {
    if (!picked || e.ctrlKey || e.metaKey || e.altKey) return;
    const rect = picked.item.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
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

  function clear() {
    cancel();
    slots.clear();
    branches.replaceChildren();
    stock.replaceChildren();
  }

  return { open, clear, cancel };
}
