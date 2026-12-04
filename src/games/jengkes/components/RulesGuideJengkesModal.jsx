import React from 'react';
import { X, HelpCircle, Sparkles, AlertTriangle, Zap } from 'lucide-react';

export default function RulesGuideJengkesModal({ isOpen = true, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-lg"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '680px', maxHeight: '88vh', overflowY: 'auto' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HelpCircle size={20} color="#fbbf24" />
            <h2 style={{ margin: 0 }}>Panduan Aturan Remi Jengkes</h2>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="rules-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', lineHeight: 1.55 }}>
          <section className="rules-card">
            <h3>1. Jumlah Pemain & Dek Kartu</h3>
            <ul>
              <li><strong>2–4 Pemain:</strong> Single Deck (<strong>52 kartu</strong> standar).</li>
              <li><strong>5–7 Pemain:</strong> Otomatis <strong>Double Deck</strong> (<strong>104 kartu</strong> standar).</li>
              <li><strong>Penentu Joker Acak:</strong> Di awal ronde, 1 kartu diambil acak sebagai <strong>Indikator Joker</strong> lalu dikembalikan ke dek. Semua kartu dengan angka tersebut (semua kembang) menjadi Joker pada ronde berjalan.</li>
              <li>Setiap pemain dibagikan <strong>7 kartu awal</strong>.</li>
            </ul>
          </section>

          <section className="rules-card">
            <h3>2. Kasta Kartu & Nilai Poin</h3>
            <ul>
              <li><strong>Angka (2–10):</strong> 5 poin (Pentung <strong>50 poin</strong>) — Wajib Straight Flush satu kembang (mis. 4♠ 5♠ 6♠).</li>
              <li><strong>Court (J, Q, K):</strong> 10 poin (Pentung <strong>100 poin</strong>) — Wajib Straight Flush J-Q-K satu kembang.</li>
              <li><strong>As (A):</strong> 15 poin (Pentung <strong>150 poin</strong>) — Wajib Set As minimal 3 kartu (maks 4 di Single Deck, 8 di Double Deck).</li>
              <li><strong>Joker (🃏):</strong> 25 poin (Pentung <strong>250 poin</strong>) — Wildcard bebas, tidak boleh melampaui batas kasta atau seluruhnya Joker.</li>
              <li><strong>Dilarang Campur Kasta:</strong> Kombinasi <code>9-10-J</code> atau <code>Q-K-A</code> <strong>TIDAK SAH</strong>.</li>
            </ul>
          </section>

          <section className="rules-card">
            <h3><Sparkles size={15} /> 3. Mengambil Kartu Buangan</h3>
            <ul>
              <li>Boleh mengambil maksimal <strong>N - 1 kartu teratas</strong> dari Tumpukan Buangan.</li>
              <li>Semua kartu yang diambil dari buangan <strong>wajib langsung diturunkan</strong> menjadi rangkaian pada giliran yang sama.</li>
              <li><strong>Aturan 2k:</strong> Jika mengambil <em>k ≥ 2</em> kartu serangkaian dari buangan (misal <code>5♥</code> &amp; <code>6♥</code>), total panjang rangkaiannya wajib minimal <strong>2k</strong> (4 kartu).</li>
            </ul>
          </section>

          <section className="rules-card" style={{ borderColor: 'rgba(245, 158, 11, 0.45)' }}>
            <h3><Zap size={15} color="#fbbf24" /> 4. Mekanik &quot;PENTUNG&quot; (10x Lipat!)</h3>
            <p style={{ margin: 0 }}>
              Jika Pemain A membuang kartu umpan, lalu pada giliran berikutnya Pemain B mengambil kartu buangan tersebut dan langsung <strong>Tutup (menghabiskan kartu)</strong> di giliran yang sama:
              Pemain A terkena penalti <strong>10x nilai kartu</strong>, dan Pemain B mendapat bonus yang sama!
            </p>
          </section>

          <section className="rules-card">
            <h3><AlertTriangle size={15} /> 5. Rumus Skor Ronde</h3>
            <p style={{ margin: 0 }}>
              <strong>Skor = Total Nilai Rangkaian di Meja (+) − Total Sisa Kartu di Tangan (−) ± Bonus/Penalti Pentung</strong>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
