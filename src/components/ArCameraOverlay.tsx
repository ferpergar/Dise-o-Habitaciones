import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

interface ArCameraOverlayProps {
  active: boolean;
  onCameraActiveChange: (streaming: boolean) => void;
}

export function ArCameraOverlay({
  active,
  onCameraActiveChange,
}: ArCameraOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreaming(false);
    onCameraActiveChange(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        "El navegador bloquea la cámara fuera de HTTPS. Configura HTTPS (proxy inverso, Cloudflare Tunnel o Tailscale) para activar la vista AR en vivo.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreaming(true);
      onCameraActiveChange(true);
    } catch {
      setCameraError(
        "No se pudo acceder a la cámara. Comprueba los permisos del navegador o abre la app mediante HTTPS.",
      );
      setStreaming(false);
      onCameraActiveChange(false);
    }
  };

  useEffect(() => {
    if (!active) {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [active]);

  if (!active) return null;

  return (
    <>
      <video
        ref={videoRef}
        playsInline
        muted
        className={`fixed inset-0 w-full h-full object-cover z-0 pointer-events-none transition-opacity duration-300 ${
          streaming ? "opacity-100" : "opacity-0"
        }`}
      />

      {!streaming && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-20 flex justify-center px-4">
          <div className="pointer-events-auto max-w-md bg-[#fcfbf8] border border-[#dad4c8] p-4 shadow-md text-xs space-y-2.5">
            <div className="font-semibold text-[#1c1b18]">
              Vista AR sobre cámara real
            </div>
            <p className="text-[#5d574e] leading-relaxed">
              Superpone tus muebles y cuadros de pared en 3D directamente sobre
              la cámara de tu dispositivo.
            </p>
            {cameraError && (
              <p className="text-[#8f2e22] bg-[#fcf4f3] border border-[#e3c3be] p-2">
                {cameraError}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1c1b18] text-white hover:bg-[#33312c] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Activar cámara AR
              </button>
            </div>
          </div>
        </div>
      )}

      {streaming && (
        <div className="fixed top-16 right-4 z-20">
          <button
            type="button"
            onClick={stopCamera}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1c1b18] text-white border border-white/20 cursor-pointer"
          >
            <CameraOff className="w-3.5 h-3.5" />
            Detener cámara
          </button>
        </div>
      )}
    </>
  );
}
