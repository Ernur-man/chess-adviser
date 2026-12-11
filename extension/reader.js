// Self-contained function: Chrome serializes it for execution in the page.
function readPosition() {
  const allowed = location.protocol === 'https:' && ['www.chess.com','chess.com'].includes(location.hostname) &&
    (location.pathname === '/analysis' || location.pathname === '/analysis/game' || /^\/play\/computer\/?$/.test(location.pathname) || /^\/game\/(?:live\/|daily\/)?\d+\/?$/.test(location.pathname));
  if (!allowed) return {error: 'Откройте шахматную доску Chess.com.'};
  const pattern = /^(?:[prnbqkPRNBQK1-8]+\/){7}[prnbqkPRNBQK1-8]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d+ [1-9]\d*$/;
  const boards = [...document.querySelectorAll('wc-chess-board, chess-board')].filter(b=>b.getClientRects().length && b.getBoundingClientRect().width>0);
  if (boards.length !== 1) return {error: 'Не удалось однозначно найти доску. Используйте экспорт FEN на учебной доске.'};
  try {
    const raw = boards[0].game?.getFEN?.();
    if (typeof raw === 'string' && pattern.test(raw.trim())) return {fen:raw.trim()};
  } catch (_) { /* do not bypass unavailable site interfaces */ }
  return {error:'Chess.com не предоставил полную позицию. Откройте Share/Поделиться и скопируйте FEN.'};
}
function allowedUrl(raw) {
  try { const u=new URL(raw); return u.protocol==='https:' && ['www.chess.com','chess.com'].includes(u.hostname) && (u.pathname==='/analysis'||u.pathname==='/analysis/game'||/^\/play\/computer\/?$/.test(u.pathname)||/^\/game\/(?:live\/|daily\/)?\d+\/?$/.test(u.pathname)); } catch {return false;}
}
if (typeof module !== 'undefined') module.exports={readPosition,allowedUrl};
