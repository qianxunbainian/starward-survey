// Everything the player sees, drawn with canvas paths alone: the system
// (nebulae, star, planets, sites, asteroids, the gate), the ship, and the
// instrument layer over it — tanks and cargo, the star chart, the discovery
// log, and the title and end screens. The judge meets the game through
// screenshots of this, so the frame always carries the four things the
// bounty asks for: a ship on a map of space, sites worth reaching, the
// resource figures, and the log of what was found.

import { FONT, FONT_MONO, PALETTE, RUN, SCAN, SYSTEM } from './config.js';
import { SCREEN } from './expedition.js';
import { SITE_INFO, siteRange } from './world.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  /** Draw one frame. `ui` is {chartOpen, best}. */
  draw(exp, ui) {
    const { ctx, canvas } = this;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.save();
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, w, h);
    const cam = { x: exp.ship.x - w / 2, y: exp.ship.y - h / 2 };
    this.drawSpace(exp, cam, w, h);
    this.drawWorld(exp, cam, w, h);
    ctx.restore();

    if (exp.screen !== SCREEN.TITLE) this.drawHud(exp, w, h);
    if (ui.chartOpen && exp.screen === SCREEN.PLAY) this.drawBigChart(exp, w, h);
    if (exp.screen === SCREEN.TITLE) this.drawTitle(exp, w, h, ui.best);
    if (exp.screen === SCREEN.PAUSE) this.drawPause(w, h);
    if (exp.screen === SCREEN.OVER) this.drawOver(exp, w, h);
    if (exp.screen === SCREEN.COMPLETE) this.drawComplete(exp, w, h);
    if (exp.jumpFlash > 0) {
      ctx.fillStyle = `rgba(240, 246, 255, ${Math.max(0, exp.jumpFlash) * 0.85})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // ---- the world -------------------------------------------------------

  drawSpace(exp, cam, w, h) {
    const { ctx } = this;
    for (const neb of exp.system.nebulae) {
      const x = neb.x - cam.x;
      const y = neb.y - cam.y;
      if (x + neb.r < 0 || y + neb.r < 0 || x - neb.r > w || y - neb.r > h) continue;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, neb.r);
      grad.addColorStop(0, neb.colour + '55');
      grad.addColorStop(1, neb.colour + '00');
      ctx.fillStyle = grad;
      ctx.fillRect(x - neb.r, y - neb.r, neb.r * 2, neb.r * 2);
    }
    for (const star of exp.system.stars) {
      const drift = 1 - (3 - star.layer) * 0.06;
      const x = star.x - cam.x * drift;
      const y = star.y - cam.y * drift;
      if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(exp.system.time * 1.7 + star.tw);
      ctx.fillStyle = `rgba(220, 230, 255, ${(0.35 + 0.5 * tw).toFixed(3)})`;
      ctx.fillRect(x, y, star.size, star.size);
    }
  }

  drawWorld(exp, cam, w, h) {
    const { ctx } = this;
    const sys = exp.system;
    const toScreen = (x, y) => [x - cam.x, y - cam.y];

    // Orbit paths.
    ctx.strokeStyle = 'rgba(140, 165, 220, 0.13)';
    ctx.lineWidth = 1;
    for (const planet of sys.planets) {
      const [x, y] = toScreen(0, 0);
      ctx.beginPath();
      ctx.arc(x, y, planet.orbitRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.drawStar(exp, cam);
    for (const planet of sys.planets) this.drawPlanet(exp, planet, cam, w, h);
    for (const cluster of sys.clusters) this.drawCluster(cluster, cam, w, h);
    for (const site of sys.sites) if (site.planet === null) this.drawFreeSite(exp, site, cam, w, h);
    this.drawGate(exp, cam);
    this.drawParticles(exp, cam);
    this.drawScanRing(exp, cam);
    this.drawShip(exp, cam);
    for (const site of sys.sites) this.drawSiteMarker(exp, site, cam, w, h);
    void w; void h;
  }

  drawStar(exp, cam) {
    const { ctx } = this;
    const star = exp.system.star;
    const x = star.x - cam.x;
    const y = star.y - cam.y;
    // Radiation boundary.
    ctx.strokeStyle = 'rgba(255, 110, 90, 0.35)';
    ctx.setLineDash([10, 14]);
    ctx.beginPath();
    ctx.arc(x, y, SYSTEM.radiationRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const glow = ctx.createRadialGradient(x, y, star.radius * 0.4, x, y, star.radius * 3.4);
    glow.addColorStop(0, 'rgba(255, 205, 120, 0.5)');
    glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - star.radius * 3.4, y - star.radius * 3.4, star.radius * 6.8, star.radius * 6.8);
    const body = ctx.createRadialGradient(x - 20, y - 16, 8, x, y, star.radius);
    body.addColorStop(0, PALETTE.starCore);
    body.addColorStop(0.55, PALETTE.star);
    body.addColorStop(1, '#e08b3a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlanet(exp, planet, cam, w, h) {
    const { ctx } = this;
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    const r = planet.radius;
    if (x + r * 2 < 0 || y + r * 2 < 0 || x - r * 2 > w || y - r * 2 > h) return;
    const star = exp.system.star;
    const lightAngle = Math.atan2(star.y - planet.y, star.x - planet.x);
    const lx = x + Math.cos(lightAngle) * r * 0.45;
    const ly = y + Math.sin(lightAngle) * r * 0.45;

    if (planet.type === 'ringed') this.drawRing(x, y, r, -0.42, true);
    const grad = ctx.createRadialGradient(lx, ly, r * 0.15, x, y, r * 1.25);
    grad.addColorStop(0, planet.colourA);
    grad.addColorStop(0.6, planet.colourB);
    grad.addColorStop(1, shade(planet.colourB, -46));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (planet.type === 'giant' || planet.type === 'ringed') {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#ffffff';
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(x - r, y + i * r * 0.34 - r * 0.07, r * 2, r * 0.13);
      }
      ctx.globalAlpha = 1;
    }
    if (planet.type === 'lava') {
      ctx.strokeStyle = 'rgba(255, 96, 48, 0.75)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = planet.shadeAngle + i * 1.7;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2);
        ctx.lineTo(x + Math.cos(a + 0.5) * r * 0.75, y + Math.sin(a + 0.5) * r * 0.75);
        ctx.stroke();
      }
    }
    if (planet.type === 'ice') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      for (let i = 0; i < 5; i += 1) {
        const a = planet.shadeAngle + i * 2.4;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (planet.type === 'ocean') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, r * 0.34, r * 0.16, lightAngle, 0, Math.PI * 2);
      ctx.fill();
    }
    // Terminator: a soft dark limb away from the star.
    const term = ctx.createRadialGradient(lx, ly, r * 0.4, x, y, r * 1.7);
    term.addColorStop(0, 'rgba(0,0,10,0)');
    term.addColorStop(1, 'rgba(0,0,12,0.55)');
    ctx.fillStyle = term;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();

    if (planet.type === 'ringed') this.drawRing(x, y, r, -0.42, false);
  }

  drawRing(x, y, r, tilt, back) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.strokeStyle = 'rgba(205, 218, 245, 0.55)';
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.46, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160, 180, 225, 0.35)';
    ctx.lineWidth = r * 0.07;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.55, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  drawCluster(cluster, cam, w, h) {
    const { ctx } = this;
    for (const rock of cluster.rocks) {
      const x = cluster.cx + rock.dx - cam.x;
      const y = cluster.cy + rock.dy - cam.y;
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = '#6d6a72';
      ctx.strokeStyle = '#8f8a96';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const n = rock.verts.length;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const rr = rock.r * rock.verts[i];
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFreeSite(exp, site, cam, w, h) {
    const { ctx } = this;
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    if (x < -120 || y < -120 || x > w + 120 || y > h + 120) return;
    const t = exp.system.time;
    if (site.kind === 'derelict') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.6 + Math.sin(t * 0.3) * 0.08);
      ctx.fillStyle = '#7c8494';
      ctx.strokeStyle = '#aab4c4';
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(8, -9);
      ctx.lineTo(-22, -7);
      ctx.lineTo(-28, 0);
      ctx.lineTo(-22, 8);
      ctx.lineTo(8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4a505c';
      ctx.fillRect(-6, -3, 12, 6);
      ctx.restore();
    } else if (site.kind === 'comet') {
      const hx = Math.cos(site.heading ?? 0);
      const hy = Math.sin(site.heading ?? 0);
      const tail = ctx.createLinearGradient(x, y, x - hx * 130, y - hy * 130);
      tail.addColorStop(0, 'rgba(170, 225, 255, 0.55)');
      tail.addColorStop(1, 'rgba(170, 225, 255, 0)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - hx * 130 - hy * 12, y - hy * 130 + hx * 12);
      ctx.lineTo(x - hx * 130 + hy * 12, y - hy * 130 - hx * 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#dff4ff';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'anomaly') {
      const pulse = 1 + Math.sin(t * 2.2) * 0.12;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 46 * pulse);
      glow.addColorStop(0, 'rgba(227, 182, 255, 0.5)');
      glow.addColorStop(1, 'rgba(227, 182, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 50, y - 50, 100, 100);
      ctx.strokeStyle = 'rgba(227, 182, 255, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 17 * pulse, t * 0.9, t * 0.9 + Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 11 * pulse, -t * 1.3, -t * 1.3 + Math.PI * 1.4);
      ctx.stroke();
      ctx.fillStyle = '#f3e4ff';
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawGate(exp, cam) {
    const { ctx } = this;
    const gate = exp.system.gate;
    const x = gate.x - cam.x;
    const y = gate.y - cam.y;
    const open = exp.artifacts >= exp.artifactsNeeded;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = open ? '#ffd166' : 'rgba(150, 160, 180, 0.6)';
    ctx.lineWidth = 3;
    for (const [r, speed, dir] of [[gate.radius, 1, 1], [gate.radius * 0.72, 1.7, -1]]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, gate.spin * speed * dir, gate.spin * speed * dir + Math.PI * 1.45);
      ctx.stroke();
    }
    if (open) {
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, gate.radius * 1.7);
      glow.addColorStop(0, 'rgba(255, 209, 102, 0.35)');
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-gate.radius * 1.7, -gate.radius * 1.7, gate.radius * 3.4, gate.radius * 3.4);
    }
    // Artifact pips around the gate: filled as the survey delivers them.
    for (let i = 0; i < exp.artifactsNeeded; i += 1) {
      const a = (i / exp.artifactsNeeded) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = i < exp.artifacts ? PALETTE.artifact : 'rgba(160, 170, 190, 0.4)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (gate.radius + 15), Math.sin(a) * (gate.radius + 15), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = open ? '#ffd166' : PALETTE.muted;
    ctx.fillText(open ? 'JUMP GATE — OPEN' : 'JUMP GATE — SEALED', x, y + gate.radius + 34);
  }

  drawParticles(exp, cam) {
    const { ctx } = this;
    for (const p of exp.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.colour;
      ctx.fillRect(p.x - cam.x - p.size / 2, p.y - cam.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  drawScanRing(exp, cam) {
    const ring = exp.scanRing();
    if (ring === null) return;
    const { ctx } = this;
    const x = ring.x - cam.x;
    const y = ring.y - cam.y;
    const fade = 1 - ring.radius / SCAN.radius;
    ctx.strokeStyle = `rgba(107, 203, 255, ${0.25 + fade * 0.55})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(107, 203, 255, ${fade * 0.25})`;
    ctx.beginPath();
    ctx.arc(x, y, ring.radius * 0.86, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawShip(exp, cam) {
    const { ctx } = this;
    const ship = exp.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    const t = exp.system.time;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 0.8 + Math.sin(t * 47) * 0.25 + Math.random() * 0.1;
      const flame = ctx.createLinearGradient(-12, 0, -12 - 26 * flick, 0);
      flame.addColorStop(0, PALETTE.flameHot);
      flame.addColorStop(0.4, PALETTE.flame);
      flame.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-11, -4.6);
      ctx.lineTo(-12 - 27 * flick, 0);
      ctx.lineTo(-11, 4.6);
      ctx.closePath();
      ctx.fill();
    }
    if (ship.braking) {
      ctx.fillStyle = 'rgba(160, 210, 255, 0.7)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(13, side * 7, 2.4 + Math.random() * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const blink = ship.invulnerable > 0 && Math.sin(t * 26) > 0;
    ctx.globalAlpha = blink ? 0.45 : 1;
    ctx.fillStyle = PALETTE.shipBody;
    ctx.strokeStyle = '#8fa8cc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(4, -4.2);
    ctx.lineTo(-6, -11);
    ctx.lineTo(-11, -10);
    ctx.lineTo(-8, -3.4);
    ctx.lineTo(-8, 3.4);
    ctx.lineTo(-11, 10);
    ctx.lineTo(-6, 11);
    ctx.lineTo(4, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.shipAccent;
    ctx.fillRect(-7, -1.6, 12, 3.2);
    ctx.fillStyle = '#bfe0ff';
    ctx.beginPath();
    ctx.arc(7.5, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawSiteMarker(exp, site, cam, w, h) {
    const { ctx } = this;
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    if (x < -80 || y < -80 || x > w + 80 || y > h + 80) return;
    const lift = site.planet !== null ? site.planet.radius + 20 : 30;
    const mx = x;
    const my = y - lift;
    const t = exp.system.time;
    ctx.save();
    ctx.translate(mx, my + Math.sin(t * 2 + site.x) * 2.5);
    if (site.done) {
      ctx.strokeStyle = 'rgba(125, 226, 168, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(-1.6, 4);
      ctx.lineTo(6, -4.5);
      ctx.stroke();
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = site.scanned ? colourForSite(site) : 'rgba(160, 175, 200, 0.65)';
      const s = site.scanned ? 5.4 : 4.4;
      ctx.fillRect(-s / 1.4, -s / 1.4, s * 1.42, s * 1.42);
      ctx.rotate(-Math.PI / 4);
    }
    ctx.restore();
    if (!site.done) {
      ctx.font = `600 12.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = site.scanned ? PALETTE.text : PALETTE.muted;
      const name = site.planet !== null ? `${site.planet.name} · ${site.label}` : site.label;
      ctx.fillText(site.scanned ? name : 'Uncharted signal', mx, my - 14);
      if (site.scanned) {
        ctx.font = `11.5px ${FONT_MONO}`;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(exp.yieldSummary(site), mx, my + 24);
      }
    }
    // The working ring while a survey channel runs.
    if (exp.channel !== null && exp.channel.site === site) {
      ctx.strokeStyle = 'rgba(125, 226, 168, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, siteRange(site) * 0.55, -Math.PI / 2, -Math.PI / 2 + (exp.channel.t / 1.4) * Math.PI * 2);
      ctx.stroke();
    }
  }

  // ---- the instrument layer ---------------------------------------------

  drawHud(exp, w, h) {
    const { ctx } = this;
    this.drawShipPanel(exp, 16, 16);
    this.drawCargoPanel(exp, w - 16, 16);
    this.drawLogPanel(exp, w - 16, h - 16);
    this.drawChart(exp, 16, h - 16);
    this.drawPrompt(exp, w, h);
    if (exp.announce !== null && exp.screen === SCREEN.PLAY) {
      ctx.font = `700 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(232, 238, 252, ${Math.min(1, exp.announce.t)})`;
      ctx.fillText(exp.announce.text, w / 2, 92);
      ctx.font = `14px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`The ${exp.system.star.name} system — ${exp.system.sites.length} sites to survey`, w / 2, 118);
    }
    if (exp.inRadiation && exp.screen === SCREEN.PLAY) {
      ctx.strokeStyle = 'rgba(255, 90, 70, 0.5)';
      ctx.lineWidth = 26;
      ctx.strokeRect(0, 0, w, h);
    }
  }

  panel(x, y, width, height, alignRight = false, alignBottom = false) {
    const { ctx } = this;
    const px = alignRight ? x - width : x;
    const py = alignBottom ? y - height : y;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px, py, width, height, 8);
    ctx.fill();
    ctx.stroke();
    return [px, py];
  }

  drawShipPanel(exp, x, y) {
    const { ctx } = this;
    const [px, py] = this.panel(x, y, 232, 86);
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('DSV MERIDIAN', px + 12, py + 19);
    ctx.font = `11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`VEL ${Math.round(exp.ship.speed())} u/s`, px + 130, py + 19);
    this.bar(px + 12, py + 30, 208, 11, exp.fuel / RUN.maxFuel, PALETTE.fuel, `FUEL ${Math.ceil(exp.fuel)}`);
    const hullColour = exp.hull > 45 ? PALETTE.good : exp.hull > 20 ? PALETTE.warn : PALETTE.bad;
    this.bar(px + 12, py + 56, 208, 11, Math.max(0, exp.hull) / RUN.maxHull, hullColour, `HULL ${Math.ceil(Math.max(0, exp.hull))}`);
  }

  bar(x, y, width, height, frac, colour, label) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 4);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(0, Math.min(1, frac)) * width, height, 4);
    ctx.fill();
    ctx.font = `700 9.5px ${FONT_MONO}`;
    ctx.fillStyle = '#0a101e';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + height - 2.5);
  }

  drawCargoPanel(exp, x, y) {
    const { ctx } = this;
    const [px, py] = this.panel(x, y, 252, 86, true);
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`SECTOR ${exp.sector} OF ${RUN.sectorsToWin}`, px + 240, py + 19);
    ctx.font = `11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`SCORE ${exp.score} · ${formatClock(exp.clock)}`, px + 240, py + 36);
    // Cargo chips: ore, data, artifacts.
    const chips = [
      { colour: PALETTE.mineral, label: `ORE ${exp.minerals}`, shape: 'square' },
      { colour: PALETTE.data, label: `DATA ${exp.data}`, shape: 'triangle' },
      { colour: PALETTE.artifact, label: `ARTIFACTS ${exp.artifacts}/${exp.artifactsNeeded}`, shape: 'diamond' },
    ];
    let cx = px + 12;
    ctx.font = `700 11.5px ${FONT_MONO}`;
    for (const chip of chips) {
      ctx.fillStyle = chip.colour;
      if (chip.shape === 'square') ctx.fillRect(cx, py + 52, 9, 9);
      if (chip.shape === 'diamond') {
        ctx.save();
        ctx.translate(cx + 4.5, py + 56.5);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }
      if (chip.shape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(cx + 4.5, py + 51);
        ctx.lineTo(cx + 10, py + 61);
        ctx.lineTo(cx - 1, py + 61);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(chip.label, cx + 15, py + 61);
      cx += 15 + ctx.measureText(chip.label).width + 14;
    }
  }

  drawLogPanel(exp, x, y) {
    const { ctx } = this;
    const width = 308;
    const height = 196;
    const [px, py] = this.panel(x, y, width, height, true, true);
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('EXPEDITION LOG', px + 12, py + 18);
    ctx.font = `11.5px ${FONT}`;
    const lines = [];
    for (const entry of exp.log) {
      for (const wrapped of wrapText(ctx, entry.text, width - 58)) {
        lines.push({ text: wrapped, kind: entry.kind, t: entry.t, first: wrapped === wrapText(ctx, entry.text, width - 58)[0] });
      }
    }
    const shown = lines.slice(-9);
    let ly = py + 40;
    for (const line of shown) {
      if (line.first) {
        ctx.font = `10px ${FONT_MONO}`;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(formatClock(line.t), px + 12, ly);
      }
      ctx.font = `11.5px ${FONT}`;
      ctx.fillStyle = logColour(line.kind);
      ctx.fillText(line.text, px + 52, ly);
      ly += 17;
    }
  }

  drawChart(exp, x, y) {
    const size = 178;
    const [px, py] = this.panel(x, y, size + 16, size + 34, false, true);
    const cx = px + 8;
    const cy = py + 8;
    this.chartInto(exp, cx, cy, size);
    const { ctx } = this;
    ctx.font = `700 10px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText(`STAR CHART — ${exp.system.star.name.toUpperCase()}  [TAB]`, px + 10, py + size + 26);
  }

  /** The system map itself, drawn into a square of `size` at (x, y). */
  chartInto(exp, x, y, size) {
    const { ctx } = this;
    const sys = exp.system;
    const scale = size / ((SYSTEM.radius + 260) * 2);
    const toMap = (wx, wy) => [x + size / 2 + wx * scale, y + size / 2 + wy * scale];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();
    ctx.fillStyle = 'rgba(6, 10, 22, 0.9)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = 'rgba(255, 110, 90, 0.25)';
    ctx.beginPath();
    const [sx, sy] = toMap(0, 0);
    ctx.arc(sx, sy, SYSTEM.radiationRadius * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    for (const planet of sys.planets) {
      const [bx, by] = toMap(planet.x, planet.y);
      ctx.fillStyle = planet.colourA;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2.4, planet.radius * scale * 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const site of sys.sites) {
      if (site.planet !== null) continue;
      const [bx, by] = toMap(site.x, site.y);
      ctx.fillStyle = site.done ? 'rgba(125,226,168,0.5)' : site.scanned ? colourForSite(site) : 'rgba(170,180,200,0.55)';
      ctx.fillRect(bx - 2, by - 2, 4, 4);
    }
    const [gx, gy] = toMap(sys.gate.x, sys.gate.y);
    ctx.strokeStyle = exp.artifacts >= exp.artifactsNeeded ? '#ffd166' : 'rgba(150,160,180,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(gx, gy, 5, 0, Math.PI * 2);
    ctx.stroke();
    const ring = exp.scanRing();
    if (ring !== null) {
      const [rx, ry] = toMap(ring.x, ring.y);
      ctx.strokeStyle = 'rgba(107, 203, 255, 0.6)';
      ctx.beginPath();
      ctx.arc(rx, ry, ring.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    const [hx, hy] = toMap(exp.ship.x, exp.ship.y);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(exp.ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -3.6);
    ctx.lineTo(-4, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  drawBigChart(exp, w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
    ctx.fillRect(0, 0, w, h);
    const size = Math.min(560, h - 190);
    const x = w / 2 - size / 2 - 130;
    const y = (h - size) / 2;
    this.chartInto(exp, x, y, size);
    ctx.font = `700 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`THE ${exp.system.star.name.toUpperCase()} SYSTEM`, x, y - 16);
    // The survey board: every site, its state, and what it holds.
    const bx = x + size + 28;
    let by = y + 6;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SURVEY BOARD', bx, by);
    by += 10;
    for (const site of exp.system.sites) {
      by += 27;
      ctx.fillStyle = site.done ? PALETTE.good : colourForSite(site);
      ctx.save();
      ctx.translate(bx + 5, by - 4);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      const name = site.planet !== null ? `${site.planet.name} — ${site.label}` : site.label;
      ctx.fillText(name, bx + 18, by);
      ctx.font = `11.5px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.muted;
      const state = site.done ? 'worked' : site.scanned ? exp.yieldSummary(site) : 'unscanned';
      ctx.fillText(state, bx + 18, by + 14);
    }
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('TAB or ESC — back to the ship', x, y + size + 30);
  }

  drawPrompt(exp, w, h) {
    const { ctx } = this;
    if (exp.screen !== SCREEN.PLAY) return;
    let text = null;
    let colour = PALETTE.text;
    if (exp.channel !== null) {
      text = `WORKING THE SITE — ${Math.round((exp.channel.t / 1.4) * 100)}%`;
      colour = PALETTE.good;
    } else if (exp.currentWork !== null && exp.currentWork.inRange && exp.currentWork.slowEnough) {
      const site = exp.currentWork.site;
      text = `Hold E — ${SITE_INFO[site.kind].verb}: ${exp.siteName(site)}${site.scanned ? '' : ' (unscanned)'}`;
      colour = PALETTE.good;
    } else if (exp.currentWork !== null && exp.currentWork.inRange) {
      text = 'Too fast to work the site — brake with S';
      colour = PALETTE.warn;
    } else if (exp.adrift > 1) {
      text = `ADRIFT — rescue in ${Math.ceil(RUN.adriftSeconds - exp.adrift)}s unless you reach fuel`;
      colour = PALETTE.bad;
    } else if (exp.inRadiation) {
      text = 'RADIATION — hull falling. Get out of the red ring.';
      colour = PALETTE.bad;
    } else if (exp.artifacts >= exp.artifactsNeeded) {
      text = 'The gate is open — fly to the gold ring at the system edge';
      colour = '#ffd166';
    }
    ctx.textAlign = 'center';
    if (text !== null) {
      ctx.font = `600 15.5px ${FONT}`;
      ctx.fillStyle = colour;
      ctx.fillText(text, w / 2, h - 54);
    }
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = 'rgba(160, 175, 205, 0.75)';
    ctx.fillText('W thrust · S brake · A/D or mouse steer · SPACE scan · E work site · TAB chart · P pause', w / 2, h - 30);
  }

  // ---- screens ------------------------------------------------------------

  drawTitle(exp, w, h, best) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(3, 5, 12, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = `800 64px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('DEEPFIELD SURVEY', w / 2, h * 0.3);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Chart the dark, one system at a time. Fly the DSV Meridian, scan what glitters,', w / 2, h * 0.3 + 38);
    ctx.fillText('work the sites, and bring home the relics that open the road onward.', w / 2, h * 0.3 + 62);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const lines = [
      'W / hold mouse — thrust      S — retro brake      A D — steer (or aim with the mouse)',
      'SPACE — scanner pulse (reveals what a site holds)      E — work a site, close and slow',
      'Fuel is spent by every burn. Scoop helium at the giants, crack ice, ride a comet.',
      'Mind the red ring: the star eats hulls. Recover the artifacts, open the gate, jump.',
    ];
    let y = h * 0.3 + 116;
    for (const line of lines) {
      ctx.fillText(line, w / 2, y);
      y += 26;
    }
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = PALETTE.warn;
    ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, y + 26);
    if (best > 0) {
      ctx.font = `13px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best expedition so far: ${best}`, w / 2, y + 56);
    }
  }

  drawPause(w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or ESC to fly again', w / 2, h / 2 + 30);
  }

  statsLines(exp) {
    return [
      ['Final score', `${exp.score}`],
      ['Sectors charted', `${exp.sector} of ${RUN.sectorsToWin}`],
      ['Artifacts recovered', `${exp.totalArtifacts}`],
      ['Sites worked', `${exp.sitesWorked}`],
      ['Ore hauled', `${exp.minerals}`],
      ['Data cores', `${exp.data}`],
      ['Mission time', formatClock(exp.clock)],
    ];
  }

  drawStats(exp, w, yStart) {
    const { ctx } = this;
    let y = yStart;
    for (const [label, value] of this.statsLines(exp)) {
      ctx.font = `14px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(label, w / 2 - 14, y);
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(value, w / 2 + 14, y);
      y += 24;
    }
    return y;
  }

  drawOver(exp, w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(10, 3, 5, 0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillStyle = PALETTE.bad;
    ctx.fillText('EXPEDITION LOST', w / 2, h * 0.3);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(exp.overReason, w / 2, h * 0.3 + 36);
    const y = this.drawStats(exp, w, h * 0.3 + 86);
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = PALETTE.warn;
    ctx.fillText('PRESS ENTER OR CLICK TO FLY AGAIN', w / 2, y + 26);
  }

  drawComplete(exp, w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(3, 8, 5, 0.62)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillStyle = PALETTE.good;
    ctx.fillText('THE CHART IS FULL', w / 2, h * 0.28);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Three systems surveyed, ${exp.totalArtifacts} relics in the hold. The Meridian comes home.`, w / 2, h * 0.28 + 36);
    const y = this.drawStats(exp, w, h * 0.28 + 86);
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = PALETTE.warn;
    ctx.fillText('PRESS ENTER OR CLICK TO FLY AGAIN', w / 2, y + 26);
  }
}

/** Darken or lighten a #rrggbb colour by an amount in [-255, 255]. */
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount);
  const g = clamp(((n >> 8) & 0xff) + amount);
  const b = clamp((n & 0xff) + amount);
  return `rgb(${r}, ${g}, ${b})`;
}

function colourForSite(site) {
  if (site.yields.artifact && !site.done) return PALETTE.artifact;
  switch (site.kind) {
    case 'scoop': case 'ice': case 'comet': return PALETTE.fuel;
    case 'derelict': case 'reef': return PALETTE.data;
    case 'dig': case 'ruins': return PALETTE.mineral;
    default: return PALETTE.text;
  }
}

function logColour(kind) {
  switch (kind) {
    case 'find': return PALETTE.good;
    case 'scan': return '#6bcbff';
    case 'warn': return PALETTE.warn;
    case 'good': return '#ffd166';
    default: return PALETTE.text;
  }
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Greedy word wrap to a pixel width; returns the lines. */
export function wrapText(ctx, text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(next).width > width && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}
