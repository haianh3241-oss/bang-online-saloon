import type { Role } from './types.js';

export interface RoleMetadata {
  role: Role;
  nameVi: string;
  goalVi: string;
  colorClass: string;
}

export const ROLE_METADATA: Record<Role, RoleMetadata> = {
  sheriff: {
    role: 'sheriff',
    nameVi: 'Sheriff (Cảnh sát trưởng)',
    goalVi: 'Loại tất cả Outlaw và Renegade. Được lật ngửa từ đầu và cộng thêm 1 máu tối đa.',
    colorClass: '#eab308',
  },
  deputy: {
    role: 'deputy',
    nameVi: 'Deputy (Phó cảnh sát)',
    goalVi: 'Bảo vệ Sheriff và loại tất cả Outlaw, Renegade. Thắng cùng Sheriff.',
    colorClass: '#3b82f6',
  },
  outlaw: {
    role: 'outlaw',
    nameVi: 'Outlaw (Ngoài vòng pháp luật)',
    goalVi: 'Tiêu diệt Sheriff! (Hoặc thắng khi Sheriff chết mà không còn đúng 1 Renegade sống sót duy nhất).',
    colorClass: '#ef4444',
  },
  renegade: {
    role: 'renegade',
    nameVi: 'Renegade (Kẻ phản bội)',
    goalVi: 'Trở thành người sống sót cuối cùng duy nhất trên bàn (hạ Sheriff sau cùng).',
    colorClass: '#a855f7',
  },
};

export const ROLE_DISTRIBUTIONS: Record<number, Role[]> = {
  3: ['deputy', 'renegade', 'outlaw'],
  4: ['sheriff', 'outlaw', 'outlaw', 'renegade'],
  5: ['sheriff', 'deputy', 'outlaw', 'outlaw', 'renegade'],
  6: ['sheriff', 'deputy', 'deputy', 'outlaw', 'outlaw', 'renegade'],
  7: ['sheriff', 'deputy', 'deputy', 'outlaw', 'outlaw', 'outlaw', 'renegade'],
  8: ['sheriff', 'deputy', 'deputy', 'outlaw', 'outlaw', 'outlaw', 'renegade', 'renegade'],
};

/** 3-player special hunt order: Deputy -> Renegade -> Outlaw -> Deputy */
export const THREE_PLAYER_HUNT_TARGETS: Record<Exclude<Role, 'sheriff'>, Role> = {
  deputy: 'renegade',
  renegade: 'outlaw',
  outlaw: 'deputy',
};
