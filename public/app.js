const statuses = new Map([
  ['new', 'Новый'],
  ['waiting', 'Жду ответа'],
  ['interested', 'Интересуется'],
  ['agreed', 'Согласился'],
  ['declined', 'Отказался'],
]);
const storageKey = 'kontakt-crm.contacts';
const editor = document.querySelector('#editor');
const form = document.querySelector('#contact-form');
const fields = form.elements;
const search = document.querySelector('#search');
const filter = document.querySelector('#filter');
const rows = document.querySelector('#rows');
const notice = document.querySelector('#notice');
const formError = document.querySelector('#form-error');
const allButton = document.querySelector('#all');
const dueButton = document.querySelector('#due');
const deleteButton = document.querySelector('#delete');
let currentId = null;
let dueOnly = false;
let contacts = [];

function readContacts() {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (!Array.isArray(saved)) throw new Error('Invalid contact list');
  return saved;
}

try {
  contacts = readContacts();
} catch {
  notice.textContent = 'Не удалось прочитать сохранённые контакты.';
}

for (const [value, label] of statuses) {
  filter.add(new Option(label, value));
  fields.status.add(new Option(label, value));
}

const rowTemplate = document.querySelector('#contact-row');
const statusCards = document.querySelectorAll('.stat[data-status]');

function isDue(contact, today) {
  return contact.followUp && contact.followUp <= today && contact.status !== 'declined';
}

function renderContact(contact, today) {
  const row = rowTemplate.content.firstElementChild.cloneNode(true);
  const profile = row.querySelector('.profile');
  profile.href = 'https://www.instagram.com/' + encodeURIComponent(contact.username) + '/';
  row.querySelector('.avatar').textContent = contact.username.slice(0, 2).toUpperCase();
  row.querySelector('.handle').textContent = '@' + contact.username;

  const status = row.querySelector('.pill');
  status.classList.add(contact.status);
  status.textContent = statuses.get(contact.status);
  const reply = row.querySelector('.reply');
  reply.textContent = contact.reply || '—';
  reply.title = contact.reply;

  const time = row.querySelector('time');
  time.hidden = !contact.followUp;
  if (contact.followUp) {
    time.dateTime = contact.followUp;
    const date = new Date(contact.followUp + 'T12:00:00');
    const label = date.toLocaleDateString('ru-RU', {
      day: 'numeric', month: 'short',
      year: contact.followUp.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    });
    const due = isDue(contact, today);
    time.classList.toggle('due', due);
    const prefix = due && contact.followUp < today ? 'Просрочено · ' : '';
    time.textContent = contact.followUp === today ? 'Сегодня' : prefix + label;
  }
  row.querySelector('.next-step').textContent = contact.nextStep || (contact.followUp ? '' : '—');
  const edit = row.querySelector('.edit');
  edit.setAttribute('aria-label', 'Изменить @' + contact.username);
  edit.addEventListener('click', () => openEditor(contact));
  return row;
}

function render() {
  const today = new Date().toLocaleDateString('sv-SE');
  const term = search.value.trim().toLowerCase().replace(/^@/, '');
  const dueContacts = contacts.filter(contact => isDue(contact, today));
  const source = dueOnly
    ? dueContacts.sort((a, b) => a.followUp.localeCompare(b.followUp))
    : contacts;
  const visible = source.filter(contact => {
    const matchesText = [contact.username, contact.reply, contact.nextStep]
      .some(value => value.toLowerCase().includes(term));
    return matchesText && (!filter.value || contact.status === filter.value);
  });

  for (const card of statusCards) {
    const status = card.dataset.status;
    card.querySelector('strong').textContent = status
      ? contacts.filter(contact => contact.status === status).length
      : contacts.length;
    card.setAttribute('aria-pressed', String(!dueOnly && status === filter.value));
  }
  const dueCount = document.querySelector('#due-count');
  dueCount.textContent = dueContacts.length;
  dueCount.hidden = !dueContacts.length;
  rows.replaceChildren(...visible.map(contact => renderContact(contact, today)));

  const filtered = Boolean(term || filter.value);
  const firstContact = !contacts.length && !dueOnly && !filtered;
  document.querySelector('#empty').hidden = visible.length > 0;
  document.querySelector('#empty-add').hidden = !firstContact;
  document.querySelector('#reset').hidden = !filtered;
  const title = document.querySelector('#empty-title');
  const hint = document.querySelector('#empty-text');
  if (firstContact) {
    title.textContent = 'Добавьте первый контакт';
    hint.textContent = 'Начните с аккаунта Instagram. Ответ клиента и дату следующего сообщения можно указать позже.';
  } else if (dueOnly && !filtered) {
    title.textContent = 'На сегодня всё';
    hint.textContent = 'Здесь появятся контакты, когда наступит дата следующего сообщения.';
  } else {
    title.textContent = 'Контакты не найдены';
    hint.textContent = 'Попробуйте другой запрос или сбросьте фильтры.';
  }
  document.querySelector('#result-count').textContent = filtered
    ? visible.length + ' из ' + source.length
    : String(visible.length);
}

