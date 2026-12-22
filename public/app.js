import { emptyProfile, haiYenExampleReview, needOptions, seedReviews, tasteOptions } from './data.js';
import { clock, initialWait, findRestaurants, getLocation, money, parseEnteredClock, restaurantsForMode, reviewRelevance, summarizeRatings, tasteLabel, today, validateProfile, validateReview } from './model.js';
import { canChoose } from './journey.js';
import { mountLunch } from './lunch.js';
import { actionButton, displayPrice, menuPhoto, timingStatus, venuePhoto } from './lunch-view.js';
import { revealCards, revealPage } from './motion.js';
import { mountReviewRating, mountReviewTabs } from './review-controls.js';
import { $, $$, escape, icon, makeChips, request, setErrors, setOptions } from './ui.js';

const profileForm = $('#profile-form');
const customBudgetField = $('#custom-budget');
const customBudgetButton = $('[data-budget=""]', profileForm);
const budgetPresets = $$('[data-budget]:not([data-budget=""])', profileForm);
const reviewForm = $('#review-form');
const reviewPlace = $('#review-place');
const restaurantSearch = $('#restaurant-search');
const detail = $('#restaurant-detail');
const reviewPreview = $('#venue-reviews-dialog');
const currentRestaurant = id => {
  const place = getLocation(id);
  return place?.menu ? place : null;
};
const numeric = value => value === '' || value === null ? NaN : Number(value);
const ratingFormat = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

document.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.classList.contains('venue-photo-image')) event.target.hidden = true;
}, true);

let profile = emptyProfile;
let reviews;
let venueRatings = new Map();
let reviewFailed = false;
let reviewRequest = 0;
let matchesOnly = false;
let toastTimer;
let demoProfile;
let demoPosts;
let lastRead;
let profileVersion = 0;
let reviewPreviewOpener;

function readDemo(key, fallback) {
  try { return JSON.parse(sessionStorage.getItem('ichigo.demo.' + key)) ?? fallback; }
  catch { return fallback; }
}

function keepDemo(key, value) {
  try { sessionStorage.setItem('ichigo.demo.' + key, JSON.stringify(value)); }
  catch { throw { message: 'Trình duyệt chưa cho phép lưu dữ liệu thử.' }; }
}

function getProfile(mode) {
  return mode === 'demo' ? demoProfile : profile;
}

demoProfile = readDemo('profile', { ...emptyProfile, budget: 40000, tastes: ['Nhiều rau'], needs: ['Không cay'] });
demoPosts = readDemo('reviews', []);

for (const node of $$('[data-icon]')) node.innerHTML = icon(node.dataset.icon);
makeChips($('#tastes'), tasteOptions.map(text => ({ label: tasteLabel(text), value: text })), 'tastes');
makeChips($('#needs'), needOptions.map(text => ({ label: text, value: text })), 'needs');
const resetRating = mountReviewRating($('#ratings'));
const syncReviewTabs = mountReviewTabs($('.u039'), $('#review-panel'), index => {
  matchesOnly = index === 1;
  renderReviews();
});

function showToast(text) {
  const node = $('#toast');
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 4800);
}

const lunch = mountLunch({
  venueRating, getProfile,
  getReviews: () => reviews ?? [],
  toast: showToast,
  onReview: openReview,
  onModeChange() {
    demoProfile = readDemo('profile', { ...emptyProfile, budget: 40000, tastes: ['Nhiều rau'], needs: ['Không cay'] });
    demoPosts = readDemo('reviews', []);
    reviews = undefined;
    venueRatings = new Map();
    matchesOnly = false;
    lastRead = null;
    loadReviews();
  }
});

const activeProfile = () => getProfile(lunch.mode());

function ratingContents(restaurantId) {
  const rating = venueRatings.get(restaurantId);
  if (!rating) {
    if (reviews) return 'Chưa có đánh giá';
    return reviewFailed ? 'Tạm thời chưa tải được điểm' : 'Đang tải điểm…';
  }
  const score = ratingFormat.format(rating.average);
  const count = rating.count + (rating.example ? ' đánh giá mẫu' : ' đánh giá');
  return '<span class="venue-score"><span aria-hidden="true">★</span><strong>' + score +
    '<span aria-hidden="true">/5</span><span class="sr-only"> trên 5 sao</span></strong></span><span>' + count + '</span>';
}

