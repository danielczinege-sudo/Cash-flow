/* Cash Flow: local-only search and real-form onboarding helpers. No network or financial writes. */
(() => {
  const kinds={payment:'Výdavok',income:'Príjem',task:'Udalosť'};
  const frequencies={once:'Jednorazovo',weekly:'Týždenne',monthly:'Mesačne',quarterly:'Štvrťročne',halfyear:'Polročne',yearly:'Ročne',custom:'Vlastné mesiace'};
  const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\u00a0\u202f]/g,' ').replace(/\s+/g,' ').trim();
  const compact=value=>norm(value).replace(/[^a-z0-9]/g,'');
  const dateTerms=value=>{
    if(!/^\d{4}-\d{2}(-\d{2})?$/.test(String(value)))return [value];
    const [y,m,d]=String(value).split('-'),month=new Date(Number(y),Number(m)-1,1).toLocaleDateString('sk-SK',{month:'long'});
    return [value,month+' '+y, m+'.'+y,...(d?[Number(d)+'.'+Number(m)+'.'+y,d+'.'+m+'.'+y,Number(d)+'-'+Number(m)+'-'+y]:[])];
  };
  const amountTerms=value=>{
    if(value===null||value===undefined||value==='')return [];
    const n=Number(String(value).replace(/\s/g,'').replace(',','.'));if(!Number.isFinite(n))return [];
    return [n.toString(),n.toFixed(2),n.toFixed(2).replace('.',','),n.toLocaleString('sk-SK',{minimumFractionDigits:2,maximumFractionDigits:2})+' €',n.toFixed(2)+' EUR'];
  };
  function searchable(record){
    const d=record.details||{},l=record.legacy||{};
    const values=[d.name,d.category,d.notes,d.company??l.company,d.iban??l.iban,d.vs??l.vs,d.ks??l.ks,d.accountNumber??l.accountNumber,d.symbol??l.symbol,kinds[record.kind],frequencies[d.freq],d.variable?'variabilný':'',record.scope==='family'?'rodinné rodinná':record.scope==='private'?'súkromné súkromná osobné':'osobné',d.archived?'archivované':'',...dateTerms(d.due),...amountTerms(d.amount)];
    for(const date of d.eventDates||[])values.push(...dateTerms(date));
    for(const row of record.rows||[]){values.push(...dateTerms(row.due),...dateTerms(row.paidAt),...amountTerms(row.amount));if(row.paid===true)values.push(record.kind==='income'?'prijaté potvrdené':'uhradené potvrdené');else if(row.paid===false)values.push('neuhradené nepotvrdené');}
    const text=norm(values.filter(v=>v!==undefined&&v!==null).join(' | '));
    return {text,compact:values.filter(v=>v!==undefined&&v!==null).map(compact).join('|')};
  }
  function search(records,query,type='all',scope='all'){
    const q=norm(query).replace(/(\d)\s+(?=\d{3}(?:[,.]\d|\b))/g,'$1');
    const words=q.split(/\s+/).filter(Boolean).map(s=>s.replace(/^[,;]+|[,;]+$/g,'')).filter(Boolean);
    return records.filter(r=>(type==='all'||r.kind===type)&&(scope==='all'||r.scope===scope)).filter(r=>{
      if(!words.length)return type!=='all'||scope!=='all';
      const index=searchable(r);
      return words.every(w=>index.text.includes(w)||(compact(w).length>=3&&index.compact.includes(compact(w))));
    });
  }
  const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
  const btn=(label,fn,cls='')=>{const n=el('button',label,cls);n.type='button';n.onclick=fn;return n};
  function searchPanel({records,onOpen,onClose,family=false,extraActions}){
    const panel=el('div','','cfSearchPanel'),label=el('label','Hľadať položku'),field=el('input');field.type='search';field.placeholder='Názov, suma, dátum, IBAN, VS…';field.autocomplete='off';field.setAttribute('aria-label','Hľadať položku');label.append(field);
    const filters=el('div','','cfSearchFilters'),type=el('select');type.setAttribute('aria-label','Typ položky');
    const option=(select,value,name)=>{const o=el('option',name);o.value=value;select.append(o)};
    option(type,'all','Všetky typy');for(const [v,n] of Object.entries(kinds))option(type,v,n);type.value='all';filters.append(type);
    const scope=el('select');scope.setAttribute('aria-label','Vlastníctvo položky');option(scope,'all','Všetky položky');option(scope,'family','Rodinné');option(scope,'private','Súkromné');scope.value='all';if(family)filters.append(scope);
    const count=el('p','','note'),results=el('div','','cfSearchResults');count.setAttribute('aria-live','polite');
    function update(){
      const matches=search(records(),field.value,type.value,scope.value);
      results.replaceChildren();count.textContent=!field.value.trim()&&type.value==='all'&&scope.value==='all'?'Zadaj hľadaný výraz alebo vyber typ. Vyhľadávanie prebieha iba v tvojich dostupných údajoch.':matches.length+' '+(matches.length===1?'výsledok':matches.length>=2&&matches.length<=4?'výsledky':'výsledkov');
      if(!matches.length)return;
      for(const r of matches){
        const d=r.details||{},b=btn('',()=>onOpen(r),'cfSearchResult');b.append(el('strong',d.name||d.category||kinds[r.kind]),el('span',[kinds[r.kind],d.category, r.scope==='family'?'Rodinná':r.scope==='private'?'Súkromná':'',d.archived?'Archivovaná':'',d.due?dateTerms(d.due).at(-3)||d.due:'',r.kind!=='task'&&d.amount!==undefined?Number(d.amount||0).toLocaleString('sk-SK',{style:'currency',currency:'EUR'}):''].filter(Boolean).join(' · '),'note'));const actions=extraActions?.(r)||[];
        if(actions.length){const group=el('div','','cfSearchResultGroup');group.append(b,...actions);results.append(group)}else results.append(b);
      }
    }
    field.oninput=update;type.onchange=update;scope.onchange=update;panel.append(label,filters,count,results,btn('Zavrieť',onClose,'wide'));update();return {panel,update,focus:()=>field.focus()};
  }
  const guideSteps=mode=>[
    {id:'welcome',title:'Vitaj v Cash Flow',text:mode==='personal'?'Tvoje osobné príjmy, výdavky a dôležité termíny na jednom mieste. Údaje zadávaš ručne; bankový účet nepripájame.':mode==='admin'?'Spravuj rodinné aj svoje súkromné položky. Ty rozhoduješ, kto má prístup k rodinným údajom.':'Pripojil si sa k rodine. Uvidíš len rodinné položky, ku ktorým máš prístup, a svoje vlastné súkromné položky.'},
    {id:'payment',title:'Pridaj prvý výdavok',text:'Vyber kategóriu a podkategóriu, napríklad bývanie alebo poistenie. Zadaj vlastnú sumu, termín a opakovanie. Môžeš doplniť aj platby od začiatku roka.'},
    {id:'income',title:'Pridaj svoj príjem',text:'Vyber typ príjmu, názov, sumu a termín. Ak sa výška mení, označ variabilný príjem. Prijaté sumy sa započítajú po potvrdení.'},
    {id:'task',title:'Pridaj dôležitú udalosť',text:'Vyber odvoz smetí, revíziu alebo servis. Zadaj jeden či viac skutočných termínov a pripomienku.'},
    ...(mode==='admin'?[{id:'settings',title:'Pozvi členov rodiny',text:'V nastaveniach vytvor pozvánku pre člena rodiny. Pri rodinných položkách nastav, kto ich môže vidieť, potvrdzovať a upravovať.'}]:mode==='member'?[{id:'settings',title:'Rodina a tvoje súkromie',text:'Označenie R znamená rodinnú položku, S súkromnú. Právo upraviť či potvrdiť rodinné položky určuje ich prístup. Svoje súkromné údaje nezdieľaš automaticky.'}]:[]),
    {id:'finance',title:'Finančný prehľad a história',text:'Sleduj uhradené aj neuhradené výdavky, potvrdené príjmy, ročné súčty a históriu. Úhradu potvrdzuj iba po skutočnom zaplatení.'},
    {id:'finish',title:'Máš všetko, čo potrebuješ',text:'Položky, ktoré si skutočne uložil, zostávajú v aplikácii. Ďalšie pridáš cez Pridať. Lupa vyhľadá tvoje záznamy a Pomoc umožní kedykoľvek otvoriť sprievodcu.'}
  ];
  const guideHint=(kind,stage='form',scope='personal',freq='',fields=null)=>{
    if(stage==='category')return kind==='task'?'Vyber skupinu udalostí a následne konkrétny typ podľa vlastných potrieb.':'Vyber kategóriu a potom konkrétnu podkategóriu. Ak ju nenájdeš, vyber vlastnú.';
    const scopeText=scope==='personal'?'':fields?.scope==='private'?' S – túto položku uvidíš iba ty.':fields?.scope==='family'?' R – skontroluj členov a ich prístupy.':' Najprv vyber R – rodinnú alebo S – súkromnú položku; pri R skontroluj prístupy.';
    if(fields){
      if(kind!=='income'&&!String(fields.name||'').trim())return 'Zadaj názov '+(fields.category?'pre kategóriu '+fields.category:'položky')+'.'+scopeText;
      if(kind!=='task'&&String(fields.amount??'').trim()==='')return (kind==='income'?'Vyber typ príjmu a zadaj sumu.':'Zadaj sumu výdavku v eurách.')+scopeText;
      if(!fields.date)return 'Vyber skutočný termín.'+scopeText;
      if(kind==='task')return 'Skontroluj termín a pripomienku. Ak poznáš ďalšie dátumy, pridaj ich. Potom položku ulož.'+scopeText;
      if(kind==='income'&&fields.variable)return 'Variabilný príjem: skontroluj opakovanie a pri každom mesiaci potvrď skutočne prijatú sumu.'+scopeText;
      return 'Skontroluj termín a opakovanie ('+(frequencies[freq]||'podľa výberu')+'). '+(kind==='payment'?'Platobné údaje sú voliteľné. ':'Pri meniacej sa výške označ variabilný príjem. ')+(freq==='once'?'Ulož položku a potvrď, či už prebehla.':'Ulož položku a podľa skutočnosti doplň príjmy alebo platby od začiatku roka.')+scopeText;
    }
    return (kind==='income'?'Vyber typ príjmu, vyplň sumu a deň prijatia. Pri meniacej sa sume označ variabilný príjem.':kind==='task'?'Zadaj názov a termín; pri nepravidelnej udalosti môžeš pridať ďalšie dátumy a vybrať pripomienku.':'Zadaj názov, sumu a splatnosť. Podrobné platobné údaje sú nepovinné.')+(kind!=='task'&&freq&&freq!=='once'?' Pri opakovaní skontroluj interval a po uložení potvrď len skutočné platby alebo príjmy.':'')+scopeText;
  };
  window.CashFlowAssist={search,searchable,searchPanel,guideSteps,guideHint,dateTerms,amountTerms};
})();
