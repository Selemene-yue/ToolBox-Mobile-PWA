/* ============================================================
   app.js —— 极简 hash 路由
   #/            首页
   #/<tool-id>   工具页
   ============================================================ */
import { TOOLS, getTool } from './registry.js';
import { loadStyle }      from './core/utils.js';

const app = document.getElementById('app');
let cleanup = null;   // 当前工具的清理函数

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js');
}

/* ---------- 首页 ---------- */
function renderHome(){
  app.innerHTML = `
    <section class="hero">
      <h1>在线工具集</h1>
      <p>纯浏览器本地运行，不上传文件，安全快捷。</p>
    </section>
    <div class="grid">
      ${TOOLS.map(t => `
        <a class="card" href="#/${t.id}">
          <div class="ico">${t.icon}</div>
          <h3>${t.name}</h3>
          <p>${t.desc}</p>
        </a>`).join('')}
    </div>`;
}

/* ---------- 路由 ---------- */
async function route(){
  // 卸载上一个工具
  if (cleanup){ try{ cleanup(); }catch(e){} cleanup = null; }

  const id   = location.hash.replace(/^#\/?/, '').split('/')[0];
  const tool = getTool(id);

  if (!tool){
    document.title = '在线工具集';
    renderHome();
  }else{
    document.title = tool.name + ' - 在线工具集';
    // 按需加载该工具自己的样式
    if (tool.styles) await Promise.all(tool.styles.map(loadStyle));
    app.innerHTML = '';
    cleanup = tool.mount(app) || null;
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();