import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertBar, BusyOverlay, ErrorBoundary } from './components/Feedback';
import { ParticleField } from './components/ParticleField';
import { HomePage } from './pages/HomePage';
import { CameraPage } from './pages/CameraPage';
import { CustomizePage } from './pages/CustomizePage';
import { PreviewPage } from './pages/PreviewPage';
import { CopyTypePage } from './pages/CopyTypePage';
import { PaymentPage } from './pages/PaymentPage';
import { DeliveryPage } from './pages/DeliveryPage';
import { ContactPage } from './pages/ContactPage';
import { SuccessPage } from './pages/SuccessPage';
import { AdminPage } from './pages/AdminPage';
import { DEFAULT_BORDER_ID, findBorder } from './data/borders';
import { composePhoto, createThumbnail } from './lib/compose';
import { describeError, printPhoto, savePhoto, sendByEmail, sendByWhatsApp } from './lib/api';
import { useBoothConfig } from './hooks/useBoothConfig';
import { useIdleReset } from './hooks/useIdleReset';
import type {BorderDefinition, BusyState, DeliveryChannel, PhotoFilter, PurchaseType, Screen, SuccessDetails} from './types';

const IDLE_SCREENS: Screen[] = ['camera', 'customize', 'preview', 'copyType', 'payment', 'delivery', 'contact'];

