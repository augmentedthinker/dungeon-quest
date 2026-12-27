// Diegetic 3D RPG Dialogue Tablet for Meta Quest 2 / 3 WebXR immersive-vr.
// Styled to match the borderless Elden Ring / BG3 aesthetic with vertical numbered choices.
import * as THREE from 'three';

const PANEL_W = 1024;
const PANEL_H = 720;

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let drawn = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      drawn++;
      line = words[i];
      if (drawn >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let out = rest;
        while (ctx.measureText(out).width > maxWidth && out.length > 4) out = out.slice(0, -2);
        ctx.fillText(out === rest ? out : out.trim() + '…', x, y);
        return;
      }
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
}

export class VRDialoguePanel {
  constructor(prompts) {
    this.prompts = prompts;
    this.canvas = document.createElement('canvas');
    this.canvas.width = PANEL_W;
    this.canvas.height = PANEL_H;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;

    this.group = new THREE.Group();
    this.group.visible = false;

    const geo = new THREE.PlaneGeometry(2.7, 1.9);
    const mat = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, mat);
    this.group.add(this.mesh);

    this.speech = 'Step closer to the lantern, traveler. Tell me what you wish to know of the dice—or the Barrow beyond this hall.';
    this.sourceLabel = '';
    this.hoveredKey = null;
    this.hitZones = [];
    this._layoutZones();
    this.redraw();
  }

  _layoutZones() {
    this.hitZones = [];
    const items = [
      ...this.prompts.slice(0, 6),
      { id: 'roll', label: 'Cast the twenty-sided die.' },
      { id: 'close', label: 'Step back.' },
    ];
    let y = 264;
    const h = 48;
    const gap = 4;
    items.forEach((p, idx) => {
      this.hitZones.push({
        key: p.id,
        num: idx + 1,
        label: p.label,
        x: 56,
        y,
        w: PANEL_W - 112,
        h,
      });
      y += h + gap;
    });
  }

  setSpeech(text, sourceLabel = '') {
    this.speech = String(text || '');
    this.sourceLabel = sourceLabel;
    this.redraw();
  }

  setHovered(key) {
    if (this.hoveredKey === key) return false;
    this.hoveredKey = key;
    this.redraw();
    return true;
  }

  hitTestUV(uv) {
    if (!uv) return null;
    const cx = uv.x * PANEL_W;
    const cy = (1 - uv.y) * PANEL_H;
    for (const z of this.hitZones) {
      if (cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) return z;
    }
    return null;
  }

  redraw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, PANEL_W, PANEL_H);

    // Subtle dark gradient veil with razor-thin gold top & bottom rule (no boxy web chrome)
    const bg = ctx.createLinearGradient(0, 0, 0, PANEL_H);
    bg.addColorStop(0, 'rgba(4, 5, 10, 0.88)');
    bg.addColorStop(1, 'rgba(2, 3, 7, 0.96)');
    ctx.fillStyle = bg;
    ctx.fillRect(10, 10, PANEL_W - 20, PANEL_H - 20);

    ctx.strokeStyle = 'rgba(230, 186, 108, 0.58)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(40, 16); ctx.lineTo(PANEL_W - 40, 16);
    ctx.moveTo(40, PANEL_H - 16); ctx.lineTo(PANEL_W - 40, PANEL_H - 16);
    ctx.stroke();

    // Speaker plate
    ctx.fillStyle = '#e6ba6c';
    ctx.font = '700 24px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('THE VOICE OF THE LANTERN', 58, 60);

    if (this.sourceLabel) {
      ctx.fillStyle = '#8b857b';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(this.sourceLabel.toUpperCase(), PANEL_W - 58, 60);
    }

    // Speech line
    ctx.fillStyle = '#f3ede2';
    ctx.font = '400 30px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    wrapText(ctx, `“${this.speech}”`, 58, 96, PANEL_W - 116, 40, 3);

    // Subtle divider
    ctx.strokeStyle = 'rgba(230, 186, 108, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(58, 240); ctx.lineTo(PANEL_W - 58, 240);
    ctx.stroke();

    // Vertical numbered RPG choice list
    for (const z of this.hitZones) {
      const hovered = this.hoveredKey === z.key;
      if (hovered) {
        const hg = ctx.createLinearGradient(z.x, 0, z.x + z.w * 0.8, 0);
        hg.addColorStop(0, 'rgba(230, 186, 108, 0.24)');
        hg.addColorStop(1, 'rgba(230, 186, 108, 0)');
        ctx.fillStyle = hg;
        ctx.fillRect(z.x, z.y, z.w, z.h);
      }

      ctx.textBaseline = 'middle';
      const cy = z.y + z.h / 2;

      ctx.fillStyle = hovered ? '#ffe5ad' : '#7a756c';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(hovered ? '◆' : `${z.num}.`, z.x + 12, cy);

      ctx.fillStyle = z.key === 'close' ? (hovered ? '#ffe5ad' : '#969084') : (hovered ? '#ffe5ad' : '#dcd4c6');
      ctx.font = '400 27px Georgia, serif';
      ctx.fillText(z.label, z.x + 54, cy);
    }

    this.texture.needsUpdate = true;
  }
}
