import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Upload, RefreshCw, Share2, Download, ArrowLeft, AlertTriangle } from "lucide-react";
import { analyzePlate, type PlateRating } from "@/lib/analyze-plate.functions";
import { submitHeckle } from "@/lib/heckle.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PL8R8 — The Critic" },
      { name: "description", content: "Snap a plate. Get savaged." },
    ],
  }),
  component: PlateRateApp,
});

const DEFAULT_ACCENT = "#c6ff2e";
type Stage = "idle" | "analyzing" | "result" | "error" | "share";

function PlateRateApp() {
  const analyze = useServerFn(analyzePlate);
  const [stage, setStage] = useState<Stage>("idle");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [rating, setRating] = useState<PlateRating | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const accent = rating?.tier.accent ?? DEFAULT_ACCENT;

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const dataUrl = await fileToDataUrl(file, 1280);
    setImageUrl(dataUrl);
    setStage("analyzing");
    setErrorMsg("");
    try {
      const res = await analyze({ data: { imageDataUrl: dataUrl } });
      if (!res.ok) { setErrorMsg(res.error); setStage("error"); return; }
      setRating(res);
      setStage("result");
    } catch (e: any) {
      setErrorMsg(e?.message || "SERVICE DOWN.");
      setStage("error");
    }
  };

  const reset = () => {
    setStage("idle"); setImageUrl(null); setRating(null); setErrorMsg("");
  };

  return (
    <main className="min-h-dvh w-full bg-black" style={{ ["--tier" as any]: accent } as CSSProperties}>
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-6 sm:max-w-lg">
        <Header onReset={stage !== "idle" ? reset : undefined} />

        <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
        <input ref={galleryInputRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />

        <div className="mt-6 flex-1">
          {stage === "idle" && (
            <IdleScreen
              onCamera={() => cameraInputRef.current?.click()}
              onUpload={() => galleryInputRef.current?.click()}
            />
          )}
          {stage === "analyzing" && imageUrl && <Analyzing imageUrl={imageUrl} />}
          {stage === "result" && rating && imageUrl && (
            <ResultScreen rating={rating} imageUrl={imageUrl} onRetry={reset} onShare={() => setStage("share")} />
          )}
          {stage === "share" && rating && imageUrl && (
            <ShareScreen rating={rating} imageUrl={imageUrl} onBack={() => setStage("result")} onReset={reset} />
          )}
          {stage === "error" && <ErrorScreen message={errorMsg} onRetry={reset} />}
        </div>
      </div>
      <HeckleWidget />
    </main>
  );
}

