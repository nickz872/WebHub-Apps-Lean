// =====================================================================
// REACT LAB: turns pasted React code into a live screen.
// The code runs inside a sandboxed frame, so it can't touch the app,
// the sign-in or anything saved in this browser.
// =====================================================================
const ReactLab = (function () {
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
  let compiler = null;   // loads once, the first time React runs
  let waiting = null;    // compiled code, sent when the frame is ready
  let turn = 0;          // goes up on every run, so an old run can't show late
  let slow = 0;
  let current = null;    // { frame, say }

  // Reports errors from the live screen back to this page.
  const WATCH = '<script>addEventListener("error",e=>{if(e.message)parent.postMessage({lab:"error",text:e.message},"*")});' +
    'addEventListener("unhandledrejection",e=>parent.postMessage({lab:"error",text:String(e.reason&&e.reason.message||e.reason)},"*"))<\/script>';

  function getCompiler() {
    if (!compiler) compiler = new Promise(function (ok, no) {
      const tag = document.createElement('script');
      tag.src = CDN + 'typescript/5.6.3/typescript.min.js';
      tag.onload = function () { ok(window.ts); };
      tag.onerror = function () { compiler = null; no(Error('The compiler did not load. Check your connection and tap Run again.')); };
      document.head.append(tag);
    });
    return compiler;
  }

  // Removes the three-backtick lines that chat apps put around code.
  function clean(code) { return code.trim().replace(/^`{3}\w*\n/, '').replace(/\n`{3}$/, ''); }

  function start(frame, say) { turn++; waiting = null; clearTimeout(slow); current = { frame: frame, say: say }; return turn; }

  // HTML, CSS and JS need no compiler.
  function runHtml(code, frame, say) {
    start(frame, say);
    frame.srcdoc = WATCH + clean(code);
    say('Running.');
  }

  // say(text, isError) shows a message under the buttons.
  async function runReact(code, frame, say) {
    const mine = start(frame, say);
    code = clean(code);
    say('Getting React ready. The first time takes a few seconds.');
    try {
      const ts = await getCompiler();
      if (mine !== turn) return;
      const out = ts.transpileModule(code, {
        fileName: 'App.tsx', reportDiagnostics: true,
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true }
      });
      const bad = (out.diagnostics || []).find(function (d) { return d.category === ts.DiagnosticCategory.Error; });
      if (bad) {
        const line = bad.file && bad.start !== undefined ? bad.file.getLineAndCharacterOfPosition(bad.start).line + 1 : 0;
        frame.srcdoc = '';
        say((line ? 'Line ' + line + ': ' : '') + ts.flattenDiagnosticMessageText(bad.messageText, '\n'), true);
        return;
      }
      const libs = [CDN + 'react/18.3.1/umd/react.production.min.js', CDN + 'react-dom/18.3.1/umd/react-dom.production.min.js'];
      if (/['"]lucide-react['"]/.test(code)) libs.push('https://cdn.jsdelivr.net/npm/lucide-react@0.460.0/dist/umd/lucide-react.min.js');
      if (/['"]recharts['"]/.test(code)) libs.push(CDN + 'prop-types/15.8.1/prop-types.min.js', CDN + 'recharts/2.12.7/Recharts.min.js');
      libs.push('https://cdn.tailwindcss.com/3.4.16');
      waiting = out.outputText;
      frame.srcdoc = '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<style>body{margin:0;font-family:system-ui,sans-serif}</style><div id="root"></div>' + WATCH +
        libs.map(function (u) { return '<script src="' + u + '"><\/script>'; }).join('') + '<script>(' + boot + ')()<\/script>';
      slow = setTimeout(function () { say('Still loading. If nothing appears, check your connection and tap Run again.', true); }, 15000);
    } catch (e) { if (mine === turn) say(e.message, true); }
  }

  // Messages from the live screen. Only the current frame is listened to.
  let failed = false;
  addEventListener('message', function (e) {
    if (!current || e.source !== current.frame.contentWindow || !e.data) return;
    const m = e.data.lab;
    if (m === 'ready' && waiting !== null) { failed = false; current.frame.contentWindow.postMessage({ js: waiting }, '*'); waiting = null; }
    if (m === 'error') { failed = true; clearTimeout(slow); current.say('Error: ' + String(e.data.text).replace(/^Uncaught (Error: )?/, '').slice(0, 500), true); }
    if (m === 'ok') { clearTimeout(slow); if (!failed) current.say('Running.'); }
  });

  // ---- Everything below runs INSIDE the live screen ----
  function boot(){
    const say=(lab,text)=>parent.postMessage({lab,text},'*'),R=window.React,D=window.ReactDOM;
    if(!R||!D)return say('error','React did not load. Check your connection and tap Run again.');
    const plain=tag=>R.forwardRef(({asChild,variant,size,onValueChange,onCheckedChange,onOpenChange,...p},ref)=>R.createElement(tag,{...p,ref}));
    const made={},tags={Button:'button',Input:'input',Textarea:'textarea',Label:'label'};
    const ui=new Proxy({},{get:(_,n)=>n==='__esModule'?true:typeof n!=='string'?undefined:made[n]=made[n]||plain(tags[n]||'div')});
    const mods={react:R,'react-dom':D,'react-dom/client':D,'lucide-react':window.LucideReact,recharts:window.Recharts,
      '@/lib/utils':{cn:(...a)=>a.flat().filter(x=>typeof x==='string').join(' ')}};
    const load=n=>{
      if(mods[n])return mods[n];
      if(n.startsWith('@/components/ui/'))return ui;
      if(n.endsWith('.css'))return {};
      throw Error('This lab can’t load "'+n+'" yet. Remove that import and try again.');
    };
    class Guard extends R.Component{
      constructor(p){super(p);this.state={bad:false}}
      static getDerivedStateFromError(){return {bad:true}}
      componentDidCatch(e){say('error',e.message)}
      render(){return this.state.bad?null:this.props.children}
    }
    addEventListener('message',e=>{
      if(e.source!==parent||typeof e.data.js!=='string')return;
      window.__load=load;window.__mod={exports:{}};
      const t=document.createElement('script');
      t.textContent='(function(require,module,exports){'+e.data.js+'\n;window.__app=module.exports.default||(typeof App!=="undefined"?App:null);window.__done=true})(window.__load,window.__mod,window.__mod.exports)';
      document.body.append(t);
      if(!window.__done)return; // the error was already reported
      const root=document.getElementById('root'),A=window.__app;
      if(A)D.createRoot(root).render(R.createElement(Guard,null,R.isValidElement(A)?A:R.createElement(A)));
      else if(!root.childNodes.length)setTimeout(()=>{if(!root.childNodes.length)say('error','Add "export default" before your main component so the lab knows what to show.')},300);
      setTimeout(()=>say('ok'),60);
    });
    say('ready');
  }

  return { runHtml: runHtml, runReact: runReact };
})();
