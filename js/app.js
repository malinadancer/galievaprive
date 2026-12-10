/* Логика сайта: данные, квиз, каталог, показ, финал */
let PAINTINGS = [];
let MATRIX = {};
let SETTINGS = {};
let DATA_READY = false;

/* Данные: сайт НЕ ждёт таблицу. Мгновенно берём кэш прошлого визита (или запасные данные),
   свежие тянем в фоне; если что-то изменилось — обновляем то, что на экране. */
const DATA_CACHE_KEY = 'gp_data_v2';
function dataSignature(){ return JSON.stringify([PAINTINGS, MATRIX, SETTINGS]); }
function setData(d){
  PAINTINGS = (d.paintings || []).map(p => { if(p.year !== undefined && p.year !== null) p.year = String(p.year); return p; });
  MATRIX = d.matrix || {};
  SETTINGS = d.settings || {};
  DATA_READY = true;
}
function readDataCache(){
  try{ const c = JSON.parse(localStorage.getItem(DATA_CACHE_KEY) || 'null'); return (c && c.paintings && c.paintings.length) ? c : null; }
  catch(e){ return null; }
}
function writeDataCache(d){
  try{ localStorage.setItem(DATA_CACHE_KEY, JSON.stringify({ paintings:d.paintings, matrix:d.matrix, settings:d.settings })); }catch(e){}
}
async function fetchFreshData(){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try{
    const res = await fetch(CONFIG.API_URL + '?action=all', { cache:'no-store', signal:ctrl.signal });
    const data = await res.json();
    if(!data.ok) throw new Error('API returned ok:false');
    return data;
  } finally { clearTimeout(timer); }
}
function refreshVisibleViews(){
  if(!document.getElementById('catalog').hidden) renderCatalog();
  if(!document.getElementById('tryOn').hidden) showTryOn();
  if(!document.getElementById('quizSection').hidden && stepIndex === 0) renderQuiz();
}

function isActive(p){ return (p.status || 'active') !== 'hidden'; }
function paintingByIdActive(id){
  const p = PAINTINGS.find(x => x.id === id);
  if(!p) return null;
  if(!isActive(p)) return null;
  return p;
}

function waLink(text){ return CONFIG.WA_BASE + encodeURIComponent(text || ''); }

function applySettingsToDOM(){
  const $ = id => document.getElementById(id);
  if(SETTINGS.heroH1) $('heroH1').innerHTML = SETTINGS.heroH1.replace(/\n/g, '<br>');
  if(SETTINGS.heroP) $('heroP').textContent = SETTINGS.heroP;
  if(SETTINGS.ctaMainText) $('quizBtn').textContent = SETTINGS.ctaMainText;
  if(SETTINGS.welcomeTitle) $('welcomeTitle').textContent = SETTINGS.welcomeTitle;
  if(SETTINGS.welcomeSub) $('welcomeSub').textContent = SETTINGS.welcomeSub;
  if(SETTINGS.closingTitle) $('closingTitle').textContent = SETTINGS.closingTitle;
  if(SETTINGS.closingLead) $('closingLead').textContent = SETTINGS.closingLead;
  if(SETTINGS.loadingText) $('loadingText').textContent = SETTINGS.loadingText;

  const waGeneral = SETTINGS.whatsappGeneral || 'Здравствуйте, Ирина! Хочу посмотреть ещё';
  const waAbout = SETTINGS.whatsappAbout || 'Здравствуйте, Ирина! Хочу обсудить работу из подборки';
  $('closingCTA').href = waLink(waGeneral);
  $('aboutCTA').href = waLink(waAbout);
  $('endCTA').href = waLink(waGeneral);
}

const state = { mood:null, space:null, whom:null, funnel:null };
let stepIndex = 0;
const stepPath = ['mood','space','whom'];

const QUESTIONS = {
  mood: {
    q:'Какая из картин Вам ближе?',
    hint:'Обе работы про разное, и та, что притягивает взгляд — Ваша.',
    type:'paintings'
  },
  space: {
    q:'Куда она отправится?',
    hint:'Домой, в офис, в салон красоты или ресторан? Я подберу картину так, чтобы она там ожила.',
    type:'text',
    options:[
      { label:'Домой', value:'home' },
      { label:'В офис', value:'office' },
      { label:'В салон красоты или ресторан', value:'salon' }
    ]
  },
  whom: {
    q:'Это подарок — или для себя?',
    hint:'Оба варианта прекрасны. Но подбор для подарка — это чуть другой разговор.',
    type:'text',
    options:[
      { label:'Для себя', value:'self' },
      { label:'В подарок', value:'gift' }
    ]
  }
};

const quizStepEl = document.getElementById('quizStep');
const quizBackBtn = document.getElementById('quizBack');
const topProgressFill = document.getElementById('topProgressFill');

