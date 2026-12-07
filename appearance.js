(() => {
  const key = 'muzik-appearance-v1';
  const themes = ['system', 'light', 'dark'];
  const accents = [
    ['system', 'Sistem', '#BD5C35'], ['purple', 'Mor', '#7257E8'],
    ['blue', 'Mavi', '#2563EB'], ['teal', 'Turkuaz', '#00838F'],
    ['green', 'Yeşil', '#2E7D32'], ['mint', 'Mint', '#00866B'],
    ['orange', 'Turuncu', '#BD5C35'], ['amber', 'Amber', '#976300'],
    ['red', 'Kırmızı', '#C62828'], ['pink', 'Pembe', '#B51B68'],
    ['rose', 'Gül kurusu', '#92576A'], ['gray', 'Sade gri', '#59616F']
  ];
  const defaults = { mode: 'light', accent: 'orange', custom: null, black: false };
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const hexPattern = /^[0-9a-f]{6}$/i;
  const normalizeHex = value => String(value || '').trim().replace(/^#/, '').toUpperCase();

  function load() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
    const hex = normalizeHex(saved?.custom);
    return {
      mode: themes.includes(saved?.mode) ? saved.mode : defaults.mode,
      accent: accents.some(([id]) => id === saved?.accent) ? saved.accent : defaults.accent,
      custom: hexPattern.test(hex) ? '#' + hex : null,
      black: saved?.black === true
    };
  }

  const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  const toHex = channels => '#' + channels.map(channel => channel.toString(16).padStart(2, '0')).join('');
  function luminance(color) {
    return rgb(color).map(channel => {
      const x = channel / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  }
  function contrast(a, b) {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function readable(seed, background) {
    if (contrast(seed, background) >= 4.5) return seed;
    const toward = contrast('#ffffff', background) > contrast('#000000', background) ? 255 : 0;
    const channels = rgb(seed);
    for (let i = 1; i <= 100; i++) {
      const adjusted = toHex(channels.map(channel => Math.round(channel + (toward - channel) * (i / 100))));
      if (contrast(adjusted, background) >= 4.5) return adjusted;
    }
    return toward ? '#ffffff' : '#000000';
  }

  let state = load();
  let render = () => {};
  const id = name => document.getElementById(name);

  function apply() {
    const dark = state.mode === 'dark' || (state.mode === 'system' && systemDark.matches);
    const seed = state.custom || accents.find(([name]) => name === state.accent)[2];
    const face = dark ? '#30302c' : '#ece8df';
    const accent = readable(seed, face);
    const ink = contrast('#ffffff', accent) >= contrast('#000000', accent) ? '#ffffff' : '#000000';
    const channels = rgb(accent).join(', ');
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.amoled = String(dark && state.black);
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--on-accent', ink);
    root.style.setProperty('--accent-glow', `rgba(${channels}, .24)`);
    root.style.setProperty('--accent-wash', `rgba(${channels}, .10)`);
    root.style.setProperty('--card-border-active', `rgba(${channels}, .45)`);
    document.querySelector('meta[name="theme-color"]').content = dark ? (state.black ? '#000000' : '#141413') : '#f8f6f2';
    render();
  }

  function change(values) {
    state = { ...state, ...values };
    try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
    apply();
  }

  apply();
  if (systemDark.addEventListener) systemDark.addEventListener('change', apply);
  else systemDark.addListener(apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) { state = load(); apply(); }
  });

  document.addEventListener('DOMContentLoaded', () => {
    const dialog = id('appearanceDialog');
    const modeButtons = [...dialog.querySelectorAll('[data-appearance-mode]')];
    const palette = id('appearancePresets');
    const amoled = id('appearanceBlack');
    const editor = id('appearanceCustomEditor');
    const hex = id('appearanceHex');
    const picker = id('appearancePicker');
    const submit = id('appearanceApply');
    const customToggle = id('appearanceCustomToggle');

    for (const [value, name, seed] of accents) {
      const button = document.createElement('button');
      const swatch = document.createElement('span');
      button.type = 'button';
      button.className = 'appearance-choice';
      button.dataset.appearanceAccent = value;
      swatch.className = 'appearance-swatch';
      swatch.style.backgroundColor = seed;
      swatch.setAttribute('aria-hidden', 'true');
      button.append(swatch, name);
      button.addEventListener('click', () => change({ accent: value, custom: null }));
      palette.append(button);
    }

    render = () => {
      for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.appearanceMode === state.mode));
      for (const button of palette.children) button.setAttribute('aria-pressed', String(!state.custom && button.dataset.appearanceAccent === state.accent));
      customToggle.textContent = state.custom ? `Özel renk ${state.custom} · Değiştir` : 'Kendi rengini seç';
      amoled.checked = state.black;
    };

    const editCustom = (visible, focusHex = true) => {
      editor.hidden = !visible;
      customToggle.setAttribute('aria-expanded', String(visible));
      if (visible) {
        hex.value = normalizeHex(state.custom || accents.find(([name]) => name === state.accent)[2]);
        picker.value = '#' + hex.value;
        submit.disabled = false;
        if (focusHex) hex.focus();
      }
    };

    id('appearanceOpen').addEventListener('click', () => dialog.showModal());
    id('appearanceClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => editCustom(false));
    for (const button of modeButtons) button.addEventListener('click', () => change({ mode: button.dataset.appearanceMode }));
    amoled.addEventListener('change', () => change({ black: amoled.checked }));
    id('appearanceReset').addEventListener('click', () => { change({ ...defaults, mode: 'system', accent: 'system' }); editCustom(false); });
    customToggle.addEventListener('click', () => editCustom(editor.hidden));
    id('appearanceCancel').addEventListener('click', () => { editCustom(false); customToggle.focus(); });
    hex.addEventListener('input', () => {
      const value = normalizeHex(hex.value);
      submit.disabled = !hexPattern.test(value);
      if (!submit.disabled) picker.value = '#' + value;
    });
    picker.addEventListener('input', () => { hex.value = normalizeHex(picker.value); submit.disabled = false; });
    editor.addEventListener('submit', event => {
      event.preventDefault();
      const value = normalizeHex(hex.value);
      if (!hexPattern.test(value)) return;
      change({ custom: '#' + value });
      editCustom(false);
      customToggle.focus();
    });
    render();
  });
})();
