import { Decoration, Extension, type Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import nspell from "nspell";

type SpellError = {
  from: number;
  to: number;
  word: string;
};

declare module "@tiptap/core" {
  interface Storage {
    writeSpaceSpellcheck: {
      errors: SpellError[];
      ready: boolean;
    };
  }
}

type SpellEngine = {
  correct: (word: string) => boolean;
  suggest: (word: string) => string[];
  add: (word: string) => void;
};

const CUSTOM_DICT_KEY = "dimad_writespace_dictionary";
const WORD_PATTERN = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;
const EXTRA_WORDS = [
  "ahrefs",
  "dropship",
  "dropshipper",
  "dropshippers",
  "dropshipping",
  "ecommerce",
  "keychain",
  "keychains",
  "saas",
  "tiktok",
  "upwork"
];

let engine: SpellEngine | null = null;
let enginePromise: Promise<SpellEngine | null> | null = null;
let knownWords = new Set<string>();
const ignoredWords = new Set<string>();

function normalizeWord(word: string) {
  return word.replace(/’/g, "'");
}

function loadCustomDictionary() {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_DICT_KEY) || "[]");
    if (Array.isArray(saved)) {
      saved.forEach((word) => {
        if (typeof word === "string" && word.trim()) ignoredWords.add(word.trim().toLowerCase());
      });
    }
  } catch {
    /* ignore bad storage */
  }
}

function saveCustomDictionary() {
  localStorage.setItem(CUSTOM_DICT_KEY, JSON.stringify([...ignoredWords]));
}

function shouldSkipWord(word: string) {
  const clean = normalizeWord(word);
  if (clean.length < 2) return true;
  if (ignoredWords.has(clean.toLowerCase())) return true;
  if (clean === clean.toUpperCase()) return true;
  if (/[A-Z]/.test(clean.slice(1)) && /[a-z]/.test(clean)) return true;
  if (/\d/.test(clean)) return true;
  return false;
}

function stemCandidates(word: string) {
  const clean = normalizeWord(word).toLowerCase();
  const stems = [clean];
  if (clean.endsWith("'s") && clean.length > 3) stems.push(clean.slice(0, -2));
  else if (clean.endsWith("'") && clean.length > 2) stems.push(clean.slice(0, -1));
  return stems;
}

function isKnownWord(word: string) {
  if (!engine) return true;
  const clean = normalizeWord(word);
  if (engine.correct(clean) || engine.correct(clean.toLowerCase())) return true;
  return stemCandidates(clean).some((stem) => knownWords.has(stem) || engine!.correct(stem));
}

function isMisspelled(word: string) {
  if (!engine || shouldSkipWord(word)) return false;
  return !isKnownWord(word);
}

function suggestionsFor(word: string) {
  if (!engine) return [];
  const clean = normalizeWord(word);
  const suggestions = engine.suggest(clean);
  if (clean !== clean.toLowerCase()) {
    engine.suggest(clean.toLowerCase()).forEach((item) => {
      if (!suggestions.includes(item)) suggestions.push(item);
    });
  }
  return suggestions.slice(0, 6);
}

async function loadEngine() {
  if (engine) return engine;
  if (!enginePromise) {
    enginePromise = (async () => {
      try {
        const [affRes, dicRes, wordsRes] = await Promise.all([
          fetch("/dictionaries/en.aff"),
          fetch("/dictionaries/en.dic"),
          fetch("/dictionaries/en-words.json")
        ]);
        if (!affRes.ok || !dicRes.ok) return null;
        const [aff, dic] = await Promise.all([affRes.text(), dicRes.text()]);
        engine = nspell({ aff, dic });
        if (wordsRes.ok) {
          const words = (await wordsRes.json()) as unknown;
          if (Array.isArray(words)) {
            knownWords = new Set(
              words.filter((word): word is string => typeof word === "string").map((word) => word.toLowerCase())
            );
          }
        }
        EXTRA_WORDS.forEach((word) => {
          knownWords.add(word);
          engine?.add(word);
        });
        return engine;
      } catch {
        return null;
      }
    })();
  }
  return enginePromise;
}

