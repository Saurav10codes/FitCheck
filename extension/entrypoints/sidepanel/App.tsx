import type { MeResponse } from '@fitcheck/shared/contract';
import { useEffect, useRef, useState } from 'react';
import { api, isUnknownInstall } from '@/lib/api';
import { refreshBadge, startBackgroundPolling } from '@/lib/badge';
import { fetchCard } from '@/lib/cards-flow';
import { flowDeps } from '@/lib/flow-deps';
import { resetLocalData } from '@/lib/reset';
import { MAX_PINS, type Person, type RailItem, type Session, storage } from '@/lib/storage';
import { needsFreshResultUrl, pollItem, runTryOn } from '@/lib/tryon-flow';
import { Onboarding } from './Onboarding';
import { Rail } from './Rail';

const POLL_INTERVAL_MS = 2_500;

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [session, setSession] = useState<Session>();
  const [person, setPerson] = useState<Person>();
  const [items, setItems] = useState<RailItem[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [me, setMe] = useState<MeResponse>();
  const polling = useRef(false);
  const cardBusy = useRef(false);
  const cardWaitUntil = useRef(0);
  const [cardTick, setCardTick] = useState(0);

  // Mirror chrome.storage: the background writes items, onboarding writes the session and photo.
  useEffect(() => {
    const load = async () => {
      const [nextSession, nextPerson, nextItems, nextPins] = await Promise.all([
        storage.getSession(),
        storage.getPerson(),
        storage.listItems(),
        storage.getPins(),
      ]);
      setSession(nextSession);
      setPerson(nextPerson);
      setItems(nextItems);
      setPins(nextPins);
      setLoaded(true);
    };
    void load();
    const onChanged = (_changes: unknown, area: string) => {
      if (area === 'local') void load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);

  // Mode (mock or live) and live try-ons left. Re-read when the panel regains focus (the server may have
  // restarted in another mode) and whenever another try-on finishes (it used up quota).
  const finished = items.filter((item) => item.status === 'success').length;
  useEffect(() => {
    if (!session) return;
    const refresh = () => void api.me(session.token).then(setMe, () => setMe(undefined));
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [session, finished]);

  // Poll rendering items and refresh result links about to expire. The API coalesces polls per job.
  useEffect(() => {
    const tick = async () => {
      if (polling.current) return;
      polling.current = true;
      try {
        const now = Date.now();
        for (const item of await storage.listItems()) {
          if (item.status === 'pending' || needsFreshResultUrl(item, now)) await pollItem(flowDeps, item);
        }
      } finally {
        polling.current = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  // Results shown in the open panel count as seen, which clears them from the toolbar badge.
  useEffect(() => {
    if (document.visibilityState !== 'visible') return;
    const unseen = items.filter((item) => item.status === 'success' && !item.seen);
    void Promise.all(unseen.map((item) => storage.saveItem({ ...item, seen: true }))).then(refreshBadge);
  }, [items]);

  // Decision Cards, one at a time while try-ons render. Groq's free tier allows ~7,000 input tokens
  // a minute (a card with its photo uses ~2,300), so rate limits wait and retry instead of failing.
  useEffect(() => {
    if (!session || cardBusy.current || Date.now() < cardWaitUntil.current) return;
    const next = items.find(
      (item) => (item.status === 'pending' || item.status === 'success') && !item.card && !item.cardFailed && item.product.snippets,
    );
    if (!next) return;
    cardBusy.current = true;
    void fetchCard(api, session, next)
      .then(({ retryAfterSeconds }) => {
        if (!retryAfterSeconds) return;
        cardWaitUntil.current = Date.now() + retryAfterSeconds * 1000;
        setTimeout(() => setCardTick((tick) => tick + 1), retryAfterSeconds * 1000 + 100);
      })
      .finally(() => {
        cardBusy.current = false;
        setCardTick((tick) => tick + 1);
      });
  }, [items, session, cardTick]);

  // Items added before onboarding finished render as soon as the photo is in.
  const onboarded = !!session && !!person;
  useEffect(() => {
    if (!onboarded) return;
    void storage.listItems().then((all) => {
      for (const item of all) {
        if (item.status === 'needs-photo') void runTryOn(flowDeps, item.product, item.imageUrl);
      }
    });
  }, [onboarded]);

  const start = (item: RailItem, imageUrl = item.imageUrl) =>
    void runTryOn(flowDeps, item.product, imageUrl).then(startBackgroundPolling);
  const unpin = (garmentKey: string) => storage.setPins(pins.filter((key) => key !== garmentKey));

  if (!loaded) return null;
  if (!session || !person) {
    return <Onboarding session={session} waiting={items.filter((item) => item.status === 'needs-photo').length} />;
  }
  return (
    <Rail
      items={items}
      pins={pins}
      person={person}
      me={me}
      onRetry={(item) => start(item)}
      onCheckAgain={(item) => void storage.saveItem({ ...item, status: 'pending', addedAt: Date.now(), errorCode: undefined })}
      onUseImage={async (item, imageUrl) => {
        if (imageUrl === item.imageUrl) return;
        await storage.removeItem(item.garmentKey);
        await unpin(item.garmentKey);
        start(item, imageUrl);
      }}
      onTogglePin={(item) =>
        void (pins.includes(item.garmentKey)
          ? unpin(item.garmentKey)
          : pins.length < MAX_PINS && storage.setPins([...pins, item.garmentKey]))
      }
      onCompare={() => void browser.tabs.create({ url: browser.runtime.getURL('/compare.html') })}
      onRemove={async (item) => {
        await storage.removeItem(item.garmentKey);
        await unpin(item.garmentKey);
      }}
      onChangePhoto={() => void storage.removePerson()}
      onDeleteData={async () => {
        const sure = window.confirm(
          'Delete your photo, try-ons and decision cards from FitCheck? This removes them from our server and this browser.',
        );
        if (!sure) return;
        try {
          await api.deleteMe(session.token);
        } catch (error) {
          // Unknown install: the server holds nothing for it, so only this browser's copy is left to clear.
          if (!isUnknownInstall(error)) {
            window.alert(`Couldn't delete your data: ${error instanceof Error ? error.message : String(error)}`);
            return;
          }
        }
        await resetLocalData();
      }}
      onRedeem={async (code) => {
        const { liveRemaining } = await api.redeem(session.token, code);
        setMe((current) => (current ? { ...current, liveRemaining } : current));
      }}
    />
  );
}
