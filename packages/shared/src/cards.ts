import type {
  CardCategory,
  CardColor,
  CardDefinition,
  CardName,
  Expansion,
  Rank,
  Suit,
  TargetRequirement,
} from './types.js';

interface CardMetadata {
  color: CardColor;
  category: CardCategory;
  targetRequirement: TargetRequirement;
  weaponRange?: number;
  unlimitedBang?: boolean;
  hasMissedSymbol?: boolean;
  requiresDiscardCost?: boolean;
  countsAsBangLimit?: boolean;
  descriptionVi: string;
}

export const CARD_METADATA: Record<CardName, CardMetadata> = {
  'BANG!': {
    color: 'brown',
    category: 'attack',
    targetRequirement: 'weapon_range',
    countsAsBangLimit: true,
    descriptionVi: 'Bắn 1 mục tiêu trong tầm vũ khí, gây 1 sát thương (trừ khi đối thủ né được). Giới hạn 1 lá BANG! mỗi lượt.',
  },
  'Missed!': {
    color: 'brown',
    category: 'defense',
    targetRequirement: 'none',
    hasMissedSymbol: true,
    descriptionVi: 'Đánh ngoài lượt để hủy 1 hiệu ứng BANG! nhắm vào bạn.',
  },
  Beer: {
    color: 'brown',
    category: 'heal',
    targetRequirement: 'none',
    descriptionVi: 'Hồi 1 máu (không vượt quá máu tối đa). Có thể dùng ngoài lượt để tự cứu khi mất máu cuối cùng. Vô hiệu khi chỉ còn 2 người.',
  },
  Saloon: {
    color: 'brown',
    category: 'heal',
    targetRequirement: 'none',
    descriptionVi: 'Tất cả người chơi còn sống (kể cả bạn) hồi 1 máu. Chỉ dùng trong lượt của mình.',
  },
  Stagecoach: {
    color: 'brown',
    category: 'draw',
    targetRequirement: 'none',
    descriptionVi: 'Rút ngay 2 lá bài từ chồng bài rút.',
  },
  'Wells Fargo': {
    color: 'brown',
    category: 'draw',
    targetRequirement: 'none',
    descriptionVi: 'Rút ngay 3 lá bài từ chồng bài rút.',
  },
  'General Store': {
    color: 'brown',
    category: 'draw',
    targetRequirement: 'none',
    descriptionVi: 'Lật số lá bằng số người còn sống; bắt đầu từ bạn theo chiều kim đồng hồ, mỗi người chọn lấy 1 lá.',
  },
  'Panic!': {
    color: 'brown',
    category: 'control',
    targetRequirement: 'distance_1',
    descriptionVi: 'Lấy 1 lá bài (ngẫu nhiên trên tay hoặc chọn 1 lá trước mặt) từ người chơi ở khoảng cách 1.',
  },
  'Cat Balou': {
    color: 'brown',
    category: 'control',
    targetRequirement: 'any_other_player',
    descriptionVi: 'Buộc một người chơi bất kỳ bỏ 1 lá bài (ngẫu nhiên trên tay hoặc chọn 1 lá trước mặt), không phụ thuộc khoảng cách.',
  },
  Gatling: {
    color: 'brown',
    category: 'attack',
    targetRequirement: 'none',
    descriptionVi: 'Gây hiệu ứng BANG! lên TẤT CẢ người chơi khác trên bàn. Không tính vào giới hạn 1 BANG!/lượt.',
  },
  'Indians!': {
    color: 'brown',
    category: 'attack',
    targetRequirement: 'none',
    descriptionVi: 'Tất cả người chơi khác phải bỏ 1 lá BANG! hoặc mất 1 máu.',
  },
  Duel: {
    color: 'brown',
    category: 'attack',
    targetRequirement: 'any_other_player',
    descriptionVi: 'Thách đấu 1 người chơi khác: hai bên luân phiên bỏ 1 lá BANG! (bên bị thách đấu đi trước), ai không bỏ được sẽ mất 1 máu.',
  },
  Volcanic: {
    color: 'blue',
    category: 'weapon',
    targetRequirement: 'none',
    weaponRange: 1,
    unlimitedBang: true,
    descriptionVi: 'Vũ khí tầm 1. Cho phép đánh không giới hạn số lá BANG! trong lượt của bạn.',
  },
  Schofield: {
    color: 'blue',
    category: 'weapon',
    targetRequirement: 'none',
    weaponRange: 2,
    descriptionVi: 'Vũ khí tầm 2.',
  },
  Remington: {
    color: 'blue',
    category: 'weapon',
    targetRequirement: 'none',
    weaponRange: 3,
    descriptionVi: 'Vũ khí tầm 3.',
  },
  'Rev. Carabine': {
    color: 'blue',
    category: 'weapon',
    targetRequirement: 'none',
    weaponRange: 4,
    descriptionVi: 'Vũ khí tầm 4.',
  },
  Winchester: {
    color: 'blue',
    category: 'weapon',
    targetRequirement: 'none',
    weaponRange: 5,
    descriptionVi: 'Vũ khí tầm 5.',
  },
  Barrel: {
    color: 'blue',
    category: 'equipment',
    targetRequirement: 'none',
    descriptionVi: 'Khi bị BANG!, rút kiểm tra (Draw!): nếu ra chất Cơ (♥) sẽ né được 1 phát bắn.',
  },
  Scope: {
    color: 'blue',
    category: 'equipment',
    targetRequirement: 'none',
    descriptionVi: 'Bạn nhìn tất cả người chơi khác gần hơn 1 khoảng cách.',
  },
  Mustang: {
    color: 'blue',
    category: 'equipment',
    targetRequirement: 'none',
    descriptionVi: 'Người chơi khác nhìn thấy bạn xa hơn 1 khoảng cách.',
  },
  Jail: {
    color: 'blue',
    category: 'hazard',
    targetRequirement: 'any_other_not_sheriff',
    descriptionVi: 'Đặt lên một người chơi (không đặt lên Sheriff). Đầu lượt họ phải Draw!: nếu ra Cơ (♥) được thoát tù, nếu không sẽ mất lượt và bỏ Jail.',
  },
  Dynamite: {
    color: 'blue',
    category: 'hazard',
    targetRequirement: 'none',
    descriptionVi: 'Đặt trước mặt bạn. Đầu lượt rút kiểm tra (Draw!): nếu ra 2–9 Bích (♠) sẽ nổ gây 3 sát thương; nếu không, chuyển sang người bên trái.',
  },
  // Dodge City
  Binocular: {
    color: 'blue',
    category: 'equipment',
    targetRequirement: 'none',
    descriptionVi: 'Bạn nhìn tất cả người chơi khác gần hơn 1 khoảng cách (cộng dồn được với Scope).',
  },
  Hideout: {
    color: 'blue',
    category: 'equipment',
    targetRequirement: 'none',
    descriptionVi: 'Người chơi khác nhìn thấy bạn xa hơn 1 khoảng cách (cộng dồn được với Mustang).',
  },
  Bible: {
    color: 'green',
    category: 'defense',
    targetRequirement: 'none',
    hasMissedSymbol: true,
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Có thể bỏ ngoài lượt như Missed! để né BANG!, đồng thời rút thêm 1 lá bài.',
  },
  'Iron Plate': {
    color: 'green',
    category: 'defense',
    targetRequirement: 'none',
    hasMissedSymbol: true,
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Có thể bỏ ngoài lượt như Missed! để né 1 phát BANG!.',
  },
  Sombrero: {
    color: 'green',
    category: 'defense',
    targetRequirement: 'none',
    hasMissedSymbol: true,
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Có thể bỏ ngoài lượt như Missed! để né 1 phát BANG!.',
  },
  'Ten Gallon Hat': {
    color: 'green',
    category: 'defense',
    targetRequirement: 'none',
    hasMissedSymbol: true,
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Có thể bỏ ngoài lượt như Missed! để né 1 phát BANG!.',
  },
  'Buffalo Rifle': {
    color: 'green',
    category: 'attack',
    targetRequirement: 'any_other_player',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để bắn hiệu ứng BANG! vào một người chơi bất kỳ, bỏ qua khoảng cách.',
  },
  'Can Can': {
    color: 'green',
    category: 'control',
    targetRequirement: 'any_other_player',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để buộc một người chơi bất kỳ bỏ 1 lá (như Cat Balou).',
  },
  Canteen: {
    color: 'green',
    category: 'heal',
    targetRequirement: 'none',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ trong lượt của bạn để hồi 1 máu.',
  },
  Conestoga: {
    color: 'green',
    category: 'control',
    targetRequirement: 'any_other_player',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để lấy 1 lá từ bất kỳ người chơi nào, không phụ thuộc khoảng cách.',
  },
  Derringer: {
    color: 'green',
    category: 'attack',
    targetRequirement: 'distance_1',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để bắn hiệu ứng BANG! ở khoảng cách 1 và rút thêm 1 lá bài.',
  },
  Howitzer: {
    color: 'green',
    category: 'attack',
    targetRequirement: 'none',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để gây hiệu ứng BANG! lên tất cả người chơi khác (như Gatling).',
  },
  Knife: {
    color: 'green',
    category: 'attack',
    targetRequirement: 'distance_1',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để bắn hiệu ứng BANG! vào người ở khoảng cách 1.',
  },
  Pepperbox: {
    color: 'green',
    category: 'attack',
    targetRequirement: 'weapon_range',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ để bắn hiệu ứng BANG! trong tầm vũ khí (không tính giới hạn 1 BANG!/lượt).',
  },
  'Pony Express': {
    color: 'green',
    category: 'draw',
    targetRequirement: 'none',
    descriptionVi: 'Thẻ xanh lá (chờ 1 lượt). Bỏ thẻ trong lượt của bạn để rút 3 lá bài.',
  },
  Dodge: {
    color: 'brown',
    category: 'defense',
    targetRequirement: 'none',
    hasMissedSymbol: true,
    descriptionVi: 'Đánh ngoài lượt để né 1 hiệu ứng BANG! và rút ngay 1 lá bài.',
  },
  Brawl: {
    color: 'brown',
    category: 'control',
    targetRequirement: 'none',
    requiresDiscardCost: true,
    descriptionVi: 'Chi phí: bỏ thêm 1 lá trên tay. Buộc tất cả người chơi khác bỏ 1 lá (từ tay hoặc trước mặt).',
  },
  Punch: {
    color: 'brown',
    category: 'attack',
    targetRequirement: 'distance_1',
    descriptionVi: 'Gây hiệu ứng BANG! vào người ở khoảng cách 1 (không tính vào giới hạn 1 BANG!/lượt).',
  },
  'Rag Time': {
    color: 'brown',
    category: 'control',
    targetRequirement: 'any_other_player',
    requiresDiscardCost: true,
    descriptionVi: 'Chi phí: bỏ thêm 1 lá trên tay. Lấy 1 lá bất kỳ từ một người chơi bất kỳ trên bàn.',
  },
  Springfield: {
    color: 'brown',
    category: 'attack',
    targetRequirement: 'any_other_player',
    requiresDiscardCost: true,
    descriptionVi: 'Chi phí: bỏ thêm 1 lá trên tay. Bắn hiệu ứng BANG! vào người chơi bất kỳ bất kể khoảng cách.',
  },
  Tequila: {
    color: 'brown',
    category: 'heal',
    targetRequirement: 'any_player',
    requiresDiscardCost: true,
    descriptionVi: 'Chi phí: bỏ thêm 1 lá trên tay. Chọn 1 người chơi bất kỳ (kể cả bạn) để hồi 1 máu.',
  },
  Whisky: {
    color: 'brown',
    category: 'heal',
    targetRequirement: 'none',
    requiresDiscardCost: true,
    descriptionVi: 'Chi phí: bỏ thêm 1 lá trên tay. Hồi ngay 2 máu cho bản thân (không vượt quá máu tối đa).',
  },
};

