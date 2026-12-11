const $ = id=>document.getElementById(id);
let busy=false;
async function active(){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!allowedUrl(tab.url))throw Error('Откройте поддерживаемую страницу шахматной доски Chess.com.');return tab;}
function status(s){$('status').textContent=s;}
function setBusy(v){busy=v;$('analyze').disabled=v;$('import').disabled=v;}
function make(tag,cls,content){const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;}
function miniBoard(move){
  const board=make('div','mini-board');board.setAttribute('role','img');board.setAttribute('aria-label',move.instruction+' Жёлтая клетка — откуда, зелёная — куда.');
  const squares=MoveView.boardSquares(move.turn);
  for(const sq of squares){const f='abcdefgh'.indexOf(sq[0]),r=Number(sq[1]);const cell=make('div','square '+((f+r)%2===0?'light':'dark'));if(sq===move.from)cell.classList.add('from');if(sq===move.to)cell.classList.add('to');const symbol=make('span','piece',MoveView.glyphs[move.pieces[sq]]||'');cell.append(symbol);if(sq===move.to)cell.append(make('span','destination','●'));if(sq===move.from||sq===move.to)cell.append(make('span','coordinate',sq));board.append(cell);}
  return board;
}
function render(data){
  const box=$('result');box.replaceChildren();
  if(!data.lines.length){box.textContent='Нет легальных ходов. Партия завершена или позиция терминальная.';return;}
  const {turn}=MoveView.parseBoard(data.fen);box.append(make('p','turn-label',turn==='w'?'Сейчас ход белых':'Сейчас ход чёрных'));
  for(const [i,line] of data.lines.entries()){
    const move=MoveView.moveDescription(data.fen,line),card=make('article',i===0?'recommended':'alternative');
    card.append(make('span','rank',i===0?'РЕКОМЕНДУЕМЫЙ ХОД':`ВАРИАНТ ${i+1}`),make('strong','instruction',move.instruction),miniBoard(move));
    card.append(make('p','legend','Жёлтая — откуда взять фигуру. Зелёная — куда поставить.'));
    for(const note of move.notes)card.append(make('p','note',note));
    card.append(make('p','evaluation',MoveView.scoreDescription(line.score,turn)));
    const details=make('details','technical');details.append(make('summary','','Шахматная запись и продолжение'),make('p','',`${line.san} (${line.uci}) · глубина ${line.depth}`),make('p','',Array.isArray(line.pv)?line.pv.join(' '):''));card.append(details);box.append(card);
  }
}
async function analyze(manual=false){if(busy)return;setBusy(true);$('result').replaceChildren();try{const tab=await active();const token=$('token').value.trim();if(!token)throw Error('Введите ключ из окна Start.cmd.');if(manual&&new URL(tab.url).pathname!=='/analysis')throw Error('Импорт FEN доступен только на /analysis.');let fen;if(manual){fen=$('fen').value.trim();}else{const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:readPosition});if(r?.result?.error)throw Error(r.result.error);fen=r?.result?.fen;}if(!fen)throw Error('Позиция не найдена.');await chrome.storage.local.set({token,time:$('time').value,lines:$('lines').value});status('Stockfish анализирует…');const response=await fetch('http://127.0.0.1:8765/analyze',{method:'POST',headers:{'Content-Type':'application/json','X-Study-Key':token},body:JSON.stringify({fen,time_ms:Number($('time').value),multipv:Number($('lines').value)}),signal:AbortSignal.timeout(20000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Ошибка сервера.');const now=await active();if(now.id!==tab.id||now.url!==tab.url)throw Error('Вкладка изменилась; повторите анализ.');if(!manual){const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:readPosition});if(r?.result?.fen!==fen)throw Error('Позиция изменилась; повторите анализ.');}render(data);status('Готово. Ход выполняете вы.');}catch(e){status(e.message==='Failed to fetch'?'Локальный сервер недоступен. Запустите Start.cmd.':e.message);}finally{setBusy(false);try{await active();}catch{$('analyze').disabled=true;$('import').disabled=true;}}}
$('analyze').addEventListener('click',()=>analyze());$('import').addEventListener('click',()=>analyze(true));
(async()=>{const opts=await chrome.storage.local.get(['token','time','lines']);for(const k of ['token','time','lines'])if(opts[k])$(k).value=opts[k];try{const tab=await active();$('manual').hidden=new URL(tab.url).pathname!=='/analysis';setBusy(false);status('Готов к анализу позиции.');}catch(e){status(e.message);$('manual').hidden=true;}})();
