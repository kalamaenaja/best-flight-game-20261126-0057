// Input: keyboard and mouse, read as one control frame.
//   Arrows or A/D — pitch and roll (Up climbs, Left banks left)
//   W / S        — throttle up / down (Shift / Ctrl do the same)
//   Mouse        — where the pointer sits from the centre of the screen is
//                  the bank and pitch asked for, so a mouse alone can fly;
//                  the wheel works the throttle
//   Space/Enter  — confirm / start, P — pause, click — confirm
// A key held wins over the mouse that frame, so the two never fight.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerSeen = false;
  let wheelDelta = 0;

  function keyOf(event) {
    // Normalise every key to lower case: 'ArrowUp' and 'arrowup' are the
    // same key, and the checks below all read lower-case names.
    return event.key.toLowerCase();
  }
  window.addEventListener('keydown', (event) => {
    const key = keyOf(event);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'enter') actions |= ACTION_CONFIRM;
    if (key === 'p') actions |= ACTION_PAUSE;
  });
  window.addEventListener('keyup', (event) => keys.delete(keyOf(event)));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / rect.width - 0.5;
    pointerY = (event.clientY - rect.top) / rect.height - 0.5;
    pointerSeen = true;
  });
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheelDelta += event.deltaY < 0 ? 1 : -1;
  }, { passive: false });

  function has(...names) {
    return names.some((name) => keys.has(name));
  }

  /** Pitch, roll and throttle for this frame, each -1..1. */
  function control() {
    let pitch = 0;
    let roll = 0;
    let throttle = 0;
    if (has('arrowup')) pitch += 1;
    if (has('arrowdown')) pitch -= 1;
    if (has('arrowleft', 'a')) roll -= 1;
    if (has('arrowright', 'd')) roll += 1;
    if (has('w', 'shift')) throttle += 1;
    if (has('s', 'control')) throttle -= 1;
    if (pitch === 0 && roll === 0 && pointerSeen) {
      // The mouse asks: right of centre banks right, above centre climbs.
      roll = Math.max(-1, Math.min(1, pointerX * 2.4));
      pitch = Math.max(-1, Math.min(1, -pointerY * 2.4));
    }
    if (wheelDelta !== 0) {
      throttle += wheelDelta > 0 ? 1 : -1;
      wheelDelta = 0;
    }
    return { pitch, roll, throttle };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { control, takeActions };
}
