const BASE_URL =
  (import.meta as ImportMeta & {env?: {BASE_URL?: string}}).env?.BASE_URL ||
  './';

export function resolvePublicAsset(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return BASE_URL.endsWith('/') ? `${BASE_URL}${clean}` : `${BASE_URL}/${clean}`;
}

export const CLUB_CREST_SRC = resolvePublicAsset(
  'assets/aistudio/gerb-dark_766805bf.jpg'
);

export interface TrophyData {
  id: string;
  season: string;
  category: string;
  title: string;
  shortTitle: string;
  fact: string;
  details: string;
  stats: Array<{label: string; value: string}>;
  silhouette: 'championship' | 'cup';
  accentColor: string;
  metalTint: number;
}

export interface PlayerPin {
  id: string;
  dossierKey: 'role' | 'number' | 'birthDate';
  label: string;
  shortTag: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
}

export interface PlayerDossierBlock {
  key: 'role' | 'number' | 'birthDate';
  title: string;
  value: string;
}

export interface PlayerData {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  jerseyLabel: string;
  number: string;
  role: string;
  birthDate: string;
  accentHue: string;
  photoSrc: string;
  photoPosition: string;
  dossier: PlayerDossierBlock[];
  pins: PlayerPin[];
}

export interface HistoryMilestone {
  year: string;
  era: string;
  title: string;
  description: string;
}

export interface StadiumFact {
  index: string;
  label: string;
  value: string;
  note: string;
}

export const CLUB_TROPHIES: TrophyData[] = [
  {
    id: 'gold-1996',
    season: '1996',
    category: 'Высшая лига',
    title: 'Чемпион Беларуси — 1996',
    shortTitle: 'Золото 1996',
    fact: 'Первый чемпионский титул в истории мозырского клуба: «Славия» (тогда МПКЦ) первой в стране прервала гегемонию минского «Динамо» и оформила «золотой дубль».',
    details:
      'Сезон 1996 года стал поворотной точкой всего белорусского футбола. Команда из Мозыря провела ярчайшую кампанию, сочетая атакующий стиль с невероятной поддержкой переполненных трибун стадиона «Юность», и завоевала первое в истории золото чемпионата страны.',
    stats: [
      {label: 'Турнир', value: 'Высшая лига'},
      {label: 'Достижение', value: '1-е место · Золотой дубль'},
      {label: 'Арена триумфа', value: 'Стадион «Юность», Мозырь'},
    ],
    silhouette: 'championship',
    accentColor: '#f2c94c',
    metalTint: 0xf2c94c,
  },
  {
    id: 'cup-1996',
    season: '1995/96',
    category: 'Кубок Беларуси',
    title: 'Обладатель Кубка Беларуси — 1996',
    shortTitle: 'Кубок 1996',
    fact: 'Триумф в финале Кубка Беларуси стал фундаментом первого «золотого дубля» и открыл клубу дорогу в европейские кубковые турниры.',
    details:
      'В кубковом розыгрыше 1995/96 мозыряне продемонстрировали железную выдержку в матчах на вылет. Победа в финале закрепила за клубом репутацию бесстрашного кубкового бойца и подарила Мозырю первый национальный трофей.',
    stats: [
      {label: 'Турнир', value: 'Кубок Беларуси'},
      {label: 'Статус', value: 'Победитель финала'},
      {label: 'Значение', value: 'Первый «золотой дубль»'},
    ],
    silhouette: 'cup',
    accentColor: '#e2a95c',
    metalTint: 0xe6b566,
  },
  {
    id: 'gold-2000',
    season: '2000',
    category: 'Высшая лига',
    title: 'Чемпион Беларуси — 2000',
    shortTitle: 'Золото 2000',
    fact: 'Второе чемпионское золото, добытое уже под именем «Славия», принесло клубу второй «золотой дубль» на стыке тысячелетий.',
    details:
      'На рубеже XX и XXI веков ФК «Славия» вновь доказал статус флагмана. Мощная линия атаки, сыгранный костяк и победный менталитет позволили мозырскому клубу вновь подняться на вершину Высшей лиги и закрепить золотую страницу в летописи Полесья.',
    stats: [
      {label: 'Турнир', value: 'Высшая лига'},
      {label: 'Достижение', value: '2-й титул чемпиона'},
      {label: 'Серия', value: 'Второй «золотой дубль»'},
    ],
    silhouette: 'championship',
    accentColor: '#f2c94c',
    metalTint: 0xffd25a,
  },
  {
    id: 'cup-2000',
    season: '1999/00',
    category: 'Кубок Беларуси',
    title: 'Обладатель Кубка Беларуси — 2000',
    shortTitle: 'Кубок 2000',
    fact: 'Второй Кубок Беларуси подтвердил кубковый характер красно-чёрных — кроме двух побед, команда ещё дважды выходила в финал турнира (1999, 2001).',
    details:
      'На стыке столетий «Славия» три года подряд играла в решающем матче Кубка страны, а розыгрыш 2000 года увенчался завоеванием второго хрустально-золотого трофея, дополнившего чемпионский титул того же сезона.',
    stats: [
      {label: 'Турнир', value: 'Кубок Беларуси'},
      {label: 'Финалы эпохи', value: '1999 · 2000 · 2001'},
      {label: 'Трофей', value: '2-й Кубок в коллекции'},
    ],
    silhouette: 'cup',
    accentColor: '#c5794b',
    metalTint: 0xd99b59,
  },
];