function renderQuiz(){
  if(!DATA_READY || !PAINTINGS.length){
    quizStepEl.innerHTML = '<div style="text-align:center;padding:40px;color:var(--bone-dim);font-size:14px;">Загружаю картины…</div>';
    setTimeout(renderQuiz, 300);
    return;
  }

  const key = stepPath[stepIndex];
  const q = QUESTIONS[key];
  const isLast = stepIndex === stepPath.length - 1;
  const dotsHTML = stepPath.map((s,i)=>`<i class="${i<=stepIndex?'done':''}"></i>`).join('');
  const qnumHTML = `<div class="qnum">Шаг ${stepIndex+1} из ${stepPath.length}<span class="dots">${dotsHTML}</span></div>`;

  let bodyHTML = '';

  if(q.type === 'paintings'){
    const pLight = paintingByIdActive(SETTINGS.quizLightId);
    const pDark = paintingByIdActive(SETTINGS.quizDarkId);
    if(!pLight || !pDark){
      quizStepEl.innerHTML = '<div style="text-align:center;padding:40px;color:var(--bone-dim);font-size:14px;">Не нашла картины для квиза.</div>';
      return;
    }
    const cards = [
      { painting: pLight, value: 'light' },
      { painting: pDark, value: 'dark' }
    ].map(o => {
      const p = o.painting;
      const cleanTitle = (p.title || '').replace(/[«»]/g,'');
      return `
        <div class="quiz-painting" data-key="${key}" data-value="${o.value}">
          <div class="qp-imgwrap">
            <button class="qp-zoom" type="button" aria-label="Увеличить" data-lightbox="${p.image}" data-lightbox-alt="${p.title}">⤢</button>
            <img src="${p.image}" alt="${p.title}">
          </div>
          <div class="qp-caption">
            <strong>${cleanTitle}</strong>
            ${p.author || ''}
          </div>
        </div>`;
    }).join('');
    bodyHTML = `<div class="quiz-paintings">${cards}</div>`;
  } else {
    bodyHTML = `<div class="quiz-options">
      ${q.options.map(o => `<button class="quiz-option" data-key="${key}" data-value="${o.value}"><span class="opt-text">${o.label}</span><span class="arrow">→</span></button>`).join('')}
    </div>`;
  }

  quizStepEl.innerHTML = `
    <h2>${q.q}</h2>
    <div class="qhint">${q.hint}</div>
    ${qnumHTML}
    ${bodyHTML}
  `;
  quizStepEl.style.animation = 'none';
  void quizStepEl.offsetWidth;
  quizStepEl.style.animation = '';

  const optionEls = quizStepEl.querySelectorAll('[data-value]');
  let selected = state[key];
  let autoTimer = null;

  optionEls.forEach(btn=>{
    if(btn.dataset.value === selected) btn.classList.add('selected');
    btn.addEventListener('click', (e) => {
      if(e.target.closest('[data-lightbox]')) return;
      optionEls.forEach(b=>b.classList.remove('selected'));
      btn.classList.add('selected');
      selected = btn.dataset.value;
      if(autoTimer) clearTimeout(autoTimer);
      autoTimer = setTimeout(()=>{
        state[key] = selected;
        logEvent('quiz_answer', { question: key, value: selected });
        if(!isLast){ stepIndex++; renderQuiz(); } else { logEvent('quiz_complete'); onQuizComplete(); }
      }, 420);
    });
  });

  quizBackBtn.hidden = stepIndex === 0;
  topProgressFill.style.width = (((stepIndex+1)/stepPath.length) * 40) + '%';
}

quizBackBtn.addEventListener('click', ()=>{ if(stepIndex>0){ stepIndex--; renderQuiz(); } });

/* Сброс флага "квиз был показан" */

/* ============ Сброс / вспомогательное ============ */
let quizRevealed = false;
let popupShown = false;
let results = []; let current = 0;
const track = document.getElementById('track');

function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
function cleanTitle(p){ return String(p.title || '').replace(/[«»]/g, ''); }

/* Тексты текущей воронки: quiz (тёплые) или catalog (холодные) */
function T(key){ return COPY.funnel[state.funnel || 'quiz'][key]; }

function applyFunnelCopy(){
  const $ = id => document.getElementById(id);
  $('closingCTA').textContent = T('closingCta');
  $('aboutCTA').textContent = T('aboutCta');
  $('endCTA').textContent = T('closingCta');
  if(T('popupBtn')) $('popupSubmit').textContent = T('popupBtn');
}

function applyStaticCopy(){
  const $ = id => document.getElementById(id);
  const c = COPY.catalogPage;
  $('quizToCatalog').textContent = COPY.common.quizToCatalog;
  $('catEyebrow').textContent = c.eyebrow;
  $('catTitle').textContent = c.title;
  $('catLead').textContent = c.lead;
  $('showLinkBtn').textContent = c.showLink;
  const tc = COPY.tryOn;
  $('tryApprox').textContent = tc.approx; $('tryTitle').textContent = tc.title; $('tryLead').textContent = tc.lead; $('tryPrivacy').textContent = tc.privacy;
  $('tryDropText').textContent = tc.upload; $('tryChange').textContent = tc.change; $('tryDragHint').textContent = tc.drag;
  $('trySizeLabel').textContent = tc.size; $('trySave').textContent = tc.save; $('tryHint').textContent = tc.hint;
  $('quizOfferTitle').textContent = c.quizOfferTitle;
  $('quizOfferLabel').textContent = c.quizOfferBtn + ' →';
  $('paintQuiz').textContent = c.popupQuiz;
}

function resetQuizReveal(){
  quizRevealed = false;
  const quizSection = document.getElementById('quizSection');
  quizSection.hidden = true;
  quizSection.classList.remove('revealed', 'instant');
  quizSection.style.opacity = '';
  quizSection.style.maxHeight = '';
  quizSection.style.transform = '';
  stepIndex = 0;
}

/* Прячет всё, что идёт после выбора: показ, финал, футер, попап */
function resetAfterSections(){
  ['gallery','showLink','tryOn','closing','proof','about','endCta','quizOffer','siteFooter'].forEach(id => document.getElementById(id).hidden = true);
  tryReset();
  const cat = document.getElementById('catalog'); cat.hidden = true; cat.classList.remove('catalog--inline');
  document.getElementById('savePopup').classList.remove('show');
  document.getElementById('popupForm').hidden = false;
  document.getElementById('popupSuccess').hidden = true;
  document.getElementById('popupContact').value = '';
  document.getElementById('popupError').hidden = true;
  document.getElementById('popupConsent').checked = false;
  document.getElementById('popupConsentError').hidden = true;
  popupShown = false;
}

