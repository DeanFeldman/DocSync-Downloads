import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {renderHeatmap} from '../docs/admin/heatmap-view.js';
const html=await readFile('docs/admin/index.html','utf8');
test('synthetic references show correct cells, observed counts and keyboard clicks for both layouts',()=>{
 for(const [layout,size]of [['wide-v1','wide'],['compact-v1','compact']]){
  const dom=new JSDOM(html),d=dom.window.document;
  renderHeatmap(d,{screen:'home',layout,size,cells:[{control:'appearance',cell:'4',clicks:12,session_contributions:6},{control:'appearance',cell:'key',clicks:5,session_contributions:5}],has_suppressed_groups:true});
  assert.equal(d.querySelector('[data-control="appearance"] [data-cell="4"]').textContent,'12');
  assert.match(d.getElementById('heatmap-counts').textContent,/17/);assert.match(d.querySelector('[data-control="appearance"]').textContent,/Keyboard: 5/);
  assert.equal(d.getElementById('heatmap-reference').dataset.layout,layout);assert.match(d.getElementById('heatmap-note').textContent,/suppressed/i);
  assert.equal(d.querySelector('[data-control="appearance"] [data-cell="0"]').textContent,'—');dom.window.close();
 }
});
test('unknown/private fields and sub-threshold cells never become labels, HTML or heatmap values',()=>{
 const dom=new JSDOM(html),d=dom.window.document;
 renderHeatmap(d,{screen:'home',layout:'wide-v1',size:'wide',cells:[{control:'<img src=x onerror=alert(1)>',cell:'4',clicks:100,session_contributions:9},{control:'appearance',cell:'4',clicks:99,session_contributions:3}]});
 assert.equal(d.getElementById('heatmap-reference').querySelector('img'),null);assert.doesNotMatch(d.getElementById('heatmap-counts').textContent,/99|100/);assert.match(d.getElementById('heatmap-note').textContent,/five|5/);dom.window.close();
});
