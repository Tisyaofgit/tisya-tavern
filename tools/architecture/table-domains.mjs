// Fixed identifiers outside extendMatrixCatalog. The files below own the
// declarations or write plans. Presence in this list never grants access.
export const onDemand=[
 {source:'engine/record-formats.mjs',domain:'档案简表模板',tables:['X_RECORD_FORMATS']},
 {source:'engine/record-macros.mjs',domain:'故事宏与叙事模板',tables:['X_RECORD_ROUTES']},
 {source:'engine/object-registry.mjs',domain:'对象类型与能力',tables:['X_OBJECT_ROLES']},
 {source:'engine/event-pools.mjs',domain:'动作判定与清单池',tables:['X_EVENT_POOL_LIBRARIES','X_EVENT_POOL_PENDING','X_EVENT_POOL_USAGE']},
 {source:'engine/worldline-config.mjs',domain:'世界线与角色配置',tables:['T_PREF_WORLDLINE']},
 {source:'engine/workshop-store.mjs',domain:'世界工坊',tables:['T_PREF_WORLD_WORKSHOP']},
 {source:'engine/synthesis-profiles.mjs',domain:'资源库声画绑定',tables:['T_PREF_MEDIA_SYNTHESIS']},
 {source:'engine/heart-store.mjs',domain:'状态栏通用与本世界方案',tables:['X_JOURNEY_HEART_DEFAULTS','X_JOURNEY_HEART_SHEETS']},
 {source:'engine/journey-mail-store.mjs',domain:'旅途信箱设置、信件回执与已寄书信',tables:['X_JOURNEY_MAIL_PREFERENCES','X_JOURNEY_MAIL_RECEIPTS','X_JOURNEY_MAIL_SENT']},
 {source:'engine/journey-mail-reviewed.mjs',domain:'审核后的投递回执',tables:['X_JOURNEY_MAIL_DELIVERIES']},
 {source:'engine/forum-interactions.mjs',domain:'论坛互动',tables:['X_FORUM_INTERACTIONS']},
 {source:'engine/phone-workspace.mjs',domain:'手机本地内容',tables:['X_PHONE_DESK']},
 {source:'engine/phone-directory.mjs',domain:'手机人物联络档案',tables:['X_PHONE_DIRECTORY']},
 // The codec derives these two stable path names. The source-level literal
 // names live in the program-only boundary, not a second phone schema.
 {source:'engine/phone-database.mjs',declaredIn:'engine/prompt-boundary.mjs',domain:'手机失败来源与草稿',tables:['X_PHONE_REJECTEDSOURCES','X_PHONE_DRAFTS']}
];