type RawCardSpec = [CardName, Suit, Rank];

const BASE_RAW_CARDS: RawCardSpec[] = [
  // BANG! (25)
  ['BANG!', 'spades', 'A'],
  ['BANG!', 'diamonds', 'A'],
  ['BANG!', 'diamonds', '2'],
  ['BANG!', 'diamonds', '3'],
  ['BANG!', 'diamonds', '4'],
  ['BANG!', 'diamonds', '5'],
  ['BANG!', 'diamonds', '6'],
  ['BANG!', 'diamonds', '7'],
  ['BANG!', 'diamonds', '8'],
  ['BANG!', 'diamonds', '9'],
  ['BANG!', 'diamonds', '10'],
  ['BANG!', 'diamonds', 'J'],
  ['BANG!', 'diamonds', 'Q'],
  ['BANG!', 'diamonds', 'K'],
  ['BANG!', 'clubs', '2'],
  ['BANG!', 'clubs', '3'],
  ['BANG!', 'clubs', '4'],
  ['BANG!', 'clubs', '5'],
  ['BANG!', 'clubs', '6'],
  ['BANG!', 'clubs', '7'],
  ['BANG!', 'clubs', '8'],
  ['BANG!', 'clubs', '9'],
  ['BANG!', 'hearts', 'Q'],
  ['BANG!', 'hearts', 'K'],
  ['BANG!', 'hearts', 'A'],
  // Missed! (12)
  ['Missed!', 'spades', '2'],
  ['Missed!', 'spades', '3'],
  ['Missed!', 'spades', '4'],
  ['Missed!', 'spades', '5'],
  ['Missed!', 'spades', '6'],
  ['Missed!', 'spades', '7'],
  ['Missed!', 'spades', '8'],
  ['Missed!', 'clubs', '10'],
  ['Missed!', 'clubs', 'J'],
  ['Missed!', 'clubs', 'Q'],
  ['Missed!', 'clubs', 'K'],
  ['Missed!', 'clubs', 'A'],
  // Beer (6)
  ['Beer', 'hearts', '6'],
  ['Beer', 'hearts', '7'],
  ['Beer', 'hearts', '8'],
  ['Beer', 'hearts', '9'],
  ['Beer', 'hearts', '10'],
  ['Beer', 'hearts', 'J'],
  // Cat Balou (4)
  ['Cat Balou', 'hearts', 'K'],
  ['Cat Balou', 'diamonds', '9'],
  ['Cat Balou', 'diamonds', '10'],
  ['Cat Balou', 'diamonds', 'J'],
  // Panic! (4)
  ['Panic!', 'hearts', 'J'],
  ['Panic!', 'hearts', 'Q'],
  ['Panic!', 'hearts', 'A'],
  ['Panic!', 'diamonds', '8'],
  // Duel (3)
  ['Duel', 'diamonds', 'Q'],
  ['Duel', 'spades', 'J'],
  ['Duel', 'clubs', '8'],
  // Indians! (2)
  ['Indians!', 'diamonds', 'K'],
  ['Indians!', 'diamonds', 'A'],
  // Gatling (1)
  ['Gatling', 'hearts', '10'],
  // Saloon (1)
  ['Saloon', 'hearts', '5'],
  // Stagecoach (2)
  ['Stagecoach', 'spades', '9'],
  ['Stagecoach', 'spades', '9'],
  // Wells Fargo (1)
  ['Wells Fargo', 'hearts', '3'],
  // General Store (2)
  ['General Store', 'clubs', '9'],
  ['General Store', 'spades', 'Q'],
  // Weapons (8)
  ['Volcanic', 'spades', '10'],
  ['Volcanic', 'clubs', '10'],
  ['Schofield', 'clubs', 'J'],
  ['Schofield', 'clubs', 'Q'],
  ['Schofield', 'spades', 'K'],
  ['Remington', 'clubs', 'K'],
  ['Rev. Carabine', 'clubs', 'A'],
  ['Winchester', 'spades', '8'],
  // Equipment & Hazards (9)
  ['Barrel', 'spades', 'Q'],
  ['Barrel', 'spades', 'K'],
  ['Scope', 'spades', 'A'],
  ['Mustang', 'hearts', '8'],
  ['Mustang', 'hearts', '9'],
  ['Jail', 'spades', '10'],
  ['Jail', 'spades', 'J'],
  ['Jail', 'hearts', '4'],
  ['Dynamite', 'hearts', '2'],
];

