import type { BoardCardCode, BoardCell } from '../types/game';

/**
 * Susunan spiral standar resmi papan Sequence 10x10.
 * - 4 sudut adalah FREE space.
 * - 48 kartu unik (tanpa Jack dan Joker) muncul tepat 2 kali (96 kotak).
 */
export const SEQUENCE_BOARD_LAYOUT: readonly (readonly BoardCardCode[])[] = [
  ['FREE', '2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', 'FREE'],
  ['6C', '5C', '4C', '3C', '2C', 'AH', 'KH', 'QH', '10H', '10S'],
  ['7C', 'AS', '2D', '3D', '4D', '5D', '6D', '7D', '9H', 'QS'],
  ['8C', 'KS', '6C', '5C', '4C', '3C', '2C', '8D', '8H', 'KS'],
  ['9C', 'QS', '7C', '6H', '5H', '4H', 'AH', '9D', '7H', 'AS'],
  ['10C', '10S', '8C', '7H', '2H', '3H', 'KH', '10D', '6H', '2D'],
  ['QC', '9S', '9C', '8H', '9H', '10H', 'QH', 'QD', '5H', '3D'],
  ['KC', '8S', '10C', 'QC', 'KC', 'AC', 'AD', 'KD', '4H', '4D'],
  ['AC', '7S', '6S', '5S', '4S', '3S', '2S', '2H', '3H', '5D'],
  ['FREE', 'AD', 'KD', 'QD', '10D', '9D', '8D', '7D', '6D', 'FREE'],
];

export const BOARD_SIZE = 10;

export function isCornerCell(row: number, col: number): boolean {
  return (
    (row === 0 && col === 0) ||
    (row === 0 && col === BOARD_SIZE - 1) ||
    (row === BOARD_SIZE - 1 && col === 0) ||
    (row === BOARD_SIZE - 1 && col === BOARD_SIZE - 1)
  );
}

export function createInitialBoard(): BoardCell[][] {
  return SEQUENCE_BOARD_LAYOUT.map((rowCards, row) =>
    rowCards.map((card, col) => ({
      row,
      col,
      card,
      chip: null,
      locked: false,
    })),
  );
}