/* ============ Hero: скролл открывает квиз (как раньше) ============ */
let disarmReveal = () => {};
let startQuiz = () => {};

(function initHeroScrollReveal(){
  const quizSection = document.getElementById('quizSection');
  let touchStartY = null;

  function disarm(){
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('keydown', onKey);
  }

  function revealQuiz(instant){
    if(quizRevealed) return;
    if(!DATA_READY) return;
    quizRevealed = true;
    state.funnel = 'quiz';
    if(quizSection.hidden){
      quizSection.hidden = false;
      stepIndex = 0;
      renderQuiz();
      logEvent('quiz_start');
    }
    if(instant){
      quizSection.classList.add('instant', 'revealed');
      requestAnimationFrame(()=>{ requestAnimationFrame(()=>{ quizSection.classList.remove('instant'); }); });
    } else {
      requestAnimationFrame(()=>{ requestAnimationFrame(()=>{ quizSection.classList.add('revealed'); }); });
    }
    disarm();
  }

  /* прокрутка главной вниз ведёт в каталог (а не в квиз); квиз — по кнопке «Выбрать картину» */
  function revealCatalogOnScroll(){
    if(!DATA_READY) return;
    disarm();
    logEvent('catalog_scroll');
    enterCatalog(true);
  }
  function onWheel(e){ if(e.deltaY > 0) revealCatalogOnScroll(); }
  function onTouchStart(e){ if(e.touches && e.touches[0]) touchStartY = e.touches[0].clientY; }
  function onTouchMove(e){
    if(touchStartY === null) return;
    const y = e.touches[0]?.clientY ?? touchStartY;
    if(touchStartY - y > 8) revealCatalogOnScroll();
  }
  function onKey(e){
    if(e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') revealCatalogOnScroll();
  }

  window.addEventListener('wheel', onWheel, {passive:true});
  window.addEventListener('touchstart', onTouchStart, {passive:true});
  window.addEventListener('touchmove', onTouchMove, {passive:true});
  window.addEventListener('keydown', onKey);

  disarmReveal = disarm;
  startQuiz = revealQuiz;

  document.getElementById('quizBtn').addEventListener('click', ()=>{
    if(!document.getElementById('catalog').hidden){ switchToQuiz(); return; }
    revealQuiz(true);
    quizSection.scrollIntoView({behavior:'smooth'});
  });
})();

/* ============ Каталог (путь для холодных) ============ */
const catFilter = { mood:'', space:'' };

function orderedActive(){
  const order = (SETTINGS.skipOrder || '').split(',').map(s => s.trim()).filter(Boolean);
  const active = PAINTINGS.filter(isActive);
  const byOrder = order.map(id => active.find(p => p.id === id)).filter(Boolean);
  const used = new Set(byOrder.map(p => p.id));
  return [...byOrder, ...active.filter(p => !used.has(p.id))];
}

/* Для каких сочетаний «настроение|пространство» подходит работа:
   из матрицы подбора (любая ячейка) + CONFIG.TAGS + необязательные колонки mood/space в таблице */
function paintingPairs(p){
  const explicit = CONFIG.TAGS && CONFIG.TAGS[p.id];
  if(explicit) return new Set(explicit);
  const pairs = new Set();
  Object.entries(MATRIX || {}).forEach(([space, row]) => {
    ['light','dark'].forEach(mood => {
      ['Main','Sup1','Sup2'].forEach(k => { if(row && row[mood + k] === p.id) pairs.add(mood + '|' + space); });
    });
  });
  const moods = String(p.mood || '').split(',').map(s => s.trim()).filter(Boolean);
  const spaces = String(p.space || '').split(',').map(s => s.trim()).filter(Boolean);
  moods.forEach(m => spaces.forEach(s => pairs.add(m + '|' + s)));
  return pairs;
}
function matchesFilter(p){
  return [...paintingPairs(p)].some(pr => {
    const [m, s] = pr.split('|');
    return (!catFilter.mood || m === catFilter.mood) && (!catFilter.space || s === catFilter.space);
  });
}

function renderCatalog(){
  const c = COPY.catalogPage;
  const chip = (group, value, label) =>
    `<button type="button" class="chip${catFilter[group] === value ? ' on' : ''}" data-group="${group}" data-value="${value}">${esc(label)}</button>`;
  document.getElementById('catFilters').innerHTML = `
    <div class="filter-group"><span class="fg-label">${esc(c.moodLabel)}</span>
      ${chip('mood','',c.all)}${chip('mood','light',MOOD_LABELS_RU.light)}${chip('mood','dark',MOOD_LABELS_RU.dark)}</div>
    <div class="filter-group"><span class="fg-label">${esc(c.spaceLabel)}</span>
      ${chip('space','',c.all)}${chip('space','home',SPACE_LABELS_RU.home)}${chip('space','office',SPACE_LABELS_RU.office)}${chip('space','salon',SPACE_LABELS_RU.salon)}</div>`;

  const list = orderedActive().filter(matchesFilter);
  const grid = document.getElementById('catGrid');
  if(!list.length){
    grid.innerHTML = `<div class="cat-empty">${esc(c.empty)} <button type="button" class="chip" data-reset="1">${esc(c.reset)}</button></div>`;
    return;
  }
  grid.innerHTML = list.map(p => `
    <button type="button" class="cat-card" data-id="${esc(p.id)}">
      <div class="cat-thumb"><img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy"></div>
      <div class="cat-meta"><strong>${esc(cleanTitle(p))}</strong><span>${esc([p.author, p.dims].filter(Boolean).join(' · '))}</span></div>
    </button>`).join('');
}

document.getElementById('catFilters').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if(!b) return;
  catFilter[b.dataset.group] = b.dataset.value;
  logEvent('catalog_filter', { question: 'filter_' + b.dataset.group, value: b.dataset.value || 'Все' });
  renderCatalog();
});
document.getElementById('catGrid').addEventListener('click', e => {
  if(e.target.closest('[data-reset]')){ catFilter.mood = ''; catFilter.space = ''; renderCatalog(); return; }
  const card = e.target.closest('.cat-card'); if(!card) return;
  openFromCatalog(card.dataset.id);
});

