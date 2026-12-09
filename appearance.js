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
  const flowPalettes = [
  [
    "pearl",
    "Porselen · Kobalt",
    [
      "#FAFBFE",
      "#FFFFFF",
      "#E7EFFE",
      "#182332",
      "#44536D",
      "#DCE5F3",
      "#1852B8"
    ]
  ],
  [
    "linen",
    "Keten · Tarçın",
    [
      "#FBF8F1",
      "#FFFDF8",
      "#F3E6D2",
      "#33251C",
      "#654C39",
      "#E9DCC8",
      "#8F492B"
    ]
  ],
  [
    "salt",
    "Deniz Tuzu · Petrol",
    [
      "#F5FBFB",
      "#FCFFFF",
      "#DDF1EF",
      "#143239",
      "#3B5E63",
      "#D3EAE6",
      "#11636B"
    ]
  ],
  [
    "sage",
    "Adaçayı · Orman",
    [
      "#F8FAF5",
      "#FBFFF9",
      "#E6EFDD",
      "#213927",
      "#465D48",
      "#DAE6D4",
      "#286240"
    ]
  ],
  [
    "lemon",
    "Limon Kabuğu · Zeytin",
    [
      "#FEFCF0",
      "#FFFDF5",
      "#F7ECC0",
      "#343219",
      "#5C542D",
      "#EDE5C5",
      "#66601C"
    ]
  ],
  [
    "peach",
    "Şeftali · Kiremit",
    [
      "#FFF9F6",
      "#FFFCFA",
      "#FBE5D9",
      "#392720",
      "#6E4B3F",
      "#F1DDD2",
      "#993E27"
    ]
  ],
  [
    "ice",
    "Buz · İndigo",
    [
      "#F8F9FF",
      "#FEFEFF",
      "#E7EAFB",
      "#232743",
      "#4D5475",
      "#E0E5F6",
      "#494DA6"
    ]
  ],
  [
    "berry",
    "Kır Çiçeği · Böğürtlen",
    [
      "#FEF8FC",
      "#FFFCFE",
      "#F3E4F0",
      "#382538",
      "#644A62",
      "#EBDDEA",
      "#853A75"
    ]
  ]
];
  const layouts = [
    { id: 'flow', name: 'Akış', note: 'Açık albüm rafları ve ince menü', light: flowPalettes[0][2] },
    { id: 'standard', name: 'Klasik', note: 'Mevcut düzen' },
    { id: 'paper', name: 'Kâğıt', note: 'Editoryal başlıklar', light: ['#faf6ef','#fffdfa','#f0e2d8','#261d19','#6c534b','#dfcdc0','#a63829'], dark: ['#251c19','#332624','#412e2b','#fff2e8','#d6bfb0','#594039','#ffab92'] },
    { id: 'gallery', name: 'Kapak Galerisi', note: 'Büyük kapaklar', light: ['#f3effa','#fffaff','#e8ddf5','#281d42','#65557c','#ddd2eb','#6038aa'], dark: ['#1c152b','#2a203d','#372b4d','#fbf4ff','#d6c3e9','#524166','#ccaaff'] },
    { id: 'signal', name: 'Gece Sinyali', note: 'Neon çizgiler', light: ['#f4f0fc','#fcf9ff','#e9e2f8','#241d3d','#5e5279','#dbd0ee','#672abc'], dark: ['#131125','#211c38','#302649','#f7f3ff','#c5bbdf','#45405e','#dfc9ff'] },
    { id: 'vinyl', name: 'Plak Odası', note: 'Plak oynatıcı', light: ['#f3ead8','#fff8eb','#eaddc4','#382819','#705037','#d9c29e','#88421f'], dark: ['#2b2118','#372b21','#4a392b','#fff1d7','#dfc3a3','#614a36','#f2b66e'] },
    { id: 'frequency', name: 'Frekans', note: 'Ses masası', light: ['#eff5e8','#fafff3','#dee9d5','#203023','#4a6247','#c3d0ba','#365e22'], dark: ['#141c17','#202a22','#2e3b2f','#eff4e7','#c2d0bd','#495846','#d3f66b'] },
    { id: 'archive', name: 'Cep Arşivi', note: 'Sıkı liste düzeni', light: ['#eef2f4','#faffff','#dfe9ee','#192c36','#506875','#c5d3d9','#185e73'], dark: ['#142129','#21313b','#2b414d','#eefaff','#b9d0de','#425866','#85dbf2'] },
    { id: 'block', name: 'Renk Bloğu', note: 'Keskin köşeler', light: ['#fff5cc','#fffbed','#f4e2ad','#271d26','#5f524e','#9678a5','#6422be'], dark: ['#271c32','#372644','#47304c','#fff3d0','#e3c9e5','#826284','#e7b0ff'] },
    { id: 'thumb', name: 'Tek El', note: 'Oynatıcı en altta', light: ['#ecf4ee','#fafffa','#daeae0','#162c23','#46685b','#bdcec3','#176043'], dark: ['#15271e','#20352a','#2d4838','#f1fff4','#c1dcca','#476452','#8de7ad'] },
    { id: 'focus', name: 'Odak', note: 'Büyük oynatıcı', light: ['#f4efe9','#fffaf3','#e8ded3','#28241f','#635b50','#d8cbb9','#514238'], dark: ['#24211f','#302a26','#40382f','#fff7ed','#d6c9bc','#594d42','#e2cbbc'] },
    { id: 'glass', name: 'Bulut Camı', note: 'Yüzen alt menü', light: ['#e9f5fa','#f8fcff','#d8ebf5','#1b2c44','#496680','#bcd4e4','#21578e'], dark: ['#142134','#23344a','#2e465f','#f0f8ff','#bed3ea','#475e7a','#9edaff'] }
  ];
  const layoutColors = ['--bg', '--surface', '--surface-muted', '--text-main', '--text-sub', '--card-border'];
  const defaults = { mode: 'light', accent: 'layout', custom: null, black: false, layout: 'flow', flowPalette: 'pearl', motion: true };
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
      accent: saved?.accent === 'layout' || accents.some(([id]) => id === saved?.accent) ? saved.accent : defaults.accent,
      custom: hexPattern.test(hex) ? '#' + hex : null,
      black: saved?.black === true,
      layout: layouts.some(({id}) => id === saved?.layout) ? saved.layout : defaults.layout,
      flowPalette: flowPalettes.some(([name]) => name === saved?.flowPalette) ? saved.flowPalette : defaults.flowPalette,
      motion: saved?.motion !== false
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

  function activePalette(dark) {
    const layout = layouts.find(({id}) => id === state.layout);
    if (layout.id === 'flow' && !dark) return flowPalettes.find(([id]) => id === state.flowPalette)[2];
    return dark ? layout.dark : layout.light;
  }

  function accentSeed(palette) {
    return state.custom || (state.accent === 'layout' ? palette?.[6] || '#BD5C35' : accents.find(([name]) => name === state.accent)[2]);
  }

  function apply() {
    const dark = state.mode === 'dark' || (state.mode === 'system' && systemDark.matches);
    const palette = activePalette(dark);
    const seed = accentSeed(palette);
    const face = palette?.[2] || (dark ? '#30302c' : '#ece8df');
    const accent = readable(seed, face);
    const ink = contrast('#ffffff', accent) >= contrast('#000000', accent) ? '#ffffff' : '#000000';
    const channels = rgb(accent).join(', ');
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.amoled = String(dark && state.black);
    root.dataset.layout = state.layout;
    root.dataset.motion = state.motion ? 'on' : 'off';
    for (const [index, property] of layoutColors.entries()) {
      if (palette && !(dark && state.black && index < 2)) root.style.setProperty(property, palette[index]);
      else root.style.removeProperty(property);
    }
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--on-accent', ink);
    root.style.setProperty('--accent-glow', `rgba(${channels}, .24)`);
    root.style.setProperty('--accent-wash', `rgba(${channels}, .10)`);
    root.style.setProperty('--card-border-active', `rgba(${channels}, .45)`);
    document.querySelector('meta[name="theme-color"]').content = dark && state.black ? '#000000' : palette?.[0] || (dark ? '#141413' : '#f8f6f2');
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
    const layoutGrid = id('appearanceLayouts');
    const flowGrid = id('flowPaletteGrid');
    const flowField = id('flowPaletteField');
    const layoutAccent = id('appearanceLayoutAccent');
    const motion = id('appearanceMotion');
    const amoled = id('appearanceBlack');
    const editor = id('appearanceCustomEditor');
    const hex = id('appearanceHex');
    const picker = id('appearancePicker');
    const submit = id('appearanceApply');
    const customToggle = id('appearanceCustomToggle');

    for (const layout of layouts) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'appearance-layout';
      button.dataset.appearanceLayout = layout.id;
      const sample = document.createElement('span');
      sample.className = 'layout-sample';
      sample.setAttribute('aria-hidden', 'true');
      sample.style.setProperty('--sample-paper', layout.light?.[0] || '#f8f6f2');
      sample.style.setProperty('--sample-ink', layout.dark?.[1] || '#1d1d1b');
      sample.style.setProperty('--sample-accent', layout.light?.[6] || '#bd5c35');
      const name = document.createElement('strong');
      name.textContent = layout.name;
      const note = document.createElement('small');
      note.textContent = layout.note;
      button.append(sample, name, note);
      button.addEventListener('click', () => change(state.layout === 'standard' && ['layout','orange'].includes(state.accent) && !state.custom ? { layout: layout.id, accent: 'layout' } : { layout: layout.id }));
      layoutGrid.appendChild(button);
    }

    for (const [value, name, colors] of flowPalettes) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'appearance-choice'; button.dataset.flowPalette = value;
      const swatch = document.createElement('span'); swatch.className = 'appearance-swatch'; swatch.style.backgroundColor = colors[6];
      swatch.setAttribute('aria-hidden','true'); button.append(swatch, name);
      button.addEventListener('click', () => change({ layout:'flow', mode:'light', flowPalette:value, accent:'layout', custom:null }));
      flowGrid.append(button);
    }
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
      for (const button of layoutGrid.children) button.setAttribute('aria-pressed', String(button.dataset.appearanceLayout === state.layout));
      layoutAccent.setAttribute('aria-pressed', String(!state.custom && state.accent === 'layout'));
      customToggle.textContent = state.custom ? `Özel renk ${state.custom} · Değiştir` : 'Kendi rengini seç';
      flowField.hidden = state.layout !== 'flow';
      for (const button of flowGrid.children) button.setAttribute('aria-pressed', String(root.dataset.theme === 'light' && state.flowPalette === button.dataset.flowPalette));
      amoled.checked = state.black;
      motion.checked = state.motion;
    };

    const editCustom = (visible, focusHex = true) => {
      editor.hidden = !visible;
      customToggle.setAttribute('aria-expanded', String(visible));
      if (visible) {
        hex.value = normalizeHex(accentSeed(activePalette(root.dataset.theme === 'dark')));
        picker.value = '#' + hex.value;
        submit.disabled = false;
        if (focusHex) hex.focus();
      }
    };

    id('appearanceOpen').addEventListener('click', () => {
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    id('appearanceClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => editCustom(false));
    for (const button of modeButtons) button.addEventListener('click', () => change({ mode: button.dataset.appearanceMode }));
    amoled.addEventListener('change', () => change({ black: amoled.checked }));
    motion.addEventListener('change', () => change({ motion: motion.checked }));
    layoutAccent.addEventListener('click', () => change({ accent: 'layout', custom: null }));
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
