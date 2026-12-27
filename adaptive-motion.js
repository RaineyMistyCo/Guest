// Shared by independently deployed sites. Measure visible frames only.
(() => {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const mode = window.siteMotion = new EventTarget();
  let slow = false, previous, start, frames, late, bad, good;
  let retry = 15000, retryAt = 0, restored = -Infinity, pending;
  function publish() {
    const reduced = preference.matches || slow;
    if (mode.matches === reduced) return;
    mode.matches = reduced;
    document.documentElement.toggleAttribute('data-light-motion', reduced);
    mode.dispatchEvent(new Event('change'));
  }
  function restart() {
    cancelAnimationFrame(pending);
    previous = start = undefined;
    frames = late = bad = good = 0;
    publish();
    if (!document.hidden && !preference.matches) pending = requestAnimationFrame(sample);
  }
  function sample(now) {
    if (previous === undefined) start = now;
    else {
      frames++;
      if (now - previous > 45) late++;
    }
    previous = now;
    if (now - start >= 1500) {
      const fps = frames * 1000 / (now - start);
      bad = fps < 24 || late > frames * .2 ? bad + 1 : 0;
      good = fps >= 28 && late <= frames * .05 ? good + 1 : 0;
      if (!slow && bad >= 2) {
        // Back off when restoring full effects repeatedly overloads the page.
        retry = now - restored < 10000 ? Math.min(120000, retry * 2) : 15000;
        retryAt = now + retry;
        slow = true;
        publish();
      } else if (slow && good >= 5 && now >= retryAt) {
        restored = now;
        slow = false;
        publish();
      }
      start = now;
      frames = late = 0;
    }
    pending = requestAnimationFrame(sample);
  }
  preference.addEventListener('change', restart);
  document.addEventListener('visibilitychange', restart);
  restart();
})();
