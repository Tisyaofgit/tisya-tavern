export const SETTINGS_GROUP=Object.freeze({
'user-identity':'identity','role-library':'world','group-library':'world','drawer:WI-SP-button':'world','tisya-archive-atlas':'world','notes':'world','settings-tab:tables':'world','settings-tab:world':'world',
'settings-app':'play','settings-tab:mode':'play','continue-settings':'play','input-tools':'play',
'display-settings':'reading','drawer:backgrounds-button':'reading','emotion-atlas':'reading','pet-toggle':'reading','motion-toggle':'reading','fullscreen':'reading',
'preset-update':'model','drawer:ai-config-button':'model','drawer:sys-settings-button':'model','settings-tab:api':'model','drawer:advanced-formatting-button':'model',
'complete-inspection':'data','selection-diagnostic':'data','display-cache':'data','settings-tab:data':'data','context-overview':'data','font-retry':'data',
'drawer:extensions-settings-button':'native','drawer:user-settings-button':'native','disable':'native'});
// One canonical destination per item. Presentation never writes story settings.
export const SETTINGS_DESTINATIONS=Object.freeze([
 ['new-world','从点子开世界','不需要角色卡，创建独立世界与人物表单','assistant','sparkles'],
 ['assistant','缇斯亚助手','设计人物、世界与基点，提炼档案、调整配置','assistant','sparkles'],
 ['user-identity','用户身份','原点档案、角色和会话绑定','library','user'],
 ['role-library','角色卡','资料、会话与导入导出','library','user'],
 ['preset-update','更新 Tisya 预设','重新写入内置提示词并核对当前载入','model','refresh'],
 ['drawer:ai-config-button','预设','生成参数与预设管理','library','sliders'],
 ['drawer:WI-SP-button','世界书','条目、角色绑定与批量操作','library','book'],
 ['object-types','对象类型与能力','定义类型和继承关系，给同一对象分配多种能力','world','book'],
 ['record-macros','宏与叙事模板','引用表单字段、设置发送内容、执行宏指令','world','book'],
 ['archive-shelf','存档库','跨故事查找人物、表单与历史，带走人物档案','world','book'],
 ['tisya-archive-atlas','世界图鉴','人物、地点、物品与绑定影像','world','book'],
 ['group-library','群聊','成员、规则与会话管理','library','group'],
 ['settings-app','游玩偏好','节奏、篇幅，以及由你决定的选择','play','sliders'],
 ['display-settings','阅读外观','字体、正文与各区块的显示','play','book'],
 ['drawer:sys-settings-button','连接与模型','选择当前使用的连接和模型','play','link'],
 ['notes','故事记录','手记与已经发生的事','play','book'],
 ['display-cache','显示与加载','首批消息数量、清理显示缓存','play','refresh'],
 ['input-tools','快捷操作','让输入、消息和长按更顺手','play','tools'],
 ['drawer:backgrounds-button','聊天背景','更换背景与适配方式','comfort','image'],
 ['emotion-atlas','表情图鉴','看看小缇的表情','comfort','book'],
 ['pet-toggle','桌宠','显示或隐藏陪伴','comfort','user'],
 ['motion-toggle','动态效果','深水、微泡与眨眼','comfort','sparkles'],
 ['fullscreen','沉浸全屏','专心留在故事里','comfort','fullscreen'],
 ['continue-settings','继续方式','继续时是否附加一条用户消息','comfort','continue'],
 ['settings-tab:mode','叙事编排','授权细项、心声与工作流','tisya','sliders'],
 ['settings-tab:world','世界与文风','主控、关注对象与世界规则','tisya','book'],
 ['settings-tab:api','任务连接分配','为不同任务选择 API 与预设引用','tisya','link'],
 ['drawer:advanced-formatting-button','输出格式','上下文与指令模板、停止字符串','advanced','tools'],
 ['settings-tab:data','上下文与备份','资料范围、导入与导出配置','tisya','book'],
 ['complete-inspection','完整检查','显示、数据与运行时状态；复制或导出脱敏报告','tisya','search'],
 ['selection-diagnostic','会话进入诊断','查看当前进入阶段与只读诊断','tisya','search'],
 ['context-overview','请求检查','查看实际装配的上下文','tisya','search'],
 ['settings-tab:tables','世界维护','表单、创世、补录与时间线','tisya','sliders'],
 ['drawer:extensions-settings-button','扩展与自动化','原生扩展、Agent 与工具','advanced','tools'],
 ['drawer:user-settings-button','酒馆与系统','语言、原生设置与数据整理','advanced','settings'],
 ['font-retry','字体状态与重试','检查阅读字体的加载状态','advanced','refresh'],
 ['disable','返回原生界面','保留数据，关闭缇斯亚界面','advanced','left'],
].map(([action,label,description,group,icon])=>Object.freeze({action,label,description,group:SETTINGS_GROUP[action]??group,icon})));
export const KNOWN_DRAWERS=Object.freeze(['ai-config-button','sys-settings-button','advanced-formatting-button','WI-SP-button','persona-management-button','rightNavHolder','extensions-settings-button','user-settings-button','backgrounds-button']);
export function settingsDestinations({fullscreen=false,fullscreenLabel='沉浸全屏',pet=true,motion=true,extra=[]}={}){
 const rows=SETTINGS_DESTINATIONS.filter(r=>r.action!=='fullscreen'||fullscreen).map(r=>({...r,label:r.action==='pet-toggle'?(pet?'隐藏桌宠':'显示桌宠'):r.action==='motion-toggle'?(motion?'暂停动态效果':'开启动态效果'):r.action==='fullscreen'?fullscreenLabel:r.label}));
 const seen=new Set(rows.map(r=>r.action));for(const item of extra){if(KNOWN_DRAWERS.includes(item.key))continue;const action='drawer:'+item.key;if(seen.has(action))continue;seen.add(action);rows.push({action,label:item.label,description:'已安装扩展提供的设置',group:'native',icon:'tools'});}
 return rows;
}
export function filterSettingsDestinations(rows,query){const words=String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);return rows.filter(r=>words.every(w=>(r.label+' '+r.description+' '+r.action).toLocaleLowerCase().includes(w)));}
