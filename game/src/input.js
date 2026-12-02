// Input: keyboard driving plus mouse clicks on the canvas. Keys are read
// from a held set, so holding W and tapping Space just works; clicks are
// reported as canvas coordinates for the buttons the game draws.
import { CONTROLS } from './config.js';

function has(list, code) {
  return list.indexOf(code) !== -1;
}

/** Fresh input state, wired to the window and the canvas. */
export function makeInput(canvas) {
  const held = new Set();
  const clicks = [];

  function onKeyDown(event) {
    if (has(CONTROLS.drift, event.code) || has(CONTROLS.up, event.code) || has(CONTROLS.down, event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) held.add(event.code);
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onBlur() {
    held.clear();
  }
  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    clicks.push({
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    });
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** The driving input for this frame: steer, throttle, brake, drift. */
    driving() {
      let steer = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) steer -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) steer += 1;
      const throttle = held.has('ArrowUp') || held.has('KeyW') ? 1 : 0;
      const brake = held.has('ArrowDown') || held.has('KeyS') ? 1 : 0;
      const drift = held.has('Space');
      return { steer, throttle, brake, drift };
    },
    /** True once when any of `codes` is held, then it is consumed. */
    pressed(codes) {
      for (const code of codes) {
        if (held.has(code)) {
          held.delete(code);
          return true;
        }
      }
      return false;
    },
    /** True when any key at all is held (for "press any key" prompts). */
    anyKey() {
      return held.size > 0;
    },
    /** Drain the click queue: [{x, y}] in canvas pixels. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousedown', onMouseDown);
    },
  };
}
