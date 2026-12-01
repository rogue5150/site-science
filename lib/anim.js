// Play / pause animations, the same in every applet (projectile, energy, fibres, integration…).
//
//   const anim = animation((dt) => { …advance the state by dt [s]…; if (atTheEnd) anim.halt(); update(); });
//   anim.start();   anim.halt();   anim.playing
//
// frame(dt) is called on every screen frame (requestAnimationFrame) with the real time elapsed since the last frame,
// in seconds, so the speed is the same on every screen. halt() only stops the loop (no callback): the applet redraws
// itself when it wants to (e.g. to change its ▶ / ⏸ button).

export function animation(frame) {
  let raf = 0, last = 0;
  const tick = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    raf = requestAnimationFrame(tick);   // before frame(): frame() may halt()
    frame(dt);
  };
  return {
    start() { if (raf) return; last = performance.now(); raf = requestAnimationFrame(tick); },
    halt() { cancelAnimationFrame(raf); raf = 0; },
    get playing() { return raf !== 0; },
  };
}
