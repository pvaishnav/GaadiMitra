/*
 * Bridge to the Android / iOS app (Capacitor). In a normal browser this file does nothing.
 * Inside the app it adds what a browser cannot do reliably:
 *   - background location while a mechanic drives to a job or a rider delivers (foreground service on Android)
 *   - push notifications (Firebase) with tap-to-open deep links
 *   - the phone's own speech recognition and voice (Android WebView has no Web Speech API)
 *   - the Android back button, status bar colour, haptics
 */
(() => {
  'use strict';
  const C = window.Capacitor;
  const isNative = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  const plug = (n) => (isNative && C.Plugins && C.Plugins[n]) || null;
  const N = { isNative, platform: isNative ? C.getPlatform() : 'web', pushToken: null };

  // ------------------------------------------------------------- speech ----
  N.canListen = () => !!plug('SpeechRecognition');
  N.listen = async (lang) => {
    const SR = plug('SpeechRecognition');
    try {
      const perm = await SR.requestPermissions();
      if (perm && perm.speechRecognition && perm.speechRecognition !== 'granted') return { error: 'not-allowed' };
      const language = lang === 'en' ? 'en-IN' : 'hi-IN';
      if (N.platform === 'ios') {
        // iOS reports results as it hears them: keep the latest and stop after a short pause
        let last = ''; let timer = null;
        const done = new Promise((resolve) => {
          SR.addListener('partialResults', (d) => {
            if (d && d.matches && d.matches[0]) last = d.matches[0];
            clearTimeout(timer); timer = setTimeout(() => resolve(), 1400);
          });
          setTimeout(resolve, 10000);
        });
        await SR.start({ language, maxResults: 1, partialResults: true, popup: false });
        await done;
        await SR.stop().catch(() => {}); await SR.removeAllListeners().catch(() => {});
        return last ? { text: last, confidence: 0.8, provider: 'device' } : { error: 'no-speech' };
      }
      const r = await SR.start({ language, maxResults: 1, partialResults: false, popup: false });
      const text = r && r.matches && r.matches[0];
      return text ? { text, confidence: 0.8, provider: 'device' } : { error: 'no-speech' };
    } catch (e) {
      return { error: /permission|denied/i.test(String(e && e.message)) ? 'not-allowed' : 'no-speech' };
    }
  };
  N.stopListening = () => { const SR = plug('SpeechRecognition'); if (SR) SR.stop().catch(() => {}); };

  N.canSpeak = () => !!plug('TextToSpeech');
  N.speak = (text, lang, rate) => plug('TextToSpeech').speak({ text, lang: lang === 'en' ? 'en-IN' : 'hi-IN', rate: rate || 1, pitch: 1, volume: 1, category: 'playback' }).catch(() => {});
  N.stopSpeaking = () => { const T = plug('TextToSpeech'); if (T) T.stop().catch(() => {}); };

  // ------------------------------------------------------------ location ----
  N.getLoc = async () => {
    const G = plug('Geolocation');
    if (!G) return null;
    try {
      await G.requestPermissions();
      const p = await G.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
      return { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
    } catch (e) { return null; }
  };
  /** Watch the location; with background=true it keeps going when the app is closed (shows a notification). Returns a stop function. */
  N.watch = async (onPos, { background, message } = {}) => {
    const BG = plug('BackgroundGeolocation');
    if (background && BG) {
      const id = await BG.addWatcher({ backgroundTitle: 'Gaadi Mitra', backgroundMessage: message || 'Sharing your live location for this job', requestPermissions: true, stale: false, distanceFilter: 20 },
        (loc, err) => {
          if (err) { if (err.code === 'NOT_AUTHORIZED' && window.confirm('Location is off for Gaadi Mitra. Open settings?')) BG.openSettings(); return; }
          if (loc) onPos({ lat: loc.latitude, lng: loc.longitude, acc: loc.accuracy });
        });
      return () => BG.removeWatcher({ id });
    }
    const G = plug('Geolocation');
    if (!G) return null;
    await G.requestPermissions().catch(() => {});
    const id = await G.watchPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 }, (pos) => {
      if (pos) onPos({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy });
    });
    return () => G.clearWatch({ id });
  };

  // ---------------------------------------------------------------- push ----
  let pushDone = false;
  /** After sign-out: the next person to sign in on this phone must register it again. */
  N.resetPush = () => { pushDone = false; N.pushToken = null; };
  let pushListening = false; let pushLang = 'hi'; // listeners are added once per app run, even if several people sign in on this phone
  N.registerPush = async (lang) => {
    const FM = plug('FirebaseMessaging');
    if (!FM || pushDone) return;
    pushDone = true; pushLang = lang || pushLang;
    try {
      if (N.platform === 'android') {
        await FM.createChannel({ id: 'jobs', name: 'New jobs and deliveries', importance: 5, sound: 'default', vibration: true }).catch(() => {});
        await FM.createChannel({ id: 'updates', name: 'Job and order updates', importance: 4 }).catch(() => {});
      }
      const perm = await FM.requestPermissions();
      if (perm.receive !== 'granted') return;
      const { token } = await FM.getToken();
      N.pushToken = token;
      await fetch('/api/devices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, platform: N.platform, lang: pushLang }) });
      if (pushListening) return;
      pushListening = true;
      FM.addListener('tokenReceived', (e) => {
        N.pushToken = e.token;
        if (pushDone) fetch('/api/devices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: e.token, platform: N.platform, lang: pushLang }) });
      });
      FM.addListener('notificationActionPerformed', (e) => {
        const url = e && e.notification && e.notification.data && e.notification.data.url;
        if (url && /^#\/[\w/-]+$/.test(url)) location.hash = url; // only our own screens
      });
      FM.addListener('notificationReceived', (e) => {
        window.dispatchEvent(new CustomEvent('gm:push', { detail: e.notification }));
        const H = plug('Haptics'); if (H) H.vibrate({ duration: 300 }).catch(() => {});
      });
    } catch (e) { pushDone = false; }
  };

  // ------------------------------------------------------------- app shell ----
  if (isNative) {
    document.documentElement.classList.add('native', 'native-' + N.platform);
    const App = plug('App');
    if (App) {
      App.addListener('backButton', () => {
        const sheet = document.querySelector('.sheet:not([hidden])');
        if (sheet) { const b = sheet.querySelector('.sheet-back'); if (b) b.click(); else sheet.hidden = true; return; }
        if (location.hash && location.hash !== '#') history.back(); else App.exitApp();
      });
    }
    const SB = plug('StatusBar');
    if (SB) { SB.setBackgroundColor({ color: '#ffffff' }).catch(() => {}); SB.setStyle({ style: 'LIGHT' }).catch(() => {}); }
    const SS = plug('SplashScreen');
    if (SS) window.addEventListener('load', () => SS.hide().catch(() => {}));
  }
  window.GMNative = N;
})();
