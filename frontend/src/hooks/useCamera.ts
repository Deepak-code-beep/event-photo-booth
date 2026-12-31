import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

export type CameraStatus = 'idle' | 'starting' | 'ready' | 'error';

export interface CameraError {
  code: string;
  message: string;
  hint: string;
}

interface UseCameraResult {
  videoRef: RefObject<HTMLVideoElement>;
  status: CameraStatus;
  error: CameraError | null;
  retry: () => void;
  capture: () => string;
  deviceLabel: string;
}

const IDEAL_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: 'user',
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30 }
  }
};

const FALLBACK_CONSTRAINTS: MediaStreamConstraints = { audio: false, video: true };

function describeCameraError(error: unknown): CameraError {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return {
        code: 'permission_denied',
        message: 'The booth cannot use the camera.',
        hint: 'Camera access was blocked. Ask the event staff to allow the camera for this booth.'
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        code: 'camera_missing',
        message: 'No camera was found.',
        hint: 'Check that the webcam cable is plugged in, then tap Try again.'
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        code: 'camera_busy',
        message: 'The camera is already in use.',
        hint: 'Close any other app using the webcam, then tap Try again.'
      };
    case 'OverconstrainedError':
      return {
        code: 'camera_unsupported',
        message: 'The camera does not support the booth settings.',
        hint: 'The booth will retry with basic settings. Tap Try again.'
      };
    default:
      return {
        code: 'camera_failed',
        message: 'The camera could not be started.',
        hint: 'Tap Try again. If it keeps failing, ask the event staff.'
      };
  }
}

export function useCamera(active: boolean): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<CameraError | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [attempt, setAttempt] = useState(0);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    if (!active) {
      stopStream();
      setStatus('idle');
      setError(null);
      return;
    }

    let cancelled = false;
    setStatus('starting');
    setError(null);

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError({
          code: 'unsupported_browser',
          message: 'This browser cannot open a camera.',
          hint: 'Run the booth in Chrome, Edge or the Electron kiosk build.'
        });
        setStatus('error');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(IDEAL_CONSTRAINTS);
      } catch (firstError) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(FALLBACK_CONSTRAINTS);
        } catch (secondError) {
          if (cancelled) return;
          setError(describeCameraError(secondError instanceof Error ? secondError : firstError));
          setStatus('error');
          return;
        }
      }

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      setDeviceLabel(stream.getVideoTracks()[0]?.label ?? '');

      // The camera can be unplugged mid-event; surface that instead of freezing.
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (cancelled) return;
          setError({
            code: 'camera_disconnected',
            message: 'The camera was disconnected.',
            hint: 'Plug the webcam back in and tap Try again.'
          });
          setStatus('error');
        });
      });

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        /* autoplay of a muted local stream rarely fails; the ready state below still applies */
      }
      if (!cancelled) setStatus('ready');
    };

    void start();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [active, attempt, stopStream]);

  // Auto-recover when a webcam is plugged back in.
  useEffect(() => {
    if (!active || !navigator.mediaDevices?.addEventListener) return;
    const onDeviceChange = () => {
      if (streamRef.current === null) setAttempt((value) => value + 1);
    };
    navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    return () => navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
  }, [active]);

  const retry = useCallback(() => {
    stopStream();
    setAttempt((value) => value + 1);
  }, [stopStream]);

  const capture = useCallback((): string => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      throw new Error('The camera image was not ready. Please try again.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This machine could not capture the photo.');

    // The live preview is mirrored, so mirror the capture to match what the
    // guest saw while posing.
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/jpeg', 0.95);
  }, []);

  return { videoRef, status, error, retry, capture, deviceLabel };
}
