import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Gamepad2,
  Gauge,
  Globe,
  LifeBuoy,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Tv,
  Video,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  ConnectionState,
  NavTab,
  RealIpInfo,
  SecuritySettings,
  SpeedLogRecord,
  VpnServer,
} from '../types/vpn';
import { ActionMenu } from './ActionMenu';

interface SpeedCheckScreenProps {
  connectionState: ConnectionState;
  selectedServer: VpnServer;
  securitySettings: SecuritySettings;
  realIpInfo: RealIpInfo | null;
  speedLogs: SpeedLogRecord[];
  isSignedInVerified: boolean;
  onSaveSpeedLog: (result: {
    pingMs: number;
    jitterMs: number;
    downloadMbps: number;
    uploadMbps: number;
    detectedIp: string;
  }) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onOpenAuth: () => void;
}

type TestStage = 'idle' | 'ping' | 'download' | 'upload' | 'complete';
type EasyPresetId = 'quick' | 'standard' | 'deep';

interface WaveSample {
  mbps: number;
  phase: 'download' | 'upload';
}

const EASY_PRESETS: Array<{
  id: EasyPresetId;
  label: string;
  hint: string;
  sizeKb: number;
  pings: number;
}> = [
  { id: 'quick', label: 'Quick (3s)', hint: 'Fast check', sizeKb: 1024, pings: 3 },
  { id: 'standard', label: 'Standard', hint: 'Balanced', sizeKb: 1536, pings: 4 },
  { id: 'deep', label: '4K Deep', hint: 'Full load', sizeKb: 4096, pings: 6 },
];

const GAUGE_MAX = 500;
const SCALE_MARKS = [0, 50, 100, 200, 350, 500];

function getSpeedGrade(down: number, ping: number): {
  grade: string;
  headline: string;
  colorClass: string;
} {
  if (down >= 100 && ping <= 45) {
    return {
      grade: 'A+',
      headline: 'Ultra-Fast — Effortless 4K Streaming, Cloud Gaming & Calls',
      colorClass: 'text-[#00E5FF]',
    };
  }
  if (down >= 40 && ping <= 80) {
    return {
      grade: 'A',
      headline: 'Fast & Smooth — Great for HD/4K Movies, Work & Browsing',
      colorClass: 'text-[#00E5FF]',
    };
  }
  if (down >= 15) {
    return {
      grade: 'B',
      headline: 'Good Everyday Speed — Smooth Browsing, Social & HD Video',
      colorClass: 'text-[#A78BFA]',
    };
  }
  return {
    grade: 'C',
    headline: 'Light Connection — Try a Closer Server Country for More Speed',
    colorClass: 'text-amber-300',
  };
}