/* ============ Примерка в интерьер: фото остаётся в браузере ============ */
const tryState = { id:null, x:0.5, y:0.45, w:0.3, url:null };
const $t = id => document.getElementById(id);

function showTryOn(){
  $t('tryOn').hidden = false;
  if(!tryState.id || !paintingByIdActive(tryState.id)){
    tryState.id = (results[0] && results[0].data && results[0].data.id) || (orderedActive()[0] || {}).id || null;
  }
  $t('tryThumbs').innerHTML = orderedActive().map(p =>
    `<button type="button" class="try-thumb" data-id="${esc(p.id)}" aria-label="${esc(cleanTitle(p))}"><img src="${esc(p.image)}" alt="" loading="lazy"></button>`).join('');
  applyTryPaint();
}

function applyTryPaint(){
  const p = paintingByIdActive(tryState.id); if(!p) return;
  const img = $t('tryPaint');
  if(img.getAttribute('src') !== p.image) img.src = p.image;
  img.alt = p.title || '';
  img.style.width = (tryState.w * 100) + '%';
  img.style.left = (tryState.x * 100) + '%';
  img.style.top = (tryState.y * 100) + '%';
  $t('tryThumbs').querySelectorAll('.try-thumb').forEach(b => b.classList.toggle('on', b.dataset.id === tryState.id));
  $t('tryCta').textContent = T('slideCta');
  $t('tryCta').href = waLink(COPY.tryOn.waText.replace('{title}', cleanTitle(p)));
}

function fitTryStage(){
  const room = $t('tryRoom'); if(!room.naturalWidth) return;
  $t('tryStage').style.maxWidth = Math.round(window.innerHeight * 0.78 * room.naturalWidth / room.naturalHeight) + 'px';
}

function tryReset(){
  if(tryState.url){ URL.revokeObjectURL(tryState.url); tryState.url = null; }
  $t('tryWork').hidden = true; $t('tryDrop').hidden = false; $t('tryPrivacy').hidden = false;
  $t('tryFile').value = ''; tryShowError(false);
  tryState.x = 0.5; tryState.y = 0.45; tryState.w = 0.3; $t('trySize').value = 30;
}

function tryShowError(on){
  const el = $t('tryError'); el.textContent = on ? COPY.tryOn.error : ''; el.hidden = !on;
}
$t('tryFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if(!f) return;
  if(!/^image\//.test(f.type)){ tryShowError(true); e.target.value = ''; return; }
  if(tryState.url) URL.revokeObjectURL(tryState.url);
  tryState.url = URL.createObjectURL(f);
  const room = $t('tryRoom');
  room.onerror = () => { tryShowError(true); e.target.value = ''; };
  room.onload = () => {
    tryShowError(false);
    $t('tryDrop').hidden = true; $t('tryPrivacy').hidden = true; $t('tryWork').hidden = false;
    fitTryStage(); applyTryPaint();
    logEvent('tryon_upload');
  };
  room.src = tryState.url;
});
$t('tryChange').addEventListener('click', () => $t('tryFile').click());
window.addEventListener('resize', fitTryStage);

$t('tryThumbs').addEventListener('click', e => {
  const b = e.target.closest('.try-thumb'); if(!b) return;
  tryState.id = b.dataset.id;
  logEvent('tryon_pick', { main_painting: tryState.id });
  applyTryPaint();
});
$t('trySize').addEventListener('input', e => { tryState.w = e.target.value / 100; applyTryPaint(); });

(function initTryDrag(){
  const paint = $t('tryPaint'), stage = $t('tryStage');
  let drag = null;
  const clamp = v => Math.max(0, Math.min(1, v));
  paint.addEventListener('pointerdown', e => {
    const r = stage.getBoundingClientRect();
    drag = { ox: tryState.x - (e.clientX - r.left) / r.width, oy: tryState.y - (e.clientY - r.top) / r.height };
    paint.setPointerCapture(e.pointerId); paint.classList.add('drag'); e.preventDefault();
  });
  paint.addEventListener('pointermove', e => {
    if(!drag) return;
    const r = stage.getBoundingClientRect();
    tryState.x = clamp((e.clientX - r.left) / r.width + drag.ox);
    tryState.y = clamp((e.clientY - r.top) / r.height + drag.oy);
    applyTryPaint();
  });
  const end = () => { drag = null; paint.classList.remove('drag'); };
  paint.addEventListener('pointerup', end); paint.addEventListener('pointercancel', end);
  paint.addEventListener('keydown', e => {
    const step = 0.02, k = e.key;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)) return;
    e.preventDefault();
    if(k === 'ArrowLeft') tryState.x = clamp(tryState.x - step);
    if(k === 'ArrowRight') tryState.x = clamp(tryState.x + step);
    if(k === 'ArrowUp') tryState.y = clamp(tryState.y - step);
    if(k === 'ArrowDown') tryState.y = clamp(tryState.y + step);
    applyTryPaint();
  });
})();

