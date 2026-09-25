var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// app/theme/palettes.js
var palettes_exports = {};
__export(palettes_exports, {
  ACCENT_SWATCHES: () => ACCENT_SWATCHES,
  DEFAULT_THEME: () => DEFAULT_THEME,
  FONT_STACKS: () => FONT_STACKS,
  NEUTRALS: () => NEUTRALS,
  PRESET_THEMES: () => PRESET_THEMES,
  RADIUS_SCALES: () => RADIUS_SCALES
});
var NEUTRALS, ACCENT_SWATCHES, RADIUS_SCALES, FONT_STACKS, DEFAULT_THEME, PRESET_THEMES;
var init_palettes = __esm({
  "app/theme/palettes.js"() {
    NEUTRALS = {
      paper: {
        label: "\u6696\u7EB8",
        hint: "\u7C73\u767D\u504F\u6696\uFF0C\u7EB8\u8D28\u611F",
        light: {
          bg: "250 247 242",
          surface: "255 253 250",
          surface2: "244 239 232",
          fg: "28 24 20",
          // 116 106 97 而非 118 108 98：后者在二级面（bg-surface-2）上只有 4.49:1
          muted: "116 106 97",
          border: "226 218 208"
        },
        dark: {
          bg: "22 19 15",
          surface: "30 26 21",
          surface2: "39 34 28",
          fg: "242 236 228",
          muted: "167 156 144",
          border: "51 44 36"
        }
      },
      linen: {
        label: "\u4E9A\u9EBB",
        hint: "\u4E2D\u6027\u7070\u7C73\uFF0C\u514B\u5236",
        light: {
          bg: "247 246 243",
          surface: "253 252 250",
          surface2: "240 238 233",
          fg: "26 26 24",
          muted: "107 105 99",
          border: "224 221 214"
        },
        dark: {
          bg: "20 20 19",
          surface: "28 28 26",
          surface2: "37 37 34",
          fg: "240 239 235",
          muted: "162 160 153",
          border: "48 48 44"
        }
      },
      mist: {
        label: "\u96FE\u9752",
        hint: "\u51B7\u8C03\u84DD\u7070\uFF0C\u7406\u6027",
        light: {
          bg: "244 246 247",
          surface: "252 253 254",
          surface2: "235 239 241",
          fg: "22 27 30",
          muted: "95 107 113",
          border: "216 223 227"
        },
        dark: {
          bg: "17 21 23",
          surface: "24 29 32",
          surface2: "33 39 43",
          fg: "235 240 242",
          muted: "152 164 170",
          border: "44 52 57"
        }
      },
      sage: {
        label: "\u82D4\u7070",
        hint: "\u5FAE\u7EFF\u7070\uFF0C\u81EA\u7136",
        light: {
          bg: "245 247 243",
          surface: "252 254 251",
          surface2: "236 240 233",
          fg: "23 28 23",
          muted: "99 109 97",
          border: "217 224 213"
        },
        dark: {
          bg: "18 21 18",
          surface: "25 29 25",
          surface2: "34 39 33",
          fg: "236 241 235",
          muted: "156 166 152",
          border: "45 52 43"
        }
      },
      sand: {
        label: "\u6C99\u5CA9",
        hint: "\u504F\u9EC4\u6696\u6C99\uFF0C\u590D\u53E4",
        light: {
          bg: "250 246 236",
          surface: "255 252 245",
          surface2: "244 237 223",
          fg: "32 27 18",
          muted: "117 105 83",
          border: "230 219 197"
        },
        dark: {
          bg: "24 21 15",
          surface: "32 28 20",
          surface2: "41 36 26",
          fg: "244 238 226",
          muted: "172 160 138",
          border: "53 46 34"
        }
      },
      graphite: {
        label: "\u77F3\u58A8",
        hint: "\u7EAF\u4E2D\u6027\u7070\uFF0C\u7F16\u8F91\u98CE",
        light: {
          bg: "249 249 249",
          surface: "255 255 255",
          surface2: "241 241 241",
          fg: "17 17 17",
          muted: "109 109 109",
          border: "226 226 226"
        },
        dark: {
          bg: "16 16 16",
          surface: "23 23 23",
          surface2: "32 32 32",
          fg: "245 245 245",
          muted: "158 158 158",
          border: "45 45 45"
        }
      }
    };
    ACCENT_SWATCHES = [
      { hex: "#B4552C", label: "\u8D6D\u77F3" },
      { hex: "#A8574A", label: "\u8D64\u9676" },
      { hex: "#8E3B46", label: "\u9152\u7EA2" },
      { hex: "#8F6A1E", label: "\u53E4\u94DC" },
      { hex: "#2F6B4F", label: "\u677E\u7EFF" },
      { hex: "#3A6B66", label: "\u9752\u74F7" },
      { hex: "#2E4A63", label: "\u85CF\u9752" },
      { hex: "#44548C", label: "\u975B\u84DD" },
      { hex: "#6B4A7A", label: "\u7D2B\u68E0" },
      { hex: "#33322E", label: "\u77F3\u58A8" }
    ];
    RADIUS_SCALES = {
      sharp: {
        label: "\u7D27\u51D1",
        hint: "\u786C\u6717\uFF0C\u4FE1\u606F\u5BC6\u5EA6\u9AD8",
        vars: { sm: "4px", r: "6px", md: "6px", lg: "8px", xl: "10px", "2xl": "12px", "3xl": "14px" }
      },
      default: {
        label: "\u6807\u51C6",
        hint: "\u7EB8\u611F\u7684\u9ED8\u8BA4\u5C3A\u5EA6",
        vars: { sm: "8px", r: "10px", md: "10px", lg: "12px", xl: "14px", "2xl": "18px", "3xl": "24px" }
      },
      soft: {
        label: "\u5706\u6DA6",
        hint: "\u8F6C\u89D2\u66F4\u67D4\u548C",
        vars: { sm: "10px", r: "12px", md: "12px", lg: "16px", xl: "20px", "2xl": "24px", "3xl": "30px" }
      }
    };
    FONT_STACKS = {
      system: {
        label: "\u7CFB\u7EDF\u9ED8\u8BA4",
        hint: "\u9ED1\u4F53\uFF0C\u96F6\u7F51\u7EDC\u8BF7\u6C42",
        stack: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
      },
      serif: {
        label: "\u5B8B\u4F53\u886C\u7EBF",
        hint: "\u9605\u8BFB\u611F\u5F3A\uFF0C\u9002\u5408\u957F\u6587",
        stack: "'Songti SC', 'SimSun', 'Noto Serif CJK SC', 'Source Han Serif SC', ui-serif, Georgia, serif"
      },
      hei: {
        label: "\u73B0\u4EE3\u9ED1\u4F53",
        hint: "\u4E2D\u5BAB\u5F00\u9614\uFF0C\u754C\u9762\u611F",
        stack: "'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', ui-sans-serif, system-ui, sans-serif"
      },
      mono: {
        label: "\u7B49\u5BBD",
        hint: "\u4EE3\u7801\u4E0E\u7EC8\u7AEF\u6C14\u8D28",
        stack: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, 'Microsoft YaHei', monospace"
      }
    };
    DEFAULT_THEME = {
      presetId: "paper-ochre",
      neutral: "paper",
      accent: "#B4552C",
      radius: "default",
      font: "system"
    };
    PRESET_THEMES = [
      {
        id: "paper-ochre",
        name: "\u6696\u7EB8 \xB7 \u8D6D\u77F3",
        note: "\u9ED8\u8BA4\u3002\u6696\u767D\u7EB8\u5E95\u914D\u5355\u4E00\u8D6D\u77F3",
        neutral: "paper",
        accent: "#B4552C",
        radius: "default",
        font: "system"
      },
      {
        id: "linen-ink",
        name: "\u4E9A\u9EBB \xB7 \u58A8",
        note: "\u8FD1\u9ED1\u767D\uFF0C\u51FA\u7248\u4E0E\u7F16\u8F91\u6C14\u8D28",
        neutral: "linen",
        accent: "#33322E",
        radius: "default",
        font: "system"
      },
      {
        id: "mist-navy",
        name: "\u96FE\u9752 \xB7 \u85CF\u9752",
        note: "\u51B7\u8C03\uFF0C\u7406\u6027\u514B\u5236",
        neutral: "mist",
        accent: "#2E4A63",
        radius: "default",
        font: "system"
      },
      {
        id: "sage-pine",
        name: "\u82D4\u7070 \xB7 \u677E\u7EFF",
        note: "\u81EA\u7136\u7EFF\u610F\uFF0C\u4E0D\u523A\u773C",
        neutral: "sage",
        accent: "#2F6B4F",
        radius: "default",
        font: "system"
      },
      {
        id: "sand-saffron",
        name: "\u6C99\u5CA9 \xB7 \u53E4\u94DC",
        note: "\u590D\u53E4\u6696\u8C03\uFF0C\u624B\u4F5C\u611F",
        neutral: "sand",
        accent: "#8F6A1E",
        radius: "default",
        font: "system"
      },
      {
        id: "graphite-flat",
        name: "\u77F3\u58A8 \xB7 \u786C\u8FB9",
        note: "\u7EAF\u4E2D\u6027\u7070\uFF0C\u9510\u5229\u7D27\u51D1",
        neutral: "graphite",
        accent: "#33322E",
        radius: "sharp",
        font: "system"
      },
      {
        id: "paper-wine",
        name: "\u6696\u7EB8 \xB7 \u9152\u7EA2",
        note: "\u6742\u5FD7\u611F\uFF0C\u886C\u7EBF\u6807\u9898",
        neutral: "paper",
        accent: "#8E3B46",
        radius: "default",
        font: "serif"
      },
      {
        id: "linen-plum",
        name: "\u4E9A\u9EBB \xB7 \u7D2B\u68E0",
        note: "\u4F4E\u9971\u548C\u7D2B\uFF0C\u67D4\u548C",
        neutral: "linen",
        accent: "#6B4A7A",
        radius: "soft",
        font: "system"
      },
      {
        id: "mist-celadon",
        name: "\u96FE\u9752 \xB7 \u9752\u74F7",
        note: "\u6E05\u723D\uFF0C\u9752\u7EFF\u91C9\u8272",
        neutral: "mist",
        accent: "#3A6B66",
        radius: "default",
        font: "hei"
      },
      {
        id: "sand-clay",
        name: "\u6C99\u5CA9 \xB7 \u8D64\u9676",
        note: "\u6696\u6C99\u914D\u9676\u571F\u7EA2",
        neutral: "sand",
        accent: "#A8574A",
        radius: "soft",
        font: "serif"
      },
      {
        id: "graphite-indigo",
        name: "\u77F3\u58A8 \xB7 \u975B\u84DD",
        note: "\u51B7\u5CFB\u4F46\u4E0D\u843D\u4FD7\u5957",
        neutral: "graphite",
        accent: "#44548C",
        radius: "sharp",
        font: "system"
      },
      {
        id: "sage-terracotta",
        name: "\u82D4\u7070 \xB7 \u8D64\u9676",
        note: "\u7EFF\u7070\u914D\u9676\u571F\uFF0C\u6CE5\u571F\u6C14",
        neutral: "sage",
        accent: "#A8574A",
        radius: "default",
        font: "hei"
      }
    ];
  }
});