function findErrors(doc: ProseMirrorNode) {
  const errors: SpellError[] = [];
  if (!engine) return errors;
  doc.descendants((block, blockPos) => {
    if (block.type.spec.code) return false;
    if (!block.isTextblock) return;
    let text = "";
    block.forEach((child) => {
      const code = child.marks.some((mark) => mark.type.spec.code);
      text += child.isText && !code ? child.text || "" : " ".repeat(child.nodeSize);
    });
    for (const match of text.matchAll(WORD_PATTERN)) {
      const word = match[0];
      if (!isMisspelled(word)) continue;
      const from = blockPos + 1 + (match.index || 0);
      errors.push({
        from,
        to: from + word.length,
        word
      });
    }
    return false;
  });
  return errors;
}

function ensureMenuStyles() {
  if (document.getElementById("ws-spell-style")) return;
  const style = document.createElement("style");
  style.id = "ws-spell-style";
  style.textContent = `
    .ws-spell-error {
      text-decoration-line: underline;
      text-decoration-style: wavy;
      text-decoration-color: #dc2626;
      text-decoration-thickness: 1.5px;
    }
    #ws-spell-menu {
      position: fixed;
      z-index: 500;
      min-width: 190px;
      max-width: 260px;
      background: #121018;
      border: 1px solid rgba(146,64,14,0.45);
      border-radius: 10px;
      padding: 4px;
      box-shadow: 0 18px 40px rgba(0,0,0,0.55);
    }
    #ws-spell-menu button {
      width: 100%;
      text-align: left;
      display: block;
      padding: 8px 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #fde68a;
      font-size: 12px;
      cursor: pointer;
    }
    #ws-spell-menu button:hover { background: rgba(245,158,11,0.12); color: #F59E0B; }
    #ws-spell-menu button.ws-spell-suggestion { font-weight: 700; color: #fff7d6; }
    #ws-spell-menu .ws-spell-empty { padding: 8px 10px; color: #94a3b8; font-size: 12px; }
    #ws-spell-menu .ws-spell-sep { height: 1px; margin: 4px 6px; background: rgba(146,64,14,0.35); }
  `;
  document.head.appendChild(style);
}

function hideSpellMenu() {
  document.getElementById("ws-spell-menu")?.remove();
}

function placeMenu(menu: HTMLElement, x: number, y: number) {
  const pad = 8;
  const rect = menu.getBoundingClientRect();
  const left = Math.min(x, window.innerWidth - rect.width - pad);
  const top = Math.min(y, window.innerHeight - rect.height - pad);
  menu.style.left = `${Math.max(pad, left)}px`;
  menu.style.top = `${Math.max(pad, top)}px`;
}

function showSpellMenu(options: {
  editor: Editor;
  x: number;
  y: number;
  from: number;
  to: number;
  word: string;
  suggestions: string[];
  misspelled: boolean;
  linked: boolean;
  onChange: () => void;
  onLink: () => void;
}) {
  hideSpellMenu();
  ensureMenuStyles();
  const menu = document.createElement("div");
  menu.id = "ws-spell-menu";
  menu.setAttribute("role", "menu");

  if (options.misspelled && options.suggestions.length) {
    options.suggestions.forEach((suggestion) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ws-spell-suggestion";
      button.textContent = suggestion;
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => {
        options.editor
          .chain()
          .focus()
          .insertContentAt({ from: options.from, to: options.to }, suggestion)
          .run();
        hideSpellMenu();
        options.onChange();
      });
      menu.appendChild(button);
    });
  } else if (options.misspelled) {
    const empty = document.createElement("div");
    empty.className = "ws-spell-empty";
    empty.textContent = "No suggestions";
    menu.appendChild(empty);
  }

  if (options.misspelled) {
    const sep = document.createElement("div");
    sep.className = "ws-spell-sep";
    menu.appendChild(sep);
  }

  const addButton = (label: string, action: () => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      action();
      hideSpellMenu();
      options.onChange();
    });
    menu.appendChild(button);
  };

  if (options.misspelled) {
    addButton("Add to dictionary", () => {
      ignoredWords.add(normalizeWord(options.word).toLowerCase());
      saveCustomDictionary();
    });
    addButton("Ignore", () => {
      ignoredWords.add(normalizeWord(options.word).toLowerCase());
    });
  }
  addButton(options.linked ? "Edit link" : "Link", () => {
    options.onLink();
  });
  if (options.linked) {
    addButton("Open link", () => {
      const href = options.editor.getAttributes("link").href;
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    });
    addButton("Remove link", () => {
      options.editor.chain().focus().extendMarkRange("link").unsetLink().run();
    });
  }
  addButton("Cut", () => {
    options.editor.chain().focus().setTextSelection({ from: options.from, to: options.to }).run();
    document.execCommand("cut");
  });
  addButton("Copy", () => {
    options.editor.chain().focus().setTextSelection({ from: options.from, to: options.to }).run();
    document.execCommand("copy");
  });
  addButton("Paste", () => {
    options.editor.chain().focus().run();
    document.execCommand("paste");
  });

  document.body.appendChild(menu);
  placeMenu(menu, options.x, options.y);
}

