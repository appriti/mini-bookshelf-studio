import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Camera, ImageUp, Loader2, X } from 'lucide-react';

interface IsbnBarcodeScannerProps {
  onDetected: (isbn: string) => void;
  onClose: () => void;
}

export const IsbnBarcodeScanner: React.FC<IsbnBarcodeScannerProps> = ({
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [liveStatus, setLiveStatus] = useState<'starting' | 'scanning' | 'unavailable'>('starting');
  const [statusMessage, setStatusMessage] = useState('Starting camera viewfinder...');
  const [decodingPhoto, setDecodingPhoto] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let controls: IScannerControls | undefined;

    const startLiveScanner = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setLiveStatus('unavailable');
        setStatusMessage(
          'Live camera streaming requires HTTPS — tap "Snap Photo of Barcode" below to scan straight from your phone camera.'
        );
        return;
      }

      try {
        const reader = new BrowserMultiFormatReader();
        if (!videoRef.current || cancelled) return;

        controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
            },
          },
          videoRef.current,
          (result) => {
            if (result && !cancelled) {
              const raw = result.getText().replace(/[^0-9Xx]/g, '');
              if (raw.length >= 10) {
                cancelled = true;
                controls?.stop();
                onDetected(raw);
              }
            }
          }
        );
        if (!cancelled) {
          setLiveStatus('scanning');
          setStatusMessage('Point at the ISBN barcode on the back cover.');
        }
      } catch {
        if (!cancelled) {
          setLiveStatus('unavailable');
          setStatusMessage(
            'Camera permission declined or unavailable — tap "Snap Photo of Barcode" below to scan a picture.'
          );
        }
      }
    };

    startLiveScanner();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, [onDetected]);

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingPhoto(true);
    setStatusMessage('Reading ISBN barcode from photo...');
    const url = URL.createObjectURL(file);
    try {
      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromImageUrl(url);
      const raw = result.getText().replace(/[^0-9Xx]/g, '');
      if (raw.length >= 10) {
        onDetected(raw);
        return;
      }
      setStatusMessage('Could not read a valid 10/13-digit ISBN — try a closer, well-lit shot.');
    } catch {
      setStatusMessage('No barcode detected in that photo — try framing the barcode tightly and well-lit.');
    } finally {
      URL.revokeObjectURL(url);
      setDecodingPhoto(false);
    }
  };

  return (
    <div
      className="rounded-2xl border p-3.5 space-y-3"
      style={{
        backgroundColor: '#241F1C',
        color: '#FFFDF9',
        borderColor: 'var(--accent-primary)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-stamp inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#E5DCCB]">
          <Camera className="h-3.5 w-3.5 text-[#E0875E]" />
          <span>ISBN Barcode Scanner</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close barcode scanner"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[#F2E2DA] hover:bg-white/20"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {liveStatus !== 'unavailable' && (
        <div className="relative overflow-hidden rounded-xl bg-black/50 aspect-[16/9]">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-x-8 top-1/2 h-12 -translate-y-1/2 rounded-lg border-2 border-dashed"
            style={{ borderColor: 'rgba(224, 135, 94, 0.8)' }}
          />
        </div>
      )}

      <p className="text-[11px] leading-snug text-[#F2E2DA]">{statusMessage}</p>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoCapture}
        className="sr-only"
      />

      <button
        type="button"
        disabled={decodingPhoto}
        onClick={() => photoInputRef.current?.click()}
        className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60"
        style={{ backgroundColor: 'var(--accent-primary)' }}
      >
        {decodingPhoto ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Scanning Photo...</span>
          </>
        ) : (
          <>
            <ImageUp className="h-4 w-4" />
            <span>Snap Photo of Barcode</span>
          </>
        )}
      </button>
    </div>
  );
};
