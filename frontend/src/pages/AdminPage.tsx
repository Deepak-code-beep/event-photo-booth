import { useCallback, useEffect, useState } from 'react';
import { BoothButton } from '../components/BoothButton';
import { AlertBar } from '../components/Feedback';
import { NumericKeypad } from '../components/OnScreenInput';
import { ScreenShell } from '../components/ScreenShell';
import {
  adminClearQueue,
  adminLogin,
  adminRestart,
  adminStatus,
  adminTestEmail,
  adminTestPrinter,
  adminTestWhatsApp,
  describeError
} from '../lib/api';
import type { AdminStatus } from '../lib/api';
import { createPrinterTestImage } from '../lib/compose';

interface AdminPageProps {
  eventTitle: string;
  onExit: () => void;
}

type Busy = null | string;

export function AdminPage({ eventTitle, onExit }: AdminPageProps) {
  const [token, setToken] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [contact, setContact] = useState('');
  const [cameraTest, setCameraTest] = useState<string | null>(null);

  const refresh = useCallback(
    async (activeToken: string) => {
      try {
        setStatus(await adminStatus(activeToken));
      } catch (thrown) {
        setError(describeError(thrown));
      }
    },
    []
  );

  useEffect(() => {
    if (!token) return;
    void refresh(token);
    const timer = window.setInterval(() => void refresh(token), 15000);
    return () => window.clearInterval(timer);
  }, [token, refresh]);

  const login = async () => {
    setError(null);
    setBusy('Checking PIN…');
    try {
      setToken(await adminLogin(pin));
      setPin('');
    } catch (thrown) {
      setError(describeError(thrown));
      setPin('');
    } finally {
      setBusy(null);
    }
  };

  const run = async (label: string, action: () => Promise<{ message?: string }>) => {
    setError(null);
    setMessage(null);
    setBusy(label);
    try {
      const result = await action();
      setMessage(result.message ?? `${label} finished.`);
      if (token) void refresh(token);
    } catch (thrown) {
      setError(describeError(thrown));
    } finally {
      setBusy(null);
    }
  };

  const testCamera = async () => {
    setError(null);
    setMessage(null);
    setBusy('Opening camera…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings();
      setCameraTest(
        `${track.label || 'Camera'} — ${settings.width ?? '?'}x${settings.height ?? '?'} @ ${
          Math.round(Number(settings.frameRate ?? 0)) || '?'
        }fps`
      );
      setMessage('Camera opened successfully.');
      stream.getTracks().forEach((item) => item.stop());
    } catch (thrown) {
      setCameraTest(null);
      setError(thrown instanceof Error ? `Camera test failed: ${thrown.message}` : 'Camera test failed.');
    } finally {
      setBusy(null);
    }
  };

  if (!token) {
    return (
      <ScreenShell eyebrow="Event staff" heading="Enter the admin PIN">
        <AlertBar message={error} onDismiss={() => setError(null)} />
        <div className="contact">
          <div className="contact__field">
            <span className="contact__input contact__input--pin">{'•'.repeat(pin.length)}</span>
          </div>
          <NumericKeypad
            onKey={(character) => setPin((current) => (current + character).slice(0, 12))}
            onBackspace={() => setPin((current) => current.slice(0, -1))}
            onClear={() => setPin('')}
          />
        </div>
        <div className="button-row">
          <BoothButton variant="ghost" onClick={onExit}>
            Back to booth
          </BoothButton>
          <BoothButton onClick={() => void login()} disabled={pin.length === 0 || busy !== null}>
            {busy ?? 'Unlock'}
          </BoothButton>
        </div>
      </ScreenShell>
    );
  }

  const stats = status?.stats;

  return (
    <ScreenShell eyebrow={eventTitle} heading="Booth control" wide>
      <AlertBar message={error} onDismiss={() => setError(null)} />
      <AlertBar message={message} tone="warning" onDismiss={() => setMessage(null)} />

      <div className="admin">
        <div className="admin__stats">
          <Stat label="Photos taken" value={stats?.photosTaken} />
          <Stat label="Soft copies" value={stats?.softCopies} />
          <Stat label="Hard copies" value={stats?.hardCopies} />
          <Stat label="WhatsApp sent" value={stats?.whatsappDeliveries} />
          <Stat label="Emails sent" value={stats?.emailDeliveries} />
          <Stat label="Prints OK" value={stats?.successfulPrints} />
          <Stat label="Prints failed" value={stats?.failedPrints} tone={stats?.failedPrints ? 'bad' : undefined} />
          <Stat
            label="Sends failed"
            value={stats?.failedDeliveries}
            tone={stats?.failedDeliveries ? 'bad' : undefined}
          />
        </div>

        <div className="admin__panel">
          <h2 className="admin__subtitle">Hardware and services</h2>
          <dl className="admin__list">
            <div>
              <dt>Printer</dt>
              <dd>
                {status?.channels.print.configuredPrinter ?? '—'}
                {status?.channels.print.dryRun ? ' (dry run)' : ''}
              </dd>
            </div>
            <div>
              <dt>Printers found</dt>
              <dd>
                {status?.channels.print.printers.length
                  ? status.channels.print.printers
                      .map((printer) => `${printer.name}${printer.offline ? ' (offline)' : ''}`)
                      .join(', ')
                  : 'none detected'}
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                {status?.channels.email.configured
                  ? `configured (${status.channels.email.provider})`
                  : 'not configured'}
              </dd>
            </div>
            <div>
              <dt>WhatsApp</dt>
              <dd>{status?.channels.whatsapp.mode ?? '—'}</dd>
            </div>
            <div>
              <dt>Camera</dt>
              <dd>{cameraTest ?? 'not tested yet'}</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>{status?.system.photosDir ?? '—'}</dd>
            </div>
            <div>
              <dt>Service uptime</dt>
              <dd>{status ? `${Math.round(status.system.uptimeSeconds / 60)} min` : '—'}</dd>
            </div>
          </dl>

          <label className="admin__field">
            <span>Test destination (email address or phone number)</span>
            <input
              className="admin__input"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="staff@example.com or +919876543210"
              spellCheck={false}
            />
          </label>

          <div className="admin__actions">
            <BoothButton variant="secondary" onClick={() => void testCamera()} disabled={busy !== null}>
              Test camera
            </BoothButton>
            <BoothButton
              variant="secondary"
              disabled={busy !== null}
              onClick={() =>
                void run('Test printer', () => adminTestPrinter(token, createPrinterTestImage(eventTitle)))
              }
            >
              Test printer
            </BoothButton>
            <BoothButton
              variant="secondary"
              disabled={busy !== null || contact.trim() === ''}
              onClick={() => void run('Test email', () => adminTestEmail(token, contact.trim()))}
            >
              Test email
            </BoothButton>
            <BoothButton
              variant="secondary"
              disabled={busy !== null}
              onClick={() => void run('Test WhatsApp', () => adminTestWhatsApp(token, contact.trim() || undefined))}
            >
              Test WhatsApp
            </BoothButton>
            <BoothButton
              variant="secondary"
              disabled={busy !== null}
              onClick={() => void run('Clear queue', () => adminClearQueue(token))}
            >
              Clear queue
            </BoothButton>
            <BoothButton variant="secondary" disabled={busy !== null} onClick={() => void refresh(token)}>
              Refresh status
            </BoothButton>
            <BoothButton
              variant="danger"
              disabled={busy !== null}
              onClick={() => void run('Restart booth', () => adminRestart(token))}
            >
              Restart booth
            </BoothButton>
          </div>

          {busy && <p className="admin__busy">{busy}</p>}
        </div>
      </div>

      <div className="button-row">
        <BoothButton variant="ghost" onClick={onExit}>
          Back to booth
        </BoothButton>
      </div>
    </ScreenShell>
  );
}

interface StatProps {
  label: string;
  value: number | undefined;
  tone?: 'bad';
}

function Stat({ label, value, tone }: StatProps) {
  return (
    <div className={`stat ${tone === 'bad' ? 'stat--bad' : ''}`.trim()}>
      <span className="stat__value">{value ?? '—'}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}
