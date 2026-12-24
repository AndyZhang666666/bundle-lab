import {strict as assert} from 'node:assert';
import fs from 'node:fs/promises';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const site=process.env.TEST_URL||'http://127.0.0.1:3000/bundle-lab/';
const evidence=process.env.EVIDENCE_DIR||'output/flagship';
const browser=await chromium.launch({channel:'chrome',headless:true});
const key='bundle-lab:scenario:v2';
const scenario=site+'simulate/?v=1&sample=cola-rice&adoption=0.25&discount=0.12';
await fs.mkdir(evidence,{recursive:true});

async function check(width){
 const page=await browser.newPage({viewport:{width,height:width<500?844:900},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',acceptDownloads:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(6500);
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 const label=name=>page.getByLabel(name,{exact:true});
 const note=page.locator('.strategy-decision textarea');
 const adoption=label('中档采纳率数值'),discount=label('套餐折扣率数值');
 const builtIn=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const ready=()=>page.waitForFunction(()=>!document.querySelector('.strategy-save button')?.disabled);
 const shot=async(selector,key)=>{
   const target=page.locator(selector).first();
   await target.evaluate(e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-64));
   await page.screenshot({path:evidence+'/'+key+'-'+width+'.jpg',quality:90});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 };
 const saveDownload=async(name)=>{
   const [d]=await Promise.all([page.waitForEvent('download'),click(name)]);
   const file=evidence+'/'+width+'-'+d.suggestedFilename();
   await d.saveAs(file);
   return fs.readFile(file,'utf8');
 };
 try{
   await page.goto(scenario,{timeout:35000,waitUntil:'domcontentloaded'});await ready();
   assert.equal(await builtIn(),null);
   assert.equal(await adoption.inputValue(),'25');
   assert.match(await page.locator('.margin-total').innerText(),/0\.44/);
   await page.locator('.receipt-stress button').click();
   assert.equal(await page.locator('[data-after-cent]').textContent(),'−¥0.56');
   assert.equal(await builtIn(),null);
   await shot('.trial-receipt','trial');
   await page.locator('.receipt-counterfactual summary').click();
   const gap=page.locator('.counterfactual-body strong');
   assert.match(await gap.innerText(),/−15/);
   await click('20 人');assert.equal(await gap.innerText(),'0 个百分点');
   await click('8 人');assert.match(await gap.innerText(),/\+15/);
   assert.equal(await builtIn(),null);
   assert.match(await page.locator('.margin-total').innerText(),/0\.44/);
   await shot('.receipt-counterfactual','compare-example');
   await page.locator('.receipt-counterfactual summary').click();
   await page.locator('#receipt-adoption').fill('12');assert.equal(await adoption.inputValue(),'12');
   await page.locator('#receipt-adoption').fill('');assert.equal(await page.locator('.margin-total').count(),0);
   await page.locator('#receipt-adoption').fill('25');assert.equal(await adoption.inputValue(),'25');
   await adoption.fill('18');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.adoption.neutral===.18,key);
   await page.reload({timeout:35000});await ready();
   assert.equal(await adoption.inputValue(),'18');
   assert.match(await page.locator('.existing-receipt').innerText(),/18%/);
   await shot('.receipt-routes','draft');
   page.once('dialog',d=>d.dismiss());await page.locator('.transfer-receipt').click();
   assert.equal((await builtIn()).adoption.neutral,.18);
   page.once('dialog',d=>d.accept());await page.locator('.transfer-receipt').click();
   assert.equal(await adoption.inputValue(),'25');
   await page.getByRole('radio',{name:'我的算例'}).check();
   await label('商品 1 名称').fill('三明治');await label('商品 2 名称').fill('美式');
   await adoption.fill('31.8');await shot('.economic-boundaries','threshold');
   assert.match(await page.locator('.break-even-meter').innerText(),/31\.9%/);
   assert.match(await page.locator('.break-even-meter').innerText(),/不足 0\.1/);
   assert.match(await page.locator('.margin-total').innerText(),/-0\.04/);
   await adoption.fill('31.9');assert.doesNotMatch(await page.locator('.margin-total').innerText(),/-0/);
   await adoption.fill('25');
   for (const value of ['6','12']){await discount.fill(value);await click('保留当前方案');}
   assert.match(await page.locator('.strategy-net').innerText(),/52\.80/);
   assert.match(await page.locator('.strategy-net').innerText(),/14\.40/);
   await click('选择这份方案');await note.fill('A 有盈余');await click('确认选择理由');
   await click('选择这份方案');assert.equal(await note.inputValue(),'');
   await page.reload({timeout:35000});await ready();assert.equal(await note.inputValue(),'');
   assert.doesNotMatch(await saveDownload('下载比较 Markdown'),/A 有盈余/);
   const report=JSON.parse(await saveDownload('导出比较 JSON'));
   assert.equal(report.reasonStatus,'missing');assert.equal(report.reason,'');
   await note.fill('B 待核对');await click('选择这份方案');assert.equal(await note.inputValue(),'A 有盈余');
   await click('选择这份方案');assert.equal(await note.inputValue(),'B 待核对');
   await click('确认选择理由');await shot('.strategy-decision','decision');
   await page.locator('.plan-editor>summary').click();await page.locator('.plan-editor>.text-action').click();
   for (const field of ['基线期间','分流与对照方式','观察时长'])await label(field).fill('仅测试，不是真实观察');
   await click('冻结当前输入与计划');
   await page.locator('.observation-editor>summary').click();
   for(const [i,t] of ['试验组','对照组'].entries()){
     for(const [field,value] of Object.entries({'覆盖人数':100,'原本未买齐人数':80,'补齐人数':i?32:20,'原本已买齐且领折扣人数':i?0:20}))await label(t+field).fill(String(value));
   }
   await click('追加保存这次观察');
   assert.match(await page.locator('.contrast-readout').innerText(),/−15 个百分点/);
   await shot('.contrast-readout','contrast');
   assert.match(await saveDownload('下载计划与观察'),/−15 个百分点/);
   assert.equal(JSON.parse(await saveDownload('导出计划JSON')).observations[0].contrast.state,'lower');
   assert.deepEqual(errors,[]);
   console.log(width,'PASS: fresh handoff, denied/accepted replacement, cent check, threshold, decision persistence and exports, group contrast');
 }catch(err){
    await page.screenshot({path:evidence+'/failure-'+width+'.jpg'}).catch(()=>{});
    console.error(width,errors,err);throw err;
 }finally{await page.close()}
}
try{for(const w of (process.env.REVIEW_WIDTHS||'390,1440').split(','))await check(Number(w))}
finally{await browser.close()}
