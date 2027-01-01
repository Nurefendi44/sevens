import React, { useState } from 'react';
import { X, Brain, RotateCcw, Sparkles, Activity, Target } from 'lucide-react';
import {
  loadStyleModel,
  resetStyleModel,
  summarizeStyleModel,
  isBigTwoMimicEnabled,
  setBigTwoMimicEnabled,
} from '../engine/bigtwoStyleLearner.js';

function StatBar({ label, value, color, hint }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem' }}>
        <strong>{label}</strong>
        <span style={{ color, fontWeight: 800 }}>{v}%</span>
      </div>
      <div style={{ height: '8px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
        <div style={{ width: `${v}%`, height: '100%', background: color, borderRadius: '999px', transition: 'width 0.4s ease' }} />
      </div>
      {hint && <small style={{ color: 'var(--text-secondary)', fontSize: '0.74rem' }}>{hint}</small>}
    </div>
  );
}

export default function BigTwoBotStyleModal({ onClose }) {
  const [enabled, setEnabled] = useState(() => isBigTwoMimicEnabled());
  const [summary, setSummary] = useState(() => summarizeStyleModel(loadStyleModel()));
  const [confirmReset, setConfirmReset] = useState(false);

  const handleToggle = () => {
    const next = !enabled;
    setBigTwoMimicEnabled(next);
    setEnabled(next);
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    const fresh = resetStyleModel();
    setSummary(summarizeStyleModel(fresh));
    setConfirmReset(false);
  };

  const levelColor =
    summary.level === 'Sangat Mirip'
      ? '#34d399'
      : summary.level === 'Cukup Mirip'
      ? '#38bdf8'
      : summary.level === 'Mulai Belajar'
      ? '#fbbf24'
      : '#94a3b8';

  const sizeLabel = { 1: 'Single', 2: 'Pair', 3: 'Triple', 5: '5 Kartu' };
  const totalLeads = Object.values(summary.leadSizeCounts || {}).reduce((a, b) => a + b, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '680px', width: '92vw', maxHeight: '88vh', overflowY: 'auto' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Brain size={24} color="#a78bfa" />
            <h3 style={{ margin: 0, color: '#a78bfa', fontSize: '1.3rem', fontWeight: 800 }}>
              BOT MENIRU SAYA — BIG TWO
            </h3>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.88rem', lineHeight: '1.55' }}>
          {/* Toggle */}
          <div
            style={{
              background: enabled ? 'rgba(139, 92, 246, 0.14)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${enabled ? 'rgba(167, 139, 250, 0.5)' : 'rgba(148, 163, 184, 0.2)'}`,
              padding: '12px 16px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: '1 1 260px' }}>
              <h4 style={{ color: '#c4b5fd', fontWeight: 700, margin: '0 0 4px 0' }}>Bot Meniru Saya</h4>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                Jika aktif, bot pada mode <strong>Main Lawan Bot</strong> meniru preferensi gaya Anda dan
                mengoptimalkannya dengan analisis sisa tangan, card counting, serta strategi akhir ronde agar
                tidak mudah tersangkut.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggle}
              aria-pressed={enabled}
              style={{
                position: 'relative',
                width: '58px',
                height: '30px',
                borderRadius: '999px',
                border: 'none',
                cursor: 'pointer',
                background: enabled ? 'linear-gradient(135deg, #8b5cf6, #6d28d9)' : 'rgba(71, 85, 105, 0.8)',
                transition: 'background 0.2s ease',
                flexShrink: 0,
              }}
              title={enabled ? 'Matikan Bot Meniru Saya' : 'Aktifkan Bot Meniru Saya'}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '3px',
                  left: enabled ? '31px' : '3px',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: '#fff',
                  transition: 'left 0.2s ease',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                }}
              />
            </button>
          </div>

          {/* Learning Progress */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#38bdf8', fontWeight: 700, margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Activity size={16} /> 1. Progres Belajar
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' }}>
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 10px', borderRadius: '8px' }}>
                <small style={{ color: 'var(--text-secondary)' }}>Langkah Terekam</small>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#f8fafc' }}>{summary.totalDecisions}</div>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 10px', borderRadius: '8px' }}>
                <small style={{ color: 'var(--text-secondary)' }}>Status Model</small>
                <div style={{ fontSize: '1.05rem', fontWeight: 800, color: levelColor }}>{summary.level}</div>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 10px', borderRadius: '8px' }}>
                <small style={{ color: 'var(--text-secondary)' }}>Tebakan Tepat ({summary.similaritySample} langkah terakhir)</small>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#a78bfa' }}>{summary.similarity}%</div>
              </div>
            </div>
            <p style={{ margin: '8px 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Perekaman berjalan otomatis saat Anda bermain di mode <strong>Main Lawan Bot</strong> ({summary.roundsRecorded} ronde selesai,{' '}
              {summary.winsRecorded}× Juara 1). Ronde kemenangan mendapat bobot belajar lebih tinggi.
            </p>
          </div>

          {/* Analisis & Optimasi Bot */}
          {summary.insights?.length > 0 && (
            <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(52, 211, 153, 0.25)', padding: '12px 16px', borderRadius: '10px' }}>
              <h4 style={{ color: '#34d399', fontWeight: 700, margin: '0 0 6px 0' }}>
                Analisis &amp; Optimasi Cerdas Bot
              </h4>
              <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.8rem', color: '#cbd5e1' }}>
                {summary.insights.map((txt, idx) => (
                  <li key={idx}>{txt}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Tendencies */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 16px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h4 style={{ color: '#fbbf24', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Target size={16} /> 2. Kecenderungan Gaya Main Anda
            </h4>
            <StatBar
              label="Agresif (pakai kombinasi kuat)"
              value={summary.aggression}
              color="#f87171"
              hint="Seberapa sering Anda mengeluarkan kombinasi terkuat dibanding yang terlemah."
            />
            <StatBar
              label="Memilih Pass walau bisa melawan"
              value={summary.passRate}
              color="#38bdf8"
              hint="Menunjukkan seberapa sering Anda menahan kartu untuk strategi."
            />
            <StatBar
              label="Keluarkan kartu 2 di awal permainan"
              value={summary.twosEarlyRate}
              color="#fbbf24"
              hint="Persentase langkah yang memakai kartu 2 saat kartu di tangan masih banyak."
            />
            <StatBar
              label="Kesamaan dengan bot standar"
              value={summary.baselineAgreement}
              color="#34d399"
              hint="Semakin rendah, semakin unik gaya main Anda dibanding bot bawaan."
            />
          </div>

          {/* Lead preferences */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 16px', borderRadius: '10px' }}>
            <h4 style={{ color: '#34d399', fontWeight: 700, margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={16} /> 3. Pilihan Saat Meja Bebas
            </h4>
            <p style={{ margin: '0 0 8px 0' }}>
              Favorit Anda: <strong style={{ color: '#fde68a' }}>{summary.favoriteLead}</strong>
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px' }}>
              {[1, 2, 3, 5].map((sz) => {
                const n = summary.leadSizeCounts?.[sz] || 0;
                const p = totalLeads > 0 ? Math.round((n / totalLeads) * 100) : 0;
                return (
                  <div key={sz} style={{ background: 'rgba(0,0,0,0.3)', padding: '6px 8px', borderRadius: '6px', textAlign: 'center' }}>
                    <small style={{ color: 'var(--text-secondary)' }}>{sizeLabel[sz]}</small>
                    <div style={{ fontWeight: 800, color: '#f8fafc' }}>{p}%</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleReset}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: '1px solid rgba(248, 113, 113, 0.6)',
              background: confirmReset ? 'rgba(220, 38, 38, 0.85)' : 'rgba(127, 29, 29, 0.3)',
              color: '#fecaca',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={14} />
            {confirmReset ? 'Yakin? Klik lagi untuk Reset' : 'Reset Rekaman'}
          </button>
          <button type="button" className="btn-primary" onClick={onClose} style={{ minWidth: '130px' }}>
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
