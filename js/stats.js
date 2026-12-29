// Подсчёт статистики recap за выбранный год. Чистые функции — легко тестировать.

import { fmtNum, pluralize, pad2, truncate, dateKey, hhmm, safeTikTokUrl } from './format.js';

export const DAY_MS = 86400000;
const SESSION_GAP_SEC = 30 * 60;

export const SHARE_METHOD_LABELS = {
  chat_head: 'В чаты TikTok',
  chat: 'В личные сообщения',
  chat_list: 'В диалоги',
  copy: 'Скопировано ссылкой',
  copy_link: 'Скопировано ссылкой',
  more: 'В другое приложение',
  telegram: 'В Telegram',
  whatsapp: 'В WhatsApp',
  whatsapp_status: 'В статус WhatsApp',
  instagram: 'В Instagram',
  instagram_story: 'В Stories Instagram',
  facebook: 'В Facebook',
  vk: 'Во «ВКонтакте»',
  sms: 'По SMS',
  save: 'Сохранено видео',
  repost: 'Репост',
  embed: 'Встроено',
};

export const CATEGORIES = [
  {
    id: 'food', name: 'Еда и рецепты', emoji: '🍜',
    stems: ['рецепт', 'готов', 'еда', 'вкусн', 'выпечк', 'десерт', 'торт', 'пицц', 'паст', 'салат', 'завтрак', 'ужин', 'обед', 'кофе', 'recipe', 'food', 'cook', 'baking', 'dessert', 'pizza', 'pasta', 'snack', 'meal', 'бургер'],
  },
  {
    id: 'pets', name: 'Животные', emoji: '🐾',
    stems: ['кота', 'коту', 'коты', 'кот ', 'кот,', 'кот.', 'котик', 'котят', 'котён', 'кошк', 'кошек', 'кошеч', 'собак', 'щен', 'животн', 'попугай', 'cat ', 'cats', 'dog ', 'dogs', 'pet ', 'puppy', 'kitten', 'animal', 'звер'],
  },
  {
    id: 'games', name: 'Игры', emoji: '🎮',
    stems: ['игр', 'гейм', 'майнкрафт', 'роблокс', 'dota', 'дота', 'cs2', 'кс2', 'brawl', 'бравл', 'standoff', 'стандофф', 'фортнайт', 'fortnite', 'геншин', 'genshin', 'gta', 'гта', 'gameplay', 'геймплей', 'minecraft', 'roblox', 'valorant', 'валорант', 'киберспорт', 'шутер'],
  },
  {
    id: 'music', name: 'Музыка и танцы', emoji: '🎵',
    stems: ['music', 'песн', 'музык', 'dance', 'танц', 'remix', 'slowed', 'трек', 'кавер', 'beat', 'плейлист', 'playlist', 'гитар', 'sound'],
  },
  {
    id: 'sport', name: 'Спорт и ЗОЖ', emoji: '💪',
    stems: ['спорт', 'тренировк', 'workout', 'gym', 'фитнес', 'футбол', 'йог', 'растяжк', 'бегать', 'бегом', 'бегун', 'отжим', 'пресс', 'качалк', 'sport', 'football', 'soccer', 'fitness', 'stretch'],
  },
  {
    id: 'beauty', name: 'Красота и стиль', emoji: '💄',
    stems: ['макияж', 'makeup', 'grwm', 'образ ', 'образы', 'стил', 'outfit', 'fashion', 'причёс', 'причес', 'уход', 'skincare', 'маникюр', 'бров', 'ресниц', 'одежд', 'гардероб', 'бьюти', 'beauty', 'мода', 'модн'],
  },
  {
    id: 'tech', name: 'Технологии', emoji: '💻',
    stems: ['технолог', 'айфон', 'iphone', 'телефон', 'андроид', 'android', 'гаджет', 'ноутбук', 'нейросет', 'сборк', 'samsung', 'pixel', 'windows', 'python', 'разработ', 'искусственн'],
  },
  {
    id: 'movie', name: 'Кино и аниме', emoji: '🎬',
    stems: ['фильм', 'сериал', 'кино', 'movie', 'series', 'аниме', 'anime', 'трейлер', 'trailer', 'эпизод', 'episode'],
  },
  {
    id: 'travel', name: 'Путешествия', emoji: '✈️',
    stems: ['путешеств', 'travel', 'отел', 'море', 'горы', 'билет', 'страны', 'страну', 'стране', 'странах', 'пляж', 'остров', 'влог', 'vlog', 'trip', 'beach', 'island', 'город'],
  },
  {
    id: 'auto', name: 'Авто', emoji: '🚗',
    stems: ['авто ', 'авто,', 'авто.', 'автомоб', 'машин', 'тачк', 'дрифт', 'тюнинг', 'tesla', 'тесла', 'двигател', 'bmw', 'mercedes', 'мерседес', 'car ', 'cars'],
  },
  {
    id: 'humor', name: 'Юмор и мемы', emoji: '😂',
    stems: ['прикол', 'мем', 'шутк', 'юмор', 'комед', 'ржак', 'пранк', 'funny', 'meme', 'comedy', 'joke', 'prank', 'lol', 'humor', 'анекдот'],
  },
  {
    id: 'lifehack', name: 'Лайфхаки и учёба', emoji: '💡',
    stems: ['лайфхак', 'lifehack', 'учёб', 'учеб', 'экзамен', 'урок', 'совет', 'tutorial', 'туториал', 'how to', 'как ', 'факт', 'гайд', 'guide', 'hack', 'продуктивн', 'привычк'],
  },
];