const DODGE_CITY_RAW_CARDS: RawCardSpec[] = [
  // Blue Equipment & Weapons (7)
  ['Barrel', 'clubs', 'A'],
  ['Binocular', 'diamonds', '10'],
  ['Dynamite', 'clubs', '10'],
  ['Hideout', 'diamonds', 'K'],
  ['Mustang', 'hearts', '5'],
  ['Remington', 'diamonds', '6'],
  ['Rev. Carabine', 'diamonds', '5'],
  // Green Cards (14)
  ['Bible', 'hearts', '10'],
  ['Buffalo Rifle', 'clubs', 'Q'],
  ['Can Can', 'clubs', 'J'],
  ['Canteen', 'hearts', '7'],
  ['Conestoga', 'clubs', '9'],
  ['Derringer', 'spades', '7'],
  ['Howitzer', 'spades', '9'],
  ['Iron Plate', 'diamonds', 'A'],
  ['Iron Plate', 'diamonds', 'Q'],
  ['Knife', 'hearts', '8'],
  ['Pepperbox', 'hearts', 'A'],
  ['Pony Express', 'diamonds', 'Q'],
  ['Sombrero', 'clubs', '7'],
  ['Ten Gallon Hat', 'diamonds', 'J'],
  // Brown Cards (19)
  ['BANG!', 'clubs', '5'],
  ['BANG!', 'clubs', '6'],
  ['BANG!', 'clubs', 'K'],
  ['BANG!', 'spades', '8'],
  ['Beer', 'hearts', '6'],
  ['Beer', 'spades', '6'],
  ['Brawl', 'spades', 'J'],
  ['Cat Balou', 'clubs', '8'],
  ['Dodge', 'hearts', '7'],
  ['Dodge', 'clubs', 'K'],
  ['General Store', 'spades', 'A'],
  ['Indians!', 'diamonds', '5'],
  ['Missed!', 'diamonds', '8'],
  ['Panic!', 'hearts', 'J'],
  ['Punch', 'clubs', '10'],
  ['Rag Time', 'hearts', '9'],
  ['Springfield', 'spades', 'K'],
  ['Tequila', 'clubs', '9'],
  ['Whisky', 'hearts', 'Q'],
];

function buildCards(raw: RawCardSpec[], expansion: Expansion, prefix: string): CardDefinition[] {
  return raw.map(([name, suit, rank], idx) => {
    const meta = CARD_METADATA[name];
    return {
      id: `${prefix}_${String(idx + 1).padStart(3, '0')}`,
      expansion,
      name,
      suit,
      rank,
      ...meta,
    };
  });
}

export const BASE_CARDS: readonly CardDefinition[] = buildCards(BASE_RAW_CARDS, 'base', 'base');
export const DODGE_CITY_CARDS: readonly CardDefinition[] = buildCards(DODGE_CITY_RAW_CARDS, 'dodge_city', 'dc');
export const ALL_CARDS: readonly CardDefinition[] = [...BASE_CARDS, ...DODGE_CITY_CARDS];

export function getCardsForMode(mode: 'base_only' | 'base_and_dodge_city'): CardDefinition[] {
  const source = mode === 'base_only' ? BASE_CARDS : ALL_CARDS;
  return source.map((c) => ({ ...c }));
}
