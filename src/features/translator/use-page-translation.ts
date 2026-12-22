import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';

import { FONT_SCALES, TEXT_MODEL, useSettings } from '@/stores/settings';

import { readApiKey } from './api-key';
import { GeminiError } from './gemini';
import { parsePageMessage } from './messages';
import { OVERLAY_SCRIPT } from './overlay-script';
import { OfflineError } from './offline';
import { BudgetError, translateImage } from './translate-image';
import { isAllowedImageUrl, seriesKey } from './url';

export type TranslationStatus = {
  phase: 'idle' | 'working' | 'done';
  done: number;
  failed: number;
  total: number;
  hidden: boolean;
  problem: 'no-key' | 'key' | 'model' | 'quota' | 'budget' | 'offline' | null;
};

const IDLE: TranslationStatus = { phase: 'idle', done: 0, failed: 0, total: 0, hidden: false, problem: null };

type Job = { id: string; url: string; data?: string; userAgent: string; referer: string; ahead: boolean };

/** One sequential queue per web page. Every reset starts a new run that ignores older work. */
export function usePageTranslation(webView: RefObject<WebView<object> | null>, prefetch: boolean) {
  const client = useQueryClient();
  const [status, setStatus] = useState(IDLE);
  const run = useRef({ active: false, busy: false, jobs: [] as Job[], seen: 0, fresh: false, abort: new AbortController() });

  const inject = useCallback(
    (code: string) => webView.current?.injectJavaScript(`window.__ct && window.__ct.${code}; true;`),
    [webView],
  );

  const reset = useCallback(() => {
    run.current.abort.abort();
    run.current = { active: false, busy: false, jobs: [], seen: 0, fresh: false, abort: new AbortController() };
    inject('stop()');
    setStatus(IDLE);
  }, [inject]);

  useEffect(() => () => run.current.abort.abort(), []);

  const pump = useCallback(async () => {
    const current = run.current;
    if (current.busy) return;
    current.busy = true;
    const stale = () => current !== run.current;

    const { engine, sourceLanguage, glossary, seriesGlossaries, fontSize, model, language, spend } = useSettings.getState();
    const ocr = engine === 'gemini' ? undefined : sourceLanguage;
    const apiKey = engine === 'offline' ? '' : await readApiKey();

    for (let job = current.jobs.shift(); job && !stale(); job = current.jobs.shift()) {
      // Everything visible is finished; what follows is silent work for later pages.
      if (job.ahead) setStatus((s) => ({ ...s, phase: 'done' }));
      try {
        const blocks = await translateImage({
          client,
          url: job.url,
          data: job.data,
          context: { referer: job.referer, userAgent: job.userAgent },
          apiKey,
          model: engine === 'hybrid' ? TEXT_MODEL : model,
          language,
          ocr,
          textOnly: engine === 'hybrid',
          // The series list comes first, so it wins over the general one.
          glossary: [seriesGlossaries[seriesKey(job.referer)], glossary].filter(Boolean).join('\n'),
          fresh: current.fresh && !job.ahead,
          spend,
          signal: current.abort.signal,
        });
        if (stale()) return;
        if (job.ahead) continue;
        inject(`setScale(${FONT_SCALES[fontSize]})`);
        inject(`render(${JSON.stringify(job.id)}, ${JSON.stringify(blocks)})`);
        setStatus((s) => ({ ...s, done: s.done + 1 }));
      } catch (error) {
        if (stale()) return;
        const fatal =
          error instanceof BudgetError
            ? 'budget'
            : error instanceof OfflineError
              ? 'offline'
              : error instanceof GeminiError && (error.kind === 'key' || error.kind === 'model' || error.kind === 'quota')
              ? error.kind
              : null;
        if (__DEV__) console.warn('translate failed', error);
        if (job.ahead) {
          // A later page that fails is simply translated when it is opened.
          if (fatal) current.jobs = current.jobs.filter((j) => !j.ahead);
          continue;
        }
        setStatus((s) => ({ ...s, failed: s.failed + 1, problem: fatal ?? s.problem }));
        if (fatal) {
          current.jobs = [];
          current.active = false;
        }
      }
    }

    if (stale()) return;
    current.busy = false;
    setStatus((s) => ({ ...s, phase: 'done' }));
  }, [client, inject]);

  const start = useCallback(async (fresh = false) => {
    reset();
    const current = run.current;
    current.fresh = fresh;
    const ready = useSettings.getState().engine === 'offline' || !!(await readApiKey());
    if (current !== run.current) return;
    if (!ready) return setStatus({ ...IDLE, phase: 'done', problem: 'no-key' });
    current.active = true;
    setStatus({ ...IDLE, phase: 'working' });
    inject('start()');
    // A page without comic-sized images never posts a message.
    setTimeout(() => {
      if (current === run.current && current.seen === 0) setStatus((s) => ({ ...s, phase: 'done' }));
    }, 2500);
  }, [inject, reset]);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const current = run.current;
      const message = current.active ? parsePageMessage(event.nativeEvent.data) : null;
      if (!message) return;

      const ahead = !!message.prefetch;
      const room = ahead ? Infinity : useSettings.getState().maxImagesPerPage - current.seen;
      const jobs = message.images
        .filter((image) => (image.url.startsWith('blob:') ? !!image.data : isAllowedImageUrl(image.url)))
        .slice(0, Math.max(0, room))
        .map((image) => ({ ...image, userAgent: message.userAgent, referer: event.nativeEvent.url, ahead }));
      if (!jobs.length) return;

      // Pictures on screen go before pictures of later pages.
      current.jobs.push(...jobs);
      current.jobs.sort((a, b) => Number(a.ahead) - Number(b.ahead));
      if (!ahead) {
        current.seen += jobs.length;
        setStatus((s) => ({ ...s, phase: 'working', total: s.total + jobs.length }));
      }
      void pump();
    },
    [pump],
  );

  // While translating, keep the page's script running: a document loaded after `start` has none,
  // and images that arrive late are picked up. Repeating `start` skips images already sent.
  const watching = status.phase !== 'idle' && !status.problem;
  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(() => {
      webView.current?.injectJavaScript(OVERLAY_SCRIPT);
      inject('start()');
      // Picks up a size changed in Settings while the page stays open.
      inject(`setScale(${FONT_SCALES[useSettings.getState().fontSize]})`);
      if (prefetch) inject('prefetch()');
    }, 2000);
    return () => clearInterval(timer);
  }, [watching, prefetch, inject, webView]);

  const toggleOriginal = useCallback(() => {
    setStatus((s) => {
      inject(`setVisible(${s.hidden})`);
      return { ...s, hidden: !s.hidden };
    });
  }, [inject]);

  return { status, start, reset, onMessage, toggleOriginal };
}
