/**
 * 互動式吉祥物拖曳控制器
 * 支援電腦滑鼠與手機觸控自由拖曳至頁面任何位置
 */
export function initMascotDrag(elementId = 'mascot-widget') {
  const mascot = document.getElementById(elementId);
  if (!mascot) return;

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let initialLeft = 0;
  let initialTop = 0;

  // 將位置限制在視窗安全範圍內
  const clampPosition = (left, top) => {
    const rect = mascot.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - rect.width);
    const maxTop = Math.max(0, window.innerHeight - rect.height);
    return {
      left: Math.min(Math.max(0, left), maxLeft),
      top: Math.min(Math.max(0, top), maxTop)
    };
  };

  mascot.addEventListener('pointerdown', (e) => {
    isDragging = true;
    mascot.classList.add('dragging');
    mascot.setPointerCapture(e.pointerId);

    const rect = mascot.getBoundingClientRect();
    // 首次拖曳時將 bottom/left 定位轉換為明確的 left/top，方便自由移動
    mascot.style.bottom = 'auto';
    mascot.style.right = 'auto';
    mascot.style.left = `${rect.left}px`;
    mascot.style.top = `${rect.top}px`;

    startX = e.clientX;
    startY = e.clientY;
    initialLeft = rect.left;
    initialTop = rect.top;

    e.preventDefault();
  });

  mascot.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    const clamped = clampPosition(initialLeft + dx, initialTop + dy);
    mascot.style.left = `${clamped.left}px`;
    mascot.style.top = `${clamped.top}px`;
  });

  const endDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    mascot.classList.remove('dragging');
    if (mascot.hasPointerCapture(e.pointerId)) {
      mascot.releasePointerCapture(e.pointerId);
    }
  };

  mascot.addEventListener('pointerup', endDrag);
  mascot.addEventListener('pointercancel', endDrag);

  // 視窗縮放時確保吉祥物仍位於可視範圍內
  window.addEventListener('resize', () => {
    if (mascot.style.left && mascot.style.top) {
      const currentLeft = parseFloat(mascot.style.left);
      const currentTop = parseFloat(mascot.style.top);
      const clamped = clampPosition(currentLeft, currentTop);
      mascot.style.left = `${clamped.left}px`;
      mascot.style.top = `${clamped.top}px`;
    }
  });
}
