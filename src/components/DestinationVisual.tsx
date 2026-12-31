import React from 'react';

interface DestinationVisualProps {
  id: string;
  name: string;
  className?: string;
}

export const DestinationVisual: React.FC<DestinationVisualProps> = ({ id, name, className = '' }) => {
  switch (id) {
    case 'kyoto':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#1E192E] via-[#2D234A] to-[#14121E] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            <defs>
              <radialGradient id="kyoto-moon" cx="75%" cy="25%" r="35%">
                <stop offset="0%" stopColor="#C7F36B" stopOpacity="0.35" />
                <stop offset="50%" stopColor="#B69AE8" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#21182F" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="pagoda-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B69AE8" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#251D33" />
              </linearGradient>
            </defs>
            <circle cx="310" cy="70" r="50" fill="url(#kyoto-moon)" />
            <path d="M-20 220 Q80 160 180 200 T380 180 T500 230 L500 300 L-20 300 Z" fill="#2B203D" />
            <path d="M-20 240 Q120 200 240 230 T460 210 L500 300 L-20 300 Z" fill="#21182F" />
            
            {/* Five-story Pagoda Silhouette */}
            <g transform="translate(140, 70) scale(0.65)" fill="url(#pagoda-grad)">
              <line x1="100" y1="10" x2="100" y2="60" stroke="#C7F36B" strokeWidth="2.5" />
              <circle cx="100" cy="18" r="4" fill="#C7F36B" />
              <path d="M70 60 L100 45 L130 60 Q100 56 70 60 Z" />
              <rect x="90" y="60" width="20" height="15" fill="#3A2E50" />
              <path d="M60 85 L100 70 L140 85 Q100 80 60 85 Z" />
              <rect x="88" y="85" width="24" height="18" fill="#3A2E50" />
              <path d="M50 115 L100 98 L150 115 Q100 108 50 115 Z" />
              <rect x="86" y="115" width="28" height="22" fill="#3A2E50" />
              <path d="M40 150 L100 130 L160 150 Q100 142 40 150 Z" />
              <rect x="84" y="150" width="32" height="26" fill="#3A2E50" />
              <path d="M30 190 L100 168 L170 190 Q100 180 30 190 Z" />
              <rect x="80" y="190" width="40" height="35" fill="#3A2E50" />
            </g>

            <path d="M-10 40 Q80 50 120 110" stroke="#7655B8" strokeWidth="3" fill="none" />
            <circle cx="60" cy="46" r="4" fill="#B69AE8" />
            <circle cx="78" cy="54" r="5" fill="#C7F36B" />
            <circle cx="100" cy="78" r="4" fill="#B69AE8" />
            <circle cx="118" cy="106" r="5" fill="#C7F36B" opacity="0.9" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'amalfi':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#1F1932] via-[#2A203F] to-[#181423] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            <circle cx="280" cy="65" r="45" fill="#C7F36B" opacity="0.2" />
            <circle cx="280" cy="65" r="25" fill="#B69AE8" opacity="0.3" />

            <path d="M-20 80 Q100 120 160 210 L180 300 L-20 300 Z" fill="#34284E" />
            <path d="M0 120 Q80 150 130 230 L140 300 L0 300 Z" fill="#241B37" />

            <g fill="#B69AE8" opacity="0.85">
              <rect x="40" y="160" width="16" height="18" rx="1" fill="#B69AE8" />
              <rect x="58" y="150" width="18" height="22" rx="1" fill="#C7F36B" opacity="0.8" />
              <rect x="78" y="165" width="15" height="17" rx="1" fill="#B69AE8" />
              <rect x="50" y="185" width="22" height="20" rx="1" fill="#7655B8" />
              <rect x="74" y="188" width="18" height="24" rx="1" fill="#C7F36B" opacity="0.9" />
              <rect x="94" y="195" width="20" height="22" rx="1" fill="#B69AE8" />
            </g>

            <rect x="130" y="210" width="280" height="90" fill="#201C35" />
            <path d="M150 235 Q220 230 290 238 T420 235" stroke="#C7F36B" strokeWidth="1" opacity="0.4" />
            <path d="M170 255 Q240 250 310 258 T440 255" stroke="#B69AE8" strokeWidth="1" opacity="0.3" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'manali':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#1B182B] via-[#27213C] to-[#151221] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            {/* Snowy Himalayan Peaks */}
            <polygon points="100,50 180,180 20,180" fill="#382C52" />
            <polygon points="100,50 120,100 100,120 80,100" fill="#C7F36B" opacity="0.4" />
            
            <polygon points="230,40 330,190 130,190" fill="#2F2445" />
            <polygon points="230,40 255,100 230,120 205,100" fill="#B69AE8" opacity="0.5" />

            <polygon points="340,70 420,200 260,200" fill="#241B37" />

            {/* Pine Trees */}
            <g fill="#1D152C">
              <polygon points="60,170 70,200 50,200" />
              <polygon points="85,165 98,205 72,205" />
              <polygon points="140,170 152,210 128,210" />
              <polygon points="260,165 272,210 248,210" />
              <polygon points="290,160 302,205 278,205" />
            </g>

            {/* River Beas */}
            <path d="M0 230 Q120 220 220 235 T400 225 L400 300 L0 300 Z" fill="#251E38" />
            <path d="M0 240 Q150 235 300 242 T400 238" stroke="#C7F36B" strokeWidth="1.5" opacity="0.4" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'banff':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#181628] via-[#241F3A] to-[#14121E] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            <polygon points="120,40 200,190 40,190" fill="#3A2D54" />
            <polygon points="120,40 150,110 120,130 90,110" fill="#B69AE8" opacity="0.6" />
            <polygon points="260,65 350,210 170,210" fill="#2E2344" />
            <polygon points="260,65 285,120 260,135 235,120" fill="#C7F36B" opacity="0.5" />
            
            <rect x="0" y="210" width="400" height="90" fill="#1C182B" />
            <path d="M0 215 Q100 212 200 217 T400 214" stroke="#C7F36B" strokeWidth="1.5" opacity="0.5" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'reykjavik':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#141324] via-[#1F1C36] to-[#12111E] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            <path d="M-20 60 C80 20, 140 100, 240 40 S360 80, 420 30" stroke="#C7F36B" strokeWidth="18" opacity="0.35" filter="blur(8px)" />
            <path d="M-20 70 C90 35, 160 110, 260 55 S380 95, 420 45" stroke="#B69AE8" strokeWidth="14" opacity="0.4" filter="blur(6px)" />
            <polygon points="-20,220 80,180 180,210 270,175 360,205 420,180 420,300 -20,300" fill="#241B37" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'goa':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#211A35] via-[#2F2148] to-[#171424] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            <circle cx="310" cy="80" r="45" fill="#C7F36B" opacity="0.25" />
            <circle cx="310" cy="80" r="22" fill="#B69AE8" opacity="0.4" />
            {/* Palm Trees */}
            <path d="M90 220 Q110 140 130 90" stroke="#3A2C55" strokeWidth="4" fill="none" />
            <path d="M130 90 Q100 80 80 100" stroke="#C7F36B" strokeWidth="2.5" fill="none" />
            <path d="M130 90 Q150 75 170 95" stroke="#C7F36B" strokeWidth="2.5" fill="none" />
            <path d="M130 90 Q140 110 155 130" stroke="#B69AE8" strokeWidth="2.5" fill="none" />
            
            {/* Beach shoreline */}
            <rect x="0" y="210" width="400" height="90" fill="#221B35" />
            <path d="M0 220 Q120 215 240 224 T400 220" stroke="#C7F36B" strokeWidth="1.5" opacity="0.4" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'varanasi':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#261B36] via-[#36214B] to-[#181223] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            {/* Full Moon & River Glow */}
            <circle cx="200" cy="65" r="35" fill="#C7F36B" opacity="0.25" />
            <circle cx="200" cy="65" r="18" fill="#F3F1FA" opacity="0.6" />

            {/* Ancient Ghats Steps & Temple Spires */}
            <g fill="#7655B8" opacity="0.85">
              <polygon points="60,140 50,210 70,210" fill="#B69AE8" />
              <polygon points="120,120 105,210 135,210" fill="#C7F36B" opacity="0.8" />
              <polygon points="180,135 165,210 195,210" fill="#B69AE8" />
              <polygon points="260,125 245,210 275,210" fill="#C7F36B" opacity="0.8" />
              <polygon points="320,145 310,210 330,210" fill="#B69AE8" />
            </g>

            {/* Sacred Ganges River with Floating Diyas */}
            <rect x="0" y="210" width="400" height="90" fill="#221832" />
            <circle cx="80" cy="240" r="3" fill="#C7F36B" />
            <circle cx="150" cy="250" r="3.5" fill="#B69AE8" />
            <circle cx="240" cy="245" r="3" fill="#C7F36B" />
            <circle cx="310" cy="255" r="2.5" fill="#C7F36B" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    case 'santorini':
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#1C1832] via-[#262045] to-[#141223] ${className}`}>
          <svg className="w-full h-full object-cover" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" fill="none">
            {/* Caldera Cliff */}
            <path d="M-20 120 Q120 150 180 230 L200 300 L-20 300 Z" fill="#2B2144" />
            {/* Blue Dome Silhouette */}
            <circle cx="120" cy="160" r="18" fill="#7655B8" />
            <rect x="100" y="160" width="40" height="30" fill="#F3F1FA" opacity="0.9" />
            <circle cx="170" cy="180" r="14" fill="#C7F36B" opacity="0.8" />
            <rect x="155" y="180" width="30" height="25" fill="#F3F1FA" opacity="0.9" />
            
            {/* Aegean Sea */}
            <rect x="160" y="210" width="240" height="90" fill="#1C1830" />
            <path d="M180 235 Q260 230 340 238 T440 235" stroke="#C7F36B" strokeWidth="1" opacity="0.4" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-90" />
        </div>
      );

    default:
      return (
        <div className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#261E38] to-[#1B1527] flex items-center justify-center ${className}`}>
          <div className="w-16 h-16 rounded-full bg-[#B69AE8]/15 border border-[#B69AE8]/30 flex items-center justify-center shadow-lg">
            <span className="text-xl font-bold font-mono text-[#C7F36B]">{name.slice(0, 2).toUpperCase()}</span>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#251D33] via-transparent to-transparent opacity-85" />
        </div>
      );
  }
};