export const SQUAD_PLAYERS: PlayerData[] = [
  {
    id: 'batishchev',
    fullName: 'Александр Батищев',
    firstName: 'Александр',
    lastName: 'Батищев',
    jerseyLabel: 'БАТИЩЕВ',
    number: '09',
    role: 'Полузащитник',
    birthDate: '14.09.1991',
    accentHue: '#d91e2a',
    photoSrc: resolvePublicAsset('assets/aistudio/__________________dba132bb.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Полузащитник'},
      {key: 'number', title: 'Игровой номер', value: '№ 9'},
      {key: 'birthDate', title: 'Дата рождения', value: '14.09.1991'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Полузащитник', shortTag: 'ПЗ', x: 18, y: 20},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 9', shortTag: '09', x: 75, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '14.09.1991', shortTag: '1991', x: 82, y: 24},
    ],
  },
  {
    id: 'derzhinsky',
    fullName: 'Александр Держинский',
    firstName: 'Александр',
    lastName: 'Держинский',
    jerseyLabel: 'ДЕРЖИНСКИЙ',
    number: '19',
    role: 'Полузащитник',
    birthDate: '06.03.2007',
    accentHue: '#c5794b',
    photoSrc: resolvePublicAsset('assets/aistudio/_____________________14682942.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Полузащитник'},
      {key: 'number', title: 'Игровой номер', value: '№ 19'},
      {key: 'birthDate', title: 'Дата рождения', value: '06.03.2007'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Полузащитник', shortTag: 'ПЗ', x: 17, y: 22},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 19', shortTag: '19', x: 76, y: 67},
      {id: 'p3', dossierKey: 'birthDate', label: '06.03.2007', shortTag: '2007', x: 83, y: 22},
    ],
  },
  {
    id: 'dzhigero',
    fullName: 'Александр Джигеро',
    firstName: 'Александр',
    lastName: 'Джигеро',
    jerseyLabel: 'ДЖИГЕРО',
    number: '49',
    role: 'Полузащитник',
    birthDate: '15.04.1996',
    accentHue: '#f2c94c',
    photoSrc: resolvePublicAsset('assets/aistudio/__________________1ac8e59f.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Полузащитник'},
      {key: 'number', title: 'Игровой номер', value: '№ 49'},
      {key: 'birthDate', title: 'Дата рождения', value: '15.04.1996'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Полузащитник', shortTag: 'ПЗ', x: 18, y: 19},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 49', shortTag: '49', x: 75, y: 69},
      {id: 'p3', dossierKey: 'birthDate', label: '15.04.1996', shortTag: '1996', x: 82, y: 26},
    ],
  },
  {
    id: 'antilevsky',
    fullName: 'Алексей Антилевский',
    firstName: 'Алексей',
    lastName: 'Антилевский',
    jerseyLabel: 'АНТИЛЕВСКИЙ',
    number: '11',
    role: 'Полузащитник',
    birthDate: '02.02.2002',
    accentHue: '#d91e2a',
    photoSrc: resolvePublicAsset('assets/aistudio/____________________f5f60118.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Полузащитник'},
      {key: 'number', title: 'Игровой номер', value: '№ 11'},
      {key: 'birthDate', title: 'Дата рождения', value: '02.02.2002'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Полузащитник', shortTag: 'ПЗ', x: 19, y: 21},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 11', shortTag: '11', x: 76, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '02.02.2002', shortTag: '2002', x: 82, y: 23},
    ],
  },
  {
    id: 'yarmolich',
    fullName: 'Анатолий Ярмолич',
    firstName: 'Анатолий',
    lastName: 'Ярмолич',
    jerseyLabel: 'ЯРМОЛИЧ',
    number: '15',
    role: 'Нападающий',
    birthDate: '22.02.2005',
    accentHue: '#c5794b',
    photoSrc: resolvePublicAsset('assets/aistudio/_________________e186d022.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Нападающий'},
      {key: 'number', title: 'Игровой номер', value: '№ 15'},
      {key: 'birthDate', title: 'Дата рождения', value: '22.02.2005'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Нападающий', shortTag: 'НАП', x: 18, y: 20},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 15', shortTag: '15', x: 75, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '22.02.2005', shortTag: '2005', x: 82, y: 24},
    ],
  },
  {
    id: 'solovey',
    fullName: 'Андрей Соловей',
    firstName: 'Андрей',
    lastName: 'Соловей',
    jerseyLabel: 'СОЛОВЕЙ',
    number: '13',
    role: 'Нападающий',
    birthDate: '13.12.1994',
    accentHue: '#f2c94c',
    photoSrc: resolvePublicAsset('assets/aistudio/_______________c54edb18.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Нападающий'},
      {key: 'number', title: 'Игровой номер', value: '№ 13'},
      {key: 'birthDate', title: 'Дата рождения', value: '13.12.1994'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Нападающий', shortTag: 'НАП', x: 18, y: 21},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 13', shortTag: '13', x: 75, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '13.12.1994', shortTag: '1994', x: 82, y: 23},
    ],
  },
  {
    id: 'likhtin',
    fullName: 'Виталий Лихтин',
    firstName: 'Виталий',
    lastName: 'Лихтин',
    jerseyLabel: 'ЛИХТИН',
    number: '30',
    role: 'Полузащитник',
    birthDate: '30.07.1995',
    accentHue: '#d91e2a',
    photoSrc: resolvePublicAsset('assets/aistudio/_______________d273abad.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Полузащитник'},
      {key: 'number', title: 'Игровой номер', value: '№ 30'},
      {key: 'birthDate', title: 'Дата рождения', value: '30.07.1995'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Полузащитник', shortTag: 'ПЗ', x: 18, y: 20},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 30', shortTag: '30', x: 76, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '30.07.1995', shortTag: '1995', x: 82, y: 25},
    ],
  },
  {
    id: 'fedorenko',
    fullName: 'Денис Федоренко',
    firstName: 'Денис',
    lastName: 'Федоренко',
    jerseyLabel: 'ФЕДОРЕНКО',
    number: '14',
    role: 'Полузащитник',
    birthDate: '11.06.2003',
    accentHue: '#c5794b',
    photoSrc: resolvePublicAsset('assets/aistudio/_______________.jpg__0ad30a80.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Полузащитник'},
      {key: 'number', title: 'Игровой номер', value: '№ 14'},
      {key: 'birthDate', title: 'Дата рождения', value: '11.06.2003'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Полузащитник', shortTag: 'ПЗ', x: 18, y: 20},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 14', shortTag: '14', x: 75, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '11.06.2003', shortTag: '2003', x: 82, y: 24},
    ],
  },
  {
    id: 'vashkevich',
    fullName: 'Дмитрий Вашкевич',
    firstName: 'Дмитрий',
    lastName: 'Вашкевич',
    jerseyLabel: 'ВАШКЕВИЧ',
    number: '15',
    role: 'Нападающий',
    birthDate: '07.01.2000',
    accentHue: '#d91e2a',
    photoSrc: resolvePublicAsset('assets/aistudio/_________________0805366d.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Нападающий'},
      {key: 'number', title: 'Игровой номер', value: '№ 15'},
      {key: 'birthDate', title: 'Дата рождения', value: '07.01.2000'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Нападающий', shortTag: 'НАП', x: 18, y: 21},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 15', shortTag: '15', x: 75, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '07.01.2000', shortTag: '2000', x: 82, y: 24},
    ],
  },
  {
    id: 'shevchenko',
    fullName: 'Евгений Шевченко',
    firstName: 'Евгений',
    lastName: 'Шевченко',
    jerseyLabel: 'ШЕВЧЕНКО',
    number: '21',
    role: 'Нападающий',
    birthDate: '06.06.1996',
    accentHue: '#f2c94c',
    photoSrc: resolvePublicAsset('assets/aistudio/_________________b5e7d013.jpg'),
    photoPosition: '50% 10%',
    dossier: [
      {key: 'role', title: 'Амплуа', value: 'Нападающий'},
      {key: 'number', title: 'Игровой номер', value: '№ 21'},
      {key: 'birthDate', title: 'Дата рождения', value: '06.06.1996'},
    ],
    pins: [
      {id: 'p1', dossierKey: 'role', label: 'Нападающий', shortTag: 'НАП', x: 18, y: 20},
      {id: 'p2', dossierKey: 'number', label: 'Номер № 21', shortTag: '21', x: 76, y: 68},
      {id: 'p3', dossierKey: 'birthDate', label: '06.06.1996', shortTag: '1996', x: 82, y: 24},
    ],
  },
];

