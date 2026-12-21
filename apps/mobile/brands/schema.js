// The rules every brand folder must follow (#14). One CommonJS module, so the generator script,
// app.config.ts and the Jest tests all check the same things. The types are in schema.d.ts.

/** Every color role in docs/design/identity.md, in its table's order. */
const colorRoles = [
  'background',
  'surface',
  'text',
  'textMuted',
  'primary',
  'primaryPressed',
  'onPrimary',
  'primarySoft',
  'stitchOnPrimary',
  'border',
  'divider',
  'disabled',
  'success',
  'successSoft',
  'warning',
  'warningSoft',
  'error',
  'errorSoft',
  'focus',
];

const schemes = ['light', 'dark'];

/** The text styles in src/theme read these. `display` may name the same file as `bold`. */
const fontRoles = ['display', 'regular', 'semibold', 'bold', 'mono'];

const wordmarkStyles = ['patch', 'plain'];

const stringKeys = ['signInHeading', 'personTeam'];

/** identity.md, "Measured contrast": foreground, background and the ratio it needs (WCAG 2.x). */
const contrastPairs = [
  ['text', 'background', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'primarySoft', 4.5],
  ['textMuted', 'background', 4.5],
  ['textMuted', 'surface', 4.5],
  ['textMuted', 'disabled', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['onPrimary', 'primaryPressed', 4.5],
  ['primary', 'background', 4.5],
  ['primary', 'surface', 4.5],
  ['primary', 'primarySoft', 4.5],
  ['success', 'successSoft', 4.5],
  ['warning', 'warningSoft', 4.5],
  ['error', 'errorSoft', 4.5],
  ['error', 'surface', 4.5],
  ['error', 'background', 4.5],
  ['border', 'surface', 3],
  ['border', 'background', 3],
  ['stitchOnPrimary', 'primary', 3],
  ['focus', 'surface', 3],
  ['focus', 'background', 3],
];

const hexPattern = /^#[0-9A-Fa-f]{6}$/;
// A folder name becomes an import name, a URL scheme and an app id, so it starts with a letter and
// has no empty part between dashes. The API accepts these ids, up to 40 characters.
const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const idMaxLength = 40;
const familyPattern = /^[A-Za-z][A-Za-z0-9_]*$/;

/** The name the generated file gives a brand: "zz-sample" is "zzSample". */
function importName(id) {
  return id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

/** The iOS bundle id and Android package app.config.ts gives a brand. */
function appId(id) {
  return `com.${id.replace(/-/g, '')}.app`;
}

function channels(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex) {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG 2.x contrast ratio of two hex colors. */
function contrastRatio(a, b) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Hue in degrees and saturation and lightness in percent, as CSS's hsl() reads them. */
function hsl(hex) {
  const [r, g, b] = channels(hex).map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { hue: 0, saturation: 0, lightness: lightness * 100 };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue = (hue * 60 + 360) % 360;
  return { hue, saturation: saturation * 100, lightness: lightness * 100 };
}

/**
 * identity.md's Avoid list: a primary that is green, yellow-green, yellow or orange, which is
 * HSL hue 15 (red-orange) to 165 (emerald) with saturation above 25%. Returns why, or null.
 */
const avoidedHue = { from: 15, to: 165, minSaturation: 25 };
function avoidedPrimary(hex) {
  const { hue, saturation } = hsl(hex);
  if (hue >= avoidedHue.from && hue <= avoidedHue.to && saturation > avoidedHue.minSaturation) {
    return `is green, yellow-green, yellow or orange (hue ${Math.round(hue)}, saturation ${Math.round(saturation)}%), which identity.md avoids`;
  }
  return null;
}

/** Each identity.md pair below its ratio in this palette, as "text on background 3.20 < 4.5". */
function contrastFailures(palette) {
  return contrastPairs
    .map(([fg, bg, needs]) => ({ fg, bg, needs, ratio: contrastRatio(palette[fg], palette[bg]) }))
    .filter(({ ratio, needs }) => ratio < needs)
    .map(({ fg, bg, needs, ratio }) => `${fg} on ${bg} is ${ratio.toFixed(2)}:1, below ${needs}:1`);
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * Checks one brand.json. `id` is its folder name. `fileExists(path)`, when given, checks font and
 * license files relative to the folder. Returns a list of problems, each naming its field; empty
 * means the config is valid.
 */
function validateBrand(id, config, fileExists) {
  const problems = [];
  const fail = (field, message) => problems.push(`${field} ${message}`);

  if (!idPattern.test(id) || id.length > idMaxLength)
    fail(
      'the folder name',
      `"${id}" must be lowercase letters, digits and single dashes, start with a letter and be at most ${idMaxLength} characters`,
    );
  if (!isObject(config)) return [...problems, 'brand.json must hold an object'];

  const known = [
    'name',
    'default',
    'wordmark',
    'fonts',
    'fontLicense',
    'icon',
    'colors',
    'strings',
    'demoPeople',
  ];
  for (const key of Object.keys(config))
    if (!known.includes(key)) fail(key, 'is not a brand setting');

  if (!isText(config.name)) fail('name', 'must be the brand name, as text');
  if (config.default !== undefined && typeof config.default !== 'boolean')
    fail('default', 'must be true or false');

  const fonts = config.fonts;
  if (!isObject(fonts)) fail('fonts', `must set ${fontRoles.join(', ')}`);
  else {
    for (const role of fontRoles) {
      const font = fonts[role];
      if (!isObject(font)) {
        fail(`fonts.${role}`, 'is missing: give it a family and a file');
        continue;
      }
      if (typeof font.family !== 'string' || !familyPattern.test(font.family)) {
        fail(
          `fonts.${role}.family`,
          'must be a font name of letters, digits and underscores, starting with a letter',
        );
      }
      if (typeof font.file !== 'string' || !/^fonts\/[^/]+\.(ttf|otf)$/.test(font.file)) {
        fail(
          `fonts.${role}.file`,
          'must be a .ttf or .otf file in the fonts folder, like "fonts/Name.ttf"',
        );
      } else if (fileExists && !fileExists(font.file)) {
        fail(`fonts.${role}.file`, `"${font.file}" does not exist`);
      }
    }
    for (const role of Object.keys(fonts))
      if (!fontRoles.includes(role)) fail(`fonts.${role}`, 'is not a font role');
    const files = new Map();
    for (const role of fontRoles) {
      const font = fonts[role];
      if (!isObject(font)) continue;
      if (files.has(font.family) && files.get(font.family) !== font.file) {
        fail(`fonts.${role}`, `uses the family "${font.family}" with another file`);
      }
      files.set(font.family, font.file);
    }
  }

  if (
    typeof config.fontLicense !== 'string' ||
    !/^fonts\/[^/]+\.[A-Za-z]+$/.test(config.fontLicense)
  ) {
    fail(
      'fontLicense',
      'must be the fonts’ license file in the fonts folder, like "fonts/OFL.txt"',
    );
  } else if (fileExists && !fileExists(config.fontLicense)) {
    fail('fontLicense', `"${config.fontLicense}" does not exist`);
  }

  if (typeof config.icon !== 'string' || !/^[A-Za-z0-9_-]+\.png$/.test(config.icon)) {
    fail('icon', 'must be a square .png file in the brand’s folder, like "icon.png"');
  } else if (fileExists && !fileExists(config.icon)) {
    fail('icon', `"${config.icon}" does not exist`);
  }

  const wordmark = config.wordmark;
  if (!isObject(wordmark)) fail('wordmark', 'must set text, font, letterSpacing and style');
  else {
    if (!isText(wordmark.text)) fail('wordmark.text', 'must be text');
    if (!fontRoles.includes(wordmark.font))
      fail('wordmark.font', `must be one of ${fontRoles.join(', ')}`);
    if (typeof wordmark.letterSpacing !== 'number' || !Number.isFinite(wordmark.letterSpacing)) {
      fail('wordmark.letterSpacing', 'must be a number of points');
    }
    if (!wordmarkStyles.includes(wordmark.style))
      fail('wordmark.style', `must be "patch" or "plain"`);
  }

  const colors = config.colors;
  if (!isObject(colors)) fail('colors', 'must set a light and a dark palette');
  else {
    for (const key of Object.keys(colors))
      if (!schemes.includes(key)) fail(`colors.${key}`, 'is not a theme');
    for (const scheme of schemes) {
      const palette = colors[scheme];
      if (!isObject(palette)) {
        fail(`colors.${scheme}`, `is missing: it needs every role (${colorRoles.join(', ')})`);
        continue;
      }
      let complete = true;
      for (const role of colorRoles) {
        if (palette[role] === undefined) {
          fail(`colors.${scheme}.${role}`, 'is missing');
          complete = false;
        } else if (typeof palette[role] !== 'string' || !hexPattern.test(palette[role])) {
          fail(
            `colors.${scheme}.${role}`,
            `must be a hex color like #1A2B3C, not ${JSON.stringify(palette[role])}`,
          );
          complete = false;
        }
      }
      for (const role of Object.keys(palette)) {
        if (!colorRoles.includes(role)) fail(`colors.${scheme}.${role}`, 'is not a color role');
      }
      if (!complete) continue;
      for (const failure of contrastFailures(palette)) fail(`colors.${scheme}:`, failure);
      const avoided = avoidedPrimary(palette.primary);
      if (avoided) fail(`colors.${scheme}.primary`, avoided);
    }
  }

  const strings = config.strings;
  if (!isObject(strings)) fail('strings', `must set ${stringKeys.join(' and ')}`);
  else {
    for (const key of stringKeys) if (!isText(strings[key])) fail(`strings.${key}`, 'must be text');
    for (const key of Object.keys(strings))
      if (!stringKeys.includes(key)) fail(`strings.${key}`, 'is not a brand string');
  }

  const people = config.demoPeople;
  if (!Array.isArray(people) || people.length === 0)
    fail('demoPeople', 'must list the seeded people to sign in as');
  else {
    people.forEach((person, index) => {
      const field = `demoPeople[${index}]`;
      if (!isObject(person)) return fail(field, 'must be { name, role, email }');
      if (!isText(person.name)) fail(`${field}.name`, 'must be text');
      if (person.role !== 'customer' && person.role !== 'pro')
        fail(`${field}.role`, 'must be "customer" or "pro"');
      if (typeof person.email !== 'string' || !/^[^@\s]+@[^@\s]+$/.test(person.email)) {
        fail(`${field}.email`, 'must be an email');
      }
    });
  }

  return problems;
}

/**
 * Checks the set of brands together: exactly one default, and no two folders that would share an
 * import name or an app id ("lawn-co" and "lawnco"). Returns problems, like validateBrand.
 */
function validateBrandSet(configs) {
  const problems = [];
  const defaults = Object.entries(configs).filter(
    ([, config]) => isObject(config) && config.default === true,
  );
  if (defaults.length !== 1) {
    problems.push(
      `exactly one brand must say "default": true, and ${defaults.length} do (${defaults.map(([id]) => id).join(', ') || 'none'})`,
    );
  }
  for (const [what, derive] of [
    ['import name', importName],
    ['app id', appId],
  ]) {
    const seen = new Map();
    for (const id of Object.keys(configs)) {
      const value = derive(id);
      if (seen.has(value))
        problems.push(
          `the folders "${seen.get(value)}" and "${id}" would share the ${what} ${value}`,
        );
      else seen.set(value, id);
    }
  }
  return problems;
}

module.exports = {
  colorRoles,
  schemes,
  fontRoles,
  wordmarkStyles,
  stringKeys,
  contrastPairs,
  contrastRatio,
  hsl,
  avoidedHue,
  avoidedPrimary,
  importName,
  appId,
  contrastFailures,
  validateBrand,
  validateBrandSet,
};
