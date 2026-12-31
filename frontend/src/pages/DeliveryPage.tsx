import { BoothButton } from '../components/BoothButton';
import { ScreenShell } from '../components/ScreenShell';
import type { BoothConfig, DeliveryChannel } from '../types';

interface DeliveryPageProps {
  config: BoothConfig;
  serviceOnline: boolean;
  onSelect: (channel: DeliveryChannel) => void;
  onBack: () => void;
}

export function DeliveryPage({
  config,
  serviceOnline,
  onSelect,
  onBack
}: DeliveryPageProps) {
  const emailAvailable = serviceOnline && config.channels.email;

  return (
    <ScreenShell
      eyebrow="Step 4 of 4"
      heading="How would you like to receive your photo?"
      wide
    >
      <div className="delivery">
        <button
          type="button"
          className={`delivery-card ${emailAvailable ? '' : 'delivery-card--disabled'}`.trim()}
          onClick={() => emailAvailable && onSelect('email')}
          disabled={!emailAvailable}
        >
          <span className="delivery-card__glyph" aria-hidden="true">
            ✉
          </span>

          <span className="delivery-card__title">
            Email
          </span>

          <span className="delivery-card__detail">
            {emailAvailable
              ? 'Send a digital copy'
              : 'Email delivery is not configured on this booth.'}
          </span>
        </button>
      </div>

      <div className="button-row">
        <BoothButton variant="ghost" onClick={onBack}>
          Back to photo
        </BoothButton>
      </div>
    </ScreenShell>
  );
}