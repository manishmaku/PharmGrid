import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useTransform } from 'motion/react';
import { QrCode, Camera, CameraOff, X } from 'lucide-react';
import { useReactiveMotion } from '../../hooks/useReactiveMotion';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';

interface FloatingBarcodeScannerProps {
  visible: boolean;
  onScanBarcode: (rawCode: string) => { ok: true; summary: string } | { ok: false; error: string };
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

const QUICK_SAMPLES = [
  'PG|MED-X|FAC-A|EPX-4104|+25',
  'PG|MED-Z|FAC-B|INS-2189|+30',
  'PG|MED-H|FAC-A|HEP-5510|+20',
];

/**
 * Circular floating barcode scanner with live device camera support (when available)
 * plus quick keyboard/code entry on Stock Overview and Expiring Stock tabs.
 */
export const FloatingBarcodeScanner: React.FC<FloatingBarcodeScannerProps> = ({
  visible,
  onScanBarcode,
}) => {
  const { prefersReducedMotion, travelProgress } = useReactiveMotion();
  const scanBeamX = useTransform(travelProgress, [0, 1], [14, 154]);
  const [open, setOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const closeScanner = useCallback(() => setOpen(false), []);

  useDialogFocusTrap({
    open,
    dialogRef,
    triggerRef,
    initialFocusRef: inputRef,
    onClose: closeScanner,
  });

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  useEffect(() => {
    if (!cameraActive || !open) return;
    let cancelled = false;
    let rafId = 0;

    const startScanLoop = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setFeedback({ ok: false, text: 'Camera access is not available here. Enter or tap a code below.' });
          setCameraActive(false);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if (typeof window.BarcodeDetector === 'function') {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'code_128', 'ean_13'],
          });
          const tick = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              const rawVal = codes[0]?.rawValue?.trim();
              if (rawVal) {
                const res = onScanBarcode(rawVal);
                setFeedback({
                  ok: res.ok,
                  text: res.ok ? res.summary : res.error,
                });
                if (res.ok) {
                  stopCamera();
                  return;
                }
              }
            } catch {
              // Ignore transient frame decode misses
            }
            rafId = window.requestAnimationFrame(tick);
          };
          rafId = window.requestAnimationFrame(tick);
        } else {
          setFeedback({ ok: true, text: 'Camera preview on — type or paste box code below.' });
        }
      } catch {
        if (!cancelled) {
          setFeedback({ ok: false, text: 'Camera permission blocked or unavailable. Enter code below.' });
          setCameraActive(false);
        }
      }
    };

    void startScanLoop();
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [cameraActive, open, onScanBarcode]);

  if (!visible) return null;

  const submitCode = (raw: string) => {
    const res = onScanBarcode(raw);
    if (res.ok) {
      setFeedback({ ok: true, text: res.summary });
      setCodeInput('');
    } else {
      setFeedback({ ok: false, text: res.error });
    }
  };

  return (
    <>
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-center gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-semibold tracking-tight shadow-sm pointer-events-none whitespace-nowrap">
          Scan Stock
        </span>
        <motion.button
          ref={triggerRef}
          type="button"
          title="Scan a medicine box barcode or open camera"
          onClick={() => {
            setFeedback(null);
            setOpen((v) => !v);
          }}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          aria-label="Open barcode scanner"
          aria-haspopup="dialog"
          aria-expanded={open}
          className="w-14 h-14 rounded-full bg-teal-700 hover:bg-teal-800 text-white shadow-lg border-2 border-white flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-700"
        >
          <QrCode className="w-6 h-6" aria-hidden="true" />
        </motion.button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={dialogRef}
            key="floating-barcode-modal"
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 12, scale: 0.96 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label="Quick barcode stock scan"
            className="fixed bottom-28 right-5 z-40 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <QrCode className="w-4 h-4 text-teal-700" aria-hidden="true" />
                Quick Stock Scan
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCameraActive((v) => !v)}
                  aria-label={cameraActive ? 'Stop camera scan' : 'Start camera scan'}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                    cameraActive
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cameraActive ? <CameraOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Camera className="w-3.5 h-3.5" aria-hidden="true" />}
                  {cameraActive ? 'Stop' : 'Camera'}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close barcode scanner"
                  className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {cameraActive ? (
              <div className="relative rounded-md overflow-hidden border border-slate-300 bg-slate-900 h-32">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex items-center justify-between gap-3">
                <svg viewBox="0 0 170 40" className="w-36 h-9 shrink-0" aria-hidden="true">
                  {[12, 22, 30, 42, 54, 68, 78, 92, 106, 120, 134, 146].map((x, idx) => (
                    <rect
                      key={x}
                      x={x}
                      y="6"
                      width={idx % 3 === 0 ? 5 : 2.5}
                      height="28"
                      fill="#0F172A"
                      rx="1"
                    />
                  ))}
                  <motion.line
                    x1={scanBeamX}
                    x2={scanBeamX}
                    y1="3"
                    y2="37"
                    stroke="#0F766E"
                    strokeWidth="2.5"
                  />
                </svg>
                <span className="text-[11px] font-mono text-slate-600 leading-tight">
                  Box batch scan
                </span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitCode(codeInput);
              }}
              className="flex items-center gap-2"
            >
              <label htmlFor="floating-barcode-input" className="sr-only">
                Barcode or lot string
              </label>
              <input
                ref={inputRef}
                id="floating-barcode-input"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="EPX-4104:+20 or PG|..."
                className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer shrink-0"
              >
                Scan
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_SAMPLES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => submitCode(sample)}
                  className="px-2 py-1 text-[10px] font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className={`text-xs font-medium ${
                  feedback.ok ? 'text-teal-800' : 'text-red-700'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
