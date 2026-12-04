/**
 * REMI JENGKES CONSTANTS
 */

export const GAME_STATUS_JENGKES = {
  PLAYING: 'PLAYING',
  GAME_OVER: 'GAME_OVER',
};

export const TURN_PHASE_JENGKES = {
  DRAW: 'DRAW',
  MELD_AND_DISCARD: 'MELD_AND_DISCARD',
  ROUND_OVER: 'ROUND_OVER',
};

export const JENGKES_TIERS = {
  NUMBER: 'NUMBER', // 2 - 10
  COURT: 'COURT',   // J, Q, K
  ACE: 'ACE',       // A
  JOKER: 'JOKER',   // Wildcard
};

export const JENGKES_BASE_POINTS = {
  NUMBER: 5,
  COURT: 10,
  ACE: 15,
  JOKER: 25,
};

export const JENGKES_PENTUNG_MULTIPLIER = 10;

export const JENGKES_DEFAULT_CONFIG = {
  playerCount: 4,
  initialHandSize: 7,
};
