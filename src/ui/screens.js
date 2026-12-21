import { CONFIG } from '../core/config.js';
import { CLASS_TAG } from '../net/profile.js';
import { GAME_VERSION } from './changelog.js';
import { button, controlsGrid, el, fillKeyText, tellLegend, touchGrid } from './dom.js';

// Full-screen / panel UI: title, pause menu, help panel, victory record.

// "AVADRA" in a block/box-drawing figlet face. Kept as a decorative source for the title shimmer
// (the modern wordmark is styled in CSS; this block stays in the DOM for tests and the old look).
const LOGO = [
  ' █████╗ ' + '██╗   ██╗' + ' █████╗ ' + '██████╗ ' + '██████╗ ' + ' █████╗ ',
  '██╔══██╗' + '██║   ██║' + '██╔══██╗' + '██╔══██╗' + '██╔══██╗' + '██╔══██╗',
  '███████║' + '██║   ██║' + '███████║' + '██║  ██║' + '██████╔╝' + '███████║',
  '██╔══██║' + '╚██╗ ██╔╝' + '██╔══██║' + '██║  ██║' + '██╔══██╗' + '██╔══██║',
  '██║  ██║' + ' ╚████╔╝ ' + '██║  ██║' + '██████╔╝' + '██║  ██║' + '██║  ██║',
  '╚═╝  ╚═╝' + '  ╚═══╝  ' + '╚═╝  ╚═╝' + '╚═════╝ ' + '╚═╝  ╚═╝' + '╚═╝  ╚═╝',
];
const LOGO_W = LOGO[0].length;
const SHIMMER_HZ = 12;

// the title's controls line; "[@action]" chips show the bound key (or the pad button while a pad is
// in use) and follow every remap (ui/dom.js actionChip)
const TITLE_KEYS = [
  '[@move] move',
  '[@aim] aim',
  '[@attack] light',
  '[@heavy] heavy · hold: charge',
  '[@block] block · tap: parry',
  '[@dodge] dodge',
  '[@sprint] sprint',
  '[@flask] flask',
  '[@lockOn] lock-on',
  '[@interact] rest',
  '[@pause] pause',
  '[@help] help',
];
const TITLE_KB_ONLY = ['[@mute] mute', '[F1] lab'];

// the same list for the touch controls (src/ui/touch.js); shown instead on touch devices
const TITLE_TOUCH = [
  '[STICK] move · rim: sprint',
  '[ATTACK] light combo',
  '[HEAVY] heavy · hold: cleave',
  '[BLOCK] hold · tap: parry',
  '[DODGE] roll',
  '[FLASK] heal',
  '[LOCK] lock-on',
  '[||] pause',
  '[PINCH] zoom',
];

