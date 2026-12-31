import { useCallback, useState } from 'react';
import { BoothButton } from '../components/BoothButton';
import { AlertBar } from '../components/Feedback';
import { ScreenShell } from '../components/ScreenShell';
import { useCamera } from '../hooks/useCamera';
import { useCountdown } from '../hooks/useCountdown';

interface CameraPageProps {
  onCancel: () => void;
  onCaptured: (photoDataUrl: string) => void;
}

type Phase = 'live' | 'counting' | 'flash';

const COUNTDOWN_FROM = 3;

export function CameraPage({ onCancel, onCaptured }: CameraPageProps) {
  const { videoRef, status, error, retry, capture } = useCamera(true);
  const [phase, setPhase] = useState<Phase>('live');
  const [captureError, setCaptureError] = useState<string | null>(null);

  const finishCapture = useCallback(() => {
    try {
      const photo = capture();
      setPhase('flash');
      window.setTimeout(() => onCaptured(photo), 650);
    } catch (thrown) {
      setPhase('live');
      setCaptureError(thrown instanceof Error ? thrown.message : 'The photo could not be taken.');
    }
  }, [capture, onCaptured]);

  const count = useCountdown(COUNTDOWN_FROM, phase === 'counting', finishCapture);

  const ready = status === 'ready';

  return (
    <ScreenShell
      eyebrow="Step 1 of 6"
      heading="Get into position"
      subheading={ready ? 'Tap capture when your team is ready.' : undefined}
      wide
    >
      <AlertBar message={captureError} onDismiss={() => setCaptureError(null)} />

      <div className={`stage ${phase === 'flash' ? 'stage--flash' : ''}`.trim()}>
        <video
          ref={videoRef}
          className="stage__video"
          playsInline
          muted
          autoPlay
          aria-label="Live camera preview"
        />

        {status === 'starting' && (
          <div className="stage__overlay">
            <span className="overlay__spinner" aria-hidden="true" />
            <p className="stage__overlay-text">Waking up the camera…</p>
          </div>
        )}

        {status === 'error' && error && (
          <div className="stage__overlay stage__overlay--error">
            <p className="stage__overlay-title">{error.message}</p>
            <p className="stage__overlay-text">{error.hint}</p>
            <BoothButton onClick={retry}>Try again</BoothButton>
          </div>
        )}

        {phase === 'counting' && count > 0 && (
          <div className="countdown" aria-live="assertive">
            <span key={count} className="countdown__value">
              {count}
            </span>
          </div>
        )}

        {phase === 'flash' && <p className="countdown countdown--captured">Captured</p>}

        <div className="stage__frameline" aria-hidden="true" />
      </div>

      <div className="button-row">
        <BoothButton variant="ghost" onClick={onCancel} disabled={phase !== 'live'}>
          Cancel
        </BoothButton>
        <BoothButton
          size="xl"
          onClick={() => setPhase('counting')}
          disabled={!ready || phase !== 'live'}
        >
          {phase === 'live' ? 'Capture' : 'Hold still…'}
        </BoothButton>
      </div>
    </ScreenShell>
  );
}
