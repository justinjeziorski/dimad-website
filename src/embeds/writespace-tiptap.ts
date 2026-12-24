import { Editor, Mark, Node, mergeAttributes } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import Underline from "@tiptap/extension-underline";
import StarterKit from "@tiptap/starter-kit";
import {
  WriteSpaceSpellcheck,
  handleSpellcheckContextMenu,
  refreshSpellcheck,
  wordRangeAt
} from "./writespace-spellcheck";

type EditorHandle = {
  editor: Editor;
  setContent: (html: string, emitUpdate?: boolean) => void;
  getHTML: () => string;
  getText: () => string;
  isEmpty: () => boolean;
  focus: () => void;
  isActive: (name: string | Record<string, unknown>, attrs?: Record<string, unknown>) => boolean;
  insertHtml: (html: string) => void;
  insertText: (text: string) => void;
  setPlaceholder: (text: string) => void;
  undo: () => void;
  redo: () => void;
  selectAll: () => void;
  destroy: () => void;
  getSelectionRange: () => { from: number; to: number; empty: boolean };
  getFontSize: () => string;
  setFontSize: (size: string, range?: { from: number; to: number }) => void;
};

const FontSize = Mark.create({
  name: "fontSize",
  addAttributes() {
    return {
      size: {
        default: null,
        parseHTML: (element) => element.style.fontSize || null,
        renderHTML: (attributes) => {
          if (!attributes.size) return {};
          return { style: `font-size: ${attributes.size}` };
        }
      }
    };
  },
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (element) => ((element as HTMLElement).style.fontSize ? {} : false)
      }
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  }
});

type CreateOptions = {
  element: HTMLElement;
  content?: string;
  placeholder?: string;
  onUpdate?: (html: string, text: string) => void;
  onSelectionUpdate?: () => void;
  onLink?: () => void;
};

function escapeHtml(value: string) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function looksLikeHtml(value: string) {
  return /<[a-z][\s\S]*>/i.test(value);
}

function toEditorHtml(value: string) {
  const raw = String(value || "");
  if (!raw.trim()) return "<p></p>";
  if (looksLikeHtml(raw)) return raw;
  return raw
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function serializeHtml(editor: Editor) {
  const wrap = document.createElement("div");
  wrap.innerHTML = editor.getHTML();
  const charts: Array<{ chart: string; html: string }> = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "chart") {
      charts.push({
        chart: String(node.attrs.chart || "bar"),
        html: String(node.attrs.html || "")
      });
    }
  });
  wrap.querySelectorAll("div.ws-chart").forEach((el, index) => {
    const chart = charts[index];
    if (!chart) return;
    el.setAttribute("contenteditable", "false");
    el.setAttribute("data-chart", chart.chart);
    el.innerHTML = chart.html;
  });
  return wrap.innerHTML;
}

const Chart = Node.create({
  name: "chart",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      chart: {
        default: "bar",
        rendered: false,
        parseHTML: (element) => element.getAttribute("data-chart") || "bar"
      },
      html: {
        default: "",
        rendered: false,
        parseHTML: (element) => element.innerHTML || ""
      }
    };
  },
  parseHTML() {
    return [{ tag: "div.ws-chart", priority: 70 }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: "ws-chart",
        contenteditable: "false",
        "data-chart": node.attrs.chart
      })
    ];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "ws-chart";
      dom.contentEditable = "false";
      dom.dataset.chart = String(node.attrs.chart || "bar");
      dom.innerHTML = String(node.attrs.html || "");
      return { dom };
    };
  }
});

const Figure = Node.create({
  name: "figure",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: "",
        parseHTML: (element) => element.querySelector("img")?.getAttribute("src") || ""
      },
      alt: {
        default: "",
        parseHTML: (element) => element.querySelector("img")?.getAttribute("alt") || ""
      },
      caption: {
        default: "",
        parseHTML: (element) => element.querySelector("figcaption")?.textContent || ""
      }
    };
  },
  parseHTML() {
    return [{ tag: "figure", priority: 70 }];
  },
  renderHTML({ node }) {
    return [
      "figure",
      { class: "ws-figure" },
      ["img", { src: node.attrs.src, alt: node.attrs.alt, style: "max-width:100%" }],
      ["figcaption", {}, node.attrs.caption || ""]
    ];
  }
});

const ChecklistItem = Node.create({
  name: "checklistItem",
  content: "inline*",
  defining: true,
  addAttributes() {
    return {
      checked: {
        default: false,
        parseHTML: (element) => Boolean((element.querySelector("input[type=checkbox]") as HTMLInputElement | null)?.checked),
        renderHTML: (attributes) => (attributes.checked ? { "data-checked": "true" } : {})
      }
    };
  },
  parseHTML() {
    return [
      { tag: "li[data-type=checklist]" },
      {
        tag: "li",
        getAttrs: (element) => {
          const parent = (element as HTMLElement).parentElement;
          return parent && parent.classList.contains("ws-checklist") ? {} : false;
        }
      }
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "li",
      mergeAttributes(HTMLAttributes, { "data-type": "checklist" }),
      [
        "input",
        {
          type: "checkbox",
          contenteditable: "false",
          ...(node.attrs.checked ? { checked: "checked" } : {})
        }
      ],
      ["span", 0]
    ];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("li");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(node.attrs.checked);
      checkbox.contentEditable = "false";
      const content = document.createElement("span");
      checkbox.addEventListener("mousedown", (event) => event.preventDefault());
      checkbox.addEventListener("change", () => {
        if (typeof getPos !== "function") return;
        const pos = getPos();
        if (typeof pos !== "number") return;
        editor.commands.command(({ tr }) => {
          tr.setNodeMarkup(pos, undefined, { checked: checkbox.checked });
          return true;
        });
      });
      dom.append(checkbox, content);
      return {
        dom,
        contentDOM: content,
        update(updated) {
          if (updated.type.name !== "checklistItem") return false;
          checkbox.checked = Boolean(updated.attrs.checked);
          return true;
        }
      };
    };
  }
});

