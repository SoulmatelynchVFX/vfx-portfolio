"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

interface VideoPlayerProps { src: string; poster: string; }
function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export default function VideoPlayer({ src, poster }: VideoPlayerProps) {
  const playerRef = useRef<HTMLDivElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const fullscreenPendingRef = useRef(false);
  const mountedRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const keyboardHintId = useId();
  const fullscreenHintId = useId();
  const [fullscreenAvailable, setFullscreenAvailable] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenPending, setFullscreenPending] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState("");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    const player = playerRef.current;
    const supported = !!document.fullscreenEnabled &&
      typeof player?.requestFullscreen === "function" && typeof document.exitFullscreen === "function";
    setFullscreenAvailable(supported);
    if (!supported) setFullscreenMessage("当前浏览器不支持页面全屏，可继续在此播放。");
    let wasFullscreen = false;
    const syncFullscreen = () => {
      const active = document.fullscreenElement === player;
      setFullscreen(active);
      if (active) setFullscreenMessage("");
      if (wasFullscreen && !active) fullscreenButtonRef.current?.focus({ preventScroll: true });
      wasFullscreen = active;
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    syncFullscreen();
    return () => {
      mountedRef.current = false;
      document.removeEventListener("fullscreenchange", syncFullscreen);
    };
  }, []);

  const toggleFullscreen = async () => {
    const player = playerRef.current;
    if (!player || !fullscreenAvailable || fullscreenPendingRef.current) return;
    fullscreenPendingRef.current = true;
    setFullscreenPending(true);
    setFullscreenMessage("");
    try {
      if (document.fullscreenElement === player) await document.exitFullscreen();
      else await player.requestFullscreen();
    } catch {
      if (mountedRef.current) setFullscreenMessage("全屏操作未完成，可继续播放或再次尝试。");
    } finally {
      fullscreenPendingRef.current = false;
      if (mountedRef.current) setFullscreenPending(false);
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    void video.play().catch(() => { setPlaying(false); setLoading(false); });
  }, []);

  const play = () => {
    const video = videoRef.current;
    if (!video) return;
    void video.play().catch((reason: unknown) => {
      // Pausing a pending play request is expected, not a media/network failure.
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setPlaying(false);
      setLoading(false);
      setError("视频无法播放，请检查网络后重试。");
    });
  };
  const retry = () => {
    const video = videoRef.current;
    if (!video) return;
    setError(""); setLoading(true); setCurrent(0); setDuration(0);
    // Clearing the error removes the retry button; keep keyboard focus in the player.
    playerRef.current?.focus({ preventScroll: true });
    video.src = src;
    video.load();
    play();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Native controls keep their own keyboard behavior; shortcuts belong to this stop only.
    if (event.target !== event.currentTarget || event.defaultPrevented ||
        event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (![" ", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const video = videoRef.current;
    if (!video || error) return;
    if (event.key === " ") {
      if (!event.repeat) video.paused ? play() : video.pause();
      return;
    }
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    const time = Math.max(0, Math.min(video.duration,
      video.currentTime + (event.key === "ArrowRight" ? 5 : -5)));
    video.currentTime = time;
    setCurrent(time);
  };

  return (
    <div ref={playerRef} data-video-player tabIndex={0} role="group" aria-label="视频播放器"
      aria-describedby={keyboardHintId} aria-keyshortcuts="Space ArrowLeft ArrowRight"
      onKeyDown={handleKeyDown}
      className="glass-player overflow-hidden rounded-[22px] focus-visible:outline-auto focus-visible:outline-offset-4">
      <div data-video-surface className="relative aspect-video w-full bg-black">
        <video
          ref={videoRef} src={src} poster={poster} playsInline muted={muted} preload="metadata"
          className="h-full w-full object-contain"
          onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
          onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
          onLoadedData={() => setLoading(false)}
          onCanPlay={() => setLoading(false)}
          onWaiting={() => setLoading(true)}
          onPlaying={() => { setPlaying(true); setLoading(false); setError(""); }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => { setError("视频加载失败，请检查网络后重试。"); setLoading(false); setPlaying(false); }}
        />
        {loading && !error && <p role="status" className="absolute inset-x-0 top-3 text-center text-sm text-white">视频加载中…</p>}
      </div>
      {error && <div className="bg-black px-4 py-3 text-sm text-white">
        <p role="alert">{error}</p>
        <button type="button" onClick={retry} className="glass-button mt-3 rounded-full px-4 py-2">重试播放</button>
      </div>}
      <div className="glass-control-bar px-4 py-3">
        <p id={keyboardHintId} className="mb-2 text-xs text-white/80">
          Tab 聚焦播放器：空格播放/暂停，← / → 后退/快进 5 秒。进度条和按钮保留各自按键操作。
        </p>
        <input type="range" aria-label="播放进度" min={0} max={duration || 0} step={0.1}
          value={current} disabled={!duration || !!error}
          aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
          className="mb-2 block h-6 w-full accent-white"
          onChange={(e) => { const time = Number(e.target.value); if (videoRef.current) videoRef.current.currentTime = time; setCurrent(time); }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!!error} onClick={() => videoRef.current?.paused ? play() : videoRef.current?.pause()}
            aria-label={playing ? "暂停" : "播放"} className="glass-button h-11 min-w-11 rounded-full px-3 text-sm">
            {playing ? "暂停" : "播放"}
          </button>
          <span className="text-xs tabular-nums text-white/80">{formatTime(current)} / {formatTime(duration)}</span>
          <button type="button" onClick={() => setMuted(!muted)}
            className="glass-button ml-auto h-11 shrink-0 rounded-full px-3 text-xs">{muted ? "开启声音" : "静音"}</button>
          <button ref={fullscreenButtonRef} type="button" onClick={() => void toggleFullscreen()}
            disabled={!fullscreenAvailable} aria-disabled={fullscreenAvailable && fullscreenPending ? true : undefined}
            aria-describedby={fullscreenHintId}
            className="glass-button min-h-11 shrink-0 rounded-full px-3 text-xs focus-visible:outline-auto focus-visible:outline-offset-2 disabled:opacity-60">
            {fullscreen ? "退出全屏" : "全屏"}
          </button>
        </div>
        <p id={fullscreenHintId} role="status" className="mt-2 text-xs text-white/80">
          {fullscreenMessage || (fullscreen ? "按 Esc 退出全屏，返回作品播放窗口。" : "")}
        </p>
      </div>
    </div>
  );
}