function HeckleWidget() {
  const heckle = useServerFn(submitHeckle);
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState({ name: "", email: "", comment: "", website: "" });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr("");
    setBusy(true);
    try {
      const res = await heckle({ data: form });
      if (!res.ok) { setErr(res.error); return; }
      setSent(true);
      setTimeout(() => {
        setOpen(false); setSent(false);
        setForm({ name: "", email: "", comment: "", website: "" });
      }, 1200);
    } catch (e: any) {
      setErr(e?.message || "Could not send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="brutal-border fixed bottom-3 right-3 z-40 bg-black px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-white active:translate-y-0.5"
      >
        HECKLE
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 px-4" onClick={() => setOpen(false)}>
          <div
            className="brutal-border-tier brutal-shadow-tier w-full max-w-sm bg-black p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-baseline justify-between">
              <h3 className="font-display text-[22px] font-extrabold uppercase tracking-tight">
                <span className="font-mono text-[11px] text-white/60">// </span>HECKLE THE DEV
              </h3>
              <button onClick={() => setOpen(false)} className="font-mono text-xs font-bold uppercase text-white/70">CLOSE</button>
            </div>

            {sent ? (
              <div className="font-display py-8 text-center text-2xl font-extrabold uppercase tracking-tight text-tier">SENT. CHEERS.</div>
            ) : (
              <form onSubmit={submit} className="flex flex-col gap-3">
                <input
                  required maxLength={80} value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="NAME"
                  className="brutal-border bg-black px-3 py-3 font-mono text-sm uppercase text-white placeholder:text-white/40 focus:outline-none"
                />
                <input
                  required type="email" maxLength={160} value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="EMAIL"
                  className="brutal-border bg-black px-3 py-3 font-mono text-sm uppercase text-white placeholder:text-white/40 focus:outline-none"
                />
                <textarea
                  required rows={4} maxLength={1000} value={form.comment}
                  onChange={(e) => setForm({ ...form, comment: e.target.value })}
                  placeholder="COMMENT"
                  className="brutal-border resize-none bg-black px-3 py-3 font-mono text-sm uppercase text-white placeholder:text-white/40 focus:outline-none"
                />
                {/* Honeypot — hidden from humans, bots fill it */}
                <input
                  type="text" tabIndex={-1} autoComplete="off" value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  aria-hidden="true"
                  style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
                />
                {err && (
                  <div className="font-mono text-[11px] uppercase text-red-400">{err}</div>
                )}
                <p className="font-mono text-[10px] uppercase leading-relaxed text-white/40">
                  Your name &amp; email are used only to reply. Not shared.
                </p>
                <button type="submit" disabled={busy}
                  className="brutal-border-tier brutal-shadow-tier bg-tier px-4 py-3 font-display text-base font-extrabold uppercase tracking-tight text-black active:translate-x-1 active:translate-y-1 active:shadow-none disabled:opacity-50">
                  {busy ? "SENDING…" : "SUBMIT"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Header({ onReset }: { onReset?: () => void }) {
  return (
    <header className="flex items-center justify-between">
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[34px] font-extrabold leading-none tracking-tighter">pl8r8</span>
        <span className="font-mono text-[10px] uppercase text-white/60">/ THE CRITIC</span>
      </div>
      {onReset && (
        <button onClick={onReset}
          className="brutal-border flex items-center gap-1.5 bg-black px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase">
          <RefreshCw className="h-3 w-3" /> NEW
        </button>
      )}
    </header>
  );
}

function IdleScreen({ onCamera, onUpload }: { onCamera: () => void; onUpload: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="brutal-border mt-2 flex items-start gap-2 bg-black/60 px-3 py-2">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-tier" strokeWidth={3} />
        <p className="font-mono text-[10px] uppercase leading-snug text-white/70">
          18+ · Strong language &amp; savage critiques. AI may misjudge food. For laughs, not gospel.
        </p>
      </div>

      <button
        onClick={onCamera}
        className="brutal-border-tier brutal-shadow-tier mt-6 flex aspect-square w-full flex-col items-center justify-center gap-4 bg-tier text-black transition active:translate-x-1 active:translate-y-1 active:shadow-none"
      >
        <Camera className="h-16 w-16" strokeWidth={3} />
        <span className="font-display px-6 text-center text-[40px] font-extrabold uppercase leading-[0.9] tracking-tighter">
          TAP TO<br />SCAN<br />PLATE
        </span>
      </button>

      <button
        onClick={onUpload}
        className="mt-6 inline-flex items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-white/70 underline-offset-4 hover:text-white hover:underline"
      >
        <Upload className="h-3.5 w-3.5" strokeWidth={3} /> OR UPLOAD IMAGE
      </button>

      <p className="mt-4 px-2 text-center font-mono text-[10px] uppercase leading-relaxed text-white/40">
        Your photo is sent to our AI for rating and is not stored.
        Location data (EXIF) is stripped before upload.
      </p>
    </div>
  );
}

function Analyzing({ imageUrl }: { imageUrl: string }) {
  return (
    <div className="flex flex-col items-center">
      <div className="brutal-border relative aspect-square w-full overflow-hidden">
        <img src={imageUrl} alt="" className="h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-black/40" />
        <div className="absolute inset-x-0 top-0 h-1 overflow-hidden">
          <div className="h-full w-1/3 animate-[scan_1.2s_linear_infinite] bg-tier" />
        </div>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <div className="font-display text-5xl font-extrabold uppercase tracking-tighter">JUDGING</div>
            <div className="font-mono mt-2 text-[11px] uppercase text-tier">···· PROCESSING</div>
          </div>
        </div>
      </div>
      <style>{`@keyframes scan { 0% { transform: translateX(-100%); } 100% { transform: translateX(400%); } }`}</style>
    </div>
  );
}

/** Square food frame with a small geometric seal in the bottom-right. */
function FramedPhoto({ rating, imageUrl }: { rating: PlateRating; imageUrl: string }) {
  const accent = rating.tier.accent;
  return (
    // solid black frame (3px), photo sits edge-to-edge inside — no inner white padding
    <div className="relative aspect-square w-full overflow-hidden bg-black" style={{ border: "3px solid #000", outline: "3px solid #fff" }}>
      <img src={imageUrl} alt={rating.dishName} className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute bottom-3 right-3">
        <TierSeal title={rating.tier.title} accent={accent} />
      </div>
    </div>
  );
}

/** Smaller, sharper geometric seal — tier word + score overlaid slightly breaking the edges. */
function TierSeal({ title, accent }: { title: string; accent: string }) {
  const size = 96;
  const fontSize = title.length <= 5 ? 26 : title.length <= 7 ? 20 : 16;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <div
        className="absolute inset-0 rounded-full"
        style={{ background: accent, border: "3px solid #000", boxShadow: "0 0 0 2px #fff" }}
      />
      <div
        className="absolute rounded-full"
        style={{ inset: 8, border: "1.5px dashed rgba(0,0,0,0.55)" }}
      />
      <span
        className="absolute font-display text-stroke-black-sm whitespace-nowrap font-extrabold uppercase tracking-tight text-white"
        style={{ transform: "rotate(-6deg)", fontSize, letterSpacing: "-0.02em", lineHeight: 1 }}
      >
        {title}
      </span>
    </div>
  );
}

function ResultScreen({
  rating, imageUrl, onRetry, onShare,
}: { rating: PlateRating; imageUrl: string; onRetry: () => void; onShare: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <FramedPhoto rating={rating} imageUrl={imageUrl} />

      {/* score + one savage sentence */}
      <div className="brutal-border bg-black">
        <div className="flex items-stretch">
          <div className="flex flex-col items-center justify-center bg-tier px-5 py-3 text-black" style={{ borderRight: "3px solid #fff" }}>
            <span className="font-display text-[44px] font-extrabold leading-none tracking-tighter">{rating.overallScore.toFixed(1)}</span>
            <span className="font-mono text-[9px] font-bold uppercase">/ 10</span>
          </div>
          <div className="flex-1 px-5 py-4">
            <p className="font-display text-[26px] font-extrabold uppercase leading-[1.02] tracking-tight">
              {rating.critique.toUpperCase().replace(/[.!?]+$/, "")}.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button onClick={onRetry}
          className="brutal-border flex items-center justify-center gap-2 bg-black px-4 py-4 font-display text-base font-extrabold uppercase tracking-tight active:translate-y-1">
          <RefreshCw className="h-4 w-4" strokeWidth={3} /> RETRY
        </button>
        <button onClick={onShare}
          className="brutal-border-tier brutal-shadow-tier flex items-center justify-center gap-2 bg-tier px-4 py-4 font-display text-base font-extrabold uppercase tracking-tight text-black active:translate-x-1 active:translate-y-1 active:shadow-none">
          <Share2 className="h-4 w-4" strokeWidth={3} /> SHARE
        </button>
      </div>
    </div>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-10 flex flex-col">
      <div className="brutal-border bg-black p-5" style={{ borderColor: "#ff2d2d" }}>
        <AlertTriangle className="h-10 w-10" style={{ color: "#ff2d2d" }} strokeWidth={3} />
        <h2 className="font-display mt-3 text-5xl font-extrabold uppercase tracking-tighter">REJECTED.</h2>
        <p className="font-mono mt-2 text-xs uppercase text-white/80">{message}</p>
      </div>
      <button onClick={onRetry}
        className="brutal-border mt-4 bg-white px-6 py-4 font-display text-lg font-extrabold uppercase tracking-tight text-black active:translate-y-1">
        TRY AGAIN
      </button>
    </div>
  );
}

function ShareScreen({
  rating, imageUrl, onBack, onReset,
}: { rating: PlateRating; imageUrl: string; onBack: () => void; onReset: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [generating, setGenerating] = useState(true);
  const [pngUrl, setPngUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const url = await renderSquareCard(canvasRef.current!, rating, imageUrl);
      if (!cancelled) { setPngUrl(url); setGenerating(false); }
    })();
    return () => { cancelled = true; };
  }, [rating, imageUrl]);

  const handleDownload = async () => {
    if (!pngUrl) return;
    const filename = `pl8r8-${rating.tier.key}-${rating.overallScore.toFixed(1)}.png`;
    // iOS Safari: downloads go to Files, not Photos. Use the share sheet so the
    // user can pick "Save Image" → straight into the Photos app.
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    if (isIOS) {
      try {
        const blob = await (await fetch(pngUrl)).blob();
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: "pl8r8" });
          return;
        }
      } catch {/* cancelled or unsupported, fall through */}
    }
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = filename;
    a.click();
  };

  const handleShare = async () => {
    if (!pngUrl) return;
    try {
      const blob = await (await fetch(pngUrl)).blob();
      const file = new File([blob], "pl8r8.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file], title: "pl8r8",
          text: `${rating.overallScore.toFixed(1)}/10 · ${rating.tier.title} ${rating.tier.hashtag} #pl8r8`,
        });
      } else { handleDownload(); }
    } catch {/* cancelled */}
  };

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack}
        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-white/70">
        <ArrowLeft className="h-3 w-3" strokeWidth={3} /> BACK
      </button>

      <div className="brutal-border-tier relative mx-auto w-full overflow-hidden bg-black">
        <div className="aspect-square w-full bg-black">
          {pngUrl ? (
            <img src={pngUrl} alt="Share" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center font-mono text-xs uppercase text-white/60">
              RENDERING…
            </div>
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" width={1080} height={1080} />
      </div>

      <div className="font-mono text-center text-[10px] uppercase text-white/50">1080 × 1080 · SQUARE POST</div>

      <div className="grid grid-cols-2 gap-2">
        <button onClick={handleDownload} disabled={generating}
          className="brutal-border flex items-center justify-center gap-2 bg-black px-4 py-4 font-display text-base font-extrabold uppercase tracking-tight disabled:opacity-50 active:translate-y-1">
          <Download className="h-4 w-4" strokeWidth={3} /> SAVE
        </button>
        <button onClick={handleShare} disabled={generating}
          className="brutal-border-tier brutal-shadow-tier flex items-center justify-center gap-2 bg-tier px-4 py-4 font-display text-base font-extrabold uppercase tracking-tight text-black disabled:opacity-50 active:translate-x-1 active:translate-y-1 active:shadow-none">
          <Share2 className="h-4 w-4" strokeWidth={3} /> POST
        </button>
      </div>
      <button onClick={onReset}
        className="brutal-border bg-white px-4 py-3 font-display text-sm font-extrabold uppercase tracking-tight text-black active:translate-y-1">
        SCAN ANOTHER
      </button>
    </div>
  );
}

