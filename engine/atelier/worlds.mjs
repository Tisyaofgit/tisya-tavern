// 角色原型、地点和物件为本次试写。标签从本地内置目录抽取。
export const people={
 'calm':'事急时反而慢半拍，先把人认全。',
 'cunning':'嘴上先吃一点亏，转身就把退路留好。',
 'stoic_caretaker':'不太会安慰人，出门却记得带两把伞。',
 'sincere':'高兴和生气都很容易被看见。',
 'pragmatic':'听见许诺，头一个想到的是谁来付账。',
 'idealist':'明知未必有人同行，也愿意替后来的人留门。'
}
export const worlds=[
 {title:'潮生港',type:'genre.interstellar',color:0,clock:'满潮的末班船',rule:'同一件货物，得由河两岸的人各称一次。',spot:'北闸磅房',who:'司寂提安',past:'在闸门上偷偷刻身高',apart:'港口封航',sign:'敲三下铝饭盒',token:'铜砝码',opening:'一个女工把工牌翻了个面，秤针多走了一格。',risk:'辨认砝码底下的凿痕',find:'有人把两岸的验讫印刻在了同一面。',cost:'秤单被潮水洇开，得去找当班的女工核对。',jobs:{
 mechanic:['北闸校秤人','你能开封铅，却也要为每道铅封担责。','校准钳'],
 diplomat:['港务特使','你有两张通行证，同行的人却在禁行名单上。','半枚关印'],
 musician:['换班司铃人','你一敲下工铃，全码头都要停手。','短铃槌']}},
 {title:'纸渡镇',type:'genre.folklore_occult',color:1,clock:'送灯节的头炷香',rule:'过河要在簿上签名。回来时若找不到原名，照旧按外乡人收一次船钱。',spot:'渡头的纸扎铺',who:'祝篙',past:'把纸船放进井里',apart:'渡桥烧毁',sign:'折一只缺角的船',token:'湿透的船票',opening:'今夜的第一位客人要给自己订一盏引魂灯，嘱咐送到昨天。',risk:'从糨糊里揭出底下那层字',find:'新票底下的名字被你亲手描过一遍。',cost:'票纸碎了。隔壁老掌柜说她留着那年的账。',jobs:{
 restorer:['纸灯匠','你能拆灯看骨，拆坏了就得替灯主走一夜。','骨针'],
 chef:['摆渡灶掌勺','你记得每个人的忌口，今日却多出一副碗筷。','缺沿小碗'],
 musician:['送灯吹手','整支队伍里只有你可以回头。','竹笛']}},
 {title:'鲸落中继站',type:'world.android',color:2,clock:'地球最后一班回信',rule:'每次返航只能带走一段未经剪辑的记忆。',spot:'失重邮局',who:'林归',past:'在气闸玻璃上画海',apart:'迁居船分流',sign:'用指尖画一条倒游的鲸',token:'空白的黑匣子',opening:'邮差递来一封沉甸甸的空信。拆开以后，整个房间开始下雨。',risk:'在雨声里分离出求救脉冲',find:'发报的位置是邮局脚下早已废弃的育婴舱。',cost:'雨声盖住了指令。得亲自去下层接收站听。',jobs:{
 researcher:['记忆取样员','你能读出信里的天气，却不能私藏样本。','滤波片'],
 mechanic:['外舱轮机师','你有最后一套舱外服，只够一个人出去。','止漏夹'],
 doctor:['值班医生','你可以唤醒休眠者，惟独自己的病历没有签名。','脉搏仪']}},
 {title:'昨日公学',type:'world.time_loop',color:3,clock:'毕业照的最后一次快门',rule:'每当毕业照拍完，所有人都会回到开学日。只有照片会留下。',spot:'旧校舍暗房',who:'季雨',past:'在同一把伞下偷吃冰棍',apart:'校舍搬迁',sign:'把校徽别在袖口里面',token:'沾显影液的底片',opening:'校长让你补拍一张毕业照。墙上那排旧照片里，只有你年年都在变老。',risk:'在底片边缘辨出漏光的人影',find:'每年站在相机后面的人都戴着你的校徽。',cost:'底片见了光。还有一位老校工记得那天的站位。',jobs:{
 researcher:['校史讲师','你有钥匙，但调阅自己的卷宗需要第二人签字。','借阅卡'],
 restorer:['相片修复师','你能洗出擦掉的脸，委托方却只想要空白。','银盐笔'],
 doctor:['校医','每届新生里总有人认得你手腕上的伤。','旧听诊器']}}
]
export const links={
 childhood:['我们打小就一起','后来因为','他还是会'],
 rivals:['上回比试，看谁敢先','那次输赢还没算清，就碰上了','他每回要跟你打赌，都会先'],
 accomplices:['那晚为了引开巡夜人，你们试过','事发后赶上','约好一旦有人翻旧账，就当着对方的面']
}
export const plots={
 investigation:['查清','的来历，找一个能当面作证的人。','他把东西塞进你手里。“有人肯为它出两份钱。你猜他怕谁看见？”'],
 pretending_strangers:['藏好','，在旁人发现前和旧识交换一次暗号。','他迎面走来，很客气地伸出手。“贵姓？”'],
 cross_time_contact:['借','给上一次错过的人捎句话，等到回音。','东西上多了一行明天才会干的墨迹。“这次别替我答应。”']
}
export const fields=['world','job','relation','plot','persona']
export const modes=['新卡定居','快穿','无限流']
export const defaults={world:0,job:'mechanic',relation:'childhood',plot:'investigation',persona:'calm'}
export const houseLabels=['潮汐夜校','渡口夜塾','鲸落值房','旧校舍']
export const names=['云微','南枝','阿渡','风眠','纪遥','芦白','桐舟','安澜','祝愿','闻笙','冬弥','云絮','时微','照野','白榆','林汐']
export const skill={mechanic:66,diplomat:56,musician:57,chef:50,restorer:72,researcher:70,doctor:63}
export function dossier(p){
 const w=worlds[p.world],j=w.jobs[p.job],l=links[p.relation],q=plots[p.plot]
 return {world:w.title,role:j[0],duty:j[1],item:j[2],person:w.who,place:w.spot,habit:people[p.persona],bond:l[0]+w.past+'。'+l[1]+w.apart+'，从此断了音信。'+l[2]+w.sign+'。',goal:q[0]+w.token+q[1],intro:w.opening+q[2],rule:w.rule,clock:w.clock,clue:w.token}
}
