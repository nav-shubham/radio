import time
import requests
from flask import Flask, render_template, jsonify, send_from_directory

app = Flask(__name__, static_folder='static', template_folder='templates')

# In-memory cache for radio stations
CACHE_DURATION_SECONDS = 300  # 5 minutes
cache_data = None
cache_timestamp = 0

UPSTREAM_SERVERS = [
    'https://de1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://all.api.radio-browser.info'
]

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/stations', methods=['GET'])
def get_stations():
    global cache_data, cache_timestamp
    now = time.time()
    
    # Return cached data if fresh
    if cache_data is not None and (now - cache_timestamp) < CACHE_DURATION_SECONDS:
        return jsonify({
            'status': 'success',
            'cached': True,
            'count': len(cache_data),
            'stations': cache_data
        })
    
    # Fetch from upstream API with fallback servers
    stations_raw = None
    headers = {
        'User-Agent': 'GlobalRadioApp/1.0 (https://github.com/radio-app)',
        'Accept': 'application/json'
    }
    
    for base_url in UPSTREAM_SERVERS:
        try:
            url = f"{base_url}/json/stations/topclick/500"
            resp = requests.get(url, headers=headers, timeout=8)
            if resp.status_code == 200:
                stations_raw = resp.json()
                break
        except Exception as e:
            print(f"Failed to fetch from {base_url}: {e}")
            continue

    if stations_raw is None:
        # If upstream failed but we have stale cache, serve stale cache
        if cache_data is not None:
            return jsonify({
                'status': 'warning',
                'message': 'Upstream request failed, serving stale cache.',
                'cached': True,
                'count': len(cache_data),
                'stations': cache_data
            })
        return jsonify({'status': 'error', 'message': 'Failed to fetch radio stations from upstream servers.'}), 502

    # Filter rules:
    # 1. url_resolved starting with https://
    # 2. non-empty name
    # 3. codec != "UNKNOWN"
    filtered = []
    for s in stations_raw:
        url_res = s.get('url_resolved') or s.get('url') or ''
        name = (s.get('name') or '').strip()
        codec = (s.get('codec') or '').upper()

        if not url_res.startswith('https://'):
            continue
        if not name:
            continue
        if codec == 'UNKNOWN':
            continue
            
        filtered.append({
            'stationuuid': s.get('stationuuid', ''),
            'name': name,
            'url': url_res,
            'url_resolved': url_res,
            'homepage': s.get('homepage', ''),
            'favicon': s.get('favicon', ''),
            'tags': s.get('tags', ''),
            'country': s.get('country', ''),
            'countrycode': s.get('countrycode', ''),
            'state': s.get('state', ''),
            'language': s.get('language', ''),
            'votes': s.get('votes', 0),
            'codec': s.get('codec', ''),
            'bitrate': s.get('bitrate', 0),
            'clickcount': s.get('clickcount', 0),
            'geo_lat': s.get('geo_lat'),
            'geo_long': s.get('geo_long')
        })

    cache_data = filtered
    cache_timestamp = now

    return jsonify({
        'status': 'success',
        'cached': False,
        'count': len(filtered),
        'stations': filtered
    })

if __name__ == '__main__':
    print("Starting Radio App on http://localhost:5000")
    app.run(host='0.0.0.0', port=5000, debug=True)
