import json, os, tempfile, threading, unittest, urllib.request, urllib.error
import server

class APITest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        server.DB = cls.tmp.name + '/test.sqlite'
        server.TOKEN = 'test-only-key'
        server.init()
        cls.http = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        cls.base = f'http://127.0.0.1:{cls.http.server_port}/api/'
        threading.Thread(target=cls.http.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.http.server_close()
        cls.tmp.cleanup()

    def request(self, path, data=None, staff=False):
        req = urllib.request.Request(self.base+path, data=json.dumps(data).encode() if data is not None else None, headers={'Content-Type':'application/json', **({'Authorization':'Bearer test-only-key'} if staff else {})})
        try:
            with urllib.request.urlopen(req) as res:
                return res.status, json.load(res)
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    def tree(self):
        return {'lat':3.1,'lng':101.6,'district':'Petaling','authority':'Pilot council','town':'Pilot town','road':'Park path','landmark':'Beside entrance','condition':'Healthy'}

    def test_staff_writes_and_report_privacy(self):
        self.assertEqual(self.request('trees',self.tree())[0],401)
        self.assertEqual(self.request('reports')[0],401)
        self.assertEqual(self.request('report-status',{'id':'x','status':'Resolved'})[0],401)

    def test_registration_inspection_history_and_stable_id(self):
        status, result = self.request('trees',self.tree(),True)
        self.assertEqual(status,201)
        ident = result['id']
        self.assertEqual(self.request('inspections',{'tree_id':ident,'condition':'Monitor','notes':'Inspect damaged branch'},True)[0],201)
        _, tree = self.request('trees/'+ident)
        self.assertEqual(tree['id'],ident)
        self.assertEqual(tree['condition'],'Monitor')
        self.assertEqual(tree['inspections'][0]['notes'],'Inspect damaged branch')
        self.assertEqual(tree['lat'],3.1)

    def test_public_unregistered_report_and_triage(self):
        report = {'lat':3.2,'lng':101.7,'road':'Road A','landmark':'Bus stop','problem':'Leaning tree','description':'Tree leaning across path'}
        status, result = self.request('reports',report)
        self.assertEqual(status,201)
        self.assertEqual(self.request('report-status',{'id':result['id'],'status':'Investigating'},True)[0],201)
        _, reports = self.request('reports',staff=True)
        self.assertEqual(next(r for r in reports if r['id']==result['id'])['status'],'Investigating')

    def test_invalid_coordinates_and_foreign_keys(self):
        for lat in [91,'NaN',None]:
            data=self.tree(); data['lat']=lat
            self.assertEqual(self.request('trees',data,True)[0],400)
        self.assertEqual(self.request('inspections',{'tree_id':'missing','condition':'Healthy','notes':'x'},True)[0],400)
        data=self.tree(); data['photo']='data:image/svg+xml;base64,AAAA'
        self.assertEqual(self.request('trees',data,True)[0],400)
        data=self.tree(); data['authority']=''
        self.assertEqual(self.request('trees',data,True)[0],400)

if __name__ == '__main__': unittest.main()
