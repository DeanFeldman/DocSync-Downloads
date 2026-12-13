// Static synthetic references only. Never add document, file or user-supplied labels.
export const heatmapScreens={
 home:{appearance:'Appearance',local_data:'Local data',privacy:'Privacy',updates:'Updates',choose_documents:'Select Word documents',create_set:'Create workspace'},
 workspace:{delete_set:'Delete set',tasks:'Tasks',appearance:'Appearance',local_data:'Local data',privacy:'Privacy',updates:'Updates',home:'Home',files:'Files',add_documents:'Add documents'},
 tasks:{close:'Close',add:'Add task',save:'Save task',cancel:'Cancel'},
 history:{close:'Close',download:'Download version',restore:'Restore version'},
};
export const heatmapLayouts=['wide-v1','compact-v1'];
export const heatmapSizes=['wide','regular','compact'];
export const heatmapCells=['0','1','2','3','4','5','6','7','8','key'];
export const heatmapControlIds=[...new Set(Object.values(heatmapScreens).flatMap(Object.keys))];
export function validHeatmap(p){return !!p&&Object.hasOwn(heatmapScreens,p.screen)&&Object.hasOwn(heatmapScreens[p.screen],p.control)
 &&heatmapCells.includes(p.cell)&&heatmapSizes.includes(p.size)&&p.layout===(p.size==='compact'?'compact-v1':'wide-v1');}
