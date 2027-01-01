import React from 'react';
import {
  X,
  Copy,
  Check,
  Share2,
  BookOpen,
  Settings,
  History,
  RotateCcw,
  Globe,
  Gamepad2,
  LogOut,
  Volume2,
  VolumeX,
  Users,
  Layers,
  Eye,
  EyeOff,
  Columns3,
  Rows3,
  Trophy,
  Crown,
  MessageSquare,
  Smile,
  Mic,
  MicOff,
  Radio,
  Brain,
  Shuffle,
} from 'lucide-react';
import AvatarDisplay from './AvatarDisplay.jsx';

export default function MobileNavDrawer({
  isOpen,
  onClose,
  isMultiplayerMode,
  currentRoom,
  onCopyRoomCode,
  onShareRoomLink,
  copiedRoomCode,
  gameState,
  showOpponents,
  onToggleShowOpponents,
  boardLayout,
  onToggleBoardLayout,
  onOpenRules,
  onOpenConfig,
  onOpenHistory,
  onOpenScoreboard,
  onOpenBotStyle = null,
  shuffleMode = 'random',
  onToggleShuffleMode = null,
  onOpenChat,
  onOpenReactions,
  onOpenSoundboard = null,
  isVoiceConnected = false,
  isVoiceMuted = true,
  onToggleVoice = null,
  voiceVolume = 1.0,
  onVoiceVolumeChange = null,
  isMuted,
  onToggleSound,
  onRestart,
  isHost,
  onClaimHost = null,
  onResetRoom = null,
  onLeaveRoom,
  onSwitchMode,
  onBackToMenu,
  activeGameType = 'sevens',
  isGameOver = false,
}) {
  if (!isOpen) return null;

  const playersList = gameState?.players || [];
  const currentTurnPlayer = playersList.find(
    (p) => p.id === gameState?.currentPlayer
  );

  return (
    <div className="mobile-menu-backdrop" onClick={onClose}>
      <div className="mobile-menu-drawer" onClick={(e) => e.stopPropagation()}>
        {/* Drawer Header */}
        <div className="mobile-drawer-header">
          <div className="mobile-drawer-brand">
            <span style={{ color: '#fbbf24', fontSize: '1.25rem' }}>
              {activeGameType === 'game41' ? '🃏' : activeGameType === 'jengkes' ? '🃏' : '♠'}
            </span>
            <span>{activeGameType === 'game41' ? 'MENU REMI 41' : activeGameType === 'jengkes' ? 'MENU JENGKES' : 'MENU SEVENS'}</span>
          </div>
          <button
            className="mobile-drawer-close-btn"
            onClick={onClose}
            aria-label="Tutup menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Game Status Info Card */}
        <div className="mobile-drawer-status-card">
          {isMultiplayerMode && currentRoom?.code && (
            <div className="drawer-room-section">
              <div className="drawer-room-code-badge">
                <Users size={14} />
                <span>
                  ROOM: <strong>{currentRoom.code}</strong>
                </span>
              </div>
              <div className="drawer-room-actions">
                <button
                  className="drawer-action-btn"
                  onClick={onCopyRoomCode}
                  title="Salin Kode Room"
                >
                  {copiedRoomCode ? (
                    <Check size={14} className="text-success" />
                  ) : (
                    <Copy size={14} />
                  )}
                  <span>{copiedRoomCode ? 'Tersalin' : 'Salin Kode'}</span>
                </button>
                <button
                  className="drawer-action-btn btn-green"
                  onClick={onShareRoomLink}
                  title="Bagikan Tautan Undangan"
                >
                  <Share2 size={14} />
                  <span>Bagikan</span>
                </button>
              </div>
            </div>
          )}

          {activeGameType === 'sevens' && (
            <div className="drawer-status-row">
              <span className="drawer-label">Arah Rangkai As:</span>
              {gameState.globalAceDirection === 'bottom' && (
                <span className="drawer-tag tag-green">⬇️ BAWAH (A=-1)</span>
              )}
              {gameState.globalAceDirection === 'top' && (
                <span className="drawer-tag tag-gold">⬆️ ATAS (A=-11)</span>
              )}
              {!gameState.globalAceDirection && (
                <span className="drawer-tag tag-neutral">Terbuka</span>
              )}
            </div>
          )}

          <div className="drawer-status-row">
            <span className="drawer-label">Jumlah Pemain:</span>
            <span className="drawer-value">{gameState.players?.length || 4} Orang</span>
          </div>

          <div className="drawer-status-row">
            <span className="drawer-label">Babak Turn:</span>
            <span className="drawer-value">Turn #{gameState.turnNumber}</span>
          </div>

          {currentTurnPlayer && (
            <div className="drawer-status-row">
              <span className="drawer-label">Giliran Aktif:</span>
              <span className="drawer-value highlight" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <AvatarDisplay avatar={currentTurnPlayer.avatar} fallback="👤" size={18} />
                <span>{currentTurnPlayer.name}</span>
              </span>
            </div>
          )}
        </div>

        {/* Navigation Action Buttons List */}
        <div className="mobile-drawer-menu-list">
          {/* Toggle Show / Hide Opponents (Focus Mode) - Sevens Only */}
          {activeGameType === 'sevens' && onToggleShowOpponents && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onToggleShowOpponents();
              }}
            >
              <div className="menu-item-icon">
                {showOpponents ? <EyeOff size={18} /> : <Eye size={18} />}
              </div>
              <div className="menu-item-text">
                <span>{showOpponents ? 'Fokus Meja (Sembunyikan Kursi)' : 'Tampilkan Kursi Pemain'}</span>
                <small>{showOpponents ? 'Sembunyikan kursi pemain lain agar meja luas' : 'Tampilkan kembali kotak kursi pemain'}</small>
              </div>
            </button>
          )}

          {/* Toggle Board Layout (Horizontal vs Vertical) - Sevens Only */}
          {activeGameType === 'sevens' && onToggleBoardLayout && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onToggleBoardLayout(boardLayout === 'horizontal' ? 'vertical' : 'horizontal');
              }}
            >
              <div className="menu-item-icon">
                {boardLayout === 'horizontal' ? <Columns3 size={18} /> : <Rows3 size={18} />}
              </div>
              <div className="menu-item-text">
                <span>Susunan Meja: {boardLayout === 'horizontal' ? 'Baris (↔)' : 'Kolom (↕)'}</span>
                <small>{boardLayout === 'horizontal' ? 'Klik untuk ubah ke Kolom Vertikal' : 'Klik untuk ubah ke Baris Horizontal'}</small>
              </div>
            </button>
          )}

          {/* Back to Mode Selection (Home) */}
          {onBackToMenu && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onBackToMenu();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <Layers size={18} />
              </div>
              <div className="menu-item-text">
                <span>Pilihan Mode (Online / Offline)</span>
                <small>Kembali ke halaman pemilihan mode</small>
              </div>
            </button>
          )}

          {/* Switch Mode Button */}
          <button
            className="mobile-menu-item"
            onClick={() => {
              onSwitchMode();
              onClose();
            }}
          >
            <div className="menu-item-icon">
              {isMultiplayerMode ? <Gamepad2 size={18} /> : <Globe size={18} />}
            </div>
            <div className="menu-item-text">
              <span>{isMultiplayerMode ? 'Mode Simulasi Lokal' : 'Mode Online Multiplayer'}</span>
              <small>{isMultiplayerMode ? 'Beralih ke pass-and-play' : 'Bermain realtime bersama teman'}</small>
            </div>
          </button>

          {/* Scoreboard Button */}
          {onOpenScoreboard && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenScoreboard();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <Trophy size={18} color="#eab308" />
              </div>
              <div className="menu-item-text">
                <span>Scoreboard & Peringkat</span>
                <small>Akumulasi poin & riwayat kemenangan</small>
              </div>
            </button>
          )}

          {/* Mode Kocokan */}
          {onToggleShuffleMode && (
            <button className="mobile-menu-item" onClick={onToggleShuffleMode}>
              <div className="menu-item-icon">
                <Shuffle size={18} color="#fbbf24" />
              </div>
              <div className="menu-item-text">
                <span>Kocokan: {shuffleMode === 'hand' ? 'Tangan' : 'Acak Penuh'}</span>
                <small>
                  {shuffleMode === 'hand'
                    ? 'Kartu lebih menggumpal, seperti dikocok tangan'
                    : 'Semua kartu teracak merata'}
                </small>
              </div>
            </button>
          )}

          {/* Bot Meniru Saya (Big Two) */}
          {onOpenBotStyle && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenBotStyle();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <Brain size={18} color="#a78bfa" />
              </div>
              <div className="menu-item-text">
                <span>Gaya Bot (Meniru Saya)</span>
                <small>Rekam gaya main Anda & jadikan bot berpikir seperti Anda</small>
              </div>
            </button>
          )}

          {/* Live Voice Chat (WebRTC) */}
          {onToggleVoice && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onToggleVoice();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                {isVoiceConnected && !isVoiceMuted ? (
                  <Mic size={18} color="#10b981" />
                ) : (
                  <MicOff size={18} color="#94a3b8" />
                )}
              </div>
              <div className="menu-item-text">
                <span>
                  {isVoiceConnected
                    ? isVoiceMuted
                      ? 'Live Voice: Mikrofon Muted'
                      : 'Live Voice: Mikrofon Aktif 🎙️'
                    : 'Gabung Live Voice Chat'}
                </span>
                <small>Bicara langsung secara realtime dengan teman di meja</small>
              </div>
            </button>
          )}

          {/* Voice Output Volume Slider */}
          {isVoiceConnected && onVoiceVolumeChange && (
            <div
              style={{
                margin: '-0.3rem 0 0.6rem 0',
                padding: '0.65rem 0.9rem',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '0.4rem',
                  fontSize: '0.78rem',
                  color: '#94a3b8',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#e2e8f0', fontWeight: 600 }}>
                  <Volume2 size={14} color="#10b981" /> Volume Suara Teman
                </span>
                <span style={{ fontWeight: 700, color: '#10b981', fontSize: '0.8rem' }}>
                  {Math.round(voiceVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={voiceVolume}
                onChange={(e) => onVoiceVolumeChange(parseFloat(e.target.value))}
                style={{
                  width: '100%',
                  accentColor: '#10b981',
                  cursor: 'pointer',
                  height: '5px',
                  borderRadius: '3px',
                }}
                aria-label="Volume Suara Teman"
              />
            </div>
          )}

          {/* Live Chat & Quick Emotes */}
          {onOpenChat && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenChat();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <MessageSquare size={18} color="#38bdf8" />
              </div>
              <div className="menu-item-text">
                <span>Chat Meja & Emote</span>
                <small>Kirim pesan kilat atau ketik pesan obrolan</small>
              </div>
            </button>
          )}

          {/* Google Meet Reactions */}
          {onOpenReactions && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenReactions();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <Smile size={18} color="#fbbf24" />
              </div>
              <div className="menu-item-text">
                <span>Reaksi Emote (Google Meet)</span>
                <small>Kirim emote animasi terbang melayang ke atas</small>
              </div>
            </button>
          )}

          {/* Rules Guide */}
          <button
            className="mobile-menu-item"
            onClick={() => {
              onOpenRules();
              onClose();
            }}
          >
            <div className="menu-item-icon">
              <BookOpen size={18} />
            </div>
            <div className="menu-item-text">
              <span>Buku Aturan Permainan</span>
              <small>{activeGameType === 'game41' ? 'Penjelasan aturan & strategi Remi 41' : activeGameType === 'jengkes' ? 'Penjelasan kasta kartu & Pentung 10x' : 'Penjelasan Rule 1 - 6 & Kartu As'}</small>
            </div>
          </button>

          {/* Settings & Config (Exclusive to Sevens Host / Local mode) */}
          {activeGameType === 'sevens' && (!isMultiplayerMode || isHost) && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenConfig();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <Settings size={18} />
              </div>
              <div className="menu-item-text">
                <span>Pengaturan & Penalti {isMultiplayerMode && '(Host)'}</span>
                <small>Konfigurasi kartu 6 & 8 dan penalti</small>
              </div>
            </button>
          )}

          {/* Match History (Sevens Only) */}
          {activeGameType === 'sevens' && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenHistory();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <History size={18} />
              </div>
              <div className="menu-item-text">
                <span>Riwayat Pertandingan</span>
                <small>Log aksi giliran dan pelanggaran</small>
              </div>
            </button>
          )}

          {/* Sound Toggle */}
          <button className="mobile-menu-item" onClick={onToggleSound}>
            <div className="menu-item-icon">
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </div>
            <div className="menu-item-text">
              <span>Suara Efek: {isMuted ? 'Mati (Bisu)' : 'Aktif'}</span>
              <small>Klik untuk mengubah status suara</small>
            </div>
          </button>

          {/* Soundboard Meme & SFX */}
          {onOpenSoundboard && (
            <button
              className="mobile-menu-item"
              onClick={() => {
                onOpenSoundboard();
                onClose();
              }}
            >
              <div className="menu-item-icon" style={{ color: '#c084fc' }}>
                <Radio size={18} />
              </div>
              <div className="menu-item-text">
                <span>Soundboard Meme</span>
                <small>Putar audio meme lucu langsung ke meja</small>
              </div>
            </button>
          )}

          {/* Restart / Game Baru (Hanya muncul jika permainan telah selesai / Game Over) */}
          {(!isMultiplayerMode || isHost) && isGameOver && (
            <button
              className="mobile-menu-item item-gold"
              onClick={() => {
                onRestart();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <RotateCcw size={18} />
              </div>
              <div className="menu-item-text">
                <span>Kocok Ulang & Mulai Baru</span>
                <small>Kocok 52 kartu dan mulai ronde baru</small>
              </div>
            </button>
          )}

          {/* Claim Host (Only when Host is missing / left) */}
          {isMultiplayerMode && currentRoom && !isHost && !(currentRoom.players || []).some((p) => (p.id === currentRoom.host_id || p.isHost) && !p.isBot) && onClaimHost && (
            <button
              className="mobile-menu-item"
              style={{ borderLeft: '3px solid #fbbf24', background: 'rgba(245, 158, 11, 0.08)' }}
              onClick={() => {
                onClaimHost();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <Crown size={18} color="#fbbf24" />
              </div>
              <div className="menu-item-text">
                <span style={{ color: '#fbbf24', fontWeight: 700 }}>Ambil Alih Host</span>
                <small>Host sebelumnya keluar, jadikan akun Anda sebagai Host</small>
              </div>
            </button>
          )}

          {/* Reset Room / Skor (Multiplayer Host) */}
          {isMultiplayerMode && currentRoom && isHost && onResetRoom && (
            <button
              className="mobile-menu-item"
              style={{ borderLeft: '3px solid #38bdf8', background: 'rgba(56, 189, 248, 0.08)' }}
              onClick={() => {
                onResetRoom();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <RotateCcw size={18} color="#38bdf8" />
              </div>
              <div className="menu-item-text">
                <span style={{ color: '#38bdf8', fontWeight: 700 }}>Reset Meja & Skor</span>
                <small>Bersihkan skor ronde dan kembali ke ruang tunggu</small>
              </div>
            </button>
          )}

          {/* Leave Room (if in multiplayer) */}
          {isMultiplayerMode && currentRoom && (
            <button
              className="mobile-menu-item item-danger"
              onClick={() => {
                onLeaveRoom();
                onClose();
              }}
            >
              <div className="menu-item-icon">
                <LogOut size={18} />
              </div>
              <div className="menu-item-text">
                <span>Tinggalkan Room Online</span>
                <small>Keluar dari room {currentRoom.code}</small>
              </div>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
