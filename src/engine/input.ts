export class PointerInput {
  x = 0;
  y = 0;
  down = false;
  justDown = false;
  justUp = false;

  constructor(canvas: HTMLCanvasElement) {
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.setFromEvent(canvas, e);
      this.down = true;
      this.justDown = true;
    });
    canvas.addEventListener("pointermove", (e) => {
      this.setFromEvent(canvas, e);
    });
    const up = (e: PointerEvent) => {
      this.setFromEvent(canvas, e);
      if (this.down) this.justUp = true;
      this.down = false;
    };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  endFrame(): void {
    this.justDown = false;
    this.justUp = false;
  }

  private setFromEvent(canvas: HTMLCanvasElement, e: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    this.x = e.clientX - rect.left;
    this.y = e.clientY - rect.top;
  }
}

export class KeyInput {
  down = new Set<string>();
  pressed = new Set<string>();

  constructor() {
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
      if (["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => this.down.delete(e.code));
  }

  endFrame(): void {
    this.pressed.clear();
  }
}
