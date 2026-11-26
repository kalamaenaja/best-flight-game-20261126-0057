// The HUD: lit instruments over the 3D view. Numbers are DOM text (crisp at
// any size); the attitude indicator and the compass strip are small canvases
// drawn each frame. Everything is rebuilt only when its value changes.
import { COURSE, PALETTE } from './config.js';

const DEG = Math.PI / 180;

function el(tag, cls, parent) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}

function pad(n, width) {
  return String(n).padStart(width, '0');
}
function compassLetter(deg) {
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return names[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
}

export function createHud(root) {
  const hud = el('div', 'hud', root);
  const topLeft = el('div', 'hud-box hud-tl', hud);
  const alt = el('div', 'hud-big', topLeft);
  const altLabel = el('div', 'hud-label', topLeft);
  altLabel.textContent = 'ALTITUDE · FT';
  const spd = el('div', 'hud-big', topLeft);
  const spdLabel = el('div', 'hud-label', topLeft);
  spdLabel.textContent = 'AIRSPEED · KT';
  const hdg = el('div', 'hud-big', topLeft);
  const hdgLabel = el('div', 'hud-label', topLeft);
  hdgLabel.textContent = 'HEADING';
  const vs = el('div', 'hud-small', topLeft);
  const vsLabel = el('div', 'hud-label', topLeft);
  vsLabel.textContent = 'VERTICAL SPEED · FT/MIN';

  const topMid = el('div', 'hud-box hud-tm', hud);
  const ringLine = el('div', 'hud-ring', topMid);
  const ringDist = el('div', 'hud-small', topMid);
  const warnLine = el('div', 'hud-warn', topMid);

  const topRight = el('div', 'hud-box hud-tr', hud);
  const score = el('div', 'hud-big', topRight);
  const scoreLabel = el('div', 'hud-label', topRight);
  scoreLabel.textContent = 'SCORE';
  const time = el('div', 'hud-big', topRight);
  const timeLabel = el('div', 'hud-label', topRight);
  timeLabel.textContent = 'TIME LEFT';
  const thrLabel = el('div', 'hud-label', topRight);
  thrLabel.textContent = 'THROTTLE';
  const thrBar = el('div', 'hud-thr', topRight);
  const thrFill = el('div', 'hud-thr-fill', thrBar);

  const bottomLeft = el('div', 'hud-box hud-bl', hud);
  const attiLabel = el('div', 'hud-label', bottomLeft);
  attiLabel.textContent = 'ATTITUDE';
  const atti = document.createElement('canvas');
  atti.width = 150;
  atti.height = 150;
  atti.className = 'hud-atti';
  bottomLeft.appendChild(atti);
  const actx = atti.getContext('2d');

  const bottomRight = el('div', 'hud-box hud-br', hud);
  const compLabel = el('div', 'hud-label', bottomRight);
  compLabel.textContent = 'COMPASS';
  const compass = document.createElement('canvas');
  compass.width = 260;
  compass.height = 44;
  compass.className = 'hud-compass';
  bottomRight.appendChild(compass);
  const cctx = compass.getContext('2d');

  const message = el('div', 'hud-message', hud);
  const panel = el('div', 'hud-panel', hud);
  const panelTitle = el('div', 'hud-panel-title', panel);
  const panelLines = el('div', 'hud-panel-lines', panel);
  const panelPrompt = el('div', 'hud-panel-prompt', panel);

  const cache = new Map();
  function setText(node, key, value) {
    if (cache.get(key) !== value) {
      cache.set(key, value);
      node.textContent = value;
    }
  }

  function drawAttitude(pitchDeg, rollDeg) {
    const w = 150;
    const h = 150;
    const cx = w / 2;
    const cy = h / 2;
    const r = 66;
    actx.clearRect(0, 0, w, h);
    actx.save();
    actx.beginPath();
    actx.arc(cx, cy, r, 0, Math.PI * 2);
    actx.clip();
    actx.translate(cx, cy);
    actx.rotate(-rollDeg * DEG);
    // Nose up moves the horizon down and shows more sky; nose down the reverse.
    const shift = Math.max(-r, Math.min(r, pitchDeg * 1.6));
    actx.fillStyle = '#2f6fb2';
    actx.fillRect(-r - 4, -r - 4, r * 2 + 8, r + 4 + shift);
    actx.fillStyle = '#7a5230';
    actx.fillRect(-r - 4, shift, r * 2 + 8, r + 4 - shift);
    actx.strokeStyle = '#eef4f8';
    actx.lineWidth = 2;
    actx.beginPath();
    actx.moveTo(-r, shift);
    actx.lineTo(r, shift);
    actx.stroke();
    actx.strokeStyle = 'rgba(238,244,248,0.55)';
    actx.lineWidth = 1;
    for (const dy of [-22, 22]) {
      actx.beginPath();
      actx.moveTo(-34, shift + dy);
      actx.lineTo(34, shift + dy);
      actx.stroke();
    }
    actx.restore();
    // The fixed wings and the bank pointer never move with the horizon.
    actx.strokeStyle = PALETTE.hudAmber;
    actx.lineWidth = 3;
    actx.beginPath();
    actx.moveTo(cx - 26, cy);
    actx.lineTo(cx - 8, cy);
    actx.moveTo(cx + 8, cy);
    actx.lineTo(cx + 26, cy);
    actx.stroke();
    actx.fillStyle = PALETTE.hudAmber;
    actx.beginPath();
    actx.moveTo(cx, cy - r - 2);
    actx.lineTo(cx - 6, cy - r + 8);
    actx.lineTo(cx + 6, cy - r + 8);
    actx.closePath();
    actx.fill();
    actx.strokeStyle = 'rgba(238,244,248,0.8)';
    actx.lineWidth = 2;
    actx.beginPath();
    actx.arc(cx, cy, r, 0, Math.PI * 2);
    actx.stroke();
  }

  function drawCompass(headingDeg) {
    const w = 260;
    const h = 44;
    cctx.clearRect(0, 0, w, h);
    cctx.fillStyle = 'rgba(10,18,26,0.55)';
    cctx.fillRect(0, 0, w, h);
    cctx.font = 'bold 15px system-ui, sans-serif';
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    const pxPerDeg = 2.2;
    const centre = ((headingDeg % 360) + 360) % 360;
    for (let d = -70; d <= 70; d += 5) {
      const deg = Math.round((centre + d + 360) % 360);
      const x = w / 2 + d * pxPerDeg;
      const major = deg % 30 === 0;
      cctx.strokeStyle = major ? '#eef4f8' : 'rgba(238,244,248,0.4)';
      cctx.lineWidth = major ? 2 : 1;
      cctx.beginPath();
      cctx.moveTo(x, 6);
      cctx.lineTo(x, major ? 16 : 12);
      cctx.stroke();
      if (major) {
        cctx.fillStyle = deg % 90 === 0 ? PALETTE.hudAmber : '#eef4f8';
        const label = deg % 90 === 0 ? compassLetter(deg) : String(deg);
        cctx.fillText(label, x, 30);
      }
    }
    cctx.fillStyle = PALETTE.hudAmber;
    cctx.beginPath();
    cctx.moveTo(w / 2 - 6, 0);
    cctx.lineTo(w / 2 + 6, 0);
    cctx.lineTo(w / 2, 8);
    cctx.closePath();
    cctx.fill();
  }

  /** Refresh every instrument from the flight state. */
  function update(f, heightAt, target) {
    const p = f.plane;
    const aglFt = Math.max(0, Math.round((p.y - heightAt(p.x, p.z)) * 3.28084));
    const kt = Math.round(p.speed * 1.94384);
    const hdgDeg = Math.round(((p.heading % 360) + 360) % 360);
    const vsFpm = Math.round(p.verticalSpeed * 196.85);
    setText(alt, 'alt', String(aglFt));
    setText(spd, 'spd', String(kt));
    setText(hdg, 'hdg', `${pad(hdgDeg, 3)}° ${compassLetter(hdgDeg)}`);
    setText(vs, 'vs', `${vsFpm >= 0 ? '+' : ''}${vsFpm}`);
    setText(score, 'score', String(f.score));
    const t = Math.max(0, Math.ceil(f.timeLeft));
    setText(time, 'time', `${Math.floor(t / 60)}:${pad(t % 60, 2)}`);
    thrFill.style.width = `${Math.round(p.throttle * 100)}%`;
    if (target.kind === 'ring') {
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const dist = Math.round(Math.sqrt(dx * dx + dz * dz));
      const bearing = (Math.atan2(dx, dz) / DEG + 360) % 360;
      const rel = ((bearing - hdgDeg + 540) % 360) - 180;
      const arrow = rel > 25 ? '▶▶' : rel > 8 ? '▶' : rel < -25 ? '◀◀' : rel < -8 ? '◀' : '●';
      setText(ringLine, 'ring', `RING ${f.ringsCleared + 1} / ${COURSE.ringCount}  ${arrow}`);
      setText(ringDist, 'ringd', `${dist} m ahead · bearing ${pad(Math.round(bearing), 3)}°`);
    } else {
      setText(ringLine, 'ring', 'ALL RINGS CLEAR — LAND ON THE RUNWAY');
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const dist = Math.round(Math.sqrt(dx * dx + dz * dz));
      setText(ringDist, 'ringd', `Runway ${dist} m ahead · keep it slow and level`);
    }
    const stalled = p.speed < 17 && p.y - heightAt(p.x, p.z) > 4;
    const low = p.y - heightAt(p.x, p.z) < 25 && p.verticalSpeed < -2;
    const warn = stalled ? '⚠ STALL — NOSE DOWN, FULL THROTTLE' : low ? '⚠ TERRAIN — PULL UP' : '';
    setText(warnLine, 'warn', warn);
    warnLine.style.color = warn ? PALETTE.hudRed : 'transparent';
    if (f.messageTimer > 0 && f.message) {
      setText(message, 'msg', f.message);
      message.style.opacity = '1';
    } else {
      message.style.opacity = '0';
    }
    drawAttitude(p.pitch, p.roll);
    drawCompass(hdgDeg);
  }

  /** A full-screen panel: title, lines, prompt. Pass null to hide it. */
  function showPanel(title, lines, prompt) {
    if (title === null) {
      panel.style.display = 'none';
      return;
    }
    panel.style.display = 'block';
    setText(panelTitle, 'pt', title);
    panelLines.innerHTML = '';
    for (const line of lines) {
      const div = document.createElement('div');
      div.textContent = line;
      panelLines.appendChild(div);
    }
    setText(panelPrompt, 'pp', prompt);
  }

  return { update, showPanel, hud };
}
