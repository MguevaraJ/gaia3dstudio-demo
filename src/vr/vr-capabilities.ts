export type VrSupportMode = 'checking' | 'webxr' | 'simulator';

export interface VrCapabilitiesState {
  mode: VrSupportMode;
  isVrBrowser: boolean;
}

const VR_UA_PATTERN = /\b(OculusBrowser|Quest|PicoBrowser|Pico|Wolvic|Firefox Reality|Viveport|VisionOS)\b/i;

export function detectVrHeadsetBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (VR_UA_PATTERN.test(ua)) return true;
  const uaData = (navigator as Navigator & { userAgentData?: { model?: string; platform?: string } }).userAgentData;
  if (uaData?.model && /\b(Quest|Pico|Vive)\b/i.test(uaData.model)) return true;
  return false;
}

export function getVrPointerSlopPx(baseSlopPx: number, tourRoot?: HTMLElement | null): number {
  const isVr =
    tourRoot?.dataset.vrDevice === 'true' ||
    document.documentElement.dataset.vrDevice === 'true';
  return isVr ? Math.max(baseSlopPx, 22) : baseSlopPx;
}

export function observeVrCapabilities(
  onChange: (state: VrCapabilitiesState) => void,
): () => void {
  const isVrBrowser = detectVrHeadsetBrowser();
  if (isVrBrowser) {
    document.documentElement.dataset.vrDevice = 'true';
  }

  let disposed = false;
  let currentMode: VrSupportMode = 'checking';

  const emit = (mode: VrSupportMode) => {
    if (disposed) return;
    currentMode = mode;
    if (mode === 'webxr') {
      document.documentElement.dataset.vrSupported = 'webxr';
    } else {
      document.documentElement.dataset.vrSupported = mode;
    }
    onChange({ mode, isVrBrowser });
  };

  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  if (!xr || typeof xr.isSessionSupported !== 'function') {
    emit('simulator');
    return () => {
      disposed = true;
    };
  }

  const checkSupport = () => {
    xr.isSessionSupported('immersive-vr')
      .then((supported) => {
        if (supported && isVrBrowser) {
          document.documentElement.dataset.vrDevice = 'true';
        }
        emit(supported ? 'webxr' : 'simulator');
      })
      .catch(() => {
        emit('simulator');
      });
  };

  emit(currentMode);
  checkSupport();

  const onDeviceChange = () => checkSupport();
  xr.addEventListener?.('devicechange', onDeviceChange);

  return () => {
    disposed = true;
    xr.removeEventListener?.('devicechange', onDeviceChange);
  };
}
