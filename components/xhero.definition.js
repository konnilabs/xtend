import { XIcon } from './xicon.definition.js';
import { componentState, markManagedComponentClass, componentListen, isManagedComponent, getManagedContext } from './native-managed.js';
import { managedProfile } from './native-ui-profiles.js';
import { xtendState } from './xtend-state.definition.js';
import {prepareManagedHero,managedHeroPresentation,applyManagedHeroPresentation,connectManagedHeroPresentation} from './native-hero-presentation.js';
import { managedColor, managedImageURL, managedImageCSS } from './native-style-values.js';

const heroColorAttributes = ['background', 'background-light', 'background-dark', 'overlay-light', 'overlay-dark', 'font-color', 'font-color-light', 'font-color-dark'];
function classicHeroPresentation(element) {
  const values = {};
  for (const name of heroColorAttributes) {
    const value = element.getAttribute(name);
    if (value) values[name] = managedColor(element, value, name);
  }
  const align = element.getAttribute('align') || 'center';
  const vertical = element.getAttribute('vertical-align') || 'center';
  if (!['left', 'center', 'right', 'start', 'end', 'justify', 'match-parent'].includes(align)) throw new TypeError('Invalid Hero align');
  if (!['top', 'center', 'bottom'].includes(vertical)) throw new TypeError('Invalid Hero vertical-align');
  const image = element.getAttribute('background-image');
  return { values, align, vertical, image: image ? managedImageURL(element, image) : null };
}

function applyClassicHeroPresentation(element, checked) {
  const hero = element.shadowRoot.querySelector('.hero');
  if (!hero) return;
  const theme = element.ownerDocument.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  element.toggleAttribute('data-theme-dark', theme === 'dark');
  const values = checked.values;
  for (const property of ['--hero-bg', '--hero-text', '--overlay-color']) element.style.removeProperty(property);
  if (values['background-' + theme]) element.style.setProperty('--hero-bg', values['background-' + theme]);
  if (values['overlay-' + theme]) element.style.setProperty('--overlay-color', values['overlay-' + theme]);
  const color = values['font-color-' + theme] || values['font-color'];
  if (color) element.style.setProperty('--hero-text', color);
  const background = values['background-' + theme] || values.background;
  if (background) hero.style.backgroundColor = background;
  else hero.style.removeProperty('background-color');
  hero.classList.toggle('has-bgimg', !!checked.image);
  if (checked.image) {
    hero.style.backgroundImage = managedImageCSS(checked.image);
    hero.style.backgroundSize = 'cover';
    hero.style.backgroundPosition = 'center';
  } else {
    for (const property of ['background-image', 'background-size', 'background-position']) hero.style.removeProperty(property);
  }
}

// <x-hero>
class XHero extends HTMLElement {
  static get xtendComponentContract() {
    return {
      schema: "xtend.component.contract.v2",
      tag: "x-hero",
      profiles: ["display"],
      maturity: "ux-ready"
    };
  }

  static get xtendRmtMetadata() {
    return {
      schema: "xtend.rmt.component-contract.v1",
      adapter: "xtend.component",
      schedule: "component.shell.render",
      kernelBoundary: "no-rmt-kernel-import-of-xtend-types"
    };
  }

  static get xtendScaffoldA11yProfile() {
    return {
      schema: "xtend.a11y.screenreader-signals.v1",
      role: "banner",
      accessibleName: "Hero Section",
      focusStrategy: "content-first"
    };
  }

  static get xtendScaffoldPerformanceProfile() {
    return {
      schema: "xtend.performance.component-profile.v1",
      performanceProfile: "display",
      budgetClass: "display-layout",
      lane: "visible",
      hydrationPolicy: "visible",
      criticalMeasurements: ["xtend.hero.render", "xtend.layout.measure"],
      idleOrBackgroundAllowed: false
    };
  }

  static get xtendLayoutStabilityProfile() {
    return {
      schema: "xtend.layout-stability.v1",
      componentRef: "x-hero",
      minBlockSize: "var(--hero-reserved-block-size, var(--xtend-layout-reserved-block-size, clamp(12rem, 30vw, 22rem)))",
      intrinsicSize: "auto var(--hero-reserved-block-size, 18rem)",
      slotReserve: ["default", "title", "subtitle", "actions"],
      hydrationShiftPolicy: "no-geometry-shift",
      shellFirstCompatible: true,
      lazyLoadingCompatible: true
    };
  }