function venueRating(restaurant, target = 'inline') {
  const { id, name } = restaurant;
  const content = `<span class="venue-rating" data-rating-for="${escape(id)}">${ratingContents(id)}</span>`;
  const label = `<span class="sr-only">Xem đánh giá của ${escape(name)}. </span>`;
  if (target === 'popup') {
    return `<button class="venue-rating-link" type="button" data-review-preview="${escape(id)}" aria-haspopup="dialog">${label}${content}${icon('message')}</button>`;
  }
  if (target === 'page') return `<a class="venue-rating-link" href="#review/${escape(id)}">${label}${content}${icon('arrow')}</a>`;
  return content;
}

function reviewCard(item, match, { showVenue = true, idPrefix = 'review-' } = {}) {
  const restaurant = currentRestaurant(item.restaurantId);
  const initials = item.alias.trim().split(/\s+/).slice(-2).map(name => name[0]).join('').toLocaleUpperCase('vi');
  const visitDate = item.date.split('-').reverse().join('/');
  return `
    <article class="review-card" id="${idPrefix}${escape(item.id)}" tabindex="-1">
      <div class="review-meal">
        ${venuePhoto(restaurant, 'review-photo')}
        <div class="review-dish">
          ${showVenue && restaurant ? '<a class="review-place restaurant-link" href="#quan/' + restaurant.id + '">' + icon('pin') + escape(restaurant.name) + '</a>' : ''}
          <h3>${escape(item.dish)}</h3>
          <div class="rating" role="img" aria-label="${item.rating} trên 5 sao"><span class="rating-stars" aria-hidden="true">${'★'.repeat(item.rating)}<span>${'☆'.repeat(5 - item.rating)}</span></span><strong aria-hidden="true">${item.rating}/5</strong></div>
        </div>
        <div class="review-price"><strong class="price">${money(item.price)}</strong><span>Giá thực trả</span><span>Ghé <time datetime="${escape(item.date)}">${escape(visitDate)}</time></span></div>
      </div>
      ${match.common.length || match.inBudget ? '<div class="review-matches">' +
        match.common.map(reason => '<span>' + icon('check') + escape(reason) + '</span>').join('') +
        (match.inBudget ? '<span class="budget-match">Món trong ngân sách của bạn</span>' : '') + '</div>' : ''}
      ${item.visitTime || item.waitMinutes != null ? '<p class="review-visit">Ghé' + (item.visitTime ? ' lúc ' + escape(item.visitTime) : '') +
        (item.waitMinutes != null ? ' · Chờ ' + Number(item.waitMinutes) + ' phút' : '') + '</p>' : ''}
      <div class="review-copy">
        <p><strong>Nhận xét</strong>${escape(item.liked)}</p>
        ${item.note ? '<p class="review-caution"><strong>Lưu ý</strong>' + escape(item.note) + '</p>' : ''}
      </div>
      <div class="review-author">
        <div class="avatar" aria-hidden="true">${escape(initials)}</div>
        <div><strong>${escape(item.alias)}</strong></div>
        ${item.simulated ? '<span class="review-example">Bài thử · Riêng bạn</span>' : item.example ? '<span class="review-example">Bài mẫu</span>' : ''}
      </div>
    </article>`;
}

function renderCatalog() {
  const found = findRestaurants(restaurantSearch.value, 'live');
  $('#restaurant-count').textContent = found.length + (restaurantSearch.value.trim() ? ' quán phù hợp' : ' quán ăn');
  $('#restaurant-list').innerHTML = found.length ? found.map(restaurant => `
    <article class="catalog-card">
      ${venuePhoto(restaurant, 'catalog-photo')}
      <div class="catalog-card-body">
        <p class="catalog-area">${icon('pin')}${escape(restaurant.area)}</p>
        <h2><a class="restaurant-link" href="#quan/${restaurant.id}">${escape(restaurant.name)}</a></h2>
        <p class="catalog-dish">${escape(restaurant.dish)}<strong class="price">${displayPrice(restaurant.price, restaurant)}</strong></p>
        ${venueRating(restaurant, 'page')}
        <a class="button button-plain catalog-action" href="#quan/${restaurant.id}${restaurant.map ? '' : '/thuc-don'}" aria-label="${restaurant.map ? 'Xem chi tiết ' : 'Xem thực đơn của '}${escape(restaurant.name)}">${restaurant.map ? 'Xem chi tiết' : 'Xem thực đơn'}${icon('arrow')}</a>
      </div>
    </article>
  `).join('') : '<div class="empty"><h2>Không tìm thấy quán</h2><p>Thử gõ tên món hoặc khu vực ngắn hơn.</p><button type="button" class="button button-plain" id="clear-restaurant-search">Xóa tìm kiếm</button></div>';
}

