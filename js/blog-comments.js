// Blog comments + visitor counter backed by Appwrite (Singapore)
(function () {
  var EP = 'https://sgp.cloud.appwrite.io/v1';
  var PROJECT = '6b380713001e93297f68';
  var DB = '6b380735000829abd4ad';
  var COMMENTS = '6b38074a002371e274bd';
  var STATS = '6b3807da003d383af5d6';
  var STATS_ROW = '6b380830001606f2f727';
  var page = location.pathname;

  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'X-Appwrite-Project': PROJECT, 'Content-Type': 'application/json' }, opts.headers || {});
    return fetch(EP + path, opts).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || r.status); return j; });
    });
  }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  function fmtTime(iso) {
    var d = new Date(iso);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') +
      ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // ---- visitor counter (once per browser session) ----
  function visitor() {
    var el = document.getElementById('aw-visitor');
    api('/tablesdb/' + DB + '/tables/' + STATS + '/rows/' + STATS_ROW).then(function (row) {
      var n = row.count || 0;
      if (!sessionStorage.getItem('aw-visited')) {
        sessionStorage.setItem('aw-visited', '1');
        n += 1;
        api('/tablesdb/' + DB + '/tables/' + STATS + '/rows/' + STATS_ROW, {
          method: 'PATCH', body: JSON.stringify({ data: { count: n } })
        }).catch(function () {});
      }
      if (el) el.textContent = '总访客 ' + n.toLocaleString() + ' 人次';
    }).catch(function () { if (el) el.textContent = ''; });
  }

  // ---- comments ----
  function renderComments(box, rows) {
    if (!rows.length) { box.innerHTML = '<p style="opacity:.6">还没有评论，来抢沙发。</p>'; return; }
    box.innerHTML = rows.map(function (r) {
      return '<div style="padding:10px 0;border-bottom:1px solid rgba(128,128,128,.25)">' +
        '<div><strong>' + esc(r.name) + '</strong> <span style="opacity:.55;font-size:.85em">' + fmtTime(r.$createdAt) + '</span></div>' +
        '<div style="margin-top:4px;white-space:pre-wrap;word-break:break-word">' + esc(r.content) + '</div></div>';
    }).join('');
  }
  function loadComments(box) {
    var q = [
      JSON.stringify({ method: 'equal', attribute: 'page', values: [page] }),
      JSON.stringify({ method: 'equal', attribute: 'status', values: ['approved'] }),
      JSON.stringify({ method: 'orderDesc', attribute: '$createdAt' }),
      JSON.stringify({ method: 'limit', values: [100] })
    ];
    var qs = q.map(function (s) { return 'queries[]=' + encodeURIComponent(s); }).join('&');
    api('/tablesdb/' + DB + '/tables/' + COMMENTS + '/rows?' + qs)
      .then(function (res) { renderComments(box, res.rows || []); })
      .catch(function () { box.innerHTML = '<p style="opacity:.6">评论加载失败，稍后再试。</p>'; });
  }
  function initComments() {
    var host = document.querySelector('article') || document.querySelector('.post') || document.querySelector('main');
    if (!host || document.getElementById('aw-comments')) return;
    var wrap = document.createElement('section');
    wrap.id = 'aw-comments';
    wrap.style.cssText = 'margin:32px 0;padding-top:16px';
    wrap.innerHTML =
      '<h3>评论</h3>' +
      '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">' +
      '<input id="aw-name" maxlength="64" placeholder="昵称" style="padding:8px;border:1px solid rgba(128,128,128,.4);border-radius:6px;background:transparent;color:inherit">' +
      '<textarea id="aw-content" maxlength="2000" rows="4" placeholder="写点什么…" style="padding:8px;border:1px solid rgba(128,128,128,.4);border-radius:6px;background:transparent;color:inherit;resize:vertical"></textarea>' +
      '<input id="aw-hp" tabindex="-1" autocomplete="off" style="display:none">' +
      '<div><button id="aw-submit" style="padding:8px 20px;border-radius:6px;cursor:pointer">发表评论</button> ' +
      '<span id="aw-msg" style="opacity:.7"></span></div></div>' +
      '<div id="aw-list">加载中…</div>';
    host.appendChild(wrap);
    var list = wrap.querySelector('#aw-list');
    loadComments(list);
    wrap.querySelector('#aw-submit').addEventListener('click', function () {
      var name = wrap.querySelector('#aw-name').value.trim();
      var content = wrap.querySelector('#aw-content').value.trim();
      var msg = wrap.querySelector('#aw-msg');
      if (wrap.querySelector('#aw-hp').value) return;
      if (!name || !content) { msg.textContent = '昵称和内容都要填。'; return; }
      var last = +localStorage.getItem('aw-last-comment') || 0;
      if (Date.now() - last < 30000) { msg.textContent = '发太快了，歇 30 秒。'; return; }
      msg.textContent = '提交中…';
      api('/tablesdb/' + DB + '/tables/' + COMMENTS + '/rows', {
        method: 'POST',
        body: JSON.stringify({
          rowId: 'unique()',
          data: { page: page, name: name, content: content, status: 'approved' },
          permissions: ['read("any")']
        })
      }).then(function () {
        localStorage.setItem('aw-last-comment', String(Date.now()));
        wrap.querySelector('#aw-content').value = '';
        msg.textContent = '发表成功。';
        loadComments(list);
      }).catch(function (e) { msg.textContent = '发表失败：' + e.message; });
    });
  }

  function init() {
    // visitor badge in footer if present, else fixed corner
    var footer = document.querySelector('footer');
    var badge = document.createElement('div');
    badge.id = 'aw-visitor';
    badge.style.cssText = 'text-align:center;opacity:.65;font-size:.9em;padding:8px 0';
    if (footer) footer.appendChild(badge); else document.body.appendChild(badge);
    visitor();
    // comments only on article pages (path with date or /post/)
    if (/\/\d{4}\/\d{2}\/\d{2}\//.test(page)) initComments();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
