import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

const base = process.env.URL || "http://127.0.0.1:3100";
const output = resolve(process.env.EVIDENCE_DIR || "preview/video-recovery");
mkdirSync(output, { recursive: true });
const profile = join(output, `profile-${Date.now()}`);
mkdirSync(profile);
const edge = spawn(process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ["--headless=new", "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required",
   "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore", windowsHide: true });
let socket;
const results = [];
const pause = ms => new Promise(r => setTimeout(r, ms));
async function until(operation, message) {
  for (let i = 0; i < 120; i++) {
    try { const value = await operation(); if (value) return value; } catch {}
    await pause(250);
  }
  throw new Error(message);
}
try {
  const port = await until(() => Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]), "Edge did not start");
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    message.error ? waiter.reject(new Error(message.error.message)) : waiter.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const value = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.text);
    return value.result.value;
  };
  const check = (name, condition) => {
    results.push({ name, passed: !!condition });
    assert.ok(condition, name); console.log(`PASS ${results.length}: ${name}`);
  };
  await send("Page.enable");
  await send("Page.bringToFront");
  await send("Page.navigate", { url: base });
  await until(() => evaluate(`!!document.querySelector('.portfolio-grid button')`), "Gallery did not render");
  await until(() => evaluate(`{if(!document.querySelector('dialog[open]')) document.querySelector('button[aria-label^="播放作品"]').click(); !!document.querySelector('dialog[open] video');}`), "Player did not open");
  await until(() => evaluate(`document.querySelector('dialog video').readyState >= 2`), "Fixture video did not load");
  await evaluate(`document.querySelector('dialog video').pause()`);
  await evaluate(`document.querySelector('dialog video').dispatchEvent(new Event('waiting'))`);
  await until(() => evaluate(`document.querySelector('[data-video-surface] [role=status]')?.textContent.includes('加载中')`), "Loading status missing");
  check("Buffering exposes visible status", await evaluate(`!!document.querySelector('[data-video-surface] [role=status]')`));
  await evaluate(`document.querySelector('dialog video').dispatchEvent(new Event('canplay'))`);
  await until(() => evaluate(`!document.querySelector('[data-video-surface] [role=status]')`), "Loading status did not clear");
  check("Ready event clears loading status", true);
  await evaluate(`{const v=document.querySelector('dialog video');v.src='/__w1_missing_video__.mp4';v.load();}`);
  await until(() => evaluate(`document.querySelector('dialog [role=alert]')?.textContent.includes('失败')`), "404 did not expose an alert");
  check("Actual missing media exposes alert and no loading status", await evaluate(`!!document.querySelector('dialog [role=alert]') && !document.querySelector('[data-video-surface] [role=status]')`));
  check("Failed media disables seeking and playback", await evaluate(`document.querySelector('dialog input[type=range]').disabled && [...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()==='播放').disabled`));
  await evaluate(`{window.__retryClicks=0;const b=Array.from(document.querySelectorAll('dialog button')).find(b=>b.textContent==='重试播放');b.addEventListener('click',()=>window.__retryClicks++);b.focus();}`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r", unmodifiedText: "\r", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await pause(500);
  check("Native keyboard Enter activates retry", await evaluate(`window.__retryClicks === 1`));
  await until(() => evaluate(`!document.querySelector('dialog [role=alert]')`), "Retry did not clear failure");
  const focused = await evaluate(`({tag:document.activeElement.tagName,player:document.activeElement.matches('[data-video-player]')})`);
  writeFileSync(join(output, "retry-focus.json"), JSON.stringify(focused));
  check("Keyboard retry restores focus to the player", focused.player);
  await until(() => evaluate(`document.querySelector('dialog video').readyState>=2 && !document.querySelector('[data-video-surface] [role=status]')`), "Retry did not load media");
  check("Retry restores media, seeking and no alert", await evaluate(`!document.querySelector('dialog input[type=range]').disabled && !document.querySelector('dialog [role=alert]')`));
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await until(() => evaluate(`!document.querySelector('dialog[open]')`), "Escape did not dismiss player");
  check("Escape still closes the dialog", true);

  const key = async (name, code, virtual, text) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: virtual,
      ...(text ? { text, unmodifiedText: text } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: virtual });
  };
  await evaluate(`Array.from(document.querySelectorAll('.gallery-toolbar button')).find(b=>b.textContent.trim()==='练习').focus()`);
  await key("Enter", "Enter", 13, "\r");
  await until(() => evaluate(`document.querySelector('.gallery-toolbar button[aria-pressed=true]')?.textContent.trim()==='练习'`), "Category did not switch");
  check("Category status follows actual card count", await evaluate(`document.querySelector('.gallery-toolbar [role=status]').textContent.includes('练习：'+document.querySelectorAll('.portfolio-grid button').length+' 个作品。')`));
  check("Category switch keeps keyboard focus", await evaluate(`document.activeElement.matches('.gallery-toolbar button[aria-pressed=true]')`));
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await until(() => evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`), "Reduced motion did not apply");
  check("Narrow viewport and reduced motion apply", await evaluate(`innerWidth===390 && matchMedia('(prefers-reduced-motion: reduce)').matches`));
  await until(() => evaluate(`getComputedStyle(document.querySelector('.portfolio-grid button').parentElement).opacity==='1'`), "Reduced card not visible");
  check("Reduced-motion entry is visible", true);
  await evaluate(`document.querySelector('.portfolio-grid button').focus()`);
  await key("Enter", "Enter", 13, "\r");
  await until(() => evaluate(`!!document.querySelector('dialog[open] video')`), "Keyboard open failed");
  check("Reduced motion disables dialog animation", await evaluate(`getComputedStyle(document.querySelector('dialog .lightbox-content')).animationName==='none'`));
  check("Keyboard opening focuses close", await evaluate(`document.activeElement.getAttribute('aria-label')==='关闭'`));
  await until(() => evaluate(`document.querySelector('dialog video').readyState>=2`), "Regression media did not load");
  await evaluate(`document.querySelector('dialog video').pause();document.querySelector('[data-video-player]').focus()`);
  await key(" ", "Space", 32, " ");
  await until(() => evaluate(`!document.querySelector('dialog video').paused`), "Space did not play");
  check("Scoped space plays", true);
  await key(" ", "Space", 32, " ");
  check("Scoped space pauses", await evaluate(`document.querySelector('dialog video').paused`));
  await evaluate(`document.querySelector('dialog video').currentTime=0`);
  await key("ArrowRight", "ArrowRight", 39);
  check("Scoped arrow seeks without switching work", await evaluate(`{const v=document.querySelector('dialog video');Math.abs(v.currentTime-Math.min(5,v.duration))<0.2;}`));
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Runtime.evaluate", { expression: `Array.from(document.querySelectorAll('[data-video-player] button')).find(b=>b.textContent.trim()==='全屏').click()`, userGesture: true });
  await until(() => evaluate(`document.fullscreenElement?.matches('[data-video-player]')`), "Native fullscreen failed");
  check("Native fullscreen contains the complete player", true);
  check("Fullscreen playback controls remain visible", await evaluate(`document.querySelector('dialog input[type=range]').getBoundingClientRect().width>0 && [...document.querySelectorAll('dialog button')].some(b=>b.textContent.trim()==='退出全屏')`));
  await evaluate(`Array.from(document.querySelectorAll('[data-video-player] button')).find(b=>b.textContent.trim()==='退出全屏').focus()`);
  await key("Tab", "Tab", 9);
  check("Fullscreen Tab wraps to player", await evaluate(`document.activeElement.matches('[data-video-player]')`));
  await evaluate(`document.exitFullscreen()`);
  await until(() => evaluate(`document.fullscreenElement===null`), "Fullscreen exit failed");
  await until(() => evaluate(`document.activeElement.textContent.trim()==='全屏'`), "Fullscreen change did not restore focus");
  check("Browser fullscreen exit restores fullscreen-button focus", await evaluate(`document.activeElement.textContent.trim()==='全屏'`));
  await key("Escape", "Escape", 27);
  await until(() => evaluate(`!document.querySelector('dialog[open]')`), "Regression dialog did not close");
  check("Final close restores gallery entry focus", await evaluate(`document.activeElement.matches('button[aria-label^="播放作品"]')`));

} finally {
  writeFileSync(join(output, "result.json"), JSON.stringify(results, null, 2));
  socket?.close(); edge.kill();
}
