(() => {
  'use strict';

  const models = {
    apex: { name: '赤隼', model: 'APEX', detail: '低鼻楔形车身 · 中置跑车' },
    gt: { name: '翠影 GT', model: 'GRAND TOURER', detail: '修长引擎盖 · 溜背双门 GT' },
    pulse: { name: '冰脉', model: 'PULSE', detail: '紧凑短尾 · 未来感轿跑' }
  };
  const storageKey = 'saltline-garage-car';
  const initialAngle = 2.18;

  function create() {
    const root = document.getElementById('garage');
    const preview = document.getElementById('garage-preview');
    const ctx = preview.getContext('2d');
    const buttons = [...root.querySelectorAll('button[data-car]')];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let selected = 'apex';
    try {
      const saved = localStorage.getItem(storageKey);
      if (Object.hasOwn(models, saved)) selected = saved;
    } catch { /* Keep the current choice in memory. */ }

    let angle = initialAngle;
    let pointer = null;
    let lastX = 0;
    let lastFrame = null;
    let lastSector = null;
    let turntable = true;

    function draw() {
      const sector = Math.round(angle * 128 / (2 * Math.PI));
      if (sector === lastSector) return;
      lastSector = sector;
      ctx.clearRect(0, 0, preview.width, preview.height);
      RaceArt.drawChaseCar(ctx, preview.width / 2, preview.height * .69,
        sector * 2 * Math.PI / 128, selected, 12);
    }

    function showCar() {
      const car = models[selected];
      root.dataset.car = selected;
      document.getElementById('garage-name').textContent = car.name;
      document.getElementById('garage-model').textContent = car.model;
      document.getElementById('garage-detail').textContent = car.detail;
      preview.setAttribute('aria-label', car.name + '，可旋转的赛车预览');
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.car === selected));
      }
      angle = initialAngle;
      turntable = true;
      lastFrame = null;
      lastSector = null;
      draw();
    }

    function select(kind) {
      if (selected === kind) return;
      selected = kind;
      showCar();
      try { localStorage.setItem(storageKey, selected); } catch { /* Keep the current choice in memory. */ }
    }

    for (const button of buttons) {
      const kind = button.dataset.car;
      const thumb = button.querySelector('canvas');
      RaceArt.drawChaseCar(thumb.getContext('2d'), thumb.width / 2, thumb.height * .71,
        initialAngle, kind, thumb.width / 43);
      button.addEventListener('click', () => select(kind));
    }

    preview.addEventListener('pointerdown', event => {
      if (pointer !== null || event.button !== 0) return;
      pointer = event.pointerId;
      lastX = event.clientX;
      turntable = false;
      preview.setPointerCapture(pointer);
    });
    preview.addEventListener('pointermove', event => {
      if (pointer !== event.pointerId) return;
      angle += (event.clientX - lastX) * 2 * Math.PI / preview.clientWidth;
      lastX = event.clientX;
      draw();
    });
    preview.addEventListener('lostpointercapture', event => {
      if (pointer === event.pointerId) pointer = null;
    });

    function browse(direction) {
      const index = buttons.findIndex(button => button.dataset.car === selected);
      const next = buttons[(index + direction + buttons.length) % buttons.length];
      select(next.dataset.car);
      if (buttons.includes(document.activeElement)) next.focus({ preventScroll: true });
    }

    function animate(now) {
      if (!turntable || reducedMotion.matches) return;
      const dt = lastFrame === null ? 0 : Math.min(now - lastFrame, 80);
      lastFrame = now;
      angle += dt * .00018;
      draw();
    }

    showCar();
    return { get car() { return selected; }, browse, animate, showCar };
  }
  window.RaceGarage = { create };
})();
