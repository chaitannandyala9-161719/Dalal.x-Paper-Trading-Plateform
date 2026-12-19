import React, { useEffect, useRef, useState } from 'react';
import { Award, Download, Lock, CheckCircle2 } from 'lucide-react';
import { playSound } from '../lib/soundEngine.ts';

interface CertificatePanelProps {
  defaultName: string;
  completedModules: number;
  totalModules: number;
  pdfOpened: boolean;
}

export const CertificatePanel: React.FC<CertificatePanelProps> = ({
  defaultName,
  completedModules,
  totalModules,
  pdfOpened,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [learnerName, setLearnerName] = useState(defaultName || 'DALALX Learner');
  const unlocked = completedModules >= 1 || pdfOpened;
  const certId = `DLX-NCSR-${String(learnerName.length * 137 + completedModules * 41 + 2026).slice(-5)}`;
  const issuedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  useEffect(() => {
    if (defaultName && learnerName === 'DALALX Learner') {
      setLearnerName(defaultName);
    }
  }, [defaultName, learnerName]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 840;
    canvas.width = W;
    canvas.height = H;

    // Deep institutional slate background
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#070D19');
    grad.addColorStop(0.55, '#0B162C');
    grad.addColorStop(1, '#081326');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative corner glow
    const glow = ctx.createRadialGradient(W - 140, 120, 20, W - 140, 120, 360);
    glow.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
    glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Outer & inner borders
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(52, 52, W - 104, H - 104);

    // Brand Header
    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DALALX TRADING ACADEMY  ·  STAGE 1', W / 2, 130);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '15px sans-serif';
    ctx.fillText('In Association with NCSR Group of Companies Pvt. Ltd.', W / 2, 162);

    // Main Certificate Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText('Certificate of Completion', W / 2, 260);

    // Divider line
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 140, 290);
    ctx.lineTo(W / 2 + 140, 290);
    ctx.stroke();

    // Subtitle
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '20px sans-serif';
    ctx.fillText('This certifies that', W / 2, 345);

    // Learner Name
    const display = (learnerName || 'DALALX Learner').trim().slice(0, 40);
    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 50px Georgia, serif';
    ctx.fillText(display, W / 2, 425);

    // Name underline
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 260, 448);
    ctx.lineTo(W / 2 + 260, 448);
    ctx.stroke();

    // Achievement statement
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '22px sans-serif';
    ctx.fillText('has completed the foundational Indian stock market curriculum:', W / 2, 505);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('The Indian Stock Market: Trading for Beginners (Stage 1)', W / 2, 550);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '17px sans-serif';
    ctx.fillText(
      `Academy Modules Completed: ${completedModules} / ${totalModules}   ·   Educational Achievement Only`,
      W / 2,
      592,
    );

    // Footer metadata
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText('ISSUED ON', 110, 690);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(issuedDate, 110, 720);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText('CERTIFICATE ID', W / 2, 690);
    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(certId, W / 2, 720);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText('CURRICULUM PARTNER', W - 110, 690);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('NCSR · vedha.ai', W - 110, 720);

    // Disclaimer footer
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      'Non-regulatory educational completion certificate · No investment advice or SEBI certification implied.',
      W / 2,
      782,
    );
  }, [learnerName, completedModules, totalModules, issuedDate, certId]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    playSound('profitGain');
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `DALALX_Stage1_Certificate_${(learnerName || 'learner').replace(/\s+/g, '_')}.png`;
    a.click();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            {unlocked ? <Award className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Stage 1 Completion Certificate
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {unlocked
                ? 'Unlocked! Customize your name and download your high-resolution PNG certificate.'
                : 'Open the Stage 1 PDF Guide or complete at least 1 Academy quiz module to unlock your download.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!unlocked}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download Certificate (PNG)</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex-1 min-w-[240px] max-w-sm">
          <span className="block text-[11px] text-slate-500 mb-1">Name on Certificate</span>
          <input
            type="text"
            value={learnerName}
            onChange={(e) => setLearnerName(e.target.value)}
            maxLength={40}
            placeholder="Enter your full name"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${pdfOpened ? 'text-emerald-500' : 'text-slate-400'}`}
            />
            <span>Stage 1 Guide {pdfOpened ? 'Opened' : 'Pending'}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${completedModules >= 1 ? 'text-emerald-500' : 'text-slate-400'}`}
            />
            <span>
              Quizzes: {completedModules}/{totalModules}
            </span>
          </span>
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 shadow-lg">
        <canvas ref={canvasRef} className="w-full h-auto block" />
      </div>
    </div>
  );
};