function renderRestaurant(id, animate) {
  const restaurant = currentRestaurant(id);
  if (!restaurant) {
    detail.innerHTML = '<div class="empty"><h1 id="detail-title" tabindex="-1">Không tìm thấy quán</h1><a href="#quan" class="button button-plain">Về danh sách quán</a></div>';
    return;
  }
  const timing = lunch.detailPlan(id);
  const trip = lunch.journey();
  const allowChoice = canChoose(trip?.status);
  detail.innerHTML = `
    <a href="#quan" class="button button-text detail-back"><span aria-hidden="true">←</span> Danh sách quán</a>
    <div class="detail-header">
      ${venuePhoto(restaurant, 'detail-photo')}
      <div class="detail-overview">
        <p class="catalog-area">${icon('pin')}${escape(restaurant.area)}</p>
        <h1 id="detail-title" tabindex="-1">${escape(restaurant.name)}</h1>
        <div class="detail-rating">${venueRating(restaurant, 'page')}</div>
        <dl class="detail-facts">
          <div><dt>Món gợi ý</dt><dd>${escape(restaurant.dish)}</dd></div>
          <div><dt>Mức giá</dt><dd class="price">${displayPrice(restaurant.price, restaurant)}</dd></div>
          <div><dt>Chờ món ước tính</dt><dd>${initialWait(restaurant)} phút</dd></div>
        </dl>
        <div class="detail-plan" id="detail-plan">${detailPlan(id)}</div>
        <p class="data-note">${icon('info')} ${restaurant.map ? 'Thời gian chờ là ước tính, bạn có thể cập nhật khi đến quán.' : 'Thông tin quán và thời gian chờ là dữ liệu minh họa.'}</p>
        ${restaurant.source ? `<div class="inline-actions"><a class="text-button" target="_blank" rel="noopener noreferrer" href="${escape(restaurant.source)}">${restaurant.image && !restaurant.imageSource ? 'Nguồn địa chỉ và ảnh' : 'Nguồn địa chỉ'}</a>
          ${restaurant.imageSource ? `<a class="text-button" target="_blank" rel="noopener noreferrer" href="${escape(restaurant.imageSource)}">Nguồn ảnh</a>` : ''}</div>` : ''}
      </div>
    </div>
    <section class="detail-menu" id="detail-menu" aria-labelledby="detail-menu-title">
      <h2 id="detail-menu-title" tabindex="-1">${restaurant.map ? 'Món tham khảo' : 'Thực đơn'}</h2>
      <p class="menu-note">${restaurant.map ? 'Hỏi quán về thực đơn và giá hôm nay.' : 'Món, ảnh và giá dùng để minh họa.'}</p>
      <ul class="menu-list" role="list">
        ${restaurant.menu.map(({ dish, price }, index) => `
          <li>
            ${menuPhoto(restaurant, index)}
            <div class="menu-item-info">
              <strong>${escape(dish)}</strong>
              <span class="price">${price == null ? 'Hỏi giá tại quán' : money(price)}</span>
              ${index === 0 ? '<span class="menu-suggestion">Món gợi ý</span>' : ''}
              ${timing?.actualMargin >= 0 && allowChoice ? actionButton('choose', 'Chọn món này', 'text', restaurant.id, index) : ''}
            </div>
          </li>`).join('')}
      </ul>
    </section>
    <section class="detail-reviews" aria-labelledby="detail-reviews-title">
      <div class="section-heading">
        <h2 id="detail-reviews-title">Đánh giá của quán</h2>
        <div class="detail-actions">
          <a href="#review/${restaurant.id}" class="button button-plain">Xem tất cả</a>
          <button type="button" class="button button-primary" data-open="review" data-restaurant="${restaurant.id}">${icon('plus')} Viết đánh giá</button>
        </div>
      </div>
      <div class="review-grid" id="detail-review-list" data-restaurant="${restaurant.id}"></div>
    </section>`;
  loadReviews(animate);
}

