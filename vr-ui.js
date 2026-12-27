// Diegetic 3D RPG Dialogue & Combat Tablet for Meta Quest 2 / 3 WebXR immersive-vr.
// Mirrors live choices, Awakening Ritual weapon previews, Trial of Steel combat actions,
// d20 roll crests, and Act III Blackwood encounters directly from scene.js!
import * as THREE from 'three';

const PANEL_W = 1024;
const PANEL_H = 720;

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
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
  constructor(prompts = []) {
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

    this.speaker = 'THE VOICE OF THE LANTERN';
    this.speech = 'Step closer to the lantern, traveler. Begin the Awakening Ritual to forge your hero.';
    this.sourceLabel = 'LOCAL TOME';
    this.statusLine = '';
    this.rollBanner = '';
    this.choices = [];
    this.hoveredKey = null;
    this.hitZones = [];
    this.redraw();
  }

  setSpeaker(speaker, sourceLabel) {
    if (speaker) this.speaker = String(speaker).toUpperCase();
    if (typeof sourceLabel === 'string') this.sourceLabel = sourceLabel.toUpperCase();
    this.redraw();
  }

  setSpeech(text, sourceLabel) {
    this.speech = String(text || '');
    if (typeof sourceLabel === 'string') this.sourceLabel = sourceLabel.toUpperCase();
    this.redraw();
  }

  setStatusLine(line) {
    this.statusLine = String(line || '');
    this.redraw();
  }

  setRollBanner(banner) {
    this.rollBanner = String(banner || '');
    this.redraw();
  }

  setChoices(choices = []) {
    this.choices = choices.slice(0, 8);
    this.hoveredKey = null;
    this._layoutZones();
    this.redraw();
  }

  _layoutZones() {
    this.hitZones = [];
    const topY = this.statusLine ? 292 : 258;
    const availH = PANEL_H - topY - 38;
    const count = Math.max(1, this.choices.length);
    const gap = 8;
    const h = Math.min(62, Math.max(42, Math.floor((availH - gap * (count - 1)) / count)));

    let y = topY;
    this.choices.forEach((c, idx) => {
      const key = c.id != null ? String(c.id) : `c${idx}`;
      this.hitZones.push({
        key,
        num: idx + 1,
        label: String(c.label || ''),
        meta: c.meta ? String(c.meta) : '',
        muted: !!c.muted,
        disabled: !!c.disabled,
        action: typeof c.action === 'function' ? c.action : null,
        onHover: typeof c.onHover === 'function' ? c.onHover : null,
        x: 52,
        y,
        w: PANEL_W - 104,
        h,
      });
      y += h + gap;
    });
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

    // Borderless dark veil with razor-thin gold top & bottom rules
    const bg = ctx.createLinearGradient(0, 0, 0, PANEL_H);
    bg.addColorStop(0, 'rgba(4, 6, 12, 0.91)');
    bg.addColorStop(1, 'rgba(2, 3, 8, 0.97)');
    ctx.fillStyle = bg;
    ctx.fillRect(10, 10, PANEL_W - 20, PANEL_H - 20);

    ctx.strokeStyle = 'rgba(230, 186, 108, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(40, 18); ctx.lineTo(PANEL_W - 40, 18);
    ctx.moveTo(40, PANEL_H - 18); ctx.lineTo(PANEL_W - 40, PANEL_H - 18);
    ctx.stroke();

    // Speaker header + optional Roll Crest pill / mode label
    ctx.fillStyle = '#e6ba6c';
    ctx.font = '700 22px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.speaker, 56, 56);

    const rightText = this.rollBanner || this.sourceLabel;
    if (rightText) {
      ctx.fillStyle = this.rollBanner ? '#ffe5a3' : '#958e82';
      ctx.font = this.rollBanner ? '700 19px system-ui, sans-serif' : '600 17px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(rightText, PANEL_W - 56, 56);
    }

    // Speech / combat log line
    ctx.fillStyle = '#f3ede2';
    ctx.font = '400 28px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const quoted = this.statusLine ? this.speech : `“${this.speech.replace(/^[“"]|[”"]$/g, '')}”`;
    wrapText(ctx, quoted, 56, 90, PANEL_W - 112, 38, 3);

    // Optional combat HP/AC/Intent bar
    if (this.statusLine) {
      ctx.fillStyle = 'rgba(230, 186, 108, 0.14)';
      ctx.fillRect(52, 226, PANEL_W - 104, 42);
      ctx.strokeStyle = 'rgba(230, 186, 108, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(52, 226, PANEL_W - 104, 42);
      ctx.fillStyle = '#ffe5ad';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.statusLine, PANEL_W / 2, 247);
    } else {
      ctx.strokeStyle = 'rgba(230, 186, 108, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(56, 236); ctx.lineTo(PANEL_W - 56, 236);
      ctx.stroke();
    }

    // Interactive numbered RPG / Combat choices
    for (const z of this.hitZones) {
      const hovered = this.hoveredKey === z.key && !z.disabled;
      if (hovered) {
        const hg = ctx.createLinearGradient(z.x, 0, z.x + z.w * 0.85, 0);
        hg.addColorStop(0, 'rgba(230, 186, 108, 0.28)');
        hg.addColorStop(1, 'rgba(230, 186, 108, 0.04)');
        ctx.fillStyle = hg;
        ctx.fillRect(z.x, z.y, z.w, z.h);
      } else if (this.statusLine) {
        ctx.fillStyle = 'rgba(18, 22, 34, 0.55)';
        ctx.fillRect(z.x, z.y, z.w, z.h);
      }

      if (hovered || this.statusLine) {
        ctx.strokeStyle = hovered ? 'rgba(255, 229, 173, 0.65)' : 'rgba(230, 186, 108, 0.2)';
        ctx.lineWidth = 1.25;
        ctx.strokeRect(z.x, z.y, z.w, z.h);
      }

      const cy = z.y + z.h / 2;
      ctx.textBaseline = 'middle';

      ctx.fillStyle = z.disabled ? '#55524d' : (hovered ? '#ffe5ad' : '#968f84');
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(hovered ? '◆' : `${z.num}.`, z.x + 16, cy);

      ctx.fillStyle = z.disabled ? '#66625b' : (z.muted ? (hovered ? '#ffe5ad' : '#9e978b') : (hovered ? '#fff0cc' : '#eae2d3'));
      ctx.font = '400 27px Georgia, serif';
      ctx.fillText(z.label, z.x + 56, cy);

      if (z.meta) {
        ctx.fillStyle = z.disabled ? '#55524d' : (hovered ? '#ffd985' : '#c8a664');
        ctx.font = '600 18px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(z.meta, z.x + z.w - 18, cy);
      }
    }

    this.texture.needsUpdate = true;
  }
}
