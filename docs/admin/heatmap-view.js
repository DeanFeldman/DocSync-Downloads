import {heatmapScreens,heatmapCells,heatmapLayouts,heatmapSizes} from './heatmap-layouts.js';
const finite=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export function renderHeatmap(document,data){
 const $=id=>document.getElementById(id),el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const reference=$('heatmap-reference'),table=$('heatmap-cells');reference.replaceChildren();table.replaceChildren();
 if(!Object.hasOwn(heatmapScreens,data.screen)||!heatmapLayouts.includes(data.layout)||!heatmapSizes.includes(data.size)||data.layout!==(data.size==='compact'?'compact-v1':'wide-v1'))throw Error('Unknown reference layout');
 const controls=heatmapScreens[data.screen],cells=(data.cells||[]).filter(c=>Object.hasOwn(controls,c.control)&&heatmapCells.includes(c.cell)&&finite(c.clicks)&&finite(c.session_contributions)&&c.session_contributions>=5);
 const lookup=new Map(cells.map(c=>[c.control+':'+c.cell,c])),max=Math.max(1,...cells.filter(c=>c.cell!=='key').map(c=>c.clicks));
 reference.dataset.layout=data.layout;
 const titles={home:'Home',workspace:'Workspace toolbar',tasks:'Tasks dialog',history:'Version history dialog'};
 reference.append(el('h3',titles[data.screen]+' · synthetic reference'));
 const ribbon=el('div','');ribbon.className='heatmap-control-grid';
 for(const [id,label]of Object.entries(controls)){
  const card=el('article','');card.className='heatmap-control';card.dataset.control=id;card.append(el('h4',label));
  const grid=el('div','');grid.className='heatmap-cell-grid';grid.setAttribute('aria-label',label+' control-relative click locations');
  for(let i=0;i<9;i++){
   const item=lookup.get(id+':'+i),cell=el('span',item?item.clicks.toLocaleString():'—');cell.dataset.cell=String(i);
   cell.className='heatmap-cell heat-'+(item?Math.max(1,Math.ceil(item.clicks/max*5)):0);
   cell.title=item?`${label}, row ${Math.floor(i/3)+1}, column ${i%3+1}: ${item.clicks} observed clicks; ${item.session_contributions} daily session contributions`:'No reportable data: no events or a sample below five contributing sessions.';
   grid.append(cell);
  }
  card.append(grid);const key=lookup.get(id+':key');if(key)card.append(el('p','Keyboard: '+key.clicks.toLocaleString()+' clicks · '+key.session_contributions.toLocaleString()+' daily session contributions'));
  ribbon.append(card);
 }
 reference.append(ribbon);const excluded=el('div','Document content, names, fields and editor activity are not collected.');excluded.className='heatmap-excluded';reference.append(excluded);
 $('heatmap-counts').textContent=cells.reduce((sum,c)=>sum+c.clicks,0).toLocaleString()+' observed clicks across visible cells. Counts are a capped opt-in sample, not total activity or user intent.';
 $('heatmap-note').textContent=!cells.length?'No reportable cells in this selection. Each daily cell needs at least five contributing sessions.':data.has_suppressed_groups?'Small groups in this date/version range were suppressed. Missing cells can mean no events or too few sessions; they are not shown as zero.':'Each visible daily cell has at least five contributing sessions. Missing cells are not shown as zero.';
 for(const c of cells){const tr=el('tr','');for(const value of [controls[c.control],c.cell==='key'?'Keyboard':`Row ${Math.floor(Number(c.cell)/3)+1}, column ${Number(c.cell)%3+1}`,c.clicks.toLocaleString(),c.session_contributions.toLocaleString()])tr.append(el('td',value));table.append(tr);}
 if(!cells.length){const tr=el('tr',''),td=el('td','No reportable click cells.');td.colSpan=4;tr.append(td);table.append(tr);}
}
