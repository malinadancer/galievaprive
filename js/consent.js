/* Согласие на аналитику (cookie-баннер).
   Без «Принять» НЕ запускаются: Яндекс.Метрика (cookie, Вебвизор) и собственная статистика посещений.
   Необходимое для работы сайта (запоминание выбора, кэш содержимого) работает без согласия.
   Выбор хранится CONFIG.CONSENT_MONTHS месяцев; изменить его можно ссылкой «Настройки cookie» в подвале. */
const Consent = (function(){
  const KEY = 'cookieConsent', TS = 'cookieConsentAt';
  const maxAge = (CONFIG.CONSENT_MONTHS || 12) * 30 * 24 * 3600 * 1000;
  const queue = [];                       // события, накопленные до решения
  let value = read();                     // 'accepted' | 'declined' | null

  function read(){
    try{
      const v = localStorage.getItem(KEY);
      if(v !== 'accepted' && v !== 'declined') return null;
      const at = +localStorage.getItem(TS) || 0;           // 0 = старое согласие без даты — действует
      if(at && Date.now() - at > maxAge) return null;      // срок вышел — спросим снова
      return v;
    }catch(e){ return null; }
  }
  function write(v){ try{ localStorage.setItem(KEY, v); localStorage.setItem(TS, String(Date.now())); }catch(e){} }

  const requires = () => CONFIG.ANALYTICS_REQUIRES_CONSENT !== false;
  const allows = () => !requires() || value === 'accepted';

  /* ---------- Яндекс.Метрика: подключается только после согласия ---------- */
  function loadMetrika(){
    const id = CONFIG.METRIKA_ID;
    if(!id || window.__metrikaLoaded) { if(id) window['disableYaCounter' + id] = false; return; }
    window.__metrikaLoaded = true;
    window['disableYaCounter' + id] = false;
    window.dataLayer = window.dataLayer || [];
    (function(m,e,t,r,i,k,a){
      m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)}; m[i].l=1*new Date();
      for(var j=0;j<document.scripts.length;j++){ if(document.scripts[j].src===r) return; }
      k=e.createElement(t); a=e.getElementsByTagName(t)[0]; k.async=1; k.src=r; a.parentNode.insertBefore(k,a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=' + id, 'ym');
    window.ym(id, 'init', { ssr:true, webvisor:true, clickmap:true, ecommerce:'dataLayer', referrer:document.referrer, url:location.href, accurateTrackBounce:true, trackLinks:true });
  }
  function stopMetrika(){
    const id = CONFIG.METRIKA_ID; if(!id) return;
    window['disableYaCounter' + id] = true;                 // счётчик перестаёт считать
    try{                                                    // и убираем его cookie (_ym…)
      const host = location.hostname.split('.');
      document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => n.indexOf('_ym') === 0).forEach(n => {
        for(let i = 0; i < host.length; i++){
          const d = host.slice(i).join('.');
          document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=' + d;
          document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=.' + d;
        }
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      });
    }catch(e){}
  }

  /* ---------- баннер ---------- */
  const banner = document.getElementById('cookieBanner');
  const root = document.documentElement;
  function syncHeight(){ root.style.setProperty('--cookie-h', banner.hidden ? '0px' : banner.offsetHeight + 'px'); }
  function showBanner(focus){ banner.hidden = false; syncHeight(); if(focus){ const b = document.getElementById('cookieAccept'); if(b) b.focus({preventScroll:true}); } }
  function hideBanner(){ banner.hidden = true; syncHeight(); }
  window.addEventListener('resize', syncHeight);
  if(window.ResizeObserver) new ResizeObserver(syncHeight).observe(banner);

  function apply(v){
    value = v; write(v);
    if(v === 'accepted'){ loadMetrika(); if(typeof sessionId === 'function'){ sessionId(); getUtm(); } flush(); }
    else { queue.length = 0; stopMetrika(); try{ sessionStorage.removeItem('gp_session'); sessionStorage.removeItem('gp_utm'); }catch(e){} }
    hideBanner();
  }

  /* ---------- события до решения ждут в памяти и уходят только после «Принять» ---------- */
  let sender = null;
  function flush(){ if(sender){ queue.splice(0).forEach(p => sender(p)); } }
  function hold(payload){ if(queue.length < 300) queue.push(payload); }
  function setSender(fn){ sender = fn; }

  /* ---------- запуск ---------- */
  if(!requires()) loadMetrika();
  else if(value === 'accepted') loadMetrika();
  else if(value === null) showBanner();

  document.getElementById('cookieAccept').addEventListener('click', () => apply('accepted'));
  document.getElementById('cookieDecline').addEventListener('click', () => apply('declined'));
  document.querySelectorAll('[data-cookie-settings]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); showBanner(true); }));

  return { allows, requires, hold, setSender, get: () => value };
})();