// ============================== helpers ==============================

async function fileToDataUrl(file: File, maxDim: number): Promise<string> {
  const dataUrl: string = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.drawImage(img, 0, 0, w, h);
  return c.toDataURL("image/jpeg", 0.85);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

// ============================== 1:1 square share card ==============================

async function renderSquareCard(canvas: HTMLCanvasElement, rating: PlateRating, imageUrl: string): Promise<string> {
  const S = 1080;
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  const accent = rating.tier.accent;

  const M = 40; // outer margin

  // ---- full-bleed photo fills the whole square
  const img = await loadImage(imageUrl);
  const cover = coverRect(img.width, img.height, S, S);
  ctx.drawImage(img, cover.x, cover.y, cover.w, cover.h);

  // subtle vignette so overlays read
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(0.35, "rgba(0,0,0,0.0)");
  grad.addColorStop(0.65, "rgba(0,0,0,0.0)");
  grad.addColorStop(1, "rgba(0,0,0,0.75)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // ---- TOP-LEFT: logo + score chip
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "800 56px 'Syne', 'Space Grotesk', sans-serif";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.strokeText("pl8r8", M, M + 50);
  ctx.fillText("pl8r8", M, M + 50);

  // score chip
  const scoreText = `${rating.overallScore.toFixed(1)}/10`;
  ctx.font = "800 44px 'Syne', 'Space Grotesk', sans-serif";
  const scoreW = ctx.measureText(scoreText).width;
  const chipX = M + 190;
  const chipY = M + 6;
  const chipH = 58;
  const chipW = scoreW + 36;
  ctx.fillStyle = accent;
  ctx.fillRect(chipX, chipY, chipW, chipH);
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 4;
  ctx.strokeRect(chipX, chipY, chipW, chipH);
  ctx.fillStyle = "#000";
  ctx.fillText(scoreText, chipX + 18, chipY + 46);

  // ---- BOTTOM-RIGHT: seal with tier word
  const sealR = 90;
  const sx = S - sealR - M - 30;
  // critique box top is computed below; place seal so it overlaps it slightly
  const critiquePad = 28;
  ctx.font = "800 44px 'Syne', 'Space Grotesk', sans-serif";
  const critique = `${rating.critique.toUpperCase().replace(/[.!?]+$/, "")}.`;
  const critiqueLines = wrapLines(ctx, critique, S - M * 2 - critiquePad * 2, 4);
  const lineH = 52;
  const critiqueH = critiqueLines.length * lineH + critiquePad * 2;
  const cyTop = S - M - critiqueH;
  const sy = cyTop - sealR - 16; // seal fully above the critique box

  // seal stack
  ctx.beginPath();
  ctx.arc(sx, sy, sealR + 4, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx, sy, sealR, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#000";
  ctx.beginPath();
  ctx.arc(sx, sy, sealR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(sx, sy, sealR - 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // tier word
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate((-6 * Math.PI) / 180);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tierFont = rating.tier.title.length <= 5 ? 54 : rating.tier.title.length <= 7 ? 42 : 34;
  ctx.font = `800 ${tierFont}px 'Syne', 'Space Grotesk', sans-serif`;
  ctx.lineWidth = 10;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#000";
  ctx.strokeText(rating.tier.title, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillText(rating.tier.title, 0, 0);
  ctx.restore();

  // ---- critique box overlay
  ctx.fillStyle = "#000";
  ctx.fillRect(M, cyTop, S - M * 2, critiqueH);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 5;
  ctx.strokeRect(M, cyTop, S - M * 2, critiqueH);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  ctx.font = "800 44px 'Syne', 'Space Grotesk', sans-serif";
  critiqueLines.forEach((l, i) =>
    ctx.fillText(l, M + critiquePad, cyTop + critiquePad + 38 + i * lineH),
  );

  return canvas.toDataURL("image/png");
}

function wrapLines(
  ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? current + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length === maxLines) break;
    } else {
      current = test;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      while (last.length && ctx.measureText(last + "…").width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = last + "…";
    }
  }
  return lines;
}

function coverRect(iw: number, ih: number, cw: number, ch: number) {
  const r = Math.max(cw / iw, ch / ih);
  const w = iw * r, h = ih * r;
  return { x: (cw - w) / 2, y: (ch - h) / 2, w, h };
}

