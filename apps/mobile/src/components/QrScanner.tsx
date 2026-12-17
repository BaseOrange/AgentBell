import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import jsQR from 'jsqr';

function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return '未获得相机权限；可以改用下面的拍照或选图';
    }
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
      return '没有找到可用的相机；可以使用下面的拍照或选图';
    }
    if (error.name === 'NotReadableError') {
      return '相机正被其他应用占用；可以使用下面的拍照或选图';
    }
  }
  return '实时扫码当前不可用，可以使用下面的拍照或选图';
}

/**
 * Full-screen QR scanner: live camera when the WebView allows it, plus a
 * photo / gallery fallback that goes through the system picker. Both paths
 * hand the raw QR text to the caller, which parses the invite locally.
 */
export function QrScanner({
  onDetected,
  onClose,
}: {
  onDetected: (payload: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const detectedRef = useRef(onDetected);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [decoding, setDecoding] = useState(false);
  detectedRef.current = onDetected;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: number | null = null;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });

    const tick = (): void => {
      if (stopped) return;
      const video = videoRef.current;
      if (video && context && video.readyState >= 2 && video.videoWidth > 0) {
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.floor(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.floor(video.videoHeight * scale));
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(image.data, image.width, image.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code?.data) {
          stopped = true;
          detectedRef.current(code.data);
          return;
        }
      }
      timer = window.setTimeout(tick, 180);
    };

    const start = async (): Promise<void> => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('camera-api-missing');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (stopped) return;
        setLive(true);
        tick();
      } catch (caught) {
        if (!stopped) {
          setLive(false);
          setError(cameraErrorMessage(caught));
        }
      }
    };

    void start();
    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const decodeImage = (file: File): void => {
    setError(null);
    setDecoding(true);
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.floor(image.naturalHeight * scale));
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) {
          setError('这张图片暂时读不出来，可以换一张再试');
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(pixels.data, pixels.width, pixels.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code?.data) {
          detectedRef.current(code.data);
        } else {
          setError('没有识别到二维码。让二维码占满画面、保持清晰后再试一次');
        }
      } finally {
        URL.revokeObjectURL(url);
        setDecoding(false);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setDecoding(false);
      setError('图片无法打开，可以重选一张');
    };
    image.src = url;
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) decodeImage(file);
  };

  return (
    <div className="scanner-screen" role="dialog" aria-modal="true" aria-label="扫描配对二维码">
      <video
        ref={videoRef}
        className={`scanner-video${live ? ' is-live' : ''}`}
        playsInline
        muted
        aria-hidden="true"
      />
      <div className="scanner-top">
        <button type="button" className="scanner-close" onClick={onClose}>
          关闭
        </button>
        <span>扫描配对二维码</span>
        <span className="scanner-top-spacer" aria-hidden="true" />
      </div>
      {live && <div className="scanner-frame" aria-hidden="true" />}
      <div className="scanner-bottom">
        {error && (
          <p className="scanner-error" role="alert">
            {error}
          </p>
        )}
        <p className="scanner-hint">
          {live ? '把电脑上的二维码放进框内' : '在电脑端 DSH 里打开 AgentBell「手机连接」'}
        </p>
        <label className={`scanner-file-button${decoding ? ' is-busy' : ''}`}>
          {decoding ? '正在识别…' : '拍照或选二维码图片'}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onFileChange}
            disabled={decoding}
          />
        </label>
      </div>
    </div>
  );
}
