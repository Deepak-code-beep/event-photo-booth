import { BoothButton } from '../components/BoothButton';
import { ScreenShell } from '../components/ScreenShell';
import { PRICING, formatPrice } from '../data/pricing';
import type { PurchaseType } from '../types';

interface CopyTypePageProps {
  onSelect: (type: PurchaseType) => void;
  onBack: () => void;
}

const ORDER: PurchaseType[] = ['soft', 'hard'];

export function CopyTypePage({ onSelect, onBack }: CopyTypePageProps) {
  return (
    <ScreenShell eyebrow="Step 4 of 6" heading="How would you like your photo?" wide>
      <div className="copy-type">
        {ORDER.map((type) => {
          const option = PRICING[type];
          return (
            <button
              key={type}
              type="button"
              className="copy-type-card"
              onClick={() => onSelect(type)}
            >
              <span className="copy-type-card__glyph" aria-hidden="true">
                {option.glyph}
              </span>
              <span className="copy-type-card__title">{option.label}</span>
              <span className="copy-type-card__price">{formatPrice(option)}</span>
              <span className="copy-type-card__detail">{option.description}</span>
            </button>
          );
        })}
      </div>

      <div className="button-row">
        <BoothButton variant="ghost" onClick={onBack}>
          Back to photo
        </BoothButton>
      </div>
    </ScreenShell>
  );
}
