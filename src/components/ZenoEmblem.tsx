import React from 'react';

interface ZenoEmblemProps {
  size?: number;
  active?: boolean;
  className?: string;
}

export const ZenoEmblem: React.FC<ZenoEmblemProps> = ({
  size = 36,
  active = false,
  className = '',
}) => {
  const gradientId = React.useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>

      {/* Outer architectural shield */}
      <path
        d="M24 4L40 10.5V22.5C40 32.8 33.1 40.9 24 44C14.9 40.9 8 32.8 8 22.5V10.5L24 4Z"
        fill={active ? 'rgba(0, 229, 255, 0.12)' : 'rgba(14, 20, 32, 0.96)'}
        stroke={`url(#${gradientId})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Inner beveled highlight */}
      <path
        d="M24 7.8L36.8 13V22.5C36.8 30.8 31.3 37.5 24 40.2C16.7 37.5 11.2 30.8 11.2 22.5V13L24 7.8Z"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* Inner secure passage infinity loop */}
      <path
        d="M17.2 24C17.2 21.4 19.3 19.4 21.8 19.4C24.2 19.4 25.7 21.8 26.8 24C27.9 26.2 29.4 28.6 31.8 28.6C34.3 28.6 36.4 26.6 36.4 24C36.4 21.4 34.3 19.4 31.8 19.4C29.4 19.4 27.9 21.8 26.8 24C25.7 26.2 24.2 28.6 21.8 28.6C19.3 28.6 17.2 26.6 17.2 24Z"
        stroke={`url(#${gradientId})`}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(-2.8 0)"
      />
    </svg>
  );
};
