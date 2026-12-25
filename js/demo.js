// Демо-данные: детерминированно генерируют набор JSON-файлов, имитирующих экспорт TikTok за 2026 год.
// Прогоняются через тот же парсер и статистику, что и реальные файлы.

const CREATORS = {
  food: ['recepty_na_kazhdyi_den', 'shef_ivan', 'pasta_po_domashnemu', 'vypechka_utrom', 'vkusno_i_prosto', 'kofe_i_zavtraki'],
  pets: ['kotik_barsik', 'puppy_daily', 'zoo_life', 'kotenok_v_trende', 'lapa_i_hvost', 'krolik_pushistik'],
  humor: ['meme.koroleva', 'pryanik_tv', 'smeh_do_slez', 'memnyi_sklad', 'situacii_iz_zhizni', 'tiktok_podborka'],
  games: ['igraem_do_utra', 'minecraft_ru', 'standoff_momenty', 'kibersport_daily', 'pro_gaming', 'fortnite_klipy'],
  music: ['dance_with_me', 'muzyka_v_kazhdyi_den', 'tancy_online', 'slowed_reverb', 'gitary_i_golosa'],
  sport: ['trenirovka_15_min', 'fitnes_doma', 'gym_motivation', 'futbol_klipy', 'yoga_utra'],
  beauty: ['makeup_po_shagam', 'grwm_daily', 'obraz_na_den', 'uhod_za_kozhey', 'stilnyi_garderob'],
  tech: ['ai_novosti', 'gadzhety_obzor', 'kak_sobrat_pk', 'telefon_obzor', 'kody_i_prilozheniya'],
  movie: ['kino_na_vecher', 'anime_momenty', 'serialy_podborka', 'kadry_iz_filmov'],
  travel: ['goroda_i_strany', 'more_i_plyazhi', 'gory_zovut', 'vlogi_iz_poezdok'],
  lifehack: ['lainfaki_kazhdyi_den', 'ucheba_i_eksameny', 'poleznye_sovety', 'kak_vse_uspet'],
  auto: ['avto_mir', 'drifting_clips', 'tuning_life', 'electro_cars'],
};

