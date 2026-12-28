import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const extensionDir = path.join(rootDir, 'french-republican-calendar@pyrignis.github.io');
export const extensionPath = path.join(extensionDir, 'extension.js');

class MockActor {
  static nextSignal = 0;

  constructor(params = {}) {
    this.params = params;
    this.children = [];
    this.signals = new Map();
    this.destroyed = false;
    this.width = 0;
    this.clutter_text = {
      set_use_markup: value => {
        this.useMarkup = value;
      },
      set_markup: value => {
        this.markup = value;
      }
    };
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

  get_preferred_height() {
    return [20, 20];
  }

  set_width(width) {
    this.width = width;
  }

  destroy() {
    this.destroyed = true;
    for (const child of this.children) {
      child.destroy?.();
    }
  }
}

class MockMenu extends MockActor {
  constructor() {
    super();
    this.items = [];
    this.actor = new MockActor();
  }

  addMenuItem(item) {
    this.items.push(item);
    this.add_child(item);
  }
}

class MockMenuItem extends MockActor {
  constructor(label = '', params = {}) {
    if (typeof label === 'object') {
      params = label;
      label = '';
    }
    super(params);
    this.label = new MockActor({ text: label });
  }
}

class MockPanelMenuButton extends MockActor {
  constructor(...args) {
    super();
    this.menu = new MockMenu();
    this._init(...args);
  }

  _init(alignment, name) {
    this.alignment = alignment;
    this.name = name;
  }
}

class MockExtension {}

export async function loadExtension(dateParts) {
  const state = {
    added: null,
    nextTimer: 0,
    registered: null,
    timers: new Map()
  };
  const [year, month, day] = dateParts;
  const RealDate = Date;

  class MockDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [year, month, day, 12]));
    }

    static now() {
      return new RealDate(year, month, day, 12).getTime();
    }
  }

  const panel = {
    width: 1200,
    statusArea: {},
    addToStatusArea(name, indicator, position, box) {
      this.statusArea[name] = indicator;
      state.added = { name, indicator, position, box };
    }
  };

  const exportsBySpecifier = {
    'gi://Clutter': {
      default: { ActorAlign: { CENTER: 'center', START: 'start' } }
    },
    'gi://St': {
      default: { BoxLayout: MockActor, Button: MockActor, Label: MockActor }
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
        timeout_add_seconds: (priority, seconds, callback) => {
          const id = ++state.nextTimer;
          state.timers.set(id, { callback, priority, seconds });
          return id;
        },
        source_remove: id => {
          state.timers.delete(id);
        }
      }
    },
    'resource:///org/gnome/shell/ui/panelMenu.js': {
      Button: MockPanelMenuButton
    },
    'resource:///org/gnome/shell/ui/popupMenu.js': {
      PopupBaseMenuItem: MockMenuItem,
      PopupMenuItem: MockMenuItem,
      PopupSeparatorMenuItem: MockActor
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