const EMOJI_SEQ = /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/gu;

export function availableYears(ds) {
  const set = new Set();
  for (const w of ds.watches || []) set.add(w.at.getFullYear());
  return [...set].sort((a, b) => b - a);
}

function dayNum(d) {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

function argmax(arr) {
  let best = 0;
  for (let i = 1; i < arr.length; i++) if (arr[i] > arr[best]) best = i;
  return best;
}

function pct(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function sortCounts(map, limit) {
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
    .slice(0, limit);
}

function pickArchetype(s) {
  const c = [];
  const add = (id, emoji, title, desc, score) => c.push({ id, emoji, title, desc, score });

  if (s.nightPct >= 12) {
    add('night-owl', '🌙', 'Ночной скроллер',
      'Когда город засыпает, твоя лента только разогревается. Полуночные рекомендации явно знают о тебе больше всех.',
      s.nightPct * 2.2 + (s.nightCount >= 40 ? 12 : 0));
  }
  add('marathoner', '🏃', 'Марафонец ленты',
    'Одно видео — и ты уже в следующем. Ты умеешь залипать так, что алгоритм начинает гордиться.',
    s.avgPerDay >= 12
      ? 30 + Math.min(28, s.avgPerDay) + (s.longestSession && s.longestSession.videos >= 25 ? 14 : 0)
      : s.avgPerDay * 1.8);
  if (s.searches.count >= 8) {
    add('researcher', '🔍', 'Искатель ответов',
      'TikTok для тебя — не только развлечение, но и справочник: рецепты, лайфхаки и ответы на вопросы, которые приходят в три часа ночи.',
      26 + Math.min(34, s.searches.count / 4) + (s.searches.repeated.length ? 10 : 0));
  }
  if (s.comments.count >= 6) {
    add('commentator', '💬', 'Голос ленты',
      'Ты не проходишь мимо: то, что зацепило, получает твой комментарий. Авторы таких точно запоминают.',
      26 + Math.min(36, s.comments.count / 1.6) + (s.comments.withText >= 5 ? 8 : 0));
  }
  if (s.shares.count >= 5) {
    add('dealer', '📤', 'Дилер мемов',
      'Нашёл смешное — сразу друзьям. Ты — главный поставщик хорошего настроения в своих чатах.',
      26 + Math.min(36, s.shares.count * 0.9));
  }
  if (s.likes.count + s.favorites.count >= 20) {
    add('collector', '💾', 'Коллекционер',
      'Лайк — и в избранное. Ты бережно собираешь лучшие ролики, чтобы однажды пересмотреть их все.',
      24 + Math.min(26, (s.likes.count + s.favorites.count) / 22) + (s.favorites.count >= 10 ? 12 : 0));
  }
  if (s.creators.length && s.withAuthor > 0) {
    const top = s.creators[0];
    const share = top.count / s.withAuthor;
    if (top.count >= 6 && share >= 0.12) {
      add('fan', '💘', 'Преданный фанат',
        `@${top.name} знает, что ты — самый верный зритель. Один автор — и целая часть твоей ленты.`,
        24 + share * 110);
    }
  }
  if (s.morningPct >= 25) {
    add('early-bird', '🌅', 'Ранняя пташка',
      'Пока все ещё видят десятый сон, ты уже листаешь ленту. Утро — твоё лучшее время для свежих рекомендаций.',
      s.morningPct * 1.7);
  }
  const topCat = s.categories[0];
  if (topCat && topCat.id === 'food' && topCat.pct >= 18) {
    add('foodie', '🍜', 'Гурман ленты',
      'Рецепты, обзоры еды и кулинарные лайфхаки — твоя лента давно превратилась в кулинарную книгу.',
      30 + topCat.pct);
  }
  if (topCat && topCat.id === 'games' && topCat.pct >= 18) {
    add('gamer', '🎮', 'Киберспортсмен',
      'Геймплеи, гайды и лучшие моменты — твой TikTok знает, на какой кнопке ты обычно залипаешь.',
      30 + topCat.pct);
  }
  if (s.total >= 4000) {
    add('legend', '👑', 'Легенда ленты',
      'Тысячи роликов за год — алгоритм давно считает тебя VIP-персоной. Лента без тебя была бы пустой.',
      44 + Math.min(20, s.total / 1000));
  }
  add('explorer', '🎧', 'Свободный зритель',
    'Ты листаешь без лишних правил: что-то лайкаешь, что-то пересматриваешь, а что-то просто пролистываешь. И это идеально.', 6);

  c.sort((a, b) => b.score - a.score);
  const win = c[0];
  const runner = c[1] && c[1].score >= 16 && c[1].id !== win.id ? { id: c[1].id, emoji: c[1].emoji, title: c[1].title } : null;

  const topCreator = s.creators[0];
  const topTag = s.hashtags[0];
  const topQuery = s.searches.top ? s.searches.top.term : null;
  const topMethod = s.shares.methods[0];
  const topEmoji = s.comments.emojis[0];
  const chipsById = {
    'night-owl': [
      `${s.nightPct}% просмотров — ночью`,
      `${pluralize(s.nightCount, ['ночной просмотр', 'ночных просмотра', 'ночных просмотров'])}`,
      `Пик активности — ${pad2(s.peakHour)}:00`,
    ],
    marathoner: [
      `${pluralize(s.total, ['видео', 'видео', 'видео'])} за год`,
      `≈${'\u00A0'}${Math.max(1, Math.round(s.avgPerDay))} видео в день`,
      s.longestSession ? `Марафон — ${pluralize(s.longestSession.videos, ['видео', 'видео', 'видео'])}` : `Пик — ${pad2(s.peakHour)}:00`,
    ],
    researcher: [
      `${pluralize(s.searches.count, ['запрос', 'запроса', 'запросов'])}`,
      `${fmtNum(s.searches.unique)} уникальных`,
      topQuery ? `Чаще всего: «${truncate(topQuery, 20)}»` : 'Любопытство — твой двигатель',
    ],
    commentator: [
      `${pluralize(s.comments.count, ['комментарий', 'комментария', 'комментариев'])}`,
      s.comments.nightPct > 0 ? `${s.comments.nightPct}% написано ночью` : 'Комментарии — твоё оружие',
      topEmoji ? `Любимый эмодзи — ${topEmoji.emoji}` : 'Точно в цель',
    ],
    dealer: [
      `${pluralize(s.shares.count, ['отправка', 'отправки', 'отправок'])} друзьям`,
      topMethod ? `Чаще всего — ${topMethod.label}` : 'Кнопка «Поделиться» — твоя любимая',
      topCreator ? `@${topCreator.name} — в лидеры чатов` : 'Хорошее настроение в каждый чат',
    ],
    collector: [
      `${pluralize(s.likes.count, ['лайк', 'лайка', 'лайков'])}`,
      `${pluralize(s.favorites.count, ['видео', 'видео', 'видео'])} в избранном`,
      s.likes.everyN && s.likes.everyN > 1 ? `Лайк — примерно каждый ${s.likes.everyN}-й ролик` : 'Лайк — каждому достойному',
    ],
    fan: [
      `@${topCreator ? topCreator.name : 'любимый автор'}`,
      topCreator ? `${pluralize(topCreator.count, ['видео', 'видео', 'видео'])} у любимого автора` : '',
      topCreator && s.withAuthor ? `${Math.round((topCreator.count / s.withAuthor) * 100)}% твоей ленты` : '',
    ],
    'early-bird': [
      `${s.morningPct}% просмотров — утром`,
      `Пик активности — ${pad2(s.peakHour)}:00`,
      `Старт дня — ${pluralize(s.morningCount, ['видео', 'видео', 'видео'])} до полудня`,
    ],
    foodie: [
      topCat ? `${topCat.name} — ${topCat.pct}% ленты` : '',
      topTag ? `#${topTag.tag} — главный хэштег` : 'Рецепты — твоя слабость',
      `${pluralize(s.total, ['видео', 'видео', 'видео'])} за год`,
    ],
    gamer: [
      topCat ? `${topCat.name} — ${topCat.pct}% ленты` : '',
      topTag ? `#${topTag.tag} — главный хэштег` : 'Геймплеи — твоя стихия',
      `${pluralize(s.total, ['видео', 'видео', 'видео'])} за год`,
    ],
    legend: [
      `${pluralize(s.total, ['видео', 'видео', 'видео'])} за год`,
      `${pluralize(s.activeDays, ['день', 'дня', 'дней'])} с лентой`,
      `≈${'\u00A0'}${Math.round(s.estSeconds / 3600)} ч у экрана`,
    ],
    explorer: [
      `${pluralize(s.total, ['видео', 'видео', 'видео'])} за год`,
      `${pluralize(s.activeDays, ['день', 'дня', 'дней'])} с лентой`,
      `${s.nightPct}% просмотров — ночью`,
    ],
  };

  return {
    id: win.id,
    emoji: win.emoji,
    title: win.title,
    desc: win.desc,
    runnerUp: runner,
    chips: (chipsById[win.id] || []).filter(Boolean).slice(0, 3),
  };
}

/**
 * @param {object} ds — результат parseExport
 * @param {number} year
 * @returns статистика по году или null, если за этот год нет просмотров
 */
export function computeStats(ds, year) {
  const allW = (ds.watches || []).filter((w) => w.at.getFullYear() === year).sort((a, b) => a.at - b.at);
  const total = allW.length;
  if (!total) return null;

  const monthly = new Array(12).fill(0);
  const weekday = new Array(7).fill(0);
  const hourly = new Array(24).fill(0);
  const dayCounts = new Map();
  const creatorsMap = new Map();
  const creatorLinks = new Map();
  const videosMap = new Map();
  const hashtagMap = new Map();
  const categoryMap = new Map();

  let nightCount = 0;
  let morningCount = 0;
  let eveningCount = 0;
  let withAuthor = 0;
  let withTitle = 0;
  let estSeconds = 0;
  let sessionsCount = 0;
  let curSession = 0;
  let curStart = null;
  let curPrev = null;
  let longestSession = null;
  let latestClock = null;

  for (let i = 0; i < total; i++) {
    const w = allW[i];
    const d = w.at;
    const h = d.getHours();
    const wd = (d.getDay() + 6) % 7;
    monthly[d.getMonth()]++;
    weekday[wd]++;
    hourly[h]++;
    if (h < 5) nightCount++;
    else if (h < 12) morningCount++;
    else if (h >= 18) eveningCount++;

    const dk = dateKey(d);
    dayCounts.set(dk, (dayCounts.get(dk) || 0) + 1);

    const minutes = h * 60 + d.getMinutes();
    if (!latestClock || minutes > latestClock.minutes) latestClock = { at: d, minutes };

    if (w.author) {
      withAuthor++;
      creatorsMap.set(w.author, (creatorsMap.get(w.author) || 0) + 1);
      // ссылка на любое публичное видео автора — по ней подгрузим аватарку
      if (!creatorLinks.has(w.author)) {
        const safeLink = safeTikTokUrl(w.link);
        if (safeLink) creatorLinks.set(w.author, safeLink);
      }
    }

    if (w.title) {
      withTitle++;
      for (const m of w.title.matchAll(/#([\p{L}\p{N}_]{2,40})/gu)) {
        const tag = m[1].toLowerCase();
        hashtagMap.set(tag, (hashtagMap.get(tag) || 0) + 1);
      }
      const lower = w.title.toLowerCase();
      for (const cat of CATEGORIES) {
        if (cat.stems.some((st) => lower.includes(st))) {
          categoryMap.set(cat.id, (categoryMap.get(cat.id) || 0) + 1);
          break; // каждый ролик учитывается только в одной, самой точной категории
        }
      }
    }

    const vkey = w.videoId || w.link || null;
    if (vkey) {
      let v = videosMap.get(vkey);
      if (!v) {
        v = { key: vkey, count: 0, title: w.title || '', author: w.author || '', link: w.link || '' };
        videosMap.set(vkey, v);
      }
      v.count++;
      if (!v.title && w.title) v.title = w.title;
      if (!v.author && w.author) v.author = w.author;
      if (!v.link && w.link) v.link = w.link;
    }

    // Сессии и оценка времени у экрана
    if (i === 0) {
      curSession = 1;
      curStart = d;
      curPrev = d;
      estSeconds += 20;
    } else {
      const gap = (d.getTime() - curPrev.getTime()) / 1000;
      estSeconds += gap <= 0 ? 15 : gap <= 90 ? gap : 20;
      if (gap > SESSION_GAP_SEC) {
        sessionsCount++;
        if (!longestSession || curSession > longestSession.videos) {
          longestSession = {
            videos: curSession,
            seconds: Math.max(60, Math.round((curPrev.getTime() - curStart.getTime()) / 1000)),
            date: dateKey(curStart),
            start: hhmm(curStart),
            end: hhmm(curPrev),
          };
        }
        curSession = 1;
        curStart = d;
      } else {
        curSession++;
      }
      curPrev = d;
    }
  }
  if (curSession) {
    sessionsCount++;
    if (!longestSession || curSession > longestSession.videos) {
      longestSession = {
        videos: curSession,
        seconds: Math.max(60, Math.round((curPrev.getTime() - curStart.getTime()) / 1000)),
        date: dateKey(curStart),
        start: hhmm(curStart),
        end: hhmm(curPrev),
      };
    }
  }

  const firstWatch = allW[0];
  const lastWatch = allW[total - 1];
  const activeDays = dayCounts.size;
  const firstN = dayNum(firstWatch.at);
  const lastN = dayNum(lastWatch.at);
  const spanDays = lastN - firstN + 1;
  const avgPerDay = total / Math.max(1, spanDays);
  const daysInYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;

  const peakMonth = argmax(monthly);
  const peakWeekday = argmax(weekday);
  const peakHour = argmax(hourly);

  // TikTok отдаёт историю просмотров только за последние ~180 дней. Месяцы до первого
  // просмотра (и неполный первый месяц) оцениваем по среднему темпу за известный период
  // и показываем отдельно, не подменяя реальные данные в monthly.
  const firstMonth = firstWatch.at.getMonth();
  const firstMonthPartial = firstWatch.at.getDate() > 1;
  const lastMonth = lastWatch.at.getMonth();
  const daysInMonth = (m) => new Date(year, m + 1, 0).getDate();
  const estimateEarlier = spanDays >= 30 && total > 0;
  const monthlyEstimated = monthly.map(
    (_, m) => estimateEarlier && (m < firstMonth || (m === firstMonth && firstMonthPartial)),
  );
  const monthlyChart = monthly.map((v, m) =>
    monthlyEstimated[m] ? Math.max(1, Math.round(avgPerDay * daysInMonth(m))) : v,
  );

  // Полные месяцы — те, что целиком покрыты историей (без неполных граничных месяцев).
  const fullMonths = [];
  for (let m = firstMonth; m <= lastMonth; m++) {
    const startFull = m > firstMonth || !firstMonthPartial;
    const endFull = m < lastMonth || lastWatch.at.getDate() === daysInMonth(m);
    if (startFull && endFull) fullMonths.push(m);
  }
  // «Самый тихий» ищем среди полных месяцев, а если их нет — среди месяцев с просмотрами:
  // пустые месяцы вне выгрузки не должны становиться «самым тихим месяцем».
  const quietPool = fullMonths.length
    ? fullMonths
    : monthly.map((v, m) => (v > 0 ? m : -1)).filter((m) => m >= 0);
  const quietMonth = quietPool.reduce((best, m) => (monthly[m] < monthly[best] ? m : best), quietPool[0] ?? 0);

  // Дни: пик и серия
  const dayList = [...dayCounts.entries()]
    .map(([key, count]) => {
      const [y, m, d] = key.split('-').map(Number);
      return { key, count, n: Math.floor(Date.UTC(y, m - 1, d) / DAY_MS) };
    })
    .sort((a, b) => a.n - b.n);

  let peakDay = dayList[0];
  for (const dd of dayList) if (dd.count > peakDay.count) peakDay = dd;

  let streak = { days: 0, startKey: dayList[0].key, endKey: dayList[0].key };
  let cur = null;
  for (const dd of dayList) {
    if (cur && dd.n === cur.endN + 1) {
      cur.endN = dd.n;
      cur.endKey = dd.key;
      cur.days++;
    } else {
      cur = { startN: dd.n, endN: dd.n, startKey: dd.key, endKey: dd.key, days: 1 };
    }
    if (cur.days > streak.days) streak = { days: cur.days, startKey: cur.startKey, endKey: cur.endKey };
  }

  // Авторы
  const creators = [...creatorsMap.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([name, count]) => ({
      name,
      count,
      pct: withAuthor ? Math.round((count / withAuthor) * 1000) / 10 : 0,
      link: creatorLinks.get(name) || '',
    }));
  const top5Share = withAuthor ? Math.round((creators.slice(0, 5).reduce((a, c) => a + c.count, 0) / withAuthor) * 100) : 0;

  // Пересмотренные видео
  const rewatched = [...videosMap.values()]
    .filter((v) => v.count >= 2)
    .sort((a, b) => b.count - a.count || (b.title ? 1 : 0) - (a.title ? 1 : 0))
    .slice(0, 3);

  // Хэштеги и категории
  let hashtags = sortCounts(hashtagMap, 10).map((h) => ({ tag: h.name, count: h.count }));
  const repeatedTags = hashtags.filter((h) => h.count >= 2);
  hashtags = (repeatedTags.length >= 3 ? repeatedTags : hashtags).slice(0, 8);

  const categories = [...categoryMap.entries()]
    .map(([id, count]) => {
      const cat = CATEGORIES.find((c) => c.id === id);
      return { id, name: cat.name, emoji: cat.emoji, count, pct: pct(count, withTitle) };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  // Лайки и избранное
  const inYear = (e) => e.at.getFullYear() === year;
  const likedEvents = (ds.likes || []).filter(inYear);
  const favEvents = (ds.favorites || []).filter(inYear);
  const likedCreators = new Map();
  let likedWithAuthor = 0;
  for (const l of likedEvents) {
    if (!l.author) continue;
    likedWithAuthor++;
    likedCreators.set(l.author, (likedCreators.get(l.author) || 0) + 1);
  }
  const topLiked = sortCounts(likedCreators, 1)[0] || null;
  const likes = {
    count: likedEvents.length,
    topCreator: topLiked ? { name: topLiked.name, count: topLiked.count, share: pct(topLiked.count, likedWithAuthor) } : null,
    everyN: likedEvents.length > 0 ? Math.max(1, Math.round(total / likedEvents.length)) : null,
  };
  const favorites = { count: favEvents.length };

  // Поиски
  const searchEvents = (ds.searches || []).filter(inYear);
  const qMap = new Map();
  for (const s of searchEvents) {
    const k = s.term.toLowerCase().replace(/\s+/g, ' ').trim();
    let q = qMap.get(k);
    if (!q) {
      q = { term: s.term, count: 0, last: s.at, key: k };
      qMap.set(k, q);
    }
    q.count++;
    if (s.at > q.last) q.last = s.at;
  }
  const allQueries = [...qMap.values()];
  const repeated = allQueries
    .filter((q) => q.count >= 2)
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .slice(0, 3)
    .map(({ term, count }) => ({ term, count }));
  const recentMap = new Map();
  for (let i = searchEvents.length - 1; i >= 0; i--) {
    const k = searchEvents[i].term.toLowerCase();
    if (!recentMap.has(k) && recentMap.size < 5) recentMap.set(k, searchEvents[i].term);
  }
  const recent = [...recentMap.values()];
  let longestSearch = null;
  for (const s of searchEvents) {
    if (!longestSearch || s.term.length > longestSearch.term.length) longestSearch = s;
  }
  const searches = {
    count: searchEvents.length,
    unique: qMap.size,
    repeated,
    recent,
    top: repeated[0] || null,
    longest: longestSearch ? { term: longestSearch.term, at: longestSearch.at, length: longestSearch.term.length } : null,
    nightCount: searchEvents.filter((s) => s.at.getHours() < 5).length,
    nightPct: pct(searchEvents.filter((s) => s.at.getHours() < 5).length, searchEvents.length),
  };

  // Комментарии
  const commentEvents = (ds.comments || []).filter(inYear);
  const commentTexts = commentEvents.filter((c) => c.text);
  let longestComment = null;
  for (const c of commentTexts) {
    if (!longestComment || c.text.length > longestComment.text.length) longestComment = c;
  }
  const emojiMap = new Map();
  for (const c of commentTexts) {
    const found = c.text.match(EMOJI_SEQ);
    if (!found) continue;
    for (const e of found) emojiMap.set(e, (emojiMap.get(e) || 0) + 1);
  }
  const commentNight = commentEvents.filter((c) => c.at.getHours() < 5).length;
  const comments = {
    count: commentEvents.length,
    withText: commentTexts.length,
    longest: longestComment ? { text: longestComment.text, at: longestComment.at } : null,
    first: commentTexts.length ? { text: commentTexts[0].text, at: commentTexts[0].at } : null,
    nightCount: commentNight,
    nightPct: pct(commentNight, commentEvents.length),
    emojis: sortCounts(emojiMap, 5).map((e) => ({ emoji: e.name, count: e.count })),
  };

  // Шаринг
  const shareEvents = (ds.shares || []).filter(inYear);
  const methodMap = new Map();
  const sharedAuthors = new Map();
  let sharesWithAuthor = 0;
  let sharedVideos = 0;
  for (const sh of shareEvents) {
    const key = String(sh.method || '').trim().toLowerCase().replace(/\s+/g, '_') || 'other';
    const label = SHARE_METHOD_LABELS[key] || (key === 'other' ? 'Другим способом' : sh.method);
    methodMap.set(label, (methodMap.get(label) || 0) + 1);
    if (sh.author) {
      sharesWithAuthor++;
      sharedAuthors.set(sh.author, (sharedAuthors.get(sh.author) || 0) + 1);
    }
    if (sh.videoId || sh.link) sharedVideos++;
  }
  const topShared = sortCounts(sharedAuthors, 1)[0] || null;
  const shares = {
    count: shareEvents.length,
    videos: sharedVideos,
    methods: sortCounts(methodMap, 4).map((m) => ({ label: m.name, count: m.count })),
    topAuthor: topShared ? { name: topShared.name, count: topShared.count } : null,
  };

  const estHours = estSeconds / 3600;

  const stats = {
    year,
    total,
    uniqueVideos: videosMap.size,
    activeDays,
    daysInYear,
    spanDays,
    avgPerDay,
    firstWatch,
    lastWatch,
    monthly,
    monthlyChart,
    monthlyEstimated,
    weekday,
    hourly,
    peakMonth,
    peakWeekday,
    peakHour,
    quietMonth,
    peakDay: { key: peakDay.key, count: peakDay.count },
    longestStreak: streak,
    longestSession,
    sessionsCount,
    nightCount,
    morningCount,
    eveningCount,
    nightPct: pct(nightCount, total),
    morningPct: pct(morningCount, total),
    eveningPct: pct(eveningCount, total),
    wdPeakPct: pct(weekday[peakWeekday], total),
    monthPeakPct: pct(monthly[peakMonth], total),
    estSeconds,
    estHours,
    withAuthor,
    withTitle,
    creators,
    top5Share,
    rewatched,
    hashtags,
    categories,
    likes,
    favorites,
    searches,
    comments,
    shares,
    latestClock,
    title: null,
  };

  stats.archetype = pickArchetype(stats);
  stats.title = `TikTok Recap ${year}`;
  return stats;
}