export class TitleScreen {
  /** stage (optional): { levels: [{ id, name }], current: id, pick(id) } — the stage picker (each
   *  level is its own page load: picking one reloads the game into it, levels/index.js).
   *  news (optional): the WHAT'S NEW panel (ui/changelogPanel.js): a button under the picker opens
   *  it and carries its unread badge.
   *  onPlay (optional): the main menu's PLAY action (starts the solo game from the title). */
  constructor(parent, visible, stage = null, news = null, onMultiplayer = null, account = null, onPlay = null) {
    this.root = el('div', 'ab-title', null, parent);
    el('div', 'ab-title-scrim', null, this.root);
    const inner = el('div', 'ab-title-inner', null, this.root);

    // ---- brand block (left column of the modern main menu)
    const brand = el('div', 'ab-brand', null, inner);
    const kicker = el('div', 'ab-kicker', null, brand);
    el('span', 'ab-kicker-dot', '◆', kicker);
    el('span', '', 'AN ASCII ACTION RPG', kicker);
    el('div', 'ab-wordmark', 'AVADRA', brand);
    this.logo = el('pre', 'ab-logo', LOGO.join('\n'), brand);
    el('div', 'ab-title-rule', '◆', brand);
    el('div', 'ab-title-sub', 'ECHOES OF THE EMBER WYRM', brand);

    // ---- primary navigation
    const menu = el('nav', 'ab-menu', null, inner);
    const menuBtn = (cls, idx, label, desc, onClick) => {
      const b = button(menu, `ab-menu-btn ${cls}`.trim(), onClick);
      el('span', 'idx', idx, b);
      const t = el('span', 'txt', null, b);
      el('span', 'label', label, t);
      if (desc) el('span', 'desc', desc, t);
      el('span', 'arrow', '›', b);
      return b;
    };
    this.playButton = menuBtn('primary', '01', 'PLAY', 'Begin the pilgrimage', () => onPlay?.());
    this.mpButton = null;
    if (typeof onMultiplayer === 'function') {
      this.mpButton = menuBtn('ab-mp-entry-btn', '02', 'MULTIPLAYER', 'Public realms · PvP · co-op', () => onMultiplayer());
    }

    // ---- realm picker (stage buttons)
    this.stageButtons = []; // the stage picker's buttons, for the gamepad's focus (ui/gamepad.js)
    if (stage?.levels?.length > 1) {
      const wrap = el('div', 'ab-realms', null, inner);
      el('span', 'ab-realms-label', 'SELECT REALM', wrap);
      const row = el('div', 'ab-stage', null, wrap);
      for (const L of stage.levels) {
        const b = button(row, L.id === stage.current ? 'on' : '', () => {
          if (L.id !== stage.current) stage.pick?.(L.id);
        });
        b.textContent = String(L.name).toUpperCase();
        b.dataset.level = L.id;
        this.stageButtons.push(b);
      }
    }

    // ACCOUNT: top-left corner chip mirroring WHAT'S NEW on the top-right; never starts the game
    this.accountButton = null;
    if (account) {
      const row = el('div', 'ab-stage ab-account-row', null, this.root);
      const b = button(row, 'ab-account-btn', () => account.open());
      b.setAttribute('aria-label', 'Account and username settings');
      this.accountTag = el('span', 'ab-account-tag', '', b);
      this.accountName = el('span', 'ab-account-name', '', b);
      this.accountButton = b;
      const syncAcct = () => {
        const tag = CLASS_TAG[account.getClass?.()] ?? 'WND';
        const nm = account.getName?.() || 'Wanderer';
        this.accountTag.textContent = tag;
        this.accountName.textContent = nm;
      };
      account.onChange?.(syncAcct);
      syncAcct();
    }
    // WHAT'S NEW: walked with the stage buttons on a pad (ui/gamepad.js), never starts the game
    this.newsButton = null;
    if (news) {
      const row = el('div', 'ab-stage ab-news-row', null, this.root);
      const b = button(row, 'ab-news-btn', () => news.open());
      el('span', '', "WHAT'S NEW", b);
      this.newsBadge = el('span', 'ab-news-badge', '', b);
      this.newsButton = b;
      this._news = news;
      const sync = () => setBadge(this.newsBadge, news.unseenCount(), (n) => `${n} NEW`);
      news.onChange(sync);
      sync();
    }

    // ---- call to action
    el('div', 'ab-press kb-only', 'PRESS ANY KEY TO BEGIN', inner);
    el('div', 'ab-press tp-only', 'TAP TO BEGIN', inner);
    el('div', 'ab-press pad-only', 'PRESS ANY BUTTON', inner);

    // ---- footer bar: controls legend + version
    const foot = el('div', 'ab-title-foot', null, this.root);
    // keyboard and pad share one list (the chips follow the device); hidden on touch
    const ctrl = el('div', 'ab-title-ctrl ab-nontouch', null, foot);
    for (const item of TITLE_KEYS) fillKeyText(el('span', 'item', null, ctrl), item);
    for (const item of TITLE_KB_ONLY) fillKeyText(el('span', 'item kb-only', null, ctrl), item);
    const tctrl = el('div', 'ab-title-ctrl tp-only', null, foot);
    for (const item of TITLE_TOUCH) fillKeyText(el('span', 'item', null, tctrl), item);
    tellLegend(foot).classList.add('title');
    el('div', 'ab-credit', `prototype v${GAME_VERSION}`, this.root);

    // shimmer: a sweeping column of '▓' plus a few random '▒' over the solid blocks (the hidden
    // decorative block logo still updates; the visible wordmark is pure CSS)
    this.chars = [...LOGO.join('\n')];
    this.blocks = [];
    let col = 0;
    for (let i = 0; i < this.chars.length; i++) {
      if (this.chars[i] === '\n') {
        col = 0;
        continue;
      }
      if (this.chars[i] === '█') this.blocks.push(i, col);
      col++;
    }
    this.work = this.chars.slice();
    this.visible = true;
    this.goneT = 0;
    this.t = 0;
    this.acc = 0;
    if (!visible) {
      this.visible = false;
      this.root.classList.add('off', 'gone');
    }
  }