export const CLUB_HISTORY: HistoryMilestone[] = [
  {
    year: '1987',
    era: 'Истоки',
    title: 'Рождение клуба «Полесье»',
    description:
      'Команда основана в Мозыре в 1987 году и стартовала в чемпионате БССР, заложив фундамент большого футбола в регионе.',
  },
  {
    year: '1994—1997',
    era: 'Эпоха МПКЦ',
    title: 'Прорыв в элиту и первый «золотой дубль»',
    description:
      'Победа в Первой лиге 1994/95, серебро осени 1995 и исторический 1996 год: золото Высшей лиги, Кубок Беларуси и рекордные 19 500 болельщиков на «Юности».',
  },
  {
    year: '1998—2005',
    era: 'Золотая «Славия»',
    title: 'Второй «золотой дубль» на стыке веков',
    description:
      'Под именем «Славия» клуб взял серебро-1999, трижды подряд выходил в финал Кубка (1999–2001) и оформил второй «золотой дубль» в 2000 году.',
  },
  {
    year: '2008—2018',
    era: 'Закалка характера',
    title: 'Имя «Славия-Мозырь» и возвращения в элиту',
    description:
      'С 2008 года клуб носит современное название «Славия-Мозырь», подтвердив бойцовский дух триумфами в Первой лиге в 2011 и 2018 годах.',
  },
  {
    year: '2025',
    era: 'Новая вершина',
    title: 'Бронза Высшей лиги спустя 25 лет',
    description:
      'Обновлённая команда вернула Мозырь на пьедестал чемпионата Беларуси, завоевав бронзовые медали сезона 2025 и вновь разжёгши красно-чёрное пламя на «Юности».',
  },
];

