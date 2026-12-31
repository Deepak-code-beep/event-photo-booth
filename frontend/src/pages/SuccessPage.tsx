import { useEffect, useState } from 'react';
import { BoothButton } from '../components/BoothButton';
import { ScreenShell } from '../components/ScreenShell';
import type { SuccessDetails } from '../types';

interface SuccessPageProps {
  details: SuccessDetails;
  image: string | null;
  autoResetSeconds: number;
  onNext: () => void;
}

export function SuccessPage({ details, image, autoResetSeconds, onNext }: SuccessPageProps) {
  const [remaining, setRemaining] = useState(Math.max(0, Math.round(autoResetSeconds)));

  useEffect(() => {
    if (autoResetSeconds <= 0) return;
    let left = Math.round(autoResetSeconds);
    const timer = window.setInterval(() => {
      left -= 1;
      setRemaining(left);
      if (left <= 0) {
        window.clearInterval(timer);
        onNext();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoResetSeconds, onNext]);

  return (
    <ScreenShell eyebrow="All done" heading={details.heading} subheading={details.message}>
      <div className="success">
        <div className="success__mark" aria-hidden="true">
          ✓
        </div>
        {image && <img className="success__thumb" src={image} alt="Your photo" />}
        {details.warning && <p className="success__warning">{details.warning}</p>}
      </div>

      <div className="button-row">
        <BoothButton size="xl" onClick={onNext}>
          Next person
        </BoothButton>
      </div>

      {autoResetSeconds > 0 && (
        <p className="success__timer">
          Returning to the welcome screen in {Math.max(0, remaining)}s
        </p>
      )}
    </ScreenShell>
  );
}