$t('trySave').addEventListener('click', () => {
  try{
    const room = $t('tryRoom'), paint = $t('tryPaint');
    const W = Math.min(room.naturalWidth, 2000), H = Math.round(W * room.naturalHeight / room.naturalWidth);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.drawImage(room, 0, 0, W, H);
    const pw = W * tryState.w, ph = pw * paint.naturalHeight / paint.naturalWidth;
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = W * 0.015; ctx.shadowOffsetY = W * 0.006;
    ctx.drawImage(paint, tryState.x * W - pw / 2, tryState.y * H - ph / 2, pw, ph);
    cv.toBlob(blob => {
      if(!blob){ alert(COPY.tryOn.saveFail); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'galieva-prive-interior.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      logEvent('tryon_save', { main_painting: tryState.id });
    }, 'image/png');
  }catch(err){ alert(COPY.tryOn.saveFail); }
});
document.getElementById('endCTA').addEventListener('click', () => logEvent('end_cta_click'));
$t('tryCta').addEventListener('click', () => logEvent('cta_click', { main_painting: tryState.id }));

function updateCatalogProgress(){
  if(state.funnel !== 'catalog' || document.getElementById('catalog').hidden) return;
  const d = document.documentElement, max = d.scrollHeight - window.innerHeight;
  topProgressFill.style.width = (max > 0 ? Math.max(4, Math.min(100, d.scrollTop / max * 100)) : 100) + '%';
}
window.addEventListener('scroll', updateCatalogProgress, {passive:true});

function enterCatalog(fromScroll){
  disarmReveal();
  state.funnel = 'catalog';
  state.mood = state.space = state.whom = null;
  resetQuizReveal();
  resetAfterSections();
  document.getElementById('loadingScreen').hidden = true;
  document.getElementById('welcomeScreen').hidden = true;
  renderCatalog();
  const cat = document.getElementById('catalog');
  cat.hidden = false;
  ['closing','about','proof','quizOffer','siteFooter'].forEach(id => document.getElementById(id).hidden = false);
  showTryOn();
  applyFunnelCopy();
  updateCatalogProgress();
  logEvent('catalog_open');
  if(!fromScroll) cat.scrollIntoView({behavior:'smooth'});
}

/* Работа из каталога → поп-ап этой картины */
let lastFocus = null;
function openFromCatalog(id){
  const p = paintingByIdActive(id);
  if(!p) return;
  logEvent('catalog_pick', { main_painting: id });
  const $ = i => document.getElementById(i);
  $('paintImg').src = p.image; $('paintImg').alt = p.title || '';
  $('paintImg').setAttribute('data-lightbox', p.image); $('paintImg').setAttribute('data-lightbox-alt', p.title || '');
  $('paintTitle').textContent = p.title || '';
  $('paintMeta').textContent = [p.author, p.meta, p.dims, p.year].filter(Boolean).join(' · ');
  $('paintPrice').textContent = p.price || ''; $('paintPrice').hidden = !p.price;
  $('paintVoice').textContent = p.voice || '';
  $('paintCta').textContent = T('slideCta');
  $('paintCta').href = waLink(p.waText);
  $('paintQuiz').hidden = state.funnel !== 'catalog';
  lastFocus = document.activeElement;
  const ov = $('paintOverlay');
  ov.hidden = false;
  requestAnimationFrame(() => ov.classList.add('show'));
  document.body.style.overflow = 'hidden';
  setTimeout(() => $('paintClose').focus(), 60);
}
function closePaint(){
  const ov = document.getElementById('paintOverlay');
  ov.classList.remove('show');
  document.body.style.overflow = '';
  setTimeout(() => { ov.hidden = true; }, 250);
  if(lastFocus && lastFocus.focus) lastFocus.focus();
}
document.getElementById('paintClose').addEventListener('click', closePaint);
document.getElementById('paintOverlay').addEventListener('click', e => { if(e.target.id === 'paintOverlay') closePaint(); });
document.addEventListener('keydown', e => {
  const ov = document.getElementById('paintOverlay');
  if(ov.hidden) return;
  if(e.key === 'Escape'){ closePaint(); return; }
  if(e.key !== 'Tab') return;
  const f = [...ov.querySelectorAll('button, a[href]')].filter(el => !el.hidden && el.offsetParent !== null);
  if(!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
});
document.getElementById('paintCta').addEventListener('click', () => {
  logEvent('cta_click', { main_painting: document.getElementById('paintTitle').textContent });
});

document.getElementById('skipBtn').addEventListener('click', () => {
  logEvent('quiz_skip');   // событие осталось прежним — для сравнения с прошлыми итерациями
  enterCatalog();
});
document.getElementById('quizToCatalog').addEventListener('click', () => {
  logEvent('catalog_from_quiz');
  enterCatalog();
});
function switchToQuiz(){
  const ov = document.getElementById('paintOverlay');
  if(!ov.hidden){ ov.classList.remove('show'); ov.hidden = true; document.body.style.overflow = ''; }
  resetAfterSections();
  state.mood = state.space = state.whom = null;
  startQuiz(true);
  document.getElementById('quizSection').scrollIntoView({behavior:'smooth'});
}
function startQuizFromCatalog(){ logEvent('quiz_from_catalog'); switchToQuiz(); }
document.getElementById('quizOfferBtn').addEventListener('click', startQuizFromCatalog);
document.getElementById('paintQuiz').addEventListener('click', startQuizFromCatalog);

/* Из показа (тёплые): мини-ссылка открывает каталог ПОД показом, показ остаётся сверху */
document.getElementById('showLinkBtn').addEventListener('click', () => {
  logEvent('catalog_from_show');
  const cat = document.getElementById('catalog');
  cat.classList.add('catalog--inline');
  renderCatalog();
  cat.hidden = false;
  document.getElementById('showLink').hidden = true;
  cat.scrollIntoView({behavior:'smooth'});
});
document.getElementById('restartBtn').addEventListener('click', () => {
  resetAfterSections();
  quizRevealed = false;
  state.mood = state.space = state.whom = null;
  stepIndex = 0;
  document.getElementById('hero').scrollIntoView({behavior:'smooth'});
});

/* ============ Квиз → загрузка → «варианты под запрос» ============ */
/* ждём, но по нажатию на экран можно пропустить */
let skipWait = () => {};
const sleep = ms => new Promise(res => setTimeout(res, ms));
const waitSkippable = ms => new Promise(res => { const t = setTimeout(res, ms); skipWait = () => { clearTimeout(t); res(); }; });

async function onQuizComplete(){
  const loadingScreen = document.getElementById('loadingScreen');
  const welcomeScreen = document.getElementById('welcomeScreen');
  state.funnel = 'quiz';
  applyFunnelCopy();
  resetQuizReveal();
  loadingScreen.hidden = false;
  loadingScreen.classList.remove('hide');
  loadingScreen.scrollIntoView({behavior:'smooth', block:'start'});
  logEvent('loading_shown');
  await waitSkippable(CONFIG.LOADING_MS);
  loadingScreen.classList.add('hide');
  await sleep(600);
  loadingScreen.hidden = true;
  await showWelcomeAndGallery(welcomeScreen);
}

async function showWelcomeAndGallery(welcomeScreen){
  welcomeScreen.hidden = false;
  welcomeScreen.classList.remove('hide');
  welcomeScreen.scrollIntoView({behavior:'smooth', block:'start'});
  logEvent('welcome_shown');
  await waitSkippable(CONFIG.WELCOME_MS);
  welcomeScreen.classList.add('hide');
  await sleep(600);
  welcomeScreen.hidden = true;
  showGallery(getResults());
}
document.getElementById('loadingScreen').addEventListener('click', () => skipWait());
document.getElementById('welcomeScreen').addEventListener('click', () => skipWait());

(function initSiteMark(){
  const mark = document.getElementById('siteMark');
  mark.addEventListener('click', ()=>{
    document.getElementById('hero').scrollIntoView({behavior:'smooth'});
  });
  mark.addEventListener('keydown', (e)=>{
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); mark.click(); }
  });
})();


