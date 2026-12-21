/* Lucian UX/UI Prompt #251 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#251 */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const riseEase = 'cubic-bezier(.2,.8,.2,1)';

export function revealCards(grid, skip = 0) {
  if (reducedMotion.matches || !grid?.animate) return;
  [...grid.children].slice(skip).forEach((card, index) => {
    const delay = (index % 3) * 90;
    card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay, fill: 'backwards' });
    card.animate([{ transform: 'translateY(26px) scale(.97)' }, { transform: 'none' }],
      { duration: 700, delay, easing: riseEase, fill: 'backwards' });
  });
}

export function revealPage(section) {
  if (reducedMotion.matches || !section.animate) return;
  section.getAnimations().forEach(animation => animation.cancel());
  section.animate([{ opacity: .4, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }],
    { duration: 340, easing: riseEase });
}

export function animatePlanChoice(grid, update) {
  if (reducedMotion.matches || !grid.animate) {
    update();
    return;
  }
  const cardPositions = new Map([...grid.querySelectorAll('[data-plan]')].map(card =>
    [card.dataset.plan, card.getBoundingClientRect()]));
  update();
  for (const card of grid.querySelectorAll('[data-plan]')) {
    const previous = cardPositions.get(card.dataset.plan);
    if (!previous) continue;
    const next = card.getBoundingClientRect();
    const dx = previous.left - next.left;
    const dy = previous.top - next.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      card.animate([{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }],
        { duration: 350, easing: riseEase });
    }
  }
  const chosen = grid.querySelector('.plan-card.selected');
  chosen?.animate([{ boxShadow: '0 0 0 5px #ad35544a' }, { boxShadow: '0 0 0 2px #96263e25' }],
    { duration: 520, easing: riseEase });
  for (const badge of grid.querySelectorAll('.selected .photo-tag, .backup .photo-tag')) {
    badge.animate([{ opacity: .45, transform: 'translateY(4px) scale(.94)' }, { opacity: 1, transform: 'none' }],
      { duration: 340, easing: riseEase });
  }
}

export function focusResults(control, scrollTarget = control) {
  control.focus({ preventScroll: true });
  scrollTarget.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}
