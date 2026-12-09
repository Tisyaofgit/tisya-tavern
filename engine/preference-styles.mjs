export const preferenceStyles=`
.tisya-preferences{--pref-border:#b7c3a12e;--pref-muted:#a6b9ae}
#tisya-shell .tisya-preferences .tisya-preference-intro{font-size:13px;color:var(--pref-muted);line-height:1.7;margin:0 0 16px}
#tisya-shell .tisya-preferences .tisya-preference-toolbar{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:0 14px;margin-bottom:16px}
#tisya-shell .tisya-preferences .tisya-preference-toolbar label{margin:5px 0!important;font-size:12px;letter-spacing:.04em}
#tisya-shell .tisya-preferences [data-preference-section]>summary{padding:15px 2px;color:#dfd1a2;font-size:15px;border-bottom:1px solid var(--pref-border);letter-spacing:.06em}
#tisya-shell .tisya-preferences [data-preference-group]{margin:15px 0;padding:12px 14px 14px;border:1px solid var(--pref-border);border-radius:12px;background:linear-gradient(125deg,#18403369,#09271e35)}
#tisya-shell .tisya-preferences [data-preference-group]>legend{padding:0 7px;color:#e1d8b5;font-size:15px;letter-spacing:.02em}
#tisya-shell .tisya-preferences .tisya-select{border-radius:8px;padding:10px 36px 10px 12px;min-height:46px;background:#0b2b23;border-color:#b9a66d45;font-size:15px}
#tisya-shell .tisya-preferences .tisya-preference-tag-results{display:grid;gap:8px;width:100%;max-width:100%;min-width:0;box-sizing:border-box;max-height:min(30rem,55dvh);overflow:auto;overscroll-behavior:contain;padding:4px}
#tisya-shell .tisya-preferences .tisya-preference-tag-option{display:grid;grid-template-columns:24px minmax(0,1fr);align-items:start;gap:10px;width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin:0!important;padding:12px;border:1px solid var(--pref-border);border-radius:9px;background:#0b2b23;cursor:pointer}
#tisya-shell .tisya-preferences .tisya-preference-tag-option:has(input:checked){border-color:#c8b78599;background:#173e31}
#tisya-shell .tisya-preferences .tisya-preference-tag-option>input{width:20px;height:20px;margin:2px 0 0;accent-color:#c8b785}
#tisya-shell .tisya-preferences .tisya-preference-tag-copy{display:grid;gap:4px;min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word}
#tisya-shell .tisya-preferences .tisya-preference-tag-copy>strong{color:#e1d8b5;font-size:14px;font-weight:500;line-height:1.5}
#tisya-shell .tisya-preferences .tisya-preference-tag-copy>small{color:var(--pref-muted);font:11px/1.55 ui-monospace,monospace;white-space:normal}
#tisya-shell .tisya-preferences .tisya-preference-tag-selection,#tisya-shell .tisya-preferences .tisya-preference-tag-result-count{margin:9px 2px;color:var(--pref-muted);font-size:12px;line-height:1.65;overflow-wrap:anywhere}
#tisya-shell .tisya-preferences [data-preference-section="tisya-tag-library"]>.menu_button{width:100%;min-height:44px;margin:4px 0 8px;white-space:normal}
#tisya-shell .tisya-preferences .tisya-preference-actions{display:flex;gap:5px 12px;flex-wrap:wrap;align-items:center}
#tisya-shell .tisya-preferences .tisya-preference-actions:empty{display:none}
#tisya-shell .tisya-preferences .tisya-preference-actions>.menu_button{background:none;border:0;border-radius:4px;margin:0;padding:6px 0;font-size:12px;color:#b9c5ad;min-height:36px}
#tisya-shell .tisya-preferences .tisya-preference-actions>.menu_button:disabled{display:none}
#tisya-shell .tisya-preferences [data-preference-text-source]{font-size:11px;color:#b7b58d;margin:7px 0 4px;letter-spacing:.04em}
#tisya-shell .tisya-preferences .tisya-preference-excerpt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:pre-wrap;font:inherit;font-size:13px;line-height:1.75;color:#bacabd;margin:0 0 6px}
#tisya-shell .tisya-preferences [data-preference-text]{margin:0;border-top:1px solid #b7c3a120}
#tisya-shell .tisya-preferences [data-preference-text]>summary{font-size:12px;color:#d0c493;padding:10px 0;min-height:40px}
#tisya-shell .tisya-preferences [data-preference-group]:has([data-preference-text][open]) .tisya-preference-excerpt{display:none}
#tisya-shell .tisya-preferences textarea{font-size:15px;line-height:1.85;border-radius:8px;padding:12px;background:#06251e;max-height:55dvh;scrollbar-width:thin}
#tisya-shell .tisya-preferences [data-preference-text] label{font-size:12px;margin:10px 0!important}
#tisya-shell .tisya-preferences [data-preference-text] small{display:block;font-size:11px;line-height:1.7;color:var(--pref-muted)}
#tisya-shell .tisya-preferences [data-preference-text] .menu_button{font-size:12px;border-radius:7px;padding:8px 11px;min-height:40px}
#tisya-shell .tisya-preferences [data-preference-tools]{border-top:1px solid var(--pref-border);margin-top:10px}
#tisya-shell .tisya-preferences .tisya-check-row{font-size:13px;padding:7px 0;margin:0!important;border-bottom:1px solid #b7c3a115;gap:12px}
#tisya-shell .tisya-preferences .tisya-preference-section-note{padding:16px 2px 0}
#tisya-shell .tisya-preferences .tisya-preference-section-note h3{font-size:14px;margin:0;color:#d6c491}
#tisya-shell .tisya-preferences .tisya-preference-section-note p{font-size:12px;line-height:1.7;color:var(--pref-muted);margin:5px 0}
#tisya-shell .tisya-preferences [data-avatar-summary] p{font-size:12px;color:var(--pref-muted)}
#tisya-shell .tisya-preferences{color:#dce7dc}
#tisya-shell .tisya-preferences>section>h2{margin:0;color:#dfd1a2;font-size:18px;font-weight:500}
#tisya-shell .tisya-preferences>section>p{margin:6px 0 14px;color:var(--pref-muted);font-size:12px;line-height:1.7}
#tisya-shell .tisya-preferences .tisya-preference-review-host:empty{display:none}
#tisya-shell .tisya-preferences .tisya-preference-review{margin:0 0 14px;border-bottom:1px solid var(--pref-border)}
#tisya-shell .tisya-preferences .tisya-preference-review>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 2px;border:0;color:#dfd1a2;font-size:15px;cursor:pointer}
#tisya-shell .tisya-preferences .tisya-preference-review>p{margin:0 0 10px;color:var(--pref-muted);font-size:12px;line-height:1.7}
#tisya-shell .tisya-preferences .tisya-preference-count{flex:none;color:#d0c493;font-size:12px}
#tisya-shell .tisya-preferences .tisya-preference-proposal-card{margin:0 0 10px;border:1px solid var(--pref-border);border-radius:10px;background:#0b2b2366;overflow:hidden}
#tisya-shell .tisya-preferences .tisya-preference-proposal-card>summary{padding:11px 12px;color:#d0c493;font-size:13px;line-height:1.6;cursor:pointer}
#tisya-shell .tisya-preferences .tisya-preference-proposal-card>pre{margin:0 12px 10px;padding:10px 12px;border-left:2px solid #b9a66d55;background:#06251e;color:#bacabd;font:12px/1.75 var(--tisya-ui);white-space:pre-wrap;overflow-wrap:anywhere}
#tisya-shell .tisya-preferences .tisya-preference-proposal-card>label{margin:8px 12px!important;font-size:12px}
#tisya-shell .tisya-preferences .tisya-preference-proposal-actions{display:flex;flex-wrap:wrap;gap:8px;padding:0 12px 12px}
#tisya-shell .tisya-preferences .tisya-preference-proposal-actions .menu_button{min-height:40px;margin:0;padding:8px 11px;border-radius:7px;font-size:12px;white-space:normal}
#tisya-shell .tisya-preferences .tisya-preference-empty{padding:0 2px 12px!important;border-top:0}
#tisya-shell .tisya-preferences .tisya-preference-settings-stack>[data-preference-section]{margin:0}
#tisya-shell .tisya-preferences .tisya-preference-settings-stack>[data-preference-section]>:not(summary){margin-left:0;margin-right:0}
#tisya-shell .tisya-preferences [data-user-preferences] [data-preference-section]{margin:10px 0;border:1px solid #b7c3a11f;border-radius:11px;background:#061f1938;overflow:hidden}
#tisya-shell .tisya-preferences [data-user-preferences] [data-preference-section]>summary{padding:13px 14px;border:0;font-size:13px;letter-spacing:.03em}
#tisya-shell .tisya-preferences [data-user-preferences] [data-preference-section]>:not(summary){margin-left:12px;margin-right:12px}
#tisya-shell .tisya-preferences [data-user-preference]{margin:10px 0;padding:0 12px 12px;border:1px solid #b7c3a124;border-radius:10px;background:#0d3027}
#tisya-shell .tisya-preferences [data-user-preference]>summary{padding:12px 0;color:#d9ca98}
#tisya-shell .tisya-preferences input:focus,#tisya-shell .tisya-preferences textarea:focus,#tisya-shell .tisya-preferences select:focus{outline:2px solid #c8b78577;outline-offset:2px}
@media(max-width:480px){#tisya-shell .tisya-preferences .tisya-preference-proposal-actions{display:grid;grid-template-columns:1fr}#tisya-shell .tisya-preferences .tisya-preference-proposal-actions .menu_button{width:100%}}
#tisya-shell .tisya-matrix-config .tisya-settings-actions{border-top-color:var(--ui-line);background:var(--ui-paper);padding-inline:0;gap:8px}
#tisya-shell .tisya-matrix-config .tisya-settings-actions button{border-radius:8px;background:var(--ui-paper);border-color:var(--ui-line);font-size:13px}
#tisya-shell .tisya-matrix-config .tisya-settings-actions button:last-child{color:var(--ui-bg);background:var(--ui-accent);border-color:var(--ui-accent)}
#tisya-shell .tisya-matrix-content{scrollbar-width:thin;scrollbar-color:#7f968666 transparent}
#tisya-shell .tisya-preferences .tisya-preference-intro{margin-bottom:16px}
#tisya-shell .tisya-preferences .tisya-preference-category-nav{display:flex;gap:7px;overflow-x:auto;overscroll-behavior-x:contain;padding:2px 0 12px;scrollbar-width:thin}
#tisya-shell .tisya-preferences .tisya-preference-category-nav button,#tisya-shell .tisya-preferences .tisya-preference-status-filters button{flex:none;min-height:36px;padding:7px 11px;border:1px solid #b7c3a12e;border-radius:7px;background:transparent;color:#a6b9ae;font-size:12px;white-space:nowrap}
#tisya-shell .tisya-preferences .tisya-preference-category-nav button[aria-pressed=true],#tisya-shell .tisya-preferences .tisya-preference-status-filters button[aria-pressed=true]{border-color:#c8b78588;background:#c8b78514;color:#e1d8b5}
#tisya-shell .tisya-preferences .tisya-preference-status-filters{display:flex;gap:8px;padding:0 0 12px;border-bottom:1px solid var(--pref-border)}
#tisya-shell .tisya-preferences [data-preference-category]{margin:0}
#tisya-shell .tisya-preferences .tisya-preference-category-heading{margin:21px 2px 7px;color:#8fa397;font-size:11px;font-weight:500;letter-spacing:.12em}
#tisya-shell .tisya-preferences .tisya-preference-group{margin:8px 0;padding:0;border:1px solid #b7c3a124;border-radius:10px;background:#0d302766;overflow:hidden}
#tisya-shell .tisya-preferences .tisya-preference-group[open]{border-color:#b9a66d66;background:#15332988}
#tisya-shell .tisya-preferences .tisya-preference-group>summary{display:flex;align-items:center;gap:8px;min-height:48px;padding:13px 12px;color:#dce7dc;cursor:pointer;tisya-list-style:none}
#tisya-shell .tisya-preferences .tisya-preference-group>summary::-webkit-details-marker{display:none}
#tisya-shell .tisya-preferences .tisya-preference-group-title{flex:1;min-width:0;font-size:14px}
#tisya-shell .tisya-preferences .tisya-preference-group-id{color:#718a7b;font:10px ui-monospace,monospace}
#tisya-shell .tisya-preferences .tisya-preference-chevron{color:#9aad9e;font-size:16px}
#tisya-shell .tisya-preferences .tisya-preference-group[open]>summary .tisya-preference-chevron{transform:rotate(180deg)}
#tisya-shell .tisya-preferences .tisya-preference-modified{flex:none;padding:2px 5px;border:1px solid #b9a66d55;border-radius:4px;color:#d0c493;font-size:10px}
#tisya-shell .tisya-preferences .tisya-preference-group-summary{display:block;margin:-5px 12px 12px;color:#91a597;font-size:12px;line-height:1.65}
#tisya-shell .tisya-preferences .tisya-preference-group[open] .tisya-preference-group-summary{margin:0 0 12px}
#tisya-shell .tisya-preferences .tisya-preference-picker,#tisya-shell .tisya-preferences .tisya-preference-group>.tisya-preference-actions,#tisya-shell .tisya-preferences .tisya-preference-group>.tisya-preference-text{margin-inline:0}
#tisya-shell .tisya-preferences .tisya-preference-choice{display:grid;grid-template-columns:20px minmax(0,1fr);align-items:start;gap:10px;margin:7px 0!important;padding:11px 12px;border:1px solid #b7c3a12e;border-radius:8px;background:#0b2b23;color:#dce7dc;line-height:1.55;cursor:pointer}
#tisya-shell .tisya-preferences .tisya-preference-choice:has(input:checked){border-color:#c8b78599;background:#c8b7850d;color:#e1d8b5}
#tisya-shell .tisya-preferences .tisya-preference-choice>input{grid-column:1;grid-row:1;width:17px;height:17px;min-height:17px;margin:2px 0 0;accent-color:#c8b785}
#tisya-shell .tisya-preferences .tisya-preference-choice>span{grid-column:2;grid-row:1;min-width:0;white-space:normal;word-break:normal;overflow-wrap:anywhere;writing-mode:horizontal-tb}
#tisya-shell .tisya-preferences .tisya-preference-parameters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 14px;margin:14px 0 20px;padding:14px;border:1px solid var(--pref-border);border-radius:10px;background:#0d302766}
#tisya-shell .tisya-preferences .tisya-preference-parameters>h3{grid-column:1/-1;margin:0 0 4px;color:#dfd1a2;font-size:14px;font-weight:500}
#tisya-shell .tisya-preferences .tisya-preference-parameters>label{min-width:0;margin:8px 0!important;font-size:12px}
#tisya-shell .tisya-preferences .tisya-preference-parameters input{width:100%;min-height:42px;margin-top:2px}
#tisya-shell .tisya-preferences .tisya-preference-group>summary~*:not(.tisya-preference-group-summary){margin-left:0;margin-right:0}
@media(min-width:900px){#tisya-shell .tisya-preferences .tisya-preference-category-nav{flex-wrap:wrap;overflow:visible}#tisya-shell .tisya-preferences .tisya-preference-group>summary{padding-inline:15px}#tisya-shell .tisya-preferences .tisya-preference-group-summary{margin-inline:15px}}
@media(max-width:480px){#tisya-shell .tisya-preferences .tisya-preference-toolbar{grid-template-columns:1fr}#tisya-shell .tisya-preferences .tisya-preference-category-nav{margin-inline:-2px}#tisya-shell .tisya-preferences .tisya-preference-group>summary{min-height:48px}#tisya-shell .tisya-preferences .tisya-preference-parameters{grid-template-columns:1fr;padding:12px}#tisya-shell .tisya-preferences .tisya-preference-choice{grid-template-columns:20px minmax(0,1fr);padding:10px}}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences{--pref-border:#cfd6ca;--pref-muted:#5d6b62;color:var(--ui-ink)}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences :is(label,label>span,[data-preference-section]>summary,[data-preference-group]>legend,.tisya-preference-tag-copy>strong,[data-preference-text]>summary,.tisya-preference-section-note h3,.tisya-preference-review>summary,.tisya-preference-count,.tisya-preference-proposal-card>summary,[data-user-preference]>summary,.tisya-preference-group>summary,.tisya-preference-group-title,.tisya-preference-group-id,.tisya-preference-chevron,.tisya-preference-modified,.tisya-preference-parameters>h3,.tisya-preference-category-heading){color:var(--ui-ink)}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences :is(.tisya-preference-excerpt,.tisya-preference-group-summary,[data-preference-text-source],.tisya-preference-category-nav button,.tisya-preference-status-filters button,.tisya-preference-actions>.menu_button){color:var(--ui-muted)}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences :is(.tisya-preference-group,.tisya-preference-group[open],.tisya-preference-parameters,.tisya-preference-choice,.tisya-preference-choice:has(input:checked),.tisya-preference-tag-option,.tisya-preference-tag-option:has(input:checked),.tisya-preference-proposal-card,[data-user-preferences] [data-preference-section],[data-user-preference]){background:var(--ui-paper);border-color:var(--ui-line);color:var(--ui-ink)}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences :is(.tisya-preference-choice:has(input:checked),.tisya-preference-tag-option:has(input:checked)){background:var(--ui-soft)}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences :is(input,textarea,select,.tisya-preference-proposal-card>pre){background:var(--ui-paper);border-color:var(--ui-line);color:var(--ui-ink)}
#tisya-shell .tisya-preferences .tisya-preference-proposal-heading{display:flex;align-items:center;justify-content:space-between;margin:0 0 10px}#tisya-shell .tisya-preferences .tisya-preference-proposal-heading h3{margin:0;font-size:16px;font-weight:500}
#tisya-shell .tisya-preferences .tisya-preference-proposal-grid{display:grid;grid-template-columns:minmax(220px,30%) minmax(0,1fr);gap:16px;margin-top:12px;align-items:start}
#tisya-shell .tisya-preferences .tisya-preference-proposal-list{display:grid;gap:4px;max-height:560px;overflow:auto;overscroll-behavior:contain}
#tisya-shell .tisya-preferences .tisya-preference-proposal-item{display:grid;gap:4px;padding:10px 11px;border:1px solid transparent;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer;min-height:44px}
#tisya-shell .tisya-preferences .tisya-preference-proposal-item:hover,#tisya-shell .tisya-preferences .tisya-preference-proposal-item[aria-selected=true]{background:#c8b78512;border-color:#b9a66d55}
#tisya-shell .tisya-preferences .tisya-preference-proposal-item strong{font-size:13px;font-weight:500;line-height:1.45;overflow-wrap:anywhere}#tisya-shell .tisya-preferences .tisya-preference-proposal-item small{color:var(--pref-muted);font-size:11px;line-height:1.45}
#tisya-shell .tisya-preferences .proposal-badge{display:inline-flex;align-items:center;width:max-content;padding:1px 6px;border:1px solid #b9a66d55;border-radius:4px;color:#d0c493;font-size:10px;line-height:1.5}
#tisya-shell .tisya-preferences .tisya-preference-proposal-detail{min-width:0}#tisya-shell .tisya-preferences .tisya-preference-proposal-detail h4{margin:8px 0 10px;font-size:18px;font-weight:500;line-height:1.4}
#tisya-shell .tisya-preferences .tisya-preference-proposal-badges,#tisya-shell .tisya-preferences .tisya-preference-proposal-tags{display:flex;flex-wrap:wrap;gap:6px}
#tisya-shell .tisya-preferences .tisya-preference-proposal-facts{display:grid;grid-template-columns:64px minmax(0,1fr);gap:5px 12px;margin:0 0 12px;font-size:12px}#tisya-shell .tisya-preferences .tisya-preference-proposal-facts dt{color:var(--pref-muted)}#tisya-shell .tisya-preferences .tisya-preference-proposal-facts dd{margin:0;overflow-wrap:anywhere}
#tisya-shell .tisya-preferences .proposal-tag{padding:3px 8px;border:1px solid #b9a66d55;border-radius:5px;color:#d0c493;font-size:11px}
#tisya-shell .tisya-preferences .tisya-preference-proposal-preview{margin:12px 0;padding:10px 12px;border-left:2px solid #b9a66d88;background:#c8b7850a}#tisya-shell .tisya-preferences .tisya-preference-proposal-preview h5{margin:0 0 5px;color:#d0c493;font-size:12px;font-weight:500}#tisya-shell .tisya-preferences .tisya-preference-proposal-preview p{margin:0;font-size:13px;line-height:1.65;overflow-wrap:anywhere}
#tisya-shell .tisya-preferences .tisya-preference-proposal-evidence,#tisya-shell .tisya-preferences .tisya-preference-proposal-advanced,#tisya-shell .tisya-preferences .tisya-preference-proposal-redraw{margin:10px 0;border-top:1px solid var(--pref-border)}#tisya-shell .tisya-preferences .tisya-preference-proposal-evidence summary,#tisya-shell .tisya-preferences .tisya-preference-proposal-advanced summary,#tisya-shell .tisya-preferences .tisya-preference-proposal-redraw summary{padding:9px 0;color:var(--pref-muted);font-size:12px;cursor:pointer}
#tisya-shell .tisya-preferences .tisya-preference-proposal-evidence p{margin:0 0 10px;font-size:12px;line-height:1.7;overflow-wrap:anywhere}#tisya-shell .tisya-preferences .tisya-preference-proposal-advanced dl{display:grid;grid-template-columns:minmax(110px,30%) minmax(0,1fr);gap:6px 12px;font-size:11px}#tisya-shell .tisya-preferences .tisya-preference-proposal-advanced dd{margin:0;overflow-wrap:anywhere;word-break:break-word}
#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences .tisya-preference-proposal-item:hover,#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences .tisya-preference-proposal-item[aria-selected=true]{background:var(--ui-soft)}#tisya-shell .tisya-matrix-config:not([data-ui-theme=night]) .tisya-preferences .tisya-preference-proposal-preview{background:var(--ui-soft)}
@media(max-width:760px){#tisya-shell .tisya-preferences .tisya-preference-proposal-grid{grid-template-columns:1fr;gap:12px}#tisya-shell .tisya-preferences .tisya-preference-proposal-list{display:flex;max-height:none;overflow-x:auto;padding-bottom:5px}#tisya-shell .tisya-preferences .tisya-preference-proposal-item{flex:0 0 min(78vw,280px);border-color:var(--pref-border)}#tisya-shell .tisya-preferences .tisya-preference-proposal-detail h4{font-size:17px}}
`;