  show() {
    this.visible = true;
    this.goneT = 0;
    this.root.classList.remove('gone');
    void this.root.offsetWidth;
    this.root.classList.remove('off');
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.root.classList.add('off');
    this.goneT = 1.2;
  }

  update(dt) {
    if (this.goneT > 0) {
      this.goneT -= dt;
      if (this.goneT <= 0) this.root.classList.add('gone');
    }
    if (!this.visible) return;
    this.t += dt;
    this.acc += dt;
    if (this.acc < 1 / SHIMMER_HZ) return;
    this.acc = 0;
    const sweep = ((this.t * 15) % (LOGO_W + 30)) - 15;
    const w = this.work;
    for (let k = 0; k < this.blocks.length; k += 2) {
      const i = this.blocks[k], col = this.blocks[k + 1];
      const d = Math.abs(col - sweep);
      w[i] = d < 1.2 ? '▓' : d < 2.4 ? '▒' : Math.random() < 0.012 ? '▓' : '█';
    }
    this.logo.textContent = w.join('');
  }
}

const QUIT_CONFIRM = 3; // s: QUIT TO TITLE's second press must come within this

export class PauseMenu {
  constructor(game, parent, news = null) {
    this.game = game;
    this.root = el('div', 'ab-pause', null, parent);
    const panel = el('div', 'ab-pause-panel ab-panel', null, this.root);
    const head = el('div', 'ab-pause-head', null, panel);
    el('div', 'ab-pause-kicker', 'SYSTEM MENU', head);
    el('div', 'ab-pause-title', 'PAUSED', head);
    el('div', 'ab-pause-sub', 'The hollow holds its breath.', head);
    const list = el('div', 'ab-pause-list', null, panel);
    const resume = button(list, 'primary', () => game.flow?.resume?.());
    el('span', '', 'RESUME', resume);
    fillKeyText(el('span', 'v', null, resume), '[@pause]');
    this.btnQuality = button(list, '', () => game.flow?.cycleQuality?.());
    fillKeyText(el('span', '', null, this.btnQuality), 'QUALITY [F2]');
    this.qualityVal = el('span', 'v', '', this.btnQuality);
    this.btnMute = button(list, '', () => game.flow?.toggleMute?.());
    fillKeyText(el('span', '', null, this.btnMute), 'SOUND [@mute]', 'kb');
    this.muteVal = el('span', 'v', '', this.btnMute);
    // remap keys, mouse buttons and pad buttons (ui/remap.js; the HUD builds the panel)
    this.btnControls = button(list, 'ab-nontouch', () => game.hud?.remapUi?.open?.()); // no keys on a phone (unless a pad is in use)
    el('span', '', 'CONTROLS', this.btnControls);
    el('span', 'v', 'REMAP ›', this.btnControls);
    // touch devices: fullscreen (hides the browser bars; Android also locks landscape), if supported
    const doc = globalThis.document;
    if (doc?.fullscreenEnabled && typeof doc.documentElement?.requestFullscreen === 'function') {
      this.btnFull = button(list, 'tp-only', () => toggleFullscreen());
      el('span', '', 'FULLSCREEN', this.btnFull);
      this.fullVal = el('span', 'v', '', this.btnFull);
    }
    // touch: where the right-thumb cluster sits and how large it is (ui/touch.js cyclePad; the
    // controls show through the pause screen while these are stepped)
    this.btnPadPos = button(list, 'tp-only', () => game.touch?.cyclePad?.('pos'));
    el('span', '', 'PAD POSITION', this.btnPadPos);
    this.padPosVal = el('span', 'v', '', this.btnPadPos);
    this.btnPadSize = button(list, 'tp-only', () => game.touch?.cyclePad?.('size'));
    el('span', '', 'PAD SIZE', this.btnPadSize);
    this.padSizeVal = el('span', 'v', '', this.btnPadSize);
    // ACCOUNT / USERNAME (ui/accountPanel.js)
    this.btnAccount = button(list, '', () => game.hud?.accountUi?.open?.());
    el('span', '', 'ACCOUNT', this.btnAccount);
    this.accountVal = el('span', 'v', '', this.btnAccount);
    // WHAT'S NEW (ui/changelogPanel.js): every version and what changed; the value counts the unread
    this.btnNews = null;
    if (news) {
      this.btnNews = button(list, '', () => news.open());
      el('span', '', "WHAT'S NEW", this.btnNews);
      this.newsVal = el('span', 'v', '›', this.btnNews);
      const sync = () => {
        const n = news.unseenCount();
        this.newsVal.textContent = n > 0 ? `${n} NEW ›` : '›';
        this.btnNews.classList.toggle('has-new', n > 0);
      };
      news.onChange(sync);
      sync();
    }
    // back to the title screen (the fight is lost): a second press within QUIT_CONFIRM s confirms
    this.btnQuit = button(list, 'ab-pause-quit', () => this._quit());
    el('span', '', 'QUIT TO TITLE', this.btnQuit);
    this.quitVal = el('span', 'v', '›', this.btnQuit);
    this.quitArmed = 0;
    // the buttons in order, for the gamepad's menu focus (ui/gamepad.js)
    this.buttons = [resume, this.btnQuality, this.btnMute, this.btnControls, this.btnFull, this.btnPadPos, this.btnPadSize, this.btnAccount, this.btnNews, this.btnQuit].filter(Boolean);
    el('div', 'ab-sep', null, panel);
    const ctrlWrap = el('div', 'ab-pause-controls', null, panel);
    controlsGrid(ctrlWrap, 'kb').classList.add('kb-only');
    touchGrid(ctrlWrap).classList.add('tp-only');
    controlsGrid(ctrlWrap, 'pad').classList.add('pad-only');
    tellLegend(ctrlWrap);
    this.on = false;
    this._q = null;
    this._m = null;
    this._acct = null;
  }

