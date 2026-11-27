import {resolvePublicAsset} from './clubData.ts';

export type KitType = 'kit' | 'jersey';

export interface StoreKitItem {
  id: string;
  indexLabel: string;
  sku: string;
  type: KitType;
  typeLabel: string;
  name: string;
  shortName: string;
  collection: string;
  priceByn: number;
  priceFormatted: string;
  imageSrc: string;
  colorLabel: string;
  accentHex: string;
  secondaryHex: string;
  description: string;
  specs: Array<{label: string; value: string}>;
  sizes: string[];
  badge: string;
  inStock?: boolean;
}

export const CLUB_SHOP_INFO = {
  address: 'г. Мозырь, ул. Интернациональная, 48',
  schedule: 'Пн–Пт: 11:00–19:00 (обед 14:00–15:00) · Сб: 10:00–15:00 · Вс: выходной',
  matchdayPoint: 'Фирменная торговая палатка ФК «Славия-Мозырь» на стадионе «Юность» в дни домашних матчей',
  brandPartner: 'Официальный технический партнёр — Joma',
};

const KIT_IMG = {
  kitRedBlack: resolvePublicAsset('assets/kits/kit_red_black_hd.png'),
  jerseyCrimsonBlack: resolvePublicAsset('assets/kits/jersey_crimson_black_hd.png'),
  kitRedWhite: resolvePublicAsset('assets/kits/kit_red_white_hd.png'),
  jerseyWhiteRed: resolvePublicAsset('assets/kits/jersey_white_red_hd.png'),
  jerseyRedWhite: resolvePublicAsset('assets/kits/jersey_red_white_hd.png'),
  jerseyWhiteRaglan: resolvePublicAsset('assets/kits/jersey_white_raglan_hd.png'),
} as const;

/**
 * Официальная линейка игровой, выездной, тренировочной и детской формы ФК «Славия-Мозырь» (Joma)
 * с ремастерингом изображений в высоком разрешении и ценами в BYN.
 */