const TITLES = {
  food: [
    'Паста карбонара за 15 минут — рецепт, который спасает вечер #рецепт #паста #ужин',
    'Ленивые хачапури на сковороде #рецепт #выпечка #завтрак',
    'Шоколадный торт без духовки #десерт #торт #рецепт',
    'Салат, который просят все гости #рецепт #салат #ужин',
    'Кофе как в кофейне: 3 способа #кофе #рецепт #утро',
    'Пицца на тонком тесте за 20 минут #пицца #рецепт #ужин',
    'Десерт из трёх ингредиентов #десерт #рецепт #сладкое',
  ],
  pets: [
    'Кот украл еду со стола и не жалеет об этом #коты #животные #смешное',
    'Щенок впервые увидел снег ❄️ #собаки #животные #зима',
    'Котятки устроили забег по квартире #котята #коты #милота',
    'Попугай повторяет за хозяином #птицы #животные #приколы',
    'Кошка заняла место в коробке #кошки #животные #смешное',
    'Собака встречает хозяина с работы #собаки #животные #доброе',
    'Кролик и его любимая морковка #кролик #животные #милота',
  ],
  humor: [
    'Мемы, которые описывают мою неделю #мемы #юмор #приколы',
    'Приколы с озвучкой, которые нельзя смотреть без звука #приколы #смешное #мемы',
    'Ситуации из жизни, знакомые каждому #юмор #жизненно #мемы',
    'Шутки, которые заходят только с первого раза #шутки #юмор #мемы',
    'Пранк над другом, который зашёл слишком далеко #пранк #юмор #приколы',
    'Смешные мемы для настроения на весь день #мемы #смешное #позитив',
    'Комедия в одном видео #комедия #юмор #мемы',
  ],
  games: [
    'Невозможный клатч в шутере — реакция команды #игры #геймплей #клатч',
    'Строим дом мечты в майнкрафт #майнкрафт #игры #стройка',
    'Смешные моменты с турнира #киберспорт #игры #геймплей',
    'Гайд для новичков: как быстро прокачаться #игры #гайд #геймплей',
    'Лучшие моменты недели в Fortnite #fortnite #игры #геймплей',
    'Игра, в которую залипаешь на всю ночь #игры #обзор #геймплей',
    'Топ-5 игр, которые стоит попробовать #игры #топ #геймплей',
  ],
  music: [
    'Тренд, который танцует весь TikTok #танцы #тренд #музыка',
    'Угадай песню по первой секунде #музыка #песни #викторина',
    'Гитарный кавер на хит #кавер #музыка #гитара',
    'Slowed-версия, от которой мурашки #музыка #slowed #трек',
    'Новый танец — повторяй за нами #танцы #тренд #хореография',
    'Плейлист для продуктивного дня #музыка #плейлист #треки',
    'Ремикс, который звучит лучше оригинала #музыка #remix #трек',
  ],
  sport: [
    'Тренировка на 15 минут без инвентаря #спорт #тренировка #фитнес',
    'Утренняя растяжка для бодрости #йога #растяжка #спорт',
    'Лучшие голы недели #футбол #спорт #голы',
    'Сколько нужно бегать, чтобы быть в форме #бег #спорт #фитнес',
    'Три упражнения для красивого пресса #пресс #тренировка #фитнес',
    'Мотивация для тех, кто пропустил тренировку #спорт #мотивация #фитнес',
    'Разминка перед силовой #разминка #спорт #тренировка',
  ],
  beauty: [
    'Макияж за 5 минут: образ на каждый день #макияж #образ #бьюти',
    'Собираюсь в университет: GRWM #grwm #стиль #образ',
    'Уход за кожей зимой: 3 шага #уход #skincare #бьюти',
    'Трендовый макияж с блестками #макияж #тренд #бьюти',
    'Капсульный гардероб на осень #стиль #одежда #гардероб',
    'Маникюр, который продержится три недели #маникюр #уход #бьюти',
    'Укладка, которая экономит 10 минут утром #стиль #прическа #бьюти',
  ],
  tech: [
    'Айфон против андроида: честный обзор #технологии #android #iphone',
    'Собрал ПК мечты за вечер #сборка #технологии #пк',
    'Нейросеть нарисовала мой портрет #нейросеть #технологии #ии',
    'Приложение, которое экономит час в день #технологии #приложение #лайфхак',
    'Ноутбук для учёбы: на что смотреть #технологии #ноутбук #обзор',
    'Умный гаджет, который удивил #технологии #гаджет #обзор',
    'Пишу код с помощью ИИ: эксперимент #технологии #программирование #ии',
  ],
  movie: [
    '5 фильмов на вечер, которые стоит посмотреть #кино #фильмы #подборка',
    'Лучшие моменты из аниме #аниме #кино #моменты',
    'Сериал, который затянет на выходные #сериал #кино #сериалы',
    'Фильм, который меняет взгляд на всё #кино #фильмы #рецензия',
    'Трейлер, который все ждали #кино #трейлер #премьера',
    'Аниме, с которого стоит начать #аниме #кино #топ',
    'Сцена, которую невозможно забыть #кино #фильм #эпизод',
  ],
  travel: [
    'Город, в который хочется вернуться #путешествия #город #влог',
    'Море, солнце и полный дзен #море #путешествия #пляж',
    'Горы на рассвете — это стоит увидеть #горы #путешествия #рассвет',
    'Отель, в который хочется заселиться навсегда #отель #путешествия #отпуск',
    'Остров без интернета: честный влог #остров #путешествия #влог',
    'Билеты в отпуск: когда покупать #путешествия #билеты #советы',
    'Страна, которая удивила больше всех #путешествия #страны #влог',
  ],
  lifehack: [
    'Лайфхак, который экономит час каждый день #лайфхак #советы #жизнь',
    'Как выучить всё за ночь перед экзаменом #учёба #экзамен #советы',
    '3 привычки для продуктивного утра #советы #продуктивность #лайфхак',
    'Урок, который пригодится всем #учёба #урок #лайфхак',
    'Как всё успевать и не выгорать #советы #продуктивность #лайфхак',
    'Факт, который меня удивил #факты #учёба #лайфхак',
    'Гайд по конспектам: метод, который работает #учёба #гайд #советы',
  ],
  auto: [
    'Звук этого двигателя — отдельный вид искусства #авто #машины #звук',
    'Дрифт на закате #дрифт #авто #тачки',
    'Тесла против бензинового монстра #tesla #авто #обзор',
    'Тюнинг своими руками: до и после #тюнинг #авто #машины',
    'Машина мечты за разумные деньги #авто #машины #обзор',
    'Электрокар в зимний мороз: честный тест #авто #электрокар #тест',
    'Дрифт-заезд, который вышел из-под контроля #дрифт #авто #тачки',
  ],
};