  static get xtendLayoutDisplayMediaUxProfile() {
    return {
      schema: "xtend.component.layout-display-media-ux-profile.v1",
      componentRef: "x-hero",
      family: "display-hero",
      role: "banner",
      contentKind: "hero-media-copy",
      responsiveStrategy: "fluid-content-box",
      lazyPolicy: "visible-hydrate",
      overflowPolicy: "viewport-bounded",
      aspectRatio: "viewport-or-content",
      signatureDesign: {
        note: "Immersive enterprise hero with editorial depth, media-safe surfaces and tokenized title/content composition.",
        tokenStrategy: "layout tokens back hero surface, text, overlay, content width, spacing, radius, media radius, focus and elevation.",
        themeExpectation: "brands can move from quiet application hero to image-led campaign surface through CSS tokens and attributes."
      },
      events: ["hero-rendered", "hero-animated"],
      commands: ["render", "measure", "layout", "snapshot"],
      stateKey: "xhero-state-<id>",
      schedule: "component.shell.render",
      fabric: { lane: "visible", diagnosticsLane: "diagnostics", api: "@xtend-fabric" },
      rmt: { adapter: "xtend.component", kernelBoundary: "no-rmt-kernel-import-of-xtend-types" }
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._unsubscribeState = null;
  }

  connectedCallback() {
    this.render();
    this.applyTheme();
    this.dispatchEvent(new CustomEvent("hero-rendered"));

    if (this.hasAttribute("animate")) {
      requestAnimationFrame(() => {
        const content = this.shadowRoot.querySelector(".content");
        content.classList.add("show");
        this.dispatchEvent(new CustomEvent("hero-animated"));
      });
    }

    const observer = new MutationObserver(() => this.applyTheme());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this._observer = observer;

    // Add scroll button functionality
    const scrollButton = this.shadowRoot.querySelector(".scroll-button");
    if (scrollButton) {
      scrollButton.addEventListener("click", () => this.scrollPast());
    }

    // Unique ID for state management
    if (!this.id) this.id = `xhero-${Math.random().toString(36).slice(2, 10)}`;

    // Set initial state
    componentState(this, xtendState).set(`xhero-state-${this.id}`, {
      background: this.getAttribute("background"),
      backgroundLight: this.getAttribute("background-light"),
      backgroundDark: this.getAttribute("background-dark"),
      backgroundImage: this.getAttribute("background-image"),
      align: this.getAttribute("align"),
      verticalAlign: this.getAttribute("vertical-align"),
      fullheight: this.hasAttribute("fullheight"),
      overlay: this.hasAttribute("overlay"),
      overlayLight: this.getAttribute("overlay-light"),
      overlayDark: this.getAttribute("overlay-dark"),
      animate: this.hasAttribute("animate"),
      scrollButton: this.hasAttribute("scroll-button"),
      fontColor: this.getAttribute("font-color"),
      fontColorLight: this.getAttribute("font-color-light"),
      fontColorDark: this.getAttribute("font-color-dark")
    });

    // Subscribe to state changes, for example external control
    this._unsubscribeState = componentState(this, xtendState).subscribe((key, value) => {
      if (key === `xhero-state-${this.id}` && typeof value === "object") {
        if (value.background !== undefined) this.setAttribute("background", value.background);
        if (value.backgroundLight !== undefined) this.setAttribute("background-light", value.backgroundLight);
        if (value.backgroundDark !== undefined) this.setAttribute("background-dark", value.backgroundDark);
        if (value.backgroundImage !== undefined) this.setAttribute("background-image", value.backgroundImage);
        if (value.align !== undefined) this.setAttribute("align", value.align);
        if (value.verticalAlign !== undefined) this.setAttribute("vertical-align", value.verticalAlign);
        if (value.fullheight !== undefined) {
          if (value.fullheight) this.setAttribute("fullheight", "");
          else this.removeAttribute("fullheight");
        }
        if (value.overlay !== undefined) {
          if (value.overlay) this.setAttribute("overlay", "");
          else this.removeAttribute("overlay");
        }
        if (value.overlayLight !== undefined) this.setAttribute("overlay-light", value.overlayLight);
        if (value.overlayDark !== undefined) this.setAttribute("overlay-dark", value.overlayDark);
        if (value.animate !== undefined) {
          if (value.animate) this.setAttribute("animate", "");
          else this.removeAttribute("animate");
        }
        if (value.scrollButton !== undefined) {
          if (value.scrollButton) this.setAttribute("scroll-button", "");
          else this.removeAttribute("scroll-button");
        }
        if (value.fontColor !== undefined) this.setAttribute("font-color", value.fontColor);
        if (value.fontColorLight !== undefined) this.setAttribute("font-color-light", value.fontColorLight);
        if (value.fontColorDark !== undefined) this.setAttribute("font-color-dark", value.fontColorDark);
        this.render();
        this.applyTheme();
      }
    });
  }

  disconnectedCallback() {
    if (this._observer) this._observer.disconnect();
    if (this._unsubscribeState) this._unsubscribeState();
  }

  static get observedAttributes() {
    return [
      "background", "background-light", "background-dark", "background-image", "align", "vertical-align", "fullheight", "overlay", "overlay-light", "overlay-dark", "animate", "scroll-button", "font-color", "font-color-light", "font-color-dark", "text-box"
    ];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue) {
      this.render();
      // Update state
      if (this.id) {
        componentState(this, xtendState).set(`xhero-state-${this.id}`, {
          background: this.getAttribute("background"),
          backgroundLight: this.getAttribute("background-light"),
          backgroundDark: this.getAttribute("background-dark"),
          backgroundImage: this.getAttribute("background-image"),
          align: this.getAttribute("align"),
          verticalAlign: this.getAttribute("vertical-align"),
          fullheight: this.hasAttribute("fullheight"),
          overlay: this.hasAttribute("overlay"),
          overlayLight: this.getAttribute("overlay-light"),
          overlayDark: this.getAttribute("overlay-dark"),
          animate: this.hasAttribute("animate"),
          scrollButton: this.hasAttribute("scroll-button"),
          fontColor: this.getAttribute("font-color"),
          fontColorLight: this.getAttribute("font-color-light"),
          fontColorDark: this.getAttribute("font-color-dark"),
          textBox: this.getAttribute("text-box") === "true"
        });
      }
    }
  }

