import React, { useRef, useState, useEffect } from 'react';
import { X, Camera, SwitchCamera, AlertCircle } from 'lucide-react';

interface CameraModalProps {
  onCapture: (blob: Blob) => void;
  onClose: () => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({ onCapture, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fallbackInputRef = useRef<HTMLInputElement>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);

  // Live preview. The stream is stopped when the view closes, when the camera is switched, and
  // when the component unmounts, including when the stream arrives after that.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Kamera-rajapinta ei ole saatavilla tässä selaimessa.');
        }
        const acquired = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          acquired.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = acquired;
        if (videoRef.current) {
          videoRef.current.srcObject = acquired;
        }
        setError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        const denied = err instanceof DOMException && err.name === 'NotAllowedError';
        const msg = denied
          ? 'Kameran käyttö on estetty. Salli kamera selaimen asetuksista tai käytä laitteen omaa kameraa.'
          : err instanceof Error && err.message
            ? err.message
            : 'Kameran käynnistys epäonnistui';
        setError(msg);
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [facingMode]);

  // Escape closes the view, as on a desktop dialog.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(false), 200);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const handleSnap = () => {
    const video = videoRef.current;
    // Nothing to take until the first frame has arrived.
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setFlash(true);

    canvas.toBlob(
      (blob) => {
        if (blob) onCapture(blob);
      },
      'image/jpeg',
      0.95,
    );
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onCapture(file);
  };

  const toggleCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  return (
    <div className="camera-modal-overlay" role="dialog" aria-modal="true" aria-label="Ota valokuva">
      <div className={`camera-modal-content ${flash ? 'flash' : ''}`}>
        <video ref={videoRef} autoPlay playsInline muted className="camera-video" />

        <div className="camera-top-bar">
          <button
            type="button"
            className="camera-icon-btn"
            onClick={onClose}
            aria-label="Sulje kamera"
          >
            <X size={24} />
          </button>
          <span className="camera-title">Ota valokuva</span>
          <button
            type="button"
            className="camera-icon-btn"
            onClick={toggleCamera}
            aria-label="Vaihda etu-/takakameraa"
            disabled={!!error}
          >
            <SwitchCamera size={22} />
          </button>
        </div>

        {error && (
          <div className="camera-error-banner" role="alert">
            <AlertCircle size={20} />
            <span>{error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fallbackInputRef.current?.click()}
            >
              Käytä laitteen omaa kameraa
            </button>
            <input
              ref={fallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFallbackFile}
              style={{ display: 'none' }}
            />
          </div>
        )}

        <div className="camera-bottom-bar">
          <button
            type="button"
            className="camera-shutter-trigger"
            onClick={handleSnap}
            aria-label="Laukaise"
            disabled={!!error}
          >
            <div className="camera-shutter-inner">
              <Camera size={28} />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
