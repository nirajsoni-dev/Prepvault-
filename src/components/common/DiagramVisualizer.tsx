import React from 'react';

interface DiagramVisualizerProps {
  type: 'circuit' | 'lens' | 'cell' | 'organic' | 'graph' | 'projectile';
}

export const DiagramVisualizer: React.FC<DiagramVisualizerProps> = ({ type }) => {
  if (type === 'circuit') {
    return (
      <div className="my-3 p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col items-center justify-center">
        <span className="text-[11px] font-semibold text-slate-500 mb-1">Figure: Wheatstone Bridge Circuit</span>
        <svg viewBox="0 0 320 180" className="w-full max-w-[280px] h-auto text-slate-800">
          {/* Bridge diamond wires */}
          <path d="M 60 90 L 160 30 L 260 90 L 160 150 Z" fill="none" stroke="#334155" strokeWidth="2.5" />
          
          {/* Galvanometer center line */}
          <line x1="160" y1="30" x2="160" y2="150" stroke="#334155" strokeWidth="2" strokeDasharray="4 2" />
          <circle cx="160" cy="90" r="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="2" />
          <text x="160" y="94" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0F172A">G</text>

          {/* Resistors text */}
          <rect x="95" y="45" width="28" height="16" rx="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
          <text x="109" y="57" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#0F172A">R₁=4Ω</text>

          <rect x="195" y="45" width="28" height="16" rx="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
          <text x="209" y="57" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#0F172A">R₂=8Ω</text>

          <rect x="95" y="120" width="28" height="16" rx="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
          <text x="109" y="132" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#0F172A">R₃=6Ω</text>

          <rect x="195" y="120" width="28" height="16" rx="3" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
          <text x="209" y="132" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#059669">R_x=?</text>

          {/* Battery terminals */}
          <line x1="60" y1="90" x2="20" y2="90" stroke="#334155" strokeWidth="2" />
          <line x1="260" y1="90" x2="300" y2="90" stroke="#334155" strokeWidth="2" />
          <circle cx="20" cy="90" r="3" fill="#0F172A" />
          <circle cx="300" cy="90" r="3" fill="#0F172A" />
          <text x="20" y="80" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#334155">+ V</text>
          <text x="300" y="80" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#334155">-</text>
        </svg>
      </div>
    );
  }

  return null;
};
