import { useEffect, useState } from 'react';
import { BoothButton } from '../components/BoothButton';
import { ScreenShell } from '../components/ScreenShell';
import { PRICING, formatPrice } from '../data/pricing';
import { resolveAssetUrl } from '../lib/compose';
import type { PurchaseType } from '../types';

interface PaymentPageProps {
  purchaseType: PurchaseType;
  image: string;
  onConfirm: () => void;
  onBack: () => void;
}

/** Fixed location for the event's static UPI QR. Never generated or altered here. */
const QR_SRC = 'payment/upi-qr.png';
const CONFIRM_TRANSITION_MS = 1400;

export function PaymentPage({ purchaseType, image, onConfirm, onBack }: PaymentPageProps) {
  const option = PRICING[purchaseType];
  const [confirming, setConfirming] = useState(false);
  const [qrMissing, setQrMissing] = useState(false);

  // Guard against a stale timer firing onConfirm if the guest backs out to
  // change copy type and comes back before the transition finished.
  useEffect(() => {
    setConfirming(false);
  }, [purchaseType]);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(onConfirm, CONFIRM_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [confirming, onConfirm]);

  if (confirming) {
    return (
      <ScreenShell eyebrow="Step 5 of 6" heading="Acknowledged">
        <div className="payment-confirmed">
          <div className="success__mark" aria-hidden="true">
            ✓
          </div>
          <p className="payment-confirmed__text">Thank you! Preparing your photo…</p>
        </div>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell eyebrow="Step 5 of 6" heading="Payment required" wide>
      <div className="payment">
        <figure className="payment__photo">
          <img src={image} alt="Your final photo" />
        </figure>

        <div className="payment__panel">
          <p className="payment__type">{option.label}</p>
          <p className="payment__amount">{formatPrice(option)}</p>

          <p className="payment__instruction">Scan to pay</p>

          {qrMissing ? (
            <div className="payment__qr payment__qr--missing" role="img" aria-label="Payment QR code missing">
              <p className="payment__qr-missing-title">Demo mode (no payment QR)</p>
              <p className="payment__qr-missing-hint">
                No payment is required in this demo. For a real event, add your authorized QR locally.
              </p>
            </div>
          ) : (
            <img
              className="payment__qr"
              src={resolveAssetUrl(QR_SRC)}
              alt="UPI payment QR code"
              onError={() => setQrMissing(true)}
            />
          )}

          <p className="payment__hint">For a paid event, staff must independently verify payment.</p>

          <p className="payment__amount-label">
            Amount to pay: <strong>{formatPrice(option)}</strong>
          </p>

          <div className="payment__actions">
            <BoothButton size="xl" onClick={() => setConfirming(true)}>
              ✓ {qrMissing ? 'Continue demo' : 'I have paid'}
            </BoothButton>
            <BoothButton variant="ghost" onClick={onBack}>
              ← Back
            </BoothButton>
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