export const SpeedCheckScreen: React.FC<SpeedCheckScreenProps> = ({
  connectionState,
  selectedServer,
  securitySettings,
  realIpInfo,
  speedLogs,
  isSignedInVerified,
  onSaveSpeedLog,
  onNavigate,
  onOpenAuth,
}) => {
  const [stage, setStage] = useState<TestStage>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [targetGaugeMbps, setTargetGaugeMbps] = useState<number>(0);
  const [displayMbps, setDisplayMbps] = useState<number>(0);
  const [waveSamples, setWaveSamples] = useState<WaveSample[]>([]);

  const [pingResult, setPingResult] = useState<number | null>(null);
  const [jitterResult, setJitterResult] = useState<number | null>(null);
  const [downloadResult, setDownloadResult] = useState<number | null>(null);
  const [uploadResult, setUploadResult] = useState<number | null>(null);

  // Easy presets + expandable fine controls
  const [activePreset, setActivePreset] = useState<EasyPresetId>('standard');
  const [routeTarget, setRouteTarget] = useState<'active' | 'direct'>('active');
  const [payloadSizeKb, setPayloadSizeKb] = useState<number>(1536);
  const [pingRounds, setPingRounds] = useState<number>(4);
  const [autoSaveHistory, setAutoSaveHistory] = useState<boolean>(true);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);

  const [testError, setTestError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const displayMbpsRef = useRef<number>(0);

  const isProtected = connectionState === 'protected';
  const isRunning = stage !== 'idle' && stage !== 'complete';

  // Smooth spring-like rAF interpolation for speedometer needle & live counter
  useEffect(() => {
    let rafId = 0;
    const step = () => {
      const current = displayMbpsRef.current;
      const diff = targetGaugeMbps - current;
      if (Math.abs(diff) < 0.08) {
        if (current !== targetGaugeMbps) {
          displayMbpsRef.current = targetGaugeMbps;
          setDisplayMbps(targetGaugeMbps);
        }
        return;
      }
      const next = current + diff * 0.22;
      displayMbpsRef.current = next;
      setDisplayMbps(next);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetGaugeMbps]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const notify = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 2200);
  };

  const applyEasyPreset = (presetId: EasyPresetId) => {
    if (isRunning) return;
    const found = EASY_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePreset(found.id);
    setPayloadSizeKb(found.sizeKb);
    setPingRounds(found.pings);
  };

  const stopTest = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage('idle');
    setProgress(0);
    setTargetGaugeMbps(0);
    notify('Speed check stopped.');
  };

  const resetResults = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage('idle');
    setProgress(0);
    setTargetGaugeMbps(0);
    setWaveSamples([]);
    setPingResult(null);
    setJitterResult(null);
    setDownloadResult(null);
    setUploadResult(null);
    setTestError(null);
  };

  const runLiveSpeedCheck = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setTestError(null);
    setStage('ping');
    setProgress(6);
    setTargetGaugeMbps(0);
    setWaveSamples([]);
    setPingResult(null);
    setJitterResult(null);
    setDownloadResult(null);
    setUploadResult(null);

    try {
      // 1. Ping & Jitter Sampling Phase (with automatic CDN fallback if local API is absent)
      let useCloudflareFallback = false;
      const samples: number[] = [];
      for (let i = 0; i < pingRounds; i++) {
        if (controller.signal.aborted) return;
        const start = performance.now();
        if (!useCloudflareFallback) {
          const res = await fetch('/api/network/speed-ping', {
            cache: 'no-store',
            signal: controller.signal,
          });
          const ct = res.headers.get('content-type') || '';
          if (!res.ok || !ct.includes('application/json')) {
            useCloudflareFallback = true;
          } else {
            await res.json();
          }
        }
        if (useCloudflareFallback) {
          const cfRes = await fetch('https://speed.cloudflare.com/__down?bytes=0', {
            cache: 'no-store',
            signal: controller.signal,
          });
          if (!cfRes.ok) throw new Error('Speed test server unreachable');
          await cfRes.arrayBuffer();
        }
        const rtt = performance.now() - start;
        samples.push(rtt);

        const runningAvg = samples.reduce((a, b) => a + b, 0) / samples.length;
        setPingResult(Math.max(1, Math.round(runningAvg)));
        setProgress(8 + Math.round(((i + 1) / pingRounds) * 18));
      }

      const avgPing = samples.reduce((a, b) => a + b, 0) / samples.length;
      const jitter =
        samples.slice(1).reduce((acc, v, idx) => acc + Math.abs(v - samples[idx]), 0) /
        Math.max(1, samples.length - 1);

      const finalPing = Math.max(1, Math.round(avgPing));
      const finalJitter = Number(jitter.toFixed(1));
      setPingResult(finalPing);
      setJitterResult(finalJitter);

      // 2. Streaming Download Phase (live needle + live waveform)
      setStage('download');
      setProgress(30);
      const totalExpectedBytes = payloadSizeKb * 1024;
      const dlStart = performance.now();
      const dlUrl = useCloudflareFallback
        ? `https://speed.cloudflare.com/__down?bytes=${totalExpectedBytes}`
        : `/api/network/speed-download?sizeKb=${payloadSizeKb}`;
      const dlRes = await fetch(dlUrl, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!dlRes.ok) throw new Error('Download test failed');

      let downloadedBytes = 0;
      let finalDown = 0;

      if (dlRes.body && typeof dlRes.body.getReader === 'function') {
        const reader = dlRes.body.getReader();
        let lastUiTick = performance.now();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) {
            await reader.cancel();
            return;
          }
          downloadedBytes += value.byteLength;
          const now = performance.now();
          const elapsedSec = Math.max(0.008, (now - dlStart) / 1000);
          const instantMbps = Number(
            Math.min(2500, (downloadedBytes * 8) / (elapsedSec * 1_000_000)).toFixed(1)
          );

          if (now - lastUiTick >= 40 || downloadedBytes >= totalExpectedBytes) {
            lastUiTick = now;
            setTargetGaugeMbps(instantMbps);
            setDownloadResult(instantMbps);
            setWaveSamples((prev) => [...prev.slice(-26), { mbps: instantMbps, phase: 'download' }]);
            const ratio = Math.min(1, downloadedBytes / Math.max(1, totalExpectedBytes));
            setProgress(30 + Math.round(ratio * 38));
          }
        }
        const totalDlSeconds = Math.max(0.01, (performance.now() - dlStart) / 1000);
        finalDown = Number(
          Math.min(2500, (downloadedBytes * 8) / (totalDlSeconds * 1_000_000)).toFixed(1)
        );
      } else {
        const dlBuffer = await dlRes.arrayBuffer();
        downloadedBytes = dlBuffer.byteLength;
        const dlSeconds = Math.max(0.01, (performance.now() - dlStart) / 1000);
        finalDown = Number(
          Math.min(2500, (downloadedBytes * 8) / (dlSeconds * 1_000_000)).toFixed(1)
        );
      }

      setDownloadResult(finalDown);
      setTargetGaugeMbps(finalDown);
      setWaveSamples((prev) => [...prev.slice(-26), { mbps: finalDown, phase: 'download' }]);
      setProgress(70);

      // 3. Multi-burst Streaming Upload Phase (animated needle + violet waveform)
      setStage('upload');
      const totalUploadBytes = Math.min(
        4 * 1024 * 1024,
        Math.max(256 * 1024, payloadSizeKb * 512)
      );
      const chunks = 4;
      const chunkBytes = Math.floor(totalUploadBytes / chunks);
      const chunkBuffer = new Uint8Array(chunkBytes);
      chunkBuffer.fill(0x5a);

      const ulStart = performance.now();
      let uploadedTotal = 0;

      for (let c = 0; c < chunks; c++) {
        if (controller.signal.aborted) return;
        const ulUrl = useCloudflareFallback
          ? 'https://speed.cloudflare.com/__up'
          : '/api/network/speed-upload';
        const ulRes = await fetch(ulUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: chunkBuffer,
          signal: controller.signal,
        });
        if (!ulRes.ok) throw new Error('Upload test failed');
        if (!useCloudflareFallback) {
          await ulRes.json().catch(() => {});
        }
        uploadedTotal += chunkBuffer.byteLength;

        const elapsedSec = Math.max(0.01, (performance.now() - ulStart) / 1000);
        const liveUpMbps = Number(
          Math.min(2500, (uploadedTotal * 8) / (elapsedSec * 1_000_000)).toFixed(1)
        );
        setUploadResult(liveUpMbps);
        setTargetGaugeMbps(liveUpMbps);
        setWaveSamples((prev) => [...prev.slice(-26), { mbps: liveUpMbps, phase: 'upload' }]);
        setProgress(70 + Math.round(((c + 1) / chunks) * 28));
      }

      const ulSeconds = Math.max(0.01, (performance.now() - ulStart) / 1000);
      const finalUp = Number(
        Math.min(2500, (uploadedTotal * 8) / (ulSeconds * 1_000_000)).toFixed(1)
      );
      setUploadResult(finalUp);
      setTargetGaugeMbps(finalDown);
      setProgress(100);
      setStage('complete');

      if (isSignedInVerified && autoSaveHistory) {
        await onSaveSpeedLog({
          pingMs: finalPing,
          jitterMs: finalJitter,
          downloadMbps: finalDown,
          uploadMbps: finalUp,
          detectedIp: isProtected ? selectedServer.maskedIp : realIpInfo?.detectedIp || 'Unknown',
        });
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setTestError(err instanceof Error ? err.message : 'Speed check failed.');
      setStage('idle');
      setProgress(0);
      setTargetGaugeMbps(0);
    }
  };

  const handleCopySummary = async () => {
    const summary = [
      `ZenoPass Speed Check`,
      `Route: ${
        routeTarget === 'active' && isProtected
          ? `${selectedServer.regionCode} (${securitySettings.protocol})`
          : 'Direct ISP'
      }`,
      `Ping: ${pingResult ?? '--'} ms | Jitter: ${jitterResult ?? '--'} ms`,
      `Download: ${downloadResult ?? '--'} Mbps | Upload: ${uploadResult ?? '--'} Mbps`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
    } catch {
      // ignore clipboard fallback
    }
    notify('Speed summary copied to clipboard.');
  };

  const handleExportJson = () => {
    const data = {
      timestamp: new Date().toISOString(),
      route: isProtected ? selectedServer.regionCode : 'DIRECT',
      protocol: securitySettings.protocol,
      payloadSizeKb,
      pingMs: pingResult,
      jitterMs: jitterResult,
      downloadMbps: downloadResult,
      uploadMbps: uploadResult,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zenopass-speed-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported diagnostic JSON.');
  };

  // Precision 240-degree Gauge Math
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * (240 / 360);
  const clampedMbps = Math.max(0, displayMbps);
  const normalized = Math.min(1, clampedMbps / GAUGE_MAX);
  const activeDash = arcLength * normalized;
  const needleAngleDeg = -120 + normalized * 240;

  const isUploadStage = stage === 'upload';
  const streamingReady = downloadResult !== null && downloadResult >= 25;
  const gamingReady = pingResult !== null && pingResult <= 65 && (jitterResult ?? 0) <= 25;
  const videoCallReady = downloadResult !== null && uploadResult !== null && uploadResult >= 5;

  const speedVerdict = useMemo(() => {
    if (downloadResult === null || pingResult === null) return null;
    return getSpeedGrade(downloadResult, pingResult);
  }, [downloadResult, pingResult]);

  // Real-time SVG waveform geometry
  const waveformGeometry = useMemo(() => {
    if (waveSamples.length === 0) {
      return { line: '', area: '', lastX: 0, lastY: 54 };
    }
    const maxVal = Math.max(60, ...waveSamples.map((s) => s.mbps));
    const width = 320;
    const height = 60;
    const coords = waveSamples.map((sample, idx) => {
      const x =
        waveSamples.length === 1 ? width / 2 : (idx / (waveSamples.length - 1)) * (width - 8) + 4;
      const y = height - 8 - (sample.mbps / maxVal) * (height - 16);
      return { x, y };
    });
    const line = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const first = coords[0];
    const last = coords[coords.length - 1];
    const area = `${first.x.toFixed(1)},${height} ${line} ${last.x.toFixed(1)},${height}`;
    return { line, area, lastX: last.x, lastY: last.y };
  }, [waveSamples]);

  const gaugeTicks = useMemo(() => {
    return Array.from({ length: 25 }, (_, i) => {
      const frac = i / 24;
      const deg = 150 + frac * 240;
      const rad = (deg * Math.PI) / 180;
      const isMajor = i % 4 === 0;
      const rInner = isMajor ? 66 : 70;
      const rOuter = 74;
      const x1 = 110 + rInner * Math.cos(rad);
      const y1 = 110 + rInner * Math.sin(rad);
      const x2 = 110 + rOuter * Math.cos(rad);
      const y2 = 110 + rOuter * Math.sin(rad);
      const lit = normalized >= frac && clampedMbps > 0;
      return { i, x1, y1, x2, y2, isMajor, lit };
    });
  }, [clampedMbps, normalized]);

  const stageSteps: Array<{ id: TestStage; label: string }> = [
    { id: 'ping', label: '1. Ping' },
    { id: 'download', label: '2. Download' },
    { id: 'upload', label: '3. Upload' },
    { id: 'complete', label: '4. Result' },
  ];

  const stageRank: Record<TestStage, number> = {
    idle: 0,
    ping: 1,
    download: 2,
    upload: 3,
    complete: 4,
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Live Speed Check Lab
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Tap once to watch real-time latency, download, and upload speeds with a simple verdict at
            the end.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('ipcheck')}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#0E1420] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Open IP Check</span>
          </button>

          <ActionMenu
            ariaLabel="Speed check options"
            items={[
              {
                id: 'copy',
                label: 'Copy Speed Summary',
                icon: <Copy className="h-3.5 w-3.5" />,
                onSelect: handleCopySummary,
              },
              {
                id: 'export',
                label: 'Export Results (JSON)',
                icon: <Download className="h-3.5 w-3.5" />,
                onSelect: handleExportJson,
              },
              {
                id: 'reset',
                label: 'Reset Speed Gauge',
                icon: <RotateCcw className="h-3.5 w-3.5" />,
                onSelect: resetResults,
              },
              {
                id: 'report',
                label: 'Report Slow Speed',
                icon: <LifeBuoy className="h-3.5 w-3.5" />,
                onSelect: () => onNavigate('support'),
              },
            ]}
          />
        </div>
      </div>

      {actionNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2.5 text-xs text-[#00E5FF]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Main Interactive Animated Speedometer Stage */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#0E1420] to-[#0A0F19] p-5 sm:p-8 space-y-6">
        {/* Live 4-Step Progress Rail */}
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-2 text-center text-[11px] sm:text-xs font-medium">
            {stageSteps.map((s) => {
              const currentRank = stageRank[stage];
              const stepRank = stageRank[s.id];
              const isActiveStep = stage === s.id && stage !== 'complete';
              const isDoneStep = currentRank > stepRank || (stage === 'complete' && s.id === 'complete');
              return (
                <div
                  key={s.id}
                  className={`rounded-lg border px-2 py-1.5 transition-colors ${
                    isActiveStep
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]/12 text-[#00E5FF]'
                      : isDoneStep
                        ? 'border-white/15 bg-white/[0.04] text-white'
                        : 'border-white/[0.05] bg-[#090D16]/70 text-slate-500'
                  }`}
                >
                  {s.label}
                </div>
              );
            })}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#7C3AED]"
              initial={false}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Stage: Orbital Telemetry Dial + Instant One-Tap Start */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center space-y-4">
            <div className="relative flex h-64 w-64 items-center justify-center">
              {/* Subtle radial glow responding to speed */}
              <motion.div
                aria-hidden="true"
                animate={{
                  opacity: isRunning ? [0.22, 0.45, 0.22] : stage === 'complete' ? 0.3 : 0.1,
                  scale: isRunning ? [0.96, 1.04, 0.96] : 1,
                }}
                transition={{
                  duration: isRunning ? 1.8 : 0.4,
                  repeat: isRunning ? Infinity : 0,
                  ease: 'easeInOut',
                }}
                className={`absolute inset-4 rounded-full blur-2xl pointer-events-none ${
                  isUploadStage ? 'bg-[#7C3AED]/30' : 'bg-[#00E5FF]/25'
                }`}
              />

              {/* Rotating outer orbital dashed scanner ring when testing */}
              <motion.svg
                className="absolute inset-0 h-64 w-64 pointer-events-none"
                viewBox="0 0 220 220"
                aria-hidden="true"
                animate={isRunning ? { rotate: 360 } : { rotate: 0 }}
                transition={
                  isRunning
                    ? { duration: isUploadStage ? 4.5 : 6, repeat: Infinity, ease: 'linear' }
                    : { duration: 0.5 }
                }
              >
                <circle
                  cx="110"
                  cy="110"
                  r="102"
                  fill="none"
                  stroke={isRunning ? (isUploadStage ? '#A78BFA' : '#00E5FF') : 'rgba(255,255,255,0.08)'}
                  strokeWidth="1.5"
                  strokeDasharray="6 10"
                  opacity={isRunning ? 0.65 : 0.35}
                />
              </motion.svg>

              {/* Precision Speedometer SVG */}
              <svg className="relative h-64 w-64" viewBox="0 0 220 220" aria-hidden="true">
                <defs>
                  <linearGradient id="speedArcDownload" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#00E5FF" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                  <linearGradient id="speedArcUpload" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#7C3AED" />
                    <stop offset="100%" stopColor="#00E5FF" />
                  </linearGradient>
                </defs>

                {/* Base Track Arc */}
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={`${arcLength} ${circumference}`}
                  transform="rotate(150 110 110)"
                />

                {/* Illuminated Dynamic Arc */}
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke={isUploadStage ? 'url(#speedArcUpload)' : 'url(#speedArcDownload)'}
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={`${activeDash} ${circumference}`}
                  transform="rotate(150 110 110)"
                />

                {/* 25 Calibrated Tick Marks */}
                {gaugeTicks.map((tk) => (
                  <line
                    key={tk.i}
                    x1={tk.x1}
                    y1={tk.y1}
                    x2={tk.x2}
                    y2={tk.y2}
                    stroke={
                      tk.lit
                        ? isUploadStage
                          ? '#A78BFA'
                          : '#00E5FF'
                        : tk.isMajor
                          ? 'rgba(255,255,255,0.28)'
                          : 'rgba(255,255,255,0.12)'
                    }
                    strokeWidth={tk.isMajor ? 2 : 1.2}
                    strokeLinecap="round"
                  />
                ))}

                {/* Animated Sweeping Needle */}
                <g transform={`rotate(${needleAngleDeg} 110 110)`}>
                  <line
                    x1="110"
                    y1="62"
                    x2="110"
                    y2="33"
                    stroke={isUploadStage ? '#A78BFA' : '#00E5FF'}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    opacity={clampedMbps > 0 || isRunning ? 0.95 : 0.35}
                  />
                  <circle
                    cx="110"
                    cy="33"
                    r="3.5"
                    fill={isUploadStage ? '#A78BFA' : '#00E5FF'}
                    opacity={clampedMbps > 0 || isRunning ? 1 : 0.4}
                  />
                </g>

                {/* Center Telemetry Hub Plate */}
                <circle
                  cx="110"
                  cy="110"
                  r="48"
                  fill="#090D16"
                  stroke={isRunning ? (isUploadStage ? 'rgba(167,139,250,0.35)' : 'rgba(0,229,255,0.35)') : 'rgba(255,255,255,0.09)'}
                  strokeWidth="1.5"
                />
              </svg>

              {/* Center Live Digital Telemetry */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                    isUploadStage
                      ? 'text-[#A78BFA]'
                      : isRunning
                        ? 'text-[#00E5FF]'
                        : 'text-slate-400'
                  }`}
                >
                  {stage === 'idle'
                    ? 'Ready to Test'
                    : stage === 'ping'
                      ? 'Measuring Ping'
                      : stage === 'download'
                        ? 'Downloading'
                        : stage === 'upload'
                          ? 'Uploading'
                          : 'Peak Download'}
                </span>
                <div className="mt-1 font-mono text-4xl font-bold text-white tabular-nums tracking-tight">
                  {clampedMbps > 0 ? clampedMbps.toFixed(1) : '--'}
                </div>
                <span className="text-xs font-medium text-slate-400">Mbps</span>
              </div>

              {/* Scale Endpoint Labels */}
              <div className="absolute bottom-3 left-7 font-mono text-[10px] text-slate-500">0</div>
              <div className="absolute bottom-3 right-5 font-mono text-[10px] text-slate-500">
                {SCALE_MARKS[SCALE_MARKS.length - 1]}+
              </div>
            </div>

            {/* 3 Easiest 1-Tap Quick Modes */}
            <div
              className="grid grid-cols-3 gap-1.5 w-full max-w-xs rounded-xl border border-white/[0.08] bg-[#090D16] p-1"
              role="group"
              aria-label="Speed check mode"
            >
              {EASY_PRESETS.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => applyEasyPreset(preset.id)}
                    className={`rounded-lg py-1.5 px-2 text-center transition-colors disabled:opacity-60 ${
                      active
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/40'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight">{preset.label}</div>
                    <div className="text-[10px] opacity-75">{preset.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Primary Giant CTA */}
            <div className="w-full max-w-xs flex items-center gap-2">
              <button
                type="button"
                disabled={isRunning}
                onClick={runLiveSpeedCheck}
                className="relative overflow-hidden inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-5 py-2.5 text-sm font-bold text-[#0A0E17] hover:brightness-110 disabled:opacity-75 transition-all shadow-[0_0_24px_rgba(0,229,255,0.18)]"
              >
                {isRunning ? (
                  <Activity className="h-4 w-4 animate-pulse" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                <span>
                  {isRunning
                    ? `Testing ${stage}... (${progress}%)`
                    : stage === 'complete'
                      ? 'Test Again (1 Tap)'
                      : 'Tap to Test Speed'}
                </span>
              </button>

              {isRunning && (
                <button
                  type="button"
                  onClick={stopTest}
                  aria-label="Stop speed test"
                  className="inline-flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#090D16] text-slate-200 hover:border-rose-400/50 hover:text-rose-300"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              )}
            </div>
          </div>

          {/* Right Stage: Live Waveform, Route Control, & 4 Telemetry Cards */}
          <div className="lg:col-span-7 space-y-5">
            {/* Route Target Dropdown + Live Endpoint */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="speed-route-target"
                  className="block text-xs font-medium text-slate-400 mb-1.5"
                >
                  What Are We Testing?
                </label>
                <select
                  id="speed-route-target"
                  value={routeTarget}
                  onChange={(e) => setRouteTarget(e.target.value as 'active' | 'direct')}
                  className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-medium text-white focus:border-[#00E5FF]/60 focus:outline-none"
                >
                  <option value="active">
                    {isProtected
                      ? `VPN Route (${selectedServer.flag} ${selectedServer.city} · ${securitySettings.protocol})`
                      : `Selected Node (${selectedServer.flag} ${selectedServer.city})`}
                  </option>
                  <option value="direct">Direct Local Wi-Fi / ISP Speed</option>
                </select>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#090D16] px-4 py-2.5 flex flex-col justify-center">
                <span className="text-[11px] text-slate-400">Active Endpoint</span>
                <span className="font-mono text-xs font-medium text-white truncate mt-0.5">
                  {isProtected
                    ? `${selectedServer.flag} ${selectedServer.city} · ${selectedServer.maskedIp}`
                    : `Direct · ${realIpInfo?.detectedIp || 'Detecting...'}`}
                </span>
              </div>
            </div>

            {testError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                {testError}
              </div>
            )}

            {/* Real-Time Streaming Waveform Visualizer */}
            <div className="rounded-xl border border-white/[0.08] bg-[#090D16] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                  <Zap
                    className={`h-3.5 w-3.5 ${
                      isUploadStage ? 'text-[#A78BFA]' : 'text-[#00E5FF]'
                    }`}
                  />
                  <span>
                    {stage === 'idle'
                      ? 'Live Throughput Waveform'
                      : isUploadStage
                        ? 'Upload Burst Stream'
                        : stage === 'download'
                          ? 'Download Stream Curve'
                          : stage === 'ping'
                            ? 'Probing Route Latency...'
                            : 'Completed Stream Profile'}
                  </span>
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {waveSamples.length > 0
                    ? `${waveSamples[waveSamples.length - 1].mbps} Mbps live`
                    : 'Waiting for test'}
                </span>
              </div>

              <div className="h-16 w-full overflow-hidden rounded-lg bg-[#070B12] border border-white/[0.05] px-1">
                <svg className="h-full w-full" viewBox="0 0 320 60" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="waveAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={isUploadStage ? '#A78BFA' : '#00E5FF'}
                        stopOpacity="0.35"
                      />
                      <stop
                        offset="100%"
                        stopColor={isUploadStage ? '#A78BFA' : '#00E5FF'}
                        stopOpacity="0.02"
                      />
                    </linearGradient>
                  </defs>

                  <line
                    x1="0"
                    y1="30"
                    x2="320"
                    y2="30"
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 4"
                  />

                  {waveformGeometry.line ? (
                    <>
                      <polygon points={waveformGeometry.area} fill="url(#waveAreaGrad)" />
                      <polyline
                        fill="none"
                        stroke={isUploadStage ? '#A78BFA' : '#00E5FF'}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={waveformGeometry.line}
                      />
                      <circle
                        cx={waveformGeometry.lastX}
                        cy={waveformGeometry.lastY}
                        r="3.2"
                        fill={isUploadStage ? '#A78BFA' : '#00E5FF'}
                      />
                    </>
                  ) : (
                    <line
                      x1="0"
                      y1="48"
                      x2="320"
                      y2="48"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="1.5"
                    />
                  )}
                </svg>
              </div>
            </div>

            {/* 4 Primary Telemetry Readouts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/[0.08] rounded-xl border border-white/[0.08] overflow-hidden">
              <div
                className={`bg-[#090D16] p-4 transition-colors ${
                  stage === 'ping' ? 'ring-1 ring-inset ring-[#00E5FF]/50' : ''
                }`}
              >
                <div className="text-xs text-slate-400">Ping (Delay)</div>
                <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                  {pingResult !== null ? pingResult : '--'}{' '}
                  <span className="text-xs font-normal text-slate-400">ms</span>
                </div>
              </div>
              <div
                className={`bg-[#090D16] p-4 transition-colors ${
                  stage === 'ping' ? 'ring-1 ring-inset ring-[#00E5FF]/35' : ''
                }`}
              >
                <div className="text-xs text-slate-400">Stability (Jitter)</div>
                <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                  {jitterResult !== null ? jitterResult : '--'}{' '}
                  <span className="text-xs font-normal text-slate-400">ms</span>
                </div>
              </div>
              <div
                className={`bg-[#090D16] p-4 transition-colors ${
                  stage === 'download' ? 'ring-1 ring-inset ring-[#00E5FF]/60' : ''
                }`}
              >
                <div className="flex items-center gap-1 text-xs text-slate-400">
                  <ArrowDown className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>Download</span>
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#00E5FF] tabular-nums">
                  {downloadResult !== null ? downloadResult : '--'}{' '}
                  <span className="text-xs font-normal text-slate-400">Mbps</span>
                </div>
              </div>
              <div
                className={`bg-[#090D16] p-4 transition-colors ${
                  stage === 'upload' ? 'ring-1 ring-inset ring-[#A78BFA]/60' : ''
                }`}
              >
                <div className="flex items-center gap-1 text-xs text-slate-400">
                  <ArrowUp className="h-3.5 w-3.5 text-[#A78BFA]" />
                  <span>Upload</span>
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#A78BFA] tabular-nums">
                  {uploadResult !== null ? uploadResult : '--'}{' '}
                  <span className="text-xs font-normal text-slate-400">Mbps</span>
                </div>
              </div>
            </div>

            {/* Arrow-Sign Expandable Menu for Custom Sliders & Toggles */}
            <div className="rounded-xl border border-white/[0.08] bg-[#090D16] overflow-hidden">
              <button
                type="button"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((prev) => !prev)}
                className="flex w-full min-h-[44px] items-center justify-between px-4 py-3 text-left text-xs font-medium text-slate-200 hover:bg-white/[0.03]"
              >
                <span className="inline-flex items-center gap-2">
                  <Sliders className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>Custom Payload &amp; Sampling Sliders (Optional)</span>
                </span>
                {advancedOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {advancedOpen && (
                <div className="border-t border-white/[0.07] p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-2">
                        <label htmlFor="payload-slider" className="text-slate-300">
                          Payload Size
                        </label>
                        <span className="font-mono text-[#00E5FF] tabular-nums">
                          {(payloadSizeKb / 1024).toFixed(1)} MB
                        </span>
                      </div>
                      <input
                        id="payload-slider"
                        type="range"
                        min={512}
                        max={4096}
                        step={512}
                        value={payloadSizeKb}
                        onChange={(e) => setPayloadSizeKb(Number(e.target.value))}
                        className="zeno-slider w-full"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-2">
                        <label htmlFor="ping-rounds-slider" className="text-slate-300">
                          Ping Sampling Rounds
                        </label>
                        <span className="font-mono text-[#00E5FF] tabular-nums">
                          {pingRounds} pings
                        </span>
                      </div>
                      <input
                        id="ping-rounds-slider"
                        type="range"
                        min={2}
                        max={8}
                        step={1}
                        value={pingRounds}
                        onChange={(e) => setPingRounds(Number(e.target.value))}
                        className="zeno-slider w-full"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                    <span className="text-xs text-slate-300">
                      Auto-save results to cloud history
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoSaveHistory}
                      aria-label="Auto-save speed check results"
                      onClick={() => setAutoSaveHistory((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                        autoSaveHistory
                          ? 'border-[#00E5FF]/60 bg-[#00E5FF]'
                          : 'border-white/15 bg-[#0E1420]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                          autoSaveHistory
                            ? 'translate-x-6 bg-[#090D16]'
                            : 'translate-x-1 bg-slate-400'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Celebratory Plain-English Verdict Banner on Completion */}
        {stage === 'complete' && speedVerdict && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/[0.07] px-5 py-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/40 bg-[#090D16] font-display text-xl font-bold text-[#00E5FF]">
                {speedVerdict.grade}
              </div>
              <div className="min-w-0">
                <div className={`text-sm font-semibold ${speedVerdict.colorClass}`}>
                  {speedVerdict.headline}
                </div>
                <p className="mt-0.5 text-xs text-slate-300">
                  {streamingReady && gamingReady
                    ? 'Everything runs smoothly — 4K video, voice/video calls, and fast downloads.'
                    : streamingReady
                      ? 'Great for 4K streaming and downloads. Pick a closer node if you play competitive games.'
                      : 'Tip: Connecting to the nearest Free or Pro server usually boosts speed right away.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#090D16] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('servers')}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#090D16] px-3 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/15 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Pick Closer Country</span>
              </button>
            </div>
          </motion.div>
        )}
      </section>

      {/* Experience Readiness Strip */}
      <section className="rounded-2xl border border-white/[0.07] bg-[#0E1420] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] overflow-hidden">
        <div className="p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-[#00E5FF]">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">4K UHD Streaming</div>
            <div className="text-xs text-slate-400 mt-0.5">
              {downloadResult === null
                ? 'Run test to verify ≥25 Mbps'
                : streamingReady
                  ? 'Optimal · Smooth 4K playback'
                  : 'Best suited for 1080p HD'}
            </div>
          </div>
        </div>

        <div className="p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-[#A78BFA]">
            <Gamepad2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Low-Latency Gaming</div>
            <div className="text-xs text-slate-400 mt-0.5">
              {pingResult === null
                ? 'Run test to verify ≤65 ms'
                : gamingReady
                  ? 'Optimal · Low jitter response'
                  : 'Switch to Fast / Gaming node'}
            </div>
          </div>
        </div>

        <div className="p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-[#00E5FF]">
            <Video className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Encrypted Video Calls</div>
            <div className="text-xs text-slate-400 mt-0.5">
              {uploadResult === null
                ? 'Run test to verify ≥5 Mbps up'
                : videoCallReady
                  ? 'Optimal · Clear HD conferencing'
                  : 'Bandwidth constrained'}
            </div>
          </div>
        </div>
      </section>

      {/* Saved Speed History */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[#00E5FF]" />
            <h3 className="font-display text-base font-semibold text-white">
              Recent Speed Check History
            </h3>
          </div>
          {!isSignedInVerified && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="text-xs font-medium text-[#00E5FF] hover:underline"
            >
              Sign in to save history
            </button>
          )}
        </div>

        {speedLogs.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">
            {isSignedInVerified
              ? 'No saved runs yet. Tap "Tap to Test Speed" above to benchmark your route.'
              : 'Sign in with a verified account to save speed benchmarks across your devices.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.08] text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Route &amp; IP</th>
                  <th className="px-4 py-3 font-medium text-right">Ping</th>
                  <th className="px-4 py-3 font-medium text-right">Jitter</th>
                  <th className="px-4 py-3 font-medium text-right">Download</th>
                  <th className="px-5 py-3 font-medium text-right">Upload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
                {speedLogs.slice(0, 10).map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-sans text-slate-200">
                      <span className="font-medium">{log.serverCode}</span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="font-mono text-slate-400">{log.detectedIp}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-200">{log.pingMs} ms</td>
                    <td className="px-4 py-3 text-right text-slate-400">{log.jitterMs} ms</td>
                    <td className="px-4 py-3 text-right text-[#00E5FF]">{log.downloadMbps} Mbps</td>
                    <td className="px-5 py-3 text-right text-[#A78BFA]">{log.uploadMbps} Mbps</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
