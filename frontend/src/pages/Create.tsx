import { useCurrentAccount } from "@mysten/dapp-kit-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { openConnectModal } from "../components/ConnectButton.tsx";
import { IconArrow, IconCheck, IconLock, IconUpload } from "../components/Icons.tsx";
import { PassArt } from "../components/PassArt.tsx";
import { useToast } from "../components/Toast.tsx";
import { useProtocolStats } from "../hooks/data.ts";
import { LAUNCH_STEPS, useLaunch } from "../hooks/useLaunch.ts";
import { CATEGORIES } from "../lib/config.ts";
import { friendlyError } from "../lib/errors.ts";
import { bpsToPercent, formatBytes, formatSui, parseSui } from "../lib/format.ts";
import { EMPTY_FORM, FIELD_STEP, validateLaunch, type FormErrors, type LaunchForm } from "../lib/launchForm.ts";

const STEPS = ["The work", "Media", "Economics", "Launch"];

export function Create() {
  const account = useCurrentAccount();
  const stats = useProtocolStats();
  const toast = useToast();
  const { launch, progress, detail } = useLaunch();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<LaunchForm>(EMPTY_FORM);
  const [cover, setCover] = useState<File | null>(null);
  const [content, setContent] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [launching, setLaunching] = useState(false);
  const [launchedId, setLaunchedId] = useState<string | null>(null);

  const coverUrl = useMemo(() => (cover ? URL.createObjectURL(cover) : null), [cover]);
  useEffect(() => () => void (coverUrl && URL.revokeObjectURL(coverUrl)), [coverUrl]);

  const set = <K extends keyof LaunchForm>(key: K, value: LaunchForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const feeBps = stats.data?.feeBps ?? 250;
  const price = form.free ? 0n : (parseSui(form.price) ?? 0n);
  const perPass = price - (price * BigInt(feeBps)) / 10_000n;
  const supply = Number(form.supply) || 0;

  const next = () => {
    const { errors: all } = validateLaunch(form, { cover, content });
    const here = Object.fromEntries(
      Object.entries(all).filter(([field]) => FIELD_STEP[field as keyof FormErrors] === step),
    );
    setErrors(here);
    if (Object.keys(here).length === 0) setStep((s) => s + 1);
  };

  const submit = async () => {
    if (!account) return openConnectModal();
    const { errors: all, input } = validateLaunch(form, { cover, content });
    if (!input) {
      setErrors(all);
      setStep(Math.min(...Object.keys(all).map((f) => FIELD_STEP[f as keyof FormErrors])));
      return;
    }
    setLaunching(true);
    try {
      setLaunchedId(await launch(input, cover!, content!));
    } catch (error) {
      toast(friendlyError(error), "error");
    } finally {
      setLaunching(false);
    }
  };

  if (launchedId) {
    return (
      <div className="container page">
        <motion.div className="launched" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="launched-art">
            {coverUrl ? <img src={coverUrl} alt="" /> : <PassArt seed={launchedId} />}
          </div>
          <span className="eyebrow">Live on Sui</span>
          <h1 className="page-title">
            <span className="serif accent">{form.title}</span> is out.
          </h1>
          <p className="muted page-lead">
            Encrypted, stored on Walrus and open for collectors. Share the link. Every pass sold pays you directly.
          </p>
          <div className="hero-ctas" style={{ justifyContent: "center" }}>
            <Link className="btn btn-primary btn-lg" to={`/drop/${launchedId}`}>
              View your drop <IconArrow size={18} />
            </Link>
            <Link className="btn btn-lg" to="/studio">
              Open studio
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Launch a drop</span>
        <h1 className="page-title">
          Release it <span className="serif">your way</span>
        </h1>
      </header>

      <div className="wizard">
        <div className="wizard-main">
          <ol className="stepper">
            {STEPS.map((label, i) => (
              <li key={label} data-state={i === step ? "active" : i < step ? "done" : "todo"}>
                <button onClick={() => i < step && !launching && setStep(i)} disabled={i > step || launching}>
                  <span className="stepper-n">{i < step ? <IconCheck size={14} /> : i + 1}</span>
                  <span className="stepper-label">{label}</span>
                </button>
              </li>
            ))}
          </ol>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="wizard-step"
            >
              {step === 0 && (
                <>
                  <Field label="Title" error={errors.title} count={`${form.title.length}/80`}>
                    <input className="input" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Lagos Nights (Deluxe)" maxLength={80} autoFocus />
                  </Field>
                  <Field label="Artist" error={errors.artist}>
                    <input className="input" value={form.artist} onChange={(e) => set("artist", e.target.value)} placeholder="Your name or alias" maxLength={60} />
                  </Field>
                  <Field label="Category" group>
                    <div className="chips">
                      {CATEGORIES.map((c, i) => (
                        <button key={c} type="button" className="chip" aria-pressed={form.category === i} onClick={() => set("category", i)}>
                          {c}
                        </button>
                      ))}
                    </div>
                  </Field>
                  <Field label="Story" hint="What is it, and why should fans own it?" error={errors.description} count={`${form.description.length}/1000`}>
                    <textarea className="textarea" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={1000} placeholder="Recorded over three nights in Surulere…" />
                  </Field>
                </>
              )}

              {step === 1 && (
                <>
                  <Field label="Cover art" hint="Public. This is what everyone sees, on PULSAR and in wallets." error={errors.cover}>
                    <Dropzone accept="image/*" file={cover} onFile={(f) => { setCover(f); setErrors((e) => ({ ...e, cover: undefined })); }} preview={coverUrl}>
                      <IconUpload size={26} />
                      <strong>Drop an image</strong>
                      <span className="dim">PNG, JPG, GIF or WebP, up to 10 MB</span>
                    </Dropzone>
                  </Field>
                  <Field label="The work" hint="Private. Encrypted in your browser before it leaves your device." error={errors.content}>
                    <Dropzone accept="audio/*,video/*,image/*,application/pdf,text/*" file={content} onFile={(f) => { setContent(f); setErrors((e) => ({ ...e, content: undefined })); }}>
                      <IconLock size={26} />
                      <strong>{content ? content.name : "Drop the file collectors unlock"}</strong>
                      <span className="dim">{content ? `${content.type || "file"} · ${formatBytes(content.size)}` : "Audio, video, image, PDF or text, up to 10 MB"}</span>
                    </Dropzone>
                  </Field>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="toggle-row panel inset">
                    <div>
                      <strong>Free drop</strong>
                      <p className="dim" style={{ fontSize: 14 }}>Great for building a list of true fans.</p>
                    </div>
                    <button type="button" role="switch" aria-checked={form.free} className="switch" onClick={() => set("free", !form.free)} aria-label="Free drop" />
                  </div>
                  {!form.free && (
                    <Field label="Price per pass" error={errors.price}>
                      <div className="input-affix">
                        <input className="input" inputMode="decimal" value={form.price} onChange={(e) => set("price", e.target.value)} />
                        <span>SUI</span>
                      </div>
                    </Field>
                  )}
                  <div className="field-grid">
                    <Field label="Supply" error={errors.supply}>
                      <input className="input" inputMode="numeric" value={form.supply} onChange={(e) => set("supply", e.target.value)} />
                    </Field>
                    <Field label="Per-wallet limit" hint="0 = unlimited" error={errors.perWallet}>
                      <input className="input" inputMode="numeric" value={form.perWallet} onChange={(e) => set("perWallet", e.target.value)} />
                    </Field>
                  </div>
                  <Field label="Resale royalty" hint="Paid to you whenever a pass is resold on a royalty-honouring marketplace." error={errors.royalty}>
                    <div className="input-affix">
                      <input className="input" inputMode="decimal" value={form.royalty} onChange={(e) => set("royalty", e.target.value)} />
                      <span>%</span>
                    </div>
                  </Field>
                  <div className="toggle-row">
                    <strong>Schedule the opening</strong>
                    <button type="button" role="switch" aria-checked={form.scheduled} className="switch" onClick={() => set("scheduled", !form.scheduled)} aria-label="Schedule" />
                  </div>
                  {form.scheduled && (
                    <Field label="Opens at" error={errors.startsAt}>
                      <input className="input" type="datetime-local" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
                    </Field>
                  )}
                  <div className="toggle-row">
                    <strong>Close the drop at a set time</strong>
                    <button type="button" role="switch" aria-checked={form.hasEnd} className="switch" onClick={() => set("hasEnd", !form.hasEnd)} aria-label="End time" />
                  </div>
                  {form.hasEnd && (
                    <Field label="Closes at" error={errors.endsAt}>
                      <input className="input" type="datetime-local" value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
                    </Field>
                  )}
                </>
              )}

              {step === 3 && (
                <div className="launch-steps">
                  <p className="muted">
                    Launching takes two wallet confirmations: one to create the drop, one to publish it once the work is
                    encrypted and stored.
                  </p>
                  <ol className="timeline">
                    {LAUNCH_STEPS.map((s) => (
                      <li key={s.id} data-state={progress[s.id]}>
                        <span className="timeline-dot">
                          {progress[s.id] === "done" ? <IconCheck size={14} /> : progress[s.id] === "active" ? <span className="spinner" /> : null}
                        </span>
                        <span>
                          {s.label}
                          {progress[s.id] === "active" && detail && <span className="dim mono"> · {detail}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="wizard-nav">
            {step > 0 && (
              <button className="btn btn-ghost" onClick={() => setStep((s) => s - 1)} disabled={launching}>
                Back
              </button>
            )}
            <span style={{ flex: 1 }} />
            {step < 3 ? (
              <button className="btn btn-primary" onClick={next}>
                Continue <IconArrow size={16} />
              </button>
            ) : (
              <button className="btn btn-primary btn-lg" onClick={submit} disabled={launching}>
                {launching ? (
                  <>
                    <span className="spinner" /> Launching…
                  </>
                ) : account ? (
                  "Launch drop"
                ) : (
                  "Sign in to launch"
                )}
              </button>
            )}
          </div>
        </div>

        <aside className="wizard-preview">
          <span className="eyebrow">Preview</span>
          <div className="drop-card" style={{ marginTop: 16 }}>
            <div className="drop-card-media">
              {coverUrl ? <img src={coverUrl} alt="" /> : <PassArt seed={form.title || "pulsar"} />}
            </div>
            <div className="drop-card-body">
              <div className="drop-card-title">{form.title || "Untitled drop"}</div>
              <div className="drop-card-artist">{form.artist || "Your name"}</div>
              <div className="drop-card-meta">
                <strong>{form.free ? "Free" : `${formatSui(price)} SUI`}</strong>
                <span>0 / {supply || "—"} collected</span>
              </div>
            </div>
          </div>
          <dl className="earnings">
            <div>
              <dt>You earn per pass</dt>
              <dd>{formatSui(perPass)} SUI</dd>
            </div>
            <div>
              <dt>If it sells out</dt>
              <dd className="accent">{formatSui(perPass * BigInt(supply || 0), 2)} SUI</dd>
            </div>
            <div>
              <dt>Protocol fee</dt>
              <dd>{bpsToPercent(feeBps)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  error,
  count,
  group,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  count?: string;
  /** Render as a labelled group (for chips) instead of wrapping one input. */
  group?: boolean;
  children: ReactNode;
}) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="field" {...(group ? { role: "group", "aria-label": label } : {})}>
      <span className="field-label">
        {label}
        {count && <span className="dim">{count}</span>}
      </span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </Tag>
  );
}

function Dropzone({
  accept,
  file,
  onFile,
  preview,
  children,
}: {
  accept: string;
  file: File | null;
  onFile: (file: File) => void;
  preview?: string | null;
  children: ReactNode;
}) {
  const [active, setActive] = useState(false);
  return (
    <div
      className="dropzone"
      data-active={active}
      data-filled={!!file}
      onDragOver={(e) => {
        e.preventDefault();
        setActive(true);
      }}
      onDragLeave={() => setActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setActive(false);
        const dropped = e.dataTransfer.files[0];
        if (dropped) onFile(dropped);
      }}
    >
      {preview && <img className="dropzone-preview" src={preview} alt="" />}
      <div className="dropzone-inner">{children}</div>
      <input type="file" accept={accept} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
    </div>
  );
}