function openEditor(contact) {
  currentId = contact?.id ?? null;
  form.reset();
  formError.textContent = '';
  deleteButton.hidden = !contact;
  document.querySelector('#editor-title').textContent = contact ? 'Изменить контакт' : 'Добавить контакт';
  if (contact) {
    for (const name of ['username', 'status', 'reply', 'nextStep', 'followUp']) {
      fields[name].value = contact[name];
    }
  }
  editor.showModal();
  fields.username.focus();
}

function saveContacts(updated) {
  localStorage.setItem(storageKey, JSON.stringify(updated));
  contacts = updated;
  editor.close();
  render();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  formError.textContent = '';
  try {
    const latest = readContacts();
    const username = fields.username.value.trim().replace(/^@/, '');
    if (latest.some(contact => contact.id !== currentId &&
        contact.username.toLowerCase() === username.toLowerCase())) {
      formError.textContent = 'Этот аккаунт уже есть в списке.';
      return;
    }
    if (currentId && !latest.some(contact => contact.id === currentId)) {
      formError.textContent = 'Этот контакт уже удалён в другой вкладке.';
      return;
    }
    const contact = {
      id: currentId ?? crypto.randomUUID(),
      username,
      status: fields.status.value,
      reply: fields.reply.value.trim(),
      nextStep: fields.nextStep.value.trim(),
      followUp: fields.followUp.value,
    };
    saveContacts(currentId
      ? latest.map(item => item.id === currentId ? contact : item)
      : [contact, ...latest]);
    notice.textContent = 'Контакт сохранён.';
  } catch {
    formError.textContent = 'Не удалось сохранить контакт в браузере.';
  }
});

deleteButton.addEventListener('click', () => {
  if (!window.confirm('Удалить контакт @' + fields.username.value.replace(/^@/, '') + '?')) return;
  try {
    saveContacts(readContacts().filter(contact => contact.id !== currentId));
    notice.textContent = 'Контакт удалён.';
  } catch {
    formError.textContent = 'Не удалось удалить контакт.';
  }
});

function selectView(showDue, status = '') {
  search.value = '';
  filter.value = status;
  dueOnly = showDue;
  allButton.setAttribute('aria-pressed', String(!showDue));
  dueButton.setAttribute('aria-pressed', String(showDue));
  document.querySelector('#page-title').textContent = showDue ? 'Пора написать' : 'База контактов';
  document.querySelector('#page-description').textContent = showDue
    ? 'Переписка, к которой пора вернуться сегодня.'
    : 'Клиенты, их ответы и следующие шаги в переписке.';
  render();
}

for (const card of statusCards) {
  card.addEventListener('click', () => selectView(false, card.dataset.status));
}
document.querySelector('#reset').addEventListener('click', () => selectView(dueOnly));
allButton.addEventListener('click', () => selectView(false));
dueButton.addEventListener('click', () => selectView(true));
document.querySelector('#add').addEventListener('click', () => openEditor());
document.querySelector('#empty-add').addEventListener('click', () => openEditor());
document.querySelector('#cancel').addEventListener('click', () => editor.close());
document.querySelector('#close').addEventListener('click', () => editor.close());
search.addEventListener('input', render);
filter.addEventListener('change', render);
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  try {
    contacts = readContacts();
    render();
  } catch {
    notice.textContent = 'Не удалось обновить список контактов.';
  }
});
render();