function renderRestaurantReviews() {
  if ($('#restaurant-view').hidden || detail.hidden) return;
  const list = $('#detail-review-list');
  if (!list) return;
  if (reviewFailed) {
    list.innerHTML = '<div class="empty"><h3>Chưa tải được đánh giá</h3><button type="button" class="button button-plain" id="retry-detail-reviews">Thử lại</button></div>';
    return;
  }
  if (!reviews) {
    list.innerHTML = '<div class="empty" role="status">Đang tải đánh giá…</div>';
    return;
  }
  const forRestaurant = reviews.filter(item => item.restaurantId === list.dataset.restaurant);
  list.innerHTML = forRestaurant.length
    ? forRestaurant.slice(0, 2).map(item => reviewCard(item, reviewRelevance(activeProfile(), item), { showVenue: false })).join('')
    : '<div class="empty"><h3>Quán này chưa có đánh giá</h3><p>Bạn có thể chia sẻ bữa ăn của mình ở đây.</p></div>';
}

function renderReviewPreview() {
  if (!reviewPreview.open) return;
  const id = reviewPreview.dataset.restaurant;
  const list = $('#venue-reviews-list');
  $('#venue-reviews-summary').innerHTML = venueRatings.has(id) ? ratingContents(id) : '';
  if (reviewFailed) {
    list.innerHTML = '<div class="empty"><h3>Chưa tải được đánh giá</h3><button class="button button-plain" type="button" id="retry-venue-reviews">Thử lại</button></div>';
    return;
  }
  if (!reviews) {
    list.innerHTML = '<div class="empty" role="status">Đang tải đánh giá…</div>';
    return;
  }
  const profile = activeProfile();
  const venueReviews = reviews.filter(item => item.restaurantId === id);
  list.innerHTML = venueReviews.length
    ? venueReviews.map(item => reviewCard(item, reviewRelevance(profile, item), { showVenue: false, idPrefix: 'preview-review-' })).join('')
    : '<div class="empty"><span aria-hidden="true">' + icon('message') + '</span><h3>Quán này chưa có đánh giá</h3></div>';
}

function openReviewPreview(trigger) {
  const restaurant = currentRestaurant(trigger.dataset.reviewPreview);
  if (!restaurant || reviewPreview.open) return;
  reviewPreviewOpener = trigger;
  reviewPreview.dataset.restaurant = restaurant.id;
  $('#venue-reviews-title').textContent = restaurant.name;
  $('#venue-reviews-list').replaceChildren();
  reviewPreview.showModal();
  renderReviewPreview();
  $('#venue-reviews-list').scrollTop = 0;
}

