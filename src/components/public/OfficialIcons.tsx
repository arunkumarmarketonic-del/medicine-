import React from 'react';

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      fill="#25D366"
      d="M16 3C8.83 3 3 8.83 3 16c0 2.29.6 4.53 1.74 6.5L3 29l6.67-1.71A12.95 12.95 0 0 0 16 29c7.17 0 13-5.83 13-13S23.17 3 16 3Z"
    />
    <path
      fill="#FFFFFF"
      d="M22.64 19.2c-.36-.18-2.14-1.06-2.47-1.18-.33-.12-.57-.18-.81.18s-.93 1.18-1.14 1.42c-.21.24-.42.27-.78.09-.36-.18-1.53-.56-2.91-1.79-1.08-.96-1.81-2.15-2.02-2.51-.21-.36-.02-.56.16-.74.16-.16.36-.42.54-.63.18-.21.24-.36.36-.6.12-.24.06-.45-.03-.63-.09-.18-.81-1.95-1.11-2.67-.29-.7-.59-.61-.81-.62h-.69c-.24 0-.63.09-.96.45-.33.36-1.26 1.23-1.26 3s1.29 3.48 1.47 3.72c.18.24 2.54 3.88 6.15 5.44.86.37 1.53.59 2.05.76.86.27 1.65.23 2.27.14.69-.1 2.14-.87 2.44-1.72.3-.84.3-1.56.21-1.72-.09-.15-.33-.24-.69-.42Z"
    />
  </svg>
);

export const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <defs>
      <radialGradient id="igGrad" cx="30%" cy="107%" r="150%">
        <stop offset="0%" stopColor="#FDF497" />
        <stop offset="5%" stopColor="#FDF497" />
        <stop offset="45%" stopColor="#FD5949" />
        <stop offset="60%" stopColor="#D6249F" />
        <stop offset="90%" stopColor="#285AEB" />
      </radialGradient>
    </defs>
    <rect x="3" y="3" width="26" height="26" rx="7" fill="url(#igGrad)" />
    <rect x="8.5" y="8.5" width="15" height="15" rx="4.5" fill="none" stroke="#FFFFFF" strokeWidth="2.1" />
    <circle cx="16" cy="16" r="3.6" fill="none" stroke="#FFFFFF" strokeWidth="2.1" />
    <circle cx="20.6" cy="11.4" r="1.2" fill="#FFFFFF" />
  </svg>
);

export const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="13.5" fill="#1877F2" />
    <path
      fill="#FFFFFF"
      d="M18.3 29.2v-9.6h3.2l.48-3.74h-3.68v-2.39c0-1.08.3-1.82 1.85-1.82h1.98V8.3c-.34-.05-1.52-.15-2.89-.15-2.86 0-4.82 1.75-4.82 4.95v2.76h-3.24v3.74h3.24v9.6h3.88Z"
    />
  </svg>
);

export const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      fill="#FF0000"
      d="M28.6 9.8a3.2 3.2 0 0 0-2.25-2.26C24.36 7 16 7 16 7s-8.36 0-10.35.54A3.2 3.2 0 0 0 3.4 9.8 33.4 33.4 0 0 0 2.86 16c0 2.13.18 4.25.54 6.2a3.2 3.2 0 0 0 2.25 2.26C7.64 25 16 25 16 25s8.36 0 10.35-.54a3.2 3.2 0 0 0 2.25-2.26c.36-1.95.54-4.07.54-6.2s-.18-4.25-.54-6.2Z"
    />
    <path fill="#FFFFFF" d="M13.3 19.9v-7.8l6.8 3.9-6.8 3.9Z" />
  </svg>
);

export const GoogleMapsIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M16 3C10.5 3 6 7.5 6 13c0 2.8 1.2 5.4 3 7.2L16 13l3.6-8.4A9.9 9.9 0 0 0 16 3Z"
    />
    <path
      fill="#4285F4"
      d="M22.5 5.4 16 13l7 7.2c1.8-1.8 3-4.4 3-7.2 0-3-1.3-5.8-3.5-7.6Z"
    />
    <path
      fill="#34A853"
      d="M16 13 9 20.2c2.5 2.5 5.6 5.9 6.5 8.2.2.5.8.5 1 0 .9-2.3 4-5.7 6.5-8.2L16 13Z"
    />
    <path
      fill="#FBBC04"
      d="M6.8 9.2A9.9 9.9 0 0 0 6 13c0 2.8 1.2 5.4 3 7.2L16 13 6.8 9.2Z"
    />
    <circle cx="16" cy="13" r="4" fill="#FFFFFF" />
  </svg>
);

export const TwitterXIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="3" y="3" width="26" height="26" rx="7" fill="#0F172A" />
    <path
      fill="#FFFFFF"
      d="M18.1 14.3 24 7.5h-1.4l-5.1 5.9-4.1-5.9H8.6l6.2 9-6.2 7.2H10l5.4-6.3 4.3 6.3h4.8l-6.4-9.4Zm-1.9 2.2-.6-.9-5-7.1h2.2l4 5.7.6.9 5.2 7.4h-2.2l-4.2-6Z"
    />
  </svg>
);

export const PhoneBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="3" y="3" width="26" height="26" rx="7" fill="#1565C0" />
    <path
      fill="#FFFFFF"
      d="M21.4 18.8c-.9-.1-1.8-.3-2.6-.6-.4-.1-.9 0-1.2.3l-1.3 1.3a11.3 11.3 0 0 1-5-5l1.3-1.3c.3-.3.4-.8.3-1.2-.3-.8-.5-1.7-.6-2.6-.1-.5-.5-.9-1-.9H8.8c-.6 0-1 .5-1 1 0 7.7 6.3 14 14 14 .5 0 1-.4 1-1v-2.4c0-.5-.4-.9-.9-1Z"
    />
  </svg>
);

export const GmailBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="3" y="6" width="26" height="20" rx="3" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
    <path fill="#4285F4" d="M3 9v15c0 1.1.9 2 2 2h3V14L3 9Z" />
    <path fill="#34A853" d="M29 9v15c0 1.1-.9 2-2 2h-3V14l5-5Z" />
    <path fill="#EA4335" d="m24 14-8 6-8-6V8l8 6 8-6v6Z" />
    <path fill="#C5221F" d="M3 9v.1L8 14V8L5.6 6.2A1.6 1.6 0 0 0 3 7.5V9Z" />
    <path fill="#FBBC04" d="M29 9v.1L24 14V8l2.4-1.8A1.6 1.6 0 0 1 29 7.5V9Z" />
  </svg>
);