const Checklist = Node.create({
  name: "checklist",
  group: "block",
  content: "checklistItem+",
  parseHTML() {
    return [{ tag: "ul.ws-checklist", priority: 70 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["ul", mergeAttributes(HTMLAttributes, { class: "ws-checklist" }), 0];
  }
});

function createWriteSpaceEditor(options: CreateOptions): EditorHandle {
  const element = options.element;
  element.removeAttribute("contenteditable");
  element.classList.add("ws-tiptap");
  let placeholderText = options.placeholder || "Start typing...";

  const editor = new Editor({
    element,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
        underline: false
      }),
      Underline,
      FontSize,
      Link.configure({ openOnClick: false, autolink: true }),
      Placeholder.configure({
        placeholder: () => placeholderText
      }),
      Image.configure({ allowBase64: true, inline: false }),
      TableKit.configure({
        table: {
          HTMLAttributes: { class: "ws-table" },
          resizable: false
        }
      }),
      Chart,
      Figure,
      Checklist,
      ChecklistItem,
      WriteSpaceSpellcheck
    ],
    content: toEditorHtml(options.content || ""),
    editorProps: {
      attributes: {
        class: "ws-rich-body ws-prosemirror",
        spellcheck: "true",
        lang: "en-US",
        role: "textbox",
        "aria-multiline": "true"
      },
      handleDOMEvents: {
        mousedown: (view, event) => {
          if (event.button !== 2) return false;
          const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!coords) return false;
          const { selection } = view.state;
          if (!selection.empty && coords.pos >= selection.from && coords.pos <= selection.to) {
            return false;
          }
          const range = wordRangeAt(view.state.doc, coords.pos);
          if (!range) return false;
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, range.from, range.to)));
          return false;
        },
        click: (view, event) => {
          if (!(event.metaKey || event.ctrlKey) || event.button !== 0) return false;
          const target = event.target as HTMLElement | null;
          const link = target?.closest?.("a");
          if (!link || !view.dom.contains(link)) return false;
          const href = link.getAttribute("href");
          if (!href) return false;
          event.preventDefault();
          window.open(href, link.getAttribute("target") || "_blank", "noopener,noreferrer");
          return true;
        },
        contextmenu: (_view, event) => {
          const handled = handleSpellcheckContextMenu(editor, event, () => {
            refreshSpellcheck(editor);
            options.onUpdate?.(serializeHtml(editor), editor.getText({ blockSeparator: "\n" }));
            options.onSelectionUpdate?.();
          }, () => options.onLink?.());
          return handled;
        }
      },
      handleKeyDown: (_view, event) => {
        if (event.key !== "Tab") return false;
        event.preventDefault();
        editor.chain().focus().insertContent("\u2003\u2003").run();
        return true;
      }
    },
    onUpdate: ({ editor: current }) => {
      options.onUpdate?.(serializeHtml(current), current.getText({ blockSeparator: "\n" }));
    },
    onSelectionUpdate: () => {
      options.onSelectionUpdate?.();
    }
  });

  return {
    editor,
    setContent(html, emitUpdate = false) {
      editor.commands.setContent(toEditorHtml(html), { emitUpdate });
      refreshSpellcheck(editor);
    },
    getHTML() {
      return serializeHtml(editor);
    },
    getText() {
      return editor.getText({ blockSeparator: "\n" });
    },
    isEmpty() {
      return editor.isEmpty;
    },
    focus() {
      editor.commands.focus();
    },
    isActive(name, attrs) {
      return editor.isActive(name as string, attrs);
    },
    insertHtml(html) {
      try {
        editor.chain().focus().insertContent(html).run();
      } catch (err) {
        editor.chain().focus().insertContent(`<p>${escapeHtml(String(html || "").replace(/<[^>]+>/g, " "))}</p>`).run();
      }
    },
    insertText(text) {
      editor.chain().focus().insertContent(text).run();
    },
    setPlaceholder(text) {
      placeholderText = text || "";
      editor.view.dispatch(editor.state.tr);
    },
    undo() {
      editor.chain().focus().undo().run();
    },
    redo() {
      editor.chain().focus().redo().run();
    },
    selectAll() {
      editor.chain().focus().selectAll().run();
    },
    getSelectionRange() {
      const { from, to, empty } = editor.state.selection;
      return { from, to, empty };
    },
    getFontSize() {
      return String(editor.getAttributes("fontSize").size || "");
    },
    setFontSize(size, range) {
      const chain = editor.chain().focus();
      if (range && range.from !== range.to) chain.setTextSelection(range);
      chain.setMark("fontSize", { size }).run();
    },
    destroy() {
      editor.destroy();
    }
  };
}

declare global {
  interface Window {
    WRITESPACE_TIPTAP?: {
      create: typeof createWriteSpaceEditor;
    };
  }
}

if (typeof window !== "undefined") {
  window.WRITESPACE_TIPTAP = { create: createWriteSpaceEditor };
}

export { createWriteSpaceEditor };