function renderReviews() {
  const list = $('#reviews-list');
  const count = $('#review-count');
  const note = $('#review-profile-note');
  const hasProfile = Boolean(activeProfile().budget);
  syncReviewTabs(Number(matchesOnly));
  note.hidden = hasProfile;
  note.innerHTML = hasProfile ? '' : icon('sparkles') + '<p>Thêm khẩu vị và ngân sách để thấy điểm chung với người viết.</p><button type="button" class="text-button" data-open="profile">Thêm khẩu vị</button>';
  count.textContent = '';
  if (reviewFailed) {
    list.innerHTML = '<div class="empty"><h3>Chưa tải được đánh giá</h3><button type="button" class="button button-plain" id="retry-reviews">Thử lại</button></div>';
    return;
  }
  if (!reviews) {
    list.innerHTML = '<div class="empty" role="status">Đang tải đánh giá…</div>';
    return;
  }
  const availableIds = new Set(restaurantsForMode('live').map(restaurant => restaurant.id));
  const filtered = reviews.filter(item => reviewPlace.value ? item.restaurantId === reviewPlace.value : availableIds.has(item.restaurantId))
    .map(item => ({ item, match: reviewRelevance(activeProfile(), item) }))
    .filter(row => !matchesOnly || row.match.common.length);
  if (matchesOnly) filtered.sort((a, b) => b.match.common.length - a.match.common.length || Number(b.match.inBudget) - Number(a.match.inBudget));
  count.textContent = filtered.length + ' đánh giá' + (matchesOnly ? ' có điểm chung' : '');
  if (!filtered.length) {
    const emptyTitle = matchesOnly ? 'Chưa có đánh giá phù hợp' : reviewPlace.value ? 'Quán này chưa có đánh giá' : 'Các quán này chưa có đánh giá';
    const help = matchesOnly ? '<button type="button" class="button button-plain" id="reset-reviews">Xem tất cả đánh giá</button>'
      : '<button type="button" class="button button-primary" data-open="review">Viết đánh giá đầu tiên</button>';
    list.innerHTML = '<div class="empty"><span>' + icon('message') + '</span><h3>' + emptyTitle + '</h3>' + help + '</div>';
    return;
  }
  list.innerHTML = filtered.map(({ item, match }) => reviewCard(item, match)).join('');
}

function detailPlan(id) {
  const timing = lunch.detailPlan(id);
  const trip = lunch.journey();
  const restaurant = currentRestaurant(id);
  const isSelected = trip?.restaurantId === id && trip.status !== 'COMPLETED';
  const matches = (reviews ?? []).filter(item => item.restaurantId === id && reviewRelevance(activeProfile(), item).common.length).length;
  return `${timing ? timingStatus(timing) : '<p class="journey-lead">Lập kế hoạch để xem quán có kịp giờ về lớp.</p>'}
    ${matches ? `<p class="journey-lead">${matches} đánh giá từ người có điểm chung về khẩu vị hoặc yêu cầu ăn uống.</p>` : ''}
    <div class="inline-actions">
      ${isSelected ? '<a class="button button-primary" href="#hanh-trinh">Quán đã chọn · Về hành trình</a>' : timing?.actualMargin >= 0 && canChoose(trip?.status)
        ? actionButton('choose', 'Chọn quán', 'primary', id, timing.item.index)
        : !timing ? '<a class="button button-primary" href="#ke-hoach">Lập kế hoạch</a>' : ''}
      ${restaurant.map ? actionButton('route-out', lunch.venueContext() ? 'Xem đường đi' : 'Vị trí trên bản đồ', 'plain', restaurant.id) : ''}
    </div>`;
}

function updateDetailPlan() {
  const panel = $('#detail-plan');
  const id = $('#detail-review-list')?.dataset.restaurant;
  if (panel && id && !detail.hidden) panel.innerHTML = detailPlan(id);
}

async function loadReviews(animate = false) {
  const requestId = ++reviewRequest;
  reviewFailed = false;
  renderReviews();
  renderRestaurantReviews();
  renderReviewPreview();
  const demo = lunch.mode() === 'demo';
  try {
    const load = request('/api/reviews');
    const published = demo ? await load.catch(() => seedReviews) : await load;
    if (requestId !== reviewRequest) return;
    reviews = published;
    if (demo) {
      const featuredId = haiYenExampleReview.id;
      const featured = published.filter(item => item.id === featuredId);
      reviews = [...featured, ...demoPosts, ...published.filter(item => item.id !== featuredId)];
    }
    venueRatings = summarizeRatings(demo ? [...demoPosts.map(item => ({ ...item, simulated: false })), ...published] : published);
  } catch {
    if (requestId !== reviewRequest) return;
    reviewFailed = true;
  }
  renderReviews();
  renderRestaurantReviews();
  renderReviewPreview();
  updateDetailPlan();
  for (const rating of $$('[data-rating-for]')) rating.innerHTML = ratingContents(rating.dataset.ratingFor);
  if (lastRead && !$('#review-view').hidden) {
    const posted = document.getElementById('review-' + lastRead);
    if (posted) {
      lastRead = null;
      posted.focus();
      posted.scrollIntoView({ block: 'center' });
      return;
    }
  }
  if (animate === true) {
    if (!$('#review-view').hidden) revealCards($('#reviews-list'));
    else if (!$('#restaurant-view').hidden && !detail.hidden) revealCards($('#detail-review-list'));
  }
}