// Entry points for maintenance, not additional runtime routing or grants.
// Use installed sheet names. The three runtime-only atlas tables and the
// phone namespace do not have sheet names. Proposals have a distinct owner.
export const domains={
 '偏好与演出':['按适用范围选取偏好，用户默认与当前故事分别核对。','preference-editor','global-preferences'],
 '世界与规则':['历法定义与时钟所在位置分开。推进时间走时间线。','world-clock','world-timeline'],
 '类型与物品':['模板与持有实例分开。配方、单位和鉴定后投影沿原关系解析。','world-framework','object-archive'],
 '地点与交通':['地点、单向通行和行程分别归档。','world-atlas-data','world-timeline'],
 '组织与制度':['组织、成员任期和声望阶梯分开。','world-atlas-data','object-archive'],
 '生产与设施':['设施模板与升级明细分开，引用材料不转移材料所有权。','world-atlas-data','object-archive'],
 '人物原点':['人物原档是名称和外观的来源，实体与图鉴按原引用投影。','object-archive','character-identity'],
 '人物细节':['习惯、成长和心性按人物关联，秘密另受主体知情约束。','form-semantics','character-knowledge'],
 '创世与跨世界':['基点与本世界映射分开，写卡台定稿后按选定档案提交。','genesis-forms','worldline-matrix'],
 '场景与环境':['当前场景、在场对象与环境读数分开，周期推进另记执行位置。','narrative-material','world-timeline'],
 '运行与归档':['实体映射、任务回执、快照和归档由各自的事务处理。','host','runtime'],
 '认知与情报':['事实、传闻、个人认知和可见线索分别投影。','character-knowledge','record-source'],
 '状态与成长':['数值、修正、效果定义和已执行状态分开。','record-effective','effect-runtime'],
 '持有与交易':['持有记录、变更历史和余额分开，手机按原绑定取余额。','phone-database','actions'],
 '关系与约定':['保持主体与目标方向，量表和约定另行处理。','relation-attitudes','world-timeline'],
 '历史与记忆':['事件、参与者和因果链接分开，保留出处和证据。','archive','reply-form-ownership'],
 '任务与调度':['先核任务接受证据、场外范围和实际时钟，保留执行回执。','reply-form-ownership','offstage-life','world-timeline'],
 '规则与执行':['参数、公式和迁移定义不直接成为执行结果。','parameter-registry','runtime'],
 '宿主与投影':['媒体和消息引用不复制素材，显示层与原生绑定分别处理。','media-form-contract','materials'],
 '附录_机械明细':['按原主表、原行与字段解释子项，单位、时间与条件共用。','mechanical_runtime','world-clock'],
 '附录_参数登记':['先注册再绑定参数，保留枚举和作用域。','parameter-registry'],
 '冲突与检定':['检查检定规则和执行结果的归属。','actions','record-triggers'],
 '附录_记录属性':['授权、世界与分支范围由原记录元数据决定。','prompt-boundary','archive-reader'],
 '手机':['手机应用经路径映射和表单引用回到工作区，派生视图不回写原件。','phone-database','phone-form-contract'],
 '图鉴索引':['仅由原档事务增量维护。','../tables/matrix-atlas-index','../tables/atlas-index-catalog'],
 '待审提案':['提案先待审，批准后由相应模块应用。','main-proposals','reply-form-ownership']
};
export function domainOf(table,route){
 if(table.phone_internal)return '手机';
 if(route==='proposals')return '待审提案';
 if(table.record_kind==='runtime_internal'&&table.id.startsWith('X_ATLAS_'))return '图鉴索引';
 return table.sheet;
}

// Registration code can exist without a path from a shipped entry point.
// Report it separately. With --graph, check these assumptions against the
// independent module audit, including the case of a newly wired installer.
export const separate=[
 ['activity-pools','场外清单','X_ACTIVITY_POOL_RULES'],
 ['production','生产批次','X_PRODUCTION_LAB X_PRODUCTION_LOTS X_PRODUCTION_RULES'],
 ['inventory','物品所在','X_OBJECT_LOCATIONS'],
 ['world-operations','世界操作','X_WORLD_OPERATIONS'],
 ['event-memory','事件记忆','X_MEMORY_JOURNAL X_MEMORY_CHOICES X_MEMORY_DUTIES X_MEMORY_PROOFS X_MEMORY_BOOKS'],
 ['knowledge-evidence','知识证据','X_KNOWLEDGE_ENTRIES X_KNOWLEDGE_CHANGES X_KNOWLEDGE_SOURCES'],
 ['knowledge-disclosure','知情传播','X_DISCLOSURE_ROUTES X_DISCLOSURE_BELIEFS X_DISCLOSURE_BOOKS'],
 ['custom-types','自定义类型','X_TYPE_HEADS X_TYPE_VERSIONS X_TYPE_INSTANCES X_TYPE_EDITIONS X_TYPE_NAMES X_TYPE_HISTORY X_TYPE_USES'],
 ['quest-events','任务尝试','X_EVENT_QUESTS X_EVENT_ATTEMPTS'],
 ['organization-mandates','组织授权','X_MANDATE_BOOKS X_MANDATE_UNITS X_MANDATE_MEMBERS X_MANDATE_NAMES X_MANDATE_CASES X_MANDATE_VIEWS X_MANDATE_EVENTS'],
 ['object-assemblies','组合对象','X_OBJECT_BOOKS X_OBJECT_INSTANCES X_OBJECT_NAMES X_OBJECT_EVIDENCE']
].map(([file,domain,ids])=>({source:'engine/'+file+'.mjs',domain,tables:ids.split(' ')}));