/* ============ Показ ============ */
/* Квиз. Правила:
   1) показываются только работы, которые проходят фильтры — те же, что в каталоге (пара «настроение|пространство»);
   2) если по пространству работ мало — добираем по цвету (то же настроение, любое пространство);
   3) противоположный цвет не показывается НИКОГДА: выбрал тёмное — светлых не будет, и наоборот;
   4) главной не может быть работа из CONFIG.NOT_MAIN_IDS (новые, без интерьера и видео);
   5) если подходящих меньше, чем CONFIG.QUIZ_SUPPORTS + 1, показываем сколько есть (хоть одну).
   Матрица подбора задаёт приоритет: сначала её работы (если проходят фильтр), потом остальные в порядке каталога. */
function getResults(){
  const want = 1 + (CONFIG.QUIZ_SUPPORTS || 4);
  const pool = orderedActive();
  if(!state.mood || !state.space) return pool.slice(0, want);
  const mood = state.mood === 'light' ? 'light' : 'dark';
  const pair = mood + '|' + state.space;
  const hasPair = p => paintingPairs(p).has(pair);
  const hasMood = p => [...paintingPairs(p)].some(x => x.startsWith(mood + '|'));
  const canBeMain = p => !(CONFIG.NOT_MAIN_IDS || []).includes(p.id);
  const row = MATRIX[state.space] || {};
  const fromMatrix = ['Main','Sup1','Sup2','Sup3','Sup4'].map(k => paintingByIdActive(row[mood + k])).filter(Boolean);
  const main =
    [...fromMatrix, ...pool].find(p => hasPair(p) && canBeMain(p)) ||
    [...fromMatrix, ...pool].find(p => hasMood(p) && canBeMain(p)) ||
    pool.find(hasMood) || pool[0];
  if(!main) return [];
  const picked = [main];
  const add = p => { if(p && !picked.includes(p) && picked.length < want) picked.push(p); };
  [...fromMatrix.filter(hasPair), ...pool.filter(hasPair), ...fromMatrix.filter(hasMood), ...pool.filter(hasMood)].forEach(add);
  return picked;
}

const SPACE_LABELS_FOR_HEADLINE = { home:'для дома', office:'для офиса', salon:'для салона или ресторана' };
function headline(){
  if(!state.mood || !state.space) return 'Работы, отобранные для сегодняшнего показа.';
  const who = state.whom === 'gift' ? 'в подарок' : 'для Вас';
  const where = SPACE_LABELS_FOR_HEADLINE[state.space] || '';
  return `Собрание ${who}: работы ${where}.`;
}

