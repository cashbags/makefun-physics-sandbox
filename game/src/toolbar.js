// The toolbar: the left rail of the yard. Part palette (1–6), material
// rack (5 stocks), delete, rotate, save/load, the twelve named contraptions,
// the eight contracts, and the storm caller. It is plain DOM over the
// canvas so the buttons stay legible at any zoom and the capture script
// can read the same labels the player does.
//
// The toolbar never touches the physics directly: every button calls back
// into the controller the main module owns.

import { PART_TYPES, MATERIAL_IDS, MATERIALS } from './materials.js';
import { CONTRACTS } from './contracts.js';
import { CONTRAPTIONS } from './contraptions.js';
import { STORM_FRONTS } from './world.js';
import { unlockAudio } from './audio.js';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Build the toolbar DOM into `mount` and wire it to `controller`.
 * Returns { refresh } — call it whenever the selection changes.
 */
export function buildToolbar(mount, controller) {
  const state = controller.state;
  mount.innerHTML = '';
  const root = el('div', 'toolbar');
  mount.appendChild(root);
  // Any toolbar click is a user gesture: unlock the yard's sound here.
  root.addEventListener('click', () => unlockAudio());

  const partsTitle = el('div', 'tb-title', 'PARTS');
  root.appendChild(partsTitle);
  const partButtons = {};
  for (const part of PART_TYPES) {
    const btn = el('button', 'tb-btn', `${part.key} · ${part.name.toUpperCase()}`);
    btn.title = part.blurb;
    btn.addEventListener('click', () => {
      controller.selectPart(part.id);
      refresh();
    });
    root.appendChild(btn);
    partButtons[part.id] = btn;
  }
  const delBtn = el('button', 'tb-btn tb-danger', 'DEL · DELETE');
  delBtn.title = 'Click a part to remove it. Costs nothing, pride aside.';
  delBtn.addEventListener('click', () => {
    state.selectedPart = 'delete';
    refresh();
  });
  root.appendChild(delBtn);
  partButtons.delete = delBtn;

  const matTitle = el('div', 'tb-title', 'MATERIAL');
  root.appendChild(matTitle);
  const matButtons = {};
  for (const id of MATERIAL_IDS) {
    const mat = MATERIALS[id];
    const btn = el('button', 'tb-btn tb-mat', `${mat.name.toUpperCase()} · $${mat.cost}`);
    btn.title = mat.blurb;
    btn.style.setProperty('--swatch', mat.color);
    btn.addEventListener('click', () => {
      controller.selectMaterial(id);
      refresh();
    });
    root.appendChild(btn);
    matButtons[id] = btn;
  }

  const toolTitle = el('div', 'tb-title', 'YARD TOOLS');
  root.appendChild(toolTitle);
  const toolRow = (label, fn, title) => {
    const btn = el('button', 'tb-btn', label);
    if (title) btn.title = title;
    btn.addEventListener('click', () => { fn(); refresh(); });
    root.appendChild(btn);
    return btn;
  };
  toolRow('ROTATE 45° / 15° [R]', () => {
    state.rotateStep = state.rotateStep === 45 ? 15 : 45;
  }, 'Snap angle for beams, ropes and pistons.');
  toolRow('SAVE BUILD [S]', () => controller.saveBuild(), 'Keep this build in the yard ledger.');
  toolRow('LOAD BUILD [L]', () => controller.loadBuild(), 'Bring back the saved build.');
  toolRow(controller.paused ? '▶ RESUME [SPACE]' : '❚❚ PAUSE [SPACE]', () => controller.togglePause(), 'Freeze the physics to build in peace.');
  toolRow('CLEAR YARD', () => controller.clearBuild(), 'Sweep every part off the quay.');

  const conTitle = el('div', 'tb-title', 'SALVAGE CONTRACTS');
  root.appendChild(conTitle);
  const contractSelect = el('select', 'tb-select');
  for (const c of CONTRACTS) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${c.name} — $${c.pay}`;
    contractSelect.appendChild(opt);
  }
  contractSelect.value = state.contractId;
  contractSelect.addEventListener('change', () => {
    controller.selectContract(contractSelect.value);
  });
  root.appendChild(contractSelect);
  const contractHint = el('div', 'tb-hint', '');
  root.appendChild(contractHint);

  const preTitle = el('div', 'tb-title', 'NAMED CONTRAPTIONS');
  root.appendChild(preTitle);
  const presetSelect = el('select', 'tb-select');
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Spawn a contraption…';
  presetSelect.appendChild(placeholder);
  for (const c of CONTRAPTIONS) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    presetSelect.appendChild(opt);
  }
  presetSelect.addEventListener('change', () => {
    if (!presetSelect.value) return;
    controller.spawnPreset(presetSelect.value);
    presetSelect.value = '';
    refresh();
  });
  root.appendChild(presetSelect);

  const stormTitle = el('div', 'tb-title', 'CALL A STORM');
  root.appendChild(stormTitle);
  for (const front of STORM_FRONTS) {
    const btn = el('button', 'tb-btn tb-storm', `☁ ${front.name.toUpperCase()} · ${front.seconds}s`);
    btn.title = `Wind ${front.wind} px/s with gusts to ${front.wind + front.gusts}.`;
    btn.addEventListener('click', () => controller.summonStorm(front.id));
    root.appendChild(btn);
  }

  const help = el('div', 'tb-hint', 'Drag beams, ropes and pistons. Click wheels, balloons and anchors. Joints snap to nearby pins. A build that survives the storm earns the yard’s respect — and its coin.');
  root.appendChild(help);

  function refresh() {
    for (const [id, btn] of Object.entries(partButtons)) {
      btn.classList.toggle('active', state.selectedPart === id);
    }
    for (const [id, btn] of Object.entries(matButtons)) {
      btn.classList.toggle('active', state.material === id);
    }
    const current = CONTRACTS.find((c) => c.id === state.contractId);
    if (current) {
      contractHint.textContent = current.hint;
      contractSelect.value = current.id;
    }
    const pauseBtn = [...root.querySelectorAll('.tb-btn')].find((b) => b.textContent.includes('PAUSE') || b.textContent.includes('RESUME'));
    if (pauseBtn) pauseBtn.textContent = state.paused ? '▶ RESUME [SPACE]' : '❚❚ PAUSE [SPACE]';
  }

  refresh();
  return { refresh };
}