// app/theme/apply.js
var apply_exports = {};
__export(apply_exports, {
  buildAccentScale: () => buildAccentScale,
  globalThemeCss: () => globalThemeCss,
  hexToHsl: () => hexToHsl,
  hslToHex: () => hslToHex,
  hslToRgb: () => hslToRgb,
  isSameTheme: () => isSameTheme,
  matchPresetId: () => matchPresetId,
  normalizeHex: () => normalizeHex,
  parseHex: () => parseHex,
  resolveTheme: () => resolveTheme,
  rgbToHex: () => rgbToHex,
  rgbToHsl: () => rgbToHsl,
  themeVars: () => themeVars,
  tokenToCss: () => tokenToCss
});
function parseHex(hex) {
  if (typeof hex !== "string") return null;
  const match = hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  let value = match[1];
  if (value.length === 3) {
    value = value.split("").map((char) => char + char).join("");
  }
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ];
}
function rgbToHex(rgb) {
  return `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
function normalizeHex(hex) {
  const rgb = parseHex(hex);
  return rgb ? rgbToHex(rgb) : null;
}
function tokenToCss(token) {
  return `rgb(${token})`;
}
function mix(from, to, ratio) {
  return from.map((value, index) => Math.round(value + (to[index] - value) * ratio));
}
function over(foreground, alpha, background) {
  return foreground.map(
    (value, index) => Math.round(value * alpha + background[index] * (1 - alpha))
  );
}
function luminance([r, g, b]) {
  const channel = (value) => {
    const scaled = value / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function contrastOf(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function readableOn(accentRgb) {
  return contrastOf(accentRgb, TEXT_ON_LIGHT_ACCENT) >= contrastOf(accentRgb, TEXT_ON_DARK_ACCENT) ? TEXT_ON_LIGHT_ACCENT : TEXT_ON_DARK_ACCENT;
}
function rgbToHsl([r, g, b]) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness * 100];
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue;
  if (max === rn) hue = ((gn - bn) / delta + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) hue = ((bn - rn) / delta + 2) / 6;
  else hue = ((rn - gn) / delta + 4) / 6;
  return [hue * 360, saturation * 100, lightness * 100];
}
function hslToRgb(hue, saturation, lightness) {
  const h = (hue % 360 + 360) % 360 / 360;
  const s = saturation / 100;
  const l = lightness / 100;
  if (s === 0) {
    const value = Math.round(l * 255);
    return [value, value, value];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return [
    Math.round(channel(h + 1 / 3) * 255),
    Math.round(channel(h) * 255),
    Math.round(channel(h - 1 / 3) * 255)
  ];
}
function hexToHsl(hex) {
  const rgb = parseHex(hex);
  return rgb ? rgbToHsl(rgb) : [0, 0, 0];
}
function hslToHex(hue, saturation, lightness) {
  return rgbToHex(hslToRgb(hue, saturation, lightness));
}
function accentScaleAt(hue, saturation, lightness, neutral, mode) {
  const accent = hslToRgb(hue, saturation, lightness);
  const surface = toRgb(neutral[mode].surface);
  const tintBase = mode === "light" ? WHITE : toRgb(neutral.dark.bg);
  const [s50, s100, s200] = TINT_STRENGTH[mode];
  return {
    accent,
    accentFg: readableOn(accent),
    accent50: mix(accent, tintBase, s50),
    accent100: mix(accent, tintBase, s100),
    accent200: mix(accent, tintBase, s200),
    accent700: mode === "light" ? mix(accent, BLACK, 0.22) : mix(accent, WHITE, 0.28),
    surface,
    badge: over(accent, 0.12, surface),
    // 同一个徽标也会落在页面底色与二级面上（表格头 bg-bg、卡片里的 bg-surface-2），
    // 这两个底比卡片面更深/更灰，合成后的对比度更低，必须一起校验。
    badgeOnBg: over(accent, 0.12, toRgb(neutral[mode].bg)),
    badgeOnSurface2: over(accent, 0.12, toRgb(neutral[mode].surface2))
  };
}
function accentScalePasses(scale) {
  return contrastOf(scale.accent, scale.accentFg) >= MIN_CONTRAST && contrastOf(scale.accent, scale.surface) >= MIN_CONTRAST && contrastOf(scale.accent, scale.accent50) >= MIN_CONTRAST && contrastOf(scale.accent, scale.accent100) >= MIN_CONTRAST && contrastOf(scale.accent, scale.badge) >= MIN_CONTRAST && contrastOf(scale.accent, scale.badgeOnBg) >= MIN_CONTRAST && contrastOf(scale.accent, scale.badgeOnSurface2) >= MIN_CONTRAST;
}
function fitAccent(base, neutral, mode) {
  const [hue, saturation, lightness] = rgbToHsl(base);
  const preferLighter = mode === "dark";
  let best = null;
  let bestScore = -1;
  for (let step = 0; step <= 90; step += 1) {
    const offsets = step === 0 ? [0] : preferLighter ? [step, -step] : [-step, step];
    for (const offset of offsets) {
      const candidate = lightness + offset;
      if (candidate < 4 || candidate > 96) continue;
      const scale = accentScaleAt(hue, saturation, candidate, neutral, mode);
      if (accentScalePasses(scale)) return scale;
      const score = Math.min(
        contrastOf(scale.accent, scale.accentFg),
        contrastOf(scale.accent, scale.accent100)
      );
      if (score > bestScore) {
        bestScore = score;
        best = scale;
      }
    }
  }
  return best || accentScaleAt(hue, saturation, lightness, neutral, mode);
}
function buildAccentScale(hex, neutral) {
  const base = parseHex(hex) || parseHex(DEFAULT_THEME.accent);
  const pick2 = (scale) => {
    const out = {};
    for (const key of ACCENT_TOKENS) out[key] = scale[key];
    return out;
  };
  return {
    light: pick2(fitAccent(base, neutral, "light")),
    dark: pick2(fitAccent(base, neutral, "dark"))
  };
}
function pick(map, key, fallbackKey) {
  return map[key] ? key : fallbackKey;
}
function resolveTheme(settings) {
  const raw = settings?.theme;
  if (raw && typeof raw === "object") {
    const accent = parseHex(raw.accent);
    if (NEUTRALS[raw.neutral] && accent) {
      return {
        presetId: raw.presetId || "custom",
        neutral: raw.neutral,
        accent: rgbToHex(accent),
        radius: pick(RADIUS_SCALES, raw.radius, DEFAULT_THEME.radius),
        font: pick(FONT_STACKS, raw.font, DEFAULT_THEME.font)
      };
    }
    const legacyAccent = raw.colors?.primary;
    if (parseHex(legacyAccent)) {
      return { ...DEFAULT_THEME, presetId: "custom", accent: normalizeHex(legacyAccent) };
    }
  }
  if (parseHex(settings?.primaryColor)) {
    return { ...DEFAULT_THEME, presetId: "custom", accent: normalizeHex(settings.primaryColor) };
  }
  return { ...DEFAULT_THEME };
}
function matchPresetId(theme) {
  const hit = PRESET_THEMES.find(
    (preset) => preset.neutral === theme.neutral && preset.accent.toUpperCase() === theme.accent.toUpperCase() && preset.radius === theme.radius && preset.font === theme.font
  );
  return hit ? hit.id : "custom";
}
function isSameTheme(a, b) {
  return a.neutral === b.neutral && a.accent.toUpperCase() === b.accent.toUpperCase() && a.radius === b.radius && a.font === b.font;
}
function themeVars(theme, mode = "light") {
  const key = [theme.neutral, theme.accent, theme.radius, theme.font, mode].join("|");
  const cached = varsCache.get(key);
  if (cached) return cached;
  const neutral = NEUTRALS[theme.neutral] || NEUTRALS[DEFAULT_THEME.neutral];
  const radius = RADIUS_SCALES[theme.radius] || RADIUS_SCALES[DEFAULT_THEME.radius];
  const font = FONT_STACKS[theme.font] || FONT_STACKS[DEFAULT_THEME.font];
  const accent = buildAccentScale(theme.accent, neutral);
  const tokens = { ...neutral[mode], ...accent[mode] };
  const vars = {};
  for (const [token, value] of Object.entries(tokens)) {
    const name = TOKEN_VARS[token];
    if (name) vars[name] = Array.isArray(value) ? value.join(" ") : value;
  }
  vars["--r-sm"] = radius.vars.sm;
  vars["--r"] = radius.vars.r;
  vars["--r-md"] = radius.vars.md;
  vars["--r-lg"] = radius.vars.lg;
  vars["--r-xl"] = radius.vars.xl;
  vars["--r-2xl"] = radius.vars["2xl"];
  vars["--r-3xl"] = radius.vars["3xl"];
  vars["--font-sans"] = font.stack;
  if (varsCache.size > 200) varsCache.clear();
  varsCache.set(key, vars);
  return vars;
}
function cssRule(selector, vars) {
  const body = Object.entries(vars).map(([name, value]) => `${name}:${value};`).join("");
  return `${selector}{${body}}`;
}
function globalThemeCss(theme) {
  return cssRule(":root", themeVars(theme, "light")) + cssRule("html[data-theme='dark']", themeVars(theme, "dark"));
}
var TOKEN_VARS, WHITE, BLACK, TEXT_ON_LIGHT_ACCENT, TEXT_ON_DARK_ACCENT, MIN_CONTRAST, TINT_STRENGTH, toRgb, ACCENT_TOKENS, varsCache;
var init_apply = __esm({
  "app/theme/apply.js"() {
    init_palettes();
    TOKEN_VARS = {
      bg: "--c-bg",
      surface: "--c-surface",
      surface2: "--c-surface-2",
      fg: "--c-fg",
      muted: "--c-muted",
      border: "--c-border",
      accent: "--c-accent",
      accentFg: "--c-accent-fg",
      accent50: "--c-accent-50",
      accent100: "--c-accent-100",
      accent200: "--c-accent-200",
      accent700: "--c-accent-700"
    };
    WHITE = [255, 255, 255];
    BLACK = [0, 0, 0];
    TEXT_ON_LIGHT_ACCENT = [26, 23, 18];
    TEXT_ON_DARK_ACCENT = [255, 252, 249];
    MIN_CONTRAST = 4.5;
    TINT_STRENGTH = {
      light: [0.93, 0.86, 0.7],
      dark: [0.86, 0.74, 0.54]
    };
    toRgb = (token) => token.split(" ").map(Number);
    ACCENT_TOKENS = ["accent", "accentFg", "accent50", "accent100", "accent200", "accent700"];
    varsCache = /* @__PURE__ */ new Map();
  }
});

// app/utils/permissions.js
var permissions_exports = {};
__export(permissions_exports, {
  canAccess: () => canAccess,
  getAllPermissions: () => getAllPermissions,
  getGroupedPermissions: () => getGroupedPermissions,
  getResourceLabel: () => getResourceLabel,
  getRolePermissionList: () => getRolePermissionList,
  getUserPermissions: () => getUserPermissions,
  hasPermission: () => hasPermission,
  hasRole: () => hasRole,
  permissions: () => permissions,
  rolePermissions: () => rolePermissions,
  roles: () => roles
});
function getAllPermissions() {
  const result = [];
  for (const [resource, actions] of Object.entries(permissions)) {
    for (const [action, label] of Object.entries(actions)) {
      result.push({
        key: `${resource}.${action}`,
        label,
        resource,
        action
      });
    }
  }
  return result;
}
function getRolePermissionList(roleId) {
  const rolePerms = rolePermissions[roleId] || [];
  if (rolePerms.includes("*")) {
    return getAllPermissions().map((p) => p.key);
  }
  const result = [];
  for (const perm of rolePerms) {
    if (perm.startsWith("!")) {
      continue;
    }
    if (perm.endsWith(".*")) {
      const resource = perm.replace(".*", "");
      const resourcePerms = permissions[resource];
      if (resourcePerms) {
        for (const action of Object.keys(resourcePerms)) {
          result.push(`${resource}.${action}`);
        }
      }
    } else if (perm.includes(":")) {
      result.push(perm);
    } else {
      result.push(perm);
    }
  }
  return result;
}
function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role === "administrator") return true;
  const userPermissions = user.permissions || [];
  if (userPermissions.includes("*")) return true;
  if (userPermissions.includes(permission)) return true;
  const rolePerms = rolePermissions[user.role] || [];
  if (rolePerms.includes("*")) return true;
  const [resource, action] = permission.split(".");
  const [, owner] = action.split(":");
  if (rolePerms.includes(`${resource}.*`)) {
    if (owner === "own") {
      return true;
    }
    return true;
  }
  if (rolePerms.includes(permission)) {
    return true;
  }
  if (rolePerms.includes(`!${permission}`)) {
    return false;
  }
  return false;
}
function hasRole(user, role) {
  if (!user) return false;
  return user.role === role;
}
function getUserPermissions(user) {
  if (!user) return [];
  if (user.role === "administrator") {
    return getAllPermissions().map((p) => p.key);
  }
  const result = /* @__PURE__ */ new Set();
  const rolePerms = rolePermissions[user.role] || [];
  for (const perm of rolePerms) {
    if (perm.startsWith("!")) continue;
    if (perm === "*") {
      getAllPermissions().forEach((p) => result.add(p.key));
    } else if (perm.endsWith(".*")) {
      const resource = perm.replace(".*", "");
      const resourcePerms = permissions[resource];
      if (resourcePerms) {
        Object.keys(resourcePerms).forEach((a) => result.add(`${resource}.${a}`));
      }
    } else {
      result.add(perm);
    }
  }
  const customPerms = user.permissions || [];
  customPerms.forEach((p) => result.add(p));
  return Array.from(result);
}
function canAccess(user, resource) {
  if (!user) return false;
  if (user.role === "administrator") return true;
  return hasPermission(user, `${resource}.read`);
}
function getGroupedPermissions() {
  const grouped = {};
  for (const [resource, actions] of Object.entries(permissions)) {
    grouped[resource] = {
      label: getResourceLabel(resource),
      actions: Object.entries(actions).map(([action, label]) => ({
        key: `${resource}.${action}`,
        label
      }))
    };
  }
  return grouped;
}
function getResourceLabel(resource) {
  const labels = {
    posts: "\u6587\u7AE0",
    pages: "\u9875\u9762",
    comments: "\u8BC4\u8BBA",
    media: "\u5A92\u4F53",
    users: "\u7528\u6237",
    settings: "\u8BBE\u7F6E",
    appearance: "\u5916\u89C2",
    tools: "\u5DE5\u5177"
  };
  return labels[resource] || resource;
}
var permissions, rolePermissions, roles;
var init_permissions = __esm({
  "app/utils/permissions.js"() {
    permissions = {
      posts: {
        read: "\u9605\u8BFB\u6587\u7AE0",
        create: "\u521B\u5EFA\u6587\u7AE0",
        edit: "\u7F16\u8F91\u6587\u7AE0",
        delete: "\u5220\u9664\u6587\u7AE0",
        publish: "\u53D1\u5E03\u6587\u7AE0"
      },
      pages: {
        read: "\u9605\u8BFB\u9875\u9762",
        create: "\u521B\u5EFA\u9875\u9762",
        edit: "\u7F16\u8F91\u9875\u9762",
        delete: "\u5220\u9664\u9875\u9762"
      },
      comments: {
        read: "\u9605\u8BFB\u8BC4\u8BBA",
        moderate: "\u5BA1\u6838\u8BC4\u8BBA",
        delete: "\u5220\u9664\u8BC4\u8BBA"
      },
      media: {
        read: "\u9605\u8BFB\u5A92\u4F53",
        upload: "\u4E0A\u4F20\u5A92\u4F53",
        delete: "\u5220\u9664\u5A92\u4F53"
      },
      users: {
        read: "\u9605\u8BFB\u7528\u6237",
        create: "\u521B\u5EFA\u7528\u6237",
        edit: "\u7F16\u8F91\u7528\u6237",
        delete: "\u5220\u9664\u7528\u6237"
      },
      settings: {
        read: "\u9605\u8BFB\u8BBE\u7F6E",
        edit: "\u4FEE\u6539\u8BBE\u7F6E"
      },
      appearance: {
        read: "\u9605\u8BFB\u5916\u89C2",
        edit: "\u4FEE\u6539\u5916\u89C2"
      },
      tools: {
        read: "\u4F7F\u7528\u5DE5\u5177"
      }
    };
    rolePermissions = {
      administrator: ["*"],
      // 所有权限
      editor: [
        "posts.*",
        "pages.*",
        "comments.*",
        "media.*",
        "!users.*",
        "!settings.*",
        "tools.*"
      ],
      author: [
        "posts.read",
        "posts.create",
        "posts.edit:own",
        "posts.delete:own",
        "comments.read",
        "media.upload"
      ],
      contributor: [
        "posts.read",
        "posts.create",
        "posts.edit:own",
        "comments.read"
      ],
      subscriber: [
        "posts.read",
        "comments.read"
      ]
    };
    roles = [
      {
        id: "administrator",
        name: "\u7BA1\u7406\u5458",
        description: "\u62E5\u6709\u6240\u6709\u6743\u9650",
        isSystem: true
      },
      {
        id: "editor",
        name: "\u7F16\u8F91",
        description: "\u7BA1\u7406\u5185\u5BB9\u548C\u5A92\u4F53",
        isSystem: true
      },
      {
        id: "author",
        name: "\u4F5C\u8005",
        description: "\u53EF\u4EE5\u521B\u5EFA\u548C\u7BA1\u7406\u81EA\u5DF1\u7684\u6587\u7AE0",
        isSystem: true
      },
      {
        id: "contributor",
        name: "\u8D21\u732E\u8005",
        description: "\u53EF\u4EE5\u521B\u5EFA\u6587\u7AE0\u4F46\u4E0D\u80FD\u53D1\u5E03",
        isSystem: true
      },
      {
        id: "subscriber",
        name: "\u8BA2\u9605\u8005",
        description: "\u53EF\u4EE5\u9605\u8BFB\u5185\u5BB9\u548C\u8BC4\u8BBA",
        isSystem: true
      }
    ];
  }
});

// app/lib/sanitize.js
var sanitize_exports = {};
__export(sanitize_exports, {
  default: () => sanitize_default,
  htmlToLines: () => htmlToLines,
  htmlToPlainText: () => htmlToPlainText,
  sanitizeCss: () => sanitizeCss,
  sanitizeHtml: () => sanitizeHtml,
  sanitizeText: () => sanitizeText
});
import DOMPurify from "dompurify";
function sanitizeHtml(dirty) {
  if (!dirty) return "";
  return DOMPurify.sanitize(String(dirty), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS,
    FORBID_ATTR: ["onerror", "onload", "onclick", "style", "formaction", "srcdoc"]
  });
}
function sanitizeText(dirty) {
  if (!dirty) return "";
  return DOMPurify.sanitize(String(dirty), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
}
function sanitizeCss(css2) {
  if (!css2) return "";
  return String(css2).replace(/expression\s*\(/gi, "").replace(/javascript\s*:/gi, "").replace(/vbscript\s*:/gi, "").replace(/data\s*:(?!image\/(png|jpe?g|gif|webp|svg\+xml))/gi, "").replace(/@import[^;]*;?/gi, "").replace(/behavior\s*:/gi, "");
}
function htmlToPlainText(html, maxLength = 0) {
  if (!html) return "";
  const text = String(html).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  if (maxLength > 0 && text.length > maxLength) {
    return `${text.slice(0, maxLength)}\u2026`;
  }
  return text;
}
function htmlToLines(html) {
  if (!html) return [];
  return String(html).replace(
    /<\s*\/?\s*(br|p|div|h[1-6]|li|ul|ol|blockquote|pre|tr|table|figure|figcaption|section|article)\b[^>]*>/gi,
    "\n"
  ).replace(/<[^>]*>/g, "").replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#0?39;/g, "'").replace(/&amp;/gi, "&").split("\n").map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim()).filter((line) => line.length > 0);
}
var ALLOWED_TAGS, ALLOWED_ATTR, FORBID_TAGS, sanitize_default;
var init_sanitize = __esm({
  "app/lib/sanitize.js"() {
    ALLOWED_TAGS = [
      "p",
      "br",
      "hr",
      "span",
      "div",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "del",
      "ins",
      "mark",
      "sub",
      "sup",
      "small",
      "ul",
      "ol",
      "li",
      "dl",
      "dt",
      "dd",
      "blockquote",
      "pre",
      "code",
      "kbd",
      "samp",
      "a",
      "img",
      "figure",
      "figcaption",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "th",
      "td",
      "caption",
      "colgroup",
      "col",
      "video",
      "audio",
      "source",
      "iframe"
    ];
    ALLOWED_ATTR = [
      "href",
      "title",
      "target",
      "rel",
      "src",
      "alt",
      "width",
      "height",
      "loading",
      "class",
      "id",
      "colspan",
      "rowspan",
      "start",
      "reversed",
      "controls",
      "poster",
      "allowfullscreen",
      "frameborder",
      "allow"
    ];
    FORBID_TAGS = [
      "script",
      "style",
      "form",
      "input",
      "button",
      "select",
      "textarea",
      "object",
      "embed",
      "link",
      "meta",
      "base"
    ];
    sanitize_default = sanitizeHtml;
  }
});

// app/lib/diff.js
var diff_exports = {};
__export(diff_exports, {
  diffLines: () => diffLines,
  summarizeDiff: () => summarizeDiff
});
function splitLines(text) {
  if (!text) return [];
  return text.replace(/\r\n?/g, "\n").split("\n");
}
function positionalDiff(a, b) {
  const out = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left === void 0) out.push({ type: "add", text: right });
    else if (right === void 0) out.push({ type: "del", text: left });
    else if (left === right) out.push({ type: "same", text: left });
    else {
      out.push({ type: "del", text: left });
      out.push({ type: "add", text: right });
    }
  }
  return out;
}
function diffLines(oldText, newText) {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  if (a.length > LCS_LINE_LIMIT || b.length > LCS_LINE_LIMIT) {
    return positionalDiff(a, b);
  }
  const dp = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i2 = a.length - 1; i2 >= 0; i2 -= 1) {
    for (let j2 = b.length - 1; j2 >= 0; j2 -= 1) {
      dp[i2][j2] = a[i2] === b[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "del", text: a[i] });
      i += 1;
    } else {
      out.push({ type: "add", text: b[j] });
      j += 1;
    }
  }
  while (i < a.length) out.push({ type: "del", text: a[i++] });
  while (j < b.length) out.push({ type: "add", text: b[j++] });
  return out;
}
function summarizeDiff(parts2) {
  let added = 0;
  let removed = 0;
  for (const part of parts2) {
    if (part.type === "add") added += 1;
    else if (part.type === "del") removed += 1;
  }
  return { added, removed, changed: added + removed };
}
var LCS_LINE_LIMIT;
var init_diff = __esm({
  "app/lib/diff.js"() {
    LCS_LINE_LIMIT = 1200;
  }
});

// .tmp-batch1-verify.mjs
import { strict as assert } from "node:assert";
var { NEUTRALS: NEUTRALS2, ACCENT_SWATCHES: ACCENT_SWATCHES2, PRESET_THEMES: PRESET_THEMES2, RADIUS_SCALES: RADIUS_SCALES2, FONT_STACKS: FONT_STACKS2, DEFAULT_THEME: DEFAULT_THEME2 } = await Promise.resolve().then(() => (init_palettes(), palettes_exports));
var { themeVars: themeVars2, globalThemeCss: globalThemeCss2, resolveTheme: resolveTheme2, matchPresetId: matchPresetId2, buildAccentScale: buildAccentScale2, hexToHsl: hexToHsl2, hslToHex: hslToHex2 } = await Promise.resolve().then(() => (init_apply(), apply_exports));
var { hasPermission: hasPermission2, getUserPermissions: getUserPermissions2, canAccess: canAccess2, getAllPermissions: getAllPermissions2, getRolePermissionList: getRolePermissionList2 } = await Promise.resolve().then(() => (init_permissions(), permissions_exports));
var { sanitizeCss: sanitizeCss2, htmlToLines: htmlToLines2, htmlToPlainText: htmlToPlainText2 } = await Promise.resolve().then(() => (init_sanitize(), sanitize_exports));
var { diffLines: diffLines2, summarizeDiff: summarizeDiff2 } = await Promise.resolve().then(() => (init_diff(), diff_exports));
var toRgb2 = (token) => token.split(" ").map(Number);
var lum = ([r, g, b]) => {
  const ch = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
var contrast = (a, b) => {
  const [la, lb] = [lum(a), lum(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
var checkedPairs = 0;
for (const neutral of Object.keys(NEUTRALS2)) {
  for (const swatch of ACCENT_SWATCHES2) {
    for (const mode of ["light", "dark"]) {
      const vars = themeVars2({ neutral, accent: swatch.hex, radius: "default", font: "system" }, mode);
      const accent = toRgb2(vars["--c-accent"]);
      for (const surfaceToken of ["--c-accent-fg", "--c-surface", "--c-accent-50", "--c-accent-100"]) {
        const ratio = contrast(accent, toRgb2(vars[surfaceToken]));
        assert.ok(
          ratio >= 4.5,
          `${neutral}/${swatch.label}/${mode}: ${surfaceToken} \u5BF9\u6BD4\u5EA6\u53EA\u6709 ${ratio.toFixed(2)}:1`
        );
        checkedPairs += 1;
      }
    }
  }
}
var sample = themeVars2(DEFAULT_THEME2, "light");
for (const key of ["--r-sm", "--r", "--r-md", "--r-lg", "--r-xl", "--r-2xl", "--r-3xl", "--font-sans"]) {
  assert.ok(sample[key], `\u7F3A\u5C11\u53D8\u91CF ${key}`);
}
for (const scale of Object.values(RADIUS_SCALES2)) {
  assert.equal(Object.keys(scale.vars).length, 7, "\u5706\u89D2\u6863\u4F4D\u5FC5\u987B sm~3xl \u9F50\u5168");
}
var css = globalThemeCss2(DEFAULT_THEME2);
assert.ok(css.startsWith(":root{"), "globalThemeCss \u5FC5\u987B\u4ECE :root \u5F00\u59CB");
assert.ok(css.includes("html[data-theme='dark']{"), "\u7F3A\u5C11\u6697\u8272\u89C4\u5219");
assert.ok(!/:\s*;/.test(css), "CSS \u91CC\u51FA\u73B0\u4E86\u7A7A\u58F0\u660E");
for (const swatch of ACCENT_SWATCHES2) {
  const [h, s, l] = hexToHsl2(swatch.hex);
  assert.equal(hslToHex2(h, s, l), swatch.hex.toUpperCase(), `${swatch.hex} \u5F80\u8FD4\u6F02\u8272`);
}
for (const preset of PRESET_THEMES2) {
  assert.equal(matchPresetId2(preset), preset.id, `\u9884\u8BBE ${preset.id} \u8BA4\u4E0D\u51FA\u81EA\u5DF1`);
}
assert.equal(matchPresetId2({ ...DEFAULT_THEME2, accent: "#123456" }), "custom");
assert.equal(resolveTheme2({ theme: { colors: { primary: "#2f6b4f" } } }).accent, "#2F6B4F");
assert.equal(resolveTheme2({ primaryColor: "#2f6b4f" }).accent, "#2F6B4F");
assert.deepEqual(resolveTheme2({}), { ...DEFAULT_THEME2 });
assert.deepEqual(resolveTheme2({ theme: { neutral: "\u4E0D\u5B58\u5728" } }), { ...DEFAULT_THEME2 });
assert.ok(FONT_STACKS2[resolveTheme2({ theme: { neutral: "sage", accent: "#2F6B4F", font: "\u4E0D\u5B58\u5728" } }).font]);
assert.equal(hasPermission2({ role: "administrator" }, "users.delete"), true);
assert.equal(hasPermission2({ role: "subscriber" }, "users.read"), false);
assert.equal(hasPermission2({ role: "subscriber" }, "posts.read"), true);
assert.equal(hasPermission2(null, "posts.read"), false);
assert.equal(hasPermission2({ role: "editor" }, "users.read"), false);
var editorPerms = getUserPermissions2({ role: "editor" });
assert.ok(editorPerms.includes("posts.delete") && editorPerms.includes("media.upload"));
assert.ok(!editorPerms.includes("settings.edit"), "editor \u4E0D\u8BE5\u62FF\u5230 settings \u6743\u9650");
assert.equal(getRolePermissionList2("administrator").length, getAllPermissions2().length);
assert.ok(getRolePermissionList2("author").includes("posts.edit:own"));
assert.equal(canAccess2({ role: "author" }, "posts"), true);
assert.equal(canAccess2({ role: "author" }, "users"), false);
assert.equal(getAllPermissions2().length, 24, "\u6743\u9650\u6761\u76EE\u6570\u53D8\u5316\u4E86\uFF0C\u68C0\u67E5 permissions \u8868");
assert.equal(sanitizeCss2('@import url("//evil.com/x.css");'), "");
assert.equal(sanitizeCss2("a { color: expression(alert(1)) }"), "a { color: alert(1)) }");
assert.equal(sanitizeCss2("a{background:url(javascript:alert(1))}"), "a{background:url(alert(1))}");
assert.equal(
  sanitizeCss2(".x{background:url(data:text/html;base64,PHNjcmlwdD4=)}"),
  ".x{background:url(text/html;base64,PHNjcmlwdD4=)}"
);
assert.ok(!/data\s*:/i.test(sanitizeCss2("a{background:url(data:text/html,x)}")));
assert.ok(sanitizeCss2(".x{background:url(data:image/svg+xml;base64,x)}").includes("data:image/svg+xml"));
assert.ok(sanitizeCss2(".x{background:url(data:image/png;base64,AAA)}").includes("data:image/png"));
assert.equal(
  sanitizeCss2(".card { padding: var(--r-lg); color: rgb(var(--c-fg)) }"),
  ".card { padding: var(--r-lg); color: rgb(var(--c-fg)) }",
  "\u6B63\u5E38 CSS \u4E0D\u80FD\u88AB\u6539\u52A8"
);
assert.equal(sanitizeCss2(""), "");
assert.equal(sanitizeCss2(null), "");
var parts = diffLines2("\u7B2C\u4E00\u884C\n\u7B2C\u4E8C\u884C\n\u7B2C\u4E09\u884C", "\u7B2C\u4E00\u884C\n\u6539\u8FC7\u7684\n\u7B2C\u4E09\u884C");
assert.deepEqual(summarizeDiff2(parts), { added: 1, removed: 1, changed: 2 });
assert.equal(parts.filter((p) => p.type === "same").length, 2);
assert.deepEqual(diffLines2("", ""), []);
assert.deepEqual(diffLines2("a\r\nb", "a\nb").map((p) => p.type), ["same", "same"], "CRLF \u4E0E LF \u5FC5\u987B\u89C6\u4E3A\u76F8\u540C");
assert.equal(diffLines2("x", "y").length, 2, "\u6574\u884C\u66FF\u6362\u5E94\u4EA7\u51FA del + add");
var long = Array.from({ length: 1500 }, (_, i) => `line ${i}`).join("\n");
assert.equal(diffLines2(long, long).every((p) => p.type === "same"), true);
assert.deepEqual(htmlToLines2("<p>\u4E00</p><p>\u4E8C</p>"), ["\u4E00", "\u4E8C"]);
assert.deepEqual(htmlToLines2("<p>a<br>b &amp;lt;</p>"), ["a", "b &lt;"]);
assert.equal(htmlToPlainText2("<p>\u7532&nbsp;\u4E59</p>", 0), "\u7532&nbsp;\u4E59");
assert.equal(htmlToPlainText2("<p>\u4E00\u4E8C\u4E09\u56DB\u4E94</p>", 3), "\u4E00\u4E8C\u4E09\u2026");
console.log(`\u6279\u6B21 1 \u65AD\u8A00\u5168\u90E8\u901A\u8FC7\uFF08\u542B ${checkedPairs} \u7EC4\u5BF9\u6BD4\u5EA6\u6821\u9A8C\uFF09`);
