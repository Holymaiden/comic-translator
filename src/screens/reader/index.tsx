import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { useCSSVariable } from 'uniwind';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { HIDE_ADS_SCRIPT, isAdUrl } from '@/features/translator/ads';
import { OVERLAY_SCRIPT } from '@/features/translator/overlay-script';
import { usePageTranslation } from '@/features/translator/use-page-translation';
import { hostOf, seriesKey } from '@/features/translator/url';
import { quotaDay, useSettings } from '@/stores/settings';

import { TranslationBar } from './translation-bar';

export function ReaderScreen({ url }: { url: string }) {
  const insets = useSafeAreaInsets();
  const accent = useCSSVariable('--color-accent') as string;
  const webView = useRef<WebView<object>>(null);
  const [page, setPage] = useState({ url, canGoBack: false });
  const [failed, setFailed] = useState(false);
  const autoHosts = useSettings((s) => s.autoHosts);
  const toggleAutoHost = useSettings((s) => s.toggleAutoHost);
  const addRecent = useSettings((s) => s.addRecent);
  const engine = useSettings((s) => s.engine);
  const dailyBudget = useSettings((s) => s.dailyBudget);
  const usage = useSettings((s) => s.usage);
  const left = Math.max(0, dailyBudget - (usage.day === quotaDay() ? usage.count : 0));
  const host = hostOf(page.url);
  const auto = autoHosts.includes(host);
  // Reading ahead costs quota, so only on sites set to translate automatically.
  const { status, start, reset, onMessage, toggleOriginal } = usePageTranslation(webView, auto);

  // Every new address, including in-page navigation that never fires a load event. It does not wait
  // for the page to finish loading: with ads, that event can come very late or never.
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => void start(), 800);
    return () => clearTimeout(timer);
  }, [auto, page.url, start]);

  // Braces matter: the persisted store's setter returns a promise, which is not a cleanup function.
  useEffect(() => {
    addRecent(page.url);
  }, [addRecent, page.url]);

  const goBack = useCallback(() => {
    if (page.canGoBack) webView.current?.goBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [page.canGoBack]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!page.canGoBack) return false;
      webView.current?.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [page.canGoBack]);

  const onNavigation = (navigation: WebViewNavigation) => {
    // A new address means the old queue belongs to another page.
    if (navigation.url.split('#')[0] !== page.url.split('#')[0]) reset();
    setPage({ url: navigation.url, canGoBack: navigation.canGoBack });
  };

  return (
    <View className="flex-1 bg-paper" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center px-1">
        <IconButton icon="back" label="Kembali" onPress={goBack} />
        <Text className="flex-1 text-base font-semibold text-ink" numberOfLines={1}>
          {host}
        </Text>
        <IconButton icon="reload" label="Muat ulang" onPress={() => webView.current?.reload()} />
        <IconButton icon="settings" label="Pengaturan" onPress={() => router.push({ pathname: '/settings', params: { series: seriesKey(page.url) } })} />
      </View>

      {/* The type argument works around react-native-webview 14 resolving its props to never. */}
      <WebView<object>
        ref={webView}
        source={{ uri: url }}
        injectedJavaScript={HIDE_ADS_SCRIPT + OVERLAY_SCRIPT}
        onMessage={onMessage}
        onNavigationStateChange={onNavigation}
        onLoadStart={() => setFailed(false)}
        onLoadEnd={() => {
          webView.current?.injectJavaScript(OVERLAY_SCRIPT);
        }}
        onError={() => setFailed(true)}
        // Pages may only navigate to web addresses; popups are dropped. The whitelist stays open because
        // the library hands anything outside it to other apps, which lets ads launch them.
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(request) => /^(https?|about):/i.test(request.url) && !isAdUrl(request.url)}
        setSupportMultipleWindows
        onOpenWindow={() => {}}
        sharedCookiesEnabled
        startInLoadingState
        renderLoading={() => (
          <View className="absolute inset-0 items-center justify-center bg-paper">
            <ActivityIndicator size="large" color={accent} accessibilityLabel="Memuat halaman" />
          </View>
        )}
        renderError={() => <View className="absolute inset-0 bg-paper" />}
      />

      <View className="gap-1 border-t border-line/30 bg-surface px-4 pt-3" style={{ paddingBottom: insets.bottom + 4 }}>
        {failed ? (
          <View className="gap-2">
            <Text className="text-sm text-danger">Halaman gagal dimuat. Periksa alamat dan koneksi internet.</Text>
            <Button label="Muat ulang" variant="secondary" onPress={() => webView.current?.reload()} />
          </View>
        ) : (
          <TranslationBar status={status} onStart={() => void start()} onRedo={() => void start(true)} onStop={reset} onToggle={toggleOriginal} />
        )}
        <View className="min-h-12 flex-row items-center gap-3">
          <Text className="flex-1 text-sm text-muted" numberOfLines={1}>
            {engine !== 'offline' ? `Sisa hari ini: ${left}` : 'Diterjemahkan di HP'}
          </Text>
          <Text className="text-sm text-ink">Otomatis</Text>
          <Switch
            accessibilityLabel="Terjemahkan otomatis situs ini"
            value={auto}
            onValueChange={() => toggleAutoHost(host)}
            trackColor={{ true: accent }}
          />
        </View>
      </View>
    </View>
  );
}
