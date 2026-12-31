import { useRef } from 'react';
import { BoothButton } from '../components/BoothButton';
import type { BoothConfig } from '../types';

interface HomePageProps {
  config: BoothConfig;
  serviceOnline: boolean;
  onStart: () => void;
  onAdmin: () => void;
}

const ADMIN_TAPS = 5;
const ADMIN_WINDOW_MS = 3000;

export function HomePage({ config, serviceOnline, onStart, onAdmin }: HomePageProps) {
  const taps = useRef<number[]>([]);

  const handleHotspot = () => {
    const now = Date.now();
    taps.current = [...taps.current, now].filter((time) => now - time < ADMIN_WINDOW_MS);
    if (taps.current.length >= ADMIN_TAPS) {
      taps.current = [];
      onAdmin();
    }
  };

  return (
    <section className="home">
      <button
        type="button"
        className="home__hotspot"
        onClick={handleHotspot}
        aria-label="Event staff access"
        tabIndex={-1}
      />

      <div className="home__inner">
        <p className="home__eyebrow">{config.eventTitle}</p>
        <p className="home__tagline">Your moment awaits</p>

        <h1 className="home__title">
          <span className="home__title-line">Capture</span>
          <span className="home__title-line home__title-line--offset">the moment.</span>
        </h1>

        <p className="home__copy">
          Capture the moment. Choose your frame. Take home the memory.
        </p>

        <BoothButton size="xl" onClick={onStart} className="home__cta">
          Tap to start
        </BoothButton>

        {!serviceOnline && (
          <p className="home__status home__status--warning">
            The booth service is offline, so photos cannot be saved, printed or sent yet. Ask the
            event staff to start it.
          </p>
        )}
        {serviceOnline && config.eventDate && <p className="home__status">{config.eventDate}</p>}
      </div>

      <div className="home__glow" aria-hidden="true" />
    </section>
  );
}
