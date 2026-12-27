/* BF++ Studio — lightweight overlay code editor with syntax highlighting,
   line numbers, breakpoint gutter and current-instruction highlighting. */
(function () {
  'use strict';

  const LINE_HEIGHT = 24;
  const PAD_TOP = 18;
  const BF_CHARS = new Set(['+', '-', '<', '>', '[', ']', '.', ',']);
  const INLINE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /**
   * Tokenise BF++ source and return styled HTML mirroring the exact source text.
   * @param {string} src
   * @param {Set<string>|string[]} [functionNames]
   */
  function highlightBFPP(src, functionNames) {
    const names = functionNames instanceof Set ? functionNames : new Set(functionNames || []);
    let out = '';
    let i = 0;
    const n = src.length;
    const span = (cls, text) => '<span class="tok-' + cls + '">' + escapeHtml(text) + '</span>';
    while (i < n) {
      const ch = src[i];
      const next = i + 1 < n ? src[i + 1] : '';
      // Comments
      if (ch === '#') {
        let j = i + 1;
        while (j < n && src[j] !== '\n') j++;
        out += span('comment', src.slice(i, j));
        i = j;
        continue;
      }
      if (ch === '/' && next === '/') {
        let j = i + 2;
        while (j < n && src[j] !== '\n') j++;
        out += span('comment', src.slice(i, j));
        i = j;
        continue;
      }
      if (ch === '/' && next === '*') {
        let j = i + 2;
        while (j < n && !(src[j] === '*' && src[j + 1] === '/')) j++;
        j = j < n ? j + 2 : n;
        out += span('comment', src.slice(i, j));
        i = j;
        continue;
      }
      // Function definition header at the start of a line: [<name>
      const atLineStart = i === 0 || src[i - 1] === '\n';
      if (atLineStart && ch === '[' && next === '<') {
        let j = i + 2;
        while (j < n && src[j] !== '>' && src[j] !== '\n') j++;
        if (j < n && src[j] === '>') {
          out += '<span class="tok-fnhead">' + escapeHtml(src.slice(i, j + 1)) + '</span>';
          i = j + 1;
          continue;
        }
      }
      // BF operators
      if (BF_CHARS.has(ch)) {
        let cls = 'op';
        if (ch === '+' || ch === '-') cls = 'arith';
        else if (ch === '<' || ch === '>') cls = 'move';
        else if (ch === '[' || ch === ']') cls = 'loop';
        else if (ch === '.' || ch === ',') cls = 'io';
        out += span(cls, ch);
        i++;
        continue;
      }
      // Identifiers / function calls
      if (INLINE_NAME_RE.test(ch)) {
        let j = i + 1;
        while (j < n && INLINE_NAME_RE.test(src[j])) j++;
        const word = src.slice(i, j);
        // allow trailing digits/underscores in call names
        out += names.has(word) ? span('call', word) : escapeHtml(word);
        i = j;
        continue;
      }
      // everything else (whitespace, newlines, punctuation) verbatim
      let j = i + 1;
      while (j < n) {
        const c = src[j];
        if (c === '#' || c === '/' || c === '\n' || c === '\r' || BF_CHARS.has(c) || INLINE_NAME_RE.test(c)) break;
        if (c === '[' && (j === 0 || src[j - 1] === '\n') && src[j + 1] === '<') break;
        j++;
      }
      out += escapeHtml(src.slice(i, j));
      i = j;
    }
    return out;
  }

  class CodeEditor {
    constructor(root, callbacks) {
      this.root = root;
      this.callbacks = callbacks || {};
      this.breakpoints = new Set();
      this.lineCount = 1;
      this._build();
      this._bind();
      this.setValue('', { silent: true });
    }

    _build() {
      this.root.classList.add('code-editor');
      this.root.innerHTML = [
        '<div class="editor-viewport">',
        '  <div class="editor-gutter" aria-label="行号与断点">',
        '    <div class="gutter-inner"></div>',
        '  </div>',
        '  <div class="editor-code">',
        '    <div class="editor-layer" aria-hidden="true">',
        '      <div class="debug-line" hidden></div>',
        '      <pre class="editor-highlight"><code></code></pre>',
        '    </div>',
        '    <textarea class="editor-input" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" wrap="off" aria-label="BF++ 源代码编辑器"></textarea>',
        '  </div>',
        '</div>'
      ].join('');
      this.gutter = this.root.querySelector('.editor-gutter');
      this.gutterInner = this.root.querySelector('.gutter-inner');
      this.layer = this.root.querySelector('.editor-layer');
      this.codeEl = this.root.querySelector('.editor-highlight code');
      this.textarea = this.root.querySelector('.editor-input');
      this.debugLineEl = this.root.querySelector('.debug-line');
      this.editorCode = this.root.querySelector('.editor-code');
    }

    _bind() {
      this.textarea.addEventListener('input', () => {
        this._refresh();
        if (this.callbacks.onChange) this.callbacks.onChange(this.textarea.value);
        this._emitCursor();
      });
      const onScroll = () => {
        this.gutterInner.style.transform = 'translateY(' + -this.textarea.scrollTop + 'px)';
        this.layer.style.transform = 'translate(' + -this.textarea.scrollLeft + 'px,' + -this.textarea.scrollTop + 'px)';
      };
      this.textarea.addEventListener('scroll', onScroll);
      this.textarea.addEventListener('click', () => this._emitCursor());
      this.textarea.addEventListener('keyup', () => this._emitCursor());
      this.textarea.addEventListener('select', () => this._emitCursor());
      this.gutter.addEventListener('click', (e) => {
        const lineEl = e.target.closest('.gutter-line');
        if (!lineEl) return;
        const line = Number(lineEl.dataset.line);
        if (this.callbacks.onToggleBreakpoint) this.callbacks.onToggleBreakpoint(line);
      });
      this.textarea.addEventListener('keydown', (e) => this._onKeyDown(e));
    }

    _onKeyDown(e) {
      const ta = this.textarea;
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) {
          this._outdent();
        } else {
          this._insert('  ');
        }
        return;
      }
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const pos = ta.selectionStart;
        const before = ta.value.slice(0, pos);
        const lineStart = before.lastIndexOf('\n') + 1;
        const line = ta.value.slice(lineStart, pos);
        const indent = (line.match(/^[ \t]*/) || [''])[0];
        let extra = '';
        const trimmed = line.trimEnd();
        if (trimmed.endsWith('[') && !trimmed.startsWith('[<')) extra = '  ';
        this._insert('\n' + indent + extra);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        const line = this.getCursor().line;
        if (this.callbacks.onToggleBreakpoint) this.callbacks.onToggleBreakpoint(line);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        this._toggleComment();
      }
    }

    _insert(text) {
      const ta = this.textarea;
      ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }

    _outdent() {
      const ta = this.textarea;
      const pos = ta.selectionStart;
      const before = ta.value.slice(0, pos);
      const lineStart = before.lastIndexOf('\n') + 1;
      const lead = ta.value.slice(lineStart).match(/^[ \t]{1,2}/);
      if (lead) {
        const s = ta.selectionStart;
        ta.setSelectionRange(lineStart, lineStart + lead[0].length);
        ta.setRangeText('', ta.selectionStart, ta.selectionEnd, 'start');
        ta.setSelectionRange(Math.max(lineStart, s - lead[0].length), Math.max(lineStart, s - lead[0].length));
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    _toggleComment() {
      const ta = this.textarea;
      const value = ta.value;
      const start = value.lastIndexOf('\n', ta.selectionStart - 1) + 1;
      let end = value.indexOf('\n', ta.selectionEnd);
      if (end === -1) end = value.length;
      const block = value.slice(start, end);
      const lines = block.split('\n');
      const allCommented = lines.every((l) => l.trim() === '' || /^(\s*)#/.test(l));
      const next = lines.map((l) => {
        if (allCommented) return l.replace(/^(\s*)# ?/, '$1');
        return l.trim() === '' ? l : l.replace(/^(\s*)/, '$1# ');
      }).join('\n');
      ta.setRangeText(next, start, end, 'select');
      ta.setSelectionRange(start, start + next.length);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }

    _refresh() {
      const value = this.textarea.value;
      this._refreshHighlight();
      this._refreshGutter();
      const cursor = this.getCursor();
      if (cursor.line !== this.lastCursorLine) {
        this.lastCursorLine = cursor.line;
      }
    }

    _refreshHighlight() {
      const names = this.functionNames || new Set();
      this.codeEl.innerHTML = highlightBFPP(this.textarea.value, names) + ' ';
    }

    _refreshGutter() {
      const count = Math.max(1, this.textarea.value.split('\n').length);
      if (count !== this.lineCount) {
        this.lineCount = count;
        const frag = [];
        for (let l = 1; l <= count; l++) {
          frag.push('<div class="gutter-line" data-line="' + l + '"><span class="bp-dot" aria-hidden="true"></span><span class="ln">' + l + '</span></div>');
        }
        this.gutterInner.innerHTML = frag.join('');
      }
      this._renderBreakpoints();
    }

    _renderBreakpoints() {
      const lines = this.gutterInner.querySelectorAll('.gutter-line');
      for (const el of lines) {
        const line = Number(el.dataset.line);
        el.classList.toggle('has-bp', this.breakpoints.has(line));
      }
    }

    _emitCursor() {
      if (this.callbacks.onCursor) this.callbacks.onCursor(this.getCursor());
    }

    getCursor() {
      const pos = this.textarea.selectionStart || 0;
      const before = this.textarea.value.slice(0, pos);
      const lastNl = before.lastIndexOf('\n');
      return { line: before.split('\n').length, column: pos - lastNl, position: pos };
    }

    setValue(value, opts) {
      opts = opts || {};
      this.textarea.value = value == null ? '' : value;
      // Reset the caret too: assigning .value leaves it at the end, which
      // makes the browser scroll past the first lines and reports a bogus
      // cursor position before a tab's remembered position is restored.
      this.textarea.setSelectionRange(0, 0);
      this.textarea.scrollTop = 0;
      this.textarea.scrollLeft = 0;
      this.gutterInner.style.transform = 'translateY(0px)';
      this.layer.style.transform = 'translate(0px,0px)';
      this.lineCount = -1;
      this._refresh();
      if (!opts.silent && this.callbacks.onChange) this.callbacks.onChange(this.textarea.value);
      this._emitCursor();
    }

    getValue() { return this.textarea.value; }

    setFunctionNames(names) {
      this.functionNames = names instanceof Set ? names : new Set(names || []);
      this._refreshHighlight();
    }

    setBreakpoints(lines) {
      this.breakpoints = new Set(Array.from(lines || []).map(Number).filter((n) => Number.isInteger(n) && n > 0));
      this._renderBreakpoints();
    }

    toggleBreakpoint(line) {
      if (this.breakpoints.has(line)) this.breakpoints.delete(line);
      else this.breakpoints.add(line);
      this._renderBreakpoints();
      return this.breakpoints.has(line);
    }

    setDebugLine(line, kind) {
      if (!line) {
        this.debugLineEl.hidden = true;
        return;
      }
      this.debugLineEl.hidden = false;
      this.debugLineEl.classList.toggle('is-error', kind === 'error');
      this.debugLineEl.style.top = (PAD_TOP + (line - 1) * LINE_HEIGHT) + 'px';
    }

    revealLine(line, column) {
      const ta = this.textarea;
      const lines = ta.value.split('\n');
      line = Math.max(1, Math.min(lines.length, line));
      let offset = 0;
      for (let l = 0; l < line - 1; l++) offset += lines[l].length + 1;
      const col = Math.max(1, Math.min(lines[line - 1].length + 1, column || 1));
      const pos = offset + col - 1;
      ta.focus();
      ta.setSelectionRange(pos, pos);
      const targetTop = Math.max(0, (line - 3) * LINE_HEIGHT);
      ta.scrollTop = targetTop;
      this._emitCursor();
    }

    focus() { this.textarea.focus(); }
  }

  window.BFPP_Highlight = { highlightBFPP, escapeHtml };
  window.BFPP_Editor = { CodeEditor, LINE_HEIGHT, PAD_TOP };
})();
