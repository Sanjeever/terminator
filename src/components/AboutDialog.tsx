import { useRef } from 'react';
import { X } from 'lucide-react';
import type { Dictionary } from '../i18n';

interface AboutDialogProps {
  t: Dictionary;
}

export function AboutDialog({ t }: AboutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  return (
    <>
      <button
        type="button"
        className="iconbtn"
        aria-label={t.aboutAria}
        title={t.aboutAria}
        onClick={() => dialogRef.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="11" x2="12" y2="16.5" />
          <circle cx="12" cy="7.8" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      </button>
      <dialog
        ref={dialogRef}
        id="about-dialog"
        className="about"
        aria-labelledby="about-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <form method="dialog" className="about__closeform">
          <button type="button" className="iconbtn about__close" aria-label={t.close} autoFocus onClick={() => dialogRef.current?.close()}>
            <X size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </form>
        <h1 className="about__title" id="about-title">
          {t.aboutTitle}
        </h1>
        <p className="about__lead">{t.aboutLead}</p>
        <p>{t.aboutTilt}</p>
        <p>{t.aboutUse}</p>
        <p>{t.aboutMath}</p>
        <p>{t.aboutPrivacy}</p>
        <p className="about__credits">
          {t.aboutCredits}{' '}
          <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
            naturalearthdata.com
          </a>
          {' / '}
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
            geonames.org
          </a>
        </p>
        <form method="dialog" className="about__foot">
          <button type="submit" className="about__done">
            {t.close}
          </button>
        </form>
      </dialog>
    </>
  );
}
