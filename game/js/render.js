// Canvas rendering: parchment chart, obsidian walls, vermilion hero, emerald exit.
import { keyOf } from './maze-gen.js';
import { coneTiles } from './sentinels.js';

export const VIEW = { w: 1180, h: 640, mazePx: 604, ox: 18, oy: 18, panelX: 642 };

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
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

export function tileSize(state) { return VIEW.mazePx / state.size; }
export function tileCenter(state, x, y) {
  const t = tileSize(state);
  return { px: VIEW.ox + (x + 0.5) * t, py: VIEW.oy + (y + 0.5) * t, t };
}

function labelPill(ctx, text, px, py, bg, fg, fontPx) {
  ctx.save();
  ctx.font = '900 ' + (fontPx || 15) + 'px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = bg;
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, px - w / 2, py - 13, w, 26, 13);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, px, py + 1);
  ctx.restore();
}

function drawFloorAndWalls(ctx, state, time) {
  const t = tileSize(state);
  for (let y = 0; y < state.size; y++) {
    for (let x = 0; x < state.size; x++) {
      const px = VIEW.ox + x * t, py = VIEW.oy + y * t;
      const k = keyOf(x, y);
      if (state.grid[y][x] === 1) continue;
      const charted = state.charted.has(k);
      if (state.pits.has(k)) {
        ctx.fillStyle = '#05070d';
        ctx.fillRect(px, py, t + 1, t + 1);
        ctx.strokeStyle = 'rgba(120,90,60,.55)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px + 3, py + t * 0.3); ctx.lineTo(px + t * 0.45, py + t * 0.55); ctx.lineTo(px + t - 3, py + t * 0.35);
        ctx.stroke();
        continue;
      }
      if (charted) {
        const warm = 0.92 + hash2(x, y) * 0.08;
        ctx.fillStyle = 'rgb(' + Math.round(239 * warm) + ',' + Math.round(226 * warm) + ',' + Math.round(198 * warm) + ')';
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#4d5f92' : '#455687';
      }
      ctx.fillRect(px, py, t + 1, t + 1);
      ctx.strokeStyle = charted ? 'rgba(138,92,42,.35)' : 'rgba(10,14,26,.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, t, t);
      if (!charted) {
        ctx.fillStyle = 'rgba(150,170,220,.16)';
        ctx.fillRect(px + t / 2 - 1, py + t / 2 - 1, 2, 2);
      }
      if (state.scars.has(k)) {
        ctx.strokeStyle = 'rgba(197,80,38,.85)'; ctx.lineWidth = Math.max(2, t * 0.09);
        ctx.beginPath();
        ctx.moveTo(px + 4, py + t - 4); ctx.lineTo(px + t - 4, py + 4);
        ctx.moveTo(px + 4, py + 4); ctx.lineTo(px + t - 4, py + t - 4);
        ctx.stroke();
      }
      if (state.crumble.has(k)) {
        ctx.strokeStyle = charted ? '#8a5c2a' : '#c98a3a'; ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px + t * 0.15, py + t * 0.2); ctx.lineTo(px + t * 0.5, py + t * 0.5);
        ctx.lineTo(px + t * 0.35, py + t * 0.85); ctx.moveTo(px + t * 0.5, py + t * 0.5);
        ctx.lineTo(px + t * 0.85, py + t * 0.65);
        ctx.stroke();
      }
      const arrow = state.oneWay.get(k);
      if (arrow) {
        ctx.save();
        ctx.translate(px + t / 2, py + t / 2);
        ctx.rotate(Math.atan2(arrow.y, arrow.x));
        ctx.fillStyle = '#19d3ff';
        ctx.strokeStyle = '#06384a'; ctx.lineWidth = 1.4;
        for (const off of [-t * 0.18, t * 0.12]) {
          ctx.beginPath();
          ctx.moveTo(off - t * 0.14, -t * 0.26); ctx.lineTo(off + t * 0.18, 0); ctx.lineTo(off - t * 0.14, t * 0.26);
          ctx.lineTo(off - t * 0.02, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
      if (state.rubble.has(k)) {
        ctx.fillStyle = '#7c869c';
        for (let i = 0; i < 5; i++) {
          const rx = px + 4 + hash2(x * 7 + i, y) * (t - 12);
          const ry = py + 4 + hash2(x, y * 7 + i) * (t - 12);
          ctx.beginPath(); ctx.arc(rx, ry, 3 + hash2(i, x + y) * 4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  // Breadcrumb ink line through the charted trail.
  if (state.trailPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(212,136,28,.9)';
    ctx.lineWidth = Math.max(3, t * 0.16);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([0.1, t * 0.34]);
    ctx.beginPath();
    state.trailPoints.forEach((p, i) => {
      const c = tileCenter(state, p.x, p.y);
      if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
    });
    ctx.stroke();
    ctx.restore();
  }
  // Raised obsidian wall blocks with bevel + cast shadow.
  for (let y = 0; y < state.size; y++) {
    for (let x = 0; x < state.size; x++) {
      if (state.grid[y][x] !== 1) continue;
      const px = VIEW.ox + x * t, py = VIEW.oy + y * t;
      const k = keyOf(x, y);
      const grad = ctx.createLinearGradient(px, py, px, py + t);
      grad.addColorStop(0, '#232f4f'); grad.addColorStop(0.3, '#18223c'); grad.addColorStop(1, '#0e1526');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, t + 1, t + 1);
      const floorAbove = y > 0 && state.grid[y - 1][x] === 0;
      const floorBelow = y < state.size - 1 && state.grid[y + 1][x] === 0;
      const floorLeft = x > 0 && state.grid[y][x - 1] === 0;
      const floorRight = x < state.size - 1 && state.grid[y][x + 1] === 0;
      ctx.fillStyle = 'rgba(205,220,255,.75)';
      if (floorAbove) ctx.fillRect(px, py, t + 1, Math.max(3, t * 0.13));
      if (floorLeft) ctx.fillRect(px, py, Math.max(2, t * 0.08), t + 1);
      ctx.fillStyle = 'rgba(3,5,10,.8)';
      if (floorBelow) ctx.fillRect(px, py + t - Math.max(3, t * 0.14), t + 1, Math.max(3, t * 0.14));
      if (floorRight) ctx.fillRect(px + t - Math.max(2, t * 0.08), py, Math.max(2, t * 0.08), t + 1);
      ctx.strokeStyle = 'rgba(8,10,18,.55)'; ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, t, t);
      if (hash2(x * 3, y * 5) > 0.82) {
        ctx.fillStyle = 'rgba(74,160,90,.75)';
        ctx.beginPath(); ctx.arc(px + t * 0.25, py + t * 0.3, t * 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(px + t * 0.38, py + t * 0.22, t * 0.07, 0, Math.PI * 2); ctx.fill();
      }
      if (state.cracked.has(k)) {
        ctx.fillStyle = '#6e4a22';
        ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
        ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 2, t - 4, t - 4);
        const pulse = 0.65 + Math.sin(time * 5 + x) * 0.35;
        ctx.strokeStyle = 'rgba(255,210,120,' + pulse + ')'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(px + t * 0.2, py + 3); ctx.lineTo(px + t * 0.48, py + t * 0.42);
        ctx.lineTo(px + t * 0.34, py + t - 3); ctx.moveTo(px + t * 0.48, py + t * 0.42);
        ctx.lineTo(px + t * 0.82, py + t * 0.6); ctx.moveTo(px + t * 0.48, py + t * 0.42);
        ctx.lineTo(px + t * 0.7, py + t * 0.14);
        ctx.stroke();
      }
    }
  }
}

function drawPickups(ctx, state, time) {
  const t = tileSize(state);
  for (const gem of state.gems) {
    if (gem.taken) continue;
    const c = tileCenter(state, gem.x, gem.y);
    const bob = Math.sin(time * 4 + gem.x * 2 + gem.y) * t * 0.06;
    ctx.save();
    ctx.translate(c.px, c.py + bob);
    ctx.shadowColor = '#19d3ff'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#35e0ff'; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -t * 0.34); ctx.lineTo(t * 0.26, 0); ctx.lineTo(0, t * 0.38); ctx.lineTo(-t * 0.26, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.arc(-t * 0.07, -t * 0.12, t * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (state.keyItem && !state.keyItem.taken) {
    const c = tileCenter(state, state.keyItem.x, state.keyItem.y);
    const bob = Math.sin(time * 3.4) * 3;
    ctx.save();
    ctx.translate(c.px, c.py + bob); ctx.rotate(-0.5);
    ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 18;
    ctx.strokeStyle = '#ffb02e'; ctx.fillStyle = '#ffb02e'; ctx.lineWidth = Math.max(4, t * 0.16);
    ctx.beginPath(); ctx.arc(-t * 0.22, 0, t * 0.24, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-t * 0.02, 0); ctx.lineTo(t * 0.48, 0); ctx.stroke();
    ctx.fillRect(t * 0.3, 0, t * 0.12, t * 0.26);
    ctx.fillRect(t * 0.46, 0, t * 0.12, t * 0.34);
    ctx.restore();
    labelPill(ctx, 'KEY', c.px, c.py - t * 0.78, '#7a4a00', '#ffe9b8', 14);
  }
  if (state.gate && !state.gate.open) {
    const px = VIEW.ox + state.gate.x * t, py = VIEW.oy + state.gate.y * t;
    ctx.fillStyle = '#5a3a08'; ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
    ctx.fillStyle = '#ffb02e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * (t - 6) / 4, py + 3, Math.max(3, t * 0.11), t - 6);
    ctx.fillRect(px + 2, py + t * 0.42, t - 4, Math.max(3, t * 0.14));
    const c = tileCenter(state, state.gate.x, state.gate.y);
    ctx.fillStyle = '#2a1d08';
    ctx.beginPath(); ctx.arc(c.px, c.py, t * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9b8'; ctx.font = '900 ' + Math.round(t * 0.34) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🔒', c.px, c.py + 1);
    labelPill(ctx, 'GATE', c.px, py - 8, '#7a4a00', '#ffe9b8', 13);
  }
}

function drawExitAndStart(ctx, state, time) {
  const t = tileSize(state);
  const s = tileCenter(state, state.start.x, state.start.y);
  ctx.save();
  ctx.strokeStyle = '#ff3b1d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.px - t * 0.3, s.py + t * 0.36); ctx.lineTo(s.px - t * 0.3, s.py - t * 0.4); ctx.stroke();
  ctx.fillStyle = '#ff3b1d';
  ctx.beginPath(); ctx.moveTo(s.px - t * 0.3, s.py - t * 0.4); ctx.lineTo(s.px + t * 0.34, s.py - t * 0.24);
  ctx.lineTo(s.px - t * 0.3, s.py - t * 0.06); ctx.closePath(); ctx.fill();
  ctx.restore();
  labelPill(ctx, 'START', s.px + t * 0.55, s.py + t * 0.62, '#8f1400', '#fff', 13);

  const e = tileCenter(state, state.exit.x, state.exit.y);
  const pulse = 1 + Math.sin(time * 4) * 0.08;
  ctx.save();
  const glow = ctx.createRadialGradient(e.px, e.py, 2, e.px, e.py, t * 1.9 * pulse);
  glow.addColorStop(0, 'rgba(16,232,138,.75)'); glow.addColorStop(1, 'rgba(16,232,138,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(e.px, e.py, t * 1.9 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.translate(e.px, e.py); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#063d27'; ctx.strokeStyle = '#10e88a'; ctx.lineWidth = 4;
  roundRect(ctx, -t * 0.42, -t * 0.52, t * 0.84, t * 1.04, t * 0.34); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#10e88a';
  roundRect(ctx, -t * 0.3, -t * 0.4, t * 0.6, t * 0.8, t * 0.24); ctx.fill();
  ctx.fillStyle = '#eafff4';
  ctx.beginPath(); ctx.arc(0, -t * 0.08, t * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-t * 0.05, -t * 0.02, t * 0.1, t * 0.3);
  ctx.restore();
  labelPill(ctx, state.gate && !state.gate.open ? 'EXIT 🔒' : 'EXIT ★', e.px - t * 0.4,
    state.exit.y < 2 ? e.py + t * 1.05 : e.py - t * 0.95, '#045c36', '#eafff4', 17);
}

function drawSentinels(ctx, state, time) {
  const t = tileSize(state);
  for (const s of state.sentinels) {
    if (s.frozen <= 0) {
      for (const tile of coneTiles(state.grid, s)) {
        const px = VIEW.ox + tile.x * t, py = VIEW.oy + tile.y * t;
        ctx.fillStyle = 'rgba(255,45,45,' + (0.16 + tile.heat * 0.3) + ')';
        ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
      }
    }
  }
  for (const s of state.sentinels) {
    const c = tileCenter(state, s.px, s.py);
    const r = t * 0.54;
    ctx.save();
    ctx.translate(c.px, c.py);
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.ellipse(0, r * 0.85, r * 0.85, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    const body = ctx.createLinearGradient(0, -r, 0, r);
    if (s.frozen > 0) { body.addColorStop(0, '#bfe9ff'); body.addColorStop(1, '#4a90c4'); }
    else { body.addColorStop(0, '#8f1d2c'); body.addColorStop(1, '#3d0a14'); }
    ctx.fillStyle = body; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = s.frozen > 0 ? '#9adcff' : '#ff2233';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 0.92); ctx.lineTo(r * 0.55, -r * 1.28); ctx.lineTo(r * 0.3, -r * 0.72);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = s.frozen > 0 ? '#e8f7ff' : '#c8d4f0';
    ctx.beginPath(); ctx.arc(0, -r * 0.34, r * 0.62, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#c8d4f0'; ctx.lineWidth = Math.max(2.4, t * 0.09);
    ctx.beginPath();
    ctx.moveTo(s.facing.x * r * 0.5 - s.facing.y * r * 0.7, s.facing.y * r * 0.5 + s.facing.x * r * 0.7);
    ctx.lineTo(s.facing.x * r * 1.25 - s.facing.y * r * 0.7, s.facing.y * r * 1.25 + s.facing.x * r * 0.7);
    ctx.stroke();
    const eyeGlow = s.frozen > 0 ? '#9adcff' : (Math.sin(time * 6) > 0 ? '#ff2233' : '#ff6677');
    ctx.fillStyle = eyeGlow; ctx.shadowColor = eyeGlow; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(s.facing.x * r * 0.34 - s.facing.y * r * 0.28, -r * 0.1 + s.facing.y * r * 0.3, r * 0.19, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s.facing.x * r * 0.34 + s.facing.y * r * 0.28, -r * 0.1 + s.facing.y * r * 0.3, r * 0.19, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    if (s.frozen > 0) {
      ctx.font = '900 ' + Math.round(t * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('❄', 0, -r * 1.05);
    }
    ctx.restore();
  }
}

function drawHero(ctx, state, time) {
  const t = tileSize(state);
  const hero = state.hero;
  const c = tileCenter(state, hero.px, hero.py);
  const bob = hero.moving ? Math.abs(Math.sin(time * 16)) * t * 0.07 : Math.sin(time * 3) * t * 0.02;
  const r = t * 0.56;
  ctx.save();
  const halo = ctx.createRadialGradient(c.px, c.py - bob, 2, c.px, c.py - bob, t * 2.3);
  halo.addColorStop(0, 'rgba(255,176,46,.5)'); halo.addColorStop(0.55, 'rgba(255,120,31,.16)');
  halo.addColorStop(1, 'rgba(255,120,31,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(c.px, c.py - bob, t * 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.translate(c.px, c.py - bob);
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.92 + bob, r * 0.9, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const cloak = ctx.createLinearGradient(0, -r, 0, r);
  cloak.addColorStop(0, '#ff6a3d'); cloak.addColorStop(0.55, '#ff3b1d'); cloak.addColorStop(1, '#b81e05');
  ctx.fillStyle = cloak; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(hero.facing.x * r * 0.16, -r * 0.14 + hero.facing.y * r * 0.14, r * 0.52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241207';
  const ex = hero.facing.x * r * 0.3, ey = -r * 0.16 + hero.facing.y * r * 0.26;
  ctx.beginPath(); ctx.arc(ex - r * 0.2, ey, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + r * 0.2, ey, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8f1400'; ctx.lineWidth = Math.max(2, t * 0.07); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(ex, ey + r * 0.14, r * 0.24, 0.25, Math.PI - 0.25); ctx.stroke();
  // Torch in the leading hand.
  const tx = hero.facing.x * r * 1.02 - hero.facing.y * r * 0.62;
  const ty = hero.facing.y * r * 1.02 + hero.facing.x * r * 0.62 - r * 0.24;
  ctx.strokeStyle = '#6b4210'; ctx.lineWidth = Math.max(3, t * 0.11);
  ctx.beginPath(); ctx.moveTo(tx - hero.facing.x * r * 0.3, ty + r * 0.42); ctx.lineTo(tx, ty); ctx.stroke();
  const flick = 1 + Math.sin(time * 22) * 0.16;
  ctx.fillStyle = '#ffb02e'; ctx.shadowColor = '#ff8a1d'; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.ellipse(tx, ty - r * 0.3 * flick, r * 0.3, r * 0.46 * flick, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.ellipse(tx, ty - r * 0.22 * flick, r * 0.15, r * 0.26 * flick, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawEffects(ctx, state) {
  const t = tileSize(state);
  if (state.flareRing) {
    const c = tileCenter(state, state.flareRing.x, state.flareRing.y);
    const radius = state.flareRing.t * t * 6.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,220,120,' + Math.max(0, 0.95 - state.flareRing.t * 0.62) + ')';
    ctx.lineWidth = 5; ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.arc(c.px, c.py, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,140,40,.55)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(c.px, c.py, radius * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const f of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
    ctx.font = '900 21px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(5,8,16,.85)';
    const fx = Math.max(190, Math.min(VIEW.w - 190, f.x));
    ctx.strokeText(f.text, fx, f.y - f.age * 42);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, f.y - f.age * 42);
    ctx.restore();
  }
}

function drawPanel(ctx, state) {
  const x = VIEW.panelX, w = VIEW.w - x - 18;
  ctx.save();
  ctx.fillStyle = 'rgba(18,23,40,.92)';
  ctx.strokeStyle = '#46578a'; ctx.lineWidth = 2;
  roundRect(ctx, x, 18, w, VIEW.mazePx, 16); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffb02e';
  ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('LEVEL ' + (state.levelIndex + 1) + ' / 8', x + 22, 52);
  ctx.fillStyle = '#efe2c6';
  ctx.font = '900 37px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(state.recipe.name, x + 22, 94);
  ctx.fillStyle = '#c7d2ee';
  ctx.font = '600 16.5px "Segoe UI", system-ui, sans-serif';
  const words = state.recipe.lesson.split(' ');
  let line = '', ly = 122;
  for (const word of words) {
    if (ctx.measureText(line + word).width > w - 44) { ctx.fillText(line, x + 22, ly); ly += 23; line = ''; }
    line += word + ' ';
  }
  ctx.fillText(line, x + 22, ly);

  const rows = [
    ['🟢', 'EXIT portal', 'reach it to clear'],
    ['🗝️', 'KEY → GATE', state.hasKey ? 'gate open!' : 'fetch key first'],
    ['👁️', 'Sentinel cone', 'red = caught!'],
    ['💣', 'Cracked wall', 'SPACE to breach ×' + state.breaches],
    ['✦', 'Torch flare', 'F freezes sentinels ×' + state.flares],
    ['⏩', 'Chevron tile', 'one-way only'],
    ['💎', 'Gem', '+150 pts in dead ends'],
  ];
  let ry = ly + 34;
  ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
  for (const [icon, name, note] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    roundRect(ctx, x + 18, ry - 20, w - 36, 31, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(icon, x + 28, ry + 2);
    ctx.fillStyle = '#efe2c6'; ctx.fillText(name, x + 64, ry + 2);
    ctx.fillStyle = '#93a5cc'; ctx.font = '600 14.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right'; ctx.fillText(note, x + w - 28, ry + 2); ctx.textAlign = 'left';
    ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
    ry += 36;
  }

  // Mini chart: the map filling in, at a glance.
  const chartPx = 146, cx = x + 22, cy = VIEW.oy + VIEW.mazePx - chartPx - 16;
  ctx.fillStyle = '#ffb02e'; ctx.font = '900 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('YOUR CHART — fills as you explore', cx, cy - 10);
  const cell = chartPx / state.size;
  ctx.fillStyle = '#0d1120'; ctx.fillRect(cx - 3, cy - 3, chartPx + 6, chartPx + 6);
  for (let yy = 0; yy < state.size; yy++) {
    for (let xx = 0; xx < state.size; xx++) {
      if (state.grid[yy][xx] === 1) { ctx.fillStyle = '#39466b'; }
      else if (state.charted.has(keyOf(xx, yy))) { ctx.fillStyle = '#efe2c6'; }
      else { ctx.fillStyle = '#202840'; }
      ctx.fillRect(cx + xx * cell, cy + yy * cell, cell + 0.6, cell + 0.6);
    }
  }
  ctx.fillStyle = '#10e88a';
  ctx.beginPath(); ctx.arc(cx + (state.exit.x + 0.5) * cell, cy + (state.exit.y + 0.5) * cell, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff3b1d'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx + (state.hero.px + 0.5) * cell, cy + (state.hero.py + 0.5) * cell, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#efe2c6'; ctx.font = '900 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(state.chartedPct + '%', cx + chartPx + 26, cy + 52);
  ctx.fillStyle = '#93a5cc'; ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('of the maze', cx + chartPx + 26, cy + 76);
  ctx.fillText('charted', cx + chartPx + 26, cy + 96);
  ctx.fillStyle = '#ff8a7a'; ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Backtracks ' + state.backtracks + '  ·  Caught ' + state.caught, cx + chartPx + 26, cy + 132);
  ctx.restore();
}

export function drawBoard(ctx, state, time) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#1a2138'); bg.addColorStop(1, '#0d1120');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 14);
  }
  ctx.fillStyle = '#10141f';
  roundRect(ctx, VIEW.ox - 6, VIEW.oy - 6, VIEW.mazePx + 12, VIEW.mazePx + 12, 14);
  ctx.fill();
  ctx.strokeStyle = '#55679c'; ctx.lineWidth = 2.4; ctx.stroke();
  drawFloorAndWalls(ctx, state, time);
  drawSentinels(ctx, state, time);
  drawPickups(ctx, state, time);
  drawExitAndStart(ctx, state, time);
  drawHero(ctx, state, time);
  drawEffects(ctx, state);
  ctx.restore();
  drawPanel(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = 'rgba(255,45,45,' + state.flash * 0.32 + ')';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}
