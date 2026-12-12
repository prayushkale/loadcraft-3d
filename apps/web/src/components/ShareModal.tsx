import { Check, Copy, Crown, ExternalLink, Link, LoaderCircle, QrCode, Share2, Smartphone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buildSharedPlanPayload, encodePlanToHash, type ShareablePlanState } from '../store/shareCodec';
import { isSaasMonetizationEnabled, selectIsPro, usePlannerStore } from '../store/usePlannerStore';
import { copyToClipboard, postJson } from './api';
import { QR_MAX_BYTES, encodeQr, qrToSvgPath } from './qr';
import { useStudio } from './studioContext';
import { parseShareResponse } from './studioLogic';
import { Button, FieldLabel, Modal, Notice } from './ui';

const LONG_LINK_CHARS = 8000;

function CopyRow({ label, value, testId }: { label: string; value: string; testId: string }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex">
        <input
          readOnly
          value={value}
          aria-label={label}
          onFocus={(e) => e.currentTarget.select()}
          className="lc-num h-8 min-w-0 flex-1 rounded-l-[4px] border border-r-0 border-[var(--lc-border)] bg-[var(--lc-bg-panel)] px-2 text-base text-[var(--lc-ink-primary)] focus:border-[var(--lc-accent)] focus:outline-none sm:text-[11.5px]"
        />
        <Button
          testId={testId}
          variant={copied === 'ok' ? 'secondary' : 'primary'}
          className="rounded-l-none"
          onClick={async () => {
            const ok = await copyToClipboard(value);
            setCopied(ok ? 'ok' : 'fail');
            window.setTimeout(() => setCopied('idle'), 2000);
          }}
        >
          {copied === 'ok' ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
          <span aria-live="polite">{copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Select & copy' : 'Copy'}</span>
        </Button>
      </div>
    </div>
  );
}

function QrBlock({ text }: { text: string }) {
  const code = useMemo(() => {
    if (new TextEncoder().encode(text).length > QR_MAX_BYTES) return null;
    try {
      return encodeQr(text);
    } catch {
      return null;
    }
  }, [text]);

  if (!code) {
    return (
      <div className="flex h-[168px] w-[168px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[4px] border border-dashed border-[var(--lc-border-strong)] p-3 text-center text-[10.5px] text-[var(--lc-ink-muted)]" data-testid="share-qr-fallback">
        <QrCode size={20} aria-hidden />
        Plan link is too long for a QR code. Create a short link to get a scannable code.
      </div>
    );
  }
  const dim = code.size + 8;
  return (
    <svg
      data-testid="share-qr"
      viewBox={`0 0 ${dim} ${dim}`}
      width={168}
      height={168}
      role="img"
      aria-label="QR code for the warehouse view link"
      shapeRendering="crispEdges"
      className="shrink-0 rounded-[4px] border border-[var(--lc-border)]"
    >
      <rect width={dim} height={dim} fill="#ffffff" />
      <path d={qrToSvgPath(code, 4)} fill="#11161C" />
    </svg>
  );
}

type ShortState = { status: 'idle' } | { status: 'loading' } | { status: 'ok'; url: string } | { status: 'error'; message: string };

export function ShareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openModal } = useStudio();
  const container = usePlannerStore((s) => s.container);
  const items = usePlannerStore((s) => s.items);
  const options = usePlannerStore((s) => s.options);
  const meta = usePlannerStore((s) => s.shipmentMeta);
  const licenseKey = usePlannerStore((s) => s.license.key);
  const isPro = usePlannerStore(selectIsPro);
  const saasMode = isSaasMonetizationEnabled();
  const [short, setShort] = useState<ShortState>({ status: 'idle' });

  const planState = useMemo<ShareablePlanState>(
    () => ({ title: meta.title, container, items, options, shipmentMeta: meta }),
    [meta, container, items, options],
  );
  const hash = useMemo(() => {
    if (!open) return '';
    try {
      return encodePlanToHash(planState);
    } catch {
      return '';
    }
  }, [open, planState]);

  useEffect(() => setShort({ status: 'idle' }), [planState]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const studioLink = `${origin}/${hash}`;
  const viewerPath = `/view/local${hash}`;
  const viewerLink = `${origin}${viewerPath}`;
  const shortUrl = short.status === 'ok' ? short.url : null;

  const createShortLink = async () => {
    setShort({ status: 'loading' });
    const res = await postJson('/api/shares', {
      title: meta.title || container.name,
      payload: buildSharedPlanPayload(planState),
      ...(licenseKey ? { licenseKey } : {}),
    });
    const parsed = res.ok ? parseShareResponse(res.body) : null;
    if (parsed) {
      setShort({ status: 'ok', url: parsed.url });
    } else if (res.status === 0) {
      setShort({ status: 'error', message: "Couldn't reach the share server. The instant link above works offline." });
    } else if (res.status === 503 || res.status === 404) {
      setShort({ status: 'error', message: 'Short links require the optional Cloudflare Worker + D1 backend. Use the instant link above (works offline).' });
    } else {
      const msg = typeof res.body === 'object' && res.body !== null ? (res.body as Record<string, unknown>).message : null;
      setShort({ status: 'error', message: typeof msg === 'string' ? msg : `Short link failed (HTTP ${res.status}).` });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      testId="share-modal"
      icon={<Share2 size={15} className="text-[var(--lc-accent)]" aria-hidden />}
      title="Share 3D load plan"
      description="Anyone with the link opens this exact plan — no login. The instant link stores the whole plan inside the URL; nothing is uploaded."
    >
      {!hash ? (
        <Notice tone="danger">This plan could not be encoded into a link.</Notice>
      ) : (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="grid min-w-0 flex-1 content-start gap-3">
            <CopyRow label="Instant link (editable studio)" value={studioLink} testId="copy-share-link-btn" />
            <CopyRow label="Warehouse viewer link (read-only)" value={shortUrl ?? viewerLink} testId="copy-viewer-link-btn" />
            {hash.length > LONG_LINK_CHARS ? (
              <Notice tone="warn">This link is {hash.length.toLocaleString('en-US')} characters. Some chat apps truncate long URLs — a short link is safer.</Notice>
            ) : null}

            <div className="rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] p-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--lc-ink-primary)]">
                <Link size={13} aria-hidden /> Short link <span className="text-[var(--lc-ink-muted)]">/view/…</span>
              </div>
              {isPro || !saasMode ? (
                <>
                  <Button size="sm" variant="secondary" testId="create-short-link-btn" disabled={short.status === 'loading' || short.status === 'ok'} onClick={() => void createShortLink()}>
                    {short.status === 'loading' ? <LoaderCircle size={13} className="animate-spin" aria-hidden /> : <Link size={13} aria-hidden />}
                    {short.status === 'ok' ? 'Short link created' : 'Create short link'}
                  </Button>
                  {short.status === 'error' ? (
                    <p role="alert" className="mt-1.5 text-[11px] text-[var(--lc-warn)]">
                      {short.message}
                    </p>
                  ) : null}
                  {short.status === 'ok' ? <p className="lc-num mt-1.5 break-all text-[11px] text-[var(--lc-safe)]" data-testid="short-link-url">{short.url}</p> : null}
                </>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--lc-ink-secondary)]">
                  <span>Short cloud links (30 days to 1 year) come with paid plans.</span>
                  <Button size="xs" variant="secondary" onClick={() => openModal('upgrade')}>
                    <Crown size={11} aria-hidden /> Unlock
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <QrBlock text={shortUrl ?? viewerLink} />
            <a
              href={shortUrl ?? viewerPath}
              target="_blank"
              rel="noopener"
              data-testid="open-mobile-view-btn"
              className="inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] px-3 text-xs font-medium text-[var(--lc-ink-primary)] hover:border-[var(--lc-border-strong)]"
            >
              <Smartphone size={13} aria-hidden /> Open Mobile Warehouse View
              <ExternalLink size={11} aria-hidden className="text-[var(--lc-ink-muted)]" />
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}
