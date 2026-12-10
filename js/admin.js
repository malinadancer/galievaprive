/* Админка. Адрес API берётся из config.js */
const API_URL = CONFIG.ADMIN_API_URL;

let AUTH = { login: '', password: '' };
let PAINTINGS = [];
let MATRIX = {};
let SETTINGS = {};

/* LOGIN */
async function doLogin(){
  const login = document.getElementById('loginInput').value.trim();
  const password = document.getElementById('passwordInput').value.trim();
  const errorEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');

  if(!login || !password){ showLoginError('Заполните оба поля'); return; }
  btn.disabled = true;
  errorEl.hidden = true;

  try {
    const url = API_URL + '?action=checkAuth&login=' + encodeURIComponent(login) + '&password=' + encodeURIComponent(password);
    const res = await fetch(url);
    const data = await res.json();
    if(!data.ok){ showLoginError('Неверный логин или пароль'); btn.disabled = false; return; }

    AUTH = { login, password };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('adminPanel').classList.add('active');
    await loadAllData();
    renderPaintings();
    renderMatrix();
    renderQuiz();
  } catch(err){
    showLoginError('Не могу связаться с сервером.');
    btn.disabled = false;
  }
}

function showLoginError(text){
  const errorEl = document.getElementById('loginError');
  errorEl.textContent = text;
  errorEl.hidden = false;
}

function doLogout(){
  AUTH = { login: '', password: '' };
  PAINTINGS = []; MATRIX = {}; SETTINGS = {};
  document.getElementById('loginScreen').style.display = '';
  document.getElementById('adminPanel').classList.remove('active');
  document.getElementById('loginInput').value = '';
  document.getElementById('passwordInput').value = '';
  document.getElementById('loginBtn').disabled = false;
  document.getElementById('loginError').hidden = true;
  document.getElementById('paintingsList').innerHTML = '<div class="admin-loading">Загружаю картины</div>';
  document.getElementById('matrixContainer').innerHTML = '<div class="admin-loading">Загружаю</div>';
  document.getElementById('quizContainer').innerHTML = '<div class="admin-loading">Загружаю</div>';
}

async function loadAllData(){
  try {
    const res = await fetch(API_URL + '?action=all', { cache: 'no-store' });
    const data = await res.json();
    if(!data.ok) throw new Error('API error');
    PAINTINGS = data.paintings || [];
    MATRIX = data.matrix || {};
    SETTINGS = data.settings || {};
  } catch(err){
    toast('Не удалось загрузить данные', true);
  }
}

