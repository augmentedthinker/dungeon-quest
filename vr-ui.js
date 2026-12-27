// Diegetic 3D CanvasTexture Dialogue Panel for Meta Quest 2 WebXR immersive-vr.
// Redraws ONLY when text, hover index, or open state changes so Quest 2 stays silky smooth.
import * as THREE from 'three';

const PANEL_W = 1024;
const PANEL_H = 640;

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 5) {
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
        // Clamp final line cleanly with ellipsis if remaining words overflow
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let out = rest;
        while (ctx.measureText(out).width > maxWidth && out.length > 4) {
          out = out.slice(0, -2);
        }
        ctx.fillText(out === rest ? out : out.trim() + '…', x, y);
        return;
      }
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class VRDialoguePanel {
  constructor(prompts) {
    this.prompts = prompts; // [{ id, label }]
    this.canvas = document.createElement('canvas');
    this.canvas.width = PANEL_W;
    this.canvas.height = PANEL_H;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;

    this.group = new THREE.Group();
    this.group.visible = false;

    const geo = new THREE.PlaneGeometry(2.6, 1.62);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.group.add(this.mesh);

    // Subtle brass backing halo rim
    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(2.66, 1.68),
      new THREE.MeshBasicMaterial({ color: 0xf0be67, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    frame.position.z = -0.012;
    this.group.add(frame);

    this.speech = 'Step closer to the lantern, traveler. Point at any question below and pull Trigger—or press X to cast the floating die.';
    this.sourceLabel = 'Local Tome';
    this.hoveredKey = null; // prompt id or 'close' or 'roll-btn'
    this.hitZones = [];     // [{ key, label, x, y, w, h }] in canvas px
    this._layoutZones();
    this.redraw();
  }

  _layoutZones() {
    this.hitZones = [];
    // Close pill top-right
    this.hitZones.push({ key: 'close', label: 'Close (B)', x: 842, y: 28, w: 142, h: 48 });

    // 2 rows x 4 prompt buttons
    const cols = 4;
    const padX = 40;
    const gap = 14;
    const btnW = (PANEL_W - padX * 2 - gap * (cols - 1)) / cols;
    const btnH = 112;
    const startY = 368;

    this.prompts.slice(0, 8).forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      this.hitZones.push({
        key: p.id,
        label: p.label,
        isRoll: p.id === 'roll',
        x: padX + col * (btnW + gap),
        y: startY + row * (btnH + gap),
        w: btnW,
        h: btnH,
      });
    });
  }

  setSpeech(text, sourceLabel = 'Local Tome') {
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
      if (cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) {
        return z;
      }
    }
    return null;
  }

  redraw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, PANEL_W, PANEL_H);

    // Dark obsidian glass background
    const bg = ctx.createLinearGradient(0, 0, 0, PANEL_H);
    bg.addColorStop(0, 'rgba(13, 16, 24, 0.94)');
    bg.addColorStop(1, 'rgba(8, 10, 16, 0.97)');
    roundRect(ctx, 6, 6, PANEL_W - 12, PANEL_H - 12, 28);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(240, 190, 103, 0.72)';
    ctx.stroke();

    // Header
    ctx.fillStyle = '#ffe3a8';
    ctx.font = '700 34px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('The Dungeon Master', 42, 54);

    // Source badge
    roundRect(ctx, 398, 34, 152, 36, 18);
    ctx.fillStyle = this.sourceLabel.includes('Gemini') ? 'rgba(34, 92, 58, 0.8)' : 'rgba(72, 52, 20, 0.82)';
    ctx.fill();
    ctx.strokeStyle = this.sourceLabel.includes('Gemini') ? '#6cc48c' : '#f0be67';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = this.sourceLabel.includes('Gemini') ? '#c6f2d6' : '#ffe3a8';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.sourceLabel, 474, 53);

    // Divider line
    ctx.strokeStyle = 'rgba(240, 190, 103, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 96);
    ctx.lineTo(PANEL_W - 40, 96);
    ctx.stroke();

    // Speech body
    ctx.fillStyle = '#f4eee2';
    ctx.font = '400 28px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    wrapText(ctx, `“${this.speech}”`, 44, 122, PANEL_W - 88, 42, 5);

    // Hint strip
    ctx.fillStyle = '#a89f90';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Point & pull Trigger to ask · Left Stick walks · Right Stick snap-turns', 42, 336);

    // Buttons
    for (const z of this.hitZones) {
      const hovered = this.hoveredKey === z.key;
      roundRect(ctx, z.x, z.y, z.w, z.h, z.key === 'close' ? 24 : 16);
      if (z.key === 'close') {
        ctx.fillStyle = hovered ? '#8f2d24' : 'rgba(42, 22, 22, 0.9)';
        ctx.strokeStyle = hovered ? '#ffb0a6' : 'rgba(235, 111, 111, 0.55)';
      } else if (z.isRoll) {
        ctx.fillStyle = hovered ? '#285687' : 'rgba(20, 36, 56, 0.92)';
        ctx.strokeStyle = hovered ? '#b8dcff' : 'rgba(132, 186, 232, 0.65)';
      } else {
        ctx.fillStyle = hovered ? '#3e3322' : 'rgba(24, 28, 40, 0.92)';
        ctx.strokeStyle = hovered ? '#ffe3a8' : 'rgba(240, 190, 103, 0.34)';
      }
      ctx.fill();
      ctx.lineWidth = hovered ? 3.5 : 2;
      ctx.stroke();

      ctx.fillStyle = z.key === 'close' ? '#ffeded' : (hovered ? '#fff7e0' : '#f0e9dd');
      ctx.font = z.key === 'close' ? '700 20px system-ui, sans-serif' : '600 21px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (z.key === 'close') {
        ctx.fillText(z.label, z.x + z.w / 2, z.y + z.h / 2);
      } else {
        // Wrap button label into up to 3 lines cleanly
        const words = z.label.split(' ');
        const lines = [];
        let cur = '';
        for (const w of words) {
          const test = cur ? cur + ' ' + w : w;
          if (ctx.measureText(test).width > z.w - 24 && cur) {
            lines.push(cur);
            cur = w;
          } else cur = test;
        }
        if (cur) lines.push(cur);
        const lh = 26;
        const topY = z.y + z.h / 2 - ((lines.length - 1) * lh) / 2;
        lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, z.x + z.w / 2, topY + i * lh));
      }
    }

    this.texture.needsUpdate = true;
  }
}
