/* BF++ Studio — memory / scalar inspector panel. */
(function () {
  'use strict';

  const PAGE_SIZE = 32; // 8 x 4 cells
  const { escapeHtml } = window.BFPP_Highlight;

  function formatValue(value, format) {
    if (format === 'hex') return value.toString(16).toUpperCase().padStart(2, '0');
    if (format === 'char') {
      if (value === 32) return '␠';
      if (value >= 33 && value <= 126) return String.fromCharCode(value);
      return '·';
    }
    return String(value);
  }

  function charDisplay(value) {
    if (value >= 33 && value <= 126) return "'" + String.fromCharCode(value) + "'";
    if (value === 32) return "'␠'";
    if (value === 10) return "'\\n'";
    if (value === 0) return 'NUL';
    return '不可打印';
  }

  function escapeChar(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  class InspectorUI {
    constructor(opts) {
      opts = opts || {};
      this.format = opts.format || 'dec';
      this.manualPage = null;
      this.lastAutoPage = null;
      this.lastEngine = null;
      this.els = {};
      const ids = [
        'ptr-status', 'ptr-index', 'scalar-ring', 'scalar-value', 'scalar-pointer-line',
        'scalar-hex', 'scalar-bin', 'scalar-char', 'pointer-track-marker', 'memory-grid',
        'mem-range', 'mem-prev', 'mem-next', 'mem-follow', 'call-stack', 'stat-steps',
        'stat-output', 'stat-depth', 'stat-cells', 'inspector-badge', 'inspector-badge-dot', 'inspector-badge-text'
      ];
      for (const id of ids) this.els[id] = document.getElementById(id);

      document.querySelectorAll('[data-mem-format]').forEach((btn) => {
        btn.addEventListener('click', () => this.setFormat(btn.dataset.memFormat));
      });
      this.els['mem-prev'].addEventListener('click', () => this._nudgePage(-1));
      this.els['mem-next'].addEventListener('click', () => this._nudgePage(1));
      this.els['mem-follow'].addEventListener('click', () => {
        this.manualPage = null;
        this.lastAutoPage = null;
        this.update(this.lastEngine);
      });
      this._syncFormatButtons();
    }

    setFormat(format) {
      if (!['dec', 'hex', 'char'].includes(format)) return;
      this.format = format;
      this._syncFormatButtons();
      if (this.lastEngine) this.update(this.lastEngine);
      if (this.onFormatChange) this.onFormatChange(format);
    }

    _syncFormatButtons() {
      document.querySelectorAll('[data-mem-format]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.memFormat === this.format);
      });
    }

    _nudgePage(delta) {
      if (!this.lastEngine) return;
      const total = this.lastEngine.memory.length;
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const current = this._currentPage(this.lastEngine.pointer, total);
      this.manualPage = Math.max(0, Math.min(pages - 1, current + delta));
      this.update(this.lastEngine);
    }

    _currentPage(pointer, total) {
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (this.manualPage !== null) return Math.min(pages - 1, Math.max(0, this.manualPage));
      const p = pointer >= 0 ? pointer : 0;
      return Math.min(pages - 1, Math.floor(p / PAGE_SIZE));
    }

    update(engine) {
      this.lastEngine = engine || null;
      if (!engine) {
        this._renderEmpty();
        return;
      }
      const st = engine.getState();
      const memory = engine.memory;
      const total = memory.length;
      const pointer = engine.pointer;
      const inArray = pointer >= 0 && pointer < total;
      this._setBadge(st);

      // -------- scalar hero
      if (inArray) {
        const value = memory[pointer];
        const pct = (value / 255) * 100;
        this.els['ptr-status'].textContent = '指针在数组内';
        this.els['ptr-status'].classList.add('is-live');
        this.els['ptr-index'].textContent = '#' + pointer;
        this.els['scalar-value'].textContent = String(value);
        this.els['scalar-hex'].textContent = '0x' + value.toString(16).toUpperCase().padStart(2, '0');
        this.els['scalar-bin'].textContent = value.toString(2).padStart(8, '0');
        this.els['scalar-char'].textContent = charDisplay(value);
        this.els['scalar-ring'].style.setProperty('--pct', pct.toFixed(2) + '%');
        this.els['scalar-ring'].classList.add('has-pointer');
        this.els['scalar-pointer-line'].textContent = '内存指针落在第 ' + pointer + ' 格，当前值 ' + value + '（无符号 8 位）';
        const trackPct = total > 1 ? (pointer / (total - 1)) * 100 : 0;
        this.els['pointer-track-marker'].style.left = Math.max(0, Math.min(100, trackPct)) + '%';
        this.els['pointer-track-marker'].hidden = false;
      } else {
        this.els['ptr-status'].textContent = '等待进入数组';
        this.els['ptr-status'].classList.remove('is-live');
        this.els['ptr-index'].textContent = '—';
        this.els['scalar-value'].textContent = '--';
        this.els['scalar-hex'].textContent = '0x--';
        this.els['scalar-bin'].textContent = '--------';
        this.els['scalar-char'].textContent = '—';
        this.els['scalar-ring'].style.setProperty('--pct', '0%');
        this.els['scalar-ring'].classList.remove('has-pointer');
        this.els['scalar-pointer-line'].textContent = '指针位于第 -1 格（数组之前）。执行第一条 > 后进入单元格 0。';
        this.els['pointer-track-marker'].hidden = true;
      }

      // -------- memory grid
      const autoPage = Math.floor(Math.max(0, pointer) / PAGE_SIZE);
      if (autoPage !== this.lastAutoPage) {
        this.lastAutoPage = autoPage;
      }
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const page = this._currentPage(pointer, total);
      const start = page * PAGE_SIZE;
      const end = Math.min(total, start + PAGE_SIZE);
      let cells = '';
      for (let idx = start; idx < end; idx++) {
        const v = memory[idx];
        const isPtr = idx === pointer;
        const cls = 'mem-cell' + (isPtr ? ' is-pointer' : '') + (v !== 0 ? ' has-value' : '');
        const title = '单元格 ' + idx + ' · 十进制 ' + v + ' · 0x' + v.toString(16).toUpperCase().padStart(2, '0') + ' · 二进制 ' + v.toString(2).padStart(8, '0');
        cells += '<div class="' + cls + '" title="' + title + '" data-index="' + idx + '">' +
          '<span class="mem-index">' + idx + '</span><span class="mem-value">' + escapeHtml(formatValue(v, this.format)) + '</span></div>';
      }
      // pad to keep grid shape when the last page is partial
      const padCount = PAGE_SIZE - (end - start);
      for (let k = 0; k < padCount; k++) cells += '<div class="mem-cell is-ghost" aria-hidden="true"></div>';
      this.els['memory-grid'].innerHTML = cells;
      this.els['mem-range'].textContent = (start + 1) + '–' + end + ' / ' + total + ' 格';
      this.els['mem-prev'].disabled = page <= 0;
      this.els['mem-next'].disabled = page >= pages - 1;
      this.els['mem-follow'].classList.toggle('is-active', this.manualPage === null);
      this.els['mem-follow'].textContent = this.manualPage === null ? '跟随指针' : '回到指针';

      // -------- call stack
      const frames = st.frames || [];
      if (frames.length) {
        let html = '';
        for (let i = frames.length - 1; i >= 0; i--) {
          const f = frames[i];
          const top = i === frames.length - 1;
          html += '<div class="frame-row' + (top ? ' is-top' : '') + '">' +
            '<span class="frame-depth">#' + (frames.length - 1 - i) + '</span>' +
            '<div class="frame-main"><div class="frame-name">' + escapeHtml(f.name) + (f.name === 'main' ? ' <span class="frame-entry">入口</span>' : '') + '</div>' +
            '<div class="frame-meta">指令 ' + f.ip + (f.callLine ? ' · 调用自 L' + f.callLine : '') + '</div></div>' +
            '<span class="frame-dot"></span></div>';
        }
        this.els['call-stack'].innerHTML = html;
      } else {
        this.els['call-stack'].innerHTML = '<div class="empty-hint">调用栈为空</div>';
      }

      // -------- stats
      this.els['stat-steps'].textContent = st.steps.toLocaleString('en-US');
      this.els['stat-output'].textContent = st.outputBytes.toLocaleString('en-US');
      this.els['stat-depth'].textContent = st.callDepth + ' / ' + engine.callDepthLimit;
      this.els['stat-cells'].textContent = total.toLocaleString('en-US');
    }

    _setBadge(st) {
      const badge = this.els['inspector-badge'];
      const dot = this.els['inspector-badge-dot'];
      const label = this.els['inspector-badge-text'];
      if (!st) {
        if (label) label.textContent = '空闲';
        badge.dataset.state = 'idle';
        dot.dataset.state = 'idle';
        return;
      }
      const map = {
        paused: ['已暂停', 'paused'],
        running: ['运行中', 'running'],
        'waiting-input': ['等待输入', 'waiting'],
        done: ['已结束', 'done'],
        error: ['运行时错误', 'error']
      };
      const entry = map[st.status] || [st.status, 'idle'];
      if (label) label.textContent = entry[0];
      badge.dataset.state = entry[1];
      dot.dataset.state = entry[1];
    }

    _renderEmpty() {
      this.els['ptr-status'].textContent = '等待载入程序';
      this.els['ptr-status'].classList.remove('is-live');
      this.els['ptr-index'].textContent = '—';
      this.els['scalar-value'].textContent = '--';
      this.els['scalar-hex'].textContent = '0x--';
      this.els['scalar-bin'].textContent = '--------';
      this.els['scalar-char'].textContent = '—';
      this.els['scalar-ring'].style.setProperty('--pct', '0%');
      this.els['scalar-ring'].classList.remove('has-pointer');
      this.els['scalar-pointer-line'].textContent = '运行或调试程序后，这里会实时显示指针所指单元的标量值。';
      this.els['pointer-track-marker'].hidden = true;
      this.els['memory-grid'].innerHTML = Array.from({ length: PAGE_SIZE }, () => '<div class="mem-cell is-ghost" aria-hidden="true"></div>').join('');
      this.els['mem-range'].textContent = '— / — 格';
      this.els['mem-prev'].disabled = true;
      this.els['mem-next'].disabled = true;
      this.els['call-stack'].innerHTML = '<div class="empty-hint">尚未开始调试</div>';
      this.els['stat-steps'].textContent = '0';
      this.els['stat-output'].textContent = '0';
      this.els['stat-depth'].textContent = '—';
      this.els['stat-cells'].textContent = '—';
      this._setBadge(null);
    }
  }

  window.BFPP_Inspector = { InspectorUI, formatValue, PAGE_SIZE };
})();