restaurantSearch.addEventListener('input', renderCatalog);
$('#restaurant-list').addEventListener('click', event => {
  if (!event.target.closest('#clear-restaurant-search')) return;
  restaurantSearch.value = '';
  renderCatalog();
  restaurantSearch.focus();
});
detail.addEventListener('click', event => {
  if (event.target.closest('#retry-detail-reviews')) loadReviews();
});
reviewPlace.addEventListener('change', () => {
  history.replaceState(history.state, '', '#review' + (reviewPlace.value ? '/' + reviewPlace.value : ''));
  renderReviews();
});
$('#reviews-list').addEventListener('click', event => {
  if (event.target.closest('#retry-reviews')) loadReviews();
  if (event.target.closest('#reset-reviews')) { matchesOnly = false; renderReviews(); $('#filter-all').focus(); }
});

function route(moveFocus = false) {
  if (location.hash === '#main') return;
  const [requested, id, section] = location.hash.slice(1).split('/');
  const page = ['quan', 'review'].includes(requested) ? requested : 'ke-hoach';
  const navPage = page === 'ke-hoach' && lunch.journey() && !lunch.guideActive() ? 'hanh-trinh' : page;
  $('#planner-view').hidden = page !== 'ke-hoach';
  $('#restaurant-view').hidden = page !== 'quan';
  $('#review-view').hidden = page !== 'review';
  if (page !== 'ke-hoach' && reviewPreview.open) reviewPreview.close();
  lunch.updateGuideVisibility();
  for (const link of $$('[data-page]')) {
    if (link.dataset.page === navPage) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  let heading = navPage === 'hanh-trinh' ? $('#journey-title') : $('#planner-title');
  const focusPostedReview = Boolean(lastRead);
  if (page === 'quan') {
    $('#restaurant-catalog').hidden = Boolean(id);
    detail.hidden = !id;
    if (id) renderRestaurant(id, moveFocus);
    else {
      renderCatalog();
      loadReviews();
      if (moveFocus) revealCards($('#restaurant-list'));
    }
    heading = id ? $('#detail-title') : $('#catalog-title');
    if (id && section === 'thuc-don') {
      const menuHeading = $('#detail-menu-title');
      if (menuHeading) {
        if (moveFocus) menuHeading.focus({ preventScroll: true });
        menuHeading.scrollIntoView();
        return;
      }
    }
  }
  if (page === 'review') {
    const selected = currentRestaurant(id)?.id ?? '';
    fillRestaurantSelect(reviewPlace, selected, 'Tất cả các quán');
    matchesOnly = section === 'phu-hop';
    loadReviews(moveFocus);
    heading = $('#reviews-title');
  }
  if (page === 'ke-hoach') {
    lunch.render();
    if (lunch.guideActive()) heading = $('#walking-title');
    else if (navPage === 'hanh-trinh') heading = $('#journey-title');
    loadReviews();
  }
  if (moveFocus && heading && !focusPostedReview) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    revealPage(heading.closest('.top-grid, .review-intro, .detail-header, .empty') ?? heading);
  }
}

function profileVenue() {
  const [page, id] = location.hash.slice(1).split('/');
  return (['quan', 'review'].includes(page) ? currentRestaurant(id)?.id : '') ?? '';
}

function syncBudgetChoices() {
  const value = profileForm.elements.budget.value;
  const expanded = !customBudgetField.hidden;
  const preset = budgetPresets.find(button => button.dataset.budget === value);
  for (const button of budgetPresets) button.setAttribute('aria-pressed', String(!expanded && button === preset));
  customBudgetButton.setAttribute('aria-expanded', String(expanded));
  customBudgetButton.setAttribute('aria-pressed', String(expanded || Boolean(value && !preset)));
  customBudgetButton.textContent = !expanded && value && !preset ? 'Mức khác · ' + money(Number(value)) : 'Mức khác';
}

