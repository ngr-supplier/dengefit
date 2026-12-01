import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CameraOff, Loader2, Search, X } from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { lookupBarcodeOpenFoodFacts } from '../services/openFoodFacts';
import type { FoodItem } from '../types/nutrition';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  localFoods: FoodItem[];
  onClose: () => void;
  onFoodFound: (food: FoodItem) => void;
  onCreateCustomWithBarcode: (barcode: string) => void;
}

const READER_ELEMENT_ID = 'denge-barcode-reader';

export function BarcodeScannerModal({
  isOpen,
  localFoods,
  onClose,
  onFoodFound,
  onCreateCustomWithBarcode,
}: BarcodeScannerModalProps) {
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lookupInFlightRef = useRef(false);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors when camera was never fully initialized
    }
    setCameraActive(false);
  };

  const handleClose = () => {
    void stopCamera();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) {
      void stopCamera();
      setCameraError('');
      setNotFoundCode('');
      setStatusMessage('');
      setManualCode('');
      lookupInFlightRef.current = false;
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      void stopCamera();
    };
  }, [isOpen, onClose]);

  const performBarcodeLookup = async (rawCode: string) => {
    const clean = rawCode.replace(/\s+/g, '').trim();
    if (!clean || lookupInFlightRef.current) return;

    lookupInFlightRef.current = true;
    setLookupLoading(true);
    setNotFoundCode('');
    setStatusMessage(`"${clean}" barkodu sorgulanıyor...`);

    try {
      // 1. Check local/custom database first (works offline)
      const localMatch = localFoods.find((f) => f.barcode === clean);
      if (localMatch) {
        await stopCamera();
        onFoodFound(localMatch);
        onClose();
        return;
      }

      // 2. Query Open Food Facts API
      const remoteMatch = await lookupBarcodeOpenFoodFacts(clean);
      if (remoteMatch) {
        await stopCamera();
        onFoodFound(remoteMatch);
        onClose();
        return;
      }

      setNotFoundCode(clean);
      setStatusMessage('');
    } finally {
      setLookupLoading(false);
      lookupInFlightRef.current = false;
    }
  };

  const startCamera = async () => {
    setCameraError('');
    setNotFoundCode('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Bu tarayıcıda kamera erişimi desteklenmiyor. Aşağıdan barkod numarasını manuel girebilirsiniz.');
      return;
    }

    try {
      await stopCamera();
      const scanner = new Html5Qrcode(READER_ELEMENT_ID, {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
      });
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 140 } },
        (decodedText) => {
          setManualCode(decodedText);
          void performBarcodeLookup(decodedText);
        },
        () => {
          // Continuous scan frame without match — expected
        }
      );
      setCameraActive(true);
    } catch {
      await stopCamera();
      setCameraError(
        'Kameraya erişilemedi veya izin verilmedi. Barkod numarasını aşağıdaki alana yazarak Open Food Facts üzerinden arayabilirsiniz.'
      );
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performBarcodeLookup(manualCode);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-[#1C1F26] border border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 id="barcode-modal-title" className="text-base font-semibold text-[#F5F5F5]">
            Barkod Okuyucu
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Barkod okuyucuyu kapat"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#F5F5F5] hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Camera Viewport */}
          <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden relative min-h-[190px] flex flex-col items-center justify-center">
            <div id={READER_ELEMENT_ID} className="w-full" />

            {!cameraActive && (
              <div className="p-6 text-center space-y-3">
                <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-300 max-w-xs mx-auto">
                  Ürün paketindeki barkodu okutarak Open Food Facts besin değerlerini otomatik çekin.
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="h-10 px-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Kamerayı Başlat
                </button>
              </div>
            )}

            {cameraActive && (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="absolute bottom-3 right-3 h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/85 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                Kamerayı Durdur
              </button>
            )}
          </div>

          {cameraError && (
            <p className="px-3.5 py-2.5 rounded-lg bg-amber-950/40 border border-amber-900/60 text-xs text-amber-300">
              {cameraError}
            </p>
          )}

          {/* Manual Barcode Entry */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label htmlFor="manual-barcode-input" className="block text-xs font-medium text-slate-300">
              Manuel Barkod Numarası (EAN-13 / UPC)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="manual-barcode-input"
                type="text"
                inputMode="numeric"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Örn: 8690526014011"
                className="flex-1 h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
              <button
                type="submit"
                disabled={lookupLoading || manualCode.trim().length < 4}
                className="h-10 px-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lookupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Sorgula
              </button>
            </div>
          </form>

          {statusMessage && (
            <p className="text-xs text-slate-300">{statusMessage}</p>
          )}

          {notFoundCode && (
            <div className="p-3.5 rounded-lg bg-[#161920] border border-slate-800 space-y-2.5">
              <p className="text-xs text-slate-300">
                <span className="font-semibold">{notFoundCode}</span> barkodlu ürün Open Food Facts veritabanında bulunamadı.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateCustomWithBarcode(notFoundCode);
                }}
                className="h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                Bu Barkodla Özel Besin Oluştur
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
