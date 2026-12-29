import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const extensionDir = path.join(rootDir, 'french-republican-calendar@pyrignis.github.io');
export const extensionPath = path.join(extensionDir, 'extension.js');

// Mock fidelity contract (issue #4): these mocks expose only APIs that really
// exist in the supported GNOME Shell versions (45 and 51.2). Sources:
// - js/ui/popupMenu.js, tag 45.0 (sha 369dbd105376d441601e471a43254555cf65673f):
//     L80   class PopupBaseMenuItem extends St.BoxLayout
//     L281  class PopupMenuItem extends PopupBaseMenuItem (adds this.label)
//     L298  class PopupSeparatorMenuItem extends PopupBaseMenuItem
//     L495  export class PopupMenuBase extends Signals.EventEmitter
//     L718  addMenuItem(menuItem, position)
//     L772  throw TypeError('Invalid argument to PopupMenuBase.addMenuItem()')
//     L813  destroy() { this.close(); this.removeAll(); this.actor.destroy(); ... }
//     L824  export class PopupMenu extends PopupMenuBase
//     L832  this.actor = this._boxPointer
// - js/ui/popupMenu.js, tag 51.2 (sha 3b1f72337b74a40f6f505fcb498a6f65c0f24aef):
//     L68   export class PopupBaseMenuItem extends St.BoxLayout
//     L272  class PopupMenuItem extends PopupBaseMenuItem (adds this.label)
//     L289  class PopupSeparatorMenuItem extends PopupBaseMenuItem
//     L618  export class PopupMenuBase extends Signals.EventEmitter
//     L860  addMenuItem(menuItem, position)
//     L920  throw TypeError('Invalid argument to PopupMenuBase.addMenuItem()')
//     L1012 destroy()
//     L1024 export class PopupMenu extends PopupMenuBase
//     L1032 this.actor = this._boxPointer
// - js/ui/boxpointer.js: class BoxPointer extends St.Widget (45.0 L32, 51.2 L29),
//   so menu.actor is a Clutter actor and menu.actor.set_width() is valid.
// - js/misc/signals.js (45.0 and 51.2 identical): EventEmitter receives
//   connect/disconnect/emit through Signals.addSignalMethods(EventEmitter.prototype).
// - js/ui/panelMenu.js, tag 45.0: L13 ButtonBox extends St.Widget,
//   L101 _init(menuAlignment, nameText, dontCreateMenu), L113 setMenu(new PopupMenu...),
//   L125 setMenu(menu) destroys the previous menu, L194 _onDestroy() destroys this.menu.
// - js/ui/panelMenu.js, tag 51.2: L10 ButtonBox extends St.Widget,
//   L97 _init(menuAlignment, nameText, dontCreateMenu), L121 setMenu(new PopupMenu...),
//   L131 setMenu(menu), L197 _onDestroy() destroys this.menu.
// - js/ui/panel.js, tag 45.0: L648 class Panel extends St.Widget, L659 this.statusArea = {},
//   L935 addToStatusArea(role, indicator, position, box) with role-conflict Error and
//   PanelMenu.Button TypeError guards. Tag 51.2: L445, L470, L730.
//
// Consequence for the mocks: PopupMenu is NOT a Clutter actor. It must not expose
// set_width, add_child, width, clutter_text or get_preferred_height of its own;
// only menu.actor (a BoxPointer/St.Widget) does. The previous mock made
// MockMenu extend MockActor, which exposed set_width on the menu and hid the
// invalid this.menu.set_width() call that failed in a real GNOME Shell 51.2 session.

// St widget / Clutter actor mock. Clutter.Actor really provides add_child,
// connect, disconnect, get_preferred_height, set_width, width and destroy.
class MockActor {
  static nextSignal = 0;

  constructor(params = {}) {
    this.params = params;
    this.children = [];
    this.signals = new Map();
    this.destroyed = false;
    this.destroyCount = 0;
    this.width = 0;
  }

  add_child(child) {
    this.children.push(child);
  }

  connect(signal, callback) {
    const id = ++MockActor.nextSignal;
    this.signals.set(id, { signal, callback });
    return id;
  }

  disconnect(id) {
    this.signals.delete(id);
  }

  emit(signal, ...args) {
    for (const entry of this.signals.values()) {
      if (entry.signal === signal) {
        entry.callback(this, ...args);
      }
    }
  }

  get_preferred_height() {
    return [20, 20];
  }

  set_width(width) {
    this.width = width;
  }

  destroy() {
    this.destroyCount += 1;
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.emit('destroy');
    for (const child of this.children) {
      child.destroy?.();
    }
    // GObject disconnects the actor's handlers when it is destroyed.
    this.signals.clear();
  }
}

