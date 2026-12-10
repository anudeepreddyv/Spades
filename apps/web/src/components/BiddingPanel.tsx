import React from 'react';
import { PublicGameState, BidValue } from '@spades/shared';
import { useScreenSize } from '../hooks/useScreenSize';
import './panels.css';

interface BiddingPanelProps {
  state: PublicGameState;
  onBid: (bid: BidValue) => void;
}

export function BiddingPanel({ state, onBid }: BiddingPanelProps) {
  const { isMobile } = useScreenSize();
  const isMyTurn = state.players[state.currentPlayerIndex]?.id === state.myPlayerId;
  const maxBid = state.round;
  const myBid = state.bids[state.myPlayerId] as number | null | undefined;
  const currentBidder = state.players[state.currentPlayerIndex];
  const dealer = state.players[state.dealerIndex];

  // Max 4 per row on mobile, 7 on desktop — keeps buttons large enough to tap
  const maxPerRow = isMobile ? 4 : 7;
  const cols = Math.min(maxBid + 1, maxPerRow);

  return (
    <div className={`bp${isMobile ? ' compact' : ''}`}>
      <h3 className="bp-title">{isMyTurn ? 'Place your bid' : 'Bidding'}</h3>

      <div className="bp-meta">
        Round <b>{state.round}</b>/13 · {maxBid} card{maxBid !== 1 ? 's' : ''} · Dealer: <b>{dealer?.name}</b>
      </div>

      {isMyTurn
        ? <p className="bp-ask">How many tricks will you win?</p>
        : <p className="bp-ask">Waiting for <b>{currentBidder?.name}</b> to bid…</p>}

      {myBid !== null && myBid !== undefined && (
        <div className="bp-mine">Your bid<b>{myBid as number}</b></div>
      )}

      {isMyTurn && (
        <div className="bp-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: maxBid + 1 }, (_, n) => (
            <button key={n} type="button" onClick={() => onBid(n as BidValue)}>{n}</button>
          ))}
        </div>
      )}

      <div className="bp-list">
        {state.players.map(p => {
          const isMe = p.id === state.myPlayerId;
          const isBidding = p.id === currentBidder?.id;
          const bid = state.bids[p.id];
          return (
            <div key={p.id} className={`bp-row${isMe ? ' me' : ''}${isBidding && !isMe ? ' turn' : ''}`}>
              <span className="n">{p.name}{isMe ? ' (you)' : ''}</span>
              {bid === null || bid === undefined
                ? <span className="v none">—</span>
                : <span className="v">{bid as number}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
