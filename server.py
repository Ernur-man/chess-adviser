"""Loopback-only Stockfish service for the study extension."""
import hmac
import json
import os
import re
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LOCK = threading.Lock()
ORIGIN = re.compile(r'chrome-extension://[a-p]{32}\Z')
FEN = re.compile(r'(?:[prnbqkPRNBQK1-8]+/){7}[prnbqkPRNBQK1-8]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d+ [1-9]\d*\Z')

def validate(payload):
    if not isinstance(payload, dict) or set(payload) != {'fen', 'time_ms', 'multipv'}:
        raise ValueError('Некорректный запрос.')
    fen, ms, count = (payload[k] for k in ('fen', 'time_ms', 'multipv'))
    if not isinstance(fen, str) or len(fen)>120 or not FEN.fullmatch(fen):
        raise ValueError('Требуется полная строка FEN.')
    if type(ms) is not int or ms not in (300,1000,2000,5000) or type(count) is not int or count not in (1,3):
        raise ValueError('Недопустимые настройки анализа.')
    return fen, ms, count

def analyze(payload):
    import chess
    import chess.engine
    fen, ms, count = validate(payload)
    board = chess.Board(fen)
    if not board.is_valid():
        raise ValueError('Недопустимая шахматная позиция.')
    if board.is_game_over():
        return {'fen':fen,'lines':[]}
    path = ROOT / 'engines' / ('stockfish.exe' if os.name=='nt' else 'stockfish')
    if not path.is_file():
        raise RuntimeError('Stockfish не найден в папке engines.')
    with chess.engine.SimpleEngine.popen_uci(str(path), timeout=10) as engine:
        engine.configure({'Threads': min(4, os.cpu_count() or 1), 'Hash':128})
        infos = engine.analyse(board, chess.engine.Limit(time=ms/1000), multipv=min(count, board.legal_moves.count()))
    lines=[]
    for info in infos:
        pv=info.get('pv', [])
        if not pv or pv[0] not in board.legal_moves:
            continue
        copy=board.copy(); notation=[]
        for move in pv[:12]:
            if move not in copy.legal_moves: break
            notation.append(copy.san(move)); copy.push(move)
        score=info['score'].white()
        value=f'#{score.mate()}' if score.is_mate() else f'{score.score()/100:+.2f}'
        lines.append({'uci':pv[0].uci(),'san':board.san(pv[0]),'score':value,'depth':info.get('depth',0),'pv':notation})
    return {'fen':fen,'lines':lines}

class Handler(BaseHTTPRequestHandler):
    server_version='ChessStudy/1.0'
    def allowed(self):
        return bool(ORIGIN.fullmatch(self.headers.get('Origin',''))) and self.headers.get('Host')=='127.0.0.1:8765'
    def reply(self, code, data=None):
        self.send_response(code)
        if self.allowed():
            self.send_header('Access-Control-Allow-Origin',self.headers['Origin'])
            self.send_header('Vary','Origin')
            self.send_header('Access-Control-Allow-Headers','Content-Type, X-Study-Key')
            self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        body=json.dumps(data,ensure_ascii=False).encode() if data is not None else b''
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self):
        self.reply(204 if self.allowed() and self.path=='/analyze' else 403)
    def do_POST(self):
        if not self.allowed() or not hmac.compare_digest(self.headers.get('X-Study-Key','').encode(), self.server.key.encode()):
            return self.reply(403,{'error':'Неверный ключ или источник запроса.'})
        if self.path!='/analyze': return self.reply(404,{'error':'Не найдено.'})
        if self.headers.get_content_type()!='application/json': return self.reply(415,{'error':'Требуется JSON.'})
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 1<=length<=2048: raise ValueError()
            self.connection.settimeout(5)
            payload=json.loads(self.rfile.read(length)); validate(payload)
        except (ValueError, OSError): return self.reply(400,{'error':'Некорректный запрос или FEN.'})
        if not LOCK.acquire(blocking=False): return self.reply(429,{'error':'Движок уже занят.'})
        try:
            result=analyze(payload)
        except ValueError as exc: return self.reply(400,{'error':str(exc)})
        except Exception as exc:
            print(f'Engine error: {type(exc).__name__}',flush=True)
            return self.reply(503,{'error':'Ошибка Stockfish. Проверьте установку движка и зависимостей.'})
        finally: LOCK.release()
        self.reply(200,result)
    def log_message(self,*args): pass

def main():
    import chess  # fail immediately if dependency missing
    key_file=ROOT/'local-key.txt'
    if not key_file.exists(): key_file.write_text(secrets.token_urlsafe(32),encoding='utf-8')
    key=key_file.read_text(encoding='utf-8').strip()
    if len(key)<32: raise RuntimeError('Invalid local key; delete local-key.txt and restart.')
    with ThreadingHTTPServer(('127.0.0.1',8765),Handler) as server:
        server.key=key
        print('Chess Study Helper — http://127.0.0.1:8765\nLocal key: '+key+'\nKeep this window open. Ctrl+C to stop.',flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
if __name__=='__main__': main()