export default function App() {
  const { config, serviceOnline, refresh } = useBoothConfig();

  const [screen, setScreen] = useState<Screen>('home');
  const [photo, setPhoto] = useState<string | null>(null);
  const [border, setBorder] = useState<BorderDefinition>(findBorder(DEFAULT_BORDER_ID));
  const [zoom, setZoom] = useState(1);
  const [positionX, setPositionX] = useState(0);
  const [positionY, setPositionY] = useState(0);
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>('normal');
  const [composed, setComposed] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [purchaseType,setPurchaseType]=useState<PurchaseType|null>(null);
  const acknowledged=useRef(false);
  const [channel, setChannel] = useState<Exclude<DeliveryChannel, 'print'> | null>(null);
  const [success, setSuccess] = useState<SuccessDetails | null>(null);
  const [busy, setBusy] = useState<BusyState>({ active: false, label: '' });
  const [error, setError] = useState<string | null>(null);

  const photoIdRef = useRef<string | null>(null);
  photoIdRef.current = photoId;

  const resetSession = useCallback(() => {
    setPhoto(null);
    setComposed(null);
    setPhotoId(null);
    setChannel(null);
    setPurchaseType(null);
    acknowledged.current=false;
    setSuccess(null);
    setError(null);
    setBorder(findBorder(DEFAULT_BORDER_ID));

    setZoom(1);
    setPositionX(0);
    setPositionY(0);
    setPhotoFilter('normal');

    setBusy({ active: false, label: '' });
  }, []);

  const goHome = useCallback(() => {
    resetSession();
    setScreen('home');
    refresh();
  }, [refresh, resetSession]);

  useIdleReset(IDLE_SCREENS.includes(screen) && !busy.active, config.idleResetSeconds, goHome);

  // Warn instead of dying silently if an asset or promise fails somewhere.
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      console.error('[booth] unhandled rejection', event.reason);
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, []);

  const saveToBooth = useCallback(
    async (originalPhoto: string, finalPhoto: string, chosen: BorderDefinition): Promise<string> => {
      if (photoIdRef.current) return photoIdRef.current;
      let thumbnail: string | undefined;
      try {
        thumbnail = await createThumbnail(finalPhoto);
      } catch {
        thumbnail = undefined;
      }
      const id = await savePhoto({
        original: originalPhoto,
        processed: finalPhoto,
        thumbnail,
        borderId: chosen.id,
        borderName: chosen.name
      });
      setPhotoId(id);
      photoIdRef.current = id;
      return id;
    },
    []
  );

  const handleCaptured = useCallback((captured: string) => {
    setPhoto(captured);
    setPhotoId(null);
    photoIdRef.current = null;
    setComposed(null);
    setZoom(1);
    setPositionX(0);
    setPositionY(0);
    setPhotoFilter('normal');
    setScreen('customize');
  }, []);

  const handleFrameConfirmed = useCallback(async () => {
    if (!photo) {
      goHome();
      return;
    }
    setError(null);
    setBusy({ active: true, label: 'Building your photo…' });
    try {
      const finalPhoto = await composePhoto(
        photo,
        border,
        {
          title: config.eventTitle,
          date: config.eventDate,
          footer: config.eventBranding,
        },
        {
          zoom,
          offsetX: positionX,
          offsetY: positionY,
          filter: photoFilter,
        },
      );
      setComposed(finalPhoto);
      setScreen('preview');

      try {
        await saveToBooth(photo, finalPhoto, border);
      } catch (saveError) {
        // The guest can still see and choose delivery; saving is retried later.
        setError(describeError(saveError));
      }
    } catch (composeError) {
      setError(describeError(composeError));
    } finally {
      setBusy({ active: false, label: '' });
    }
  }, [
    border,
    config,
    goHome,
    photo,
    saveToBooth,
    zoom,
    positionX,
    positionY,
    photoFilter
  ]);

  const ensureSaved = useCallback(async (): Promise<string> => {
    if (photoIdRef.current) return photoIdRef.current;
    if (!photo || !composed) throw new Error('The photo is no longer available. Please start again.');
    return saveToBooth(photo, composed, border);
  }, [border, composed, photo, saveToBooth]);

  const handleDeliverySelect = useCallback(
    async (selected: DeliveryChannel) => {
      setError(null);
      if (!acknowledged.current) { setScreen('copyType'); return; }
      if (selected === 'print') {
        setBusy({ active: true, label: 'Sending your photo to the printer…' });
        try {
          const id = await ensureSaved();
          const result = await printPhoto(id);
          setSuccess({
            heading: 'Photo printed',
            message: result.dryRun
              ? 'Dry run is enabled, so nothing was sent to a physical printer.'
              : 'Collect your print from the tray beside the booth.',
            warning: result.dryRun ? 'Set PRINT_DRY_RUN=false for the live event.' : undefined
          });
          setScreen('success');
        } catch (thrown) {
          setError(describeError(thrown));
        } finally {
          setBusy({ active: false, label: '' });
        }
        return;
      }

      setChannel(selected);
      setScreen('contact');
    },
    [ensureSaved]
  );

  const handleCopyTypeSelect=(type:PurchaseType)=>{ acknowledged.current=false;setPurchaseType(type);setScreen('payment'); };
  const handleAcknowledged=useCallback(async()=>{ acknowledged.current=true; if(purchaseType==='hard') await handleDeliverySelect('print'); else setScreen('delivery'); },[purchaseType,handleDeliverySelect]);

  const handleContactSubmit = useCallback(
    async (value: string) => {
      if (!channel) return;
      setError(null);
      setBusy({
        active: true,
        label: channel === 'email' ? 'Sending your photo by email…' : 'Sending your photo on WhatsApp…'
      });

      try {
        const id = await ensureSaved();
        if (channel === 'email') {
          await sendByEmail(id, value);
          setSuccess({ heading: 'Photo sent', message: `Check ${value} — your photo is on its way.` });
        } else {
          const result = await sendByWhatsApp(id, value);
          if (result.delivered) {
            setSuccess({ heading: 'Photo sent', message: 'Your photo is on its way to WhatsApp.' });
          } else {
            setSuccess({
              heading: 'Not delivered',
              message: 'This booth is running WhatsApp in test mode, so no photo was sent.',
              warning: result.note ?? 'Ask the event staff for email or a printed copy.'
            });
          }
        }
        setScreen('success');
      } catch (thrown) {
        setError(describeError(thrown));
      } finally {
        setBusy({ active: false, label: '' });
      }
    },
    [channel, ensureSaved]
  );

  const renderScreen = () => {
    switch (screen) {
      case 'camera':
        return <CameraPage onCancel={goHome} onCaptured={handleCaptured} />;

      case 'customize':
        if (!photo) return fallbackToHome(goHome);
        return (
          <CustomizePage
            photo={photo}
            selected={border}

            zoom={zoom}
            positionX={positionX}
            positionY={positionY}
            filter={photoFilter}

            onSelect={setBorder}
            onZoomChange={setZoom}
            onPositionChange={(x, y) => {
              setPositionX(x);
              setPositionY(y);
            }}
            onFilterChange={setPhotoFilter}

            onConfirm={handleFrameConfirmed}
            onRetake={goHome}
          />
        );

      case 'preview':
        if (!composed) return fallbackToHome(goHome);
        return (
          <PreviewPage
            image={composed}
            photoId={photoId}
            accent={border.accent}
            onChangeFrame={() => setScreen('customize')}
            onContinue={() => setScreen('copyType')}
          />
        );

      case 'copyType':
        if (!composed) return fallbackToHome(goHome);
        return <CopyTypePage onSelect={handleCopyTypeSelect} onBack={()=>setScreen('preview')} />;
      case 'payment':
        if (!composed || !purchaseType) return fallbackToHome(goHome);
        return <PaymentPage purchaseType={purchaseType} image={composed} onConfirm={()=>void handleAcknowledged()} onBack={()=>{acknowledged.current=false;setScreen('copyType');}}/>;
      case 'delivery':
        if (!acknowledged.current || purchaseType!=='soft') return fallbackToHome(goHome);
        return (
          <DeliveryPage
            config={config}
            serviceOnline={serviceOnline}
            onSelect={(selected) => void handleDeliverySelect(selected)}
            onBack={() => {acknowledged.current=false;setScreen('payment');}}
          />
        );

      case 'contact':
        if (!channel) return fallbackToHome(goHome);
        return (
          <ContactPage
            channel={channel}
            onSubmit={(value) => void handleContactSubmit(value)}
            onBack={() => setScreen('delivery')}
          />
        );

      case 'success':
        return (
          <SuccessPage
            details={success ?? { heading: 'All done', message: 'Your photo is ready.' }}
            image={composed}
            autoResetSeconds={config.autoResetSeconds}
            onNext={goHome}
          />
        );

      case 'admin':
        return <AdminPage eventTitle={config.eventTitle} onExit={goHome} />;

      case 'home':
      default:
        return (
          <HomePage
            config={config}
            serviceOnline={serviceOnline}
            onStart={() => {
              resetSession();
              setScreen('camera');
            }}
            onAdmin={() => setScreen('admin')}
          />
        );
    }
  };

  return (
    <ErrorBoundary onReset={goHome}>
      <div className="booth" data-screen={screen}>
        <ParticleField />
        <div className="booth__content">
          {screen !== 'home' && (
            <AlertBar message={error} onDismiss={() => setError(null)} />
          )}
          {renderScreen()}
        </div>
        <BusyOverlay active={busy.active} label={busy.label} />
      </div>
    </ErrorBoundary>
  );
}

/** Keeps the booth usable if a screen is reached without its data. */
function fallbackToHome(goHome: () => void) {
  return (
    <section className="screen">
      <div className="screen__body">
        <p className="screen__subheading">That session has ended.</p>
        <button type="button" className="booth-button booth-button--primary booth-button--lg" onClick={goHome}>
          <span className="booth-button__label">Start again</span>
        </button>
      </div>
    </section>
  );
}
