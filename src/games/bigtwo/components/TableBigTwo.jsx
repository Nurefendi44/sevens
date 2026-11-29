import React, { useState, useMemo, useEffect } from 'react';
import CardView from '../../../components/CardView.jsx';
import { evaluateCombo, canBeatCombo } from '../engine/handEvaluator.js';
import {
  Play,
  SkipForward,
  RotateCcw,
  HelpCircle,
  Flame,
  LayoutGrid,
  Layers,
  AlertTriangle,
  X,
  Sparkles,
} from 'lucide-react';
import AvatarDisplay from '../../../components/AvatarDisplay.jsx';
import { resolvePlayerAvatar } from '../../../services/leaderboardService.js';
import '../../../styles/bigtwo.css';

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function TableBigTwo({
  gameState,
  myPlayerId,
  isMyTurn,
  onPlayCombo,
  onPass,
  isMultiplayer = false,
  onOpenRules,
  onOpenWheel,
  onError,
  onReclaimControl,
  turnDuration = 0,
  speakingPlayers = new Set(),
}) {
  const [selectedCards, setSelectedCards] = useState([]);
  const [isGridView, setIsGridView] = useState(false);
  const [actionAlert, setActionAlert] = useState(null);

  // Auto-dismiss in-game alert after 3s
  useEffect(() => {
    if (actionAlert) {
      const timer = setTimeout(() => setActionAlert(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [actionAlert]);

  const currentTrick = gameState?.currentTrick || {};
  const tableCombo = currentTrick.combo || null;
  // Defensive: ignore malformed/null cards arriving from partial realtime payloads
  const trickCards = Array.isArray(currentTrick.cards) ? currentTrick.cards.filter(Boolean) : [];
  const isFreeTurn = !tableCombo || trickCards.length === 0;

  // Evaluate currently selected cards in real-time (Must be top-level hook before any early return)
  const selectedEval = useMemo(() => {
    if (selectedCards.length === 0) return null;
    return evaluateCombo(selectedCards);
  }, [selectedCards]);

  // Check if selected combination can beat table (Must be top-level hook before any early return)
  const beatCheck = useMemo(() => {
    if (!selectedEval || !selectedEval.isValid) return { canBeat: false };
    return canBeatCombo(selectedEval, tableCombo);
  }, [selectedEval, tableCombo]);

  const isGameReady = Boolean(
    gameState &&
    gameState.players &&
    Array.isArray(gameState.players) &&
    gameState.players.length > 0 &&
    gameState.hands &&
    (!isMultiplayer || !myPlayerId || gameState.players.some((p) => p.id === myPlayerId))
  );

  if (!isGameReady) {
    return (
      <div className="bigtwo-table-felt" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', gap: '1.25rem' }}>
        <div className="pulsing-green-dot" style={{ width: 18, height: 18 }} />
        <div style={{ color: '#38bdf8', fontSize: '1.15rem', fontWeight: 700, letterSpacing: '0.5px' }}>
          Menyiapkan Meja Big Two...
        </div>
        <p style={{ color: '#94a3b8', fontSize: '0.85rem', margin: 0 }}>
          Membagikan kartu dan menyinkronkan meja permainan...
        </p>
      </div>
    );
  }

  // Bottom perspective: In multiplayer viewer is myPlayerId, in single player it's always the human, in local pass-and-play it's currentPlayer
  const isDedicatedViewer = isMultiplayer || (myPlayerId && gameState.players.some((p) => p.id === myPlayerId && p.isHuman));
  const myPlayer = isDedicatedViewer
    ? gameState.players.find((p) => p.id === myPlayerId) ||
      gameState.players[0] || { id: myPlayerId, name: 'Pemain' }
    : gameState.players.find((p) => p.id === gameState.currentPlayer) ||
      gameState.players[0] || { id: 'player_1', name: 'Pemain' };

  const rawMyHand = myPlayer?.id && gameState.hands ? gameState.hands[myPlayer.id] : null;
  const myHand = Array.isArray(rawMyHand) ? rawMyHand.filter(Boolean) : [];
  const opponentPlayers = (gameState.players || []).filter(
    (p) => p && p.id !== myPlayer?.id
  );

  const toggleSelectCard = (card) => {
    setSelectedCards((prev) => {
      const exists = prev.some(
        (c) => c.id === card.id
      );
      if (exists) {
        return prev.filter((c) => c.id !== card.id);
      }
      return [...prev, card];
    });
  };

  const handleClearSelection = () => {
    setSelectedCards([]);
  };

  const triggerAlert = (msg) => {
    setActionAlert(msg);
  };

  const handlePlay = () => {
    if (!isMyTurn) {
      triggerAlert('Bukan giliran Anda sekarang!');
      return;
    }
    if (selectedCards.length === 0) {
      triggerAlert('Pilih kartu di tangan Anda terlebih dahulu!');
      return;
    }
    if (!selectedEval?.isValid) {
      triggerAlert(selectedEval?.error || 'Kombinasi kartu tidak sah!');
      return;
    }
    if (!beatCheck.canBeat) {
      triggerAlert(
        beatCheck.reason || 'Kombinasi kartu belum mengalahkan kartu di meja!'
      );
      return;
    }

    onPlayCombo(selectedCards);
    setSelectedCards([]);
    setActionAlert(null);
  };

  const handlePassClick = () => {
    if (!isMyTurn || isFreeTurn) return;
    onPass();
    setSelectedCards([]);
    setActionAlert(null);
  };

  const getFanOverlapMargin = (count, isMobile = false) => {
    if (isMobile) {
      if (count <= 3) return 6;
      if (count <= 6) return -8;
      if (count <= 10) return -16;
      if (count <= 16) return -22;
      return -26;
    } else {
      if (count <= 3) return 10;
      if (count <= 6) return -12;
      if (count <= 10) return -20;
      if (count <= 16) return -30;
      return -42;
    }
  };

  const desktopOverlap = getFanOverlapMargin(myHand.length, false);
  const mobileOverlap = getFanOverlapMargin(myHand.length, true);

  return (
    <div className="bigtwo-table-felt">
      <div className="bigtwo-felt-overlay" />
      <div className="bigtwo-watermark">✦ IMPERIAL BIG TWO ✦</div>

      {/* SLEEK FLOATING ACTION ALERT BANNER */}
      {actionAlert && (
        <div className="bigtwo-alert-banner" role="alert">
          <div className="bigtwo-alert-icon-box">
            <AlertTriangle size={18} />
          </div>
          <div className="bigtwo-alert-content">
            <span className="bigtwo-alert-title">Kombinasi Kartu Tidak Valid</span>
            <span className="bigtwo-alert-desc">{actionAlert}</span>
          </div>
          <button
            type="button"
            className="bigtwo-alert-close"
            onClick={() => setActionAlert(null)}
            aria-label="Tutup Peringatan"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* TOP: Opponents Row */}
      <div className="bigtwo-opponents-row">
        {opponentPlayers.map((p) => {
          const isOpponentTurn = gameState.currentPlayer === p.id;
          const isOpponentPassed = gameState.passedPlayers?.includes(p.id);
          const finishedEntry = gameState.finishedPlayers?.find((f) => f.id === p.id);
          const oppCardCount = gameState.hands[p.id]?.length || 0;

          return (
            <div
              key={p.id}
              className={`bigtwo-opponent-card ${
                isOpponentTurn ? 'active-turn' : ''
              } ${isOpponentPassed ? 'is-passed' : ''}`}
              style={
                finishedEntry
                  ? { border: '1.5px solid #eab308', background: 'rgba(234, 179, 8, 0.08)' }
                  : isOpponentPassed
                  ? { opacity: 0.65 }
                  : {}
              }
            >
              <div className="bigtwo-opp-header">
                <span className={`opp-avatar ${speakingPlayers?.has?.(p.id) ? 'speaking-avatar-ring' : ''}`}>
                  <AvatarDisplay
                    avatar={resolvePlayerAvatar(p, '🤖')}
                    fallback="🤖"
                    size={22}
                    playerName={p.name}
                  />
                </span>
                <span className="opp-name">
                  {p.name} : <strong>{finishedEntry ? 'HABIS' : oppCardCount}</strong>
                </span>
                {finishedEntry ? (
                  <span
                    style={{
                      background: 'linear-gradient(135deg, #eab308, #ca8a04)',
                      color: '#0f172a',
                      fontSize: '0.62rem',
                      fontWeight: 900,
                      padding: '0.15rem 0.45rem',
                      borderRadius: '999px',
                      marginLeft: 'auto',
                      boxShadow: '0 2px 6px rgba(234, 179, 8, 0.4)',
                    }}
                  >
                    👑 JUARA {finishedEntry.rank}{finishedEntry.pointsEarned !== undefined ? ` (+${finishedEntry.pointsEarned} Poin)` : ''}
                  </span>
                ) : p.isBotTakeover ? (
                  <span
                    style={{
                      background: 'rgba(239, 68, 68, 0.25)',
                      color: '#fca5a5',
                      border: '1px solid rgba(239, 68, 68, 0.45)',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.1rem 0.45rem',
                      borderRadius: '999px',
                      marginLeft: 'auto',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                    }}
                    title="Pemain AFK (> 2 menit) dan giliran sedang diambil alih oleh Bot"
                  >
                    🤖 Bot (AFK)
                  </span>
                ) : isOpponentPassed ? (
                  <span
                    style={{
                      background: 'rgba(100, 116, 139, 0.4)',
                      color: '#cbd5e1',
                      border: '1px solid rgba(148, 163, 184, 0.4)',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.1rem 0.4rem',
                      borderRadius: '999px',
                      marginLeft: 'auto',
                    }}
                  >
                    LEWAT
                  </span>
                ) : isOpponentTurn ? (
                  <span
                    className="turn-indicator-badge"
                    style={turnDuration >= 90 ? { background: '#f59e0b', color: '#0f172a' } : {}}
                  >
                    Giliran {turnDuration > 0 ? `(${formatTime(turnDuration)})` : ''}
                  </span>
                ) : null}
              </div>

              <div className="bigtwo-opp-cards-fan">
                {Array.from({ length: Math.min(oppCardCount, 14) }).map(
                  (_, idx) => (
                    <div
                      key={idx}
                      className="bigtwo-mini-card-back"
                      style={{ marginLeft: idx === 0 ? 0 : '-11px' }}
                    />
                  )
                )}
                {oppCardCount > 14 && (
                  <span className="opp-more-cards">+{oppCardCount - 14}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* CENTER ARENA: Current Table Trick */}
      <div className="bigtwo-center-arena">
        {isFreeTurn ? (
          <div className="trick-empty-slate">
            <span className="free-turn-badge">✦ MEJA BEBAS ✦</span>
            <span className="free-turn-text">
              Bebas keluarkan Single, Pair, Triple, atau 5 Kartu Poker.
            </span>
          </div>
        ) : (
          <div className="trick-active-box">
            <div className="trick-meta-banner">
              <span>
                <strong>{currentTrick.playedByName}</strong>
              </span>
              <span className="trick-combo-badge">
                {tableCombo?.type?.replace(/_/g, ' ')}
              </span>
              <strong style={{ color: '#fbbf24' }}>{tableCombo?.label}</strong>
            </div>

            <div className="trick-cards-display">
              {trickCards.map((card, idx) => (
                <div key={card.id || idx} className="table-card-item">
                  <CardView card={card} isPlayable={false} size="medium" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM: Player Tray & Hand Controls */}
      <div className="bigtwo-tray">
        {myPlayer?.isBotTakeover && (
          <div className="bigtwo-afk-reclaim-banner">
            <div className="afk-reclaim-text">
              <span className="afk-reclaim-icon">🤖</span>
              <div>
                <strong>Giliran Sedang Diambil Alih Bot (Status AFK)</strong>
                <p>Giliran Anda sementara digantikan oleh Bot AI. Kartu Anda tetap aman.</p>
              </div>
            </div>
            <button
              type="button"
              className="btn-afk-reclaim"
              onClick={() => onReclaimControl && onReclaimControl(myPlayer.id)}
            >
              <Sparkles size={14} />
              <span>Ambil Alih Kendali</span>
            </button>
          </div>
        )}

        <div className="bigtwo-tray-header">
          <div className="tray-hand-info">
            <span className={`tray-avatar ${speakingPlayers?.has?.(myPlayer.id) ? 'speaking-avatar-ring' : ''}`}>
              <AvatarDisplay
                avatar={resolvePlayerAvatar(myPlayer, '👑')}
                fallback="👑"
                size={24}
                playerName={myPlayer.name}
              />
            </span>
            <span className="tray-label">
              Kartu Anda (<strong>{myHand.length}</strong>)
            </span>

            {gameState.finishedPlayers?.some((f) => f.id === myPlayer.id) ? (
              <span
                style={{
                  background: 'linear-gradient(135deg, #eab308, #ca8a04)',
                  color: '#0f172a',
                  fontSize: '0.75rem',
                  fontWeight: 900,
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  boxShadow: '0 2px 8px rgba(234, 179, 8, 0.4)',
                }}
              >
                {(() => {
                  const myFinish = gameState.finishedPlayers?.find((f) => f.id === myPlayer.id);
                  return `🎉 JUARA ${myFinish?.rank} (KARTU HABIS${myFinish?.pointsEarned !== undefined ? ` • +${myFinish.pointsEarned} Poin` : ''})`;
                })()}
              </span>
            ) : myPlayer?.isBotTakeover ? (
              <span
                className="bigtwo-inline-turn-pill"
                style={{ borderColor: '#ef4444', color: '#fca5a5', background: 'rgba(239, 68, 68, 0.25)' }}
              >
                🤖 Mode Bot (AFK) • Klik "Ambil Alih" untuk Lanjut Main
              </span>
            ) : isMyTurn ? (
              <span
                className="bigtwo-inline-turn-pill"
                style={turnDuration >= 90 ? { borderColor: '#f59e0b', color: '#fbbf24', background: 'rgba(245, 158, 11, 0.25)' } : {}}
              >
                {turnDuration >= 90
                  ? `⚠️ AFK Otomatis Bot (${Math.max(0, 120 - turnDuration)}s)`
                  : `🔥 Giliran Anda (${formatTime(turnDuration)} / 02:00)`}
              </span>
            ) : null}

            {gameState.passedPlayers?.includes(myPlayer.id) && !gameState.finishedPlayers?.some((f) => f.id === myPlayer.id) && (
              <span
                style={{
                  background: 'rgba(100, 116, 139, 0.4)',
                  color: '#cbd5e1',
                  border: '1px solid rgba(148, 163, 184, 0.4)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.15rem 0.5rem',
                  borderRadius: '999px',
                }}
              >
                🔒 Anda Lewat (Dilewati Hingga Meja Bebas)
              </span>
            )}
          </div>

          {/* Toggle Hand Grid View Button */}
          <button
            type="button"
            className={`btn-toggle-grid ${isGridView ? 'active-grid' : ''}`}
            onClick={() => setIsGridView(!isGridView)}
            title="Beralih antara tampilan kisi (grid) dan baris kipas (fan)"
          >
            {isGridView ? <Layers size={15} /> : <LayoutGrid size={15} />}
            <span>{isGridView ? 'Mode Kipas' : 'Mode Grid'}</span>
          </button>
        </div>

        {/* PLAYER CARDS CONTAINER: Mode Fan OR Mode Grid */}
        <div
          className={`bigtwo-cards-container ${
            isGridView ? 'mode-grid' : 'mode-fan'
          }`}
          style={{
            '--fan-overlap': `${desktopOverlap}px`,
            '--fan-overlap-mobile': `${mobileOverlap}px`,
          }}
        >
          {myHand.map((card, idx) => {
            const isSelected = selectedCards.some(
              (c) => c.id === card.id
            );

            return (
              <div
                key={card.id || idx}
                className={`bigtwo-card-slot ${isSelected ? 'selected' : ''}`}
                style={!isGridView ? { zIndex: idx + 1 } : {}}
                onClick={() => toggleSelectCard(card)}
              >
                <CardView
                  card={card}
                  isPlayable={isMyTurn && !myPlayer?.isBotTakeover}
                  isSelected={isSelected}
                  size={isGridView ? 'medium' : 'large'}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* FLOATING BOTTOM ACTION DOCK */}
      <div className="bigtwo-floating-dock-wrapper">
        {/* Combo preview pill above dock when valid combo is selected */}
        {selectedCards.length > 0 && selectedEval?.isValid && !myPlayer?.isBotTakeover && (
          <div
            className="bigtwo-floating-combo-pill"
            style={
              selectedCards.length === myHand.length &&
              (selectedEval.type === 'SINGLE' ||
                selectedEval.type === 'PAIR' ||
                selectedEval.type === 'TRIPLE') &&
              selectedCards.some((c) => c.rank === 2)
                ? { background: 'rgba(220, 38, 38, 0.95)', border: '1px solid #ef4444', color: '#ffffff' }
                : {}
            }
          >
            {selectedCards.length === myHand.length &&
            (selectedEval.type === 'SINGLE' ||
              selectedEval.type === 'PAIR' ||
              selectedEval.type === 'TRIPLE') &&
            selectedCards.some((c) => c.rank === 2) ? (
              <>
                <AlertTriangle size={13} color="#fef08a" />
                <span style={{ fontWeight: 800 }}>⚠️ PERINGATAN: Kartu 2 terakhir (Single/Pair/Triple) = Kalah Otomatis!</span>
              </>
            ) : (
              <>
                <Flame size={13} color="#38bdf8" />
                <span>{selectedEval.label}</span>
              </>
            )}
          </div>
        )}

        {myPlayer?.isBotTakeover ? (
          <div className="bigtwo-floating-dock is-bot-takeover-dock">
            <button
              type="button"
              className="btn-action-reclaim-main"
              onClick={() => onReclaimControl && onReclaimControl(myPlayer.id)}
              title="Klik untuk mengambil alih kendali dan bermain manual kembali (seperti game Mobile Legends)"
            >
              <Sparkles size={17} />
              <span>Ambil Alih Kendali (Saya Sudah Kembali)</span>
            </button>
            {onOpenRules && (
              <button
                type="button"
                className="btn-action-rules"
                onClick={onOpenRules}
                title="Lihat Panduan Aturan"
              >
                <HelpCircle size={15} />
              </button>
            )}
          </div>
        ) : (
          <div
            className={`bigtwo-floating-dock ${isMyTurn ? 'is-my-turn' : ''}`}
          >
            <button
              type="button"
              className="btn-action-play"
              disabled={!isMyTurn || selectedCards.length === 0}
              onClick={handlePlay}
            >
              <Play size={15} fill="currentColor" />
              <span>
                Mainkan{' '}
                {selectedCards.length > 0 ? `(${selectedCards.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              className="btn-action-pass"
              disabled={!isMyTurn || isFreeTurn}
              onClick={handlePassClick}
              title={
                isFreeTurn
                  ? 'Meja kosong, wajib mengeluarkan kartu'
                  : 'Lewat giliran'
              }
            >
              <SkipForward size={15} />
              <span>Pass</span>
            </button>

            {selectedCards.length > 0 && (
              <button
                type="button"
                className="btn-action-deselect"
                onClick={handleClearSelection}
                title="Batalkan pilihan kartu"
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            )}

            {onOpenRules && (
              <button
                type="button"
                className="btn-action-rules"
                onClick={onOpenRules}
                title="Lihat Panduan Aturan"
              >
                <HelpCircle size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
