import React from 'react';
import { X, AlertTriangle, Sparkles, Zap, Layers } from 'lucide-react';

export default function RulesGuideJengkesModal({ isOpen = true, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '680px', width: '92vw', maxHeight: '88vh', overflowY: 'auto' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.5rem' }}>🃏</span>
            <h3 style={{ margin: 0, color: '#fbbf24', fontSize: '1.25rem', fontWeight: 800 }}>
              PANDUAN ATURAN REMI JENGKES
            </h3>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.88rem', lineHeight: '1.55' }}
        >
          {/* 1. Setup & Joker Indicator */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#38bdf8', fontWeight: 700, margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Layers size={16} /> 1. Jumlah Pemain, Dek &amp; Penentu Joker Acak
            </h4>
            <ul style={{ paddingLeft: '1.25rem', margin: 0, display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <li>
                <strong>2–4 Pemain:</strong> Menggunakan <strong>Single Deck (52 kartu standar)</strong>.
              </li>
              <li>
                <strong>5–7 Pemain:</strong> Otomatis menggunakan <strong>Double Deck (104 kartu standar)</strong>.
              </li>
              <li>
                <strong>Indikator Joker Acak:</strong> Di awal ronde, 1 kartu diambil acak sebagai <strong>Indikator Joker</strong> lalu dikembalikan ke dek. Semua kartu dengan <strong>angka yang sama (semua kembang)</strong> menjadi Joker pada ronde berjalan.
              </li>
              <li>
                Setiap pemain dibagikan <strong>7 kartu awal</strong>; 1 kartu dibuka sebagai awal Tumpukan Buangan.
              </li>
            </ul>
          </div>

          {/* 2. Kasta Kartu & Nilai Poin */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#fbbf24', fontWeight: 700, margin: '0 0 8px 0' }}>
              2. Kasta Kartu &amp; Nilai Poin (Dilarang Campur Kasta!)
            </h4>
            <p style={{ margin: '0 0 8px 0', color: 'var(--text-secondary)' }}>
              Kartu dibagi menjadi 3 kasta terpisah. Kombinasi lintas kasta seperti <code>9-10-J</code> atau <code>Q-K-A</code> <strong>TIDAK SAH</strong>:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '7px 10px', background: 'rgba(255, 255, 255, 0.04)', borderRadius: '6px', flexWrap: 'wrap' }}>
                <strong>1. ANGKA (2 – 10)</strong>
                <span style={{ color: '#93c5fd' }}>5 Poin (Pentung 50) • Wajib Straight Flush satu kembang (mis. 4♠ 5♠ 6♠)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '7px 10px', background: 'rgba(255, 255, 255, 0.04)', borderRadius: '6px', flexWrap: 'wrap' }}>
                <strong>2. COURT (J, Q, K)</strong>
                <span style={{ color: '#c4b5fd' }}>10 Poin (Pentung 100) • Wajib Straight Flush J-Q-K satu kembang</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '7px 10px', background: 'rgba(2, 132, 199, 0.14)', borderRadius: '6px', border: '1px solid rgba(56, 189, 248, 0.3)', flexWrap: 'wrap' }}>
                <strong>3. AS (A)</strong>
                <span style={{ color: '#38bdf8' }}>15 Poin (Pentung 150) • Set As min. 3 kartu (maks 4 Single / 8 Double Deck)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '7px 10px', background: 'rgba(168, 85, 247, 0.16)', borderRadius: '6px', border: '1px solid rgba(168, 85, 247, 0.38)', flexWrap: 'wrap' }}>
                <strong>★ JOKER (WILDCARD)</strong>
                <span style={{ color: '#e9d5ff' }}>
                  Joker Angka hanya untuk <strong>Angka</strong> • Joker J/Q/K untuk <strong>Angka &amp; Court</strong> • Joker As untuk <strong>Angka &amp; As</strong> • Skor ikut kasta (+5/+10/+15), sisa tak jadi −25 (Pentung 250)
                </span>
              </div>
            </div>
          </div>

          {/* 3. Alur Giliran & Aturan Ambil Buangan */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#34d399', fontWeight: 700, margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={16} /> 3. Mengambil dari Dek vs Tumpukan Buangan
            </h4>
            <ul style={{ paddingLeft: '1.25rem', margin: 0, display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <li>
                <strong>Ambil Dek Utama:</strong> Ambil 1 kartu tertutup, bebas menurunkan rangkaian atau langsung membuang 1 kartu.
              </li>
              <li>
                <strong>Ambil Tumpukan Buangan (Maks N − 1 Kartu):</strong> Minimal <strong>1 kartu</strong> yang terambil wajib langsung dirangkai &amp; diturunkan pada giliran yang sama.
              </li>
              <li>
                <strong>Aturan Ekspansi 2k:</strong> Jika Anda hanya mengandalkan grup <em>k ≥ 2</em> kartu serangkaian dari buangan (mis. <code>7♠</code> &amp; <code>9♠</code>), maka seluruh grup tersebut wajib turun dengan total minimal <strong>2k</strong> (4 kartu untuk 2 serangkaian). Namun jika Anda sudah menjadikan kartu buangan lain (mis. <code>4♦</code>), maka grup <code>7♠ 8♠ 9♠</code> sah diturunkan cukup 3 kartu saja.
              </li>
              <li>
                <strong>Larangan Buang As Awal:</strong> Anda dilarang membuang kartu As sebelum menurunkan minimal 1 rangkaian di meja (kecuali seluruh kartu di tangan adalah As).
              </li>
            </ul>
          </div>

          {/* 4. Mekanik Pentung */}
          <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.28)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#f87171', fontWeight: 700, margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Zap size={16} color="#fbbf24" /> 4. Mekanik &quot;PENTUNG&quot; (Penalti &amp; Bonus 10×!)
            </h4>
            <p style={{ margin: 0 }}>
              Jika <strong>Pemain A</strong> membuang kartu umpan ke tumpukan buangan, lalu pada giliran berikutnya <strong>Pemain B</strong> mengambil kartu buangan tersebut dan langsung <strong>Tutup (menghabiskan kartu)</strong> pada giliran yang sama: Pemain A terkena penalti <strong>10× nilai dasar kartu umpan</strong> (<code>-50</code> / <code>-100</code> / <code>-150</code> / <code>-250</code>), dan Pemain B memperoleh bonus dengan nominal yang sama!
            </p>
          </div>

          {/* 5. Rumus Skor Ronde */}
          <div style={{ background: 'rgba(56, 189, 248, 0.06)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#38bdf8', fontWeight: 700, margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertTriangle size={16} /> 5. Perhitungan Skor Ronde &amp; Dek Habis
            </h4>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 12px', borderRadius: '6px', fontWeight: 700, color: '#38bdf8', marginBottom: '8px' }}>
              Skor Ronde = Rangkaian (+Meja &amp; +Jadi di Tangan) − Sisa Kartu di Tangan ± Pentung
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Jika Dek Utama habis tanpa ada yang menutup, ronde langsung berakhir dan rangkaian sah yang sudah jadi di tangan tetap dihitung sebagai nilai positif (+). Peringkat sesi diurutkan murni berdasarkan akumulasi skor total.
            </p>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn-primary" onClick={onClose} style={{ minWidth: '130px' }}>
            Saya Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
