import type { CharacterDefinition, CharacterId } from './types.js';

export const BASE_CHARACTERS: readonly CharacterDefinition[] = [
  {
    id: 'bart_cassidy',
    name: 'Bart Cassidy',
    expansion: 'base',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Mỗi lần mất 1 máu, bạn được rút ngay 1 lá bài.',
  },
  {
    id: 'black_jack',
    name: 'Black Jack',
    expansion: 'base',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Lật ngửa lá thứ hai khi rút bài đầu lượt; nếu là chất Cơ (♥) hoặc Rô (♦), rút thêm 1 lá nữa.',
  },
  {
    id: 'calamity_janet',
    name: 'Calamity Janet',
    expansion: 'base',
    maxHp: 4,
    category: 'offense',
    descriptionVi: 'Có thể dùng lá BANG! như Missed! và dùng Missed! như BANG! (vẫn tuân theo giới hạn 1 BANG!/lượt).',
  },
  {
    id: 'el_gringo',
    name: 'El Gringo',
    expansion: 'base',
    maxHp: 3,
    category: 'punish',
    descriptionVi: 'Mỗi khi bị người khác gây sát thương, bạn lấy ngẫu nhiên 1 lá bài từ tay người đó.',
  },
  {
    id: 'jesse_jones',
    name: 'Jesse Jones',
    expansion: 'base',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Lá rút đầu tiên ở giai đoạn rút bài có thể chọn lấy ngẫu nhiên từ tay một người chơi khác.',
  },
  {
    id: 'jourdonnais',
    name: 'Jourdonnais',
    expansion: 'base',
    maxHp: 4,
    category: 'defense',
    descriptionVi: 'Luôn có hiệu ứng Barrel nội tại (khi bị BANG!, có thể lật Draw! kiếm chất Cơ để né).',
  },
  {
    id: 'kit_carlson',
    name: 'Kit Carlson',
    expansion: 'base',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Giai đoạn rút bài: nhìn 3 lá đầu chồng bài rút, chọn giữ 2 lá và đặt lá còn lại về đỉnh chồng bài.',
  },
  {
    id: 'lucky_duke',
    name: 'Lucky Duke',
    expansion: 'base',
    maxHp: 4,
    category: 'utility',
    descriptionVi: 'Mỗi lần phải lật Draw!, bạn lật 2 lá và tự chọn 1 lá làm kết quả.',
  },
  {
    id: 'paul_regret',
    name: 'Paul Regret',
    expansion: 'base',
    maxHp: 3,
    category: 'defense',
    descriptionVi: 'Luôn có hiệu ứng Mustang nội tại (người khác luôn nhìn thấy bạn xa hơn 1 khoảng cách).',
  },
  {
    id: 'pedro_ramirez',
    name: 'Pedro Ramirez',
    expansion: 'base',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Lá rút đầu tiên ở giai đoạn rút bài có thể lấy lá trên cùng của chồng bài bỏ.',
  },
  {
    id: 'rose_doolan',
    name: 'Rose Doolan',
    expansion: 'base',
    maxHp: 4,
    category: 'utility',
    descriptionVi: 'Luôn có hiệu ứng Scope nội tại (bạn luôn nhìn người chơi khác gần hơn 1 khoảng cách).',
  },
  {
    id: 'sid_ketchum',
    name: 'Sid Ketchum',
    expansion: 'base',
    maxHp: 4,
    category: 'resource_convert',
    descriptionVi: 'Trong lượt của mình, có thể bỏ 2 lá bài từ tay để hồi 1 máu; có thể lặp lại nhiều lần.',
  },
  {
    id: 'slab_the_killer',
    name: 'Slab the Killer',
    expansion: 'base',
    maxHp: 4,
    category: 'offense',
    descriptionVi: 'Lá BANG! của bạn cần tới 2 lá Missed! để chặn; Barrel thành công chỉ tính như 1 Missed!.',
  },
  {
    id: 'suzy_lafayette',
    name: 'Suzy Lafayette',
    expansion: 'base',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Ngay khi trên tay không còn lá bài nào, lập tức rút 1 lá bài.',
  },
  {
    id: 'vulture_sam',
    name: 'Vulture Sam',
    expansion: 'base',
    maxHp: 4,
    category: 'punish',
    descriptionVi: 'Mỗi khi có nhân vật bị loại khỏi ván, bạn nhận toàn bộ bài trên tay và trước mặt của người đó.',
  },
  {
    id: 'willy_the_kid',
    name: 'Willy the Kid',
    expansion: 'base',
    maxHp: 4,
    category: 'offense',
    descriptionVi: 'Có thể đánh không giới hạn số lá BANG! trong lượt của bạn.',
  },
];

