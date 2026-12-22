import { useEffect, useState } from 'react';
import { Wordmark } from '@/components/Logo';
import { api } from '@/lib/api';
import { normalizeToJpeg } from '@/lib/image';
import { blobToDataUrl, type Session, storage } from '@/lib/storage';

const CONSENTS = [
  { id: 'adult', text: "I'm 18 or older." },
  { id: 'ownPhoto', text: "The photo I add is of me, or I have that person's permission to use it." },
  {
    id: 'aiPreview',
    text: 'I understand try-ons are AI-generated previews: fit, colour and drape may differ from the real garment.',
  },
] as const;

/** What really happens to the photo (see CLAUDE.md "Secrets and data" and the Groq rules). */
const PHOTO_HANDLING = [
  "It stays on this device. FitCheck's server keeps only an ID for it.",
  'It goes to Clothsy AI only to make try-ons. Clothsy deletes uploads within 90 days.',
  "It's never sent to the AI that writes decision cards.",
  'Finished try-ons are saved, so reopening them is free.',
];

const PHOTO_TIPS = ['Full length, head to feet', 'Facing the camera', 'Just you in the photo', 'Plain background, good light', 'Fitted clothes'];

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function Onboarding({ session, waiting }: { session?: Session; waiting: number }) {
  const step = session ? 2 : 1;
  return (
    <main className="onboarding">
      <header>
        <h1>
          <Wordmark />
        </h1>
        <p className="muted">Try on across stores, decide in one place.</p>
      </header>
      <ol className="steps" aria-label="Setup steps">
        <li className={step > 1 ? 'done' : 'current'} aria-current={step === 1 ? 'step' : undefined}>
          <span className="dot">{step > 1 ? '✓' : '1'}</span> Consent
        </li>
        <li className={step === 2 ? 'current' : ''} aria-current={step === 2 ? 'step' : undefined}>
          <span className="dot">2</span> Your photo
        </li>
      </ol>
      {waiting > 0 && (
        <p className="waiting" role="status">
          {waiting === 1 ? '1 try-on is' : `${waiting} try-ons are`} waiting for your photo.
        </p>
      )}
      {session ? <PhotoStep session={session} /> : <ConsentStep />}
    </main>
  );
}

function ConsentStep() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const allChecked = CONSENTS.every(({ id }) => checked[id]);

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const { installId, token } = await api.install();
      await storage.setSession({ installId, token });
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <section className="step">
      <h2>Before your first try-on</h2>
      {CONSENTS.map(({ id, text }) => (
        <label key={id} className="check">
          <input type="checkbox" checked={!!checked[id]} onChange={(e) => setChecked({ ...checked, [id]: e.target.checked })} />
          <span>{text}</span>
        </label>
      ))}
      <div className="trust">
        <p className="trust-title">How your photo is handled</p>
        <ul>
          {PHOTO_HANDLING.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
      <button type="button" className="primary" disabled={!allChecked || busy} onClick={submit}>
        {busy ? 'Setting up…' : 'Continue'}
      </button>
      {!allChecked && <p className="hint">Tick all three to continue.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function PhotoStep({ session }: { session: Session }) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const choose = (next?: File) => {
    setError(undefined);
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : undefined);
  };

  const save = async () => {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      // Re-encoding drops EXIF, GPS location included, before the photo leaves the device.
      const { blob } = await normalizeToJpeg(file).catch(() => {
        throw new Error("Chrome can't read that file. Use a JPEG or PNG photo.");
      });
      const { personHash } = await api.uploadPerson(session.token, blob);
      await storage.setPerson({ personHash, photo: await blobToDataUrl(blob) });
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <section className="step">
      <h2>Add a full-length photo of you</h2>
      <div className="photo-picker">
        {/* The whole frame opens the file chooser; once chosen it shows the photo. */}
        <label className={preview ? 'photo-frame chosen' : 'photo-frame'}>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => choose(e.target.files?.[0])} />
          {preview ? (
            <>
              <img src={preview} alt="Your photo" />
              <span className="change">Change</span>
            </>
          ) : (
            <span className="placeholder">
              <span className="plus" aria-hidden="true">
                +
              </span>
              Choose a photo
            </span>
          )}
        </label>
        <div className="photo-tips">
          <p className="trust-title">Works best</p>
          <ul>
            {PHOTO_TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="hint">Location data in the photo is removed before upload.</p>
      <button type="button" className="primary" disabled={!file || busy} onClick={save}>
        {busy ? 'Uploading your photo…' : 'Use this photo'}
      </button>
      {!file && <p className="hint">Choose a photo to continue.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
