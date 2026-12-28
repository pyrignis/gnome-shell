import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { extensionDir, extensionPath, loadExtension, shellDestroyActor } from './helpers/gnome-shell.js';

const metadata = JSON.parse(fs.readFileSync(path.join(extensionDir, 'metadata.json'), 'utf8'));

test('metadata and runtime files satisfy the GNOME extension layout', () => {
  assert.equal(metadata.uuid, 'french-republican-calendar@pyrignis.github.io');
  assert.equal(metadata.uuid, path.basename(extensionDir));
  assert.equal(metadata.name, 'French Republican Calendar (pyrignis)');
  assert.equal(metadata.url, 'https://github.com/pyrignis/gnome-shell-french-republican-calendar');
  const shellVersions = metadata['shell-version'];
  assert.ok(Array.isArray(shellVersions) && shellVersions.length > 0);
  assert.equal(new Set(shellVersions).size, shellVersions.length);
  for (const version of shellVersions) {
    assert.match(version, /^[1-9][0-9]*$/);
  }
  assert.equal('version' in metadata, false);
  assert.match(metadata.description, /Jean-Christophe Dubacq/);
  assert.equal(metadata['gettext-domain'], metadata.uuid);

  for (const file of [
    'extension.js',
    'stylesheet.css',
    'calendar-arrow-left.svg',
    'calendar-arrow-right.svg',
    'calendar-arrow-single-left.svg',
    'calendar-arrow-single-right.svg',
    'icon.svg',
    'icon.png',
    'COPYING',
    'NOTICE',
    'po/fr.po',
    'po/messages.pot'
  ]) {
    assert.ok(fs.existsSync(path.join(extensionDir, file)), `Missing ${file}`);
  }
  assert.equal(
    fs.existsSync(path.join(extensionDir, `locale/fr/LC_MESSAGES/${metadata.uuid}.mo`)),
    false,
    'Compiled catalogs must be produced during packaging, not tracked in source'
  );
  const updateTranslations = path.join(extensionDir, '..', 'scripts', 'update_translations.sh');
  assert.ok(fs.existsSync(updateTranslations), 'Missing translation catalog update script');
  assert.ok(fs.statSync(updateTranslations).mode & 0o111, 'Translation update script must be executable');
  const notice = fs.readFileSync(path.join(extensionDir, 'NOTICE'), 'utf8');
  assert.match(notice, /Jean-Christophe Dubacq/);
  assert.match(notice, /jcdubacq\/gnome-shell/);
});

