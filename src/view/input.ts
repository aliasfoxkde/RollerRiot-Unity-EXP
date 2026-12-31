import type { PlayerCommand, Vec2 } from '../sim/types';
import { vec2 } from '../sim/math';

export class InputHandler {
  private keys: Set<string> = new Set();
  private justPressed: Set<string> = new Set();
  private gamepadIndex: number | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (!this.keys.has(key)) {
        this.justPressed.add(key);
      }
      this.keys.add(key);
      e.preventDefault();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('gamepadconnected', (e) => {
      this.gamepadIndex = e.gamepad.index;
    });

    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index === this.gamepadIndex) {
        this.gamepadIndex = null;
      }
    });
  }

  /** Check if a key was just pressed this frame (not held). */
  isJustPressed(key: string): boolean {
    const pressed = this.justPressed.has(key.toLowerCase());
    this.justPressed.delete(key.toLowerCase());
    return pressed;
  }

  getCommand(): PlayerCommand {
    const moveDir = this.getMoveDirection();
    const push = this.keys.has(' ') || this.getGamepadButton(0);
    const evade = this.keys.has('shift') || this.getGamepadButton(1);
    const pass = this.keys.has('e') || this.getGamepadButton(2);
    const boost = this.keys.has('q') || this.getGamepadButton(7);
    const brake = this.keys.has('control') || this.getGamepadButton(6);

    return { moveDir, push, evade, pass, boost, brake };
  }

  private getMoveDirection(): Vec2 {
    let x = 0;
    let y = 0;

    // Keyboard
    if (this.keys.has('w') || this.keys.has('arrowup')) y += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y -= 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;

    // Gamepad left stick
    if (this.gamepadIndex !== null) {
      const gamepad = navigator.getGamepads()[this.gamepadIndex];
      if (gamepad) {
        const deadzone = 0.15;
        const lx = gamepad.axes[0] || 0;
        const ly = gamepad.axes[1] || 0;
        if (Math.abs(lx) > deadzone) x += lx;
        if (Math.abs(ly) > deadzone) y -= ly; // Flip Y for screen coords
      }
    }

    // Normalize
    const len = Math.sqrt(x * x + y * y);
    if (len > 0) {
      x /= len;
      y /= len;
    }

    return vec2(x, y);
  }

  private getGamepadButton(index: number): boolean {
    if (this.gamepadIndex === null) return false;
    const gamepad = navigator.getGamepads()[this.gamepadIndex];
    if (!gamepad) return false;
    const button = gamepad.buttons[index];
    return button ? button.pressed : false;
  }
}