  applyTheme() {
    applyClassicHeroPresentation(this, classicHeroPresentation(this));
  }

  scrollPast() {
    const heroHeight = this.shadowRoot.querySelector(".hero").offsetHeight;
    window.scrollBy({
      top: heroHeight,
      behavior: "smooth",
    });
  }

  _prepareManagedHero(context) { prepareManagedHero(this,context); }
  _connectManagedHeroPresentation() { connectManagedHeroPresentation(this); }

  render() {
    const managed=getManagedContext(this);
    if(managed&&!managed.isActive())return;
    // Validate every author value before replacing the template. Values reach
    // only typed CSSOM properties, never the HTML parser or a stylesheet.
    const presentation = managed ? managedHeroPresentation(this,managed) : classicHeroPresentation(this);
    const fullHeight = this.hasAttribute("fullheight");
    const overlay = this.hasAttribute("overlay");
    const align = presentation.align;
    const verticalAlign = presentation.vertical;
    const scrollButton = this.hasAttribute("scroll-button");
    const textBox = this.getAttribute("text-box") === "true";

    // Determine horizontal and vertical alignment
    const justify = align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
    const alignItems = verticalAlign === "top" ? "flex-start" : verticalAlign === "bottom" ? "flex-end" : "center";

    const style = `
      <style>
        :host {
          --xtend-layout-surface-default: #ffffff;
          --xtend-layout-text-default: #000000;
          --xtend-layout-overlay-default: rgba(255, 255, 255, 0.18);
          --hero-max-width: var(--xtend-layout-content-max, 900px);
          --hero-radius: var(--xtend-layout-radius, 1.2em);
          --hero-media-radius: var(--xtend-layout-media-radius, var(--hero-radius));
          --hero-blur: var(--xtend-layout-backdrop-blur, 14px);
          --hero-shadow: var(--xtend-layout-elevation, 0 4px 24px 0 rgba(40,60,120,0.10), 0 1.5px 6px 0 rgba(40,60,120,0.08));
          --hero-content-gap: var(--xtend-layout-gap, 1rem);
          --hero-grid-min: var(--xtend-layout-grid-min, minmax(0, 1fr));
          display: block;
          color: var(--hero-text, var(--xtend-layout-text, var(--xtend-layout-text-default)));
          font-family: var(--hero-font-family, var(--xtend-layout-font-family, inherit));
          max-width: 100%;
          min-width: 0;
          min-block-size: var(--hero-reserved-block-size, var(--xtend-layout-reserved-block-size, auto));
          contain-intrinsic-size: auto var(--hero-reserved-block-size, var(--xtend-layout-reserved-block-size, 18rem));
          box-sizing: border-box;
        }
        :host([data-theme-dark]) {
          --xtend-layout-surface-default: #121212;
          --xtend-layout-text-default: #ffffff;
          --xtend-layout-overlay-default: rgba(0, 0, 0, 0.42);
        }

        .hero {
          position: relative;
          background-color: var(--hero-bg, var(--xtend-layout-surface, var(--xtend-layout-surface-default)));
          min-height: var(--hero-reserved-block-size, var(--xtend-layout-reserved-block-size, auto));
          display: flex;
          justify-content: center;
          align-items: center;
          text-align: center;
          padding: var(--hero-padding, var(--xtend-layout-spacing, 3.5rem 1.5rem 3.5rem 1.5rem));
          box-sizing: border-box;
          overflow: hidden;
          width: 100%;
          max-width: 100%;
          min-width: 0;
          margin: 0;
          border-radius: var(--hero-media-radius);
          box-shadow: var(--hero-shadow);
          backdrop-filter: blur(var(--hero-blur));
        }
        .hero[fullheight], .hero.fullheight {
          min-height: 100vh;
          width: 100% !important;
          max-width: 100vw !important;
          min-width: 0;
          margin: 0 !important;
          border-radius: 0 !important;
          box-shadow: none;
        }

        .hero.has-bgimg {
          background-color: var(--hero-media-bg, var(--xtend-layout-media-surface, rgba(40,60,120,0.10)));
          box-shadow: none;
          backdrop-filter: none;
        }

        .overlay {
          content: "";
          position: absolute;
          top: 0; left: 0;
          width: 100%;
          height: 100%;
          background-color: var(--overlay-color, var(--xtend-layout-overlay, var(--xtend-layout-overlay-default, rgba(0, 0, 0, 0.4))));
          z-index: 0;
          border-radius: var(--hero-media-radius);
        }

        .content {
          position: relative;
          z-index: 1;
          opacity: 0;
          transform: translateY(20px);
          transition: opacity 0.6s ease-out, transform 0.6s ease-out;
          width: 100%;
          max-width: var(--hero-content-max-width, var(--xtend-layout-content-max, 700px));
          min-width: 0;
          margin: var(--hero-content-margin, 0 auto);
          font-size: var(--hero-font-size, clamp(1rem, 2.5vw, 2rem));
          background: var(--hero-content-bg, var(--xtend-layout-surface, rgba(255,255,255,0.10)));
          border-radius: var(--hero-content-radius, var(--xtend-layout-radius, 1em));
          box-shadow: var(--hero-content-shadow, var(--xtend-layout-elevation, 0 2px 8px rgba(40,60,120,0.10)));
          backdrop-filter: var(--hero-content-backdrop-filter, blur(8px));
          padding: var(--hero-content-padding, var(--xtend-layout-spacing, 2.2rem 2rem));
          box-sizing: border-box;
          overflow-wrap: anywhere;
          display: grid;
          gap: var(--hero-content-gap);
        }

        .content.show {
          opacity: 1;
          transform: translateY(0);
        }

        .scroll-button {
          position: absolute;
          bottom: 1rem;
          left: 50%;
          transform: translateX(-50%);
          background: var(--scroll-button-bg, var(--xtend-layout-control-surface, rgba(0, 0, 0, 0.6)));
          color: var(--scroll-button-color, var(--xtend-layout-control-text, #fff));
          border: var(--scroll-button-border, 1px solid var(--xtend-layout-border-color, transparent));
          border-radius: 50%;
          width: 3rem;
          height: 3rem;
          display: flex;
          justify-content: center;
          align-items: center;
          cursor: pointer;
          font-size: var(--scroll-button-font-size, var(--xtend-layout-font-size, 1.5rem));
          z-index: 2;
          transition: background 0.3s ease, border-color 0.3s ease, transform 0.3s ease;
        }
        .scroll-button x-icon {
          pointer-events: none;
        }

        .scroll-button:hover {
          background: var(--scroll-button-hover-bg, rgba(0, 0, 0, 0.8));
        }

        .scroll-button:focus-visible {
          outline: var(--xtend-layout-focus-ring, var(--xtend-focus-ring, 2.5px solid var(--xtend-color-primary, #4fc3f7)));
          outline-offset: 2px;
        }

        ${managed ? ':host([text-box="true"]) ::slotted(h1[slot="hero-title"])' : '.hero-title-box'} {
          display: inline-block;
          background: var(--hero-title-bg, var(--xtend-layout-surface, rgba(255,255,255,0.18)));
          box-shadow: var(--hero-title-shadow, var(--xtend-layout-elevation, 0 2px 8px rgba(40,60,120,0.10)));
          border-radius: var(--hero-title-radius, var(--xtend-layout-radius, 0.7em));
          padding: var(--hero-title-padding, 0.5em 1.2em);
          margin-bottom: 0.7em;
          backdrop-filter: blur(8px);
          font-weight: 700;
          font-size: 2.1em;
          color: inherit;
        }

        ::slotted(*) {
          color: inherit;
          margin: 0.5em 0;
          max-width: 100%;
          min-width: 0;
          overflow-wrap: anywhere;
        }
        @media (max-width: 900px) {
          .hero { width: 100%; max-width: 100%; }
          .content { max-width: 100%; }
        }
        @media (max-width: 600px) {
          .hero { padding: var(--hero-padding-compact, var(--hero-padding, 2.2rem 0.5rem)); }
          .content { padding: var(--hero-content-padding-compact, var(--hero-content-padding, 1.2rem 0.5rem)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .content, .scroll-button {
            transition: none !important;
          }
        }
        @media (forced-colors: active) {
          .hero, .content {
            border: 1px solid CanvasText;
          }
        }
        :host([fullheight]) {
          padding: 0 !important;
          margin: 0 !important;
        }
      </style>
    `;

    this.shadowRoot.innerHTML = `
      ${style}
      <section class="hero${fullHeight ? ' fullheight' : ''}" part="root" role="banner" aria-label="Hero Section"${fullHeight ? ' fullheight' : ''}>
        ${overlay ? `<div class="overlay" part="overlay"></div>` : ""}
        <div class="content" part="content">
          <slot name="hero-title"></slot>
          <slot></slot>
        </div>
        ${scrollButton ? `<button class="scroll-button" part="scroll-button control" aria-label="Scroll down"><x-icon name="chevron-down" part="scroll-icon control icon" decorative size="1.15rem"></x-icon></button>` : ""}
      </section>
    `;

    const hero = this.shadowRoot.querySelector('.hero');
    hero.style.justifyContent = justify;
    hero.style.alignItems = alignItems;
    hero.style.textAlign = align;
    if (managed) applyManagedHeroPresentation(this, presentation);
    else applyClassicHeroPresentation(this, presentation);

    // After rendering: wrap an existing <h1 slot="hero-title"> when textBox is active
    if (textBox) {
      const slot = this.shadowRoot.querySelector('slot[name="hero-title"]');
      if (slot) {
        const nodes = slot.assignedNodes({flatten:true});
        nodes.forEach(node => {
          if (node.nodeType === 1 && node.tagName === 'H1' && !node.classList.contains('hero-title-box')) {
            if (!isManagedComponent(this)) node.classList.add('hero-title-box');
          }
        });
      }
    } else {
      // If disabled, remove the class when present
      const slot = this.shadowRoot.querySelector('slot[name="hero-title"]');
      if (slot) {
        const nodes = slot.assignedNodes({flatten:true});
        nodes.forEach(node => {
          if (node.nodeType === 1 && node.tagName === 'H1' && node.classList.contains('hero-title-box')) {
            if (!isManagedComponent(this)) node.classList.remove('hero-title-box');
          }
        });
      }
    }
  }

  snapshot() {
    return {
      schema: "xtend.component.layout-display-media-snapshot.v1",
      componentRef: "x-hero",
      stateKey: `xhero-state-${this.id}`,
      schedule: "component.shell.render",
      background: this.getAttribute("background"),
      backgroundLight: this.getAttribute("background-light"),
      backgroundDark: this.getAttribute("background-dark"),
      backgroundImage: this.getAttribute("background-image"),
      fullheight: this.hasAttribute("fullheight"),
      overlay: this.hasAttribute("overlay"),
      overlayLight: this.getAttribute("overlay-light"),
      overlayDark: this.getAttribute("overlay-dark")
    };
  }
}



markManagedComponentClass(XHero, "x-hero", managedProfile("x-hero"));
export { XHero };

export default XHero;
export const nativeDependencies = Object.freeze([["x-icon", XIcon]]);
