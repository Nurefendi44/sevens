import React, { useState, useEffect, useRef } from 'react';
import { audio } from '../services/audioService.js';
import { FastForward, Sparkles } from 'lucide-react';
import AvatarDisplay from './AvatarDisplay.jsx';
import '../styles/dealingAnimation.css';

const SUIT_COLORS = {
  spades: '#0f172a',
  hearts: '#dc2626',
  diamonds: '#dc2626',
  clubs: '#0f172a',
};

// Durasi animasi (ms). Total sekitar 4 detik, berapa pun jumlah kartunya.
const SHUFFLE_MS = 1400;
const DEAL_MS = 1000;
const DEAL_TICK_MS = 40;
const REVEAL_MS = 500;
const REVEAL_HOLD_MS = 500;
const FADE_OUT_MS = 200; // samakan dengan .dealing-fullscreen-overlay.fade-out

export default function ShuffleDealingAnimation({
  isActive,
  onComplete,
  playerHand = [],
  seats = {},
}) {
  // Animation Phases: 'shuffle' | 'dealing' | 'revealing' | 'done'
  const [phase, setPhase] = useState('shuffle');
  const [totalDealt, setTotalDealt] = useState(0);
  const [flyingCard, setFlyingCard] = useState(null); // { id, target: 'bottom'|'left'|'top'|'right' }
  const [flippedCards, setFlippedCards] = useState(new Set()); // Set of indices flipped to face-up
  const [isFadingOut, setIsFadingOut] = useState(false);

  const timerRef = useRef(null);
  const shuffleTimersRef = useRef([]);
  const dealIntervalRef = useRef(null);
  const revealIntervalRef = useRef(null);

  // Calculate dynamic seats & targets
  const activeTargets = [];
  if (seats.bottom) activeTargets.push('bottom');
  if (seats.left) activeTargets.push('left');
  if (seats.topPlayers && seats.topPlayers.length > 1) {
    seats.topPlayers.forEach((_, i) => activeTargets.push(`top_${i}`));
  } else if (seats.top) {
    activeTargets.push('top');
  }
  if (seats.right) activeTargets.push('right');

  const targets = activeTargets.length > 0 ? activeTargets : ['bottom', 'top'];
  const playerCount = targets.length;

  // Dynamic hand size based on active game (e.g. 26 for 2p, 17 for 3p, 13 for 4p, 10 for 5p, 8 for 6p)
  const cardsPerHand = playerHand && playerHand.length > 0
    ? playerHand.length
    : (playerCount === 2 ? 26 : playerCount === 3 ? 17 : playerCount === 5 ? 10 : playerCount === 6 ? 8 : 13);
  const totalCards = cardsPerHand * playerCount;

  // Kartu dibagikan berputar, jadi jumlah per kursi cukup diturunkan dari totalDealt
  const dealtTo = (seat) => {
    const idx = targets.findIndex((t) => t.startsWith(seat));
    return idx === -1 ? 0 : Math.max(0, Math.ceil((totalDealt - idx) / playerCount));
  };
  const bottomDealtCount = dealtTo('bottom');
  const leftDealtCount = dealtTo('left');
  const topDealtCount = dealtTo('top');
  const rightDealtCount = dealtTo('right');

  // Hand cards to display for user
  const displayHand = playerHand && playerHand.length > 0
    ? playerHand
    : Array.from({ length: cardsPerHand }, (_, i) => ({
        id: `mock-${i}`,
        rank: ((i % 13) + 1),
        suit: ['spades', 'hearts', 'diamonds', 'clubs'][i % 4],
        label: `${((i % 13) + 1)}`,
        symbol: ['♠', '♥', '♦', '♣'][i % 4],
      }));

  // Clean all timers
  const clearAllTimers = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (dealIntervalRef.current) clearInterval(dealIntervalRef.current);
    if (revealIntervalRef.current) clearInterval(revealIntervalRef.current);
    shuffleTimersRef.current.forEach((t) => clearTimeout(t));
    shuffleTimersRef.current = [];
  };

  useEffect(() => {
    if (!isActive) {
      clearAllTimers();
      setPhase('shuffle');
      setTotalDealt(0);
      setFlyingCard(null);
      setFlippedCards(new Set());
      setIsFadingOut(false);
      return;
    }

    // Reset state for new animation run
    setPhase('shuffle');
    setTotalDealt(0);
    setFlyingCard(null);
    setFlippedCards(new Set());
    setIsFadingOut(false);

    // STEP 1: KOCOK SINGKAT
    audio.shuffleSound();
    shuffleTimersRef.current.push(
      setTimeout(() => audio.riffleFlutterSound(), SHUFFLE_MS * 0.4),
      setTimeout(() => audio.deckCutTapSound(), SHUFFLE_MS * 0.9)
    );

    // STEP 2: BAGIKAN KARTU TERTUTUP
    // Dek besar dibagikan beberapa kartu per tick supaya durasinya tetap ~DEAL_MS
    timerRef.current = setTimeout(() => {
      setPhase('dealing');
      const cardsPerTick = Math.max(1, Math.ceil(totalCards / (DEAL_MS / DEAL_TICK_MS)));
      let dealt = 0;
      let tick = 0;

      dealIntervalRef.current = setInterval(() => {
        if (dealt >= totalCards) {
          clearInterval(dealIntervalRef.current);
          setFlyingCard(null);
          timerRef.current = setTimeout(startRevealPhase, 150);
          return;
        }

        const target = targets[tick % playerCount];
        tick++;
        dealt = Math.min(dealt + cardsPerTick, totalCards);

        setTotalDealt(dealt);
        setFlyingCard({ id: tick, target: target.startsWith('top') ? 'top' : target });
        audio.dealCardSound();
      }, DEAL_TICK_MS);
    }, SHUFFLE_MS);

    return () => {
      clearAllTimers();
    };
  }, [isActive, totalCards, cardsPerHand]);

  // ===========================================================================
  // STEP 3: REVEAL PHASE - FLIPPING FACE-DOWN CARDS TO FACE-UP 3D
  // ===========================================================================
  const startRevealPhase = () => {
    setPhase('revealing');
    let cardIdx = 0;

    revealIntervalRef.current = setInterval(() => {
      if (cardIdx >= cardsPerHand) {
        if (revealIntervalRef.current) clearInterval(revealIntervalRef.current);

        // All cards revealed! Play celebration fanfare and finish
        audio.revealFanfareSound();

        timerRef.current = setTimeout(() => {
          setIsFadingOut(true);
          timerRef.current = setTimeout(() => {
            setPhase('done');
            if (onComplete) onComplete();
          }, FADE_OUT_MS);
        }, REVEAL_HOLD_MS);
        return;
      }

      const flippedIdx = cardIdx;
      audio.cardFlipSound(flippedIdx);
      setFlippedCards((prev) => new Set([...prev, flippedIdx]));
      cardIdx++;
    }, Math.min(40, REVEAL_MS / cardsPerHand));
  };

  const handleSkip = () => {
    clearAllTimers();
    setIsFadingOut(true);
    setTimeout(() => {
      setPhase('done');
      if (onComplete) onComplete();
    }, FADE_OUT_MS);
  };

  if (!isActive || phase === 'done') return null;

  return (
    <div className={`dealing-fullscreen-overlay ${isFadingOut ? 'fade-out' : ''}`}>
      {/* Skip Button */}
      <button className="btn-skip-dealing" onClick={handleSkip} title="Lewati Animasi">
        <FastForward size={14} />
        <span>Lewati</span>
      </button>

      {/* TOP: Seat Pod */}
      {(seats.top || (seats.topPlayers && seats.topPlayers.length > 0)) ? (
        <div className="dealing-seat-pod seat-pod-top">
          <div className="seat-pod-avatar" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {seats.topPlayers && seats.topPlayers.length > 1
              ? seats.topPlayers.map((p, idx) => (
                  <AvatarDisplay key={p.id || idx} avatar={p.avatar} fallback="👤" size={22} />
                ))
              : <AvatarDisplay avatar={seats.top?.avatar} fallback="👤" size={24} />}
          </div>
          <div className="seat-pod-meta">
            <span className="seat-pod-name">
              {seats.topPlayers && seats.topPlayers.length > 1
                ? seats.topPlayers.map((p) => p.name).join(' & ')
                : seats.top?.name || 'Pemain Atas'}
            </span>
            <span className="seat-pod-count">
              🂠 {topDealtCount}/{cardsPerHand} kartu tertutup
            </span>
          </div>
        </div>
      ) : (
        <div className="dealing-seat-pod-empty top-empty" />
      )}

      {/* MIDDLE ROW: Left Seat, Center Deck / Riffle, Right Seat */}
      <div className="dealing-middle-arena">
        {/* LEFT: Seat Pod */}
        {seats.left ? (
          <div className="dealing-seat-pod seat-pod-left">
            <div className="seat-pod-avatar">
              <AvatarDisplay avatar={seats.left?.avatar} fallback="👤" size={24} />
            </div>
            <div className="seat-pod-meta">
              <span className="seat-pod-name">{seats.left?.name || 'Pemain Kiri'}</span>
              <span className="seat-pod-count">
                🂠 {leftDealtCount}/{cardsPerHand}
              </span>
            </div>
          </div>
        ) : (
          <div className="dealing-seat-pod-empty side-empty" />
        )}

        {/* CENTER TABLE: Shuffling Deck / Dealing Hub */}
        <div className="dealing-center-stage">
          {phase === 'shuffle' && (
            <div className="shuffle-stage">
              <div className="shuffle-riffle-cluster">
                <div className="riffle-packet riffle-left">
                  <div className="packet-card" />
                </div>
                <div className="center-deck-core">
                  <Sparkles size={26} className="shuffle-sparkle-icon" />
                  <span className="deck-sub-badge">{totalCards} KARTU</span>
                </div>
                <div className="riffle-packet riffle-right">
                  <div className="packet-card" />
                </div>
              </div>
            </div>
          )}

          {phase !== 'shuffle' && (
            <div className="dealing-hub">
              {/* Central Stack with visual card count remaining */}
              <div className="hub-deck-stack">
                <div className="stack-layer layer-3" />
                <div className="stack-layer layer-2" />
                <div className="stack-layer layer-1">
                  <span className="hub-card-icon">♠</span>
                  <small className="hub-card-count">
                    {Math.max(totalCards - totalDealt, 0)}
                  </small>
                </div>
              </div>

              {/* Active Flying Card Sliding to Player */}
              {flyingCard && (
                <div
                  key={flyingCard.id}
                  className={`flying-card-shot flight-to-${flyingCard.target}`}
                >
                  <div className="flying-card-inner">♠</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT: Seat Pod */}
        {seats.right ? (
          <div className="dealing-seat-pod seat-pod-right">
            <div className="seat-pod-avatar">
              <AvatarDisplay avatar={seats.right?.avatar} fallback="👤" size={24} />
            </div>
            <div className="seat-pod-meta">
              <span className="seat-pod-name">{seats.right?.name || 'Pemain Kanan'}</span>
              <span className="seat-pod-count">
                🂠 {rightDealtCount}/{cardsPerHand}
              </span>
            </div>
          </div>
        ) : (
          <div className="dealing-seat-pod-empty side-empty" />
        )}
      </div>

      {/* STATUS BANNER */}
      <div className="dealing-status-banner">
        <span className="status-pulse-dot" />
        <div className="status-banner-content">
          <div className="status-text-row">
            <span className="status-text">
              {phase === 'shuffle' && 'Mengocok kartu...'}
              {phase === 'dealing' &&
                `Membagikan kartu... (${totalDealt}/${totalCards})`}
              {phase === 'revealing' &&
                'Membuka kartu Anda...'}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM: Player Hand Tray with Flip Cards */}
      <div className="dealing-bottom-tray-area">
        <div className="bottom-tray-label">
          <span className="tray-player-name">{seats.bottom?.name || 'Kartu Tangan Anda'}</span>
          <span className="tray-card-counter">
            {phase === 'revealing'
              ? '✨ Terbuka & Tersusun'
              : `(${bottomDealtCount}/${cardsPerHand} kartu tertutup)`}
          </span>
        </div>

        {/* Hand Cards Fan (13 Cards) */}
        <div className="dealing-hand-row">
          {displayHand.map((card, index) => {
            const isDelivered = index < bottomDealtCount;
            const isFlipped = flippedCards.has(index);

            return (
              <div
                key={card.id || index}
                className={`card-flip-pod ${isDelivered ? 'is-delivered' : 'is-hidden'} ${
                  isFlipped ? 'is-revealed' : ''
                }`}
                style={{
                  '--card-index': index,
                  zIndex: 20 + index,
                }}
              >
                <div className={`card-flip-inner ${isFlipped ? 'flipped' : ''}`}>
                  {/* FACE 1: FRONT (Tertutup / Face-Down Casino Back) */}
                  <div className="card-face card-face-down">
                    <div className="face-down-pattern">
                      <div className="face-down-border">
                        <span className="face-down-emblem">♠</span>
                      </div>
                    </div>
                  </div>

                  {/* FACE 2: BACK (Terbuka / Face-Up Authentic Playing Card) */}
                  <div
                    className={`card-face card-face-up suit-${card.suit}`}
                    style={{ color: SUIT_COLORS[card.suit] || '#0f172a' }}
                  >
                    {/* Top Left Corner */}
                    <div className="card-corner-index top-left">
                      <span className="idx-rank">{card.label}</span>
                      <span className="idx-suit">{card.symbol}</span>
                    </div>

                    {/* Center Giant Suit */}
                    <div className="card-center-symbol">{card.symbol}</div>

                    {/* Bottom Right Corner */}
                    <div className="card-corner-index bottom-right">
                      <span className="idx-rank">{card.label}</span>
                      <span className="idx-suit">{card.symbol}</span>
                    </div>

                    {/* Shimmer light bar on reveal */}
                    {isFlipped && <div className="card-reveal-shimmer" />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
