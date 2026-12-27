/* BF++ Studio — small offline Markdown renderer for bundled documentation.
   Supports headings, paragraphs, lists, fenced code, tables, blockquotes,
   horizontal rules, inline code/bold/italic/links. Everything is escaped. */
(function () {
  'use strict';
  const { escapeHtml } = window.BFPP_Highlight;

  function inline(text) {
    let out = '';
    let i = 0;
    const n = text.length;
    while (i < n) {
      const ch = text[i];
      if (ch === '`') {
        const j = text.indexOf('`', i + 1);
        if (j !== -1) {
          out += '<code>' + escapeHtml(text.slice(i + 1, j)) + '</code>';
          i = j + 1;
          continue;
        }
      }
      if (ch === '*' && text[i + 1] === '*') {
        const j = text.indexOf('**', i + 2);
        if (j !== -1 && j > i + 2) {
          out += '<strong>' + inline(text.slice(i + 2, j)) + '</strong>';
          i = j + 2;
          continue;
        }
      }
      if (ch === '*') {
        const j = text.indexOf('*', i + 1);
        if (j !== -1 && j > i + 1 && text[i + 1] !== ' ' && text[j - 1] !== ' ') {
          out += '<em>' + inline(text.slice(i + 1, j)) + '</em>';
          i = j + 1;
          continue;
        }
      }
      if (ch === '[') {
        const m = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/.exec(text.slice(i));
        if (m) {
          out += '<a href="' + escapeHtml(m[2]) + '" target="_blank" rel="noopener noreferrer">' + inline(m[1]) + '</a>';
          i += m[0].length;
          continue;
        }
      }
      let j = i + 1;
      while (j < n && !['`', '*', '['].includes(text[j])) j++;
      out += escapeHtml(text.slice(i, j));
      i = j;
    }
    return out;
  }

  function plainInline(text) {
    return text.replace(/`/g, '').replace(/\*\*/g, '').replace(/\*/g, '');
  }

  function highlightCode(code, lang) {
    if (lang === 'bfpp' || lang === 'bf') {
      let names = new Set();
      try {
        const r = window.BFPP.tryParse(code);
        if (r && r.ok && r.program) names = new Set(Object.keys(r.program.functionMap));
      } catch (_) { /* highlight as plain BF++ */ }
      return window.BFPP_Highlight.highlightBFPP(code, names);
    }
    return escapeHtml(code);
  }

  function isBlockStart(line) {
    return /^(#{2,3}\s|```|>\s?|\s*[-*]\s+|\s*\d+\.\s+|\|)/.test(line) || /^(-{3,}|\*{3,})\s*$/.test(line);
  }

  function splitTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map((c) => c.trim());
  }

  /**
   * @param {string} markdown
   * @param {{sectionOffset?: number}} [opts]
   * @returns {{html: string, sections: Array<{id:string,title:string,raw:string,index:number}>}}
   */
  function renderMarkdown(markdown, opts) {
    opts = opts || {};
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    const sections = [];
    let i = 0;
    let sectionNo = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (line.trim() === '') { i++; continue; }

      // fenced code
      const fence = /^```(\w*)\s*$/.exec(line);
      if (fence) {
        const lang = fence[1] || '';
        const buf = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++; // closing fence
        const code = buf.join('\n');
        out.push('<pre' + (lang ? ' data-lang="' + escapeHtml(lang) + '"' : '') + '><code>' + highlightCode(code, lang) + '</code></pre>');
        continue;
      }

      // headings
      const h2 = /^##\s+(.+?)\s*#*\s*$/.exec(line);
      if (h2) {
        const raw = h2[1];
        const id = 'sec-' + (opts.sectionOffset || 0) + '-' + sections.length;
        sections.push({ id, title: plainInline(raw), raw, index: sectionNo });
        const no = String(sectionNo + 1).padStart(2, '0');
        out.push('<h2 id="' + id + '"><span class="doc-h2-no">' + no + '</span>' + inline(raw) + '</h2>');
        sectionNo++;
        i++;
        continue;
      }
      const h3 = /^###\s+(.+?)\s*#*\s*$/.exec(line);
      if (h3) {
        out.push('<h3>' + inline(h3[1]) + '</h3>');
        i++;
        continue;
      }
      const h1 = /^#\s+(.+?)\s*#*\s*$/.exec(line);
      if (h1) {
        out.push('<h1>' + inline(h1[1]) + '</h1>');
        i++;
        continue;
      }
      // hr
      if (/^(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr/>'); i++; continue; }

      // blockquote
      if (/^>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
        out.push('<blockquote><p>' + inline(buf.join(' ')) + '</p></blockquote>');
        continue;
      }

      // table
      if (/^\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        const headers = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) { rows.push(splitTableRow(lines[i])); i++; }
        let t = '<table><thead><tr>' + headers.map((h) => '<th>' + inline(h) + '</th>').join('') + '</tr></thead><tbody>';
        for (const r of rows) {
          t += '<tr>' + headers.map((_, idx) => '<td>' + inline(r[idx] || '') + '</td>').join('') + '</tr>';
        }
        t += '</tbody></table>';
        out.push(t);
        continue;
      }

      // lists (unordered / ordered)
      const ul = /^(\s*)[-*]\s+(.+)$/.exec(line);
      const ol = /^(\s*)\d+\.\s+(.+)$/.exec(line);
      if (ul || ol) {
        const ordered = !!ol;
        const items = [];
        while (i < lines.length) {
          const m = ordered ? /^(\s*)\d+\.\s+(.+)$/.exec(lines[i]) : /^(\s*)[-*]\s+(.+)$/.exec(lines[i]);
          if (!m) {
            // continuation line for the previous item (indented, not a new block)
            if (items.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
              items[items.length - 1] += ' ' + lines[i].trim();
              i++;
              continue;
            }
            break;
          }
          const indent = m[1].length;
          items.push((indent >= 2 ? '<span class="doc-sub">↳ </span>' : '') + m[2]);
          i++;
        }
        out.push((ordered ? '<ol>' : '<ul>') + items.map((it) => '<li>' + inline(it) + '</li>').join('') + (ordered ? '</ol>' : '</ul>'));
        continue;
      }

      // paragraph
      const buf = [line];
      i++;
      while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i]) && !/^#\s/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      out.push('<p>' + inline(buf.join(' ')) + '</p>');
    }

    return { html: out.join('\n'), sections };
  }

  window.BFPP_Markdown = { renderMarkdown, inline, escapeHtml };
})();