test('extension uses the GNOME 45 module and Extension contracts', async () => {
  const source = fs.readFileSync(extensionPath, 'utf8');
  assert.doesNotMatch(source, /\bimports\.(?:gi|ui|misc|mainloop)\b/);
  assert.doesNotMatch(source, /\bMainloop\b/);
  assert.doesNotMatch(source, /\bExtensionUtils\b/);
  assert.doesNotMatch(source, /this\.actor\b/);
  assert.match(source, /from 'gi:\/\//);
  assert.match(source, /from 'resource:\/\/\/org\/gnome\/shell\//);
  assert.match(source, /export default class \w+ extends Extension/);

  const harness = await loadExtension([2024, 8, 22]);
  assert.ok(harness.ExtensionClass.prototype instanceof harness.Extension);
  assert.equal(harness.state.registered.metadata.GTypeName, 'FrenchRepublicanCalendarPyrignis_TopMenu');
});

test('enable displays 1 Vendemiaire an I and disable releases GNOME resources', async () => {
  const harness = await loadExtension([1792, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();

  assert.equal(harness.state.added.name, 'french-republican-calendar-pyrignis-menu');
  assert.equal(harness.state.added.position, 1);
  assert.equal(harness.state.added.box, 'center');
  const indicator = harness.state.added.indicator;
  assert.equal(indicator.toptext, '1<sup>er</sup> Vendémiaire, year 1');
  assert.equal(indicator.longdatetext, 'Primidi, 1<sup>er</sup> Vendémiaire, an I');
  assert.equal(indicator.longdatebtext, '<i>Raisin</i>, jour 1 de la première décade');
  assert.equal(indicator.toplabel.markup, indicator.toptext);
  assert.equal(harness.state.timers.size, 1);
  assert.equal(indicator.menu.actor.width, 240);

  const ownedObjects = [
    indicator.offsetlabel,
    indicator._offsetitem,
    indicator._morebackButton,
    indicator._backButton,
    indicator._offsetButton,
    indicator._forwardButton,
    indicator._moreforwardButton
  ];
  const timeoutId = [...harness.state.timers.keys()][0];
  extension.disable();
  assert.equal(indicator.destroyed, true);
  assert.equal(indicator.signals.size, 0);
  assert.equal(harness.state.timers.size, 0);
  assert.deepEqual(harness.state.removedTimers, [timeoutId]);
  for (const object of ownedObjects) {
    assert.equal(object.destroyed, true);
    assert.equal(object.destroyCount, 1, 'duplicate destroy() call in the parent ownership chain');
    assert.equal(object.signals.size, 0);
  }
});

test('offset button registers its label through StBin.set_child for GNOME 45 teardown', async () => {
  const harness = await loadExtension([2024, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;

  assert.equal(indicator._offsetButton.child, indicator.offsetlabel);
  assert.ok(indicator._offsetButton.children.includes(indicator.offsetlabel));

  extension.disable();
});

test('panel shows the republican date without the decorative ▾ (U+25BE) triangle', async () => {
  const source = fs.readFileSync(extensionPath, 'utf8');
  assert.doesNotMatch(source, /\\u25BE/, 'source must not build the ▾ triangle label');
  assert.doesNotMatch(source, /▾/, 'source must not contain the ▾ character');

  const harness = await loadExtension([2024, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;

  const hbox = indicator.children.find(
    child => child.params && child.params.style_class === 'panel-status-menu-box'
  );
  assert.ok(hbox, 'the panel box layout is still present');

  const panelTexts = hbox.children.map(child =>
    [child.params && child.params.text, child.markup].filter(Boolean).join(' ')
  );
  assert.ok(
    panelTexts.every(text => !text.includes('▾')),
    `no ▾ triangle label in the panel, got: ${JSON.stringify(panelTexts)}`
  );

  assert.ok(indicator.toplabel, 'the republican date label is still present');
  assert.match(indicator.toplabel.markup, /Vendémiaire/);
  assert.equal(indicator.toplabel.markup, indicator.toptext);

  extension.disable();
});

test('the original calculation returns 18 Brumaire an VIII for 9 November 1799', async () => {
  const harness = await loadExtension([1799, 10, 9]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;

  assert.equal(indicator.toptext, '18 Brumaire, year 8');
  assert.equal(indicator.longdatetext, 'Octidi, 18 Brumaire, an VIII');
  assert.equal(indicator.longdatebtext, '<i>Dentelaire</i>, jour 8 de la deuxième décade');
  extension.disable();
});

test('a modern equinox produces finite date, Julian day and ISO labels', async () => {
  const harness = await loadExtension([2024, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;

  assert.equal(indicator.toptext, '1<sup>er</sup> Vendémiaire, year 233');
  assert.equal(indicator.juliantext, '<b>Julian day</b> 2460575');
  assert.equal(indicator.isotext, '<b>ISO-8601 date</b> 2024-09-22');
  // PanelMenu.Button and PopupMenu.sourceActor form a circular graph in the
  // real GNOME API too. Check displayed values instead of serializing the
  // whole indicator.
  const displayedLabels = [
    indicator.toptext,
    indicator.longdatetext,
    indicator.longdatebtext,
    indicator.juliantext,
    indicator.isotext,
    indicator.offsettext
  ];
  for (const label of displayedLabels) {
    assert.equal(typeof label, 'string');
    assert.doesNotMatch(label, /NaN/);
  }
  extension.disable();
});

test('offset controls change the displayed day without replacing the calculation', async () => {
  const harness = await loadExtension([1793, 8, 21]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;

  assert.equal(indicator.toptext, '5<sup>e</sup> Sans-culottides, year 1');
  assert.equal(indicator.longdatetext, 'jour des récompenses, an I');
  indicator.changeOffsetPlusOne();
  assert.equal(indicator.offsetval, 1);
  assert.equal(indicator.toptext, '5<sup>e</sup> Sans-culottides, year 1');
  assert.equal(indicator.longdatetext, 'Primidi, 1<sup>er</sup> Vendémiaire, an II');
  assert.equal(indicator.offsettext, '<b>Tomorrow</b>');
  indicator.changeOffsetToday();
  assert.equal(indicator.offsetval, 0);
  assert.equal(indicator.longdatetext, 'jour des récompenses, an I');
  extension.disable();
});

test('the popup menu mock exposes only real GNOME Shell PopupMenu APIs', async () => {
  const source = fs.readFileSync(extensionPath, 'utf8');
  // Static guard: the invalid call that only failed in a real GNOME Shell 51.2
  // session must never be reintroduced (issue #4).
  assert.doesNotMatch(
    source,
    /this\.menu\.set_width\s*\(/,
    'this.menu.set_width() is not a real PopupMenu API'
  );

  const harness = await loadExtension([2024, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;
  const menu = indicator.menu;

  // PopupMenu extends PopupMenuBase extends Signals.EventEmitter (GNOME 45.0
  // popupMenu.js L495, 51.2 L618): it is NOT a Clutter actor, so it must not
  // expose actor methods. The old mock exposed set_width on the menu and hid
  // the invalid this.menu.set_width() call.
  for (const method of ['set_width', 'add_child', 'get_preferred_height']) {
    assert.equal(
      typeof menu[method],
      'undefined',
      `PopupMenu must not expose the actor method ${method}`
    );
  }
  assert.equal(menu.clutter_text, undefined, 'PopupMenu must not expose clutter_text');
  assert.throws(() => menu.set_width(240), TypeError);

  // addMenuItem rejects non-menu-item arguments like the real API
  // (45.0 popupMenu.js L772, 51.2 L920).
  assert.throws(() => menu.addMenuItem({}), TypeError);

  // The menu width is set through menu.actor (a BoxPointer, i.e. a St.Widget
  // with set_width), which is the real API used by extension.js.
  assert.ok(menu.actor, 'PopupMenu exposes an actor');
  assert.equal(typeof menu.actor.set_width, 'function');
  assert.equal(menu.actor.width, 240, 'enable() sizes the menu through menu.actor.set_width()');

  // Destroying the panel button destroys the menu and its actor, mirroring
  // PanelMenuButton._onDestroy (45.0 panelMenu.js L194-199, 51.2 L197-201)
  // and PopupMenuBase.destroy (45.0 popupMenu.js L813-821, 51.2 L1012-1020).
  extension.disable();
  assert.equal(indicator.destroyed, true);
  assert.equal(menu.destroyed, true);
  assert.equal(menu.actor.destroyed, true);
});

test('Extension updates at the next local midnight and rearms one timer', async () => {
  const source = fs.readFileSync(extensionPath, 'utf8');
  assert.doesNotMatch(source, /this\.timeout\b/, 'the indicator must not own the timer');
  assert.doesNotMatch(source, /GLib\.timeout_add_seconds\s*\(/, 'no one-second polling timer');

  const harness = await loadExtension([2024, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;
  assert.equal(harness.state.timers.size, 1);

  const [firstId, firstTimer] = [...harness.state.timers.entries()][0];
  const firstDelay = new Date(2024, 8, 23).getTime() -
    new Date(2024, 8, 22, 12).getTime();
  assert.equal(firstTimer.milliseconds, firstDelay);
  assert.equal(firstTimer.seconds, undefined);

  let updateCount = 0;
  const originalUpdate = indicator.update.bind(indicator);
  indicator.update = (...args) => {
    updateCount += 1;
    return originalUpdate(...args);
  };

  harness.state.advanceTime(firstDelay);
  const result = harness.state.fireTimer(firstId);
  assert.equal(result, false, 'the one-shot callback returns SOURCE_REMOVE');
  assert.equal(updateCount, 1);
  assert.equal(indicator.toptext, '2 Vendémiaire, year 233');
  assert.equal(harness.state.timers.size, 1, 'exactly one replacement timer');

  const [secondId, secondTimer] = [...harness.state.timers.entries()][0];
  const secondDelay = new Date(2024, 8, 24).getTime() -
    new Date(2024, 8, 23).getTime();
  assert.notEqual(secondId, firstId);
  assert.equal(secondTimer.milliseconds, secondDelay);

  extension.disable();
  assert.equal(harness.state.timers.size, 0);
  assert.deepEqual(
    harness.state.removedTimers,
    [secondId],
    'disable removes the currently scheduled timer exactly once'
  );
});

test('C-level teardown releases the Extension-owned timer through the destroy signal', async () => {
  const source = fs.readFileSync(extensionPath, 'utf8');
  assert.doesNotMatch(
    source,
    /^\s*destroy\s*\(\s*\)\s*\{/m,
    'the indicator must not override destroy() and duplicate parent-owned teardown'
  );

  const harness = await loadExtension([2024, 8, 22]);
  const extension = new harness.ExtensionClass();
  extension.enable();
  const indicator = harness.state.added.indicator;
  const timeoutId = [...harness.state.timers.keys()][0];

  // Synthetic robustness probe: bypass any JavaScript destroy() override.
  // This does not assert that screen lock destroys panel actors.
  shellDestroyActor(indicator);
  shellDestroyActor(indicator);
  assert.equal(indicator.destroyed, true);
  assert.equal(indicator.menu.destroyed, true);
  assert.equal(harness.state.timers.size, 0);
  assert.deepEqual(harness.state.removedTimers, [timeoutId]);

  extension.disable();
  assert.deepEqual(
    harness.state.removedTimers,
    [timeoutId],
    'repeated teardown must not remove the same GLib source twice'
  );
});
