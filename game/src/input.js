// Keyboard and mouse state, read by the game loop. The game is played with
// both: keys thrust, brake, scan and survey; the mouse aims the ship and its
// left button burns toward the pointer. Edge presses ("went down this step")
// are tracked apart from held keys so menus and channels can tell a tap from
// a hold.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, downEdge: false, seen: false };
    this.anyEdge = false;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.keys.add(event.code);
      this.pressed.add(event.code);
      this.anyEdge = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointermove', (event) => {
      this.mouse.x = event.clientX;
      this.mouse.y = event.clientY;
      this.mouse.seen = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      this.mouse.down = true;
      this.mouse.downEdge = true;
      this.anyEdge = true;
      this.mouse.x = event.clientX;
      this.mouse.y = event.clientY;
      this.mouse.seen = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });
  }

  /** Is a key held right now? Accepts any of the given codes. */
  down(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  /** Did a key go down since the last step? Accepts any of the given codes. */
  hit(...codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  /** Clear the per-step edges once the step has read them. */
  endStep() {
    this.pressed.clear();
    this.mouse.downEdge = false;
    this.anyEdge = false;
  }
}
