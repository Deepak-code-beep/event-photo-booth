import { useState } from 'react';
import { BoothButton } from '../components/BoothButton';
import { AlertBar } from '../components/Feedback';
import { NumericKeypad, TextKeyboard } from '../components/OnScreenInput';
import { ScreenShell } from '../components/ScreenShell';
import type { DeliveryChannel } from '../types';

interface ContactPageProps {
  channel: Exclude<DeliveryChannel, 'print'>;
  onSubmit: (value: string) => void;
  onBack: () => void;
}

const MAX_PHONE = 18;
const MAX_EMAIL = 120;

function looksLikeEmail(value: string): boolean {
  return /^[^\s@,;]+@[^\s@.,;]+(\.[^\s@.,;]+)+$/.test(value);
}

function looksLikePhone(value: string): boolean {
  return value.replace(/\D/g, '').length >= 8;
}

export function ContactPage({ channel, onSubmit, onBack }: ContactPageProps) {
  const [value, setValue] = useState(channel === 'whatsapp' ? '+' : '');
  const [error, setError] = useState<string | null>(null);

  const isPhone = channel === 'whatsapp';
  const maxLength = isPhone ? MAX_PHONE : MAX_EMAIL;

  const append = (character: string) => {
    setError(null);
    setValue((current) => (current + character).slice(0, maxLength));
  };

  const backspace = () => {
    setError(null);
    setValue((current) => current.slice(0, -1));
  };

  const clear = () => {
    setError(null);
    setValue(isPhone ? '+' : '');
  };

  const submit = () => {
    const trimmed = value.trim();
    if (isPhone && !looksLikePhone(trimmed)) {
      setError('Enter your full mobile number, including the country code.');
      return;
    }
    if (!isPhone && !looksLikeEmail(trimmed)) {
      setError('Enter a full email address, for example name@example.com.');
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <ScreenShell
      eyebrow={isPhone ? 'WhatsApp delivery' : 'Email delivery'}
      heading={isPhone ? 'Enter your phone number' : 'Enter your email address'}
      subheading={
        isPhone
          ? 'Include your country code so the photo reaches the right phone.'
          : 'We only use this address to send your photo.'
      }
      wide
    >
      <AlertBar message={error} onDismiss={() => setError(null)} />

      <div className="contact">
        <div className="contact__field" aria-live="polite">
          <input
            className="contact__input"
            value={value}
            inputMode={isPhone ? 'tel' : 'email'}
            autoComplete="off"
            spellCheck={false}
            maxLength={maxLength}
            onChange={(event) => {
              setError(null);
              setValue(event.target.value.slice(0, maxLength));
            }}
            aria-label={isPhone ? 'Phone number' : 'Email address'}
          />
          <span className="contact__caret" aria-hidden="true" />
        </div>

        {isPhone ? (
          <NumericKeypad onKey={append} onBackspace={backspace} onClear={clear} extraKeys={['+']} />
        ) : (
          <TextKeyboard onKey={append} onBackspace={backspace} onClear={clear} />
        )}
      </div>

      <div className="button-row">
        <BoothButton variant="ghost" onClick={onBack}>
          Back
        </BoothButton>
        <BoothButton size="xl" onClick={submit}>
          Send photo
        </BoothButton>
      </div>
    </ScreenShell>
  );
}
