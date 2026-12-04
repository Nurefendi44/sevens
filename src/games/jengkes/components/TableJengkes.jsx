import React, { useState, useMemo, useEffect, useRef } from 'react';
import CardView from '../../../components/CardView.jsx';
import AvatarDisplay from '../../../components/AvatarDisplay.jsx';
import { resolvePlayerAvatar } from '../../../services/leaderboardService.js';
import { TURN_PHASE_JENGKES, JENGKES_TIERS } from '../engine/constantsJengkes.js';
import {
  isJengkesJoker,
  validateJengkesMeld,
  checkPendingDiscardSatisfied,
  getJengkesCardTier,
  getJengkesPentungPoints,
} from '../engine/jengkesEngine.js';
import {
  Layers,
  ArrowDownToLine,
  Sparkles,
  Trash2,
  RotateCcw,
  HelpCircle,
  AlertTriangle,
  Flame,
  X,
} from 'lucide-react';
import '../../../styles/jengkes.css';

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function TableJengkes({
  gameState,
  myPlayerId,
  isMyTurn,
  onDrawDeck,
  onDrawDiscard,
  onUndoDiscardDraw,
  onMeldCards,
  onDiscardCard,
  isMultiplayer = false,
  onOpenRules,
  onReclaimControl,
  turnDuration = 0,
  speakingPlayers = new Set(),
}) {
  const [selectedCards, setSelectedCards] = useState([]);
  const [discardTakeCount, setDiscardTakeCount] = useState(1);
  const [hoveredTakeCount, setHoveredTakeCount] = useState(null);
  const [actionAlert, setActionAlert] = useState(null);
  const discardFanRef = useRef(null);

  useEffect(() => {
    if (!actionAlert) return;
    const t = setTimeout(() => setActionAlert(null), 3500);
    return () => clearTimeout(t);
  }, [actionAlert]);

  const discardLen = gameState?.discardPile?.length || 0;
  useEffect(() => {
    if (discardFanRef.current) {
      discardFanRef.current.scrollLeft = discardFanRef.current.scrollWidth;
    }
  }, [discardLen]);

  const isGameReady = Boolean(
    gameState &&
      Array.isArray(gameState.players) &&
      gameState.players.length > 0 &&
      gameState.hands &&
      (!isMultiplayer || !myPlayerId || gameState.players.some((p) => p.id === myPlayerId))
  );

  const meldEval = useMemo(() => {
    if (selectedCards.length < 3) return null;
    return validateJengkesMeld(selectedCards, gameState?.deckCount || 1, gameState?.jokerIndicatorCard);
  }, [selectedCards, gameState?.deckCount, gameState?.jokerIndicatorCard]);

  const pendingCheck = useMemo(() => {
    return checkPendingDiscardSatisfied(
      gameState?.pendingDiscardRule,
      gameState?.meldedThisTurn || []
    );
  }, [gameState?.pendingDiscardRule, gameState?.meldedThisTurn]);

  if (!isGameReady) {
    return (
      <div
        className="jengkes-table-felt"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '65vh',
          gap: '1.25rem',
        }}
      >
        <div className="pulsing-green-dot" style={{ width: 18, height: 18 }} />
        <div style={{ color: '#fbbf24', fontSize: '1.15rem', fontWeight: 700 }}>
          Menyiapkan Meja Remi Jengkes...
        </div>
        <p style={{ color: '#94a3b8', fontSize: '0.85rem', margin: 0 }}>
          Mengocok dek + Joker dan membagikan 7 kartu awal...
        </p>
      </div>
    );
  }

  const isDedicatedViewer =
    isMultiplayer ||
    (myPlayerId && gameState.players.some((p) => p.id === myPlayerId && p.isHuman));
  const myPlayer = isDedicatedViewer
    ? gameState.players.find((p) => p.id === myPlayerId) || gameState.players[0]
    : gameState.players.find((p) => p.id === gameState.currentPlayer) || gameState.players[0];

  const myHand = Array.isArray(gameState.hands?.[myPlayer?.id])
    ? gameState.hands[myPlayer.id].filter(Boolean)
    : [];
  const myMelds = Array.isArray(gameState.melds?.[myPlayer?.id])
    ? gameState.melds[myPlayer.id]
    : [];
  const opponentPlayers = (gameState.players || []).filter((p) => p && p.id !== myPlayer?.id);

  const discardPile = gameState.discardPile || [];
  const maxDiscardTake = Math.min(
    discardPile.length,
    Math.max(1, (gameState.players?.length || 2) - 1)
  );
  const effectiveTakeCount = Math.max(1, Math.min(discardTakeCount, maxDiscardTake));

  const isDrawPhase = gameState.turnPhase === TURN_PHASE_JENGKES.DRAW;
  const isMeldDiscardPhase = gameState.turnPhase === TURN_PHASE_JENGKES.MELD_AND_DISCARD;
  const pendingIds = new Set(gameState.pendingDiscardRule?.takenCardIds || []);
  const unsatisfiedGroupIds = new Set(pendingCheck.unsatisfiedGroupCardIds || []);
  const hasOpenedMeld = myMelds.length > 0;
  const jokerIndicatorCard = gameState.jokerIndicatorCard || null;
  const hasNonAceInHand = myHand.some((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.ACE);

  // Pentung warning: any opponent has <= 3 cards and player selected A or JOKER to discard
  const minOpponentCards = Math.min(
    ...opponentPlayers.map((p) => (gameState.hands?.[p.id] || []).length),
    99
  );
  const selectedSingle = selectedCards.length === 1 ? selectedCards[0] : null;
  const selectedSingleTier = selectedSingle ? getJengkesCardTier(selectedSingle, jokerIndicatorCard) : null;
  const isAceDiscardBlocked =
    isMyTurn &&
    isMeldDiscardPhase &&
    selectedSingleTier === JENGKES_TIERS.ACE &&
    !hasOpenedMeld &&
    hasNonAceInHand;
  const isPentungDanger =
    isMyTurn &&
    isMeldDiscardPhase &&
    minOpponentCards <= 3 &&
    selectedSingle &&
    (selectedSingleTier === JENGKES_TIERS.ACE ||
      selectedSingleTier === JENGKES_TIERS.JOKER ||
      selectedSingleTier === JENGKES_TIERS.COURT);

  const toggleSelectCard = (card) => {
    setSelectedCards((prev) => {
      const exists = prev.some((c) => c.id === card.id);
      return exists ? prev.filter((c) => c.id !== card.id) : [...prev, card];
    });
  };

  const handleMeldClick = () => {
    if (!isMyTurn || !isMeldDiscardPhase) {
      setActionAlert('Ambil kartu dari Dek atau Buangan terlebih dahulu!');
      return;
    }
    if (selectedCards.length < 3) {
      setActionAlert('Pilih minimal 3 kartu untuk diturunkan sebagai rangkaian.');
      return;
    }
    if (!meldEval?.isValid) {
      setActionAlert(meldEval?.error || 'Kombinasi rangkaian tidak sah!');
      return;
    }
    onMeldCards(selectedCards);
    setSelectedCards([]);
    setActionAlert(null);
  };

  const handleDiscardClick = () => {
    if (!isMyTurn || !isMeldDiscardPhase) {
      setActionAlert('Ambil kartu terlebih dahulu sebelum membuang kartu!');
      return;
    }
    if (selectedCards.length !== 1) {
      setActionAlert('Pilih tepat 1 kartu untuk dibuang.');
      return;
    }
    if (!pendingCheck.satisfied) {
      setActionAlert(pendingCheck.reason);
      return;
    }
    if (isAceDiscardBlocked) {
      setActionAlert('Anda tidak boleh membuang kartu As sebelum menurunkan minimal 1 rangkaian!');
      return;
    }
    onDiscardCard(selectedCards[0]);
    setSelectedCards([]);
    setActionAlert(null);
  };

  return (
    <div className="jengkes-table-felt">
      <div className="jengkes-watermark">✦ REMI JENGKES ARENA ✦</div>

      {/* Top Info Pill: Deck Mode & Turn Phase */}
      <div className="jengkes-top-status-bar">
        <span className="jengkes-deck-badge">
          <Layers size={13} />
          <span>
            {gameState.deckCount >= 2
              ? 'Double Deck (2 Dek • 104 Kartu)'
              : 'Single Deck (1 Dek • 52 Kartu)'}
          </span>
        </span>
        <span className="jengkes-phase-badge">
          {isMyTurn
            ? isDrawPhase
              ? '📥 Fase 1: Ambil dari Dek atau Buangan'
              : '✨ Fase 2: Turunkan Rangkaian atau Buang 1 Kartu'
            : `⏳ Menunggu ${gameState.players.find((p) => p.id === gameState.currentPlayer)?.name || 'Pemain'}...`}
        </span>
      </div>

      {/* Floating Error / Alert Banner */}
      {actionAlert && (
        <div className="jengkes-alert-banner" role="alert">
          <AlertTriangle size={16} />
          <span>{actionAlert}</span>
          <button type="button" onClick={() => setActionAlert(null)} aria-label="Tutup">
            <X size={14} />
          </button>
        </div>
      )}

      {/* OPPONENTS ROW (Supports up to 6 opponents = 7 players total) */}
      <div className="jengkes-opponents-row">
        {opponentPlayers.map((p) => {
          const isTurn = gameState.currentPlayer === p.id;
          const handCount = gameState.hands?.[p.id]?.length || 0;
          const pMelds = gameState.melds?.[p.id] || [];
          return (
            <div
              key={p.id}
              className={`jengkes-opponent-card ${isTurn ? 'active-turn' : ''}`}
            >
              <div className="jengkes-opp-header">
                <span className={`opp-avatar ${speakingPlayers?.has?.(p.id) ? 'speaking-avatar-ring' : ''}`}>
                  <AvatarDisplay
                    avatar={resolvePlayerAvatar(p, '🤖')}
                    fallback="🤖"
                    size={22}
                    playerName={p.name}
                  />
                </span>
                <span className="opp-name">
                  {p.name} • <strong>{handCount}</strong> 🂠
                </span>
                {p.isBotTakeover ? (
                  <span className="jengkes-afk-badge">🤖 AFK</span>
                ) : isTurn ? (
                  <span className="jengkes-turn-pill">
                    Giliran {turnDuration > 0 ? `(${formatTime(turnDuration)})` : ''}
                  </span>
                ) : null}
              </div>

              {pMelds.length > 0 && (
                <div className="jengkes-opp-melds">
                  {pMelds.map((m) => (
                    <span key={m.id} className="jengkes-mini-meld-pill">
                      {m.cards.map((c) => `${c.label}${c.isJoker ? '' : c.symbol}`).join(' ')}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* CENTER ARENA: Draw Pile, Joker Indicator & Discard Pile */}
      <div className="jengkes-center-arena">
        {/* DRAW PILE */}
        <div className="jengkes-pile-box">
          <span className="pile-title">Dek Utama ({gameState.deck?.length || 0})</span>
          <button
            type="button"
            className={`jengkes-draw-deck-btn ${
              isMyTurn && isDrawPhase && (gameState.deck?.length || 0) > 0 ? 'can-act' : ''
            }`}
            disabled={!isMyTurn || !isDrawPhase || (gameState.deck?.length || 0) === 0}
            onClick={() => onDrawDeck && onDrawDeck()}
            title={
              (gameState.deck?.length || 0) === 0
                ? 'Dek Utama sudah habis'
                : 'Klik untuk mengambil 1 kartu dari Dek Utama'
            }
          >
            <CardView faceDown />
            {isMyTurn && isDrawPhase && (gameState.deck?.length || 0) > 0 && (
              <span className="pile-action-hint">
                <ArrowDownToLine size={13} /> Ambil 1
              </span>
            )}
          </button>
          {isMyTurn && isDrawPhase && (gameState.deck?.length || 0) === 0 && (
            <button
              type="button"
              className="btn-take-discard"
              style={{ background: 'linear-gradient(135deg, #ef4444, #dc2626)', color: '#fff', borderColor: '#f87171' }}
              onClick={() => onDrawDeck && onDrawDeck()}
              title="Dek habis & tidak mengambil buangan — akhiri ronde dan hitung skor"
            >
              <span>Dek Habis • Hitung Skor</span>
            </button>
          )}
        </div>

        {/* JOKER INDICATOR */}
        {gameState.jokerIndicatorCard && (
          <div className="jengkes-pile-box jengkes-joker-indicator-box">
            <span className="pile-title">Indikator Joker</span>
            <div className="jengkes-joker-card-wrap">
              <CardView card={gameState.jokerIndicatorCard} mini />
            </div>
            <span className="jengkes-joker-indicator-label">
              🃏 Semua {gameState.jokerIndicatorCard.label} = Joker
            </span>
          </div>
        )}

        {/* DISCARD PILE */}
        <div className="jengkes-pile-box jengkes-discard-box">
          <div className="pile-header-row">
            <span className="pile-title">
              Tumpukan Buangan ({discardPile.length}) • Maks ambil {maxDiscardTake}
            </span>
          </div>

          <div
            ref={discardFanRef}
            className="jengkes-discard-fan"
            onMouseLeave={() => setHoveredTakeCount(null)}
          >
            {discardPile.length === 0 ? (
              <div className="discard-empty-slot">Kosong</div>
            ) : (
              discardPile.map((entry, idx) => {
                const distFromTop = discardPile.length - idx;
                const isInTakeZone = distFromTop <= maxDiscardTake;
                const previewTake = hoveredTakeCount !== null ? hoveredTakeCount : effectiveTakeCount;
                const isSelectedForTake =
                  isMyTurn && isDrawPhase && isInTakeZone && distFromTop <= previewTake;
                return (
                  <div
                    key={entry.card.id || idx}
                    className={`discard-fan-card ${
                      isInTakeZone ? 'in-take-zone' : 'is-locked'
                    } ${isSelectedForTake ? 'will-take' : ''}`}
                    style={{ zIndex: idx + 1 }}
                    onMouseEnter={() => {
                      if (isMyTurn && isDrawPhase && isInTakeZone) {
                        setHoveredTakeCount(distFromTop);
                      }
                    }}
                    onClick={() => {
                      if (isMyTurn && isDrawPhase && isInTakeZone) {
                        setDiscardTakeCount(distFromTop);
                      }
                    }}
                    title={
                      isMyTurn && isDrawPhase && isInTakeZone
                        ? `Klik untuk memilih ambil ${distFromTop} kartu teratas`
                        : `${entry.card.label}${entry.card.symbol || ''} (Sudah terkunci di tumpukan)`
                    }
                  >
                    <CardView card={entry.card} mini />
                    {distFromTop === 1 && <span className="discard-top-tag">TERATAS</span>}
                  </div>
                );
              })
            )}
          </div>

          {isMyTurn && isDrawPhase && discardPile.length > 0 && (
            <div className="discard-take-controls">
              {maxDiscardTake > 1 && (
                <div className="take-count-stepper">
                  {[...Array(maxDiscardTake)].map((_, i) => {
                    const n = i + 1;
                    return (
                      <button
                        key={n}
                        type="button"
                        className={`take-num-btn ${effectiveTakeCount === n ? 'active' : ''}`}
                        onClick={() => setDiscardTakeCount(n)}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                className="btn-take-discard"
                onClick={() => onDrawDiscard && onDrawDiscard(effectiveTakeCount)}
              >
                <ArrowDownToLine size={14} />
                <span>Ambil {effectiveTakeCount} Buangan (Wajib Rangkai)</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MANDATORY MELD WARNING WHEN DRAWING FROM DISCARD */}
      {isMyTurn && gameState.pendingDiscardRule && !pendingCheck.satisfied && (
        <div className="jengkes-mandatory-banner" style={{ flexWrap: 'wrap' }}>
          <Sparkles size={15} />
          <span>{pendingCheck.reason}</span>
          {gameState.preDiscardDrawSnapshot?.playerId === myPlayer?.id && onUndoDiscardDraw && (
            <button
              type="button"
              className="btn-undo-discard-draw"
              onClick={() => {
                setSelectedCards([]);
                setActionAlert(null);
                onUndoDiscardDraw();
              }}
              style={{
                marginLeft: '8px',
                padding: '0.25rem 0.7rem',
                borderRadius: '999px',
                border: '1px solid rgba(251, 191, 36, 0.8)',
                background: 'rgba(15, 23, 42, 0.85)',
                color: '#fde68a',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <RotateCcw size={12} />
              <span>Batal Ambil Buangan</span>
            </button>
          )}
        </div>
      )}

      {/* ACE BEFORE FIRST MELD WARNING */}
      {isAceDiscardBlocked && (
        <div className="jengkes-mandatory-banner">
          <AlertTriangle size={15} />
          <span>Anda tidak boleh membuang kartu As sebelum menurunkan minimal 1 rangkaian!</span>
        </div>
      )}

      {/* PENTUNG HIGH-CARD WARNING */}
      {isPentungDanger && (
        <div className="jengkes-pentung-warning">
          <AlertTriangle size={15} />
          <span>
            ⚠️ Rawan <strong>PENTUNG</strong>! Ada lawan tersisa {minOpponentCards} kartu — membuang{' '}
            {selectedSingle.label} berisiko penalti <strong>-{getJengkesPentungPoints(selectedSingle, jokerIndicatorCard)} poin</strong>!
          </span>
        </div>
      )}

      {/* PLAYER MELDS & HAND TRAY */}
      <div className="jengkes-tray">
        {myPlayer?.isBotTakeover && (
          <div className="jengkes-afk-reclaim-banner">
            <span>🤖 Giliran Anda sedang diambil alih Bot (AFK).</span>
            <button
              type="button"
              className="btn-afk-reclaim"
              onClick={() => onReclaimControl && onReclaimControl(myPlayer.id)}
            >
              <Sparkles size={14} /> Ambil Alih Kendali
            </button>
          </div>
        )}

        {myMelds.length > 0 && (
          <div className="jengkes-my-melds-bar">
            <span className="melds-bar-label">Rangkaian Anda di Meja:</span>
            <div className="melds-bar-list">
              {myMelds.map((m) => (
                <div key={m.id} className="jengkes-meld-group">
                  {m.cards.map((c, i) => (
                    <CardView key={c.id || i} card={c} mini />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="jengkes-tray-header">
          <div className="tray-hand-info">
            <AvatarDisplay
              avatar={resolvePlayerAvatar(myPlayer, '👑')}
              fallback="👑"
              size={24}
              playerName={myPlayer?.name}
            />
            <span>
              Kartu Anda (<strong>{myHand.length}</strong>)
            </span>
            {isMyTurn && (
              <span className="jengkes-inline-turn-pill">
                🔥 Giliran Anda ({formatTime(turnDuration)} / 02:00)
              </span>
            )}
          </div>
        </div>

        <div className="jengkes-hand-grid">
          {myHand.map((card, idx) => {
            const isSelected = selectedCards.some((c) => c.id === card.id);
            const isCardJoker = isJengkesJoker(card, jokerIndicatorCard);
            const isMandatory =
              !pendingCheck.satisfied &&
              (unsatisfiedGroupIds.size > 0
                ? unsatisfiedGroupIds.has(card.id)
                : pendingIds.has(card.id));
            return (
                <div
                key={card.id || idx}
                className={`jengkes-hand-slot ${isSelected ? 'selected' : ''} ${
                  isMandatory ? 'mandatory-card' : ''
                } ${isCardJoker ? 'is-joker-card' : ''}`}
                onClick={() => toggleSelectCard(card)}
              >
                {isMandatory && <span className="mandatory-badge">WAJIB RANGKAI</span>}
                {isCardJoker && <span className="joker-card-badge">★ JOKER</span>}
                <CardView card={card} isSelected={isSelected} />
              </div>
            );
          })}
        </div>
      </div>

      {/* FLOATING BOTTOM ACTION DOCK */}
      <div className="jengkes-floating-dock-wrapper">
        {selectedCards.length >= 3 && (
          <div
            className={`jengkes-combo-pill ${meldEval?.isValid ? 'valid' : 'invalid'}`}
          >
            <Flame size={13} />
            <span>
              {meldEval?.isValid
                ? `Sah: Rangkaian ${meldEval.tier} (${selectedCards.length} Kartu)`
                : meldEval?.error}
            </span>
          </div>
        )}

        <div className={`jengkes-floating-dock ${isMyTurn ? 'is-my-turn' : ''}`}>
          <button
            type="button"
            className="btn-jengkes-meld"
            disabled={!isMyTurn || !isMeldDiscardPhase || !meldEval?.isValid}
            onClick={handleMeldClick}
          >
            <Sparkles size={15} />
            <span>Turunkan Rangkaian ({selectedCards.length})</span>
          </button>

          <button
            type="button"
            className="btn-jengkes-discard"
            disabled={
              !isMyTurn ||
              !isMeldDiscardPhase ||
              selectedCards.length !== 1 ||
              !pendingCheck.satisfied ||
              isAceDiscardBlocked
            }
            onClick={handleDiscardClick}
          >
            <Trash2 size={15} />
            <span>Buang 1 Kartu</span>
          </button>

          {selectedCards.length > 0 && (
            <button
              type="button"
              className="btn-jengkes-reset"
              onClick={() => setSelectedCards([])}
              title="Batalkan pilihan"
            >
              <RotateCcw size={14} />
            </button>
          )}

          {onOpenRules && (
            <button
              type="button"
              className="btn-jengkes-rules"
              onClick={onOpenRules}
              title="Panduan Aturan Remi Jengkes"
            >
              <HelpCircle size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
