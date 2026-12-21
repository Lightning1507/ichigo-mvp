/* Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039 */
/* Lucian UX/UI Prompt #016 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#016 */

import { $, $$ } from './ui.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function mountReviewTabs(root, panel, onSelect) {
  const tabs = $$('.u039-tab', root);
  const pill = $('.u039-pill', root);
  let current = 0;

  function movePill(animate) {
    const tab = tabs[current];
    if (!tab.offsetWidth) return;
    if (!animate) pill.style.transition = 'none';
    pill.style.setProperty('--x', tab.offsetLeft + 'px');
    pill.style.setProperty('--w', tab.offsetWidth + 'px');
    if (!animate) {
      void pill.offsetWidth;
      pill.style.transition = '';
    }
  }

  function sync(index) {
    current = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === current));
      tab.tabIndex = i === current ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', tabs[current].id);
    movePill(true);
  }

  function select(index, focus) {
    if (focus) tabs[index].focus();
    if (index === current) return;
    const direction = index > current ? 1 : -1;
    sync(index);
    onSelect(index);
    if (reducedMotion.matches) return;
    $$('.review-card', panel).slice(0, 6).forEach((card, i) => {
      card.animate([{ transform: 'translateX(' + direction * 70 + '%)' }, { transform: 'none' }],
        { duration: 550, delay: i * 45, easing: 'cubic-bezier(.34,1.45,.64,1)', fill: 'backwards' });
      card.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 350, delay: i * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', event => {
      const indices = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(indices, event.key)) return;
      event.preventDefault();
      select(indices[event.key], true);
    });
  });
  new ResizeObserver(() => movePill(false)).observe(root);
  return sync;
}

const starPath = 'M26 4.5l6.4 13.2 14.4 2-10.5 10.1 2.6 14.3L26 37.3l-12.9 6.8 2.6-14.3L5.2 19.7l14.4-2z';
const words = ['Chọn số sao', 'Rất không hài lòng', 'Chưa hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'];

export function mountReviewRating(root) {
  const wrap = $('.u016-stars', root);
  const input = $('[name="rating"]', root);
  const score = $('.u016-score', root);
  const word = $('.u016-word', root);
  const stars = [];
  const timers = [];
  let value = 0;

  function preview(next) {
    stars.forEach((star, i) => star.classList.toggle('is-pre', i < next && i >= value));
  }

  function set(next) {
    const previous = value;
    value = next;
    input.value = next ? String(next) : '';
    wrap.setAttribute('aria-valuenow', String(next));
    wrap.setAttribute('aria-valuetext', next ? next + ' sao, ' + words[next] : 'Chưa đánh giá');
    score.textContent = next ? next + '/5' : '—';
    word.lastElementChild.textContent = words[next];
    timers.forEach(clearTimeout);
    timers.length = 0;
    stars.forEach((star, i) => {
      star.classList.remove('is-pre', 'is-pop');
      if (i >= next || i < previous || reducedMotion.matches) {
        star.classList.toggle('is-on', i < next);
      } else {
        timers.push(setTimeout(() => star.classList.add('is-on', 'is-pop'), (i - previous) * 70));
      }
    });
  }

  for (let i = 1; i <= 5; i++) {
    const star = document.createElement('span');
    star.className = 'u016-s';
    star.setAttribute('aria-hidden', 'true');
    star.dataset.rating = i;
    star.innerHTML = '<svg viewBox="0 0 52 52"><path class="bg" d="' + starPath + '" stroke-linejoin="round"/><path class="fg" d="' + starPath + '"/></svg>';
    for (let k = 0; k < 5; k++) {
      const spark = document.createElement('i');
      spark.style.setProperty('--a', k * 72 + 'deg');
      star.append(spark);
    }
    star.addEventListener('pointerenter', () => preview(i));
    star.addEventListener('click', () => set(i));
    wrap.append(star);
    stars.push(star);
  }
  wrap.addEventListener('pointerleave', () => preview(0));
  wrap.addEventListener('keydown', event => {
    const deltas = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    const endpoints = { Home: 0, End: 5 };
    let next;
    if (Object.hasOwn(deltas, event.key)) next = Math.max(0, Math.min(5, value + deltas[event.key]));
    else if (Object.hasOwn(endpoints, event.key)) next = endpoints[event.key];
    else if (/^[0-5]$/.test(event.key)) next = Number(event.key);
    else return;
    event.preventDefault();
    set(next);
  });
  return () => set(0);
}