// St.Label is the only St widget used here that exposes clutter_text (the
// internal Clutter.Text). St.Button and St.BoxLayout do not have it.
class MockLabel extends MockActor {
  constructor(params = {}) {
    super(params);
    this.clutter_text = {
      set_use_markup: value => {
        this.useMarkup = value;
      },
      set_markup: value => {
        this.markup = value;
      }
    };
  }
}

// St.Button extends StBin (45.10 st-button.c:92). set_child() records the
// StBin child, while generic add_child() does not. GNOME 45's StBin remove()
// only detaches that recorded child (45.10 st-bin.c:73-80); confusing the two
// makes clutter_actor_dispose abort. GNOME 51.2 removed that container iface.
class MockButton extends MockActor {
  constructor(params = {}) {
    super(params);
    this.child = null;
    if (params.child)
      this.set_child(params.child);
  }

  set_child(child) {
    if (this.child === child)
      return;
    if (this.child) {
      const index = this.children.indexOf(this.child);
      if (index !== -1)
        this.children.splice(index, 1);
    }
    this.child = child;
    if (child)
      this.add_child(child);
  }
}

// PopupBaseMenuItem extends St.BoxLayout: menu items ARE actors. The base
// class has no label of its own.
class MockPopupBaseMenuItem extends MockActor {}

// PopupMenuItem._init(text, params) creates this.label (a St.Label), adds it
// as a child and aliases label_actor (45.0 L281-293, 51.2 L272-284).
class MockPopupMenuItem extends MockPopupBaseMenuItem {
  constructor(text, params = {}) {
    if (typeof text === 'object') {
      params = text;
      text = '';
    }
    super(params);
    this.label = new MockLabel({ text });
    this.add_child(this.label);
    this.label_actor = this.label;
  }
}

// PopupSeparatorMenuItem extends PopupBaseMenuItem and has no label.
class MockPopupSeparatorMenuItem extends MockPopupBaseMenuItem {}

// PopupMenu mirrors PopupMenuBase/PopupMenu: a Signals.EventEmitter subclass,
// NOT a Clutter actor. It owns a box (St.BoxLayout) and an actor (BoxPointer,
// i.e. a St.Widget) but has no actor methods of its own.
class MockPopupMenu {
  static nextSignal = 0;

  constructor(sourceActor, menuAlignment) {
    this.sourceActor = sourceActor;
    this.menuAlignment = menuAlignment;
    this.box = new MockActor();
    this.actor = new MockActor();
    this.items = [];
    this.isOpen = false;
    this.signals = new Map();
    this.destroyed = false;
  }

  connect(signal, callback) {
    const id = ++MockPopupMenu.nextSignal;
    this.signals.set(id, { signal, callback });
    return id;
  }

  disconnect(id) {
    this.signals.delete(id);
  }

  emit(signal, ...args) {
    for (const entry of this.signals.values()) {
      if (entry.signal === signal) {
        entry.callback(this, ...args);
      }
    }
  }

  addMenuItem(item, position) {
    if (!(item instanceof MockPopupBaseMenuItem)) {
      throw new TypeError('Invalid argument to PopupMenuBase.addMenuItem()');
    }
    if (position === undefined) {
      this.items.push(item);
    } else {
      this.items.splice(position, 0, item);
    }
  }

  removeAll() {
    for (const item of this.items) {
      item.destroy();
    }
    this.items = [];
  }

  open() {
    if (this.isOpen) {
      return false;
    }
    this.isOpen = true;
    this.emit('open-state-changed', true);
    return true;
  }

  close() {
    if (!this.isOpen) {
      return false;
    }
    this.isOpen = false;
    this.emit('open-state-changed', false);
    return true;
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  destroy() {
    this.close();
    this.removeAll();
    this.actor.destroy();
    this.emit('destroy');
    this.signals.clear();
    this.destroyed = true;
  }
}

// PanelMenu.Button extends ButtonBox extends St.Widget: the panel button IS an
// actor. ButtonBox connects 'destroy' to _onDestroy; PanelMenuButton._onDestroy
// destroys the menu (45.0 panelMenu.js L28, L194-198; 51.2 L24, L197-201).
class MockPanelMenuButton extends MockActor {
  constructor(...args) {
    super();
    this.menu = null;
    this._init(...args);
  }

  _init(menuAlignment, nameText, dontCreateMenu) {
    this.alignment = menuAlignment;
    this.name = nameText;
    this.connect('destroy', this._onDestroy.bind(this));
    if (!dontCreateMenu) {
      this.setMenu(new MockPopupMenu(this, menuAlignment));
    }
  }

  setMenu(menu) {
    if (this.menu) {
      this.menu.destroy();
    }
    this.menu = menu;
  }

