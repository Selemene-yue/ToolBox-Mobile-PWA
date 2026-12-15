/* ============================================================
   core/utils.js —— 与业务无关的通用函数
   ============================================================ */

/** 人类可读的文件大小 */
export function fmtSize(n){
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(2) + ' MB';
}

/** 让出主线程，避免长时间循环卡死界面 */
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 复制文本，优先 Clipboard API，失败降级 execCommand */
export async function copyToClipboard(text){
  try{
    await navigator.clipboard.writeText(text);
    return true;
  }catch(e){
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try{ ok = document.execCommand('copy'); }catch(_){}
    document.body.removeChild(ta);
    return ok;
  }
}

/* ---- 按需加载外部资源，同一个地址只加载一次 ---- */
const scriptCache = new Map();
const styleCache  = new Set();

export function loadScript(src){
  if (scriptCache.has(src)) return scriptCache.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload  = () => resolve();
    s.onerror = () => { scriptCache.delete(src); reject(new Error('脚本加载失败：' + src)); };
    document.head.appendChild(s);
  });
  scriptCache.set(src, p);
  return p;
}

export function loadStyle(href){
  if (styleCache.has(href)) return Promise.resolve();
  styleCache.add(href);
  return new Promise(resolve => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    l.onload = l.onerror = () => resolve();   // 样式失败不阻塞功能
    document.head.appendChild(l);
  });
}

/** 统一的日志输出，保证各工具样式一致 */
export function setLog(el, msg, type){
  el.textContent = msg || '';
  el.className = 'log' + (type ? ' ' + type : '');
}

/* ============================================================
   批量处理公共辅助
   ============================================================ */

/** 用 text 创建「带 BOM 的 UTF-8 文本 blob + URL」 */
export function makeTextBlobUrl(text){
  const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
  return { blob, url: URL.createObjectURL(blob) };
}

/** 加载 JSZip（CDN，单例） */
const JSZIP_CDN = 'https://cdn.jsdelivr.net/npm/jszip@3/dist/jszip.min.js';
export async function loadJSZip(){
  if (window.JSZip) return window.JSZip;
  await loadScript(JSZIP_CDN);
  if (!window.JSZip) throw new Error('JSZip 加载失败');
  return window.JSZip;
}

/**
 * 打包多个文本为 ZIP 并触发下载
 * @param {string} zipName  下载的 zip 文件名
 * @param {{name:string,text:string}[]} items
 */
export async function downloadZip(zipName, items){
  const JSZip = await loadJSZip();
  const zip = new JSZip();
  for (const it of items){
    zip.file(it.name, '\uFEFF' + it.text);   // 每个文件都加 BOM，Windows 记事本兼容
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function _escHtml(s){
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

/**
 * 渲染批量文件列表
 * 返回 setStatus(i, status, text, dlUrl?, dlName?) 用于更新某一行状态
 * status: 'wait' | 'working' | 'ok' | 'err'
 */
export function renderBatchList(listEl, files){
  listEl.innerHTML = files.map((f, i) => `
    <div class="batch-item" data-i="${i}">
      <span class="name" title="${_escHtml(f.name)}">${_escHtml(f.name)}</span>
      <span class="size">${fmtSize(f.size)}</span>
      <span class="status wait">等待</span>
      <span class="dl"></span>
    </div>`).join('');

  const items = listEl.querySelectorAll('.batch-item');
  return {
    setStatus(i, status, text, dlUrl, dlName){
      const el = items[i];
      if (!el) return;
      const st = el.querySelector('.status');
      st.className = 'status ' + status;
      st.textContent = text;

      const dl = el.querySelector('.dl');
      dl.innerHTML = '';
      if (dlUrl){
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = dlName || '';
        a.textContent = '下载';
        dl.appendChild(a);
      }
    }
  };
}