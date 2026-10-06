import { useEffect, useMemo, useRef, useState } from "react";
import type { Unlocked } from "../hooks/useUnlock.ts";
import { formatBytes } from "../lib/format.ts";
import { mediaKind, type Drop } from "../lib/models.ts";
import { Cover } from "./DropBits.tsx";
import { IconUpload } from "./Icons.tsx";

const EXTENSIONS: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "video/mp4": "mp4",
  "image/png": "png",
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/markdown": "md",
};

export function MediaViewer({ drop, unlocked }: { drop: Drop; unlocked: Unlocked }) {
  const kind = mediaKind(unlocked.contentType);
  const filename = `${drop.title.replace(/[^\w-]+/g, "-")}.${EXTENSIONS[unlocked.contentType] ?? "bin"}`;

  return (
    <div className="viewer">
      {kind === "audio" && <AudioPlayer drop={drop} src={unlocked.url} />}
      {kind === "video" && <video className="viewer-media" src={unlocked.url} controls playsInline autoPlay />}
      {kind === "image" && <img className="viewer-media" src={unlocked.url} alt={drop.title} />}
      {kind === "pdf" && <iframe className="viewer-media viewer-pdf" src={unlocked.url} title={drop.title} />}
      {kind === "text" && <TextView bytes={unlocked.bytes} />}
      {kind === "file" && (
        <div className="empty" style={{ padding: 40 }}>
          <p>This drop is a downloadable file.</p>
        </div>
      )}
      <div className="viewer-foot">
        <span className="dim mono">
          {unlocked.contentType} · {formatBytes(unlocked.bytes.length)} · decrypted locally
        </span>
        <a className="btn btn-sm" href={unlocked.url} download={filename}>
          <IconUpload size={16} style={{ transform: "rotate(180deg)" }} /> Download
        </a>
      </div>
    </div>
  );
}

function TextView({ bytes }: { bytes: Uint8Array }) {
  const text = useMemo(() => new TextDecoder().decode(bytes), [bytes]);
  return <article className="viewer-text">{text}</article>;
}

function AudioPlayer({ drop, src }: { drop: Drop; src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const audio = audioRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let raf = 0;

    const setup = () => {
      if (audioCtx) return;
      audioCtx = new AudioContext();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      audioCtx.createMediaElementSource(audio).connect(analyser);
      analyser.connect(audioCtx.destination);
    };

    const draw = () => {
      const size = canvas.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      if (analyser) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        const bars = 96;
        const inner = size * 0.36;
        for (let i = 0; i < bars; i++) {
          const v = data[Math.floor((i / bars) * data.length * 0.8)] / 255;
          const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
          const len = 4 + v * size * 0.12;
          ctx.strokeStyle = `rgba(255, ${Math.round(107 + v * 100)}, 44, ${0.35 + v * 0.65})`;
          ctx.lineWidth = 2.5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(size / 2 + Math.cos(angle) * inner, size / 2 + Math.sin(angle) * inner);
          ctx.lineTo(size / 2 + Math.cos(angle) * (inner + len), size / 2 + Math.sin(angle) * (inner + len));
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(draw);
    };

    const onPlay = () => {
      setup();
      audioCtx?.resume();
      setPlaying(true);
    };
    const onPause = () => setPlaying(false);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audioCtx?.close();
    };
  }, [src]);

  return (
    <div className="audio-player">
      <div className="audio-stage" data-playing={playing}>
        <div className="audio-cover">
          <Cover drop={drop} />
        </div>
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
      <audio ref={audioRef} src={src} controls autoPlay />
    </div>
  );
}