  _onDestroy() {
    if (this.menu) {
      this.menu.destroy();
    }
  }
}

class MockExtension {}

// Bypass any JavaScript destroy() override to simulate C-level Clutter
// teardown. This robustness probe does not model screen-lock behavior.
export function shellDestroyActor(actor) {
  MockActor.prototype.destroy.call(actor);
}

export async function loadExtension(dateParts) {
  const [year, month, day] = dateParts;
  const RealDate = Date;
  let currentTime = new RealDate(year, month, day, 12).getTime();

  const state = {
    added: null,
    nextTimer: 0,
    registered: null,
    timers: new Map(),
    removedTimers: [],
    advanceTime(milliseconds) {
      currentTime += milliseconds;
    },
    fireTimer(id) {
      const timer = this.timers.get(id);
      if (!timer) {
        throw new Error(`Unknown timer id ${id}`);
      }
      const result = timer.callback();
      if (result === false) {
        this.timers.delete(id);
      }
      return result;
    }
  };

  class MockDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [currentTime]));
    }

    static now() {
      return currentTime;
    }
  }

  // Model the GLib.DateTime methods used by the Extension-owned timer with
  // the same local-calendar semantics as JavaScript Date.
  class MockDateTime {
    constructor(timestamp) {
      this.timestamp = timestamp;
    }

    static new_now_local() {
      return new MockDateTime(currentTime);
    }

    static new_local(year, month, day, hour, minute, second) {
      const timestamp = new RealDate(
        year, month - 1, day, hour, minute, second
      ).getTime();
      return new MockDateTime(timestamp);
    }

    add_days(days) {
      const date = new RealDate(this.timestamp);
      date.setDate(date.getDate() + days);
      return new MockDateTime(date.getTime());
    }

    get_year() {
      return new RealDate(this.timestamp).getFullYear();
    }

    get_month() {
      return new RealDate(this.timestamp).getMonth() + 1;
    }

    get_day_of_month() {
      return new RealDate(this.timestamp).getDate();
    }

    difference(other) {
      return (this.timestamp - other.timestamp) * 1000;
    }
  }

  const panel = {
    width: 1200,
    statusArea: {},
    addToStatusArea(role, indicator, position, box) {
      if (this.statusArea[role]) {
        throw new Error(`Extension point conflict: there is already a status indicator for role ${role}`);
      }
      if (!(indicator instanceof MockPanelMenuButton)) {
        throw new TypeError('Status indicator must be an instance of PanelMenu.Button');
      }
      position ??= 0;
      this.statusArea[role] = indicator;
      state.added = { name: role, indicator, position, box };
    }
  };

  const exportsBySpecifier = {
    'gi://Clutter': {
      default: { ActorAlign: { CENTER: 'center', START: 'start' } }
    },
    'gi://St': {
      default: { BoxLayout: MockActor, Button: MockButton, Label: MockLabel }
    },
    'gi://GObject': {
      default: {
        registerClass: (metadata, klass) => {
          state.registered = { metadata, klass };
          return klass;
        }
      }
    },
    'gi://GLib': {
      default: {
        PRIORITY_DEFAULT: 0,
        SOURCE_REMOVE: false,
        DateTime: MockDateTime,
        timeout_add: (priority, milliseconds, callback) => {
          const id = ++state.nextTimer;
          state.timers.set(id, { callback, priority, milliseconds });
          return id;
        },
        timeout_add_seconds: (priority, seconds, callback) => {
          const id = ++state.nextTimer;
          state.timers.set(id, { callback, priority, seconds });
          return id;
        },
        source_remove: id => {
          state.removedTimers.push(id);
          state.timers.delete(id);
        }
      }
    },
    'resource:///org/gnome/shell/ui/panelMenu.js': {
      Button: MockPanelMenuButton
    },
    'resource:///org/gnome/shell/ui/popupMenu.js': {
      PopupBaseMenuItem: MockPopupBaseMenuItem,
      PopupMenuItem: MockPopupMenuItem,
      PopupSeparatorMenuItem: MockPopupSeparatorMenuItem
    },
    'resource:///org/gnome/shell/ui/main.js': {
      panel
    },
    'resource:///org/gnome/shell/extensions/extension.js': {
      Extension: MockExtension,
      gettext: text => text
    }
  };

  const context = vm.createContext({ console, Date: MockDate });
  const modules = new Map();
  const linker = async specifier => {
    const exports = exportsBySpecifier[specifier];
    if (!exports) {
      throw new Error(`Unexpected GNOME import: ${specifier}`);
    }
    if (!modules.has(specifier)) {
      modules.set(specifier, new vm.SyntheticModule(Object.keys(exports), function () {
        for (const [name, value] of Object.entries(exports)) {
          this.setExport(name, value);
        }
      }, { context, identifier: specifier }));
    }
    return modules.get(specifier);
  };

  const module = new vm.SourceTextModule(fs.readFileSync(extensionPath, 'utf8'), {
    context,
    identifier: extensionPath
  });
  await module.link(linker);
  await module.evaluate();

  return {
    Extension: MockExtension,
    ExtensionClass: module.namespace.default,
    panel,
    state
  };
}
