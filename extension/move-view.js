/* Convert the existing server response into beginner-friendly instructions. */
(function (root) {
  const names={p:'пешку',n:'коня',b:'слона',r:'ладью',q:'ферзя',k:'короля'};
  const titleNames={p:'Пешка',n:'Конь',b:'Слон',r:'Ладья',q:'Ферзь',k:'Король'};
  const promotion={q:'ферзя',r:'ладью',b:'слона',n:'коня'};
  const glyphs={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟︎'};
  const files='abcdefgh';
  function parseBoard(fen){
    const [placement,turn]=String(fen).split(' ');const rows=placement.split('/');
    if(rows.length!==8||!['w','b'].includes(turn))throw Error('Неверная позиция.');
    const pieces={};
    rows.forEach((row,r)=>{let f=0;for(const ch of row){if(/^[1-8]$/.test(ch))f+=Number(ch);else{if(!glyphs[ch]||f>=8)throw Error('Неверная позиция.');pieces[files[f++]+(8-r)]=ch;}}if(f!==8)throw Error('Неверная позиция.');});
    return {pieces,turn};
  }
  function moveDescription(fen,line){
    const {pieces,turn}=parseBoard(fen);const uci=String(line.uci||'');
    if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci))throw Error('Неизвестный формат хода.');
    const from=uci.slice(0,2),to=uci.slice(2,4),piece=pieces[from];
    if(!piece||((piece===piece.toUpperCase())!==(turn==='w')))throw Error('Фигура не найдена на исходной клетке.');
    const type=piece.toLowerCase(),san=String(line.san||'');const color=turn==='w'?'Белые':'Чёрные';
    const castle=type==='k'&&Math.abs(files.indexOf(from[0])-files.indexOf(to[0]))===2;
    const capture=san.includes('x')||!!pieces[to];
    let instruction=castle?`Сделай ${to[0]==='g'?'короткую':'длинную'} рокировку: перемести короля с ${from} на ${to}.`:`${capture?'Возьми фигуру соперника: перемести':'Перемести'} ${names[type]} с ${from} на ${to}.`;
    if(uci[4])instruction+=` Преврати пешку в ${promotion[uci[4]]}.`;
    const notes=[];
    if(capture&&pieces[to])notes.push(`Взятие: ${titleNames[pieces[to].toLowerCase()].toLowerCase()} соперника.`);
    if(type==='p'&&capture&&!pieces[to])notes.push('Взятие пешки на проходе.');
    if(san.endsWith('#'))notes.push('Этот ход ставит мат.');else if(san.endsWith('+'))notes.push('Этот ход объявляет шах.');
    return {pieces,turn,from,to,piece,color,instruction,notes};
  }
  function scoreDescription(score,turn){
    const s=String(score);const mate=/^#(-?\d+)$/.exec(s);
    if(mate){const n=Number(mate[1]);if(n===0)return 'Мат.';return `${n>0?'Белые':'Чёрные'} могут поставить мат при точной игре. Ходов до мата: ${Math.abs(n)}.`;}
    if(!/^[+-]?\d+(?:\.\d+)?$/.test(s))return 'Оценка недоступна.';
    const value=Number(s),relative=turn==='w'?value:-value,mag=Math.abs(value);
    if(mag<0.3)return 'Позиция примерно равная.';
    const strength=mag<1?'небольшое':mag<2?'заметное':'большое';
    return `${value>0?'Белые':'Чёрные'} имеют ${strength} преимущество (оценка ${relative>0?'+':''}${relative.toFixed(2)} для стороны, которая ходит).`;
  }
  function boardSquares(turn){return Array.from({length:64},(_,i)=>{const col=i%8,row=Math.floor(i/8);return files[turn==='w'?col:7-col]+(turn==='w'?8-row:1+row);});}
  const api={parseBoard,moveDescription,scoreDescription,boardSquares,glyphs};
  if(typeof module!=='undefined')module.exports=api;else root.MoveView=api;
})(globalThis);
