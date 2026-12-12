/*
 * Gaadi Mitra: appearance, set before the first paint (loaded in <head>) so a night screen never flashes white.
 * gm_theme: 'auto' (follow the phone, live) | 'light' | 'dark'. gm_bigtext: '1' for larger text.
 * Sets <html data-theme="light|dark"> (the CSS keys its one dark token block on it) and data-text="large".
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var put = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  function apply() {
    var pref = get('gm_theme') || 'auto';
    var dark = pref === 'dark' || (pref !== 'light' && !!(mq && mq.matches));
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    if (get('gm_bigtext') === '1') root.setAttribute('data-text', 'large'); else root.removeAttribute('data-text');
  }
  apply();
  if (mq) {
    var onChange = function () { if ((get('gm_theme') || 'auto') === 'auto') apply(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  window.GMLooks = {
    theme: function () { return get('gm_theme') || 'auto'; },
    big: function () { return get('gm_bigtext') === '1'; },
    set: function (o) {
      if (o && o.theme) put('gm_theme', o.theme);
      if (o && typeof o.big === 'boolean') put('gm_bigtext', o.big ? '1' : '0');
      apply();
    },
  };
}());
