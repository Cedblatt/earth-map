import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {sandboxHistoryDocument} from '../server/original-model.mjs';
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=sandboxHistoryDocument('<html><head></head><body><script>history.pushState({test:1}, "", "https://adl.place/shanes-fe-model&state=test");history.replaceState({test:2}, "", "https://adl.place/shanes-fe-model&state=next");parent.postMessage({ok:history.state.test===2},"*");</script></body></html>');
 assert.equal(sandboxHistoryDocument(html),html);
 await page.setContent('<script>window.result=null;addEventListener("message",e=>window.result=e.data)</script><iframe sandbox="allow-scripts"></iframe>');
 await page.locator('iframe').evaluate((frame,document)=>frame.srcdoc=document,html);
 await page.waitForFunction(()=>window.result?.ok===true);
 assert.deepEqual(errors,[]);console.log('OK pushState/replaceState in opaque sandbox; state preserved, no SecurityError');
}finally{await browser.close();}