function slideHTML(item, i, total){
  const backBtn = (i === 0) ? '' : `<button class="slide-nav-btn back" data-nav="prev">← Назад</button>`;
  const isFinish = i === total - 1;
  const nextLabel = item.type === 'interior' ? T('interiorNext') : 'Дальше';
  const navBtn = isFinish
    ? `<button class="slide-nav-btn finish" data-nav="finish">${esc(T('finishBtn'))}</button>`
    : `<button class="slide-nav-btn" data-nav="next">${esc(nextLabel)}</button>`;
  const navRow = `<div class="slide-nav">${backBtn}${navBtn}</div>`;

  if(item.type === 'interior'){
    const p = item.data;
    return `
      <article class="slide slide-interior">
        <div class="eyebrow interior-eyebrow">${i+1} из ${total} · в интерьере</div>
        <div class="interior-stage">
          <figure class="interior-figure">
            <img class="interior-photo" src="${esc(p.interior)}" alt="Работа в интерьере"
                 data-lightbox="${esc(p.interior)}" data-lightbox-alt="Работа в интерьере">
            <figcaption>В интерьере</figcaption>
          </figure>
          <figure class="interior-figure interior-figure--video">
            <div class="interior-video-frame">
              <video src="${esc(p.video)}" data-poster="${esc(p.poster || '')}" controls preload="metadata" playsinline></video>
            </div>
            <figcaption>Видео от Ирины</figcaption>
          </figure>
        </div>
        <div class="interior-nav">${navRow}</div>
      </article>`;
  }

  const p = item.data;
  const caption = [p.author, p.meta, p.dims, p.year].filter(Boolean).join(' · ');
  const frameClass = CONFIG.WIDE_IDS.includes(p.id) ? 'canvas-frame tall-allow' : 'canvas-frame';
  const topRow = `
    <div class="slide-canvas-top">
      <span class="index">${i+1} из ${total}</span>
      ${item.isMain ? `<span class="slide-level">Начала бы с этой — она ближе всего к тому, что Вы выбрали</span>` : ''}
    </div>`;
  return `
    <article class="slide">
      <div class="slide-canvas">
        ${topRow}
        <div class="${frameClass}"><img class="painting" src="${esc(p.image)}" alt="${esc(p.title)}" data-lightbox="${esc(p.image)}" data-lightbox-alt="${esc(p.title)}"><span class="canvas-caption">${esc(caption)}</span></div>
      </div>
      <div class="slide-info">
        <h3>${esc(p.title)}</h3>
        ${p.price ? `<div class="meta-row"><span class="meta-price">${esc(p.price)}</span></div>` : ''}
        <p class="voice">${esc(p.voice || '')}</p>
        <a href="${waLink(p.waText)}" target="_blank" rel="noopener" class="slide-cta">${esc(T('slideCta'))}</a>
        ${navRow}
      </div>
    </article>`;
}

/* Порядок: несколько работ → интерьер главной → «почему эти» → один финал */
function buildDeck(paintings){
  const deck = paintings.map((p, idx) => ({ type:'painting', data:p, isMain: idx === 0 }));
  const main = paintings[0];
  if(main && (main.interior || main.video)) deck.push({ type:'interior', data:main });
  return deck;
}

function showGallery(paintings){
  applyFunnelCopy();
  results = buildDeck(paintings);
  current = 0;
  document.getElementById('galleryHeadline').textContent = headline();
  logEvent('gallery_view', { paintings_count: paintings.length, main_painting: paintings[0]?.id || '' });
  track.innerHTML = results.map((item, i) => slideHTML(item, i, results.length)).join('');

  track.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.nav;
      if(action === 'next') goTo(current + 1);
      else if(action === 'prev') goTo(current - 1);
      else finishViewing();
    });
  });

  track.scrollLeft = 0;
  document.getElementById('gallery').hidden = false;
  document.getElementById('showLink').hidden = false;
  updateControls();
  initMobilePosters();
  document.getElementById('gallery').scrollIntoView({behavior:'smooth'});
}

function finishViewing(){
  logEvent('finish_view');
  applyFunnelCopy();
  ['closing','proof','about','endCta','siteFooter'].forEach(id => document.getElementById(id).hidden = false);
  showTryOn();
  topProgressFill.style.width = '100%';
  document.getElementById('closing').scrollIntoView({behavior:'smooth'});
}

function updateControls(){
  const total = results.length;
  topProgressFill.style.width = (40 + ((current+1)/total)*60) + '%';
  if(CONFIG.CONTACT_FORM_ENABLED !== false && !popupShown && current >= 1 && !document.getElementById('gallery').hidden){
    popupShown = true;
    logEvent('popup_shown');
    setTimeout(()=>{ document.getElementById('savePopup').classList.add('show'); }, 600);
  }
}
function goTo(i){ current = Math.max(0, Math.min(results.length-1, i)); track.scrollTo({left: current*track.clientWidth, behavior:'smooth'}); updateControls(); }

let scrollTimeout;
track.addEventListener('scroll', ()=>{
  clearTimeout(scrollTimeout);
  scrollTimeout = setTimeout(()=>{
    const idx = Math.round(track.scrollLeft / track.clientWidth);
    current = Math.max(0, Math.min(results.length-1, idx));
    updateControls();
  }, 100);
});
document.addEventListener('keydown', (e)=>{
  if(document.getElementById('gallery').hidden) return;
  if(e.key === 'ArrowRight') goTo(current+1);
  if(e.key === 'ArrowLeft') goTo(current-1);
});
document.getElementById('popupClose').addEventListener('click', ()=> document.getElementById('savePopup').classList.remove('show'));

function initMobilePosters(){
  if(!window.matchMedia('(max-width:860px)').matches) return;
  document.querySelectorAll('video[data-poster]').forEach(v => {
    const src = v.getAttribute('data-poster');
    if(src && !v.getAttribute('poster')){ v.setAttribute('poster', src); }
  });
}