function openProfile() {
  setErrors(profileForm, {});
  const active = activeProfile();
  profileForm.elements.budget.value = active.budget ?? '';
  customBudgetField.hidden = true;
  $('#profile-demo-note').hidden = lunch.mode() !== 'demo';
  $('#profile-reviews').hidden = true;
  $('#profile-cancel').textContent = 'Hủy';
  $('#profile-status').textContent = '';
  for (const field of $$('input[type="checkbox"]', profileForm)) field.checked = active[field.name].includes(field.value);
  syncBudgetChoices();
  $('#profile-dialog').showModal();
}

function openReview(restaurantId = reviewPlace.value, defaults = {}) {
  reviewForm.reset();
  resetRating();
  setErrors(reviewForm, {});
  $('#review-extra').open = false;
  fillRestaurantSelect(reviewForm.elements.restaurantId, restaurantId, 'Chọn quán');
  reviewForm.elements.date.max = today();
  reviewForm.elements.date.value = defaults.date ?? today();
  for (const field of ['dish', 'price', 'visitTime', 'waitMinutes']) reviewForm.elements[field].value = defaults[field] ?? '';
  $('#write-description').textContent = lunch.mode() === 'demo' ? 'Bài thử được lưu riêng trong tình huống mẫu.' : 'Chia sẻ món đã ăn và điều bạn muốn người sau biết.';
  $('#review-dialog').showModal();
  $('.write-body').scrollTop = 0;
  $('#write-title').focus({ preventScroll: true });
}

function fillRestaurantSelect(select, selected, placeholder) {
  const catalog = restaurantsForMode('live');
  const legacy = currentRestaurant(selected);
  const list = legacy && !catalog.some(restaurant => restaurant.id === legacy.id)
    ? [...catalog, { ...legacy, name: legacy.name + (legacy.map ? '' : ' (quán mẫu)') }] : catalog;
  setOptions(select, list, placeholder);
  select.value = selected || '';
}

document.addEventListener('click', event => {
  const reviewTrigger = event.target.closest('[data-review-preview]');
  if (reviewTrigger) openReviewPreview(reviewTrigger);
  const open = event.target.closest('[data-open]');
  if (open?.dataset.open === 'profile') openProfile();
  if (open?.dataset.open === 'review') openReview(open.dataset.restaurant);
  const close = event.target.closest('.close-dialog');
  if (close && !$('form[aria-busy="true"]', close.closest('dialog'))) close.closest('dialog').close();
});

reviewPreview.addEventListener('click', event => {
  if (event.target.closest('#retry-venue-reviews')) {
    $('#venue-reviews-title').focus({ preventScroll: true });
    loadReviews();
  }
});

reviewPreview.addEventListener('close', () => {
  const opener = reviewPreviewOpener;
  reviewPreviewOpener = undefined;
  if (!opener || $('#planner-view').hidden) return;
  const ratingTrigger = opener.classList.contains('venue-rating-link');
  const trigger = opener.isConnected ? opener : $$('[data-review-preview]', $('#planner-view')).find(button =>
    button.dataset.reviewPreview === opener.dataset.reviewPreview &&
    button.classList.contains('venue-rating-link') === ratingTrigger &&
    button.getClientRects().length);
  (trigger ?? $('#journey-title') ?? $('#results-title'))?.focus({ preventScroll: true });
});

document.addEventListener('focusout', event => {
  if (!event.target.matches('[data-clock-input]')) return;
  const minute = parseEnteredClock(event.target.value);
  if (Number.isInteger(minute)) event.target.value = clock(minute);
});

async function submit(form, validate, data, save, onSuccess, close = true) {
  if (form.getAttribute('aria-busy') === 'true') return;
  const { value, errors } = validate(data);
  if (form === reviewForm && ['note', 'alias', 'visitTime', 'waitMinutes'].some(name => errors?.[name])) $('#review-extra').open = true;
  setErrors(form, errors ?? {});
  if (errors) return;
  const button = $('button[type="submit"]', form);
  button.disabled = true;
  form.setAttribute('aria-busy', 'true');
  try {
    const saved = await save(value);
    if (close) form.closest('dialog').close();
    onSuccess(saved);
  } catch (failure) {
    setErrors(form, failure.errors ?? { general: failure.message && !(failure instanceof Error) ? failure.message : 'Chưa lưu được. Kiểm tra kết nối rồi thử lại.' });
  } finally {
    button.disabled = false;
    form.removeAttribute('aria-busy');
  }
}

