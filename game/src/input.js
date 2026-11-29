// Input: mouse and keyboard for the yard. The canvas owns the pointer —
// drag to lay a beam, rope or piston, click to drop a wheel, balloon or
// anchor — and the page owns the keys: 1–6 pick a part, R rotates the snap
// angle, Del removes the nearest part, Space pauses, S saves, L loads.
// Every handler is a pure function of the game state so the capture script
// can drive the same paths without a human hand.

export function makeInputState() {
  return {
    mouse: { x: 0, y: 0, down: false },
    dragStart: null, // {x, y} while a drag part is being laid
    keys: new Set(),
  };
}

export function canvasPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 720,
  };
}

export function isDragPart(kind) {
  return kind === 'beam' || kind === 'rope' || kind === 'piston';
}

/** Snap an angle to the current rotation step (45° by default, 15° fine). */
export function snapAngle(dx, dy, stepDeg = 45) {
  const len = Math.hypot(dx, dy);
  if (len < 8) return { dx, dy };
  const step = (stepDeg * Math.PI) / 180;
  const a = Math.round(Math.atan2(dy, dx) / step) * step;
  return { dx: Math.cos(a) * len, dy: Math.sin(a) * len };
}

/**
 * Wire the canvas + document to a game controller. The controller is the
 * object the main module owns: { state, placePart, deleteNearest, togglePause,
 *   saveBuild, loadBuild, selectPart, selectMaterial, rotateStep, spawnPreset }.
 * Returns a detach function.
 */
export function bindInput(canvas, input, controller) {
  const onMove = (event) => {
    const p = canvasPoint(canvas, event.clientX, event.clientY);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  };
  const onDown = (event) => {
    const p = canvasPoint(canvas, event.clientX, event.clientY);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    const kind = controller.state.selectedPart;
    if (kind === 'delete') {
      controller.deleteNearest(p.x, p.y);
      return;
    }
    if (isDragPart(kind)) {
      input.dragStart = { x: p.x, y: p.y };
    } else {
      controller.placePart(kind, p.x, p.y, p.x, p.y);
    }
  };
  const onUp = (event) => {
    const p = canvasPoint(canvas, event.clientX, event.clientY);
    input.mouse.down = false;
    if (!input.dragStart) return;
    const start = input.dragStart;
    input.dragStart = null;
    const snapped = snapAngle(p.x - start.x, p.y - start.y, controller.state.rotateStep);
    const endX = start.x + snapped.dx;
    const endY = start.y + snapped.dy;
    if (Math.hypot(endX - start.x, endY - start.y) < 12) return;
    controller.placePart(controller.state.selectedPart, start.x, start.y, endX, endY);
  };
  const onKey = (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT' || event.target.tagName === 'TEXTAREA')) return;
    const k = event.key.toLowerCase();
    input.keys.add(k);
    const partKeys = { 1: 'beam', 2: 'wheel', 3: 'piston', 4: 'balloon', 5: 'rope', 6: 'anchor' };
    if (partKeys[event.key]) {
      controller.selectPart(partKeys[event.key]);
      event.preventDefault();
    } else if (k === 'r') {
      controller.state.rotateStep = controller.state.rotateStep === 45 ? 15 : 45;
    } else if (k === ' ' || k === 'spacebar') {
      controller.togglePause();
      event.preventDefault();
    } else if (k === 's') {
      controller.saveBuild();
    } else if (k === 'l') {
      controller.loadBuild();
    } else if (k === 'delete' || k === 'backspace') {
      controller.state.selectedPart = 'delete';
      controller.refreshToolbar();
    } else if (k === 'escape') {
      controller.selectPart('beam');
      input.dragStart = null;
    }
  };
  const onKeyUp = (event) => input.keys.delete(event.key.toLowerCase());

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  return () => {
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('keyup', onKeyUp);
  };
}
