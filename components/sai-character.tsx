import React from 'react';

interface SaiCharacterProps {
  /** wave: greets with one hand. cheer: throws both arms up. */
  mood?: 'wave' | 'cheer';
  className?: string;
}

/** Sai, the portal's helper: a small coder whose woolly hat is far too big for him. */
export default function SaiCharacter({ mood = 'wave', className = '' }: SaiCharacterProps) {
  return (
    <svg viewBox="0 0 240 300" className={`sai ${mood === 'cheer' ? 'sai-cheer' : ''} ${className}`} role="img" aria-label="Sai, a small cartoon coder in a big woolly hat">
      <ellipse cx="120" cy="288" rx="66" ry="8" fill="#0b1d2d" opacity="0.18" />

      <g className="sai-body">
        {/* Legs and boots */}
        <rect x="90" y="236" width="24" height="36" rx="8" fill="#2b4659" />
        <rect x="126" y="236" width="24" height="36" rx="8" fill="#2b4659" />
        <path d="M80 284 q0 -20 20 -20 h16 v20z" fill="#8c4a2f" />
        <path d="M160 284 q0 -20 -20 -20 h-16 v20z" fill="#8c4a2f" />
        <rect x="78" y="280" width="39" height="8" rx="4" fill="#5a2f1f" />
        <rect x="123" y="280" width="39" height="8" rx="4" fill="#5a2f1f" />

        {/* Arm behind the jacket */}
        <g className="sai-arm-left">
          <path d="M72 188 q-26 14 -26 42" fill="none" stroke="#14547a" strokeWidth="24" strokeLinecap="round" />
          <circle cx="46" cy="236" r="14" fill="#f2c86f" />
        </g>

        {/* Puffy jacket */}
        <path d="M62 200 q0 -36 58 -36 t58 36 v26 q0 24 -24 24 h-68 q-24 0 -24 -24z" fill="#2782b0" />
        <path d="M63 202 q57 14 114 0 M62 226 q58 14 116 0" fill="none" stroke="#1b6a97" strokeWidth="4" strokeLinecap="round" />
        <text x="120" y="221" textAnchor="middle" fontSize="19" fontWeight="800" fill="#ffffff" fontFamily="monospace">{'{ }'}</text>

        {/* Waving arm */}
        <g className="sai-arm-right">
          <path d="M166 190 q30 -8 36 -44" fill="none" stroke="#2782b0" strokeWidth="24" strokeLinecap="round" />
          <circle cx="203" cy="136" r="15" fill="#f2c86f" />
          <circle cx="190" cy="133" r="6" fill="#f2c86f" />
        </g>

        <g className="sai-head">
          {/* Ears, face, hair */}
          <circle cx="62" cy="122" r="11" fill="#b87a50" />
          <circle cx="178" cy="122" r="11" fill="#b87a50" />
          <path d="M62 112 q0 -52 58 -52 t58 52 q0 54 -58 54 t-58 -54z" fill="#c98d62" />
          <path d="M66 96 q10 14 22 4 q8 12 20 2 q10 10 22 0 q12 10 22 -2 q12 8 22 -4 l-2 -12 h-104z" fill="#2a1b16" />

          {/* Eyes and glasses */}
          <g className="sai-eyes">
            <circle cx="96" cy="121" r="6.5" fill="#1c1512" />
            <circle cx="144" cy="121" r="6.5" fill="#1c1512" />
            <circle cx="98.5" cy="118.5" r="2.2" fill="#ffffff" />
            <circle cx="146.5" cy="118.5" r="2.2" fill="#ffffff" />
          </g>
          <g fill="#ffffff" fillOpacity="0.22" stroke="#10283b" strokeWidth="4.5">
            <circle cx="96" cy="121" r="19" />
            <circle cx="144" cy="121" r="19" />
            <path d="M115 119 q5 -5 10 0" fill="none" />
          </g>
          <path d="M120 128 q7 7 0 10" fill="none" stroke="#96603c" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="78" cy="144" r="8" fill="#e78a8a" opacity="0.45" />
          <circle cx="162" cy="144" r="8" fill="#e78a8a" opacity="0.45" />

          {/* Grin with one missing tooth */}
          <path d="M98 144 q22 6 44 0 q-3 19 -22 19 t-22 -19z" fill="#5d1c2f" />
          <path d="M101 145.5 q19 5 38 0 l-1.5 6 q-17.5 4 -35 0z" fill="#ffffff" />
          <rect x="122" y="146.5" width="7" height="7.5" fill="#5d1c2f" />

          {/* The hat that is too big */}
          <g className="sai-hat">
            <path d="M52 92 q-4 -76 68 -76 t68 76z" fill="#c23f61" />
            <path d="M58 70 l12 -12 12 12 12 -12 12 12 12 -12 12 12 12 -12 12 12 12 -12 12 12" fill="none" stroke="#fae8c0" strokeWidth="5" strokeLinejoin="round" />
            <rect x="46" y="80" width="148" height="23" rx="11.5" fill="#fae8c0" />
            <path d="M66 84 v15 M84 84 v15 M102 84 v15 M120 84 v15 M138 84 v15 M156 84 v15 M174 84 v15" stroke="#e2b14c" strokeWidth="3" strokeLinecap="round" />
            <circle className="sai-bobble" cx="120" cy="13" r="13" fill="#fae8c0" />
          </g>
        </g>

        {/* Scarf */}
        <path d="M76 164 q44 20 88 0 l5 17 q-49 21 -98 0z" fill="#72dfc1" />
        <path className="sai-scarf" d="M84 178 l24 6 -8 48 -24 -6z" fill="#3da088" />
      </g>
    </svg>
  );
}
