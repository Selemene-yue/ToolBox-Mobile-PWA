/* ============================================================
   工具：TXT 重新排版（支持批量）
   ============================================================ */
import {
  fmtSize, sleep, setLog,
  renderBatchList, makeTextBlobUrl, downloadZip
} from '../../core/utils.js';

const styles = [ new URL('./style.css', import.meta.url).href ];

const RE_LEAD  = /^[\s\u3000\u00a0\ufeff]+/;
const RE_TRAIL = /[\s\u3000\u00a0\ufeff]+$/;
const CHUNK    = 20000;
const PREVIEW  = 12;

/* 章节标题识别（严格模式：标记后必须是空白或行尾） */
const RE_HEADING = /^(?:第\s*[0-9０-９一二三四五六七八九十百千万零〇两]+\s*[章节回卷篇部集话]|卷\s*[0-9０-９一二三四五六七八九十百千万零〇两]+|序章|序言|序幕|楔子|引子|尾声|后记|终章|大结局|前言|番外(?:[0-9０-９一二三四五六七八九十]*)?|(?:chapter|CHAPTER)\s*[0-9]+)(?:\s|$)/;

function mount(container){
  container.innerHTML = `
    <div class="tool-head">
      <a class="back" href="#/">← 返回工具集</a>
      <h2>TXT 重新排版</h2>
      <p class="sub">清除段落前杂乱的缩进与空格，统一加上一致的段落缩进；章节标题自动顶格。支持批量处理。</p>
    </div>

    <div class="panel">
      <p class="rf-tip">提示：文件内容不会上传到任何服务器。</p>

      <div class="field">
        <label for="rf-file">选择文件</label>
        <input type="file" id="rf-file" accept=".txt,text/plain" multiple>
      </div>

      <div class="field">
        <label for="rf-enc">文件编码</label>
        <select id="rf-enc">
          <option value="utf-8">UTF-8（最常见）</option>
          <option value="gbk">GBK / GB18030</option>
          <option value="big5">Big5</option>
          <option value="utf-16le">UTF-16 LE</option>
        </select>
      </div>

      <div class="field">
        <label for="rf-indent">段落缩进</label>
        <div class="rf-inline">
          <select id="rf-indent">
            <option value="full2" selected>两个全角空格（　　）</option>
            <option value="space4">四个半角空格</option>
            <option value="space2">两个半角空格</option>
            <option value="tab">一个 Tab</option>
            <option value="none">不缩进</option>
            <option value="custom">自定义…</option>
          </select>
          <input type="text" id="rf-custom" placeholder="输入自定义缩进内容" hidden>
        </div>
      </div>

      <div class="field">
        <label for="rf-heading">章节标题</label>
        <label class="rf-check">
          <input type="checkbox" id="rf-heading" checked>
          自动识别章节标题并顶格（不缩进）
        </label>
      </div>

      <div class="field">
        <label for="rf-blank">空行处理</label>
        <select id="rf-blank">
          <option value="collapse" selected>多个空行合并为一个</option>
          <option value="keep">保留所有空行</option>
          <option value="remove">删除所有空行</option>
        </select>
      </div>

      <div class="field">
        <label for="rf-eol">换行符</label>
        <select id="rf-eol">
          <option value="crlf" selected>CRLF（Windows 记事本）</option>
          <option value="lf">LF（Unix / macOS）</option>
        </select>
      </div>

      <div class="actions">
        <button id="rf-go" class="primary">开始排版</button>
        <button id="rf-zip" disabled style="display:none">打包下载 ZIP</button>
      </div>

      <progress id="rf-bar" value="0" max="100"></progress>
      <div id="rf-list" class="batch-list"></div>
      <div id="rf-log" class="log"></div>
      <pre id="rf-preview" class="rf-preview" hidden></pre>
    </div>
  `;

  const $ = sel => container.querySelector(sel);
  const fileInput   = $('#rf-file');
  const encSel      = $('#rf-enc');
  const indentSel   = $('#rf-indent');
  const customInput = $('#rf-custom');
  const headingChk  = $('#rf-heading');
  const blankSel    = $('#rf-blank');
  const eolSel      = $('#rf-eol');
  const btnGo       = $('#rf-go');
  const btnZip      = $('#rf-zip');
  const bar         = $('#rf-bar');
  const listEl      = $('#rf-list');
  const logEl       = $('#rf-log');
  const preview     = $('#rf-preview');

  const say = (msg, type) => setLog(logEl, msg, type);

  let results = [];
  const urls  = [];

  function clearResults(){
    for (const u of urls) URL.revokeObjectURL(u);
    urls.length = 0;
    results = [];
    btnZip.disabled = true;
    btnZip.style.display = 'none';
    preview.hidden = true;
    preview.textContent = '';
  }

  indentSel.addEventListener('change', () => {
    const isCustom = indentSel.value === 'custom';
    customInput.hidden = !isCustom;
    if (isCustom) customInput.focus();
  });

  function pickIndent(){
    switch (indentSel.value){
      case 'full2':  return '\u3000\u3000';
      case 'space4': return '    ';
      case 'space2': return '  ';
      case 'tab':    return '\t';
      case 'custom': return customInput.value;
      default:       return '';
    }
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

    const list      = renderBatchList(listEl, files);
    const indent    = pickIndent();
    const blankMode = blankSel.value;
    const eol       = eolSel.value === 'lf' ? '\n' : '\r\n';
    const checkHead = headingChk.checked;

    try{
      for (let fi = 0; fi < files.length; fi++){
        const f = files[fi];
        list.setStatus(fi, 'working', '处理中…');

        try{
          const buf = await f.arrayBuffer();
          let text;
          try{
            text = new TextDecoder(encSel.value).decode(buf);
          }catch(e){
            throw new Error('解码失败，请换一个「文件编码」再试');
          }
          if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
          if (!text.trim()) throw new Error('文件内容为空');

          const lines = text.replace(/\r\n?/g, '\n').split('\n');
          const total = lines.length;
          const out   = [];
          let headingCount = 0;

          for (let i = 0; i < total; i++){
            const line = lines[i].replace(RE_LEAD, '').replace(RE_TRAIL, '');

            if (line){
              if (checkHead && RE_HEADING.test(line)){
                out.push(line);            // 章节标题：顶格
                headingCount++;
              }else{
                out.push(indent + line);   // 普通段落：统一缩进
              }
            }else if (blankMode !== 'remove'){
              if (blankMode === 'keep' || (out.length && out[out.length - 1] !== '')){
                out.push('');
              }
            }

            if ((i + 1) % CHUNK === 0){
              const pct = Math.round((i + 1) / total * 100);
              list.setStatus(fi, 'working', `处理中 ${pct}%`);
              await sleep(0);
            }
          }

          while (out.length && out[out.length - 1] === '') out.pop();
          let start = 0;
          while (start < out.length && out[start] === '') start++;
          const finalLines = start ? out.slice(start) : out;

          const outText = finalLines.join(eol);
          if (!outText) throw new Error('排版后没有内容');

          const outName = f.name.replace(/\.txt$/i, '') + '.reflowed.txt';
          const { url } = makeTextBlobUrl(outText);
          urls.push(url);
          results.push({ name: outName, text: outText, url });

          /* 单文件时额外给预览 */
          if (files.length === 1){
            preview.textContent = finalLines.slice(0, PREVIEW).join(eol);
            preview.hidden = false;
          }

          list.setStatus(fi, 'ok', `完成（${headingCount} 个标题）`, url, outName);
        }catch(err){
          console.error(err);
          list.setStatus(fi, 'err', '失败：' + err.message);
        }
      }

      bar.value = 100;

      if (results.length === 1){
        say('排版完成，可点击列表中「下载」保存文件。', 'ok');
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
      await downloadZip('reflowed.zip',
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
  id:   'reflow',
  name: 'TXT 重新排版',
  icon: '排',
  desc: '清除段落前杂乱缩进与空格，统一加上一致的段落缩进；章节标题自动顶格。支持批量处理。',
  styles,
  mount
};