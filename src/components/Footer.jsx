const FOOTER_CONTACT = {
  name: 'Abhinav Sai Bitavaram',
  email: 'bitavaram2006@gmail.com',
  phone: '+91 96406 59007',
};

export default function Footer({ compact = false }) {
  return (
    <footer className="relative z-10 w-full border-t border-white/40 bg-black/90 backdrop-blur-md">
      <div className="mx-auto max-w-5xl px-gutter-md py-2.5 sm:px-gutter-lg sm:py-3">
        {!compact && (
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-3 text-center text-[11px] tracking-wide sm:text-xs">
            <span className="inline-flex min-h-[40px] items-center justify-center gap-2 text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.4)]">
              <span className="text-on-surface-variant">[ NAME ] ::</span>
              <span>{FOOTER_CONTACT.name}</span>
            </span>
            <a
              href={`mailto:${FOOTER_CONTACT.email}`}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.4)] transition duration-200 hover:text-white hover:drop-shadow-[0_0_10px_rgba(255,255,255,0.9)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
            >
              <span className="text-on-surface-variant">[ EMAIL ] ::</span>
              <span>{FOOTER_CONTACT.email}</span>
            </a>
            <a
              href={`tel:${FOOTER_CONTACT.phone.replaceAll(' ', '')}`}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.4)] transition duration-200 hover:text-white hover:drop-shadow-[0_0_10px_rgba(255,255,255,0.9)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
            >
              <span className="text-on-surface-variant">[ PHONE ] ::</span>
              <span>{FOOTER_CONTACT.phone}</span>
            </a>
          </div>
        )}
        <p className="mt-1 text-center text-[10px] tracking-wide text-on-surface-variant">
          Built by Abhinav B © 2026
        </p>
      </div>
    </footer>
  );
}