const STAR_POWER = {
  'meme.koroleva': 7, 'recepty_na_kazhdyi_den': 6.5, 'kotik_barsik': 6.5, 'igraem_do_utra': 5.5,
  'dance_with_me': 5.5, 'situacii_iz_zhizni': 4.5, 'drifting_clips': 4.5, 'makeup_po_shagam': 4.5,
  'ai_novosti': 4.5, 'kino_na_vecher': 4.5, 'trenirovka_15_min': 4, 'goroda_i_strany': 4,
  'lainfaki_kazhdyi_den': 4, 'avto_mir': 4, 'pryanik_tv': 4, 'pasta_po_domashnemu': 3.5,
  'puppy_daily': 3.5, 'slowed_reverb': 3.5, 'serialy_podborka': 3.5, 'kofe_i_zavtraki': 3,
};

const COMMON_SEARCHES = [
  ['рецепт пасты', 13], ['смешные коты', 12], ['тренировка на 15 минут', 11], ['что посмотреть вечером', 10],
  ['как выучить всё за ночь', 9], ['тренды тиктока', 8], ['музыка для тренировки', 8],
  ['рецепт торта без выпечки', 7], ['лайфхаки для учёбы', 7], ['обои на телефон', 6],
  ['майнкрафт сборки', 6], ['прически на каждый день', 5],
];

const UNIQUE_SEARCHES = [
  'почему кошки боятся огурцов', 'как перестать откладывать дела на потом',
  'что приготовить из курицы и риса', 'лучшие сериалы 2026', 'упражнения для осанки',
  'как быстро выучить английский', 'что подарить другу на день рождения',
  'рецепт домашнего лимонада', 'как настроить микрофон для стрима', 'идеи для осеннего гардероба',
  'сколько нужно спать взрослому', 'как сделать скриншот на айфоне', 'что почитать в отпуске',
  'рецепт сырников как в детстве', 'растяжка для начинающих', 'как выбрать первый автомобиль',
];

const COMMENTS = [
  'Это шедевр 😂😂😂', 'Не могу остановиться пересматривать 🔥', 'Кто в 2026 смотрит? ❤️', 'Топ, в избранное 👍',
  'Вот это поворот 💀', 'Как же это жизненно 😭', 'Ну наконец-то нормальный рецепт 😍', 'Спасибо, очень вовремя 🙏',
  'Ору с этой озвучки 😂🔥', 'Можно продолжение? 👏', 'Это лучшее за неделю ❤️', 'Ааа, хочу так же 😍',
  'Почему это так смешно 💀💀', 'Спасибо, попробую сегодня 🔥', 'Красота какая 😍✨', 'Где это снять? 😍',
  'Комментарий для алгоритма 🚀', 'Пересматриваю десятый раз 😂', 'Полезно, не то что некоторые 👏', 'Вот это уровень 🔥🔥',
  'Мой кот делает так же 😂', 'В избранное — однозначно ❤️', 'Песня огонь 🔥🎵', 'Хахаха, это про меня 😭',
  'Лучший видос за день 👏', 'Подписка после первого видео ❤️',
];

