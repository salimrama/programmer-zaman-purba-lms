"use client";

import {
  Extension,
  Node,
  ReactNodeViewRenderer,
  mergeAttributes,
} from "@tiptap/react";
import {
  ArticleImageNodeView,
  ArticleSlideNodeView,
  ArticleVideoNodeView,
  CalloutNodeView,
  LegacyImageNodeView,
} from "./NodeViews";
import {
  ARTICLE_BLOCK_ALIGNS,
  ARTICLE_IMAGE_SIZES,
  CALLOUT_VARIANTS,
} from "@/lib/article-media/document";

export const ArticleTextAlign = Extension.create({
  name: "articleTextAlign",
  addGlobalAttributes() {
    return [
      {
        types: ["heading", "paragraph"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => element.style.textAlign || null,
            renderHTML: (attributes) => {
              if (
                typeof attributes.textAlign !== "string" ||
                !attributes.textAlign
              ) {
                return {};
              }
              return { style: `text-align: ${attributes.textAlign}` };
            },
          },
        },
      },
    ];
  },
});

export const ArticleCallout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  isolating: true,
  addAttributes() {
    return {
      variant: {
        default: "tip",
        parseHTML: (element) =>
          element.getAttribute("data-variant") ?? "tip",
        renderHTML: (attributes) => ({
          "data-variant":
            typeof attributes.variant === "string" ? attributes.variant : "tip",
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-callout": "",
        class: "article-callout",
      }),
      0,
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

export const ArticleImage = Node.create({
  name: "articleImage",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) =>
          element.getAttribute("data-src") ??
          element.querySelector("img")?.getAttribute("src") ??
          null,
      },
      alt: {
        default: "",
        parseHTML: (element) =>
          element.querySelector("img")?.getAttribute("alt") ?? "",
      },
      caption: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-caption") ?? "",
      },
      size: {
        default: "full",
        parseHTML: (element) => element.getAttribute("data-size") ?? "full",
      },
      align: {
        default: "center",
        parseHTML: (element) => element.getAttribute("data-align") ?? "center",
      },
    };
  },
  parseHTML() {
    return [{ tag: "figure[data-article-image]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const src = typeof HTMLAttributes.src === "string" ? HTMLAttributes.src : "";
    const alt = typeof HTMLAttributes.alt === "string" ? HTMLAttributes.alt : "";
    const caption =
      typeof HTMLAttributes.caption === "string" ? HTMLAttributes.caption : "";
    return [
      "figure",
      {
        "data-article-image": "",
        "data-src": src,
        "data-caption": caption,
        "data-size": String(HTMLAttributes.size ?? "full"),
        "data-align": String(HTMLAttributes.align ?? "center"),
      },
      ["img", { src, alt }],
      ...(caption ? [["figcaption", {}, caption]] : []),
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ArticleImageNodeView);
  },
});

export const LegacyArticleImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: "" },
      title: { default: null },
      width: { default: null },
      height: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: "img[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ReactNodeViewRenderer(LegacyImageNodeView);
  },
});

export const ArticleVideo = Node.create({
  name: "articleVideo",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      source: {
        default: "YOUTUBE",
        parseHTML: (element) =>
          element.getAttribute("data-source") ?? "YOUTUBE",
      },
      url: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-url") ?? "",
      },
      caption: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-caption") ?? "",
      },
      size: {
        default: "full",
        parseHTML: (element) => element.getAttribute("data-size") ?? "full",
      },
      align: {
        default: "center",
        parseHTML: (element) => element.getAttribute("data-align") ?? "center",
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-article-video]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        "data-article-video": "",
        "data-source": String(HTMLAttributes.source ?? "YOUTUBE"),
        "data-url": String(HTMLAttributes.url ?? ""),
        "data-caption": String(HTMLAttributes.caption ?? ""),
        "data-size": String(HTMLAttributes.size ?? "full"),
        "data-align": String(HTMLAttributes.align ?? "center"),
      },
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ArticleVideoNodeView);
  },
});

export const ArticleSlide = Node.create({
  name: "articleSlide",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      pdfPath: { default: null },
      originalPath: { default: null },
      fileName: { default: "Slide" },
      pageCount: { default: null },
      fileSizeBytes: { default: null },
      allowDownload: { default: true },
      caption: { default: "" },
      size: { default: "full" },
      align: { default: "center" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-article-slide]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      {
        "data-article-slide": "",
        "data-pdf-path": String(HTMLAttributes.pdfPath ?? ""),
        "data-original-path": String(HTMLAttributes.originalPath ?? ""),
        "data-file-name": String(HTMLAttributes.fileName ?? ""),
      },
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ArticleSlideNodeView);
  },
});

export const ARTICLE_EDITOR_EXTENSIONS = [
  ArticleTextAlign,
  ArticleCallout,
  ArticleImage,
  LegacyArticleImage,
  ArticleVideo,
  ArticleSlide,
];

export const ARTICLE_SIZE_VALUES = ARTICLE_IMAGE_SIZES;
export const ARTICLE_ALIGN_VALUES = ARTICLE_BLOCK_ALIGNS;
export const ARTICLE_CALLOUT_VALUES = CALLOUT_VARIANTS;
