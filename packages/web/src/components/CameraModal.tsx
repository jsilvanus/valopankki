import React, { useRef, useState, useEffect } from 'react';
import { X, Camera, SwitchCamera, AlertCircle } from 'lucide-react';

interface CameraModalProps {
  onCapture: (blob: Blob) => void;
  onClose: () => void;
  onFallbackToNativeInput: () => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({
  onCapture,
  onClose,
  onFallbackToNativeInput,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let currentStream: MediaStream | null = null;

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Kamera-rajapinta ei ole saatavilla tässä selaimessa.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        currentStream = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setError(null);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        setError(msg || 'Kameran käynnistys epäonnistui');
      }
    }

    startCamera();

    return () => {
      if (currentStream) {
        currentStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [facingMode]);

  const handleSnap = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setFlash(true);
    setTimeout(() => setFlash(false), 200);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          onCapture(blob);
        }
      },
      'image/jpeg',
      0.95,
    );
  };

  const toggleCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  return (
    <div className="camera-modal-overlay">
      <div className={`camera-modal-content ${flash ? 'flash' : ''}`}>
        <video ref={videoRef} autoPlay playsInline muted className="camera-video" />

        <div className="camera-top-bar">
          <button type="button" className="camera-icon-btn" onClick={onClose} title="Sulje kamera">
            <X size={24} />
          </button>
          <span className="camera-title">Ota valokuva</span>
          <button
            type="button"
            className="camera-icon-btn"
            onClick={toggleCamera}
            title="Vaihda etu-/takakameraa"
          >
            <SwitchCamera size={22} />
          </button>
        </div>

        {error && (
          <div className="camera-error-banner">
            <AlertCircle size={20} />
            <span>{error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onFallbackToNativeInput}
            >
              Käytä laitteen omaa kameraa
            </button>
          </div>
        )}

        <div className="camera-bottom-bar">
          <button
            type="button"
            className="camera-shutter-trigger"
            onClick={handleSnap}
            title="Laukaise"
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
