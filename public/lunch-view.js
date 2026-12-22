import { waiting, game } from './wait.js';
/* Lucian UX/UI Prompt #444 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#444 */
import { clock, getLocation, money, timeStatus, walk } from './model.js';
import { escape, icon } from './ui.js';

export const placeName = (id) => getLocation(id)?.name ?? 'Chưa chọn vị trí';

export function displayPrice(price, restaurant) {
  if (Number.isFinite(price)) return money(price);
  if (Number.isFinite(restaurant.typicalPrice)) return `Khoảng ${money(restaurant.typicalPrice)}/người`;
  return 'Chưa có giá thực đơn';
}

export function menuPhoto(restaurant, index) {
  if (restaurant.map) return '';
  if (index === 0)
    return `<span class="menu-photo"><img src="/assets/${restaurant.photo}.jpg" width="80" height="80" loading="lazy" alt=""></span>`;
  const { sheet, row } = restaurant.menuPhotos;
  return `<span class="menu-photo menu-photo-sheet menu-photo-${row} menu-photo-${index === 1 ? 'left' : 'right'}"><img src="/assets/menu-${sheet}.webp" width="160" height="160" loading="lazy" alt=""></span>`;
}

export function venuePhoto(restaurant, className, overlay = '') {
  if (!restaurant?.map) {
    return `<div class="${className} photo-${restaurant?.photo ?? 'rice'}" role="img" aria-label="Ảnh minh họa món ăn">${overlay}</div>`;
  }
  const image = restaurant.image
    ? `<img src="${escape(restaurant.image)}" class="venue-photo-image" alt="${escape(restaurant.imageAlt ?? 'Ảnh từ hồ sơ ' + restaurant.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : '';
  return `<div class="${className} venue-photo"><span class="venue-photo-fallback" aria-hidden="true">${icon('pin')} Chưa có ảnh</span>${image}${overlay}</div>`;
}

export const emptyCard = (title, text) =>
  `<div class="empty"><span>${icon('clock')}</span><h3>${escape(title)}</h3><p>${escape(text)}</p></div>`;

export function actionButton(action, label, variant = 'plain', id, index) {
  return `<button type="button" class="button button-${variant}" data-lunch="${action}"${id ? ` data-venue="${id}"` : ''}${index === undefined ? '' : ` data-dish="${index}"`}>${label}</button>`;
}

export function timingStatus({ status, estimatedArrival, deadline, defaultWait, wait }) {
  return `<div class="return-time tone-${status.tone}">
    <p class="return-line"><span class="return-label">${defaultWait ? 'Ước tính về' : 'Dự kiến về'} <time>${clock(estimatedArrival)}</time></span><span class="deadline-mark">Hạn về ${clock(deadline)}</span></p>
    <p class="spare">${deadline > estimatedArrival && status.tone === 'safe' ? 'Sớm ' + (deadline - estimatedArrival) + ' phút' : status.label}${defaultWait ? ' · Chờ ước tính ' + wait + ' phút' : ''}</p>
  </div>`;
}

export function bufferImpact(plan) {
  return plan.actualMargin < 0 && plan.buffer > 0 ? ` · Vượt hạn ${-plan.remainingMinutes} phút` : '';
}

const facts = (rows) =>
  `<dl class="journey-facts">${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

export function breakdown(plan, open = false) {
  return `<details class="plan-timing"${open ? ' open' : ''}>
    <summary>Chi tiết thời gian${icon('chevron')}</summary>
    <dl class="breakdown">
      ${[
        ['Đi bộ đến quán', plan.outbound],
        ['Chờ món', plan.wait],
        ['Dùng bữa', plan.meal],
        ['Đi bộ về lớp', plan.inbound],
        ['Dự phòng', plan.buffer]
      ]
        .map(([title, minutes]) => `<div><dt>${title}</dt><dd>${minutes} phút</dd></div>`)
        .join('')}
      <div><dt>Mốc có dự phòng</dt><dd>${clock(plan.safeArrival)}${bufferImpact(plan)}</dd></div>
    </dl></details>`;
}

export function planCard(plan, venueRating, { tag, open, active, change } = {}) {
  const { restaurant, item } = plan;
  const id = restaurant.id;
  return `<article class="plan-card${active ? ' selected' : ''}" data-plan="${id}">
    ${venuePhoto(restaurant, 'meal-photo', item.index > 0 ? menuPhoto(restaurant, item.index) : '')}
    <div class="card-content">
      ${tag ? `<span class="photo-tag${active ? ' active' : ''}">${tag}</span>` : ''}
      <div class="card-top"><div><h3><a class="restaurant-link" href="#quan/${id}">${escape(restaurant.name)}</a></h3>
      <p>${escape(restaurant.area)}</p></div><strong class="price">${displayPrice(item.price, restaurant)}</strong></div>
      <p class="plan-dish">${escape(item.dish)}</p>
      <div class="plan-card-links">${venueRating(restaurant, 'popup')}<a class="button button-text plan-menu-link" href="#quan/${id}/thuc-don">Chi tiết quán</a></div>
      ${timingStatus(plan)}
      <p class="plan-timing-note">Đi ${plan.outbound} phút <span>Về lớp ${plan.inbound} phút</span></p>
      ${plan.budget ? `<p class="plan-timing-note">${plan.priceEstimate == null ? 'Chưa đối chiếu được ngân sách' : `${item.price == null ? 'Mức chi tham khảo ' : ''}${plan.inBudget ? 'trong ngân sách' : 'vượt ngân sách'}`}</p>` : ''}
      ${plan.matchingReview ? '<p class="plan-timing-note">Có đánh giá từ người có điểm chung</p>' : ''}
      ${breakdown(plan, open)}
      <div class="card-actions"><button class="button button-text" type="button" data-review-preview="${escape(id)}" aria-haspopup="dialog">Xem đánh giá</button>
      ${restaurant.map ? actionButton('route-plan', 'Xem tuyến', 'text', id, item.index) : ''}
      ${actionButton('choose', change ? 'Chọn quán này' : 'Chọn quán', 'plain', id, item.index)}</div>
    </div>
  </article>`;
}

const stages = {
  SELECTED: 0,
  TRAVELLING: 0,
  ARRIVED: 1,
  REPLANNING: 1,
  DINING: 2,
  RETURNING: 3,
  COMPLETED: 4
};

export function drawJourneySteps(node, status, previous) {
  const step = stages[status];
  const length = ['Đến quán', 'Chờ món', 'Dùng bữa', 'Về lớp'];
  if (!node.children.length) {
    node.innerHTML = length
      .map(
        (label, i) =>
          `${i ? '<li class="u444-ln" aria-hidden="true"><i></i></li>' : ''}<li class="u444-s"><span class="u444-dot" aria-hidden="true"><b>${i + 1}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9.5"/></svg></span><span class="u444-label">${label}</span><span class="sr-only u444-state"></span></li>`
      )
      .join('');
  }
  const from = stages[previous] ?? step;
  for (const [i, line] of [...node.querySelectorAll('.u444-ln')].entries()) {
    line.classList.toggle('is-on', i < Math.min(step, length.length - 1));
    line.style.setProperty('--d', (i >= from && i < step ? (i - from) * 0.26 : 0) + 's');
  }
  for (const [i, item] of [...node.querySelectorAll('.u444-s')].entries()) {
    const done = i < step;
    item.classList.toggle('is-done', done);
    item.classList.toggle('is-cur', i === step);
    item.style.setProperty('--d', (done && i >= from ? (i - from + 1) * 0.26 : 0) + 's');
    if (i === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    item.querySelector('.u444-state').textContent = done ? 'Đã hoàn thành' : '';
  }
}

function comparisonCard(plan, label, action, help = '') {
  return `<article class="path-card" data-venue="${escape(plan.restaurant.id)}">
    <p class="path-label">${label}</p><h3>${escape(plan.restaurant.name)}</h3>
    <p>${escape(plan.item.dish)} · <strong>${displayPrice(plan.item.price, plan.restaurant)}</strong></p>
    ${timingStatus(plan)}${help ? `<p class="path-help">${help}</p>` : ''}
    <div class="rail">${[
      ['Đi tiếp', plan.outbound],
      [plan.defaultWait ? 'Chờ' : 'Quán báo', plan.wait],
      ['Dùng bữa', plan.meal],
      ['Về lớp', plan.inbound]
    ]
      .map(([name, t]) => '<div><small>' + name + '</small><b>' + t + ' phút</b></div>')
      .join(
        ''
      )}</div><div class="inline-actions path-actions">${action}${plan.restaurant.map && plan.outbound > 0 ? actionButton('route-plan', 'Xem tuyến', 'text', plan.restaurant.id, plan.item.index) : ''}</div>
  </article>`;
}

function comparison(journey, { current, alternative, safe, limited, overBudget }, venueRating) {
  const unknown = journey.waitingUntil[journey.restaurantId] == null;
  const preferred = unknown ||
    current.status.tone === 'late' || (current.remainingMinutes < 0 && alternative?.remainingMinutes >= 0);
  const availableAfterFood = journey.deadline - current.readyAt;
  const other = [...safe, ...limited].slice(1);
  return `<div class="comparison" aria-labelledby="journey-title">
    <div class="comparison-grid">
      ${unknown ? `<article class="path-card">
        <p class="path-label">Quán hiện tại</p><h3>${escape(current.restaurant.name)}</h3>
        <div class="return-time tone-warning"><strong>Chưa rõ thời gian chờ tại quán</strong></div>
        <div>${current.maxWait >= 0 ? 'Có thể chờ thêm ' + current.maxWait + ' phút để giữ dự phòng.' : 'Không còn đủ thời gian dự phòng.'}</div>
        <div class="inline-actions path-actions">${actionButton('keep','Tiếp tục chờ')}</div>
      </article>` : comparisonCard(
        current,
        'Tiếp tục chờ',
        actionButton('keep', 'Tiếp tục chờ', preferred && alternative ? 'plain' : 'primary'),
        `Có món khoảng ${clock(current.readyAt)}. ${availableAfterFood >= 0 ? `Còn ${availableAfterFood} phút để ăn và về lớp.` : 'Lúc có món đã qua hạn về.'}`
      )}
      ${
        alternative
          ? comparisonCard(
              alternative,
              'Đổi quán',
              actionButton(
                'choose',
                'Chuyển sang quán này',
                preferred ? 'primary' : 'plain',
                alternative.restaurant.id,
                alternative.item.index
              )
            )
          : emptyCard(
              'Chưa có quán khác kịp giờ',
              overBudget.length
                ? 'Có quán kịp giờ nhưng vượt ngân sách hiện tại.'
                : 'Thời gian còn lại chưa đủ để đi đến quán khác, ăn và về lớp.'
            )
      }
    </div>
    ${other.length ? `<details class="other-choices"><summary>Xem thêm ${other.length} phương án</summary><div class="card-grid">${other.map((plan) => planCard(plan, venueRating, { change: true })).join('')}</div></details>` : ''}
    <div class="inline-actions comparison-actions">${actionButton('delay', 'Cập nhật thời gian chờ')}${actionButton('meal', 'Chỉnh thời gian ăn')}${actionButton('return', 'Về thẳng lớp', alternative || current.actualMargin >= 0 ? 'text' : 'primary')}</div>
  </div>`;
}

export function renderJourneyStage(journey, estimates, { demo, now, venueRating }) {
  const { status, restaurantId, destination, buffer, arrivedAt, servedAt, finishedAt, skippedMeal } = journey;
  const { current, alternative } = estimates;
  const { restaurant, item } = current;
  const restaurantName = escape(restaurant.name);
  const target = escape(placeName(destination));
  const meal = `${escape(item.dish)} · ${displayPrice(item.price, restaurant)}`;
  const heading = (text, help = '') =>
    `<div class="journey-title"><h1 id="journey-title" tabindex="-1">${text}</h1>${help ? `<p>${help}</p>` : ''}</div>`;
  if (status === 'REPLANNING')
    return (
      heading(
        'Chờ tiếp hay đổi quán?',
        `Tính từ ${restaurantName} lúc ${clock(now)} · Hạn về ${clock(journey.deadline)}`
      ) + comparison(journey, estimates, venueRating)
    );
  if (status === 'COMPLETED') {
    const margin = journey.deadline - journey.completedAt;
    const canReview = !skippedMeal && finishedAt != null;
    const stops = [
      [journey.origin, journey.startedAt],
      ...journey.visits.map((x) => [x.id, x.arrivedAt]),
      [destination, journey.completedAt]
    ];
    const result = margin > 0 ? 'Sớm ' + margin + ' phút' : margin < 0 ? 'Trễ ' + -margin + ' phút' : 'Đúng giờ';
    return `<div class="done8 ${margin < 0 ? 'late8' : ''}"><div class="seal8" aria-hidden="true">${margin < 0 ? '!' : icon('check')}</div>
    ${heading(result, 'Đã về ' + target + ' lúc ' + clock(journey.completedAt) + ' · Hạn ' + clock(journey.deadline))}
    ${skippedMeal ? '<p>Về thẳng lớp · Chưa dùng bữa</p>' : ''}
    <ol>${stops.map(([id, at]) => '<li><time>' + clock(at) + '</time><b>' + escape(placeName(id)) + '</b></li>').join('')}</ol>
    <div class="inline-actions">${canReview ? actionButton('review', 'Viết đánh giá', 'primary') : ''}${actionButton('new', 'Lập kế hoạch mới', canReview ? 'plain' : 'primary')}</div></div>`;
  }
  if (status === 'RETURNING') {
    const minutes = walk(journey.position, destination, journey.mode);
    const arrive = journey.stageAt + minutes;
    const estimate = Math.max(now, arrive);
    return (
      heading(`Quay lại ${target}`, `Từ ${escape(placeName(journey.position))} · Đi bộ khoảng ${minutes} phút`) +
      `
      <div class="journey-stage-panel">${timingStatus({ status: timeStatus(journey.deadline - estimate, journey.deadline - estimate - buffer), estimatedArrival: estimate, deadline: journey.deadline })}
        <div class="inline-actions">${actionButton('route-return', 'Dẫn đường về lớp', 'primary')}${actionButton('complete', 'Đã về lớp')}</div>
      </div>`
    );
  }
  if (status === 'DINING') {
    const leaveIn = current.latestDeparture - now;

    const left = Math.max(0, servedAt + journey.meal - now);
    return (
      heading('Dùng bữa tại ' + restaurantName) +
      `
      <div class="lunch7"><section class="decision7">
      <div class="mini7">${left ? 'Còn ' + left + ' phút dùng bữa' : 'Đã hết giờ dùng bữa'}</div>
      <div class="decision-text ${leaveIn <= 2 ? 'urgent7' : ''}"><h2>${leaveIn <= 0 ? 'Nên về lớp ngay' : 'Rời quán trước ' + clock(current.latestDeparture)}</h2><p>${leaveIn <= 0 ? 'Đi ngay sẽ về lúc ' + clock(now + current.inbound) : 'Đi bộ ' + current.inbound + ' phút · Dự phòng ' + buffer + ' phút'}</p></div>
      <div class="inline-actions">Nhận món lúc ${clock(servedAt)} ${actionButton('correct-time', 'Sửa giờ nhận', 'text')}</div>
      <div class="inline-actions">${actionButton('finish', 'Tôi đã ăn xong', 'primary')}${actionButton('route-return', 'Xem đường về lớp')}</div></section>
      ${game(journey, leaveIn <= 2, leaveIn <= 2 ? 'Đến giờ về lớp' : !left ? 'Đã hết giờ ăn' : '')}</div>`
    );
  }
  if (status === 'ARRIVED') {
    return heading(restaurantName, 'Đến lúc ' + clock(arrivedAt)) + waiting(journey, current, now, demo);
  }
  return (
    heading(restaurantName, `${status === 'SELECTED' ? 'Quán bạn đã chọn' : 'Đang đến quán'} · ${meal}`) +
    `
    <div class="journey-stage-panel">
      ${timingStatus(current)}
      ${facts([
        ['Từ', escape(placeName(journey.position))],
        [status === 'TRAVELLING' ? 'Đi bộ còn khoảng' : 'Đi bộ đến quán', `${current.outbound} phút`],
        ['Quay lại', target]
      ])}

      <div class="inline-actions">${actionButton('route-out', status === 'SELECTED' ? 'Bắt đầu đi' : 'Tiếp tục dẫn đường', 'primary')}${actionButton('arrive', 'Đã đến quán')}${actionButton('return', 'Về thẳng lớp', 'text')}</div>
    </div>`
  );
}