export const DODGE_CITY_CHARACTERS: readonly CharacterDefinition[] = [
  {
    id: 'apache_kid',
    name: 'Apache Kid',
    expansion: 'dodge_city',
    maxHp: 3,
    category: 'defense',
    descriptionVi: 'Không bị ảnh hưởng bởi các lá bài chất Rô (♦) do người khác chơi (ngoại lệ: vẫn có thể đấu BANG! chất Rô trong Duel).',
  },
  {
    id: 'belle_star',
    name: 'Belle Star',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'offense',
    descriptionVi: 'Trong lượt của bạn, toàn bộ thẻ xanh dương và xanh lá trước mặt người chơi khác bị vô hiệu hóa.',
  },
  {
    id: 'bill_noface',
    name: 'Bill Noface',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Ở giai đoạn rút bài, rút 1 lá cộng thêm 1 lá cho mỗi điểm máu bạn đã mất.',
  },
  {
    id: 'chuck_wengam',
    name: 'Chuck Wengam',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'resource_convert',
    descriptionVi: 'Trong lượt có thể tự mất 1 máu để rút 2 lá; lặp lại được nhưng không được tự mất giọt máu cuối cùng.',
  },
  {
    id: 'doc_holyday',
    name: 'Doc Holyday',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'offense',
    descriptionVi: 'Một lần mỗi lượt, bỏ 2 lá bất kỳ từ tay để bắn hiệu ứng BANG! vào mục tiêu trong tầm vũ khí (không tính giới hạn 1 BANG!).',
  },
  {
    id: 'elena_fuente',
    name: 'Elena Fuente',
    expansion: 'dodge_city',
    maxHp: 3,
    category: 'defense',
    descriptionVi: 'Có thể sử dụng bất kỳ lá bài nào trên tay như một lá Missed!.',
  },
  {
    id: 'greg_digger',
    name: 'Greg Digger',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'punish',
    descriptionVi: 'Mỗi khi một nhân vật khác bị loại khỏi ván, bạn được hồi 2 máu (không vượt quá máu tối đa).',
  },
  {
    id: 'herb_hunter',
    name: 'Herb Hunter',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'punish',
    descriptionVi: 'Mỗi khi một nhân vật khác bị loại khỏi ván, bạn rút thêm 2 lá (nếu tự tay loại Outlaw, tổng thưởng là 5 lá).',
  },
  {
    id: 'jose_delgado',
    name: 'José Delgado',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'resource_convert',
    descriptionVi: 'Trong lượt có thể bỏ 1 thẻ xanh dương từ tay để rút 2 lá; tối đa 2 lần mỗi lượt.',
  },
  {
    id: 'molly_stark',
    name: 'Molly Stark',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Khi đánh hoặc tự nguyện bỏ Missed!, Beer hoặc BANG! ngoài lượt của bạn, rút 1 lá bài (bị ép bỏ không tính).',
  },
  {
    id: 'pat_brennan',
    name: 'Pat Brennan',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'card_advantage',
    descriptionVi: 'Ở giai đoạn rút bài, có thể lấy 1 thẻ xanh dương hoặc xanh lá đang đặt trước mặt người chơi khác thay cho 2 lá rút.',
  },
  {
    id: 'pixie_pete',
    name: 'Pixie Pete',
    expansion: 'dodge_city',
    maxHp: 3,
    category: 'card_advantage',
    descriptionVi: 'Ở giai đoạn rút bài, rút 3 lá thay vì 2.',
  },
  {
    id: 'sean_mallory',
    name: 'Sean Mallory',
    expansion: 'dodge_city',
    maxHp: 3,
    category: 'utility',
    descriptionVi: 'Giới hạn bài trên tay cuối lượt của bạn lên tới 10 lá thay vì theo số máu hiện tại.',
  },
  {
    id: 'tequila_joe',
    name: 'Tequila Joe',
    expansion: 'dodge_city',
    maxHp: 4,
    category: 'defense',
    descriptionVi: 'Mỗi lá Beer của bạn hồi 2 máu thay vì 1 (Tequila, Saloon, Canteen vẫn hồi 1 máu).',
  },
  {
    id: 'vera_custer',
    name: 'Vera Custer',
    expansion: 'dodge_city',
    maxHp: 3,
    category: 'utility',
    descriptionVi: 'Đầu lượt, trước khi rút bài, chọn sao chép năng lực của một nhân vật còn sống trên bàn cho tới đầu lượt kế tiếp.',
  },
];

export const ALL_CHARACTERS: readonly CharacterDefinition[] = [
  ...BASE_CHARACTERS,
  ...DODGE_CITY_CHARACTERS,
];

export const CHARACTER_BY_ID: Record<CharacterId, CharacterDefinition> = Object.fromEntries(
  ALL_CHARACTERS.map((char) => [char.id, char]),
) as Record<CharacterId, CharacterDefinition>;

export function getCharactersForMode(
  mode: 'base_only' | 'base_and_dodge_city',
  playerCount: number,
): CharacterDefinition[] {
  // If base_only and 6-7 players want 3 unique choices each (18-21 > 16), include Dodge City pool only if needed,
  // otherwise strict Base 16 characters when playerCount * 3 <= 16 (i.e. <= 5 players).
  if (mode === 'base_only' && playerCount * 3 <= BASE_CHARACTERS.length) {
    return BASE_CHARACTERS.map((c) => ({ ...c }));
  }
  if (mode === 'base_only') {
    // Keep base_only strictly base characters if <= 5, or allow 2 choices per player if 6-7 to preserve strict Base pool without duplicates
    return BASE_CHARACTERS.map((c) => ({ ...c }));
  }
  return ALL_CHARACTERS.map((c) => ({ ...c }));
}
