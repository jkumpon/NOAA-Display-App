"""Local NOAA Display development server. Python 3.10+, no dependencies."""
import json
import os
import urllib.request
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

LOCATIONS = {'binghamton': (42.1011, -75.9265), 'eagle-bay': (43.7688, -74.8169)}
USER_AGENT = os.environ.get('NOAA_USER_AGENT', 'NOAA-Display-App/1.1 (personal weather display)')
ROOT = Path(__file__).resolve().parent


def nws_json(url):
    if urllib.parse.urlparse(url).hostname != 'api.weather.gov':
        raise ValueError('Unexpected NWS endpoint')
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT, 'Accept': 'application/geo+json'})
    with urllib.request.urlopen(request, timeout=8) as response:
        return json.load(response)


def forecast(key):
    lat, lon = LOCATIONS[key]
    point = nws_json(f'https://api.weather.gov/points/{lat},{lon}')
    result = nws_json(point['properties']['forecast'])
    if not result.get('properties', {}).get('periods'):
        raise ValueError('No forecast periods received')
    return result


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_json(self, data, status=200):
        body = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == '/api/forecast':
            key = urllib.parse.parse_qs(parsed.query).get('location', [''])[0]
            if key not in LOCATIONS:
                return self.send_json({'error': 'Unknown location'}, 400)
            try:
                return self.send_json(forecast(key))
            except Exception as exc:
                print(f'NOAA request failed: {exc}', flush=True)
                return self.send_json({'error': 'NOAA forecast temporarily unavailable'}, 502)
        return super().do_GET()


if __name__ == '__main__':
    address = ('127.0.0.1', 8000)
    with ThreadingHTTPServer(address, Handler) as server:
        print('NOAA Display App: http://localhost:8000', flush=True)
        print('Keep this window open. Ctrl+C to stop.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
