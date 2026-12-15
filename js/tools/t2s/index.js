/* ============================================================
   工具：繁体 → 简体（支持批量）
   ============================================================ */
import {
  fmtSize, sleep, loadScript, setLog,
  renderBatchList, makeTextBlobUrl, downloadZip
} from '../../core/utils.js';

const OPENCC_CDN = 'https://cdn.jsdelivr.net/npm/opencc-js@1/dist/umd/full.js';
const CHUNK      = 300000;

const styles = [ new URL('./style.css', import.meta.url).href ];

function mount(container){
  container.innerHTML = `
    <div class="tool-head">
      <a class="back" href="#/">← 返回工具集</a>
      <h2>繁体 → 简体</h2>
      <p class="sub">支持 .txt 文本文件（可多选），全部在本地转换。</p>
    </div>

    <div class="panel">
      <p class="t2s-tip">提示：文件内容不会上传到任何服务器。</p>

      <div class="field">
        <label for="t2s-file">选择文件</label>
        <input type="file" id="t2s-file" accept=".txt,text/plain" multiple>
      </div>

      <div class="field">
        <label for="t2s-mode">转换模式</label>
        <select id="t2s-mode">
          <option value="t2s">繁体 → 简体（只换字，保留原用词）</option>
          <option value="tw2sp">台湾正体 → 简体（含用词转换）</option>
        </select>
      </div>

      <div class="field">
        <label for="t2s-enc">文件编码</label>
        <select id="t2s-enc">
          <option value="utf-8">UTF-8（最常见）</option>
          <option value="gbk">GBK / GB18030</option>
          <option value="big5">Big5</option>
          <option value="utf-16le">UTF-16 LE</option>
        </select>
      </div>

      <div class="actions">
        <button id="t2s-go" class="primary">开始转换</button>
        <button id="t2s-zip" disabled style="display:none">打包下载 ZIP</button>
      </div>

      <progress id="t2s-bar" value="0" max="100"></progress>
      <div id="t2s-list" class="batch-list"></div>
      <div id="t2s-log" class="log"></div>
    </div>
  `;

  const $ = sel => container.querySelector(sel);
  const fileInput = $('#t2s-file');
  const modeSel   = $('#t2s-mode');
  const encSel    = $('#t2s-enc');
  const btnGo     = $('#t2s-go');
  const btnZip    = $('#t2s-zip');
  const bar       = $('#t2s-bar');
  const listEl    = $('#t2s-list');
  const logEl     = $('#t2s-log');

  const say = (msg, type) => setLog(logEl, msg, type);

  let results = [];          // [{ name, text, url }]
  const urls  = [];          // 需在 cleanup 时 revoke

  function clearResults(){
    for (const u of urls) URL.revokeObjectURL(u);
    urls.length = 0;
    results = [];
    btnZip.disabled = true;
    btnZip.style.display = 'none';
  }

  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files);
    clearResults();
    listEl.innerHTML = '';
    if (!files.length){ say(''); return; }
    const total = files.reduce((s, f) => s + f.size, 0);
    if (files.length === 1){
      say(`已选择：${files[0].name}（${fmtSize(files[0].size)}）`);
    }else{
      say(`已选择 ${files.length} 个文件，总大小 ${fmtSize(total)}`);
    }
  });

  btnGo.addEventListener('click', async () => {
    const files = Array.from(fileInput.files);
    if (!files.length){ say('请先选择至少一个 txt 文件', 'err'); return; }

    clearResults();
    btnGo.disabled = true;
    bar.value = 0;

    const list = renderBatchList(listEl, files);

    try{
      /* OpenCC 只加载一次 */
      say('正在加载字典…');
      await loadScript(OPENCC_CDN);
      if (!window.OpenCC) throw new Error('字典库未正确加载');

      const from    = modeSel.value === 'tw2sp' ? 'tw' : 't';
      const convert = window.OpenCC.Converter({ from, to: 'cn' });

      for (let fi = 0; fi < files.length; fi++){
        const f = files[fi];
        list.setStatus(fi, 'working', '处理中…');

        try{
          const buf  = await f.arrayBuffer();
          let   text = new TextDecoder(encSel.value).decode(buf);
          if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
          if (!text) throw new Error('文件内容为空');

          /* 分块转换（长文件不让主线程卡死） */
          const parts = [];
          let idx = 0;
          while (idx < text.length){
            let end = Math.min(idx + CHUNK, text.length);
            if (end < text.length){
              const nl = text.lastIndexOf('\n', end);
              if (nl >= idx) end = nl + 1;
            }
            parts.push(convert(text.slice(idx, end)));
            idx = end;
            if (idx < text.length){
              const pct = Math.round(idx / text.length * 100);
              list.setStatus(fi, 'working', `处理中 ${pct}%`);
              await sleep(0);
            }
          }
          const converted = parts.join('');

          const outName = f.name.replace(/\.txt$/i, '') + '.simplified.txt';
          const { url } = makeTextBlobUrl(converted);
          urls.push(url);
          results.push({ name: outName, text: converted, url });

          list.setStatus(fi, 'ok', '完成', url, outName);
        }catch(err){
          console.error(err);
          list.setStatus(fi, 'err', '失败：' + err.message);
        }
      }

      bar.value = 100;

      if (results.length === 1){
        say('转换完成，可点击列表中「下载」保存文件。', 'ok');
      }else if (results.length > 1){
        btnZip.disabled = false;
        btnZip.style.display = 'inline-block';
        say(`已完成 ${results.length}/${files.length} 个文件，可逐个下载或打包下载 ZIP。`, 'ok');
      }else{
        say('全部处理失败，请查看列表错误信息。', 'err');
      }
    }catch(err){
      console.error(err);
      say('出错：' + err.message, 'err');
    }finally{
      btnGo.disabled = false;
    }
  });

  btnZip.addEventListener('click', async () => {
    if (results.length < 2) return;
    btnZip.disabled = true;
    try{
      say('正在打包 ZIP…');
      await downloadZip('converted.zip',
        results.map(r => ({ name: r.name, text: r.text })));
      say('ZIP 已开始下载。', 'ok');
    }catch(err){
      console.error(err);
      say('打包失败：' + err.message, 'err');
    }finally{
      btnZip.disabled = false;
    }
  });

  return function cleanup(){
    clearResults();
  };
}

export default {
  id:   't2s',
  name: '繁体转简体',
  icon: '简',
  desc: '把繁体中文 txt 全文转换为简体，支持台湾正体用词转换（軟體 → 软件）。支持批量处理。',
  styles,
  mount
};