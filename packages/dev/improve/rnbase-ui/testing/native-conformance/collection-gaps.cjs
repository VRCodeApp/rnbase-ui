const { join } = require("node:path");
const nativeServer = require("#selection-native-server");
const { menuFile, menuRows, menubarFile, menubarRows } = require("#anchored-touch-scroll-catalog");
const {
  findAll,
  isTest,
  readSource,
  testFiles,
  testName,
  upstreamReact,
  upstreamPath,
} = require("#upstream");

const touchScrollLockTitles = Object.fromEntries(
  ["Select", "Combobox"].map((name) => [
    name,
    [
      "applies scroll lock when a touch-opened popup covers the viewport width",
      "does not apply scroll lock when a touch-opened popup is narrower than the viewport",
    ].map((title) => `<${name}.Root /> › scroll locking › touch scroll lock › ${title}`),
  ]),
);

const families = ["autocomplete", "combobox", "context-menu", "menu", "menubar", "select"];

function browserReason(file, title, body) {
  if (
    file === "src/menu/root/MenuRoot.test.tsx" &&
    title.endsWith(" › closes with a `detail === 0` click event on keyboard item activation") &&
    /as MouseEvent\)\.detail/.test(body)
  ) {
    return "DOM MouseEvent.detail is absent from the native Android View activation payload.";
  }
  if (
    file.endsWith("/ComboboxList.test.tsx") &&
    / › sets aria-readonly on the (?:Autocomplete )?listbox when the root is readOnly$/.test(title)
  ) {
    return "DOM listbox aria-readonly state. Native View accessibility state has no read-only property.";
  }
  if (file.endsWith("/ComboboxItem.test.tsx")) {
    if (
      title.endsWith(
        "prevents default on mousedown so pointer selection does not steal input focus",
      )
    ) {
      return "Calling preventDefault on a DOM MouseEvent to suppress the browser's mousedown focus transfer.";
    }
    if (
      title.endsWith(
        "clicking a hash link inside an item does not select and closes popup (anchor with #hash)",
      )
    ) {
      return "The rendered HTML anchor activates a fragment in the current document. The native anchor opens scheme-qualified URIs and has no document-fragment action.";
    }
  }
  if (file.endsWith("/MenuFilterRoot.webkit.test.tsx")) {
    return "WebKit and VoiceOver compatibility branch for DOM aria-selected on virtual focus";
  }
  if (file.endsWith("/ComboboxStatus.iOS.test.tsx")) {
    return "iOS browser user-agent branch of the DOM live-region text mutation";
  }
  if (file.endsWith("/MenuSubmenuTrigger.voiceOver.test.tsx")) {
    return "Browser VoiceOver platform flag controlling DOM expanded-state announcements";
  }
  if (
    /(?:restores the marker|initial text mutation)/.test(title) &&
    /INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY|\\u2060/.test(body)
  ) {
    return "DOM live-region word-joiner mutation and its timed restoration";
  }
  if (
    /\bhidden (?:input|control)\b/.test(title) &&
    /getHiddenControl\(|hiddenInput\.(?:type|tagName)|hiddenInput\).toHaveAttribute\(/.test(body)
  ) {
    return "Focus or DOM attributes of the HTML-only hidden form control";
  }
  if (/inspects|extends/.test(title) && /\.toHaveClass\(/.test(body)) {
    return "DOM class-token propagation from an HTML render element";
  }
  if (/\bautofill\b/i.test(title) && /hide|input|change|ReplacementText/i.test(body)) {
    return "HTML browser autofill dispatched through a form input or InputEvent.insertReplacementText";
  }
  if (
    /(?:server.render|before hydration|across hydration)/i.test(title) &&
    !Object.values(nativeServer.dedicatedCases[file.slice("src/".length)] ?? {}).some((titles) =>
      titles.includes(title),
    ) &&
    /\b(?:renderToString|renderToStaticMarkup|hydrate|hydrateRoot)\b/.test(body)
  ) {
    return "HTML serialization and hydration through the React DOM renderer";
  }
  if (/\bscroll lock\b/i.test(title) && /\bisScrollLocked\(/.test(body)) {
    if (file === `src/${menuFile}` && menuRows.some((row) => row.title === title)) return undefined;
    if (file === `src/${menubarFile}` && menubarRows.some((row) => row.title === title))
      return undefined;
    if (
      Object.entries(touchScrollLockTitles).some(
        ([family, titles]) =>
          file === `src/${family.toLowerCase()}/root/${family}Root.test.tsx` &&
          titles.includes(title),
      )
    )
      return undefined;
    return "Document scroll lock measured on the browser viewport";
  }
  if (/\bshadow root\b/i.test(title) && /\battachShadow\(/.test(body)) {
    return "DOM ShadowRoot event retargeting or portal ownership";
  }
  if (/\bportal ownership\b/i.test(title) && /data-base-ui-portal|aria-owns/.test(body)) {
    return "DOM portal owner element and browser ARIA ownership relation";
  }
  if (
    file.endsWith("/ContextMenuTrigger.test.tsx") &&
    /native context menu/i.test(title) &&
    /\b(?:MouseEvent|document|dispatchEvent)\b/.test(body)
  ) {
    return "Browser contextmenu default action or a document-level mouseup listener";
  }
  if (
    /\.getAnimations\(|['"]getAnimations['"]/.test(body) &&
    /transition|animation|instant|ending|closing|trigger/i.test(title)
  ) {
    return "Web Animations API controlling a CSS transition on a DOM element";
  }
}

function collectionBrowserGaps() {
  return families.flatMap((family) =>
    testFiles(join(upstreamReact, "src", family)).flatMap((filename) => {
      const file = upstreamPath(filename);
      const source = readSource(filename);
      return findAll(source, isTest).flatMap((test) => {
        const title = testName(test);
        const reason = browserReason(file, title, test.arguments[1].getText(source));
        return reason ? [{ file, title, reason, status: "browser-only" }] : [];
      });
    }),
  );
}

module.exports = { collectionBrowserGaps, touchScrollLockTitles };