function switchTab(name){
  document.querySelectorAll('.admin-nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
}

/* PAINTINGS LIST */
function renderPaintings(){
  const list = document.getElementById('paintingsList');
  if(!PAINTINGS.length){
    list.innerHTML = '<div class="admin-loading">Картин пока нет</div>';
    return;
  }
  list.innerHTML = PAINTINGS.map(p => {
    const isHidden = (p.status || 'active') === 'hidden';
    const imgSrc = p.image || '';
    return `
      <div class="painting-row ${isHidden ? 'hidden-status' : ''}" data-id="${esc(p.id)}">
        <div class="thumb">
          ${imgSrc ? `<img src="${esc(imgSrc)}" alt="" onerror="this.style.display='none'">` : ''}
        </div>
        <div class="info">
          <div class="title">${esc(p.title || 'Без названия')}</div>
          <div class="meta">
            <span class="id-tag">${esc(p.id)}</span>
            <span>${esc(p.author || '')}</span>
            ${p.price ? `<span>${esc(p.price)}</span>` : ''}
            <span class="${isHidden ? 'status-hidden' : 'status-active'}">${isHidden ? 'скрыта' : 'активна'}</span>
          </div>
        </div>
        <div class="actions">
          <button class="action-btn" onclick="openEditPaintingModal('${esc(p.id)}')">Редактировать</button>
          <button class="action-btn" onclick="togglePainting('${esc(p.id)}')">${isHidden ? 'Показать' : 'Скрыть'}</button>
          <button class="action-btn danger" onclick="tryDeletePainting('${esc(p.id)}')">Удалить</button>
        </div>
      </div>
    `;
  }).join('');
}

function esc(s){
  return String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

async function togglePainting(id){
  const p = PAINTINGS.find(x => x.id === id);
  if(!p) return;
  p.status = (p.status === 'hidden') ? 'active' : 'hidden';
  await sendToAPI({ action: 'savePainting', painting: p });
  renderPaintings();
  toast(p.status === 'hidden' ? 'Картина скрыта' : 'Картина показана');
}

async function tryDeletePainting(id){
  const p = PAINTINGS.find(x => x.id === id);
  if(!p) return;
  if(!confirm('Удалить картину «' + (p.title || id) + '»? Это нельзя отменить.')) return;

  const result = await sendToAPI({ action: 'deletePainting', id });

  if(result && result.ok === false){
    if(result.error === 'used_in_matrix'){
      toast('Нельзя удалить: картина используется в ' + (result.where || 'настройках') + '.', true);
    } else if(result.error === 'unauthorized'){
      toast('Сессия истекла. Войдите заново.', true);
      doLogout();
    } else {
      toast('Ошибка: ' + (result.error || 'неизвестная'), true);
    }
    return;
  }
  PAINTINGS = PAINTINGS.filter(x => x.id !== id);
  renderPaintings();
  toast('Картина удалена');
}

/* MATRIX */
function renderMatrix(){
  const container = document.getElementById('matrixContainer');
  if(!PAINTINGS.length){
    container.innerHTML = '<div class="admin-loading">Сначала добавьте картины</div>';
    return;
  }

  const spaces = [
    { key: 'home', label: 'Домой' },
    { key: 'office', label: 'В офис' },
    { key: 'salon', label: 'В салон' }
  ];

  const allOptions = PAINTINGS.map(p => {
    const isHidden = (p.status || 'active') === 'hidden';
    return { id: p.id, label: p.title + ' (' + p.id + ')' + (isHidden ? ' · скрыта' : '') };
  });

  function selectField(fieldKey, label, currentValue){
    const opts = allOptions.map(o => {
      const sel = (o.id === currentValue) ? 'selected' : '';
      return `<option value="${esc(o.id)}" ${sel}>${esc(o.label)}</option>`;
    }).join('');
    return `
      <div class="matrix-field">
        <label>${esc(label)}</label>
        <select data-field="${esc(fieldKey)}">${opts}</select>
      </div>
    `;
  }

  let html = '<div class="matrix-grid">';
  html += '<div class="matrix-cell head">Пространство</div>';
  html += '<div class="matrix-cell head">Светлое</div>';
  html += '<div class="matrix-cell head">Тёмное</div>';

  spaces.forEach(s => {
    const row = MATRIX[s.key] || {};
    html += `<div class="matrix-cell space-label">${esc(s.label)}</div>`;
    html += `
      <div class="matrix-cell">
        <div class="matrix-column">
          ${selectField(s.key + '_lightMain', 'Главная', row.lightMain || '')}
          ${selectField(s.key + '_lightSup1', 'Доп 1', row.lightSup1 || '')}
          ${selectField(s.key + '_lightSup2', 'Доп 2', row.lightSup2 || '')}
        </div>
      </div>
    `;
    html += `
      <div class="matrix-cell">
        <div class="matrix-column">
          ${selectField(s.key + '_darkMain', 'Главная', row.darkMain || '')}
          ${selectField(s.key + '_darkSup1', 'Доп 1', row.darkSup1 || '')}
          ${selectField(s.key + '_darkSup2', 'Доп 2', row.darkSup2 || '')}
        </div>
      </div>
    `;
  });

  html += '</div>';
  html += `
    <div class="save-bar">
      <button onclick="saveMatrix()" id="matrixSaveBtn">Сохранить матрицу</button>
    </div>
  `;

  container.innerHTML = html;
}

async function saveMatrix(){
  const btn = document.getElementById('matrixSaveBtn');
  btn.disabled = true;

  const selects = document.querySelectorAll('#matrixContainer select[data-field]');
  const newMatrix = {
    home: {}, office: {}, salon: {}
  };

  selects.forEach(sel => {
    const key = sel.dataset.field;
    const [space, field] = key.split('_');
    if(!newMatrix[space]) newMatrix[space] = {};
    newMatrix[space][field] = sel.value;
  });

  // Проверка на скрытые картины
  const hiddenUsed = [];
  Object.entries(newMatrix).forEach(([space, m]) => {
    Object.entries(m).forEach(([field, id]) => {
      const p = PAINTINGS.find(x => x.id === id);
      if(p && (p.status || 'active') === 'hidden'){
        hiddenUsed.push(`${space} / ${field} — ${p.title} (${id})`);
      }
    });
  });

  if(hiddenUsed.length){
    const msg = 'Внимание: в матрице есть скрытые картины. На сайте они не покажутся, вместо них возьмутся первые доступные.\n\n' + hiddenUsed.join('\n') + '\n\nСохранить?';
    if(!confirm(msg)){
      btn.disabled = false;
      return;
    }
  }

  const result = await sendToAPI({ action: 'saveMatrix', matrix: newMatrix });

  if(result && result.ok === false){
    toast('Ошибка сохранения матрицы: ' + (result.error || ''), true);
    btn.disabled = false;
    return;
  }

  MATRIX = newMatrix;
  toast('Матрица сохранена. На сайте обновится через 1–2 минуты.');
  btn.disabled = false;
}

/* QUIZ */
function renderQuiz(){
  const container = document.getElementById('quizContainer');
  if(!PAINTINGS.length){
    container.innerHTML = '<div class="admin-loading">Сначала добавьте картины</div>';
    return;
  }

  const allOptions = PAINTINGS.map(p => {
    const isHidden = (p.status || 'active') === 'hidden';
    return { id: p.id, label: p.title + ' (' + p.id + ')' + (isHidden ? ' · скрыта' : '') };
  });

  function selectField(key, label, currentValue){
    const opts = allOptions.map(o => {
      const sel = (o.id === currentValue) ? 'selected' : '';
      return `<option value="${esc(o.id)}" ${sel}>${esc(o.label)}</option>`;
    }).join('');
    return `
      <div class="settings-field">
        <label>${esc(label)}</label>
        <select data-quizfield="${esc(key)}">${opts}</select>
      </div>
    `;
  }

  const skipOrder = (SETTINGS.skipOrder || '').split(',').map(s => s.trim());
  while(skipOrder.length < 4) skipOrder.push('');

  let html = '';

  // Первый вопрос
  html += `
    <div class="settings-block">
      <h3>Первый вопрос квиза</h3>
      <p class="helper">Какие две картины показывать на выбор. Светлая — левая, тёмная — правая.</p>
      <div class="settings-row">
        ${selectField('quizLightId', 'Светлая картина', SETTINGS.quizLightId || '')}
        ${selectField('quizDarkId', 'Тёмная картина', SETTINGS.quizDarkId || '')}
      </div>
    </div>
  `;

  // Порядок при skip
  html += `
    <div class="settings-block">
      <h3>Показ при пропуске квиза</h3>
      <p class="helper">В каком порядке показывать картины, если клиент нажал «Сначала посмотреть». Четыре работы.</p>
      <div class="skip-order">
        ${selectField('skip1', '1-я', skipOrder[0] || '')}
        ${selectField('skip2', '2-я', skipOrder[1] || '')}
        ${selectField('skip3', '3-я', skipOrder[2] || '')}
        ${selectField('skip4', '4-я', skipOrder[3] || '')}
      </div>
    </div>
  `;

  html += `
    <div class="save-bar">
      <button onclick="saveQuiz()" id="quizSaveBtn">Сохранить квиз</button>
    </div>
  `;

  container.innerHTML = html;
}

async function saveQuiz(){
  const btn = document.getElementById('quizSaveBtn');
  btn.disabled = true;

  const selects = document.querySelectorAll('#quizContainer select[data-quizfield]');
  const values = {};
  selects.forEach(sel => {
    values[sel.dataset.quizfield] = sel.value;
  });

  const newSettings = {
    quizLightId: values.quizLightId,
    quizDarkId: values.quizDarkId,
    skipOrder: [values.skip1, values.skip2, values.skip3, values.skip4].filter(Boolean).join(',')
  };

  // Предупреждение о скрытых картинах
  const hiddenUsed = [];
  ['quizLightId','quizDarkId'].forEach(k => {
    const p = PAINTINGS.find(x => x.id === newSettings[k]);
    if(p && (p.status || 'active') === 'hidden'){
      hiddenUsed.push(`${k === 'quizLightId' ? 'Светлая' : 'Тёмная'} в квизе — ${p.title} (${p.id})`);
    }
  });
  newSettings.skipOrder.split(',').forEach((id, idx) => {
    const p = PAINTINGS.find(x => x.id === id);
    if(p && (p.status || 'active') === 'hidden'){
      hiddenUsed.push(`Порядок пропуска #${idx+1} — ${p.title} (${p.id})`);
    }
  });

  if(hiddenUsed.length){
    const msg = 'Внимание: в настройках есть скрытые картины.\n\n' + hiddenUsed.join('\n') + '\n\nСохранить?';
    if(!confirm(msg)){
      btn.disabled = false;
      return;
    }
  }

  const result = await sendToAPI({ action: 'saveSettings', settings: newSettings });

  if(result && result.ok === false){
    toast('Ошибка: ' + (result.error || ''), true);
    btn.disabled = false;
    return;
  }

  Object.assign(SETTINGS, newSettings);
  toast('Настройки квиза сохранены. На сайте обновится через 1–2 минуты.');
  btn.disabled = false;
}

/* PAINTING FORM (open, save) */
function openEditPaintingModal(id){
  const p = PAINTINGS.find(x => x.id === id);
  if(!p) return;
  openPaintingForm(p, false);
}

function openNewPaintingModal(){
  const nextId = generateNextId();
  const emptyPainting = {
    id: nextId,
    title: '', author: '', year: '', dims: '', meta: '', price: '',
    voice: '', image: '', interior: '', video: '', poster: '',
    waText: '', status: 'active'
  };
  openPaintingForm(emptyPainting, true);
}

function generateNextId(){
  let max = 0;
  PAINTINGS.forEach(p => {
    const m = String(p.id || '').match(/art(\d+)/);
    if(m) max = Math.max(max, parseInt(m[1], 10));
  });
  return 'art' + (max + 1);
}

function openPaintingForm(p, isNew){
  const title = isNew ? 'Новая картина' : 'Редактирование картины';
  const idLabel = isNew ? 'ID (авто)' : 'ID';
  const idHint = isNew ? 'Генерируется автоматически. Используется в матрице и квизе.' : 'Используется в матрице и квизе. Не менять.';

  openModal(`
    <button class="close-modal" onclick="closeModal()">✕</button>
    <h3>${esc(title)}</h3>

    <div class="form-grid">
      <div class="form-field">
        <label>${esc(idLabel)}</label>
        <input type="text" value="${esc(p.id)}" readonly>
        <div class="hint">${esc(idHint)}</div>
      </div>
      <div class="form-field">
        <label>Статус</label>
        <select id="f_status">
          <option value="active" ${p.status === 'active' ? 'selected' : ''}>Активна (видна на сайте)</option>
          <option value="hidden" ${p.status === 'hidden' ? 'selected' : ''}>Скрыта</option>
        </select>
      </div>

      <div class="form-field full" data-field="title">
        <label>Название <span class="req">*</span></label>
        <input type="text" id="f_title" value="${esc(p.title)}" placeholder="«Поэзия цветов»">
        <div class="field-error">Введите название</div>
      </div>

      <div class="form-field">
        <label>Автор</label>
        <input type="text" id="f_author" value="${esc(p.author)}" placeholder="Татьяна Брагина">
      </div>
      <div class="form-field">
        <label>Год</label>
        <input type="text" id="f_year" value="${esc(p.year)}" placeholder="2025">
      </div>

      <div class="form-field">
        <label>Размер</label>
        <input type="text" id="f_dims" value="${esc(p.dims)}" placeholder="100×80 см">
      </div>
      <div class="form-field">
        <label>Техника</label>
        <input type="text" id="f_meta" value="${esc(p.meta)}" placeholder="Холст, масло">
      </div>

      <div class="form-field full">
        <label>Цена</label>
        <input type="text" id="f_price" value="${esc(p.price)}" placeholder="170 000 ₽">
      </div>

      <div class="form-field full">
        <label>Голос Ирины (текст под картиной)</label>
        <textarea id="f_voice" placeholder="Рассказ от первого лица...">${esc(p.voice)}</textarea>
        <div class="hint">Показывается в показе с подписью «— Ирина».</div>
      </div>

      <div class="form-field full" data-field="image">
        <label>Фото картины (путь или URL) <span class="req">*</span></label>
        <input type="text" id="f_image" value="${esc(p.image)}" placeholder="media/art1.jpg">
        <div class="img-preview ${p.image ? 'has-img' : ''}" id="prev_image">
          <span class="no-preview">Превью</span>
          ${p.image ? `<img src="${esc(p.image)}" alt="" onerror="this.parentElement.classList.remove('has-img');">` : ''}
        </div>
        <div class="field-error">Укажите путь к фото</div>
      </div>

      <div class="form-field full">
        <label>Фото в интерьере</label>
        <input type="text" id="f_interior" value="${esc(p.interior)}" placeholder="media/interior-art1.jpg">
        <div class="img-preview ${p.interior ? 'has-img' : ''}" id="prev_interior">
          <span class="no-preview">Превью</span>
          ${p.interior ? `<img src="${esc(p.interior)}" alt="" onerror="this.parentElement.classList.remove('has-img');">` : ''}
        </div>
      </div>

      <div class="form-field full">
        <label>Видео</label>
        <input type="text" id="f_video" value="${esc(p.video)}" placeholder="media/video-art1.mp4">
        <div class="hint">Локальный путь к файлу. Видео с Google Drive плохо играются в браузере.</div>
      </div>

      <div class="form-field full">
        <label>Постер видео</label>
        <input type="text" id="f_poster" value="${esc(p.poster)}" placeholder="media/poster-art1.jpg">
        <div class="img-preview ${p.poster ? 'has-img' : ''}" id="prev_poster">
          <span class="no-preview">Превью</span>
          ${p.poster ? `<img src="${esc(p.poster)}" alt="" onerror="this.parentElement.classList.remove('has-img');">` : ''}
        </div>
      </div>

      <div class="form-field full">
        <label>Текст для WhatsApp</label>
        <textarea id="f_waText" placeholder="Здравствуйте, Ирина! Хочу обсудить работу...">${esc(p.waText)}</textarea>
        <div class="hint">Предзаполняется при клике «Спросить про эту работу». Если пусто — сгенерируется автоматически.</div>
      </div>
    </div>

    <div class="form-footer">
      <button class="btn-cancel" onclick="closeModal()">Отмена</button>
      <button class="btn-save" id="formSaveBtn" onclick="savePainting(${isNew})">${isNew ? 'Создать' : 'Сохранить'}</button>
    </div>
  `);

  attachPreview('f_image', 'prev_image');
  attachPreview('f_interior', 'prev_interior');
  attachPreview('f_poster', 'prev_poster');
  setTimeout(() => document.getElementById('f_title')?.focus(), 100);
}

function attachPreview(inputId, previewId){
  const input = document.getElementById(inputId);
  const preview = document.getElementById(previewId);
  if(!input || !preview) return;
  input.addEventListener('input', () => {
    const v = input.value.trim();
    if(!v){ preview.innerHTML = '<span class="no-preview">Превью</span>'; preview.classList.remove('has-img'); return; }
    preview.classList.add('has-img');
    preview.innerHTML = `<img src="${esc(v)}" alt="" onerror="this.parentElement.classList.remove('has-img');this.parentElement.innerHTML='<span class=\\'no-preview\\'>Не найдено</span>';" onload="this.parentElement.classList.add('has-img')">`;
  });
}

async function savePainting(isNew){
  const btn = document.getElementById('formSaveBtn');
  btn.disabled = true;
  document.querySelectorAll('.form-field.has-error').forEach(f => f.classList.remove('has-error'));

  const getVal = id => document.getElementById(id)?.value.trim() || '';

  const painting = {
    id: document.querySelector('input[readonly]')?.value || '',
    title: getVal('f_title'),
    author: getVal('f_author'),
    year: getVal('f_year'),
    dims: getVal('f_dims'),
    meta: getVal('f_meta'),
    price: getVal('f_price'),
    voice: getVal('f_voice'),
    image: getVal('f_image'),
    interior: getVal('f_interior'),
    video: getVal('f_video'),
    poster: getVal('f_poster'),
    waText: getVal('f_waText'),
    status: getVal('f_status') || 'active'
  };

  if(!painting.waText){
    const parts = [painting.author, painting.dims, painting.meta].filter(Boolean).join(', ');
    const cleanTitle = painting.title.replace(/[«»]/g,'');
    painting.waText = `Здравствуйте, Ирина! Хочу обсудить работу «${cleanTitle}»${parts ? ' (' + parts + ')' : ''} из подборки.`;
  }

  let hasError = false;
  if(!painting.title){
    document.querySelector('[data-field="title"]').classList.add('has-error');
    hasError = true;
  }
  if(!painting.image){
    document.querySelector('[data-field="image"]').classList.add('has-error');
    hasError = true;
  }
  if(hasError){ btn.disabled = false; return; }

  const result = await sendToAPI({ action: 'savePainting', painting });
  if(result && result.ok === false){
    toast('Ошибка: ' + (result.error || 'неизвестная'), true);
    btn.disabled = false;
    return;
  }

  if(isNew){ PAINTINGS.push(painting); }
  else {
    const idx = PAINTINGS.findIndex(p => p.id === painting.id);
    if(idx >= 0) PAINTINGS[idx] = painting;
  }

  renderPaintings();
  renderMatrix();
  renderQuiz();
  closeModal();
  toast(isNew ? 'Картина создана' : 'Сохранено');
}

async function sendToAPI(payload){
  const body = { ...payload, login: AUTH.login, password: AUTH.password };
  try {
    await fetch(API_URL, {
      method: 'POST', mode: 'no-cors',
      headers: {'Content-Type':'text/plain'},
      body: JSON.stringify(body)
    });
    await new Promise(r => setTimeout(r, 800));
    return { ok: true };
  } catch(err){
    return { ok: false, error: String(err) };
  }
}

function openModal(html){
  document.getElementById('modalContent').innerHTML = html;
  document.getElementById('modalOverlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeModal(){
  document.getElementById('modalOverlay').classList.remove('active');
  document.body.style.overflow = '';
}
function closeModalIfOutside(e){
  if(e.target.id === 'modalOverlay') closeModal();
}

let toastTimer = null;
function toast(text, isError){
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.toggle('error', !!isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

document.getElementById('passwordInput').addEventListener('keydown', e => { if(e.key === 'Enter') doLogin(); });
document.getElementById('loginInput').addEventListener('keydown', e => { if(e.key === 'Enter') document.getElementById('passwordInput').focus(); });
