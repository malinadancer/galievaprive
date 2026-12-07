/* Трекер: события → Google Таблица. Названия прежние, добавлены новые события и поле funnel. */
const GOOGLE_SHEET_ENDPOINT = CONFIG.TRACK_URL;

/* Идентификатор сеанса и UTM-метки пишутся в браузер (sessionStorage) только после согласия на аналитику */
let _sid = null;
function sessionId(){
  if(!_sid && Consent.allows()){ try{ _sid = sessionStorage.getItem('gp_session'); }catch(e){} }
  if(!_sid) _sid = 'S-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,8);
  if(Consent.allows()){ try{ sessionStorage.setItem('gp_session', _sid); }catch(e){} }
  return _sid;
}
function getUtm(){
  const params = new URLSearchParams(window.location.search);
  const fromUrl = { source: params.get('utm_source') || '', medium: params.get('utm_medium') || '', campaign: params.get('utm_campaign') || '' };
  const has = fromUrl.source || fromUrl.medium || fromUrl.campaign;
  if(has){ if(Consent.allows()){ try{ sessionStorage.setItem('gp_utm', JSON.stringify(fromUrl)); }catch(e){} } return fromUrl; }
  if(Consent.allows()){ try{ const saved = JSON.parse(sessionStorage.getItem('gp_utm')); if(saved) return saved; }catch(e){} }
  return fromUrl;
}
/* События, которые уходят и без согласия на аналитику: человек сам отправил форму (отдельное согласие в форме) */
const ALWAYS_SEND = ['popup_submit'];

const EVENT_LABELS_RU = {
  quiz_start: 'Начал квиз',
  quiz_skip: 'Пропустил квиз (смотреть всё)',
  quiz_answer: 'Ответил на вопрос',
  quiz_complete: 'Завершил квиз',
  loading_shown: 'Экран загрузки',
  welcome_shown: 'Экран признания',
  gallery_view: 'Открылся показ',
  cta_click: 'Клик «Спросить про эту работу»',
  finish_view: 'Нажал «Хочу свою подборку»',
  popup_shown: 'Увидел форму контакта',
  popup_submit: 'Оставил контакт',
  data_loaded: 'Данные из таблицы загружены',
  data_fallback: 'Fallback — локальные данные',
  catalog_open: 'Открыл каталог',
  catalog_filter: 'Фильтр в каталоге',
  catalog_pick: 'Открыл работу из каталога',
  quiz_from_catalog: 'Из каталога → «Подобрать под себя»',
  catalog_from_show: 'Из показа → «Все работы — в нашем собрании»',
  end_cta_click: 'Клик «Начать диалог» в конце страницы',
  tryon_upload: 'Загрузил фото интерьера',
  tryon_pick: 'Примерил работу в интерьере',
  tryon_save: 'Сохранил изображение примерки',
  catalog_scroll: 'Прокрутил главную → каталог',
  catalog_from_quiz: 'Из квиза → «Все работы»'
};
const MOOD_LABELS_RU = { light:'Светлое', dark:'Тёмное' };
const SPACE_LABELS_RU = { home:'Дом', office:'Офис', salon:'Салон/ресторан' };
const WHOM_LABELS_RU = { self:'Себе', gift:'В подарок' };
const QUESTION_LABELS_RU = { mood:'Выбор картины', space:'Пространство', whom:'Для кого', filter_mood:'Фильтр: настроение', filter_space:'Фильтр: пространство' };
const FUNNEL_LABELS_RU = { quiz:'Квиз', catalog:'Каталог' };
function paintingTitle(id){
  const p = (typeof PAINTINGS !== 'undefined' ? PAINTINGS : []).find(x => x.id === id);
  return p ? String(p.title || '').replace(/[«»]/g,'') : id;
}
const CONTEXT_LABELS_RU = { painting:'у картины', section:'в общем блоке' };

function ru(dict, value){ return value ? (dict[value] || value) : ''; }

function logEvent(eventName, extra){
  extra = extra || {};
  const utm = getUtm();
  const payload = {
    event: EVENT_LABELS_RU[eventName] || eventName,
    session: sessionId(),
    utm_source: utm.source,
    utm_medium: utm.medium,
    utm_campaign: utm.campaign,
    mood: ru(MOOD_LABELS_RU, state.mood),
    space: ru(SPACE_LABELS_RU, state.space),
    whom: ru(WHOM_LABELS_RU, state.whom),
    page: window.location.href,
    funnel: FUNNEL_LABELS_RU[state.funnel] || '',
    timestamp: new Date().toISOString()
  };
  if(extra.question) payload.question = ru(QUESTION_LABELS_RU, extra.question);
  if(extra.value){
    const dict = { mood:MOOD_LABELS_RU, space:SPACE_LABELS_RU, whom:WHOM_LABELS_RU, filter_mood:MOOD_LABELS_RU, filter_space:SPACE_LABELS_RU }[extra.question] || {};
    payload.value = ru(dict, extra.value);
  }
  if(extra.context) payload.context = ru(CONTEXT_LABELS_RU, extra.context);
  if(extra.paintings_count !== undefined) payload.paintings_count = extra.paintings_count;
  if(extra.main_painting) payload.main_painting = paintingTitle(extra.main_painting);
  if(extra.email) payload.email = extra.email;
  if(extra.telegram) payload.telegram = extra.telegram;
  if(extra.error) payload.error = extra.error;

  if(!Consent.allows() && !ALWAYS_SEND.includes(eventName)){
    if(Consent.get() === null) Consent.hold(payload);   // решение ещё не принято — ждём в памяти
    return;                                             // отказ — не отправляем
  }
  sendTrack(payload);
}

function sendTrack(payload){
  if(!GOOGLE_SHEET_ENDPOINT) return;
  fetch(GOOGLE_SHEET_ENDPOINT, {
    method: 'POST', mode: 'no-cors',
    headers: {'Content-Type':'text/plain'},
    body: JSON.stringify(payload)
  }).catch(e => console.error('track:', e));
}
Consent.setSender(sendTrack);