export function wordRangeAt(doc: Editor["state"]["doc"], pos: number) {
  const $pos = doc.resolve(pos);
  if (!$pos.parent.isTextblock) return null;
  const text = $pos.parent.textBetween(0, $pos.parent.content.size, "\0", "\0");
  const offset = $pos.parentOffset;
  for (const match of text.matchAll(WORD_PATTERN)) {
    const start = match.index || 0;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) {
      return { from: $pos.start() + start, to: $pos.start() + end, word: match[0] };
    }
  }
  return null;
}

export const WriteSpaceSpellcheck = Extension.create({
  name: "writeSpaceSpellcheck",
  addStorage() {
    return {
      errors: [] as SpellError[],
      ready: false
    };
  },
  addDecorations() {
    return {
      update: "document",
      create: ({ state }) => {
        if (!this.storage.ready) return [];
        const errors = findErrors(state.doc);
        this.storage.errors = errors;
        return errors
          .filter((error) => error.to <= state.doc.content.size)
          .map((error) => Decoration.Inline(error.from, error.to, { class: "ws-spell-error" }));
      }
    };
  },
  onCreate() {
    loadCustomDictionary();
    ensureMenuStyles();
    const refresh = () => {
      if (!this.storage.ready) return;
      this.editor.commands.updateDecorations("writeSpaceSpellcheck");
      window.dispatchEvent(new Event("ws-spellcheck-refresh"));
    };
    void loadEngine().then((loaded) => {
      if (!loaded || this.editor.isDestroyed) return;
      this.storage.ready = true;
      this.editor.view.dom.setAttribute("spellcheck", "false");
      refresh();
    });
    this.editor.on("update", refresh);
    const hide = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("#ws-spell-menu")) return;
      hideSpellMenu();
    };
    document.addEventListener("mousedown", hide);
    document.addEventListener("scroll", hide, true);
    this.editor.on("destroy", () => {
      document.removeEventListener("mousedown", hide);
      document.removeEventListener("scroll", hide, true);
      hideSpellMenu();
    });
  }
});

export function handleSpellcheckContextMenu(
  editor: Editor,
  event: MouseEvent,
  onChange: () => void,
  onLink: () => void = () => undefined
) {
  const coords = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!coords) return false;
  event.preventDefault();
  const { from, to, empty } = editor.state.selection;
  const clickedInsideSelection = !empty && coords.pos >= from && coords.pos <= to;
  const range = wordRangeAt(editor.state.doc, coords.pos);
  if (!clickedInsideSelection && range) {
    editor.chain().focus().setTextSelection({ from: range.from, to: range.to }).run();
  } else {
    editor.chain().focus().run();
  }
  const selected = editor.state.selection;
  const word = range?.word || editor.state.doc.textBetween(selected.from, selected.to, " ");
  const misspelled = Boolean(engine && range && isMisspelled(range.word));
  showSpellMenu({
    editor,
    x: event.clientX,
    y: event.clientY,
    from: selected.from,
    to: selected.to,
    word,
    suggestions: misspelled && range ? suggestionsFor(range.word) : [],
    misspelled,
    linked: editor.isActive("link"),
    onChange,
    onLink
  });
  return true;
}

export function refreshSpellcheck(editor: Editor) {
  if (!editor.storage.writeSpaceSpellcheck?.ready) return;
  editor.commands.updateDecorations("writeSpaceSpellcheck");
  window.dispatchEvent(new Event("ws-spellcheck-refresh"));
}
