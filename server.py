"""FindMyTree pilot server. Python 3.12+, no runtime dependencies."""
import base64, hmac, json, math, os, sqlite3, time, uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent
DB = os.environ.get('TREE_DB', str(ROOT / 'data' / 'trees.sqlite3'))
TOKEN = os.environ.get('STAFF_TOKEN', '')
CONDITIONS = {'Healthy', 'Monitor', 'Needs attention', 'Dead / removed'}

def connect():
    Path(DB).parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys = ON')
    return con

def init():
    with connect() as db:
        db.executescript('''CREATE TABLE IF NOT EXISTS trees(id TEXT PRIMARY KEY, created TEXT, data TEXT);
        CREATE TABLE IF NOT EXISTS inspections(id TEXT PRIMARY KEY, tree_id TEXT REFERENCES trees(id), created TEXT, data TEXT);
        CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, tree_id TEXT REFERENCES trees(id), created TEXT, status TEXT, data TEXT);''')
        # "Investigating" was renamed "Acknowledged" (same as the Supabase migration).
        db.execute("UPDATE reports SET status='Acknowledged' WHERE status='Investigating'")

def stamp():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())

def clean(data, key, required=False, limit=1000):
    value = data.get(key, '')
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValueError(f'Please provide a valid {key} (maximum {limit} characters).')
    return value.strip()

def location(data):
    try:
        lat, lng = float(data['lat']), float(data['lng'])
    except (KeyError, ValueError, TypeError):
        raise ValueError('Choose a location on the map or enter coordinates.')
    if not math.isfinite(lat) or not math.isfinite(lng) or not -90 <= lat <= 90 or not -180 <= lng <= 180:
        raise ValueError('Invalid coordinates.')
    return {'lat': lat, 'lng': lng}

def photo(data):
    value = clean(data, 'photo', limit=1500000)
    if value:
        prefix = 'data:image/jpeg;base64,'
        if not value.startswith(prefix):
            raise ValueError('Photo must be a JPEG image.')
        try:
            raw = base64.b64decode(value[len(prefix):], validate=True)
            if not raw.startswith(b'\xff\xd8\xff'):
                raise ValueError()
        except Exception:
            raise ValueError('Invalid photo.')
    return value

def rows(db, table):
    result = []
    for row in db.execute(f'SELECT * FROM {table} ORDER BY created DESC, rowid DESC'):
        item = dict(row)
        item.update(json.loads(item.pop('data')))
        result.append(item)
    return result

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'static'), **kwargs)

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, status, data):
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def staff(self):
        return bool(TOKEN) and hmac.compare_digest(self.headers.get('Authorization', ''), 'Bearer ' + TOKEN)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/trees':
            with connect() as db:
                self.reply(200, rows(db, 'trees'))
        elif path == '/api/staff':
            self.reply(200 if self.staff() else 401, {'authenticated': self.staff()})
        elif path == '/api/reports':
            if not self.staff():
                return self.reply(401, {'error': 'Staff sign-in required.'})
            with connect() as db:
                self.reply(200, rows(db, 'reports'))
        elif path.startswith('/api/trees/'):
            tree_id = path.split('/')[-1]
            with connect() as db:
                tree = next((t for t in rows(db, 'trees') if t['id'] == tree_id), None)
                if not tree:
                    return self.reply(404, {'error': 'Tree not found.'})
                tree['inspections'] = [i for i in rows(db, 'inspections') if i['tree_id'] == tree_id]
                self.reply(200, tree)
        elif path.startswith('/api/'):
            self.reply(404, {'error': 'Not found.'})
        else:
            super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path != '/api/reports' and not self.staff():
            return self.reply(401, {'error': 'Staff sign-in required.'})
        try:
            length = int(self.headers.get('Content-Length', 0))
            if length <= 0 or length > 1600000:
                return self.reply(413, {'error': 'Request too large or empty.'})
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError('Expected an object.')
            with connect() as db:
                if path == '/api/trees':
                    record = location(data)
                    for key in ['state', 'district', 'authority', 'town', 'road', 'landmark', 'species', 'planted']:
                        record[key] = clean(data, key, key in ['district', 'authority', 'town', 'road', 'landmark'], 300)
                    record['condition'] = clean(data, 'condition', True)
                    if record['condition'] not in CONDITIONS:
                        raise ValueError('Invalid condition.')
                    record['photo'] = photo(data)
                    record['accuracy'] = clean(data, 'accuracy', limit=80)
                    record['locationSource'] = clean(data, 'locationSource', limit=80)
                    ident = 'TR-' + uuid.uuid4().hex[:12].upper()
                    db.execute('INSERT INTO trees VALUES(?,?,?)', (ident, stamp(), json.dumps(record)))
                elif path == '/api/reports':
                    record = location(data)
                    for key in ['road', 'landmark', 'problem', 'description']:
                        record[key] = clean(data, key, True)
                    record['photo'] = photo(data)
                    tree_id = clean(data, 'tree_id') or None
                    if tree_id and not db.execute('SELECT 1 FROM trees WHERE id=?', (tree_id,)).fetchone():
                        raise ValueError('Selected tree no longer exists.')
                    ident = 'RP-' + uuid.uuid4().hex[:12].upper()
                    db.execute('INSERT INTO reports VALUES(?,?,?,?,?)', (ident, tree_id, stamp(), 'New', json.dumps(record)))
                elif path == '/api/inspections':
                    tree_id = clean(data, 'tree_id', True)
                    row = db.execute('SELECT data FROM trees WHERE id=?', (tree_id,)).fetchone()
                    if not row:
                        raise ValueError('Tree not found.')
                    record = {k: clean(data, k, True) for k in ['condition', 'notes']}
                    if record['condition'] not in CONDITIONS:
                        raise ValueError('Invalid condition.')
                    record['photo'] = photo(data)
                    ident = 'IN-' + uuid.uuid4().hex[:12].upper()
                    db.execute('INSERT INTO inspections VALUES(?,?,?,?)', (ident, tree_id, stamp(), json.dumps(record)))
                    tree = json.loads(row['data'])
                    tree['condition'] = record['condition']
                    db.execute('UPDATE trees SET data=? WHERE id=?', (json.dumps(tree), tree_id))
                elif path == '/api/report-status':
                    ident = clean(data, 'id', True)
                    status = clean(data, 'status', True)
                    if status not in {'New', 'Acknowledged', 'Resolved'}:
                        raise ValueError('Invalid status.')
                    if not db.execute('UPDATE reports SET status=? WHERE id=?', (status, ident)).rowcount:
                        raise ValueError('Report not found.')
                else:
                    return self.reply(404, {'error': 'Not found.'})
            self.reply(201, {'id': ident})
        except (ValueError, TypeError, KeyError) as error:
            self.reply(400, {'error': str(error)})
        except sqlite3.Error:
            self.reply(500, {'error': 'Database operation failed. Please try again.'})

if __name__ == '__main__':
    init()
    if not TOKEN:
        print('STAFF_TOKEN is unset: staff writes disabled. Set it before running a pilot.', flush=True)
    ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', 3000))), Handler).serve_forever()
