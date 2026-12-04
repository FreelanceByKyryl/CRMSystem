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

function render() {
  const today = new Date().toLocaleDateString('sv-SE');
  const term = search.value.trim().toLowerCase().replace(/^@/, '');
  const visible = contacts.filter(contact => {
    const matchesText = [contact.username, contact.reply, contact.nextStep]
      .some(value => value.toLowerCase().includes(term));
    const matchesStatus = !filter.value || contact.status === filter.value;
    const due = contact.followUp && contact.followUp <= today && contact.status !== 'declined';
    return matchesText && matchesStatus && (!dueOnly || due);
  });
  document.querySelector('#count-total').textContent = contacts.length;
  document.querySelector('#count-interest').textContent =
    contacts.filter(contact => contact.status === 'interested').length;
  document.querySelector('#count-agreed').textContent =
    contacts.filter(contact => contact.status === 'agreed').length;

  rows.replaceChildren();
  for (const contact of visible) {
    const row = rows.insertRow();
    const profile = document.createElement('a');
    profile.href = 'https://www.instagram.com/' + encodeURIComponent(contact.username) + '/';
    profile.target = '_blank';
    profile.rel = 'noopener noreferrer';
    profile.textContent = '@' + contact.username;
    row.insertCell().append(profile);

    const status = document.createElement('span');
    status.classList.add('pill', contact.status);
    status.textContent = statuses.get(contact.status);
    row.insertCell().append(status);
    row.insertCell().textContent = contact.reply || '—';
    const date = contact.followUp.split('-').reverse().join('.');
    row.insertCell().textContent = [date, contact.nextStep].filter(Boolean).join('\n') || '—';

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'edit';
    edit.textContent = 'Изменить';
    edit.setAttribute('aria-label', 'Изменить @' + contact.username);
    edit.addEventListener('click', () => openEditor(contact));
    row.insertCell().append(edit);
  }

  const firstContact = !contacts.length && !dueOnly && !term && !filter.value;
  document.querySelector('#empty').hidden = visible.length > 0;
  document.querySelector('#empty-add').hidden = !firstContact;
  document.querySelector('#empty-title').textContent = firstContact ? 'Пока нет контактов' : 'Контакты не найдены';
  document.querySelector('#empty-text').textContent = firstContact
    ? 'Добавьте аккаунт Instagram, чтобы сохранить ответ и следующий шаг.'
    : 'В этом списке нет записей с выбранными условиями.';
  document.querySelector('#result-count').textContent =
    'Показано ' + visible.length + ' из ' + contacts.length;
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

function selectView(showDue) {
  dueOnly = showDue;
  allButton.classList.toggle('active', !showDue);
  allButton.setAttribute('aria-pressed', String(!showDue));
  dueButton.classList.toggle('active', showDue);
  dueButton.setAttribute('aria-pressed', String(showDue));
  document.querySelector('#page-title').textContent = showDue ? 'Пора написать' : 'Контакты';
  render();
}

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