const SHARE_METHODS = [
  ['chat', 0.34], ['telegram', 0.20], ['copy', 0.14], ['whatsapp', 0.12], ['instagram', 0.07],
  ['vk', 0.06], ['more', 0.04], ['chat_head', 0.03],
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad(n, w = 2) {
  return String(n).padStart(w, '0');
}

/** Date (локальные компоненты) -> строка в формате TikTok UTC */
function toTikTokUTC(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function weightedPick(rng, items, weightOf) {
  let sum = 0;
  for (const it of items) sum += weightOf(it);
  let r = rng() * sum;
  for (const it of items) {
    r -= weightOf(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

function pickShareMethod(rng) {
  let r = rng();
  for (const [m, p] of SHARE_METHODS) {
    r -= p;
    if (r <= 0) return m;
  }
  return 'chat';
}

/**
 * Генерирует демо-экспорт: список JSON-файлов, как в настоящем архиве TikTok.
 * @returns {{name: string, text: string}[]}
 */
export function buildDemoFiles() {
  const rng = mulberry32(20260101);
  const YEAR = 2026;
  const DAYS = 359; // 1 января — 25 декабря 2026

  // Каталог видео
  const creators = [];
  const videos = [];
  const titlesByCat = TITLES;
  for (const [cat, handles] of Object.entries(CREATORS)) {
    for (const handle of handles) {
      const c = { handle, cat, weight: STAR_POWER[handle] || 2, videos: [] };
      for (let j = 0; j < 12; j++) {
        const title = titlesByCat[cat][(j + creators.length) % titlesByCat[cat].length];
        const id = '73' + String(videos.length + 1).padStart(17, '0');
        const viral = j < 2 ? 2 + rng() * 3.5 : 0.5 + rng() * 1.8;
        const v = {
          id, title, cat, creator: handle,
          link: `https://www.tiktok.com/@${handle}/video/${id}`,
          weight: viral,
        };
        videos.push(v);
        c.videos.push(v);
      }
      creators.push(c);
    }
  }

  const pickCreator = () => weightedPick(rng, creators, (c) => c.weight);
  const pickVideo = (c) => weightedPick(rng, c.videos, (v) => v.weight);

  // Просмотры
  const monthFactor = [1.0, 0.92, 1.06, 0.96, 1.16, 1.02, 0.88, 0.96, 1.08, 0.82, 1.0, 1.22];
  const weekdayFactor = [0.9, 0.95, 1.0, 1.0, 1.06, 1.2, 1.15]; // Пн..Вс
  const watches = [];

  for (let day = 0; day < DAYS; day++) {
    const date = new Date(YEAR, 0, 1 + day);
    const month = date.getMonth();
    const wd = (date.getDay() + 6) % 7;
    const factor = monthFactor[month] * weekdayFactor[wd];
    // Количество сессий за день
    let sessions = 0;
    const rSess = rng();
    if (rSess < 0.12 * factor) sessions = 0;
    else if (rSess < 0.72) sessions = 1;
    else if (rSess < 0.93) sessions = 2;
    else sessions = 3;

    for (let s = 0; s < sessions; s++) {
      const rHour = rng();
      let hour;
      const rNight = rng();
      if (rHour < 0.2) hour = rNight < 0.75 ? Math.floor(rng() * 2) : 2 + Math.floor(rng() * 3); // 00–01 и реже 02–04
      else if (rHour < 0.32) hour = 7 + Math.floor(rng() * 5); // 07–11
      else if (rHour < 0.56) hour = 12 + Math.floor(rng() * 6); // 12–17
      else hour = 18 + Math.floor(rng() * 6); // 18–23
      const startMin = Math.floor(rng() * 60);
      let ts = new Date(YEAR, month, date.getDate(), hour, startMin, Math.floor(rng() * 60)).getTime();
      let count = 4 + Math.floor(rng() * 11); // 4–14
      if (rng() < 0.09 * factor) count = Math.round(count * (2 + rng() * 1.4)); // залипательные сессии
      for (let k = 0; k < count; k++) {
        const c = pickCreator();
        const v = pickVideo(c);
        const d = new Date(ts);
        // Сессия, начатая вечером, может перевалить за полночь, но не за пределы года
        if (d.getFullYear() === YEAR) watches.push({ ts, video: v, creator: c.handle });
        ts += 14000 + Math.floor(rng() * 48000);
      }
    }
  }
  watches.sort((a, b) => a.ts - b.ts);

  // Уникальные ролики и лайки
  const byVideo = new Map();
  for (const w of watches) {
    if (!byVideo.has(w.video.id)) byVideo.set(w.video.id, []);
    byVideo.get(w.video.id).push(w);
  }
  const liked = [];
  const favorites = [];
  for (const [id, list] of byVideo) {
    const v = list[0].video;
    if (rng() < 0.62) {
      const at = list[Math.floor(rng() * list.length)].ts;
      const rec = { ts: at, video: v };
      liked.push(rec);
      if (rng() < 0.24) favorites.push({ ts: at, video: v });
    }
  }
  liked.sort((a, b) => a.ts - b.ts);
  favorites.sort((a, b) => a.ts - b.ts);

  // Поиски
  const searchPool = [];
  for (const [term, weight] of COMMON_SEARCHES) for (let i = 0; i < weight; i++) searchPool.push(term);
  const searches = [];
  {
    const totalSearches = 205;
    for (let i = 0; i < totalSearches; i++) {
      const term = rng() < 0.7
        ? searchPool[Math.floor(rng() * searchPool.length)]
        : UNIQUE_SEARCHES[Math.floor(rng() * UNIQUE_SEARCHES.length)];
      const day = Math.floor(rng() * DAYS);
      const rHour = rng();
      const hour = rHour < 0.22 ? Math.floor(rng() * 5) : 9 + Math.floor(rng() * 15);
      const d = new Date(YEAR, 0, 1 + day, hour, Math.floor(rng() * 60), Math.floor(rng() * 60));
      searches.push({ ts: d.getTime(), term });
    }
    searches.sort((a, b) => a.ts - b.ts);
  }

  // Комментарии
  const comments = [];
  {
    const totalComments = 74;
    for (let i = 0; i < totalComments; i++) {
      const w = watches[Math.floor(rng() * watches.length)];
      comments.push({ ts: w.ts + 5000 + Math.floor(rng() * 200000), text: COMMENTS[Math.floor(rng() * COMMENTS.length)] });
    }
    comments.sort((a, b) => a.ts - b.ts);
  }

  // Шаринги
  const shares = [];
  {
    const totalShares = 108;
    for (let i = 0; i < totalShares; i++) {
      const w = watches[Math.floor(rng() * watches.length)];
      shares.push({ ts: w.ts + 3000 + Math.floor(rng() * 120000), video: w.video, method: pickShareMethod(rng) });
    }
    shares.sort((a, b) => a.ts - b.ts);
  }

  const fmt = (ts) => toTikTokUTC(new Date(ts));

  const files = [
    {
      name: 'user_data.json',
      data: {
        'Profile And Settings': {
          'Profile Info': {
            ProfileMap: { userName: 'demo_user', displayName: 'Demo Recap' },
          },
        },
      },
    },
    {
      name: 'video_browsing_history.json',
      data: {
        'Your Activity': {
          'Watch History': {
            VideoList: watches.map((w) => ({ Date: fmt(w.ts), Link: w.video.link, Title: w.video.title })),
          },
        },
      },
    },
    {
      name: 'liked_videos.json',
      data: {
        'Likes and Favorites': {
          'Like List': {
            ItemFavoriteList: liked.map((l) => ({ Date: fmt(l.ts), Link: l.video.link, Title: l.video.title })),
          },
        },
      },
    },
    {
      name: 'favorites.json',
      data: {
        'Likes and Favorites': {
          'Favorite Videos': {
            FavoriteVideoList: favorites.map((l) => ({ Date: fmt(l.ts), Link: l.video.link, Title: l.video.title })),
          },
        },
      },
    },
    {
      name: 'searches.json',
      data: {
        'Your Activity': {
          Searches: { SearchList: searches.map((s) => ({ Date: fmt(s.ts), SearchTerm: s.term })) },
        },
      },
    },
    {
      name: 'comments.json',
      data: {
        Comment: {
          Comments: { CommentsList: comments.map((c) => ({ Date: fmt(c.ts), comment: c.text })) },
        },
      },
    },
    {
      name: 'shares.json',
      data: {
        'Your Activity': {
          'Share History': {
            ShareHistoryList: shares.map((s) => ({
              Date: fmt(s.ts),
              SharedContent: s.video.link,
              Link: s.video.link,
              Method: s.method,
            })),
          },
        },
      },
    },
  ];

  return files.map((f) => ({ name: f.name, text: JSON.stringify(f.data) }));
}
