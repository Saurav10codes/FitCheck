import { useEffect, useState } from 'react';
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

const PHOTO_TIPS = ['Full length, head to feet', 'Facing the camera', 'Just you in the photo', 'Plain background, good light', 'Fitted clothes'];

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function Onboarding({ session, waiting }: { session?: Session; waiting: number }) {
  return (
    <main className="onboarding">
      <header>
        <h1>FitCheck</h1>
        <p className="muted">Try on across stores, decide in one place.</p>
      </header>
      {session ? <PhotoStep session={session} waiting={waiting} /> : <ConsentStep />}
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
      <p className="fine">
        Your photo stays on this device. FitCheck sends it to Clothsy AI only to make try-ons, and Clothsy deletes uploads
        within 90 days. Finished previews are saved so reopening them is free.
      </p>
      <button type="button" className="primary" disabled={!allChecked || busy} onClick={submit}>
        {busy ? 'Setting up…' : 'Continue'}
      </button>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function PhotoStep({ session, waiting }: { session: Session; waiting: number }) {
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
      <h2>Add your photo</h2>
      <ul className="tips">
        {PHOTO_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
      {preview && <img className="photo-preview" src={preview} alt="Your photo" />}
      <label className="file">
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => choose(e.target.files?.[0])} />
        <span>{file ? 'Choose a different photo' : 'Choose a photo'}</span>
      </label>
      <button type="button" className="primary" disabled={!file || busy} onClick={save}>
        {busy ? 'Saving…' : 'Use this photo'}
      </button>
      {waiting > 0 && (
        <p className="muted">
          {waiting === 1 ? '1 item renders' : `${waiting} items render`} as soon as your photo is in.
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
