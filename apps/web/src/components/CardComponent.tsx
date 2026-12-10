import React from 'react';
import { Card } from '@spades/shared';
import './cards.css';

const SUIT_SYMBOLS: Record<string, string> = {
  spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣',
};

// Pixel sizes per use:
//   hand / handSm  the player's hand on desktop / phones
//   table / sm     a card played on the table on desktop / phones
//   xs             a card on the table on a phone with lots of players
//   lg             the face-down card on the dealer splash
//   fan            the tiny face-down cards above an opponent
//   md             default
const SIZES = {
  fan: { width: 18, height: 26, rankSize: 0, cornerSuit: 0, suitSize: 0, pad: 0, radius: 4 },
  sm: { width: 44, height: 64, rankSize: 13, cornerSuit: 11, suitSize: 20, pad: 4, radius: 7 },
  xs: { width: 38, height: 54, rankSize: 12, cornerSuit: 10, suitSize: 17, pad: 3, radius: 6 },
  table: { width: 56, height: 80, rankSize: 15, cornerSuit: 12, suitSize: 26, pad: 5, radius: 8 },
  md: { width: 56, height: 80, rankSize: 15, cornerSuit: 12, suitSize: 26, pad: 5, radius: 8 },
  lg: { width: 74, height: 106, rankSize: 17, cornerSuit: 14, suitSize: 34, pad: 6, radius: 9 },
  hand: { width: 70, height: 100, rankSize: 17, cornerSuit: 14, suitSize: 32, pad: 6, radius: 9 },
  handSm: { width: 56, height: 80, rankSize: 15, cornerSuit: 12, suitSize: 26, pad: 5, radius: 8 },
};

export type CardSize = keyof typeof SIZES;

interface CardProps {
  card: Card;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** Orange outline, used for the card that won the trick */
  win?: boolean;
  size?: CardSize;
  faceDown?: boolean;
}

export function CardComponent({ card, onClick, selected, disabled, win, size = 'md', faceDown }: CardProps) {
  const s = SIZES[size];
  const symbol = SUIT_SYMBOLS[card.suit];
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const isClickable = !!onClick && !disabled;

  if (faceDown) return <CardBack size={size} />;

  const cls = ['pc', isRed ? 'red' : '', selected ? 'sel' : '', disabled ? 'dim' : '', win ? 'win' : '', isClickable ? 'clickable' : '']
    .filter(Boolean).join(' ');

  const corner = (
    <>
      <span style={{ fontSize: s.rankSize }}>{card.rank}</span>
      <i style={{ fontSize: s.cornerSuit }}>{symbol}</i>
    </>
  );

  return (
    <div
      className={cls}
      style={{ width: s.width, height: s.height, minWidth: s.width, borderRadius: s.radius }}
      onClick={isClickable ? onClick : undefined}
      role={onClick ? 'button' : undefined}
      aria-label={`${card.rank} of ${card.suit}`}
      aria-disabled={onClick ? !isClickable : undefined}
    >
      <div className="pc-c" style={{ top: s.pad, left: s.pad + 1 }}>{corner}</div>
      <div className="pc-m" style={{ fontSize: s.suitSize }}>{symbol}</div>
      <div className="pc-c pc-b" style={{ bottom: s.pad, right: s.pad + 1 }}>{corner}</div>
    </div>
  );
}

export function CardBack({ size = 'md' }: { size?: CardSize }) {
  const s = SIZES[size];
  return <div className={`pc-back${size === 'fan' ? ' tiny' : ''}`} style={{ width: s.width, height: s.height, minWidth: s.width, borderRadius: s.radius }} />;
}