for (const node of [$('#profile-dialog'), $('#review-dialog')]) node.addEventListener('cancel', event => {
  if ($('form[aria-busy="true"]', node)) event.preventDefault();
});
profileForm.addEventListener('click', event => {
  const budget = event.target.closest('[data-budget]');
  if (!budget) return;
  const input = profileForm.elements.budget;
  const wasHidden = customBudgetField.hidden;
  customBudgetField.hidden = budget !== customBudgetButton;
  if (customBudgetField.hidden) input.value = budget.dataset.budget;
  else if (wasHidden && budgetPresets.some(button => button.dataset.budget === input.value)) input.value = '';
  setErrors(profileForm, {});
  input.dispatchEvent(new Event('input', { bubbles: true }));
  if (!customBudgetField.hidden) input.focus();
});
profileForm.addEventListener('input', () => {
  syncBudgetChoices();
  $('#profile-reviews').hidden = true;
  $('#profile-status').textContent = '';
});
$('#profile-reviews').addEventListener('click', () => {
  const id = profileVenue() || lunch.journey()?.restaurantId || '';
  const destination = '#review/' + id + '/phu-hop';
  $('#profile-dialog').close();
  if (location.hash !== destination) location.hash = destination;
  else { matchesOnly = true; renderReviews(); }
});
profileForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(profileForm);
  const data = { tastes: fields.getAll('tastes'), budget: numeric(fields.get('budget')), needs: fields.getAll('needs') };
  if (customBudgetField.hidden && !Number.isFinite(data.budget)) customBudgetButton.focus();
  const demo = lunch.mode() === 'demo';
  submit(profileForm, validateProfile, data, value => {
    if (!demo) return request('/api/profile', 'PUT', value);
    keepDemo('profile', value);
    return value;
  }, saved => {
    if (demo) demoProfile = saved;
    else { profile = saved; profileVersion++; }
    renderReviews();
    renderRestaurantReviews();
    updateDetailPlan();
    lunch.render();
    $('#profile-status').textContent = 'Đã lưu khẩu vị của bạn.';
    $('#profile-reviews').hidden = false;
    $('#profile-cancel').textContent = 'Đóng';
    $('#profile-reviews').focus();
  }, false);
});

reviewForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(reviewForm));
  data.price = numeric(data.price);
  data.rating = numeric(data.rating ?? null);
  const visitTime = parseEnteredClock(data.visitTime);
  if (Number.isInteger(visitTime)) data.visitTime = clock(visitTime);
  if (data.waitMinutes !== '') data.waitMinutes = numeric(data.waitMinutes);
  else delete data.waitMinutes;
  const demo = lunch.mode() === 'demo';
  submit(reviewForm, validateReview, data, value => {
    if (!demo) return request('/api/reviews', 'POST', value);
    const id = globalThis.crypto?.randomUUID?.() ?? String(Date.now());
    const review = { ...value, id: 'demo-' + id, simulated: true, authorProfile: demoProfile };
    const items = [review, ...demoPosts];
    keepDemo('reviews', items);
    demoPosts = items;
    return review;
  }, saved => {
    matchesOnly = false;
    lastRead = saved.id;
    const destination = '#review/' + saved.restaurantId;
    if (location.hash === destination) loadReviews();
    else location.hash = destination;
    showToast(demo ? 'Đã lưu đánh giá thử trong phiên này.' : 'Đã đăng đánh giá của bạn.');
  });
});

window.addEventListener('hashchange', () => route(true));
lunch.render();
route();
const initialProfileVersion = profileVersion;
request('/api/profile').then(saved => {
  if (profileVersion !== initialProfileVersion) return;
  profile = saved;
  if (lunch.mode() === 'demo') return;
  lunch.render();
  renderReviews();
  renderRestaurantReviews();
  updateDetailPlan();
}).catch(() => { if (lunch.mode() === 'live') showToast('Chưa tải được khẩu vị đã lưu.'); });

const modeSelector = document.querySelector('#mode-menu');
document.addEventListener('click', event => {
  if (!modeSelector.contains(event.target) || event.target.closest('button')) modeSelector.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') modeSelector.open = false;
});
