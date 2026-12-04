// Boot and the game loop. Owns the canvas, the clock and the screens'
// transitions; translates keys and mouse into the control the expedition
// flies by; plays the sounds the expedition's events ask for. With a ?shot=
// query it instead stages one screenshot scene, draws a single frame and
// raises window.__shotReady for the maker's screenshot script.

import { BEST_KEY, STEP } from './config.js';
import { Expedition, SCREEN } from './expedition.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';
import { SoundBank } from './audio.js';
import { stepWorld } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? '7') || 7;

const input = new Input(canvas);
const sound = new SoundBank();
const renderer = new Renderer(canvas);
const exp = new Expedition(seed * 1000 + 17);
exp.best = Number(localStorage.getItem(BEST_KEY) ?? '0') || 0;

let chartOpen = false;
let lastMouseMove = -10;
let simTime = 0;

function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

/** Build the flight control for one step from the devices. */
function readControl(now) {
  const control = { rotate: 0, thrust: false, brake: false, aimAngle: null, survey: false };
  if (input.down('KeyA', 'ArrowLeft')) control.rotate -= 1;
  if (input.down('KeyD', 'ArrowRight')) control.rotate += 1;
  const mouseFresh = input.mouse.seen && now - lastMouseMove < 3;
  if (control.rotate === 0 && (mouseFresh || input.mouse.down)) {
    // The ship sits at the centre of its own camera: aim from there.
    control.aimAngle = Math.atan2(input.mouse.y - window.innerHeight / 2, input.mouse.x - window.innerWidth / 2);
  }
  control.thrust = input.down('KeyW', 'ArrowUp') || input.mouse.down;
  control.brake = input.down('KeyS', 'ArrowDown');
  control.survey = input.down('KeyE');
  return control;
}

function playEvents() {
  for (const event of exp.events) {
    if (event === 'scanPing') sound.scanPing();
    else if (event === 'scanEcho') sound.scanEcho();
    else if (event === 'discovery') sound.discovery();
    else if (event === 'scoop') sound.scoop();
    else if (event === 'thud') sound.thud();
    else if (event === 'alarm') sound.alarm();
    else if (event === 'gateOpen') sound.gateOpen();
    else if (event === 'jump') sound.jump();
  }
  exp.events.length = 0;
}

function recordBest() {
  if (exp.score > exp.best) {
    exp.best = exp.score;
    localStorage.setItem(BEST_KEY, String(exp.best));
  }
}

function stepOnce(now) {
  if (exp.screen === SCREEN.TITLE) {
    stepWorld(exp.system, STEP);
    exp.ship.x += exp.ship.vx * STEP;
    exp.ship.y += exp.ship.vy * STEP;
    if (input.hit('Enter') || input.mouse.downEdge) {
      sound.unlock();
      sound.uiClick();
      exp.newRun();
    }
    return;
  }
  if (exp.screen === SCREEN.PAUSE) {
    if (input.hit('KeyP', 'Escape')) exp.screen = SCREEN.PLAY;
    return;
  }
  if (exp.screen === SCREEN.OVER || exp.screen === SCREEN.COMPLETE) {
    recordBest();
    if (input.hit('Enter') || input.mouse.downEdge) {
      sound.unlock();
      exp.newRun();
    }
    return;
  }
  // PLAY
  if (input.hit('Tab')) {
    chartOpen = !chartOpen;
    return;
  }
  if (input.hit('Escape') && chartOpen) {
    chartOpen = false;
    return;
  }
  if (input.hit('KeyP', 'Escape')) {
    exp.screen = SCREEN.PAUSE;
    return;
  }
  if (input.hit('Space')) exp.tryScan();
  exp.step(STEP, readControl(now));
  playEvents();
  if (exp.log.length > 0) {
    status.textContent = exp.log[exp.log.length - 1].text;
  }
}

const shot = params.get('shot');
if (shot !== null) {
  const staged = stageShot(shot, exp);
  chartOpen = staged.chartOpen;
  renderer.draw(exp, { chartOpen, best: exp.best });
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (nowMs) => {
    const now = nowMs / 1000;
    if (input.mouse.seen) {
      // Tracked loosely: any pointer move refreshes mouse steering.
      lastMouseMove = now;
    }
    accumulator += Math.min(0.1, (nowMs - last) / 1000);
    last = nowMs;
    while (accumulator >= STEP) {
      simTime += STEP;
      stepOnce(simTime);
      input.endStep();
      accumulator -= STEP;
    }
    renderer.draw(exp, { chartOpen, best: exp.best });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