  /** QUIT TO TITLE: the first press arms it ("SURE? PRESS AGAIN"), a second within QUIT_CONFIRM s leaves. */
  _quit() {
    const now = Number(globalThis.performance?.now?.() ?? Date.now()) / 1000;
    if (this.quitArmed > 0 && now - this.quitArmed <= QUIT_CONFIRM) {
      this._disarm();
      this.game.flow?.quitToTitle?.();
      return;
    }
    this.quitArmed = now;
    this.btnQuit.classList.add('confirm');
    this.quitVal.textContent = 'SURE? PRESS AGAIN';
  }

  _disarm() {
    this.quitArmed = 0;
    this.btnQuit.classList.remove('confirm');
    this.quitVal.textContent = '›';
  }

  show(on) {
    this.on = !!on;
    this._disarm();
    this.root.classList.toggle('on', this.on);
    this.refresh();
  }

  /** Cheap: only touches the DOM when quality / mute changed. */
  refresh() {
    if (!this.on) return;
    if (this.quitArmed > 0 && Number(globalThis.performance?.now?.() ?? Date.now()) / 1000 - this.quitArmed > QUIT_CONFIRM) this._disarm();
    const q = this.game.settings?.quality;
    if (q !== this._q) {
      this._q = q;
      this.qualityVal.textContent = CONFIG.quality[q]?.name ?? '—';
    }
    const m = !!this.game.audio?.muted;
    if (m !== this._m) {
      this._m = m;
      this.muteVal.textContent = m ? 'MUTED' : 'ON';
    }
    const tc = this.game.touch, pp = tc?.padPos, ps = tc?.padSize;
    if (pp !== this._pp) {
      this._pp = pp;
      this.padPosVal.textContent = String(pp ?? '').toUpperCase();
    }
    if (ps !== this._ps) {
      this._ps = ps;
      this.padSizeVal.textContent = { s: 'SMALL', m: 'MEDIUM', l: 'LARGE' }[ps] ?? '';
    }
    const acct = String(this.game.mp?.playerName || this.game.player?.name || 'Wanderer');
    if (acct !== this._acct) {
      this._acct = acct;
      this.accountVal.textContent = `${acct} ›`;
    }
    if (this.fullVal) {
      const f = !!globalThis.document?.fullscreenElement;
      if (f !== this._f) {
        this._f = f;
        this.fullVal.textContent = f ? 'ON' : 'OFF';
      }
    }
  }
}

