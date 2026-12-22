import { clock, initialWait } from './model.js';
export function waiting(j, p, now, demo) {
  const spent = now - j.arrivedAt,
    left = p.maxWait;
  const known = j.quotedAt != null,
    due = j.waitingUntil[j.restaurantId];
  const estimate = initialWait(p.restaurant);
  const skips = [...new Set([1, 3, estimate])].filter(minutes => minutes > 0);
  const unknown = due == null;
  const expired = !unknown && now >= due;
  const risk = left <= 2;
  const warn = risk || expired || (known && due > now + left);
  let msg = 'Đang chờ món';
  let desc = unknown ? 'Chưa rõ thời gian chờ. Hỏi quán để cập nhật.'
    : (known ? 'Quán hẹn khoảng ' : 'Dự kiến nhận món lúc ') + clock(due);
  if (expired) {
    msg = known ? 'Đã tới giờ quán hẹn' : 'Đã hết thời gian chờ dự kiến';
    desc = 'Chưa có món? Hỏi lại quán và cập nhật thời gian chờ.';
  } else if (known && due > now + left) {
    desc += '. Chờ đến lúc đó sẽ thiếu thời gian dự phòng.';
  }
  if (left + j.buffer <= 0) {
    msg = left + j.buffer === 0 ? 'Cần nhận món ngay để kịp giờ' : 'Ăn đủ thời gian sẽ trễ giờ';
    desc = 'Hãy tính lại thời gian ăn hoặc về thẳng lớp.';
  } else if (left <= 0) {
    msg = 'Nên tính lại phương án';
    desc = 'Còn ' + (left + j.buffer) + ' phút để nhận món nếu dùng hết dự phòng.';
  } else if (risk) {
    msg = 'Chỉ còn ' + left + ' phút để nhận món và giữ dự phòng';
  }
  const status =
    left < 0
      ? 'Nếu nhận ngay, dự kiến về lúc ' + clock(now + p.meal + p.inbound)
      : 'Nhận chậm nhất lúc ' + clock(now + left) + ' để giữ ' + j.buffer + ' phút dự phòng';
  return `<div class="lunch7">
 <section class="decision7">
 <div class="mini7">Đã chờ <strong>${spent} phút</strong></div>
 <div role="status" class="decision-text ${warn ? 'urgent7' : ''}"><h2>${msg}</h2><p>${desc}</p></div>
 <div class="limit7">${status}</div>
 <div class="buttons7"><button class="button button-primary" data-lunch="dine">Đã nhận món</button>
 <button class="button button-plain" data-lunch="delay">${known || unknown || expired ? 'Cập nhật thời gian chờ' : 'Quán đông, tính lại'}</button></div>
 <button class="text-button" data-lunch="return">Về thẳng lớp</button>
 </section>
 ${game(j, risk, warn ? msg : '')}</div>
 ${demo ? `<div class="speed7"><b>▶▶ Tua mô phỏng</b>${skips.map((n) => '<button data-lunch="skip-wait" data-add="' + n + '">+' + n + ' phút</button>').join('')}${known && !expired ? '<button data-lunch="skip-wait" data-add="' + (due - now) + '">Tới giờ hẹn</button>' : ''}</div>` : ''}`;
}
let current;
export function syncGame() {
  const host = document.querySelector('.play7');
  if (!host) {
    current?.destroy();
    current = null;
    return;
  }
  if (current?.id !== host.dataset.run) {
    current?.destroy();
    current = runner(host);
  }
  if (host.firstElementChild !== current.node) host.replaceChildren(current.node);
  current.check(host);
}
function runner(host) {
  const node = host.firstElementChild,
    c = node.querySelector('canvas'),
    g = c.getContext('2d');
  const run = node.querySelector('.run7'),
    jump = node.querySelector('.jump7'),
    status = node.querySelector('.status7'),
    points = node.querySelector('.points7');
  g.scale(2, 2);
  let active = false,
    dead = false,
    dist = 0,
    t = 0,
    y = 0,
    vy = 0,
    score = 0,
    obstacles = [380, 660],
    frame,
    last = 0,
    notice = '',
    blocked = false;
  function rect(x, y, w, h, color, r = 0) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  function dot(x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  function draw() {
    rect(0, 0, 480, 160, '#e3f2ee');
    dot(403, 30, 16, '#fbd296');
    for (let k = 0; k < 4; k++) {
      const x = k * 180 - ((dist * 0.08) % 180) - 40;
      rect(x, 26, 48, 9, '#fffefa', 5);
      dot(x + 22, 26, 10, '#fffefa');
      rect(x + 18, 62, 123, 62, '#d2dfd3');
      rect(x + 15, 59, 129, 6, '#a5c4b1');
      for (let a = 0; a < 6; a++) for (let b = 0; b < 3; b++) rect(x + 25 + a * 19, 70 + b * 16, 12, 10, '#abc8be', 1);
      rect(x + 154, 88, 5, 38, '#927960');
      dot(x + 156, 82, 21, '#86b596');
      dot(x + 146, 86, 13, '#a0c698');
    }
    rect(0, 119, 480, 9, '#a5c989');
    rect(0, 128, 480, 32, '#f5daba');
    rect(0, 128, 480, 2, '#846e58');
    for (let a = 0; a < 22; a++) rect(a * 26 - (dist % 26), 143 + (a % 3) * 3, 9, 2, '#d7b18c');
    for (const x of obstacles) {
      dot(x + 10, 105, 8, '#2c7350');
      dot(x + 4, 109, 6, '#5c9863');
      dot(x + 16, 109, 6, '#5c9863');
      rect(x + 2, 114, 16, 14, '#b86740', 3);
      rect(x, 112, 20, 5, '#dc8659', 2);
    }
    rect(47, 126, 40, 4, '#77573c42', 3);
    g.save();
    g.translate(66, 109 - y);
    g.rotate(y ? 0.15 : 0);
    for (const i of [-1, 1]) rect(i * 8 - 4 + (y ? 0 : Math.sin(t * 21) * i * 4), 11, 10, 7, '#46352f', 3);
    g.fillStyle = '#c33755';
    g.beginPath();
    g.moveTo(-17, -6);
    g.bezierCurveTo(-17, -21, 16, -21, 17, -6);
    g.bezierCurveTo(18, 8, 5, 16, 0, 16);
    g.bezierCurveTo(-5, 16, -18, 8, -17, -6);
    g.fill();
    for (const i of [-1, 1]) {
      dot(i * 9, -15, 5, '#318052');
      dot(i * 7 + 3, -3, 2.2, '#301e25');
      dot(i * 10 + 2, 2, 2, '#ff91a0');
      dot(i * 5, 9, 1, '#ffe4bc');
    }
    rect(-2, -24, 5, 11, '#236947', 2);
    dot(1, -15, 6, '#398655');
    g.strokeStyle = '#411d21';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(3, 1, 3, 0, Math.PI);
    g.stroke();
    g.restore();
  }
  function pause(text) {
    active = false;
    cancelAnimationFrame(frame);
    run.textContent = dead ? 'Chơi lại' : dist ? 'Tiếp tục' : 'Chơi ngay';
    status.textContent = text;
  }
  function loop(ms) {
    if (!active) return;
    if (!node.isConnected || document.hidden || node.closest('[hidden]') || document.querySelector('dialog[open]'))
      return pause('Đã tạm dừng.');
    const dt = Math.min(0.035, (ms - last) / 1000);
    last = ms;
    t += dt;
    const move = dt * Math.min(300, 180 + score * 6);
    dist += move;
    vy -= 1000 * dt;
    y = Math.max(0, y + vy * dt);
    if (!y) vy = 0;
    obstacles = obstacles.map((x) => x - move);
    for (const x of obstacles) {
      if (x < 78 && x + 20 > 54 && y < 28) {
        dead = true;
        draw();
        return pause('Vướng chậu cây! Bạn được ' + score + ' điểm.');
      }
      if (x + 20 <= 54 && x + 20 + move > 54) points.textContent = ++score + ' điểm';
    }
    if (obstacles[0] < -25) {
      obstacles.shift();
      obstacles.push(obstacles[0] + 235 + Math.random() * 115);
    }
    draw();
    frame = requestAnimationFrame(loop);
  }
  function start() {
    if (blocked) return;
    if (active) return pause('Đã tạm dừng.');
    if (dead) {
      score = dist = t = y = vy = 0;
      dead = false;
      obstacles = [380, 660];
      points.textContent = '0 điểm';
    }
    active = true;
    last = performance.now();
    run.textContent = 'Tạm dừng';
    status.textContent = 'Chạm hoặc nhấn Space để nhảy.';
    frame = requestAnimationFrame(loop);
  }
  function hop() {
    if (!active) start();
    if (active && y === 0) vy = 400;
  }
  function key(e) {
    if (
      e.code === 'Space' &&
      active &&
      (node.contains(e.target) || e.target === document.body) &&
      !document.querySelector('dialog[open]') &&
      !e.repeat
    ) {
      e.preventDefault();
      hop();
    }
  }
  run.onclick = start;
  jump.onclick = hop;
  c.onclick = hop;
  document.addEventListener('keydown', key);
  draw();
  return {
    node,
    id: host.dataset.run,
    check(h) {
      blocked = h.dataset.stop === 'true';
      run.disabled = jump.disabled = blocked;
      if (h.dataset.warn && (notice !== h.dataset.warn || blocked))
        pause(blocked ? 'Tạm dừng để bạn kiểm tra giờ về.' : 'Kiểm tra lại thời gian chờ nhé.');
      if (!h.dataset.warn && notice && !active) pause('Chạm hoặc nhấn Space để nhảy.');
      notice = h.dataset.warn;
    },
    destroy() {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', key);
    }
  };
}
export function game(j, risk, msg) {
  return `<section class="play7" data-stop="${risk}" data-warn="${msg ? msg : ''}" data-run="${j.status}-${j.startedAt}-${j.arrivedAt}-${j.restaurantId}">
 <div class="game7"><div class="game-title"><strong>Dâu chạy bộ</strong><span class="points7">0 điểm</span></div>
 <canvas width="960" height="320" role="img" aria-label="Dâu chạy qua sân trường và nhảy qua chướng ngại vật"></canvas>
 <div class="game-controls"><button class="button button-plain run7">Chơi ngay</button><button class="button button-plain jump7">Nhảy</button></div>
 <small class="status7" role="status">Chạm hoặc nhấn Space để nhảy qua chậu cây.</small></div>
 </section>`;
}
