/* Единое место для адресов и констант.
   Когда узнаем, что скрипты — один и тот же, ADMIN_API_URL приравняем к API_URL. */
const CONFIG = {
  API_URL:       'https://script.google.com/macros/s/AKfycbxuFPlaqfYrSYzJkDkp1-d53scp___5s6w-Hkup5cOlzDwcpaVq4JAhVnXGIeBSwFvCWg/exec', // сайт читает данные
  ADMIN_API_URL: 'https://script.google.com/macros/s/AKfycbzaQYL5_zH3mwT-Xh4s21gTJ7whVD68rQP3DPa7s-1MtE5HULz8KKATLuiH1jGnfh3Svw/exec', // админка (пока другой адрес!)
  TRACK_URL:     'https://script.google.com/macros/s/AKfycbwGXw7U8wXwZBPds6JNHRmxBQZ82QWckYC4qV9LuwUVo69ea92cPpy6Uy2bwtB6Hrjx5A/exec', // трекер событий
  WA_BASE:       'https://wa.me/79128963042?text=',
  LOADING_MS: 1500,   // экран «подбираю» (по нажатию можно пропустить)
  WELCOME_MS: 2000,   // экран «готово» (по нажатию можно пропустить)
  /* Для каких сочетаний «настроение|пространство» подходит работа (фильтры каталога и добор работ в квизе).
     Если id указан здесь — берётся ТОЛЬКО этот список. Если нет — работа берётся из матрицы подбора.
     mood: light|dark;  space: home (дом) | office (офис) | salon (салон/ресторан) */
  TAGS: {
    art1:  ['light|salon', 'light|home'],                 // Поэзия цветов
    art3:  ['dark|office', 'dark|salon'],                 // Созвездие пионов
    art4:  ['light|home', 'light|salon', 'light|office'], // Зефирное небо
    art5:  ['dark|home', 'dark|office'],                  // Море облаков
    art6:  ['light|home'],
    art7:  ['light|home', 'light|salon'],
    art8:  ['light|home', 'light|salon'],
    art9:  ['light|home'],
    art10: ['dark|office']
  },
  METRIKA_ID: 111783160,            // Яндекс.Метрика; запускается только после согласия (0 — выключить совсем)
  ANALYTICS_REQUIRES_CONSENT: true, // true: Метрика и статистика посещений — только после «Принять». false: как раньше, сразу
  CONSENT_MONTHS: 12,               // как долго помним выбор в cookie-баннере
  CONTACT_FORM_ENABLED: true,       // окно «Сохранить подборку?» с формой контакта (false — не показывать совсем)
  QUIZ_SUPPORTS: 4,   // максимум дополнительных работ в квизе (если подходящих меньше — покажем меньше)
  NOT_MAIN_IDS: ['art6','art7','art8','art9','art10'],   // эти работы никогда не бывают главной в квизе (нет интерьера и видео)
  WIDE_IDS:      ['art5']   // широкие картины — рамка выше обычной
};