/** A badge's text and visibility: shown with label(n) while n > 0. */
function setBadge(node, n, label) {
  if (!node) return;
  const on = Number.isFinite(n) && n > 0;
  node.textContent = on ? label(n) : '';
  node.classList.toggle('on', on);
}

/** Enter / leave fullscreen; in fullscreen also try to lock landscape (Android; iOS has neither). */
function toggleFullscreen() {
  const doc = globalThis.document;
  if (!doc) return;
  if (doc.fullscreenElement) {
    doc.exitFullscreen?.()?.catch?.(() => {});
    return;
  }
  const p = doc.documentElement?.requestFullscreen?.({ navigationUI: 'hide' });
  p?.then?.(() => globalThis.screen?.orientation?.lock?.('landscape')?.catch?.(() => {}))?.catch?.(() => {});
}

export class HelpPanel {
  constructor(parent) {
    this.root = el('div', 'ab-help ab-panel', null, parent);
    const head = el('div', 'ab-help-title', null, this.root);
    el('span', '', 'CONTROLS', head);
    fillKeyText(el('span', '', null, head), '[@help] close');
    controlsGrid(this.root, 'kb').classList.add('kb-only');
    controlsGrid(this.root, 'pad').classList.add('pad-only');
    el('div', 'ab-help-sub', 'ATTACK TELLS', this.root);
    tellLegend(this.root);
    this.on = false;
  }

  toggle(force) {
    this.on = force === undefined ? !this.on : !!force;
    this.root.classList.toggle('on', this.on);
    return this.on;
  }
}

export class StatsPanel {
  constructor(parent) {
    this.root = el('div', 'ab-stats ab-panel', null, parent);
    el('div', 'ab-stats-title', 'RECORD', this.root);
    this.body = el('div', '', null, this.root);
  }

  /** rows: [[label, value], ...] or null to hide. */
  show(rows) {
    if (!Array.isArray(rows) || !rows.length) {
      this.root.classList.remove('on');
      return;
    }
    this.body.textContent = '';
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const r = el('div', 'row', null, this.body);
      el('span', 'k', String(row[0] ?? ''), r);
      el('span', 'v', String(row[1] ?? ''), r);
    }
    this.root.classList.add('on');
  }
}