function isValidEmail(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

document.getElementById('popupSubmit').addEventListener('click', ()=>{
  const contactInput = document.getElementById('popupContact');
  const errorEl = document.getElementById('popupError');
  const contact = contactInput.value.trim();

  if(contact === ''){
    errorEl.hidden = false;
    contactInput.focus();
    return;
  }
  errorEl.hidden = true;
  const consentBox = document.getElementById('popupConsent'), consentErr = document.getElementById('popupConsentError');
  if(!consentBox.checked){ consentErr.hidden = false; consentBox.focus(); return; }
  consentErr.hidden = true;
  const isEmail = isValidEmail(contact);
  const email = isEmail ? contact : '';
  const telegram = isEmail ? '' : contact;
  logEvent('popup_submit', { email, telegram });

  document.getElementById('popupForm').hidden = true;
  document.getElementById('popupSuccess').hidden = false;
});

document.addEventListener('click', (e)=>{
  const cta = e.target.closest('.slide-cta, .closing a.btn, .about-text a.btn, .slide-nav-btn.finish');
  if(cta && cta.tagName === 'A' && cta.href && cta.href.includes('wa.me')){
    logEvent('cta_click', { context: cta.closest('.slide') ? 'painting' : 'section' });
  }
});

(function initLightbox(){
  const overlay = document.getElementById('lightboxOverlay');
  const img = document.getElementById('lightboxImg');
  const closeBtn = document.getElementById('lightboxClose');
  const hint = document.getElementById('lightboxHint');

  function openLightbox(src, alt){
    img.src = src;
    img.alt = alt || '';
    img.classList.remove('zoomed');
    overlay.classList.add('show');
    closeBtn.hidden = false;
    hint.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeLightbox(){
    overlay.classList.remove('show');
    closeBtn.hidden = true;
    hint.hidden = true;
    document.body.style.overflow = '';
    setTimeout(()=>{ img.src=''; }, 350);
  }

  document.addEventListener('click', (e)=>{
    const target = e.target.closest('[data-lightbox]');
    if(target){
      e.preventDefault();
      e.stopPropagation();
      openLightbox(target.dataset.lightbox, target.dataset.lightboxAlt);
    }
  });

  img.addEventListener('click', ()=> img.classList.toggle('zoomed'));
  closeBtn.addEventListener('click', closeLightbox);
  overlay.addEventListener('click', (e)=>{ if(e.target === overlay) closeLightbox(); });
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && overlay.classList.contains('show')) closeLightbox(); });
})();


/* Документы: политика и отдельное согласие открываются в окне по любой ссылке с data-doc */
const DOC_OVERLAYS = { policy:'policyOverlay', consent:'consentOverlay' };
function openDoc(name){
  const ov = document.getElementById(DOC_OVERLAYS[name]); if(!ov) return;
  ov.hidden = false;
  const modal = ov.querySelector('.policy-modal'); if(modal) modal.scrollTop = 0;
  const close = ov.querySelector('.close-x'); if(close) close.focus({preventScroll:true});
}
function closeDocs(){ Object.values(DOC_OVERLAYS).forEach(id => { document.getElementById(id).hidden = true; }); }
document.addEventListener('click', e => {
  const link = e.target.closest('[data-doc]');
  if(link){ e.preventDefault(); openDoc(link.dataset.doc); return; }
  if(e.target.closest('.policy-modal .close-x') || e.target.classList.contains('policy-overlay')) closeDocs();
});
document.addEventListener('keydown', e => { if(e.key === 'Escape') closeDocs(); });

function playBootTitle(){
  const el = document.getElementById('bootTitle');
  const text = 'GALIEVA PRIVÉ';
  el.innerHTML = '';
  text.split('').forEach((ch, i) => {
    const span = document.createElement('span');
    span.textContent = ch === ' ' ? '\u00A0' : ch;
    span.style.animationDelay = (i * 10) + 'ms';
    el.appendChild(span);
  });
}

(function initSite(){
  const boot = document.getElementById('bootLoader');
  playBootTitle();

  /* 1. сразу показываем сайт: данные из кэша/запасные, кнопки живые */
  setData(readDataCache() || { paintings:FALLBACK_PAINTINGS, matrix:FALLBACK_MATRIX, settings:FALLBACK_SETTINGS });
  applySettingsToDOM();
  applyStaticCopy();
  document.getElementById('quizBtn').disabled = false;
  document.getElementById('skipBtn').disabled = false;
  setTimeout(() => { boot.classList.add('hide'); setTimeout(() => boot.remove(), 350); }, 140);
  logEvent('site_ready');

  /* 2. в фоне: свежие данные */
  const before = dataSignature();
  fetchFreshData().then(data => {
    writeDataCache(data);
    setData(data);
    logEvent('data_loaded', { paintings_count: PAINTINGS.length });
    if(dataSignature() !== before){ applySettingsToDOM(); applyStaticCopy(); refreshVisibleViews(); }
  }).catch(err => {
    console.warn('Fallback:', err);
    logEvent('data_fallback', { error: String(err) });
  });
})();

/* Футер: «Собрание» ведёт к показу или каталогу, а если ничего не открыто — открывает каталог */
(function(){
  const link = document.querySelector('.footer-col a[href="#gallery"]');
  if(!link) return;
  link.addEventListener('click', e => {
    e.preventDefault();
    const gal = document.getElementById('gallery'), cat = document.getElementById('catalog');
    if(!gal.hidden) gal.scrollIntoView({behavior:'smooth'});
    else if(!cat.hidden) cat.scrollIntoView({behavior:'smooth'});
    else enterCatalog();
  });
})();
