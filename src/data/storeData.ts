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
  storeUrl: string;
}

export const OFFICIAL_STORE_URL = 'https://fcslavia.by/ru/store/36';

export const CLUB_SHOP_INFO = {
  address: 'г. Мозырь, ул. Интернациональная, 48',
  schedule: 'Пн–Пт: 11:00–19:00 (обед 14:00–15:00) · Сб: 10:00–15:00 · Вс: выходной',
  matchdayPoint: 'Фирменная торговая палатка ФК «Славия-Мозырь» на стадионе «Юность» в дни домашних матчей',
  brandPartner: 'Официальный технический партнёр — Joma',
  storeUrl: OFFICIAL_STORE_URL,
};

/**
 * Официальная линейка игровой формы ФК «Славия-Мозырь» (экипировка Joma)
 * с ценами в белорусских рублях (BYN) по данным клубного магазина fcslavia.by/ru/store/36.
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
    imageSrc: resolvePublicAsset('assets/aistudio/2023-06-26_18-32-55-425_f0c09bd9.png'),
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
    storeUrl: OFFICIAL_STORE_URL,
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
    imageSrc: resolvePublicAsset('assets/aistudio/2023-06-26_18-34-08-819_b4d08a65.png'),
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
    storeUrl: OFFICIAL_STORE_URL,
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
    imageSrc: resolvePublicAsset('assets/aistudio/2023-06-26_18-32-42-191_848f5b6e.png'),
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
    storeUrl: OFFICIAL_STORE_URL,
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
    imageSrc: resolvePublicAsset('assets/aistudio/2023-06-26_18-34-24-396_343bab5a.png'),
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
    storeUrl: OFFICIAL_STORE_URL,
  },
  {
    id: 'jersey-red-white-stripe',
    indexLabel: '05',
    sku: 'SLV-JM-109',
    type: 'jersey',
    typeLabel: 'Игровая футболка',
    name: 'Майка игровая Joma «Красная с белым плечом»',
    shortName: 'Майка красная · белая полоса',
    collection: 'Основная и тренировочная линия',
    priceByn: 50,
    priceFormatted: '50.00 BYN',
    imageSrc: resolvePublicAsset('assets/aistudio/2023-06-26_18-33-42-792_38c374b3.png'),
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
    storeUrl: OFFICIAL_STORE_URL,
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
    imageSrc: resolvePublicAsset('assets/aistudio/2023-06-26_18-33-27-783_28fa722b.png'),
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
    storeUrl: OFFICIAL_STORE_URL,
  },
];