export const STADIUM_FACTS: StadiumFact[] = [
  {
    index: '01',
    label: 'Домашняя арена',
    value: 'Стадион «Юность»',
    note: 'Построен в 1991 году. Расположен в Мозыре по адресу: ул. Янки Купалы, 26А.',
  },
  {
    index: '02',
    label: 'Вместимость',
    value: '5 253 места',
    note: 'Уютная футбольная чаша с живой акустикой и плотной поддержкой домашних трибун.',
  },
  {
    index: '03',
    label: 'Поле и свет',
    value: '105 × 68 м',
    note: 'Натуральный газон стандартных размеров; в 2020 году введено искусственное освещение для вечерних матчей.',
  },
  {
    index: '04',
    label: 'Рекорд посещаемости',
    value: '19 500 зрителей',
    note: 'Легендарный матч 1996 года против минского «Динамо», вошедший в историю белорусского футбола.',
  },
];

export interface SocialLinkItem {
  id: string;
  label: string;
  url: string;
  brandAccent: string;
  svg: string;
}

export const CLUB_SOCIALS: SocialLinkItem[] = [
  {
    id: 'telegram',
    label: 'Telegram',
    url: 'https://t.me/FCSlaviaMozyr',
    brandAccent: '#2AABEE',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.44 3.56a1.1 1.1 0 0 0-1.15-.18L2.93 10.22a1.05 1.05 0 0 0 .06 1.98l4.38 1.41 1.69 5.31a.9.9 0 0 0 1.48.37l2.44-2.38 4.41 3.24a1.1 1.1 0 0 0 1.72-.66l2.63-14.84a1.1 1.1 0 0 0-.3-1.09ZM9.58 14.23l8.06-6.98-6.43 7.82-.32 2.94-1.31-3.78Z"/></svg>`,
  },
  {
    id: 'instagram',
    label: 'Instagram',
    url: 'https://www.instagram.com/fcslavia/',
    brandAccent: '#E1306C',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.3" cy="6.7" r="1.15" fill="currentColor" stroke="none"/></svg>`,
  },
  {
    id: 'vk',
    label: 'ВКонтакте',
    url: 'https://vk.ru/fcslaviaby',
    brandAccent: '#0077FF',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.92 17.6c-6.2 0-9.74-4.26-9.89-11.35h3.11c.1 5.2 2.4 7.4 4.22 7.85V6.25h2.93v4.48c1.79-.19 3.68-2.23 4.32-4.48h2.93c-.49 2.77-2.54 4.81-4 5.65 1.46.68 3.8 2.46 4.69 5.7h-3.22c-.69-2.16-2.41-3.83-4.69-4.05v4.05h-.4Z"/></svg>`,
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    url: 'https://www.tiktok.com/@fcslaviaby?_t=8fSi55Tevzi&_r=1',
    brandAccent: '#FE2C55',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 5.82A4.46 4.46 0 0 1 15.4 3h-2.96v12.4a2.6 2.6 0 1 1-1.84-2.48V9.9a5.55 5.55 0 1 0 4.8 5.5V9.13a7.33 7.33 0 0 0 4.28 1.37V7.58a4.48 4.48 0 0 1-3.08-1.76Z"/></svg>`,
  },
  {
    id: 'youtube',
    label: 'YouTube',
    url: 'https://www.youtube.com/channel/UCq43JnQptMG8itXEZf5Hz1g',
    brandAccent: '#FF0000',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.58 7.19a2.51 2.51 0 0 0-1.77-1.78C18.25 5 12 5 12 5s-6.25 0-7.81.41a2.51 2.51 0 0 0-1.77 1.78A26.4 26.4 0 0 0 2 12a26.4 26.4 0 0 0 .42 4.81 2.51 2.51 0 0 0 1.77 1.78C5.75 19 12 19 12 19s6.25 0 7.81-.41a2.51 2.51 0 0 0 1.77-1.78A26.4 26.4 0 0 0 22 12a26.4 26.4 0 0 0-.42-4.81ZM10 15.05V8.95L15.27 12 10 15.05Z"/></svg>`,
  },
  {
    id: 'viber',
    label: 'Viber',
    url: 'https://invite.viber.com/?g2=AQAOiqrt9AVVGEn2DGyKHWyZwk1D8AHJ10z2SCnQGC8zaeyhoSSZ96%2FFP9pKXayh%22&lang=ru',
    brandAccent: '#7360F2',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.24 2.5C6.8 2.5 3.3 5.72 3.3 10.67c0 2.75 1.15 5.05 3.16 6.45v3.55l3.27-1.83c.8.18 1.65.28 2.51.28 5.44 0 8.94-3.22 8.94-8.45S17.68 2.5 12.24 2.5Zm4.07 11.73c-.21.58-1.22 1.12-1.7 1.16-.45.04-.87.2-2.95-.61-2.5-.97-4.09-3.53-4.21-3.7-.12-.16-1-1.34-1-2.55 0-1.22.63-1.82.86-2.06.22-.25.49-.31.65-.31h.47c.15 0 .35-.05.55.42.21.49.7 1.7.76 1.83.06.12.1.27.02.43-.08.16-.12.27-.24.41-.12.14-.26.32-.37.43-.12.12-.25.26-.11.5.14.25.63 1.04 1.36 1.68.93.83 1.72 1.09 1.96 1.21.25.12.39.1.54-.06.14-.16.62-.72.79-.97.16-.25.33-.21.55-.12.22.08 1.43.67 1.68.8.24.12.41.18.47.28.06.11.06.6-.15 1.18Z"/></svg>`,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    url: 'https://www.facebook.com/fcslaviaby/',
    brandAccent: '#1877F2',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.85 21v-8.2h2.75l.41-3.2h-3.16V7.55c0-.93.26-1.56 1.59-1.56h1.7V3.13A22.7 22.7 0 0 0 14.67 3c-2.45 0-4.13 1.5-4.13 4.24V9.6H7.78v3.2h2.76V21h3.31Z"/></svg>`,
  },
  {
    id: 'ok',
    label: 'Одноклассники',
    url: 'https://ok.ru/fcslaviaby',
    brandAccent: '#EE8208',
    svg: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3a4.3 4.3 0 1 0 0 8.6A4.3 4.3 0 0 0 12 3Zm0 6.1a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6Zm4.7 3.74a1.25 1.25 0 0 0-1.74-.28 5.25 5.25 0 0 1-5.92 0 1.25 1.25 0 0 0-1.45 2.03 7.6 7.6 0 0 0 2.9 1.27l-2.34 2.86a1.25 1.25 0 1 0 1.94 1.58L12 17.95l1.91 2.35a1.25 1.25 0 1 0 1.94-1.58l-2.34-2.86a7.6 7.6 0 0 0 2.9-1.27 1.25 1.25 0 0 0 .29-1.75Z"/></svg>`,
  },
];

