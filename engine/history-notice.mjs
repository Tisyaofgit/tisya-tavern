// Keep the raw exception, tag names, snippets and source out of both UI and reports.
const causes={
 NUMBER_SEQUENCE:'上轮正文段号不连续',
 UNNUMBERED_PARAGRAPH:'上轮正文有一段未识别到段号',
 INVALID_NUMBER:'上轮正文的段号格式有误',
 EMPTY_PARAGRAPH:'上轮正文有空段',
 UNNUMBERED_PREFIX:'上轮正文首个段号前有未编号的内容',
 UNNUMBERED_BODY:'上轮正文未识别到段号',
 UNCLOSED_FENCE:'上轮正文的代码块未闭合',
 BODY_BOUNDARY:'无法确认上轮回复中有且仅有一块完整正文',
 REPLY_DUPLICATE_BLOCK:'上轮回复中有重复区块',
 REPLY_BLOCK:'上轮回复的区块标签无法配对',
 REPLY_ROOT:'无法核对上轮回复的外层标签',
 BODY_EMPTY:'上轮回复缺少有效正文',
 XML_ENTITY:'上轮回复中有无法识别的字符引用，请检查 & 和分号',
 XML_CHARACTER:'上轮回复含无法读取的字符',
 XML_CLOSE:'上轮回复的起止标签不匹配',
 XML_TAG:'上轮回复的标签格式有误',
 XML_ATTRIBUTE:'上轮回复的标签属性有误',
 XML_CDATA:'上轮回复的 CDATA 区块有误',
 XML_COMMENT:'上轮回复的注释格式有误',
 XML_DEPTH:'上轮回复的标签嵌套过深',
 DISPLAY_UNSAFE_TAG:'上轮正文含不允许显示的标签',
 REPLY:'无法核对上轮回复的外层标签',
 SIZE:'上轮回复超过读取长度上限',
 OTHER:'未能读取上轮正文'
};
const positions={NUMBER_SEQUENCE:['expected','actual'],UNNUMBERED_PARAGRAPH:['line','number'],INVALID_NUMBER:['line'],EMPTY_PARAGRAPH:['number']};
export function safeHistoryIssue(issue){
 const code=typeof issue?.code==='string'&&Object.hasOwn(causes,issue.code)?issue.code:'OTHER';
 const result={code};
 for(const key of positions[code]??[]){
  const value=issue[key];
  if(Number.isSafeInteger(value)&&value>0&&value<=2000000)result[key]=value;
 }
 return result;
}
export function historyIssue(error){
 const name=typeof error?.code==='string'?error.code.replace(/^(?:TISHA_OUTPUT_|TISYA_V3_REPLY_)/,''):'';
 const {line,number,expected,actual}=error?.details??{};
 return safeHistoryIssue({code:name==='XML_ATTRIBUTE_DUPLICATE'?'XML_ATTRIBUTE':name,line,number,expected,actual});
}
export function historyNoticeText(status,issue){
 if(status==='BODY_UNREADABLE'){
  const {code,line,number,expected,actual}=safeHistoryIssue(issue);
  let reason=causes[code];
  if(expected&&actual)reason+='，应为第'+expected+'段，读到第'+actual+'段';
  else if(line)reason+='（正文第'+line+'行）';
  else if(number)reason+='（第'+number+'段）';
  return reason+'。本次未带入上轮正文，原消息仍保留。';
 }
 return {
  HEAD_UNVERIFIED:'上轮疑似缺少开头，未找到可核对的成稿。本次沿用可读原文。',
  TAIL_UNVERIFIED:'上轮尾部不完整，本次只接续已闭合的正文。',
  BODY_CLOSED:'上轮尾部不完整，本次只接续已核对的正文。',
  EMPTY:'上轮没有可读正文，本次未带入该段。'
 }[status];
}
