# -*- coding: utf-8 -*-
"""本地模拟 NEONMOLT 后端，严格按 worker.js 协议，用于端到端验证前端接入"""
from http.server import BaseHTTPRequestHandler, HTTPServer
import json, time

EVENTS=[]; RANKS=[]; WRITES={}

class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def _send(self,obj,code=200):
        data=json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin','*')
        self.send_header('Access-Control-Allow-Methods','POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers','Content-Type')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers(); self.wfile.write(data)
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin','*')
        self.send_header('Access-Control-Allow-Methods','POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers','Content-Type')
        self.end_headers()
    def do_GET(self):
        if self.path.startswith('/health'):
            self._send({'ok':True,'service':'neonmolt-mock','ts':int(time.time()*1000)})
        elif self.path.startswith('/rank'):
            mode='daily' if 'mode=daily' in self.path else 'endless'
            rows=[r for r in RANKS if r['mode']==mode]
            rows.sort(key=lambda r:(-r['time'],-r.get('threat',0)))
            self._send({'ok':True,'mode':mode,'serverTime':int(time.time()*1000),
                        'list':[{'rank':i+1,**r} for i,r in enumerate(rows[:10])]})
        else: self._send({'ok':False,'error':'not found'},404)
    def do_POST(self):
        ln=int(self.headers.get('Content-Length',0))
        try: body=json.loads(self.rfile.read(ln) or b'[]')
        except: self._send({'ok':False,'error':'invalid json'},400); return
        if self.path.startswith('/collect'):
            open('/tmp/mock_requests.log','a').write('COLLECT '+str(len(body))+'\n')
            n=0
            for e in body if isinstance(body,list) else []:
                if isinstance(e,dict) and isinstance(e.get('ev'),str):
                    EVENTS.append(e); n+=1
            self._send({'ok':True,'received':n})
        elif self.path.startswith('/submit'):
            open('/tmp/mock_requests.log','a').write('SUBMIT '+json.dumps(body,ensure_ascii=False)+'\n')
            r=body if isinstance(body,dict) else {}
            # 简单合理性校验（与 worker.js 一致）
            t=r.get('time',0); kills=r.get('kills',0); level=r.get('level',0)
            if not (0<=t<=3600 and 0<=kills<=20000 and 1<=level<=200 and (t==0 or kills/t<=60)):
                self._send({'ok':False,'error':'implausible score'},400); return
            mode='endless' if r.get('endless') else ('daily' if r.get('daily') else None)
            if not mode: self._send({'ok':False,'error':'not a ranked run'},400); return
            rec={'mode':mode,'char':r.get('char','rei'),'time':t,'kills':kills,'level':level,
                 'threat':r.get('threat',0),'date':r.get('date',''),'ts':int(time.time()*1000)}
            RANKS.append(rec)
            higher=sum(1 for x in RANKS if x['mode']==mode and x['time']>t)
            self._send({'ok':True,'rank':higher+1,'mode':mode})
        else: self._send({'ok':False,'error':'not found'},404)

if __name__=='__main__':
    HTTPServer(('127.0.0.1',8791),H).serve_forever()
