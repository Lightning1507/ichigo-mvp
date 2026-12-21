const paths = {
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 5h3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6"/><path d="m10 14 .7-3.2 7.9-7.9 2.5 2.5-7.9 7.9z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  message: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.6-3.4A7.5 7.5 0 1 1 20 11.5Z"/><path d="M9 11.5h.01m3.5 0h.01m3.5 0h.01"/>',
  pin: '<path d="M20 10c0 5-8 10-8 10s-8-5-8-10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  play: '<path d="m9 5 11 7-11 7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 8a7 7 0 0 1 12-2l2 6M4 12l2 6a7 7 0 0 0 12-2"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  send: '<path d="m21 3-7.6 18-3.2-7.2L3 10.6 21 3zM10.2 13.8 21 3"/>',
  sliders: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--icon-bg, white)"/><circle cx="15" cy="17" r="2" fill="var(--icon-bg, white)"/>',
  sparkles: '<path d="M12 2c0 6-3 9-8 10 5 1 8 4 8 10 1-6 4-9 9-10-5-1-8-4-9-10ZM4 4v4m-2-2h4"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>'
};

export function icon(name) {
  return '<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] ?? '') + '</svg>';
}

export const $ = (selector, parent = document) => parent.querySelector(selector);
export const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => replacements[char]);

export function setOptions(select, items, placeholder) {
  select.replaceChildren();
  if (placeholder !== undefined) select.append(new Option(placeholder, ''));
  for (const { id, name } of items) select.append(new Option(name, id));
}

export function makeChips(container, options, name, kind = 'checkbox') {
  container.innerHTML = options.map(option =>
    '<label class="chip"><input type="' + kind + '" name="' + name + '" value="' + escape(option.value) + '"><span>' +
    escape(option.label) + '</span></label>'
  ).join('');
}

export function setErrors(form, errors) {
  let first;
  for (const node of $$('[data-error]', form)) {
    const name = node.dataset.error;
    const text = errors[name] ?? '';
    node.textContent = text;
    node.hidden = !text;
    const fields = $$(`[name="${name}"]:not([type="hidden"]), [data-field-for="${name}"]`, form);
    if (fields.length) {
      node.id ||= form.id + '-' + name + '-error';
      for (const field of fields) {
        if (text) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', node.id);
          first ??= field;
        } else {
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-describedby');
        }
      }
    }
  }
  first?.focus();
}

export async function request(path, method = 'GET', body) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const data = await response.json();
  if (response.ok) return data;
  throw data;
}