export const STORE_KITS: StoreKitItem[] = [
  {
    id: 'kit-home-red-black',
    indexLabel: '01',
    sku: 'SLV-JM-036',
    type: 'kit',
    typeLabel: 'Игровой комплект · Майка + шорты',
    name: 'Игровой комплект Joma «Красно-чёрный»',
    shortName: 'Комплект красный/чёрный',
    collection: 'Домашняя серия ФК «Славия-Мозырь»',
    priceByn: 80,
    priceFormatted: '80.00 BYN',
    imageSrc: KIT_IMG.kitRedBlack,
    colorLabel: 'Красный / чёрный',
    accentHex: '#d91e2a',
    secondaryHex: '#18181a',
    description:
      'Классический домашний комплект в фирменных красно-чёрных цветах ФК «Славия-Мозырь». Включает игровую футболку с контрастной отделкой плеч и ворота, а также лёгкие игровые шорты Joma.',
    specs: [
      {label: 'Комплектация', value: 'Игровая майка + шорты'},
      {label: 'Ткань', value: '100% полиэстер Interlock / Micro-Mesh'},
      {label: 'Бренд', value: 'Joma (официальная экипировка)'},
      {label: 'Нанесение', value: 'Герб клуба · возможен номер'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Хит фан-шопа',
  },
  {
    id: 'jersey-crimson-black',
    indexLabel: '02',
    sku: 'SLV-JM-104',
    type: 'jersey',
    typeLabel: 'Игровая футболка',
    name: 'Майка игровая Joma «Красно-чёрная»',
    shortName: 'Майка красно-чёрная',
    collection: 'Основная игровая линия',
    priceByn: 55,
    priceFormatted: '55.00 BYN',
    imageSrc: KIT_IMG.jerseyCrimsonBlack,
    colorLabel: 'Рубиново-красный / чёрный',
    accentHex: '#c91229',
    secondaryHex: '#121316',
    description:
      'Игровая футболка насыщенного рубинового оттенка с чёрными плечевыми лампасами. Дышащая структура ткани отводит влагу во время матчей и активной поддержки на трибунах «Юности».',
    specs: [
      {label: 'Комплектация', value: 'Игровая майка с коротким рукавом'},
      {label: 'Ткань', value: '100% полиэстер Micro-Mesh'},
      {label: 'Посадка', value: 'Полуприлегающий спортивный крой'},
      {label: 'Бренд', value: 'Joma · коллекция клуба'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Домашние цвета',
  },
  {
    id: 'kit-red-white',
    indexLabel: '03',
    sku: 'SLV-JM-038',
    type: 'kit',
    typeLabel: 'Игровой комплект · Майка + шорты',
    name: 'Игровой комплект Joma «Красно-белый»',
    shortName: 'Комплект красный/белый',
    collection: 'Матчевая серия · Красный монохром',
    priceByn: 80,
    priceFormatted: '80.00 BYN',
    imageSrc: KIT_IMG.kitRedWhite,
    colorLabel: 'Красный / белый',
    accentHex: '#d91e2a',
    secondaryHex: '#f5f3f0',
    description:
      'Полный игровой комплект в ярко-красной гамме с белым округлым воротом и контрастными белыми вставками на рукавах. Подходит для тренировок, любительских турниров и матчей в Мозыре.',
    specs: [
      {label: 'Комплектация', value: 'Игровая майка + красные шорты'},
      {label: 'Ткань', value: '100% износостойкий полиэстер'},
      {label: 'Вентиляция', value: 'Вставки Micro-Mesh по бокам'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Полный комплект',
  },
  {
    id: 'jersey-white-red-stripe',
    indexLabel: '04',
    sku: 'SLV-JM-108',
    type: 'jersey',
    typeLabel: 'Игровая футболка',
    name: 'Майка игровая Joma «Белая с красным лампасом»',
    shortName: 'Майка белая · лампас',
    collection: 'Выездная игровая линия',
    priceByn: 55,
    priceFormatted: '55.00 BYN',
    imageSrc: KIT_IMG.jerseyWhiteRed,
    colorLabel: 'Белый / красный',
    accentHex: '#f2c94c',
    secondaryHex: '#d91e2a',
    description:
      'Светлая выездная футболка Joma с выразительной красной линией вдоль плеч и рукавов. Минималистичный силуэт легко сочетается как с игровой экипировкой, так и с повседневным гардеробом.',
    specs: [
      {label: 'Комплектация', value: 'Игровая майка (выездная)'},
      {label: 'Ткань', value: '100% дышащий полиэстер'},
      {label: 'Воротник', value: 'Эластичный круглый вырез'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Выездная серия',
  },
  {
    id: 'jersey-red-white-stripe',
    indexLabel: '05',
    sku: 'SLV-JM-109',
    type: 'jersey',
    typeLabel: 'Игровая футболка',
    name: 'Майка игровая Joma «Красная с белым плечом»',
    shortName: 'Майка красная · полоса',
    collection: 'Основная и тренировочная линия',
    priceByn: 50,
    priceFormatted: '50.00 BYN',
    imageSrc: KIT_IMG.jerseyRedWhite,
    colorLabel: 'Красный / белый',
    accentHex: '#d91e2a',
    secondaryHex: '#ede3da',
    description:
      'Лёгкая красная футболка Joma с контрастной белой плечевой полосой и фирменным логотипом на груди. Плоские швы исключают натирание при интенсивных нагрузках на поле.',
    specs: [
      {label: 'Комплектация', value: 'Игровая майка'},
      {label: 'Ткань', value: '100% полиэстер Dry-Fit'},
      {label: 'Швы', value: 'Плоские спортивные швы'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Лучшая цена',
  },
  {
    id: 'jersey-white-raglan',
    indexLabel: '06',
    sku: 'SLV-JM-112',
    type: 'jersey',
    typeLabel: 'Игровая футболка · Реглан',
    name: 'Майка игровая Joma «Реглан бело-красный»',
    shortName: 'Майка реглан белая',
    collection: 'Выездная серия · Контрастный рукав',
    priceByn: 55,
    priceFormatted: '55.00 BYN',
    imageSrc: KIT_IMG.jerseyWhiteRaglan,
    colorLabel: 'Белый / красные рукава',
    accentHex: '#c5794b',
    secondaryHex: '#d91e2a',
    description:
      'Динамичная выездная футболка с кроем реглан и контрастными красными рукавами. Анатомическая линия плеча обеспечивает полную свободу движений во время игры.',
    specs: [
      {label: 'Комплектация', value: 'Игровая майка (крой реглан)'},
      {label: 'Ткань', value: '100% полиэстер Micro-Mesh'},
      {label: 'Крой', value: 'Свободный рукав реглан'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Крой реглан',
  },
  {
    id: 'kit-youth-red-black',
    indexLabel: '07',
    sku: 'SLV-JM-036J',
    type: 'kit',
    typeLabel: 'Детский комплект · Майка + шорты',
    name: 'Детский игровой комплект Joma «Красно-чёрный»',
    shortName: 'Детский красный/чёрный',
    collection: 'Юношеская и детская линейка академии',
    priceByn: 65,
    priceFormatted: '65.00 BYN',
    imageSrc: KIT_IMG.kitRedBlack,
    colorLabel: 'Красный / чёрный',
    accentHex: '#d91e2a',
    secondaryHex: '#18181a',
    description:
      'Юношеская версия основного красно-чёрного комплекта для юных болельщиков и воспитанников футбольной школы. Мягкий дышащий полиэстер и удобная посадка на резинке.',
    specs: [
      {label: 'Комплектация', value: 'Детская майка + шорты'},
      {label: 'Возраст', value: 'От 6 до 14 лет (4XS–2XS)'},
      {label: 'Ткань', value: '100% лёгкий полиэстер'},
      {label: 'Бренд', value: 'Joma · серия Академия'},
    ],
    sizes: ['6XS', '5XS', '4XS', '3XS', '2XS', 'XS'],
    badge: 'Детская серия',
  },
  {
    id: 'jersey-training-crimson',
    indexLabel: '08',
    sku: 'SLV-JM-204',
    type: 'jersey',
    typeLabel: 'Тренировочная футболка',
    name: 'Тренировочная майка Joma «Рубин»',
    shortName: 'Тренировочная рубин',
    collection: 'Тренировочная база ФК «Славия-Мозырь»',
    priceByn: 48,
    priceFormatted: '48.00 BYN',
    imageSrc: KIT_IMG.jerseyCrimsonBlack,
    colorLabel: 'Рубиновый / чёрный',
    accentHex: '#c91229',
    secondaryHex: '#121316',
    description:
      'Облегчённая тренировочная версия рубиново-чёрной футболки для ежедневных занятий, пробежек и мини-футбола. Быстро высыхает и сохраняет форму после частых стирок.',
    specs: [
      {label: 'Назначение', value: 'Тренировки и активный спорт'},
      {label: 'Ткань', value: '100% полиэстер Dry-Cool'},
      {label: 'Плотность', value: 'Облегчённая сетка 135 г/м²'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Тренировочная',
  },
  {
    id: 'kit-youth-red-white',
    indexLabel: '09',
    sku: 'SLV-JM-038J',
    type: 'kit',
    typeLabel: 'Детский комплект · Майка + шорты',
    name: 'Детский игровой комплект Joma «Красно-белый»',
    shortName: 'Детский красный/белый',
    collection: 'Юношеская матчевая серия',
    priceByn: 65,
    priceFormatted: '65.00 BYN',
    imageSrc: KIT_IMG.kitRedWhite,
    colorLabel: 'Красный / белый',
    accentHex: '#d91e2a',
    secondaryHex: '#f5f3f0',
    description:
      'Полный детский комплект в ярко-красной расцветке с белым воротом и контрастными плечевыми вставками. Отлично подходит для секции футбола и походов на стадион «Юность».',
    specs: [
      {label: 'Комплектация', value: 'Детская майка + красные шорты'},
      {label: 'Возраст', value: 'От 6 до 14 лет (4XS–2XS)'},
      {label: 'Ткань', value: '100% износостойкий полиэстер'},
      {label: 'Бренд', value: 'Joma · оригинал'},
    ],
    sizes: ['6XS', '5XS', '4XS', '3XS', '2XS', 'XS'],
    badge: 'Детская серия',
  },
  {
    id: 'jersey-fan-white-red',
    indexLabel: '10',
    sku: 'SLV-JM-208',
    type: 'jersey',
    typeLabel: 'Футболка болельщика',
    name: 'Футболка болельщика Joma «Белый реглан»',
    shortName: 'Фан-майка реглан',
    collection: 'Трибуна стадиона «Юность»',
    priceByn: 50,
    priceFormatted: '50.00 BYN',
    imageSrc: KIT_IMG.jerseyWhiteRaglan,
    colorLabel: 'Белый / красный',
    accentHex: '#c5794b',
    secondaryHex: '#d91e2a',
    description:
      'Комфортная болельщицкая версия футболки реглан свободной посадки. Подходит для поддержки команды на домашних и выездных матчах в любое время сезона.',
    specs: [
      {label: 'Посадка', value: 'Свободный комфортный крой'},
      {label: 'Ткань', value: '100% мягкий полиэстер Micro-Mesh'},
      {label: 'Рукав', value: 'Контрастный красный реглан'},
      {label: 'Бренд', value: 'Joma · коллекция клуба'},
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    badge: 'Для трибун',
  },
];
