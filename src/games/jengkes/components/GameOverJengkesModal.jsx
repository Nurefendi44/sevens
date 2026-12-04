import React, { useState, useEffect, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { RotateCcw, Home, Award, Sparkles, X, Zap } from 'lucide-react';
import Card from '../../../components/CardView.jsx';
import AvatarDisplay from '../../../components/AvatarDisplay.jsx';
import { resolvePlayerAvatar, getLocalPlayerProfile } from '../../../services/leaderboardService.js';
import { removeFriend } from '../../../services/friendService.js';
import FriendActionButton, { FriendUnfriendModal } from '../../../components/FriendActionButton.jsx';
import '../../../styles/animations.css';
import '../../../styles/friendsModal.css';

export default function GameOverJengkesModal({
  gameState,
  onRestart,
  onBackToMenu,
  onOpenScoreboard,
  isMultiplayer = false,
  isHost = true,
  myPlayerId = null,
  myPlayerName = null,
}) {
  const localProfile = useMemo(() => getLocalPlayerProfile(), []);
  const effectiveMyName = myPlayerName || localProfile?.name || '';
  const [friendToDelete, setFriendToDelete] = useState(null);
  const [friendToast, setFriendToast] = useState(null);

  const showToast = (msg) => {
    setFriendToast(msg);
    setTimeout(() => setFriendToast(null), 3000);
  };

  useEffect(() => {
    try {
      confetti({
        particleCount: 95,
        spread: 75,
        origin: { y: 0.55 },
        colors: ['#fbbf24', '#f59e0b', '#38bdf8', '#10b981'],
      });
    } catch {}
  }, []);

  if (!gameState) return null;

  const rankings = gameState.rankings || [];
  const winner = rankings[0] || (gameState.players || []).find((p) => p.id === gameState.winner);
  const pentung = gameState.roundSummary?.pentung || null;

  const isPlayerMe = (p) => {
    if (!p) return false;
    if (myPlayerId && p.id === myPlayerId) return true;
    if (!isMultiplayer && (p.isHuman || p.isLocalPlayer)) return true;
    const pName = String(p.name || '').trim().toLowerCase();
    const myName = String(effectiveMyName || '').trim().toLowerCase();
    return Boolean(pName && myName && pName === myName);
  };

  const isPlayerBot = (p) => {
    if (!p) return false;
    if (p.isBot) return true;
    const pInState = (gameState.players || []).find((pl) => pl.id === p.id);
    if (pInState?.isBot) return true;
    const name = String(p.name || '').trim().toLowerCase();
    return name.startsWith('bot') || name.startsWith('ai_') || name.startsWith('ai ');
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-xl mlbb-gameover-card" style={{ maxWidth: '720px' }}>
        {/* MLBB VICTORY CREST HEADER */}
        <div className="mlbb-victory-header">
          {onBackToMenu && (
            <button
              type="button"
              className="mlbb-victory-close-btn"
              onClick={onBackToMenu}
              title="Kembali ke Lobby"
            >
              <X size={16} />
            </button>
          )}
          <span className="mlbb-victory-kicker">
            <Sparkles size={11} style={{ display: 'inline', marginRight: '4px' }} />
            REMI JENGKES • BATTLE RESULT
          </span>
          <div className="mlbb-victory-banner-title">
            {pentung ? '⚡ PENTUNG VICTORY!' : 'VICTORY'}
          </div>
          <div className="mlbb-victory-subtitle">
            {gameState.roundSummary?.reason || 'Urutan Kemenangan & Poin Klasemen Remi Jengkes'}
          </div>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {/* PENTUNG VISUAL DUEL CARD (SIAPA MENTUNG SIAPA) */}
          {pentung && (
            <div className="jengkes-pentung-duel-card">
              <div className="pentung-duel-header">
                <Zap size={16} color="#fbbf24" />
                <span>SIAPA MENTUNG SIAPA? • PENALTI 10× KARTU UMPAN</span>
              </div>

              <div className="pentung-duel-flow">
                {/* VICTIM (PEMBUANG UMPAN) */}
                <div className="pentung-side pentung-victim">
                  <AvatarDisplay
                    avatar={resolvePlayerAvatar(
                      (gameState.players || []).find((p) => p.id === pentung.victimId) || { name: pentung.victimName },
                      '💥'
                    )}
                    fallback="💥"
                    size={34}
                    playerName={pentung.victimName}
                  />
                  <div className="pentung-side-meta">
                    <span className="pentung-role-tag victim">KENA PENTUNG</span>
                    <strong className="pentung-player-name">{pentung.victimName}</strong>
                    <span className="pentung-delta-neg">-{pentung.amount} Poin</span>
                  </div>
                </div>

                {/* TRIGGER CARD IN THE MIDDLE */}
                <div className="pentung-center-card">
                  <span className="pentung-arrow-text">Buang Umpan ➔</span>
                  <div className="pentung-card-frame">
                    <Card card={pentung.triggerCard} mini />
                  </div>
                  <span className="pentung-arrow-text">➔ Langsung Tutup!</span>
                </div>

                {/* CLOSER (PEMENTUNG) */}
                <div className="pentung-side pentung-closer">
                  <AvatarDisplay
                    avatar={resolvePlayerAvatar(
                      (gameState.players || []).find((p) => p.id === pentung.closerId) || { name: pentung.closerName },
                      '⚡'
                    )}
                    fallback="⚡"
                    size={34}
                    playerName={pentung.closerName}
                  />
                  <div className="pentung-side-meta">
                    <span className="pentung-role-tag closer">PEMENTUNG</span>
                    <strong className="pentung-player-name">{pentung.closerName}</strong>
                    <span className="pentung-delta-pos">+{pentung.amount} Poin</span>
                  </div>
                </div>
              </div>

              <p className="pentung-duel-explain">
                <strong>{pentung.victimName}</strong> membuang kartu{' '}
                <strong>
                  {pentung.triggerCard.label}
                  {pentung.triggerCard.symbol}
                </strong>
                , lalu <strong>{pentung.closerName}</strong> mengambilnya dari Tumpukan Buangan dan langsung menghabiskan kartu di giliran yang sama.
              </p>
            </div>
          )}

          {/* MVP / CHAMPION SPOTLIGHT CARD */}
          {winner && (
            <div className="mlbb-mvp-spotlight">
              <div className="mlbb-mvp-left">
                <div className="mlbb-mvp-avatar-wrap">
                  <span className="mlbb-mvp-crown">👑</span>
                  <AvatarDisplay
                    avatar={resolvePlayerAvatar(winner, '🧙‍♂️')}
                    fallback="🧙‍♂️"
                    size={44}
                    playerName={winner.name}
                  />
                  <span className="mlbb-mvp-ribbon">MVP • JUARA 1</span>
                </div>
                <div className="mlbb-mvp-info">
                  <span className="mlbb-mvp-tag">ROYAL KING • REMI JENGKES</span>
                  <div className="mlbb-mvp-name" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <span>{winner.name}</span>
                    {!isPlayerMe(winner) && !isPlayerBot(winner) && (
                      <FriendActionButton
                        targetPlayer={winner}
                        myUsername={effectiveMyName}
                        myProfile={localProfile}
                        onStatusChange={showToast}
                        onRequestUnfriend={setFriendToDelete}
                        size="sm"
                      />
                    )}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    {winner.isCloser
                      ? 'Menutup meja & meraih skor tertinggi ronde ini!'
                      : 'Meraih poin tertinggi di meja Remi Jengkes!'}
                  </span>
                </div>
              </div>

              <div className="mlbb-mvp-stats">
                <div className="mlbb-mvp-score-pill">
                  {winner.score >= 0 ? `+${winner.score}` : winner.score} POIN RONDE
                </div>
              </div>
            </div>
          )}

          {/* RANKING BATTLE ROWS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {rankings.map((player, index) => {
              const rankPos = player.rank || index + 1;
              const isFirst = rankPos === 1;
              const isSecond = rankPos === 2;
              const isThird = rankPos === 3;
              const rankBadge = isFirst
                ? '🥇 JUARA 1'
                : isSecond
                ? '🥈 JUARA 2'
                : isThird
                ? '🥉 JUARA 3'
                : `PERINGKAT ${rankPos}`;

              const handCards = Array.isArray(player.remainingCards)
                ? player.remainingCards
                : gameState.hands?.[player.id] || [];

              return (
                <div
                  key={player.id || index}
                  className={`mlbb-battle-row rank-${rankPos}`}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <span
                        style={{
                          fontSize: '1.3rem',
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: 'rgba(15, 23, 42, 0.9)',
                          border: isFirst
                            ? '1.5px solid #fbbf24'
                            : '1px solid rgba(148, 163, 184, 0.3)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        <AvatarDisplay
                          avatar={resolvePlayerAvatar(player, '🤖')}
                          fallback="🤖"
                          playerName={player.name}
                        />
                      </span>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.95rem' }}>
                            {player.name}
                          </span>
                          {isPlayerMe(player) && (
                            <span className="mlbb-you-chip" style={{ fontSize: '0.58rem', padding: '0.06rem 0.35rem' }}>
                              KAMU
                            </span>
                          )}
                          {player.isCloser && (
                            <span className="closer-tag">TUTUP</span>
                          )}
                          {!isPlayerMe(player) && !isPlayerBot(player) && (
                            <FriendActionButton
                              targetPlayer={player}
                              myUsername={effectiveMyName}
                              myProfile={localProfile}
                              onStatusChange={showToast}
                              onRequestUnfriend={setFriendToDelete}
                              size="sm"
                            />
                          )}
                        </div>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 900,
                            color: isFirst
                              ? '#fbbf24'
                              : isSecond
                              ? '#38bdf8'
                              : isThird
                              ? '#f59e0b'
                              : '#94a3b8',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {rankBadge}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '999px',
                          background: 'rgba(16, 185, 129, 0.16)',
                          color: '#4ade80',
                          border: '1px solid rgba(52, 211, 153, 0.3)',
                        }}
                        title="Total poin rangkaian yang diturunkan"
                      >
                        Rangkaian +{player.meldScore || 0}
                      </span>

                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '999px',
                          background: 'rgba(239, 68, 68, 0.16)',
                          color: '#fca5a5',
                          border: '1px solid rgba(248, 113, 113, 0.3)',
                        }}
                        title="Penalti sisa kartu di tangan"
                      >
                        Sisa -{player.handPenalty || 0}
                      </span>

                      {player.pentungDelta !== 0 && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 900,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '999px',
                            background: player.pentungDelta > 0 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(220, 38, 38, 0.28)',
                            color: player.pentungDelta > 0 ? '#fde047' : '#f87171',
                            border: player.pentungDelta > 0 ? '1px solid rgba(251, 191, 36, 0.5)' : '1px solid rgba(248, 113, 113, 0.5)',
                          }}
                        >
                          {player.pentungDelta > 0 && pentung
                            ? `⚡ Mentung ${pentung.victimName} (+${player.pentungDelta})`
                            : player.pentungDelta < 0 && pentung
                            ? `💥 Kena Pentung ${pentung.closerName} (${player.pentungDelta})`
                            : `⚡ Pentung ${player.pentungDelta > 0 ? `+${player.pentungDelta}` : player.pentungDelta}`}
                        </span>
                      )}

                      <span
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: 900,
                          padding: '0.24rem 0.65rem',
                          borderRadius: '999px',
                          background:
                            player.score >= 0
                              ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.25), rgba(180, 83, 9, 0.2))'
                              : 'rgba(100, 116, 139, 0.2)',
                          color: player.score >= 0 ? '#fde047' : '#fca5a5',
                          border:
                            player.score >= 0
                              ? '1px solid rgba(250, 204, 21, 0.5)'
                              : '1px solid rgba(248, 113, 113, 0.3)',
                        }}
                      >
                        {player.score >= 0 ? `+${player.score}` : player.score} Poin
                      </span>
                    </div>
                  </div>

                  {/* Auto-detected valid melds still in hand ("Jadi di Tangan") */}
                  {Array.isArray(player.autoHandMelds) && player.autoHandMelds.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.4rem',
                        marginTop: '0.6rem',
                        paddingTop: '0.5rem',
                        borderTop: '1px solid rgba(52, 211, 153, 0.2)',
                      }}
                    >
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#4ade80' }}>
                        ✨ Jadi di Tangan (+{player.autoHandMeldScore || 0} Rangkaian)
                      </span>
                      <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                        {player.autoHandMelds.map((m, mIdx) => (
                          <div
                            key={m.id || mIdx}
                            style={{
                              display: 'flex',
                              gap: '0.25rem',
                              padding: '3px 5px',
                              borderRadius: '8px',
                              background: 'rgba(16, 185, 129, 0.14)',
                              border: '1px solid rgba(52, 211, 153, 0.45)',
                            }}
                          >
                            {(m.cards || []).map((c, idx) => (
                              <Card key={c.id || idx} card={c} mini />
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Show remaining unmelded cards in hand */}
                  {handCards.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.35rem',
                        marginTop: '0.6rem',
                        paddingTop: '0.5rem',
                        borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                      }}
                    >
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, color: '#fca5a5' }}>
                        Sisa Kartu (-{player.handPenalty || 0})
                      </span>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {handCards.map((c, idx) => (
                          <Card key={c.id || idx} card={c} mini />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* MLBB POST-MATCH ACTION FOOTER */}
        <div className="modal-footer mlbb-gameover-footer">
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="mlbb-btn-action mlbb-btn-slate"
              onClick={onBackToMenu}
            >
              <Home size={16} />
              <span>Menu Utama</span>
            </button>

            {onOpenScoreboard && (
              <button
                type="button"
                className="mlbb-btn-action mlbb-btn-cyan"
                onClick={onOpenScoreboard}
              >
                <Award size={16} />
                <span>Skor Sesi</span>
              </button>
            )}
          </div>

          {!isMultiplayer || isHost ? (
            <button
              type="button"
              className="mlbb-btn-action mlbb-btn-gold"
              onClick={onRestart}
            >
              <RotateCcw size={16} />
              <span>Main Lagi (Ronde Baru)</span>
            </button>
          ) : (
            <span style={{ color: '#fde68a', fontSize: '0.82rem', fontWeight: 700 }}>
              ⏳ Menunggu Host memulai ronde baru...
            </span>
          )}
        </div>

        {/* Friend Action Toast */}
        {friendToast && (
          <div className="victory-friend-toast">
            <Sparkles size={13} color="#fde047" />
            <span>{friendToast}</span>
          </div>
        )}

        {/* Modal Konfirmasi Hapus Pertemanan */}
        {friendToDelete && (
          <FriendUnfriendModal
            friendToDelete={friendToDelete}
            onClose={() => setFriendToDelete(null)}
            onConfirm={async () => {
              await removeFriend(effectiveMyName, friendToDelete.name);
              setFriendToDelete(null);
              showToast(`Pertemanan dengan ${friendToDelete.name} telah dihapus.`);
            }}
          />
        )}
      </div>
    </div>
  );
}
